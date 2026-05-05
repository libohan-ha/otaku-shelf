@echo off
chcp 65001 >nul
cd /d "%~dp0frontend"
if not exist "node_modules" (
    echo [setup] installing dependencies...
    call npm install
)
echo [run] starting Vite on http://localhost:5173
call npm run dev
pause
