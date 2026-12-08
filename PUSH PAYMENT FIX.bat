@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 8 Dec 2026: fix "Something went wrong. Please try again." on Pay - orders without a coupon crashed (price - None).
echo === 1/2 Deploying the shop server (the fix) ===
call "shop-setup\2 DEPLOY SHOP.bat"
cd /d "C:\CORNER STONE\cornerstone-app"
echo === 2/2 Saving to GitHub ===
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add functions/main.py "PUSH PAYMENT FIX.bat"
git commit -m "Shop: fix create_order crash when no coupon is used"
git push
echo.
echo Done! Try paying again on https://howcome.in/store
pause >nul
