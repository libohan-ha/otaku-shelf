# otaku-shelf 一键启动脚本
# 自动检测端口、安装依赖、启动前后端

# === UTF-8 输出 ===
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.UTF8Encoding]::new()
    chcp 65001 > $null
} catch {}

$ErrorActionPreference = 'Stop'
trap {
    Write-Host ''
    Write-Host '========= 发生错误 =========' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.InvocationInfo) {
        Write-Host ("位置: 第 {0} 行" -f $_.InvocationInfo.ScriptLineNumber) -ForegroundColor DarkGray
    }
    Write-Host '============================' -ForegroundColor Red
    Read-Host '按回车键退出'
    exit 1
}

$root = $PSScriptRoot
if (-not $root) { $root = Split-Path -Parent $MyInvocation.MyCommand.Path }
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'

Write-Host '==============================' -ForegroundColor Cyan
Write-Host '  otaku-shelf  一键启动' -ForegroundColor Cyan
Write-Host '==============================' -ForegroundColor Cyan
Write-Host "项目目录: $root" -ForegroundColor DarkGray
Write-Host ''

# === 工具函数 ===
function Test-PortFree([int]$Port) {
    -not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}
function Get-FreePort([int]$Start) {
    for ($p = $Start; $p -lt $Start + 100; $p++) {
        if (Test-PortFree $p) { return $p }
    }
    throw "在 $Start ~ $($Start+100) 范围内找不到空闲端口"
}
function Invoke-CommandInDir {
    param([string]$Exe, [string[]]$Args, [string]$WorkDir, [string]$Hint)
    Write-Host ">> $Exe $($Args -join ' ')  (cwd: $WorkDir)" -ForegroundColor DarkGray
    $proc = Start-Process -FilePath $Exe -ArgumentList $Args `
        -WorkingDirectory $WorkDir -NoNewWindow -Wait -PassThru
    if ($proc.ExitCode -ne 0) {
        throw "$Hint 失败 (exit code: $($proc.ExitCode))"
    }
}

# === 检查 Python ===
$python = Get-Command python.exe -ErrorAction SilentlyContinue
if (-not $python) { throw '未检测到 python，请先安装 Python 3.9+ 并加入 PATH' }

# === 检查 Node / npm ===
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCmd) { throw '未检测到 npm，请先安装 Node.js 18+ 并加入 PATH' }
$npmPath = $npmCmd.Source

# === 1. 后端 venv 与依赖 ===
$venvPython = Join-Path $backendDir '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Write-Host '[setup] 创建 Python 虚拟环境...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $python.Source -Args @('-m', 'venv', '.venv') -WorkDir $backendDir -Hint 'python -m venv'
    Write-Host '[setup] 安装 Python 依赖...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $venvPython -Args @('-m', 'pip', 'install', '--upgrade', 'pip') -WorkDir $backendDir -Hint 'pip upgrade'
    Invoke-CommandInDir -Exe $venvPython -Args @('-m', 'pip', 'install', '-r', 'requirements.txt') -WorkDir $backendDir -Hint 'pip install'
}

# === 2. 前端依赖 ===
if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
    Write-Host '[setup] 安装前端依赖（npm install，可能需要几分钟）...' -ForegroundColor Yellow
    Invoke-CommandInDir -Exe $npmPath -Args @('install') -WorkDir $frontendDir -Hint 'npm install'
}

# === 3. 寻找空闲端口 ===
$backendPort = Get-FreePort 8000
$frontendPort = Get-FreePort 5173
if ($frontendPort -eq $backendPort) { $frontendPort = Get-FreePort ($backendPort + 1) }

Write-Host ''
Write-Host "Backend  : http://127.0.0.1:$backendPort" -ForegroundColor Green
Write-Host "Frontend : http://localhost:$frontendPort" -ForegroundColor Green
Write-Host ''

# === 4. 启动后端（新窗口）===
$backendInner = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf · backend ($backendPort)'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
`$env:BACKEND_PORT = '$backendPort'
Set-Location -LiteralPath '$backendDir'
& '$venvPython' main.py
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $backendInner | Out-Null

Start-Sleep -Seconds 1

# === 5. 启动前端（新窗口）===
$frontendInner = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf · frontend ($frontendPort)'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
`$env:BACKEND_PORT = '$backendPort'
`$env:FRONTEND_PORT = '$frontendPort'
Set-Location -LiteralPath '$frontendDir'
& '$npmPath' run dev -- --port $frontendPort
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $frontendInner | Out-Null

# === 6. 等待并打开浏览器 ===
Write-Host '等待服务启动...' -ForegroundColor DarkGray
Start-Sleep -Seconds 5
$url = "http://localhost:$frontendPort"
Write-Host "打开浏览器: $url" -ForegroundColor Cyan
Start-Process $url

Write-Host ''
Write-Host '已在两个新窗口启动后端/前端，关闭那两个窗口即停止服务。' -ForegroundColor DarkGray
Start-Sleep -Seconds 2
