       IDENTIFICATION DIVISION.
       PROGRAM-ID. PEDIDOS.
       AUTHOR. AITOR LOPEZ FERNANDEZ.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT PEDIDOS-FILE ASSIGN TO "data/pedidos.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS.
       DATA DIVISION.
       FILE SECTION.
       FD PEDIDOS-FILE.
       01 PEDIDO-LINE.
          05 PL-ID PIC X(24).
          05 FILLER PIC X VALUE "|".
          05 PL-UID PIC 9(6).
          05 FILLER PIC X VALUE "|".
          05 PL-COTIZACION PIC X(24).
          05 FILLER PIC X VALUE "|".
          05 PL-FECHA PIC X(19).
          05 FILLER PIC X VALUE "|".
          05 PL-RESUMEN PIC X(250).
          05 FILLER PIC X VALUE "|".
          05 PL-TOTAL PIC 9(7).99.
          05 FILLER PIC X VALUE "|".
          05 PL-ESTADO PIC X(12).
          05 FILLER PIC X VALUE "|".
          05 PL-STRIPE PIC X(120).
       WORKING-STORAGE SECTION.
       COPY COMMON.
       01 WS-FS PIC XX.
       01 WS-LINE PIC X(600).
       01 WS-UID-STR PIC X(10).
       01 WS-UID PIC 9(6).
       01 WS-EOF PIC X VALUE "N".
       PROCEDURE DIVISION.
       MAIN-PARA.
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-UID-STR
           MOVE WS-UID-STR TO WS-UID

           OPEN INPUT PEDIDOS-FILE
           IF WS-FS = "35"
               DISPLAY "END"
               STOP RUN
           END-IF

           PERFORM UNTIL WS-EOF = "S"
               READ PEDIDOS-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       IF PL-UID = WS-UID
                           MOVE PL-TOTAL TO WS-MONEY-EDIT
                           DISPLAY "PEDIDO|" FUNCTION TRIM(PL-ID)
                                   "|" PL-FECHA
                                   "|" FUNCTION TRIM(PL-RESUMEN)
                                   "|" FUNCTION TRIM(WS-MONEY-EDIT)
                                   "|" FUNCTION TRIM(PL-ESTADO)
                       END-IF
               END-READ
           END-PERFORM
           CLOSE PEDIDOS-FILE
           DISPLAY "END"
           STOP RUN.
