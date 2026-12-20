@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22 or 24 LTS from https://nodejs.org/ and restart.
 pause
 exit /b 1
)
if not exist "node_modules\@electric-sql\pglite\package.json" (
 call npm ci --ignore-scripts --no-audit --no-fund
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
set "GUEST_BOOKING=1"
echo Staff: http://127.0.0.1:8787/
echo Guest: http://127.0.0.1:8787/book
node server.mjs
pause
