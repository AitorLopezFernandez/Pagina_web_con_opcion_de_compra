       IDENTIFICATION DIVISION.
       PROGRAM-ID. REGISTRO.
       AUTHOR. AITOR LOPEZ FERNANDEZ.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT USUARIOS-FILE ASSIGN TO "data/usuarios.dat"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-FS.
       DATA DIVISION.
       FILE SECTION.
       FD USUARIOS-FILE.
       01 USUARIO-LINE.
          05 UL-ID PIC 9(6).
          05 UL-SEP1 PIC X.
          05 UL-NOMBRE PIC X(80).
          05 UL-SEP2 PIC X.
          05 UL-EMAIL PIC X(120).
          05 UL-SEP3 PIC X.
          05 UL-HASH PIC X(200).
          05 UL-SEP4 PIC X.
          05 UL-FECHA PIC X(19).
       WORKING-STORAGE SECTION.
       COPY COMMON.
       01 WS-FS PIC XX.
       01 WS-LINE PIC X(600).
       01 WS-NOMBRE PIC X(80).
       01 WS-EMAIL PIC X(120).
       01 WS-HASH PIC X(200).
       01 WS-EXISTS PIC X VALUE "N".
       01 WS-EOF PIC X VALUE "N".
       01 WS-MAX-ID PIC 9(6) VALUE 0.
       01 WS-NEW-ID PIC 9(6).
       PROCEDURE DIVISION.
       MAIN-PARA.
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-NOMBRE
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-EMAIL
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-HASH

           PERFORM INICIALIZAR-FECHA

           OPEN INPUT USUARIOS-FILE
           IF WS-FS = "35"
               OPEN OUTPUT USUARIOS-FILE
               CLOSE USUARIOS-FILE
               OPEN INPUT USUARIOS-FILE
           END-IF

           PERFORM LEER-USUARIOS
           CLOSE USUARIOS-FILE

           IF WS-EXISTS = "S"
               DISPLAY "ERROR|EMAIL_EXISTE|Ya existe una cuenta con ese email"
               STOP RUN
           END-IF

           COMPUTE WS-NEW-ID = WS-MAX-ID + 1

           OPEN EXTEND USUARIOS-FILE
           MOVE WS-NEW-ID TO UL-ID
           MOVE WS-NOMBRE TO UL-NOMBRE
           MOVE WS-EMAIL TO UL-EMAIL
           MOVE WS-HASH TO UL-HASH
           MOVE WS-TIMESTAMP TO UL-FECHA
           MOVE "|" TO UL-SEP1 UL-SEP2 UL-SEP3 UL-SEP4
           WRITE USUARIO-LINE
           CLOSE USUARIOS-FILE

           DISPLAY "OK|" WS-NEW-ID "|" FUNCTION TRIM(WS-NOMBRE)
                   "|" FUNCTION TRIM(WS-EMAIL)
           STOP RUN.

       LEER-USUARIOS.
           PERFORM UNTIL WS-EOF = "S"
               READ USUARIOS-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       IF FUNCTION LOWER-CASE(FUNCTION TRIM(UL-EMAIL))
                          = FUNCTION LOWER-CASE(FUNCTION TRIM(WS-EMAIL))
                           MOVE "S" TO WS-EXISTS
                       END-IF
                       IF UL-ID > WS-MAX-ID
                           MOVE UL-ID TO WS-MAX-ID
                       END-IF
               END-READ
           END-PERFORM.

       COPY UTILIDADES.
