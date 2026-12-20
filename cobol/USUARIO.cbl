       IDENTIFICATION DIVISION.
       PROGRAM-ID. USUARIO.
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
          05 FILLER PIC X VALUE "|".
          05 UL-NOMBRE PIC X(80).
          05 FILLER PIC X VALUE "|".
          05 UL-EMAIL PIC X(120).
          05 FILLER PIC X VALUE "|".
          05 UL-HASH PIC X(200).
          05 FILLER PIC X VALUE "|".
          05 UL-FECHA PIC X(19).
       WORKING-STORAGE SECTION.
       COPY COMMON.
       01 WS-FS PIC XX.
       01 WS-LINE PIC X(600).
       01 WS-EMAIL PIC X(120).
       01 WS-EOF PIC X VALUE "N".
       01 WS-FOUND PIC X VALUE "N".
       PROCEDURE DIVISION.
       MAIN-PARA.
           ACCEPT WS-LINE
           MOVE WS-LINE TO WS-EMAIL

           OPEN INPUT USUARIOS-FILE
           IF WS-FS = "35"
               DISPLAY "ERROR|NO_ENCONTRADO|Usuario no encontrado"
               STOP RUN
           END-IF

           PERFORM UNTIL WS-EOF = "S" OR WS-FOUND = "S"
               READ USUARIOS-FILE
                   AT END MOVE "S" TO WS-EOF
                   NOT AT END
                       IF FUNCTION LOWER-CASE(FUNCTION TRIM(UL-EMAIL))
                          = FUNCTION LOWER-CASE(FUNCTION TRIM(WS-EMAIL))
                           MOVE "S" TO WS-FOUND
                           DISPLAY "OK|" UL-ID "|" FUNCTION TRIM(UL-NOMBRE)
                                   "|" FUNCTION TRIM(UL-EMAIL)
                                   "|" FUNCTION TRIM(UL-HASH)
                                   "|" UL-FECHA
                       END-IF
               END-READ
           END-PERFORM

           CLOSE USUARIOS-FILE
           IF WS-FOUND = "N"
               DISPLAY "ERROR|NO_ENCONTRADO|Usuario no encontrado"
           END-IF
           STOP RUN.
