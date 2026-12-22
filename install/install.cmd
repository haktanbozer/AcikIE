@echo off
set "ACIKIE_SELF=%~f0"
rem Yonetici degilse izin isteyip kendini yeniden baslatir.
fltmc >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath $env:ComSpec -ArgumentList '/c', ('\"\"' + $env:ACIKIE_SELF + '\"\"') -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install.ps1" -Source "%~dp0."
pause
