@echo off
chcp 65001 >nul
title AI Figure - 启动器

echo ========================================
echo     AI Figure 控制台启动器
echo ========================================
echo.

REM 检查 Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未找到 Python，请先安装 Python 3.11+
    pause
    exit /b 1
)

REM 获取脚本目录
set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"

REM 检查虚拟环境
if exist venv\Scripts\activate.bat (
    echo [1] 激活虚拟环境...
    call venv\Scripts\activate.bat
) else (
    echo [提示] 未检测到虚拟环境，将使用系统 Python
)

REM 检查 .env 文件
if not exist .env (
    echo [提示] 未检测到 .env 文件，正在创建...
    copy .env.example .env
    echo [警告] 请编辑 .env 文件填入您的 API Key！
    echo.
    echo 需要的配置项:
    echo   - QWEN_API_KEY (阿里云 DashScope)
    echo   - DOUBAO_API_KEY (火山引擎 ARK)
    echo   - DOUBAO_MODEL (豆包 endpoint ID)
    echo.
    echo 编辑完成后按任意键继续...
    pause >nul
)

REM 检查依赖
echo.
echo [2] 检查依赖...
pip show gqtt >nul 2>&1
if errorlevel 1 (
    echo [提示] 正在安装依赖...
    pip install -r requirements.txt
)

REM 创建必要目录
echo.
echo [3] 创建必要目录...
if not exist data mkdir data
if not exist data\audio mkdir data\audio
if not exist data\voices mkdir data\voices

REM 启动选项
echo.
echo ========================================
echo 请选择启动模式:
echo ========================================
echo [1] 一键启动全部 ^(MQTT + 后端 + 前端^)   ← 推荐
echo [2] 仅启动后端
echo [3] 仅启动 MQTT Broker
echo [4] 仅打开前端
echo [5] 运行测试
echo [0] 退出
echo ========================================
echo.

set /p choice=请输入选项 (0-5):

if "%choice%"=="1" goto start_all
if "%choice%"=="2" goto start_backend
if "%choice%"=="3" goto start_broker
if "%choice%"=="4" goto open_frontend
if "%choice%"=="5" goto run_tests
if "%choice%"=="0" exit /b
goto start_all

:start_all
echo.
echo ========================================
echo   AI Figure - 一键启动
echo ========================================
:: 1. Mosquitto
echo [1/3] 启动 MQTT Broker...
tasklist /FI "IMAGENAME eq mosquitto.exe" 2>nul | find /I "mosquitto.exe" >nul
if errorlevel 1 (
    start "" /MIN "Mosquitto\mosquitto.exe" -c "Mosquitto\mosquitto.conf"
    echo   Mosquitto 已启动 ^(MQTT :1884, WS :9002^)
    timeout /t 2 /nobreak >nul
) else (
    echo   Mosquitto 已在运行
)
:: 2. Backend
echo [2/3] 启动后端...
set PYTHONPATH=%SCRIPT_DIR%
start "AI Figure Backend" "venv\Scripts\python.exe" -m app.main
echo   后端已启动
:: 3. Frontend
echo [3/3] 打开前端...
start "" "frontend\login.html"
echo   前端已打开
echo ========================================
echo   全部启动完成！
echo   关闭此窗口不影响后端运行
echo ========================================
goto end

:start_backend
echo.
echo [启动中] AI Figure 后端...
set PYTHONPATH=%SCRIPT_DIR%
"venv\Scripts\python.exe" -m app.main
goto end

:start_broker
echo.
echo [启动中] Mosquitto Broker...
if exist Mosquitto\mosquitto.exe (
    start "" "Mosquitto\mosquitto.exe" -c "Mosquitto\mosquitto.conf" -v
    echo Mosquitto 已启动
) else (
    echo [错误] 未找到 Mosquitto\mosquitto.exe
)
goto end

:open_frontend
echo.
echo [打开] 前端控制台...
start "" "frontend\login.html"
echo 前端已打开
goto end

:run_tests
echo.
echo 请选择测试脚本:
echo [1] test_tts.py - TTS 合成测试
echo [2] test_asr.py - ASR 识别测试
echo [3] test_mic_asr.py - 麦克风 ASR 测试
echo [4] test_emotion_chain.py - 情绪识别测试
echo [5] test_mqtt.py - MQTT 连接测试
echo [0] 返回
echo.
set /p test_choice=请输入选项: 

if "%test_choice%"=="1" python test_tts.py
if "%test_choice%"=="2" python test_asr.py
if "%test_choice%"=="3" python test_mic_asr.py
if "%test_choice%"=="4" python test_emotion_chain.py
if "%test_choice%"=="5" python test_mqtt.py
if "%test_choice%"=="0" goto end

:end
pause
