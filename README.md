<div align="center">

<a href="#从一张照片开始">
  <img src="docs/assets/cover-framed.png" alt="Emo Note · 让记忆回应你。星尘汇成暮色中的山谷，一轮落日悬在山脊上。" width="100%" />
</a>

<br />

<h3>Emo Note · 一本可以听、可以聊的影像日记</h3>

<p>
  <sub>让照片化作星尘，用语音、音乐与对话留住当时的心情</sub>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-111E35?style=flat-square&logo=nextdotjs&logoColor=E6C78A&labelColor=0B1426" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-111E35?style=flat-square&logo=react&logoColor=E6C78A&labelColor=0B1426" alt="React 19" />
  <img src="https://img.shields.io/badge/Three.js-Stardust_GLSL-111E35?style=flat-square&logo=threedotjs&logoColor=E6C78A&labelColor=0B1426" alt="Three.js" />
  <img src="https://img.shields.io/badge/TypeScript-Full_Stack-111E35?style=flat-square&logo=typescript&logoColor=E6C78A&labelColor=0B1426" alt="TypeScript" />
  <img src="https://img.shields.io/badge/AI_Pipeline-Multimodal_%26_Fallback-111E35?style=flat-square&labelColor=0B1426&color=1B3052" alt="Multimodal AI" />
</p>

<p><a href="#从一张照片开始"><strong>核心体验</strong></a> &nbsp;·&nbsp; <a href="#场景画廊"><strong>场景画廊</strong></a> &nbsp;·&nbsp; <a href="#系统架构与工程导览"><strong>系统架构</strong></a> &nbsp;·&nbsp; <a href="#在本地体验"><strong>快速开始</strong></a> &nbsp;·&nbsp; <a href="docs/design.md">设计与实现</a> &nbsp;·&nbsp; <a href="docs/setup.md">服务配置</a> &nbsp;·&nbsp; <a href="docs/README.en.md">English</a></p>

<img src="docs/assets/divider.svg" alt="" width="88%" />

</div>

<table>
  <tr>
    <td width="25%" valign="top">
      <strong>✦ 星尘影像日记</strong><br />
      <sub>照片按轮廓化作 Three.js 星尘云，融合回忆、画面细节与情绪线索生成 120–180 字第一人称日记。</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ Moonbeat 电台</strong><br />
      <sub>先检索定曲、再写推荐理由，避免模型虚构歌名；无结果切备用库，失败降级模板文案。</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ 情绪轨迹融合</strong><br />
      <sub>支持开源分类模型与零密钥本地关键词回退，经效价/唤醒度加权与时序平滑呈现情绪曲线。</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ 多模态陪伴空间</strong><br />
      <sub>优化数字人字幕与语音播报时序，提供星云记忆回廊、情绪曲线与时间胶囊体验。</sub>
    </td>
  </tr>
</table>

<br />

## 从一张照片开始

> 翻到那张落日的照片，你还记得当时耳机里放的歌吗？  
> 在 **Emo Note** 里，选一首歌，讲讲那天发生的事，把这段对话留在照片旁边。

<div align="center">
  <img src="docs/assets/frame-studio.png" alt="创作室实机画面：照片化作星尘粒子，右侧展开 Moonbeat 音乐电台" width="96%" />
</div>

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>✦ 照片变成星尘 · 生成第一人称影像日记</h4>
      上传照片后，像素采样与 Three.js 着色器会沿着人物与景物轮廓将其散开为可交互星尘。你可以打字或语音讲述背后的故事，系统将回忆内容、画面细节与情绪线索写入 Prompt，引导模型生成 <strong>120–180 字</strong>的第一人称日记，保存后随时在记忆回廊重读。
    </td>
    <td width="50%" valign="top">
      <h4>✦ 给这一页选首歌 · Moonbeat 先检索后推荐</h4>
      打开右侧 <strong>Moonbeat</strong>，说一句「想听点适合傍晚坐车回家时听的歌」。链路先通过检索与私人漫游锁定真实曲目，再约束模型保留歌名与歌手名、用一两句话解释推荐理由；检索无结果时自动切换备用曲库，文案生成失败时降级模板输出，确保体验不断档。
    </td>
  </tr>
</table>

<br />

## 同一场演出，四种心情

> 「明天要上台了，我有点紧张，也担心自己会忘词。」

情绪追踪把每一次记录放回前后的语境里。下图曲线的前三个点为内置示例，后四个点来自一次真实测试——依次输入演出前的紧张、排练后的疲惫、对朋友的感谢与谢幕时的喜悦，轨迹经时序平滑后先缓缓下沉，再逐步回升（`41 → 39 → 52 → 59`）。

