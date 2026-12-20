# Arranca el servidor Node.js (que ejecuta la logica COBOL a traves de WSL).
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error 'Node.js no esta instalado. Instala Node.js 18 o superior.'
}

if (-not (Test-Path (Join-Path $root 'cobol\bin\REGISTRO'))) {
    Write-Host 'Faltan los binarios COBOL. Ejecutando scripts/setup.ps1...' -ForegroundColor Yellow
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'setup.ps1')
}

$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $root '.env.example') $envFile
    Write-Host 'Se ha creado .env. Rellena tus claves de Stripe para activar los pagos.' -ForegroundColor Yellow
}

& node server/server.js
exit $LASTEXITCODE
