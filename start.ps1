# otaku-shelf one-click startup script
# Auto-detect ports, install dependencies, and start backend/frontend

# === UTF-8 output ===
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.UTF8Encoding]::new()
    chcp 65001 > $null
} catch {}

$ErrorActionPreference = 'Stop'
trap {
    Write-Host ''
    Write-Host '========= Error =========' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.InvocationInfo) {
        Write-Host ("Location: line {0}" -f $_.InvocationInfo.ScriptLineNumber) -ForegroundColor DarkGray
    }
    Write-Host '=======================' -ForegroundColor Red
    Read-Host 'Press Enter to exit'
    exit 1
}

$root = $PSScriptRoot
if (-not $root) { $root = Split-Path -Parent $MyInvocation.MyCommand.Path }
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'

Write-Host '==============================' -ForegroundColor Cyan
Write-Host '  otaku-shelf  startup' -ForegroundColor Cyan
Write-Host '==============================' -ForegroundColor Cyan
Write-Host "Project dir: $root" -ForegroundColor DarkGray
Write-Host ''

# === Helpers ===
function Test-PortFree([int]$Port) {
    -not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}
function Get-FreePort([int]$Start) {
    for ($p = $Start; $p -lt $Start + 100; $p++) {
        if (Test-PortFree $p) { return $p }
    }
    throw "No free port found in range $Start ~ $($Start+100)"
}
function Invoke-CommandInDir {
    param([string]$Exe, [string[]]$Args, [string]$WorkDir, [string]$Hint)
    Write-Host ">> $Exe $($Args -join ' ')  (cwd: $WorkDir)" -ForegroundColor DarkGray
    $proc = Start-Process -FilePath $Exe -ArgumentList $Args `
        -WorkingDirectory $WorkDir -NoNewWindow -Wait -PassThru
    if ($proc.ExitCode -ne 0) {
        throw "$Hint failed (exit code: $($proc.ExitCode))"
    }
}

# === Check Python ===
$python = Get-Command python.exe -ErrorAction SilentlyContinue
if (-not $python) { throw 'python was not found. Please install Python 3.9+ and add it to PATH.' }

# === Check Node / npm ===
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCmd) { throw 'npm was not found. Please install Node.js 18+ and add it to PATH.' }
$npmPath = $npmCmd.Source

# === 1. Backend venv and dependencies ===
$venvPython = Join-Path $backendDir '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Write-Host '[setup] Creating Python virtual environment...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $python.Source -Args @('-m', 'venv', '.venv') -WorkDir $backendDir -Hint 'python -m venv'
    Write-Host '[setup] Installing Python dependencies...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $venvPython -Args @('-m', 'pip', 'install', '--upgrade', 'pip') -WorkDir $backendDir -Hint 'pip upgrade'
    Invoke-CommandInDir -Exe $venvPython -Args @('-m', 'pip', 'install', '-r', 'requirements.txt') -WorkDir $backendDir -Hint 'pip install'
}

# === 2. Frontend dependencies ===
if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
    Write-Host '[setup] Installing frontend dependencies. This may take a few minutes...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $npmPath -Args @('install') -WorkDir $frontendDir -Hint 'npm install'
}

# === 3. Find free ports ===
$backendPort = Get-FreePort 8000
$frontendPort = Get-FreePort 5173
if ($frontendPort -eq $backendPort) { $frontendPort = Get-FreePort ($backendPort + 1) }

Write-Host ''
Write-Host "Backend  : http://127.0.0.1:$backendPort" -ForegroundColor Green
Write-Host "Frontend : http://localhost:$frontendPort" -ForegroundColor Green
Write-Host ''

# === 4. Start backend in a new window ===
$backendInner = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf backend ($backendPort)'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
`$env:BACKEND_PORT = '$backendPort'
Set-Location -LiteralPath '$backendDir'
& '$venvPython' main.py
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $backendInner | Out-Null

Start-Sleep -Seconds 1

# === 5. Start frontend in a new window ===
$frontendInner = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf frontend ($frontendPort)'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
`$env:BACKEND_PORT = '$backendPort'
`$env:FRONTEND_PORT = '$frontendPort'
Set-Location -LiteralPath '$frontendDir'
& '$npmPath' run dev -- --port $frontendPort
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $frontendInner | Out-Null

# === 6. Wait and open browser ===
Write-Host 'Waiting for services to start...' -ForegroundColor DarkGray
Start-Sleep -Seconds 5
$url = "http://localhost:$frontendPort"
Write-Host "Opening browser: $url" -ForegroundColor Cyan
Start-Process $url

Write-Host ''
Write-Host 'Backend and frontend are running in two new windows. Close those windows to stop services.' -ForegroundColor DarkGray
Start-Sleep -Seconds 2
