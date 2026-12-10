@echo off
title Buzzstride office checker setup
color 0A
echo.
echo  ============================================
echo     BUZZSTRIDE  -  Office Wi-Fi checker setup
echo  ============================================
echo.
set "D=%USERPROFILE%\Buzzstride"
if not exist "%D%" mkdir "%D%"
echo  Downloading the checker into %D% ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $b='https://babacosmeticspk-ship-it.github.io/buzzstride-team/checker/'; Invoke-WebRequest ($b+'office-checker.ps1') -OutFile (Join-Path $env:USERPROFILE 'Buzzstride\office-checker.ps1') -UseBasicParsing; Invoke-WebRequest ($b+'run-hidden.vbs') -OutFile (Join-Path $env:USERPROFILE 'Buzzstride\run-hidden.vbs') -UseBasicParsing"
if not exist "%D%\office-checker.ps1" (
  echo.
  echo  Could not download the checker. Check the internet and try again.
  pause
  exit /b 1
)
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%D%\office-checker.ps1" -Setup
echo.
echo  You can close this window now.
pause
