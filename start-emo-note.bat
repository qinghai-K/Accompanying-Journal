@echo off
setlocal
chcp 65001 >nul

cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-stardust.ps1"

echo.
echo Press any key to close this launcher window.
pause >nul
