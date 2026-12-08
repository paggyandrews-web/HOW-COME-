@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 8 Dec 2026: Rs 9 offer - any 1 topic-wise book (not English / Malayalam), first purchase only, one per WhatsApp number,
:: ends Sunday 13 Dec 2026 11:59:59 PM IST. Countdown on the store + line on the Home shop card. Upgrade later by paying the difference.
:: Step 1 tells the shop server about the offer (no new books to upload), step 2 updates the website.
echo === 1/2 Deploying the shop server ===
call "shop-setup\2 DEPLOY SHOP.bat"
cd /d "C:\CORNER STONE\cornerstone-app"
echo === 2/2 Updating the website ===
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add functions/products.json functions/main.py src/pages/Store.jsx src/pages/Purchases.jsx src/pages/Home.jsx "PUSH 9 RUPEE OFFER.bat"
git commit -m "Store: Rs 9 any-1-topic-wise-book offer till Sun 13 Dec, with countdown"
git push

echo.
echo Done! In 2-3 minutes check https://howcome.in/store?p=topic9-offer-2026
echo Press any key to close.
pause >nul
