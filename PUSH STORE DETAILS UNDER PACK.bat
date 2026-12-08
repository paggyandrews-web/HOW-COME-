@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 8 Dec 2026: store - the chosen pack's details now open right under that pack (not at the bottom of the list).
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add src/pages/Store.jsx "PUSH STORE DETAILS UNDER PACK.bat"
git commit -m "Store: show pack details right under the chosen pack"
git push

echo.
echo Done! In 2-3 minutes check https://howcome.in/store
echo Press any key to close.
pause >nul
