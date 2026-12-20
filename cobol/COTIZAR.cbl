       IDENTIFICATION DIVISION.
       PROGRAM-ID. COTIZAR.
       AUTHOR. AITOR LOPEZ FERNANDEZ.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT USUARIOS-FILE ASSIGN TO "data/usuarios.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS.
           SELECT COTIZACIONES-FILE ASSIGN TO "data/cotizaciones.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS-COT.
       DATA DIVISION.
       FILE SECTION.
       FD USUARIOS-FILE.
       01 USUARIO-LINE.
          05 UL-ID PIC 9(6).
          05 FILLER PIC X VALUE "|".
          05 UL-NOMBRE PIC X(80).
          05 FILLER PIC X VALUE "|".
          05 UL-EMAIL PIC X(120).
          05 FILLER PIC X VALUE "|".
          05 UL-HASH PIC X(200).
          05 FILLER PIC X VALUE "|".
          05 UL-FECHA PIC X(19).

       FD COTIZACIONES-FILE.
       01 COTIZACION-LINE.
          05 CL-ID PIC X(24).
          05 CL-SEP1 PIC X.
          05 CL-UID PIC 9(6).
          05 CL-SEP2 PIC X.
          05 CL-FECHA PIC X(19).
          05 CL-SEP3 PIC X.
          05 CL-ITEMS PIC X(200).
          05 CL-SEP4 PIC X.
          05 CL-RESUMEN PIC X(250).
          05 CL-SEP5 PIC X.
          05 CL-BASE PIC 9(7).99.
          05 CL-SEP6 PIC X.
          05 CL-IVA PIC 9(7).99.
          05 CL-SEP7 PIC X.
          05 CL-TOTAL PIC 9(7).99.
          05 CL-SEP8 PIC X.
          05 CL-ESTADO PIC X(12).

       WORKING-STORAGE SECTION.
       COPY COMMON.
       COPY CATALOGO.

       01 WS-FS PIC XX.
       01 WS-FS-COT PIC XX.
       01 WS-LINE PIC X(600).
       01 WS-UID-STR PIC X(10).
       01 WS-UID PIC 9(6).
       01 WS-ITEMS-RAW PIC X(200).
       01 WS-ITEM-TOKENS.
          05 WS-ITEM-TOKEN OCCURS 10 TIMES PIC X(20).
       01 WS-ITEM-COUNT PIC 9(2) VALUE 0.
       01 WS-IDX PIC 9(2).
       01 WS-CAT-IDX PIC 9(2).
       01 WS-CAT-FOUND PIC 9(2).
       01 WS-FOUND PIC X VALUE "N".
       01 WS-USER-FOUND PIC X VALUE "N".
       01 WS-ITEM-CODE PIC X(10).
       01 WS-ITEM-QTY-STR PIC X(4).
       01 WS-ITEM-QTY PIC 9(3).
       01 WS-LINE-TOTAL PIC 9(7)V99 COMP-3.
       01 WS-TOTAL PIC 9(7)V99 COMP-3 VALUE 0.
       01 WS-BASE PIC 9(7)V99 COMP-3.
       01 WS-IVA PIC 9(7)V99 COMP-3.
       01 WS-CENTS-DISP PIC 9(9).
       01 WS-QUOTE-COUNT PIC 9(6) VALUE 0.
       01 WS-QUOTE-NUM PIC 9(5).
       01 WS-NEW-QUOTE-ID PIC X(24).
       01 WS-RESUMEN PIC X(250).
       01 WS-RESUMEN-PTR PIC 9(4) VALUE 1.
       01 WS-EOF PIC X VALUE "N".

       PROCEDURE DIVISION.
       MAIN-PARA.
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-UID-STR
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-ITEMS-RAW

           MOVE WS-UID-STR TO WS-UID

           PERFORM INICIALIZAR-FECHA
           PERFORM CARGAR-CATALOGO
           PERFORM VALIDAR-USUARIO
           PERFORM PROCESAR-ITEMS
           PERFORM CALCULAR-TOTALES
           PERFORM CREAR-COTIZACION

           MOVE WS-BASE TO WS-BASE-EDIT
           MOVE WS-IVA TO WS-IVA-EDIT
           MOVE WS-TOTAL TO WS-MONEY-EDIT
           DISPLAY "OK|" FUNCTION TRIM(WS-NEW-QUOTE-ID)
                   "|" FUNCTION TRIM(WS-BASE-EDIT)
                   "|" FUNCTION TRIM(WS-IVA-EDIT)
                   "|" FUNCTION TRIM(WS-MONEY-EDIT)
           DISPLAY "END"
           STOP RUN.

       VALIDAR-USUARIO.
           OPEN INPUT USUARIOS-FILE
           IF WS-FS = "35"
               DISPLAY "ERROR|USUARIO_NO_ENCONTRADO|Usuario no encontrado"
               STOP RUN
           END-IF
           PERFORM UNTIL WS-EOF = "S" OR WS-USER-FOUND = "S"
               READ USUARIOS-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       IF UL-ID = WS-UID
                           MOVE "S" TO WS-USER-FOUND
                       END-IF
               END-READ
           END-PERFORM
           CLOSE USUARIOS-FILE
           IF WS-USER-FOUND = "N"
               DISPLAY "ERROR|USUARIO_NO_ENCONTRADO|Usuario no encontrado"
               STOP RUN
           END-IF.

       PROCESAR-ITEMS.
           IF FUNCTION TRIM(WS-ITEMS-RAW) = SPACES
               DISPLAY "ERROR|CARRITO_VACIO|El carrito esta vacio"
               STOP RUN
           END-IF

           UNSTRING WS-ITEMS-RAW DELIMITED BY ","
               INTO WS-ITEM-TOKEN(1)
                    WS-ITEM-TOKEN(2)
                    WS-ITEM-TOKEN(3)
                    WS-ITEM-TOKEN(4)
                    WS-ITEM-TOKEN(5)
                    WS-ITEM-TOKEN(6)
                    WS-ITEM-TOKEN(7)
                    WS-ITEM-TOKEN(8)
                    WS-ITEM-TOKEN(9)
                    WS-ITEM-TOKEN(10)
               TALLYING IN WS-ITEM-COUNT
           END-UNSTRING

           IF WS-ITEM-COUNT = 0
               DISPLAY "ERROR|CARRITO_VACIO|El carrito esta vacio"
               STOP RUN
           END-IF

           PERFORM VARYING WS-IDX FROM 1 BY 1
               UNTIL WS-IDX > WS-ITEM-COUNT
               MOVE SPACES TO WS-ITEM-CODE WS-ITEM-QTY-STR
               UNSTRING WS-ITEM-TOKEN(WS-IDX) DELIMITED BY ":"
                   INTO WS-ITEM-CODE WS-ITEM-QTY-STR
               END-UNSTRING

               IF FUNCTION TRIM(WS-ITEM-QTY-STR) = SPACES
                   DISPLAY "ERROR|ITEM_INVALIDO|Formato de servicio no valido"
                   STOP RUN
               END-IF

               MOVE FUNCTION NUMVAL(WS-ITEM-QTY-STR) TO WS-ITEM-QTY
               IF WS-ITEM-QTY < 1 OR WS-ITEM-QTY > 24
                   DISPLAY "ERROR|CANTIDAD_INVALIDA|Cantidad fuera de rango"
                   STOP RUN
               END-IF

               MOVE "N" TO WS-FOUND
               MOVE 0 TO WS-CAT-FOUND
               PERFORM VARYING WS-CAT-IDX FROM 1 BY 1
                   UNTIL WS-CAT-IDX > 5 OR WS-FOUND = "S"
                   IF FUNCTION TRIM(SRV-CODIGO(WS-CAT-IDX))
                      = FUNCTION TRIM(WS-ITEM-CODE)
                       MOVE "S" TO WS-FOUND
                       MOVE WS-CAT-IDX TO WS-CAT-FOUND
                   END-IF
               END-PERFORM

               IF WS-FOUND = "N"
                   DISPLAY "ERROR|SERVICIO_INVALIDO|Servicio no valido"
                   STOP RUN
               END-IF

               IF WS-RESUMEN-PTR > 1
                   STRING ", "
                       INTO WS-RESUMEN
                       WITH POINTER WS-RESUMEN-PTR
                   END-STRING
               END-IF
               MOVE WS-ITEM-QTY TO WS-QTY-EDIT
               STRING FUNCTION TRIM(SRV-NOMBRE(WS-CAT-FOUND))
                      " x" FUNCTION TRIM(WS-QTY-EDIT)
                   INTO WS-RESUMEN
                   WITH POINTER WS-RESUMEN-PTR
               END-STRING

               COMPUTE WS-LINE-TOTAL =
                   SRV-PRECIO(WS-CAT-FOUND) * WS-ITEM-QTY
               ADD WS-LINE-TOTAL TO WS-TOTAL

               COMPUTE WS-CENTS =
                   SRV-PRECIO(WS-CAT-FOUND) * 100
               MOVE WS-CENTS TO WS-CENTS-DISP
               DISPLAY "ITEM|" FUNCTION TRIM(SRV-CODIGO(WS-CAT-FOUND))
                       "|" FUNCTION TRIM(SRV-NOMBRE(WS-CAT-FOUND))
                       "|" WS-CENTS-DISP "|" WS-ITEM-QTY
           END-PERFORM.

       CALCULAR-TOTALES.
           COMPUTE WS-BASE ROUNDED = WS-TOTAL / 1.21
           COMPUTE WS-IVA = WS-TOTAL - WS-BASE.

       CREAR-COTIZACION.
           MOVE "N" TO WS-EOF
           OPEN INPUT COTIZACIONES-FILE
           IF WS-FS-COT = "35"
               OPEN OUTPUT COTIZACIONES-FILE
               CLOSE COTIZACIONES-FILE
               OPEN INPUT COTIZACIONES-FILE
           END-IF
           PERFORM UNTIL WS-EOF = "S"
               READ COTIZACIONES-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       ADD 1 TO WS-QUOTE-COUNT
               END-READ
           END-PERFORM
           CLOSE COTIZACIONES-FILE

           ADD 1 TO WS-QUOTE-COUNT
           MOVE WS-QUOTE-COUNT TO WS-QUOTE-NUM
           STRING "COT-" WS-YYYY WS-MM WS-DD "-" WS-QUOTE-NUM
               INTO WS-NEW-QUOTE-ID
           END-STRING

           OPEN EXTEND COTIZACIONES-FILE
           MOVE WS-NEW-QUOTE-ID TO CL-ID
           MOVE WS-UID TO CL-UID
           MOVE WS-TIMESTAMP TO CL-FECHA
           MOVE WS-ITEMS-RAW TO CL-ITEMS
           MOVE WS-RESUMEN TO CL-RESUMEN
           MOVE WS-BASE TO CL-BASE
           MOVE WS-IVA TO CL-IVA
           MOVE WS-TOTAL TO CL-TOTAL
           MOVE "PENDIENTE" TO CL-ESTADO
           MOVE "|" TO CL-SEP1 CL-SEP2 CL-SEP3 CL-SEP4
                       CL-SEP5 CL-SEP6 CL-SEP7 CL-SEP8
           WRITE COTIZACION-LINE
           CLOSE COTIZACIONES-FILE.

       COPY UTILIDADES.
       COPY CATALOGO-INIT.
