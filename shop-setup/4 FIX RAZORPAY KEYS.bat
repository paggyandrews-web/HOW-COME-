@echo off
chcp 65001 >nul
cd /d "%~dp0"
set FUNCTIONS_DISCOVERY_TIMEOUT=120
python shop_setup.py rzpkeys
