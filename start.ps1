# otaku-shelf 一键启动脚本
# - 自动寻找可用端口（后端从 8000、前端从 5173 起递增）
# - 首次运行会自动创建 venv / 安装依赖
# - 在两个独立窗口分别启动后端和前端，并自动打开浏览器

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'

function Test-PortFree {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return -not $conn
}

function Get-FreePort {
    param([int]$Start, [int]$Range = 100)
    for ($p = $Start; $p -lt $Start + $Range; $p++) {
        if (Test-PortFree -Port $p) { return $p }
    }
    throw "在 $Start ~ $($Start+$Range) 范围内找不到空闲端口"
}

Write-Host '==============================' -ForegroundColor Cyan
Write-Host '  otaku-shelf  一键启动' -ForegroundColor Cyan
Write-Host '==============================' -ForegroundColor Cyan

# 1) 检查 / 安装后端依赖
$venvPython = Join-Path $backendDir '.venv\Scripts\python.exe'
if (-not (Test-Path $venvPython)) {
    Write-Host '[setup] 创建 Python 虚拟环境...' -ForegroundColor Yellow
    python -m venv (Join-Path $backendDir '.venv')
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install -r (Join-Path $backendDir 'requirements.txt')
}

# 2) 检查 / 安装前端依赖
if (-not (Test-Path (Join-Path $frontendDir 'node_modules'))) {
    Write-Host '[setup] 安装前端依赖 (npm install)...' -ForegroundColor Yellow
    Push-Location $frontendDir
    npm install
    Pop-Location
}

# 3) 寻找可用端口
$backendPort = Get-FreePort -Start 8000
$frontendPort = Get-FreePort -Start 5173
if ($frontendPort -eq $backendPort) { $frontendPort = Get-FreePort -Start ($backendPort + 1) }

Write-Host ''
Write-Host "后端端口:  $backendPort" -ForegroundColor Green
Write-Host "前端端口:  $frontendPort" -ForegroundColor Green
Write-Host ''

# 4) 启动后端（新窗口）
$backendCmd = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf · backend (port $backendPort)'
`$env:BACKEND_PORT = '$backendPort'
Set-Location '$backendDir'
& '$venvPython' main.py
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $backendCmd | Out-Null

# 5) 启动前端（新窗口）
Start-Sleep -Seconds 1
$frontendCmd = @"
`$Host.UI.RawUI.WindowTitle = 'otaku-shelf · frontend (port $frontendPort)'
`$env:BACKEND_PORT = '$backendPort'
`$env:FRONTEND_PORT = '$frontendPort'
Set-Location '$frontendDir'
npm run dev -- --port $frontendPort
"@
Start-Process powershell -ArgumentList '-NoExit', '-NoProfile', '-Command', $frontendCmd | Out-Null

# 6) 等几秒后打开浏览器
Write-Host '等待服务启动...' -ForegroundColor DarkGray
Start-Sleep -Seconds 4
$url = "http://localhost:$frontendPort"
Write-Host "打开浏览器: $url" -ForegroundColor Cyan
Start-Process $url

Write-Host ''
Write-Host '已在两个新窗口启动后端 / 前端。关闭那两个窗口即可停止服务。' -ForegroundColor DarkGray
Start-Sleep -Seconds 2
