@echo off
setlocal
cd /d "%~dp0"
where.exe npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Install Node.js with npm first.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\next.cmd" (
  call npm.cmd ci --ignore-scripts
  if errorlevel 1 goto failed
)
if not exist "gateway\node_modules\.bin\ts-node.cmd" (
  call npm.cmd ci --prefix gateway --ignore-scripts
  if errorlevel 1 goto failed
)
echo Open http://127.0.0.1:3000 when ready. Press Ctrl+C to stop.
call npm.cmd run dev:all
if not errorlevel 1 exit /b 0

:failed
echo Check the error above. See docs/setup.md for port and service settings.
pause
exit /b 1
