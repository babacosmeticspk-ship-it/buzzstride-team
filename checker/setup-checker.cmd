@echo off
title Buzzstride office checker setup
cd /d "%~dp0"
if not exist "%~dp0office-checker.ps1" (
  echo office-checker.ps1 must be in the same folder as this file.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -Path '%~dp0' | Unblock-File"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0office-checker.ps1" -Setup
echo.
pause
