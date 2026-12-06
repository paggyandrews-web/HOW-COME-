@echo off
cd /d "C:\CORNER STONE\cornerstone-app"

:: 5 Dec 2026: free sample PDF for the Rs 249 LD Typist GK book ("See before you buy" on its store page). Website only.
del ".git\HEAD.lock" 2>nul
del ".git\index.lock" 2>nul
git add public/samples/ld-typist-gk-sample.pdf src/pages/Store.jsx "PUSH LD TYPIST GK SAMPLE.bat"
git commit -m "Store: free sample for the LD Typist GK book"
git push

echo.
echo Done! In 2-3 minutes check https://howcome.in/store?p=ldtypist-gk-2026
echo Press any key to close.
pause >nul
