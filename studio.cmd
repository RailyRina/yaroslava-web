@echo off
rem Studio launcher. ASCII only on purpose: cmd.exe mangles non-ASCII
rem file names and batch text depending on the console code page.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js not found.
  echo   Install it from https://nodejs.org  and run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo   Studio:  http://127.0.0.1:4173/studio.html
echo   Site:    http://127.0.0.1:4173/gallery.html
echo.
echo   Keep this window open while you work. Close it to stop.
echo.

node server.js --open
echo.
pause
