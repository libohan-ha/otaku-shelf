@echo off
chcp 65001 >nul
cd /d "%~dp0backend"
if not exist ".venv" (
    echo [setup] creating venv...
    python -m venv .venv
    call .venv\Scripts\activate
    pip install -r requirements.txt
) else (
    call .venv\Scripts\activate
)
echo [run] starting FastAPI on http://127.0.0.1:8000
python main.py
pause
