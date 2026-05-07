@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
echo.
echo [exit code: %ERRORLEVEL%]
pause
