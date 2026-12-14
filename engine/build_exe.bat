@echo off
REM One-folder Windows build of the Edge Engine (satisfies the "Windows executable" option).
cd /d "%~dp0"
pip install pyinstaller
pyinstaller --noconfirm --onedir --name PANKH-Engine ^
  --collect-all openvino --collect-all cv2 ^
  --add-data "models;models" ^
  --hidden-import uvicorn.logging --hidden-import uvicorn.loops.auto --hidden-import uvicorn.protocols.http.auto --hidden-import uvicorn.protocols.websockets.auto --hidden-import uvicorn.lifespan.on ^
  main.py
echo Built dist\PANKH-Engine\PANKH-Engine.exe
pause
