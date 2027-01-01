@echo off
setlocal
set CSC_IDENTITY_AUTO_DISCOVERY=false
echo === Building Alpine M3 Drift & Plow v0.1 Beta Windows EXE ===
call npm install --legacy-peer-deps
if errorlevel 1 goto :err
call npm run build
if errorlevel 1 goto :err
if exist desktop-build rmdir /s /q desktop-build
mkdir desktop-build
xcopy /E /I /Y dist desktop-build\dist >nul
xcopy /E /I /Y electron desktop-build\electron >nul
> desktop-build\package.json echo {"name":"alpine-m3-drift-plow","productName":"Alpine M3 Drift ^& Plow","version":"0.1.0-beta.1","description":"3D isometric BMW M3 Competition snow-plowing and drifting game","author":"Alpine M3 Dev","main":"electron/main.cjs","build":{"appId":"com.alpinem3.driftplow","productName":"Alpine M3 Drift ^& Plow","npmRebuild":false,"asar":true,"directories":{"output":"release"},"files":["dist/**/*","electron/**/*","package.json"],"win":{"target":[{"target":"portable","arch":["x64"]}],"signAndEditExecutable":false,"artifactName":"Alpine-M3-Drift-Plow-v0.1-beta.exe"}}}
pushd desktop-build
call npm install --save-dev --legacy-peer-deps electron@33.2.0 electron-builder@25.1.8
if errorlevel 1 (popd & goto :err)
call npx electron-builder --win portable --x64 --publish never
if errorlevel 1 (popd & goto :err)
popd
if not exist release mkdir release
copy /Y desktop-build\release\Alpine-M3-Drift-Plow-v0.1-beta.exe release\Alpine-M3-Drift-Plow-v0.1-beta.exe >nul
echo.
echo Done! Your standalone EXE is ready in: release\Alpine-M3-Drift-Plow-v0.1-beta.exe
pause
exit /b 0
:err
echo Build failed. Make sure Node.js 20+ is installed.
pause
exit /b 1
