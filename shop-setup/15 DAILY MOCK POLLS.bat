@echo off
chcp 65001 >nul
cd /d "%~dp0"
set FUNCTIONS_DISCOVERY_TIMEOUT=120
where python >nul 2>nul || (echo Python is not installed. & pause & exit /b)
python -m pip install --quiet requests
python telegram_daily_polls.py
pause
