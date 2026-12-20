@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js no esta instalado. Instala Node.js 18 o superior desde https://nodejs.org
  pause
  exit /b 1
)

if not exist ".env" (
  copy /Y ".env.example" ".env" >nul
  echo Se ha creado el archivo .env. Rellena tus claves de Stripe para activar los pagos.
)

if not exist "cobol\bin\REGISTRO" (
  echo Compilando el backend COBOL por primera vez...
  powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\setup.ps1"
  if errorlevel 1 (
    echo No se pudo preparar el entorno COBOL. Revisa los mensajes anteriores.
    pause
    exit /b 1
  )
)

title Aitor Lopez Fernandez - Portfolio
echo.
echo Iniciando servidor en http://localhost:3000 ...
echo Pulsa Ctrl+C para detenerlo.
echo.
node server\server.js
if errorlevel 1 (
  echo.
  echo El servidor se ha detenido con errores.
  pause
)
endlocal
