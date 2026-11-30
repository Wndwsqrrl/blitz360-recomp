@echo off
rem Runs the bundled read-only game-file check without changing any system setting.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Verify-GameFiles.ps1"
echo.
pause
