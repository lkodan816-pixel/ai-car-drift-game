@echo off
setlocal
echo === Building Alpine M3 Drift & Plow Windows EXE ===
call npm install
if errorlevel 1 goto :err
call npm run build
if errorlevel 1 goto :err
call npm install --no-save electron@33.2.0 electron-builder@25.1.8
if errorlevel 1 goto :err
call npx electron-builder --win portable --config electron-builder.json
if errorlevel 1 goto :err
echo.
echo Done! Your standalone EXE is ready in: release\Alpine-M3-Drift-Plow-v0.1-beta.exe
pause
exit /b 0
:err
echo Build failed. Make sure Node.js 20+ is installed.
pause
exit /b 1
