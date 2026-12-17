@echo off
REM One-folder Windows build of the Edge Engine (satisfies the "Windows executable" option).
cd /d "%~dp0"
if not exist "..\.venv\Scripts\python.exe" ( echo Run setup.bat first. & pause & exit /b 1 )
if not exist "models\face_landmarks_detector_fp16.xml" ( echo The Edge Engine models are missing. Run setup.bat first. & pause & exit /b 1 )
"..\.venv\Scripts\python.exe" -m pip install pyinstaller
if errorlevel 1 ( echo PyInstaller could not be installed. & pause & exit /b 1 )
"..\.venv\Scripts\python.exe" -m PyInstaller --noconfirm --onedir --name PANKH-Engine ^
  --collect-all openvino --collect-all cv2 ^
  --add-data "models;models" ^
  --hidden-import uvicorn.logging --hidden-import uvicorn.loops.auto --hidden-import uvicorn.protocols.http.auto --hidden-import uvicorn.protocols.websockets.auto --hidden-import uvicorn.lifespan.on ^
  main.py
if errorlevel 1 ( echo The build failed. & pause & exit /b 1 )
echo Built dist\PANKH-Engine\PANKH-Engine.exe
pause
