@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "release\DeskFlow-Portable.exe" (
  start "" "%~dp0release\DeskFlow-Portable.exe"
  exit /b 0
)
if not exist "out\main\index.js" (
  echo [DeskFlow] 首次构建中，请稍候...
  call pnpm run build
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0out\main\index.js"
