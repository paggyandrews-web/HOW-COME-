@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 6 Dec 2026: one-time coupon codes at checkout + Rs 100 off LD Typist GK for gokulsp258@gmail.com
echo === 1/3 Deploying the shop server ===
call "shop-setup\2 DEPLOY SHOP.bat"
cd /d "C:\CORNER STONE\cornerstone-app"
echo === 2/3 Creating coupon TYPIST100 ===
"functions\venv\Scripts\python.exe" "shop-setup\make_coupon.py" TYPIST100 100 ldtypist-gk-2026 gokulsp258@gmail.com
echo === 3/3 Updating the website ===
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add functions/main.py src/pages/Store.jsx src/utils/shop.js shop-setup/make_coupon.py "shop-setup/13 MAKE COUPON.bat" "PUSH COUPON.bat" public/samples/ld-typist-gk-sample.pdf "PUSH LD TYPIST GK SAMPLE.bat"
git commit -m "Store: one-time coupon codes at checkout"
git push

echo.
echo Done! In 2-3 minutes the coupon box shows on https://howcome.in/store?p=ldtypist-gk-2026
echo Press any key to close.
pause >nul
