@echo off
chcp 65001 >nul
cd /d "%~dp0"
"..\functions\venv\Scripts\python.exe" change_member_email.py
pause
