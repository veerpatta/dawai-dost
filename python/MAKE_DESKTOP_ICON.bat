@echo off
rem Double-click ONCE. Puts a "Dawai Dost" icon on the Desktop.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'Dawai Dost.lnk')); $s.TargetPath='%~dp0RUN_APP.bat'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.IconLocation='%~dp0app_icon.ico'; $s.Description='Open Dawai Dost'; $s.Save()"
echo.
echo Done! Look on the Desktop for the "Dawai Dost" icon.
pause
