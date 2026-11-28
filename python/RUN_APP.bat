@echo off
setlocal EnableExtensions
rem ================================================================
rem   RUN_APP.bat  -  one click to open Dawai Dost
rem   Internet ON  : opens the online app (https://dawai-dost-delta.vercel.app)
rem                  in its own app window, like a real installed app.
rem   Internet OFF : starts the Python app on this laptop instead.
rem   To force the laptop version, double-click RUN_APP_OFFLINE.bat
rem ================================================================
set "APP_NAME=Dawai Dost"
set "APP_ID=DawaiDost"
set "ONLINE_URL=https://dawai-dost-delta.vercel.app"
set "CHECK_WORD=Dawai Dost"
set "PORT=8501"
rem 1 = full screen (press F11 to leave), 0 = big window
set "FULLSCREEN=0"

cd /d "%~dp0"
if /i not "%~1"=="go" (
  start "%APP_NAME%" /min cmd /c ""%~f0" go %~1"
  exit /b
)
set "MODE=%~2"
title %APP_NAME% - starting...

rem ---- find Chrome, else Edge ----
set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

rem Own browser profile: remembers "Allow microphone/camera" and the app's saved data.
set "PROFILE=%LocalAppData%\VPPS-Apps\%APP_ID%"
set "WINDOW=--start-maximized"
if "%FULLSCREEN%"=="1" set "WINDOW=--start-fullscreen"

if /i "%MODE%"=="offline" goto LOCAL

rem ---- is the online app reachable? (8 second check) ----
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 8 '%ONLINE_URL%'; if ($r.Content -match '%CHECK_WORD%') { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
if errorlevel 1 goto LOCAL

call :OPEN "%ONLINE_URL%"
exit /b 0

:LOCAL
rem ---- no internet: run the Python app on this laptop ----
set "PY="
where py >nul 2>nul && set "PY=py"
if not defined PY where python >nul 2>nul && set "PY=python"
if not defined PY (
  call :POPUP "No internet, and Python is not installed. Connect to Wi-Fi or a hotspot, then try again."
  exit /b 1
)
rem Already running? Then just open it.
call :WAIT 1 && goto SHOWLOCAL
start "%APP_NAME% engine - keep open" /min cmd /c "%PY% -m streamlit run app.py --server.headless true --server.port %PORT% --browser.gatherUsageStats false"
call :WAIT 60 || (
  call :POPUP "The laptop version did not start. Run 1_install.bat once, then try again."
  exit /b 1
)
:SHOWLOCAL
call :OPEN "http://localhost:%PORT%"
exit /b 0

:OPEN
if defined BROWSER (
  start "" "%BROWSER%" --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check %WINDOW% --app=%~1
) else (
  start "" "%~1"
)
exit /b 0

:WAIT
powershell -NoProfile -ExecutionPolicy Bypass -Command "$end=(Get-Date).AddSeconds(%~1); do { try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://localhost:%PORT%/_stcore/health'; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 700 } while ((Get-Date) -lt $end); exit 1" >nul 2>nul
exit /b %errorlevel%

:POPUP
powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('%~1', '%APP_NAME%') | Out-Null"
exit /b 0
