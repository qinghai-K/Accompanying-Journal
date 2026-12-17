<div align="center">

<a href="#start-with-a-photo">
  <img src="assets/cover-framed.png" alt="Emo Note. A sun setting over a landscape of stardust." width="100%" />
</a>

<br />

<h3>Emo Note · A Photo Journal You Can Listen &amp; Talk To</h3>

<p>
  <sub>Turn memories into stardust — preserve moments with voice, conversation, and music</sub>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-111E35?style=flat-square&logo=nextdotjs&logoColor=E6C78A&labelColor=0B1426" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-111E35?style=flat-square&logo=react&logoColor=E6C78A&labelColor=0B1426" alt="React 19" />
  <img src="https://img.shields.io/badge/Three.js-Stardust_GLSL-111E35?style=flat-square&logo=threedotjs&logoColor=E6C78A&labelColor=0B1426" alt="Three.js" />
  <img src="https://img.shields.io/badge/TypeScript-Full_Stack-111E35?style=flat-square&logo=typescript&logoColor=E6C78A&labelColor=0B1426" alt="TypeScript" />
  <img src="https://img.shields.io/badge/AI_Pipeline-Multimodal_%26_Fallback-111E35?style=flat-square&labelColor=0B1426&color=1B3052" alt="Multimodal AI" />
</p>

<p><a href="../README.md"><strong>简体中文</strong></a> &nbsp;·&nbsp; <a href="#start-with-a-photo">Experience</a> &nbsp;·&nbsp; <a href="#spaces-overview">Spaces</a> &nbsp;·&nbsp; <a href="#run-locally">Quick Start</a> &nbsp;·&nbsp; <a href="setup.md">Configuration (中文)</a></p>

<img src="assets/divider.svg" alt="" width="88%" />

</div>

<table>
  <tr>
    <td width="25%" valign="top">
      <strong>✦ Stardust Photo Studio</strong><br />
      <sub>Samples photo contours into interactive Three.js particle clouds and weaves visual &amp; emotional cues into 120–180 char diaries.</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ Moonbeat Radio</strong><br />
      <sub>Retrieve-then-explain music recommendations with dual fallback (sample track library + template copy).</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ Mood Trajectory</strong><br />
      <sub>Combines emotion classification (or local keyword fallback) with valence/arousal fusion and temporal smoothing.</sub>
    </td>
    <td width="25%" valign="top">
      <strong>✦ Companion Spaces</strong><br />
      <sub>Tuned avatar phrasing &amp; TTS pacing, Memory Nebula Gallery, Mood Trace, and Time Capsule.</sub>
    </td>
  </tr>
</table>

<br />

## Start with a Photo

> A photo remembers the sunset you saw on the bus home. It rarely tells you which song was playing.  
> **Emo Note** gives the image, the conversation, and the soundtrack a place on the same page.

<div align="center">
  <img src="assets/frame-studio.png" alt="A photo turns into a cloud of particles beside the Moonbeat radio panel." width="96%" />
</div>

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>✦ Studio &amp; Diary Generation</h4>
      <strong>Studio</strong> samples your uploaded photo and renders its contours with Three.js. Type or speak about the moment — memories, visual details, and emotional cues feed into the prompt to craft a concise first-person diary saved locally in your browser.
    </td>
    <td width="50%" valign="top">
      <h4>✦ Moonbeat Retrieve-Then-Reason</h4>
      <strong>Moonbeat</strong> searches for a real track before asking the model to write a 1–2 sentence rationale, locking in the song title and artist. It gracefully falls back to built-in sample tracks and template copy when services are unavailable.
    </td>
  </tr>
</table>

<br />

## A Concert in Four Entries

The first three points below are built-in examples. The last four come from entering fictional entries about stage fright, a tiring rehearsal, a friend's encouragement, and a joyful curtain call — evaluated via the zero-key local keyword fallback (`41 → 39 → 52 → 59`).

<div align="center">
  <img src="assets/frame-trace.png" alt="The mood curve dips and recovers across four fictional entries." width="96%" />
</div>

<p align="center">
  <sub>The <a href="../src/lib/mood/fusion.ts">scoring engine</a> blends emotion scores, source weight, and previous-point smoothing. Illustrative reflection only — not for clinical use.</sub>
</p>

<br />

## Spaces Overview

<div align="center">
  <img src="assets/frame-home.png" alt="Emo Note home page and memory spaces" width="94%" />
  <br />
  <strong>Home · Stardust Memory Spaces</strong><br />
  <sub>GLSL stardust ridge landing screen connecting Studio, Memory Gallery, Digital Human, Mood Trace, and Time Capsule.</sub>
</div>

<br />

## Run Locally

Use **Node.js 24** and `npm`. No API keys are needed to explore the particle canvas, memory gallery, and keyword mood curve:

```sh
git clone https://github.com/qinghai-K/Accompanying-Journal.git
cd Accompanying-Journal
npm ci --ignore-scripts
npm run dev
```

Open [Studio](http://127.0.0.1:3000/studio), [Mood Trace](http://127.0.0.1:3000/mood), or [Gallery](http://127.0.0.1:3000/gallery). Mood entries and time capsules reset on reload; saved memories persist locally in IndexedDB.

For the optional voice gateway, stop the web server, run `npm ci --prefix gateway --ignore-scripts`, then start `npm run dev:all` (web on port `3000`, gateway on `8080`).

## Optional Integrations

Copy [`.env.local.example`](../.env.local.example) to `.env.local` and [`gateway/.env.example`](../gateway/.env.example) to `gateway/.env`, enabling only the services you need (DashScope, MiMo, CosyVoice, avatar SDK, NetEase Cloud Music, or local emotion classifier). See [setup notes (中文)](setup.md) for details.

> [!NOTE]
> Keep this prototype on a trusted local machine. External services may receive submitted text/media; never commit personal data, login sessions, or live credentials.

<br />

<div align="center">
  <img src="assets/divider.svg" alt="" width="76%" />
  <br />
  <sub>✦ <strong>Emo Note</strong> · Let memories answer back · <a href="../README.md">简体中文</a> ✦</sub>
</div>
