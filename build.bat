@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required. Install it from https://nodejs.org/
  exit /b 1
)
node server.js --build
if errorlevel 1 exit /b %errorlevel%
echo.
echo ZIP created at dist\six-agent-software-studio.zip
pause
