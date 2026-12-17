[← Emo Note](../README.md)　/　服务配置　·　[设计与实现](design.md)

# 在自己的电脑上运行

只看界面、体验粒子效果或复现情绪曲线，可以直接用 [首页的四条命令](../README.md#在本地体验)。下面的步骤按需要选择。示例配置不含任何有效密钥。

## 网页与语音网关

进入项目根目录。推荐使用 Node.js 24 与 npm。已执行过 `npm ci --ignore-scripts` 时，可以跳过第一行。若已运行 `npm run dev`，请先按 Ctrl+C 结束它。

```sh
npm ci --ignore-scripts
npm ci --prefix gateway --ignore-scripts
npm run dev:all
```

- 网页在 [127.0.0.1:3000](http://127.0.0.1:3000) 运行，网关默认监听 [127.0.0.1:8080](http://127.0.0.1:8080/health)。网关会把录音转发到本机 3000 端口，使用语音功能时请保留这个网页端口。
- Windows 下也可双击 [start-emo-note.bat](../start-emo-note.bat)。它会补装缺少的依赖并启动两个服务。请在可信环境运行，首次安装需要网络。
- 若 **8080 已被占用**，将 [.env.local.example](../.env.local.example) 复制为根目录的 `.env.local`，把 [gateway/.env.example](../gateway/.env.example) 复制为 `gateway/.env`。将前者的 `NEXT_PUBLIC_GATEWAY_WS_URL` 设为 `ws://127.0.0.1:41689`，后者的 `PORT` 设为 `41689`。保存后重启即可。也可选择其他空闲端口，并保持两处一致。

## 按功能配置

需要模型时，在根目录的 `.env.local` 填写自己申请的参数。修改后重启网页。`NEXT_PUBLIC_` 开头的变量会进入浏览器，切勿在这里放私钥或服务端令牌。

| 功能 | 所需服务 | 未配置时 |
| --- | --- | --- |
| 照片理解、对话、日记、语音识别 | DashScope 的 `DASHSCOPE_API_KEY`，账号需要相应模型权限 | 可浏览界面，相关推理请求无法完成 |
| 语音朗读 | `MIMO_API_KEY`，可按需设置 `MIMO_TTS_VOICE` | 缺少默认朗读能力 |
| 角色声音 | 单独运行支持 `/clone` 的 CosyVoice 服务并设置 `COSYVOICE_BASE_URL`。只上传本人或已获授权的声音 | 不提供声音克隆服务或样本 |
| 数字人 | 星云 SDK 的应用标识、密钥和服务地址，见环境示例与下方隐私说明 | SDK 无法建立会话 |
| Moonbeat | 网易云音乐开放平台的应用信息、签名私钥及相应授权。实际播放还需正确配置 `ncm-cli` 和 mpv | 可以看到示例歌曲，无法保证播放 |
| 情绪追踪 | 优先请求本地服务，有令牌时再尝试远端分类，最后用内置关键词 | 可直接体验关键词模式 |

## 可选的本地情绪模型

关键词体验无需 Python。如需使用分类模型，可在独立 Python 环境里从项目根目录执行以下命令。下载前请核对模型的使用许可与磁盘空间。

```sh
python -m pip install "huggingface_hub<1" "transformers>=4.40,<5" torch fastapi uvicorn pydantic
python scripts/download_emotion_model.py
python scripts/local_emotion_service.py
```

默认下载目标是 `multilingual-emotion-classification/`，模型文件不进入 Git。服务默认使用 [127.0.0.1:5055](http://127.0.0.1:5055/health)。第一次分析时才加载模型，首次请求如超时可能回到关键词模式。可以在情绪页或响应中的 `record.model` 和 `algorithm.usedFallback` 查看实际使用的方式。

## 数据保存与隐私

- 本项目用于个人电脑上的原型演示。数字人模块会把 SDK 初始化所需的密钥传给浏览器，音乐模块可控制本地播放器。请仅在可信设备上使用测试凭证，勿将这些接口暴露到公网。
- 已保存的记忆留在当前浏览器。当前实现最多保留 30 条记忆，每条最多保留最近 20 轮会话记录。过大的图片可能省略，清理浏览器数据会丢失记录，请另存原始素材。
- 情绪页和时间胶囊是临时演示。刷新后回到初始示例。时间胶囊不会在指定日期发送通知。
- 开启模型、语音、数字人或音乐服务后，相关输入可能发送给对应服务商。优先使用虚构文本和有权使用的素材。若在共享设备登录音乐服务，请退出登录并清理站点数据。
- 发布前请检查 `git status`，尤其留意配置原件、录音、登录数据和调试输出。仓库只需要两份空白配置模板。

## 开发检查

```sh
npm run build
npm run start
```

先停掉开发服务再启动生产构建。`npm run start` 只启动网页，需要 WebSocket 时可另开终端运行 `npm run gateway`。

花园场景使用 Kenney 的 [Fantasy Town](../public/assets/kenny/fantasy-town/License.txt) 与 [Holiday Kit](../public/assets/kenny/holiday-kit/License.txt) 素材，均保留原始 CC0 许可。
