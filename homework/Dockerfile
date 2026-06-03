# AI Figure Backend Docker Image
FROM python:3.11-slim

# 设置工作目录
WORKDIR /app

# 安装系统依赖
RUN apt-get update && apt-get install -y \
    mosquitto \
    libportaudio2 \
    portaudio19-dev \
    && rm -rf /var/lib/apt/lists/*

# 复制依赖文件
COPY requirements.txt .

# 安装 Python 依赖
RUN pip install --no-cache-dir -r requirements.txt

# 复制应用代码
COPY app/ ./app/
COPY main/ ./main/
COPY data/ ./data/
COPY frontend/ ./frontend/
COPY docs/ ./docs/
COPY scripts/ ./scripts/

# 创建必要目录
RUN mkdir -p data/audio data/voices logs

# 暴露端口
EXPOSE 1883 9001 8000

# 环境变量
ENV PYTHONUNBUFFERED=1
ENV LOG_LEVEL=INFO

# 启动命令
CMD ["python", "-m", "app.main"]
