@echo off
setlocal
REM   run.bat            starts PANKH.exe, or the game in your browser if the app was not built
REM   run.bat web        always uses the browser and the local server
REM   run.bat engine     also starts the Intel Edge Engine (can be combined: run.bat web engine)
REM Ports: set PANKH_PORT (browser version, 8001) or PANKH_ENGINE_PORT (Edge Engine, 8765) first to change them.
cd /d "%~dp0"
if not defined PANKH_PORT set "WEBPORT=8001"
if defined PANKH_PORT set "WEBPORT=%PANKH_PORT%"
if not defined PANKH_ENGINE_PORT set "PANKH_ENGINE_PORT=8765"
set "WEB="
set "ENGINE="
for %%a in (%*) do (
  if /i "%%a"=="web" set "WEB=1"
  if /i "%%a"=="engine" set "ENGINE=1"
)

if not defined ENGINE goto :game
if not exist ".venv\Scripts\python.exe" ( echo Run setup.bat first. & pause & exit /b 1 )
if not exist "engine\models\face_landmarks_detector_fp16.xml" ( echo The Edge Engine models are missing. Run setup.bat first. & pause & exit /b 1 )
echo Starting the Intel Edge Engine on port %PANKH_ENGINE_PORT%...
start "PANKH Edge Engine" /min /d "%~dp0engine" "%~dp0.venv\Scripts\python.exe" main.py --device best --port %PANKH_ENGINE_PORT%
timeout /t 6 /nobreak >nul

:game
if defined WEB goto :web
if exist "desktop\release\PANKH.exe" (
  start "" "desktop\release\PANKH.exe"
  exit /b 0
)
if exist "PANKH.exe" (
  start "" "PANKH.exe"
  exit /b 0
)

:web
if not exist ".venv\Scripts\python.exe" ( echo Run setup.bat first. & pause & exit /b 1 )
if not exist "game\dist\index.html" ( echo The game is not built yet. Run setup.bat first. & pause & exit /b 1 )
echo.
echo  PANKH is starting at http://localhost:%WEBPORT%
echo  Keep this window open while you play. Close it to stop the game.
echo.
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:%WEBPORT%"
".venv\Scripts\python.exe" -m uvicorn server.app.main:app --port %WEBPORT% --log-level warning
if errorlevel 1 (
  echo.
  echo  The server stopped. If port %WEBPORT% is in use, run:  set PANKH_PORT=8002  and then  run.bat web
  pause
)