<div align="center">
  <img src="docs/assets/frame-trace.png" alt="情绪追踪实机画面：四条虚构演出日记经本地关键词模式计算，趋势由低转高" width="96%" />
</div>

<p align="center">
  <sub>本示例使用零密钥本地关键词模式生成；分数仅用于个人回看记录，不构成心理评估。</sub><br />
  <a href="docs/design.md#复现演出日记"><strong>试一遍相同的四句话，看看曲线如何生成 →</strong></a>
</p>

<br />

## 场景画廊

除了星尘创作室与情绪追踪，Emo Note 以暮色山脊首页串联起所有静谧的记忆空间：

<div align="center">
  <img src="docs/assets/frame-home.png" alt="Emo Note 首页与记忆空间入口" width="94%" />
  <br />
  <strong>星尘入口 · 多维记忆空间</strong><br />
  <sub>GLSL 暮色山脊首页，一键进入星尘创作室、记忆回廊、情感数字人、情绪追踪与时间胶囊。</sub>
</div>

<br />

> **数字人语音体验细节**：针对实时对话中的字幕闪现与语音停顿问题，链路专门调整了文本分句策略与播报时序，并验证了多音色朗读播放效果。

<br />

## 系统架构与工程导览

<div align="center">
  <img src="docs/assets/architecture.svg" alt="Emo Note 多模态交互与 AI 编排架构图" width="100%" />
</div>

<br />

| 功能模块 | 设计重点 | 核心代码入口 |
| :--- | :--- | :--- |
| **星尘粒子渲染** | 图像边缘/像素采样与 GLSL 粒子着色 | [processImageToParticles.ts](src/lib/image/processImageToParticles.ts) · [ParticleCloud.tsx](src/components/three/ParticleCloud.tsx) |
| **影像解读与日记** | 照片理解与 120–180 字第一人称 Prompt 编排 | [image-analyze/route.ts](src/app/api/image-analyze/route.ts) · [diary/route.ts](src/app/api/diary/route.ts) |
| **语音与播报链路** | WS 网关流式录音、HTTP 回退与分句 TTS 播报 | [voiceOrchestrator.ts](src/services/voiceOrchestrator.ts) · [gateway/session.ts](gateway/src/session.ts) · [tts/route.ts](src/app/api/tts/route.ts) |
| **Moonbeat 选歌** | 先检索定曲再写理由 + 备用曲库/模板双兜底 | [moonbeat/route.ts](src/app/api/moonbeat/route.ts) · [MoonbeatSidebar.tsx](src/components/music/MoonbeatSidebar.tsx) |
| **情绪轨迹融合** | 情绪分类 / 本地关键词回退 + 来源权重与时序平滑 | [mood/analyze/route.ts](src/app/api/mood/analyze/route.ts) · [mood/fusion.ts](src/lib/mood/fusion.ts) |

<br />

## 在本地体验

推荐使用 **Node.js 24** 与 `npm`。以下命令**无需配置任何 API 密钥**，即可直接体验星尘粒子画面、星云记忆回廊与本地关键词情绪曲线：

```sh
git clone https://github.com/qinghai-K/Accompanying-Journal.git
cd Accompanying-Journal
npm ci --ignore-scripts
npm run dev
```

| 体验页面 | 本地地址 | 零密钥可试内容 |
| :--- | :--- | :--- |
| **星尘创作室** | [`http://127.0.0.1:3000/studio`](http://127.0.0.1:3000/studio) | 上传照片生成粒子星尘、浏览 Moonbeat 示例曲目 |
| **情绪追踪** | [`http://127.0.0.1:3000/mood`](http://127.0.0.1:3000/mood) | 输入日记片段，实时观察本地关键词融合曲线 |
| **记忆回廊** | [`http://127.0.0.1:3000/gallery`](http://127.0.0.1:3000/gallery) | 回看本机浏览器保存的影像与对话片段 |

> [!NOTE]
> **服务配置与隐私边界**：如需完整启用语音网关、大模型对话、情感数字人、CosyVoice / MiMo 朗读与网易云音乐播放，请参考 [服务配置指南](docs/setup.md)。本项目为本机体验原型，情绪页与时间胶囊使用演示数据（刷新重置）；启用外部服务前请先阅读 [数据保存与隐私说明](docs/setup.md#数据保存与隐私)。

<br />

<div align="center">
  <img src="docs/assets/divider.svg" alt="" width="76%" />
  <br />
  <sub>✦ <strong>Emo Note</strong> · 让记忆回应你 · <a href="docs/design.md">设计与实现</a> · <a href="docs/README.en.md">English Version</a> ✦</sub>
</div>
