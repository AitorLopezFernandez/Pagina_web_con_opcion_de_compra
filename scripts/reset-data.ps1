param([switch]$Force)

# Borra usuarios, cotizaciones, pedidos, auditoria y secreto de sesion.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $Force) {
    Write-Host 'Se borraran TODOS los usuarios, cotizaciones, pedidos, el registro de auditoria y el secreto de sesion.' -ForegroundColor Yellow
    $answer = Read-Host 'Escribe BORRAR para continuar'
    if ($answer -ne 'BORRAR') {
        Write-Host 'Operacion cancelada.'
        exit 0
    }
}

$dataDir = Join-Path $root 'data'
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }

foreach ($file in @('usuarios.dat', 'cotizaciones.dat', 'pedidos.dat')) {
    $path = Join-Path $dataDir $file
    [System.IO.File]::WriteAllText($path, '', [System.Text.Encoding]::ASCII)
}

foreach ($file in @('auditoria.log', '.secret')) {
    $path = Join-Path $dataDir $file
    if (Test-Path $path) { Remove-Item -Path $path -Force }
}

Write-Host 'Datos reiniciados correctamente.' -ForegroundColor Green
Write-Host 'Si el servidor estaba en marcha, reinicialo para invalidar las sesiones abiertas.'
