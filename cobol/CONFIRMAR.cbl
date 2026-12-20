       IDENTIFICATION DIVISION.
       PROGRAM-ID. CONFIRMAR.
       AUTHOR. AITOR LOPEZ FERNANDEZ.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT COTIZACIONES-FILE ASSIGN TO "data/cotizaciones.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS-COT.
           SELECT PEDIDOS-FILE ASSIGN TO "data/pedidos.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS-PED.
       DATA DIVISION.
       FILE SECTION.
       FD COTIZACIONES-FILE.
       01 COTIZACION-LINE.
          05 CL-ID PIC X(24).
          05 FILLER PIC X VALUE "|".
          05 CL-UID PIC 9(6).
          05 FILLER PIC X VALUE "|".
          05 CL-FECHA PIC X(19).
          05 FILLER PIC X VALUE "|".
          05 CL-ITEMS PIC X(200).
          05 FILLER PIC X VALUE "|".
          05 CL-RESUMEN PIC X(250).
          05 FILLER PIC X VALUE "|".
          05 CL-BASE PIC 9(7).99.
          05 FILLER PIC X VALUE "|".
          05 CL-IVA PIC 9(7).99.
          05 FILLER PIC X VALUE "|".
          05 CL-TOTAL PIC 9(7).99.
          05 FILLER PIC X VALUE "|".
          05 CL-ESTADO PIC X(12).

       FD PEDIDOS-FILE.
       01 PEDIDO-LINE.
          05 PL-ID PIC X(24).
          05 PL-SEP1 PIC X.
          05 PL-UID PIC 9(6).
          05 PL-SEP2 PIC X.
          05 PL-COTIZACION PIC X(24).
          05 PL-SEP3 PIC X.
          05 PL-FECHA PIC X(19).
          05 PL-SEP4 PIC X.
          05 PL-RESUMEN PIC X(250).
          05 PL-SEP5 PIC X.
          05 PL-TOTAL PIC 9(7).99.
          05 PL-SEP6 PIC X.
          05 PL-ESTADO PIC X(12).
          05 PL-SEP7 PIC X.
          05 PL-STRIPE PIC X(120).

       WORKING-STORAGE SECTION.
       COPY COMMON.

       01 WS-FS-COT PIC XX.
       01 WS-FS-PED PIC XX.
       01 WS-LINE PIC X(600).
       01 WS-QUOTE-ID PIC X(24).
       01 WS-UID-STR PIC X(10).
       01 WS-UID PIC 9(6).
       01 WS-STRIPE PIC X(120).
       01 WS-AMOUNT-STR PIC X(12).
       01 WS-AMOUNT PIC 9(9).
       01 WS-EOF PIC X VALUE "N".
       01 WS-QUOTE-FOUND PIC X VALUE "N".
       01 WS-ORDER-FOUND PIC X VALUE "N".
       01 WS-QUOTE-USED PIC X VALUE "N".
       01 WS-Q-UID PIC 9(6).
       01 WS-Q-FECHA PIC X(19).
       01 WS-Q-ITEMS PIC X(200).
       01 WS-Q-RESUMEN PIC X(250).
       01 WS-Q-TOTAL PIC 9(7)V99 COMP-3.
       01 WS-Q-ESTADO PIC X(12).
       01 WS-EXPECTED-CENTS PIC 9(9).
       01 WS-ORDER-COUNT PIC 9(6) VALUE 0.
       01 WS-ORDER-NUM PIC 9(5).
       01 WS-NEW-ORDER-ID PIC X(24).
       01 WS-EXISTING-ID PIC X(24).
       01 WS-EXISTING-TOTAL PIC 9(7).99.
       01 WS-EXISTING-ESTADO PIC X(12).
       01 WS-TODAY-NUM-X PIC X(8).
       01 WS-QUOTE-NUM-X PIC X(8).
       01 WS-TODAY-DAYS PIC 9(9).
       01 WS-QUOTE-DAYS PIC 9(9).
       01 WS-QUOTE-AGE PIC S9(9).

       PROCEDURE DIVISION.
       MAIN-PARA.
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-QUOTE-ID
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-UID-STR
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-STRIPE
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-AMOUNT-STR

           MOVE WS-UID-STR TO WS-UID
           MOVE WS-AMOUNT-STR TO WS-AMOUNT

           PERFORM INICIALIZAR-FECHA
           PERFORM BUSCAR-COTIZACION
           PERFORM BUSCAR-PEDIDO

           IF WS-ORDER-FOUND = "S"
               MOVE WS-EXISTING-TOTAL TO WS-MONEY-EDIT
               DISPLAY "OK|" FUNCTION TRIM(WS-EXISTING-ID)
                       "|" FUNCTION TRIM(WS-MONEY-EDIT)
                       "|" FUNCTION TRIM(WS-EXISTING-ESTADO)
                       "|DUPLICADO"
               STOP RUN
           END-IF

           IF WS-QUOTE-USED = "S"
               DISPLAY "ERROR|COTIZACION_USADA|La cotizacion ya tiene un pedido"
               STOP RUN
           END-IF

           PERFORM VALIDAR-COTIZACION
           PERFORM CREAR-PEDIDO

           MOVE WS-Q-TOTAL TO WS-MONEY-EDIT
           DISPLAY "OK|" FUNCTION TRIM(WS-NEW-ORDER-ID)
                   "|" FUNCTION TRIM(WS-MONEY-EDIT) "|PAGADO"
           STOP RUN.

       BUSCAR-COTIZACION.
           OPEN INPUT COTIZACIONES-FILE
           IF WS-FS-COT = "35"
               DISPLAY "ERROR|COTIZACION_NO_ENCONTRADA|Cotizacion no encontrada"
               STOP RUN
           END-IF
           PERFORM UNTIL WS-EOF = "S" OR WS-QUOTE-FOUND = "S"
               READ COTIZACIONES-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       IF CL-ID = WS-QUOTE-ID
                           MOVE "S" TO WS-QUOTE-FOUND
                           MOVE CL-UID TO WS-Q-UID
                           MOVE CL-FECHA TO WS-Q-FECHA
                           MOVE CL-ITEMS TO WS-Q-ITEMS
                           MOVE CL-RESUMEN TO WS-Q-RESUMEN
                           MOVE CL-TOTAL TO WS-Q-TOTAL
                           MOVE CL-ESTADO TO WS-Q-ESTADO
                       END-IF
               END-READ
           END-PERFORM
           CLOSE COTIZACIONES-FILE
           IF WS-QUOTE-FOUND = "N"
               DISPLAY "ERROR|COTIZACION_NO_ENCONTRADA|Cotizacion no encontrada"
               STOP RUN
           END-IF.

       BUSCAR-PEDIDO.
           MOVE "N" TO WS-EOF
           OPEN INPUT PEDIDOS-FILE
           IF WS-FS-PED = "35"
               OPEN OUTPUT PEDIDOS-FILE
               CLOSE PEDIDOS-FILE
               OPEN INPUT PEDIDOS-FILE
           END-IF
           PERFORM UNTIL WS-EOF = "S"
               READ PEDIDOS-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       ADD 1 TO WS-ORDER-COUNT
                       IF PL-STRIPE = WS-STRIPE
                           MOVE "S" TO WS-ORDER-FOUND
                           MOVE PL-ID TO WS-EXISTING-ID
                           MOVE PL-TOTAL TO WS-EXISTING-TOTAL
                           MOVE PL-ESTADO TO WS-EXISTING-ESTADO
                       END-IF
                       IF PL-COTIZACION = WS-QUOTE-ID
                           MOVE "S" TO WS-QUOTE-USED
                       END-IF
               END-READ
           END-PERFORM
           CLOSE PEDIDOS-FILE.

       VALIDAR-COTIZACION.
           IF WS-Q-UID NOT = WS-UID
               DISPLAY "ERROR|COTIZACION_INVALIDA|La cotizacion no pertenece al usuario"
               STOP RUN
           END-IF
           MOVE WS-TODAY(1:4) TO WS-TODAY-NUM-X(1:4)
           MOVE WS-TODAY(6:2) TO WS-TODAY-NUM-X(5:2)
           MOVE WS-TODAY(9:2) TO WS-TODAY-NUM-X(7:2)
           MOVE WS-Q-FECHA(1:4) TO WS-QUOTE-NUM-X(1:4)
           MOVE WS-Q-FECHA(6:2) TO WS-QUOTE-NUM-X(5:2)
           MOVE WS-Q-FECHA(9:2) TO WS-QUOTE-NUM-X(7:2)
           COMPUTE WS-TODAY-DAYS =
               FUNCTION INTEGER-OF-DATE(FUNCTION NUMVAL(WS-TODAY-NUM-X))
           COMPUTE WS-QUOTE-DAYS =
               FUNCTION INTEGER-OF-DATE(FUNCTION NUMVAL(WS-QUOTE-NUM-X))
           COMPUTE WS-QUOTE-AGE = WS-TODAY-DAYS - WS-QUOTE-DAYS
           IF WS-QUOTE-AGE < 0 OR WS-QUOTE-AGE > 1
               DISPLAY "ERROR|COTIZACION_EXPIRADA|La cotizacion ha caducado"
               STOP RUN
           END-IF
           IF WS-Q-ESTADO NOT = "PENDIENTE"
               DISPLAY "ERROR|COTIZACION_INVALIDA|La cotizacion no esta pendiente"
               STOP RUN
           END-IF
           COMPUTE WS-EXPECTED-CENTS = WS-Q-TOTAL * 100
           IF WS-EXPECTED-CENTS NOT = WS-AMOUNT
               DISPLAY "ERROR|IMPORTE_INVALIDO|El importe no coincide con la cotizacion"
               STOP RUN
           END-IF.

       CREAR-PEDIDO.
           ADD 1 TO WS-ORDER-COUNT
           MOVE WS-ORDER-COUNT TO WS-ORDER-NUM
           STRING "PED-" WS-YYYY WS-MM WS-DD "-" WS-ORDER-NUM
               INTO WS-NEW-ORDER-ID
           END-STRING

           OPEN EXTEND PEDIDOS-FILE
           MOVE WS-NEW-ORDER-ID TO PL-ID
           MOVE WS-UID TO PL-UID
           MOVE WS-QUOTE-ID TO PL-COTIZACION
           MOVE WS-TIMESTAMP TO PL-FECHA
           MOVE WS-Q-RESUMEN TO PL-RESUMEN
           MOVE WS-Q-TOTAL TO PL-TOTAL
           MOVE "PAGADO" TO PL-ESTADO
           MOVE WS-STRIPE TO PL-STRIPE
           MOVE "|" TO PL-SEP1 PL-SEP2 PL-SEP3 PL-SEP4
                       PL-SEP5 PL-SEP6 PL-SEP7
           WRITE PEDIDO-LINE
           CLOSE PEDIDOS-FILE.

       COPY UTILIDADES.
