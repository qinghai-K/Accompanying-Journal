![Emo Note · 让记忆回应你。星尘汇成暮色中的山谷，一轮落日悬在山脊上。](docs/assets/cover.jpg)

<p align="center">
  <strong>Emo Note · 一本可以听、可以聊的影像日记</strong>
</p>
<p align="center">
  <a href="#在本地体验">快速开始</a> · <a href="docs/design.md">设计与实现</a> · <a href="docs/setup.md">服务配置</a> · <a href="docs/README.en.md">English</a>
</p>

## 从一张照片开始

翻到那张落日的照片，你还记得当时耳机里放的歌吗？在 Emo Note 里，选一首歌，讲讲那天发生的事，把这段对话留在照片旁边。

![创作室实机画面。照片化作粒子，右侧展开 Moonbeat 音乐电台。](docs/assets/studio.jpg)

**照片变成星尘。** 上传照片，画面会沿着人物和景物的轮廓散开。打字或说出当时的故事，保存后可以在记忆回廊里重读这段对话。

**给这一页选首歌。** 打开右侧的 Moonbeat，输入「想听点适合傍晚坐车回家时听的歌」。电台先选一首歌，再用一两句话解释为什么推荐它。没有音乐服务授权时，界面会使用示例曲目。

## 同一场演出，四种心情

「明天要上台了，我有点紧张，也担心自己会忘词。」

情绪追踪把每次记录放回前后的语境里。下面这条曲线的前三个点是内置示例，后四个点来自一次实际测试。把演出前的紧张、排练后的疲惫、对朋友的感谢和谢幕时的开心依次输入，能看到曲线先落下，再慢慢回升。

![情绪追踪实机画面。四条虚构演出日记经本地关键词模式计算，趋势由低转高。](docs/assets/trace.jpg)

这组示例使用本地关键词模式。分数帮助回看记录，不能用于心理评估。[试一遍相同的四句话，看看曲线如何生成 →](docs/design.md#复现演出日记)

## 在本地体验

推荐使用 Node.js 24 与 npm。在终端运行以下命令，无需填写密钥就能试用粒子画面、记忆花园和情绪追踪。

```sh
git clone https://github.com/qinghai-K/Accompanying-Journal.git
cd Accompanying-Journal
npm ci --ignore-scripts
npm run dev
```

打开 [创作室](http://127.0.0.1:3000/studio) 查看粒子照片，进入 [情绪追踪](http://127.0.0.1:3000/mood) 输入一句话，或去 [记忆花园](http://127.0.0.1:3000/garden) 逛逛。要体验语音网关、模型对话、数字人和音乐播放，请先看 [服务配置](docs/setup.md)。

<details>
<summary><strong>再看两处场景 · 入口与记忆花园</strong></summary>

**入口**　从一张照片、一段对话，或一则写给未来的留言开始。

![Emo Note 首页与六个入口](docs/assets/home.jpg)

**记忆花园**　在 3D 场景里设定陪伴角色，坐下来聊几句。

![记忆花园的 3D 角色与聊天窗口](docs/assets/garden.jpg)

</details>

## 工程导览

| 想了解的功能 | 从这里读代码 |
| --- | --- |
| 照片如何变成粒子 | [像素采样](src/lib/image/processImageToParticles.ts) · [Three.js 渲染](src/components/three/ParticleCloud.tsx) |
| 语音如何衔接对话 | [录音与流式回复](src/services/voiceOrchestrator.ts) · [WebSocket 会话](gateway/src/session.ts) |
| Moonbeat 如何选歌 | [候选曲目与推荐理由](src/app/api/moonbeat/route.ts) · [播放队列](src/components/music/MoonbeatSidebar.tsx) |
| 情绪曲线如何更新 | [分类与备用逻辑](src/app/api/mood/analyze/route.ts) · [来源权重与时间平滑](src/lib/mood/fusion.ts) |

这是供本机体验的原型。情绪页和时间胶囊使用演示数据，刷新会重置。启用外部服务前，请阅读 [数据保存与隐私说明](docs/setup.md#数据保存与隐私)。
