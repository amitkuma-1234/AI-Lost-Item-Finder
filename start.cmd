@echo off
rem Double-click to start Blifark AI on this computer. Close this window to stop it.
cd /d "%~dp0"
if not exist node_modules call npm install
node scripts\local.mjs --open
pause
