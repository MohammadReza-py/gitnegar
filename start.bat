@echo off
cd /d "%~dp0"
title GitNegar
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required. Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
node server.js --desktop
if errorlevel 1 pause
