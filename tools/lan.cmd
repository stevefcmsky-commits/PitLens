@echo off
setlocal
cd /d "%~dp0"
node lan.mjs --open %1
if errorlevel 1 pause
