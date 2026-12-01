@echo off
chcp 65001 >nul
cd /d "%~dp0"
"..\functions\venv\Scripts\python.exe" wa_subscribe.py
pause
