#!/bin/bash

# ========================================
# AI Figure 控制台启动器
# ========================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}     AI Figure 控制台启动器${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# 检查 Python
if ! command -v python3 &> /dev/null; then
    echo -e "${RED}[错误] 未找到 Python3，请先安装！${NC}"
    exit 1
fi

PYTHON_CMD="python3"
$PYTHON_CMD --version

# 检查虚拟环境
if [ -d "venv/bin/activate" ]; then
    echo -e "${GREEN}[1] 激活虚拟环境...${NC}"
    source venv/bin/activate
else
    echo -e "${YELLOW}[提示] 未检测到虚拟环境${NC}"
fi

# 检查 .env 文件
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}[提示] 未检测到 .env 文件，正在创建...${NC}"
    cp .env.example .env
    echo -e "${RED}[警告] 请编辑 .env 文件填入您的 API Key！${NC}"
    echo ""
    echo "需要的配置项:"
    echo "  - QWEN_API_KEY (阿里云 DashScope)"
    echo "  - DOUBAO_API_KEY (火山引擎 ARK)"
    echo "  - DOUBAO_MODEL (豆包 endpoint ID)"
    echo ""
    read -p "编辑完成后按 Enter 继续..."
fi

# 检查依赖
echo ""
echo -e "${GREEN}[2] 检查依赖...${NC}"
if ! $PYTHON_CMD -c "import gqtt" &> /dev/null; then
    echo -e "${YELLOW}[提示] 正在安装依赖...${NC}"
    $PYTHON_CMD -m pip install -r requirements.txt
fi

# 创建必要目录
echo ""
echo -e "${GREEN}[3] 创建必要目录...${NC}"
mkdir -p data/audio data/voices

# 显示菜单
echo ""
echo -e "${BLUE}========================================${NC}"
echo "请选择启动模式:"
echo -e "${BLUE}========================================${NC}"
echo "[1] 启动 AI Figure 后端服务"
echo "[2] 启动 MQTT Broker (Mosquitto)"
echo "[3] 同时启动 (后端 + Broker)"
echo "[4] 仅打开前端预览"
echo "[5] 运行测试脚本"
echo "[0] 退出"
echo -e "${BLUE}========================================${NC}"
echo ""

read -p "请输入选项 (0-5): " choice

case $choice in
    1)
        echo ""
        echo -e "${GREEN}[启动中] AI Figure 后端服务...${NC}"
        echo ""
        $PYTHON_CMD -m app.main
        ;;
    2)
        echo ""
        echo -e "${GREEN}[启动中] Mosquitto Broker...${NC}"
        if command -v mosquitto &> /dev/null; then
            mosquitto -v
        else
            echo -e "${RED}[错误] 未找到 mosquitto 命令${NC}"
            echo "请安装 Mosquitto 或确保它在 PATH 中"
        fi
        ;;
    3)
        echo ""
        echo -e "${GREEN}[启动中] 同时启动后端和 Broker...${NC}"
        # 后台启动 mosquitto
        if command -v mosquitto &> /dev/null; then
            mosquitto -d -v
            sleep 1
        fi
        echo ""
        echo -e "${GREEN}[启动中] AI Figure 后端服务...${NC}"
        $PYTHON_CMD -m app.main
        ;;
    4)
        echo ""
        echo -e "${GREEN}[打开] 前端控制台...${NC}"
        if [[ "$OSTYPE" == "darwin"* ]]; then
            open frontend/index.html
        elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
            xdg-open frontend/index.html
        else
            start frontend/index.html
        fi
        ;;
    5)
        echo ""
        echo "请选择测试脚本:"
        echo "[1] test_tts.py - TTS 合成测试"
        echo "[2] test_asr.py - ASR 识别测试"
        echo "[3] test_mic_asr.py - 麦克风 ASR 测试"
        echo "[4] test_emotion_chain.py - 情绪识别测试"
        echo "[5] test_mqtt.py - MQTT 连接测试"
        echo "[0] 返回"
        echo ""
        read -p "请输入选项: " test_choice
        
        case $test_choice in
            1) $PYTHON_CMD test_tts.py ;;
            2) $PYTHON_CMD test_asr.py ;;
            3) $PYTHON_CMD test_mic_asr.py ;;
            4) $PYTHON_CMD test_emotion_chain.py ;;
            5) $PYTHON_CMD test_mqtt.py ;;
        esac
        ;;
    0)
        exit 0
        ;;
esac
