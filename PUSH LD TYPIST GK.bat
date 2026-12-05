@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 5 Dec 2026: new Rs 249 product - LD Typist GK topic-wise book + Current Affairs topic-wise book FREE.
:: Step 1 tells the shop server about the new product, step 2 uploads the new book (Current Affairs is shared with the full pack, no upload), step 3 updates the website.
echo === 1/3 Deploying the shop server ===
call "shop-setup\2 DEPLOY SHOP.bat"
cd /d "C:\CORNER STONE\cornerstone-app"
echo === 2/3 Uploading the LD Typist GK book ===
call "shop-setup\3 UPLOAD BOOKS.bat"
cd /d "C:\CORNER STONE\cornerstone-app"
echo === 3/3 Updating the website ===
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add functions/products.json src/pages/Store.jsx scripts/page-meta.mjs "PUSH LD TYPIST GK.bat"
git commit -m "Store: Rs 249 LD Typist GK topic-wise book + Current Affairs book free"
git push

echo.
echo Done! In 2-3 minutes check https://howcome.in/store?p=ldtypist-gk-2026
echo Press any key to close.
pause >nul
