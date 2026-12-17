@echo off
setlocal
REM PANKH setup for Windows. Needs internet once; afterwards everything runs offline.
cd /d "%~dp0"
echo.
echo  PANKH setup
echo  ===========
echo.

REM ---- Node.js 20.19+ or 22.12+
where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js was not found. Install the LTS version from https://nodejs.org and run setup.bat again.
  goto :fail
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit((a===20&&b>=19)||(a===22&&b>=12)||a>=23?0:1)"
if errorlevel 1 (
  echo [X] This Node.js is too old. PANKH needs 20.19 or newer. Install the LTS version from https://nodejs.org and run setup.bat again.
  goto :fail
)
for /f "delims=" %%v in ('node --version') do echo [ok] Node.js %%v

REM ---- Python 3.11 (3.10 and 3.12 work too)
set "PY="
for %%v in (3.11 3.12 3.10) do if not defined PY (
  py -%%v -c "import sys" >nul 2>nul && set "PY=py -%%v"
)
if not defined PY (
  python -c "import sys;sys.exit(0 if (3,10)<=sys.version_info[:2]<=(3,12) else 1)" >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo [X] Python 3.11 was not found. Install the 64-bit version from https://www.python.org/downloads/ ^(tick "Add python.exe to PATH"^) and run setup.bat again.
  goto :fail
)
for /f "delims=" %%v in ('%PY% --version') do echo [ok] %%v

echo.
echo [1/5] Python packages for the local server...
if not exist ".venv\Scripts\python.exe" %PY% -m venv .venv
if not exist ".venv\Scripts\python.exe" goto :fail
".venv\Scripts\python.exe" -m pip install --quiet --upgrade pip
".venv\Scripts\python.exe" -m pip install --quiet -r server\requirements.txt
if errorlevel 1 goto :fail

echo [2/5] Game (downloads the face and voice models once)...
pushd game
call npm ci --no-audit --no-fund
if errorlevel 1 ( popd & goto :fail )
call npm run build
if errorlevel 1 ( popd & goto :fail )
if not exist "dist\models\face_landmarker.task" echo [!] The face model could not be downloaded. Face controls will need internet until you run setup.bat again.
if not exist "dist\models\vosk-en-in.tar.gz" echo [!] The offline voice model could not be downloaded. Run setup.bat again later for offline voice control.
popd

echo [3/5] Windows app (PANKH.exe)...
pushd desktop
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm ci --no-audit --no-fund
if not errorlevel 1 call npm run dist:win
if errorlevel 1 echo [!] PANKH.exe could not be built. run.bat will open the game in your browser instead.
popd

echo [4/5] Intel Edge Engine (OpenVINO)...
".venv\Scripts\python.exe" -m pip install --quiet -r engine\requirements.txt
if errorlevel 1 (
  echo [!] The Edge Engine packages could not be installed. The game still works with its built-in AI.
  goto :done
)

echo [5/5] Edge Engine models...
pushd engine
"..\.venv\Scripts\python.exe" download_models.py
if errorlevel 1 echo [!] The Edge Engine models are not ready. Run setup.bat again with internet.
"..\.venv\Scripts\python.exe" -c "import openvino as ov; print('[ok] OpenVINO devices:', ', '.join(ov.Core().available_devices))"
popd

:done
echo.
echo  Setup finished. Start the game with run.bat
echo.
if not "%~1"=="/quiet" pause
exit /b 0

:fail
echo.
echo  Setup stopped. Read the message above, fix it, and run setup.bat again.
echo.
if not "%~1"=="/quiet" pause
exit /b 1
