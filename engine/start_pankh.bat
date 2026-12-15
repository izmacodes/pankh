@echo off
REM PANKH Edge Engine — double-click to start (Intel Core Ultra: runs on the NPU).
cd /d "%~dp0"
if exist "..\.venv\Scripts\activate.bat" call "..\.venv\Scripts\activate.bat"
if not exist "models\face_landmarks_detector_fp16.xml" python download_models.py
REM Add your hosted game URL so the browser game may connect, e.g. --allow-origin https://pankh-m6b3.onrender.com
if defined PANKH_HOSTED (
  python main.py --device best --allow-origin %PANKH_HOSTED% %*
) else (
  python main.py --device best %*
)
pause
