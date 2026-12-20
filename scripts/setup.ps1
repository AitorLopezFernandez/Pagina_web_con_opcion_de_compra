# Prepara el entorno: comprueba Node y WSL, instala GnuCOBOL si falta y compila los programas COBOL.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Convert-ToWslPath {
    param([string]$WindowsPath)
    $p = $WindowsPath -replace '\\', '/'
    if ($p -match '^([A-Za-z]):/(.*)$') {
        return "/mnt/$($matches[1].ToLower())/$($matches[2])"
    }
    return $p
}

function Quote-Bash {
    param([string]$Value)
    return "'" + ($Value -replace "'", "'\''") + "'"
}

Write-Host '== Configuracion del proyecto ==' -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error 'Node.js no esta instalado. Instala Node.js 18 o superior.'
}
Write-Host ("Node.js: " + (node --version))

if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
    Write-Error 'WSL no esta disponible. Instala WSL2 con Ubuntu (wsl --install -d Ubuntu).'
}

$distro = 'Ubuntu'
$wslRoot = Convert-ToWslPath $root
$qRoot = Quote-Bash $wslRoot

Write-Host 'Comprobando GnuCOBOL en WSL (Ubuntu)...' -ForegroundColor Cyan
$check = & wsl.exe -d $distro -- bash -lc 'command -v cobc >/dev/null 2>&1 && echo OK || echo MISSING' 2>$null
if (($check | Out-String).Trim() -ne 'OK') {
    Write-Host 'GnuCOBOL no esta instalado. Instalando con apt-get...' -ForegroundColor Yellow
    & wsl.exe -d $distro -u root -- bash -lc 'apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq gnucobol'
}

Write-Host 'Compilando programas COBOL...' -ForegroundColor Cyan
$build = & wsl.exe -d $distro -- bash -lc "cd $qRoot && chmod +x cobol/build.sh && ./cobol/build.sh" 2>&1
$build | ForEach-Object { Write-Host $_ }

$missing = @()
foreach ($prog in @('REGISTRO', 'USUARIO', 'COTIZAR', 'CONFIRMAR', 'PEDIDOS')) {
    $bin = Join-Path $root "cobol\bin\$prog"
    if (-not (Test-Path $bin)) { $missing += $prog }
}
if ($missing.Count -gt 0) {
    Write-Error ("No se compilaron estos programas COBOL: " + ($missing -join ', ') + ". Revisa la salida anterior.")
}

$dataDir = Join-Path $root 'data'
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }
foreach ($file in @('usuarios.dat', 'cotizaciones.dat', 'pedidos.dat')) {
    $path = Join-Path $dataDir $file
    if (-not (Test-Path $path)) {
        [System.IO.File]::WriteAllText($path, '', [System.Text.Encoding]::ASCII)
    }
}

$envFile = Join-Path $root '.env'
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $root '.env.example') $envFile
    Write-Host 'Se ha creado .env a partir de .env.example. Rellena tus claves de Stripe para activar los pagos.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'Entorno listo.' -ForegroundColor Green
Write-Host 'Arranca el servidor con: powershell -ExecutionPolicy Bypass -File scripts/start.ps1'
Write-Host 'O haz doble clic en iniciar.bat'
