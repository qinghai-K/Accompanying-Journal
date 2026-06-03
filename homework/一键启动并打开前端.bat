@echo off
chcp 65001 >nul
title AI Figure - 一键启动
cd /d "%~dp0"

echo [1/3] 启动 MQTT Broker...
tasklist /FI "IMAGENAME eq mosquitto.exe" 2>nul | find /I "mosquitto.exe" >nul
if errorlevel 1 (
    start "" /MIN "%~dp0Mosquitto\mosquitto.exe" -c "%~dp0Mosquitto\mosquitto.conf"
    timeout /t 2 /nobreak >nul
) else (
    echo   Mosquitto 已在运行
)

echo [2/4] 检查视觉依赖 (opencv / onnxruntime)...
if exist "%~dp0venv\Scripts\python.exe" (
    "%~dp0venv\Scripts\python.exe" -m pip install -q opencv-python==4.10.0.84 onnxruntime 2>nul
)

echo [2b/4] 检查 FER+ 模型...
if not exist "%~dp0data\models\emotion-ferplus-8.onnx" (
    echo   正在下载表情模型 (约 33MB，首次较慢)...
    set PYTHONPATH=%~dp0
    "%~dp0venv\Scripts\python.exe" "%~dp0scripts\download_fer_model.py"
)

echo [3/4] 启动后端...
set PYTHONPATH=%~dp0
if exist "%~dp0venv\Scripts\python.exe" (
    start "AI Figure Backend" /MIN "%~dp0venv\Scripts\python.exe" -m app.main
) else (
    echo [警告] 未找到 venv，请先运行: python -m venv venv ^& pip install -r requirements.txt
    pause
    exit /b 1
)
timeout /t 4 /nobreak >nul

echo [4/4] 打开登录页 (http://127.0.0.1:8000/login.html)...
start "" "http://127.0.0.1:8000/login.html"

echo.
echo ========================================
echo   已在浏览器打开前端
echo   登录后进入控制台与 AI 对话
echo   请保持本窗口或后台中的后端/Mosquitto 运行
echo ========================================
timeout /t 3 >nul
