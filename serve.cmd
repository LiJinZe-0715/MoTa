@echo off
rem Double-click to start the local server for MoTa2 (see serve.ps1). Extra args are passed through, e.g. serve.cmd -Port 9000
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
if errorlevel 1 pause
