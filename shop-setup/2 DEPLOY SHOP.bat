@echo off
chcp 65001 >nul
cd /d "%~dp0"
set FUNCTIONS_DISCOVERY_TIMEOUT=120
where node >nul 2>nul || (echo Node.js is not installed. Opening the download page - install the LTS version, then run this again. & start https://nodejs.org/en/download & pause & exit /b)
where python >nul 2>nul || (echo Python is not installed. Opening the download page - install Python 3.12 and TICK "Add python.exe to PATH", then run this again. & start https://www.python.org/downloads/ & pause & exit /b)
python shop_setup.py deploy
