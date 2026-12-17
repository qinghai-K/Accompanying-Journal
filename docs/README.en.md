![Emo Note. A sun setting over a landscape of stardust.](assets/cover.jpg)

<p align="center"><strong>Emo Note · A photo journal with voice, conversation and music</strong></p>
<p align="center"><a href="../README.md">简体中文</a>　·　<a href="#run-locally">Quick start</a>　·　<a href="setup.md">Configuration (中文)</a></p>

## Start with a photo

A photo can show the sunset you saw on the bus home. It rarely tells you which song was playing. Emo Note gives both memories a place on the same page.

![A photo turns into a cloud of particles beside the Moonbeat radio panel.](assets/studio.jpg)

**Studio** samples the image and renders its contours with Three.js. You can type or speak about the moment and save a short conversation in your browser. **Moonbeat** searches for a track before composing a short introduction. It falls back to sample tracks when the music service is unavailable. Actual playback requires authorization and a local player.

## A concert in four entries

The first three points below are built-in examples. The last four come from entering fictional journal entries about stage fright, a tiring rehearsal, a friend's encouragement and a joyful curtain call. The local keyword fallback produced the four points without an API key.

![The mood curve dips and recovers across four fictional entries.](assets/trace.jpg)

The [scoring code](../src/lib/mood/fusion.ts) combines an entry's emotion scores, source and previous point. Smoothing reduces sharp jumps but also delays sudden changes. This is a reflection tool with illustrative scores. It has no clinical use.

## Run locally

Use Node.js 24 and npm. To explore the visual experience and keyword mode, run these commands.

```sh
git clone https://github.com/qinghai-K/Accompanying-Journal.git
cd Accompanying-Journal
npm ci --ignore-scripts
npm run dev
```

Open [Studio](http://127.0.0.1:3000/studio), [Mood Trace](http://127.0.0.1:3000/mood) or [Memory Garden](http://127.0.0.1:3000/garden). Mood entries and time capsules reset on reload. Saved memories are kept in the current browser with size limits.

For the optional voice gateway, stop the web server, run `npm ci --prefix gateway --ignore-scripts` followed by `npm run dev:all`. The web server uses port 3000 and the gateway defaults to port 8080. To change the latter, set `PORT` in `gateway/.env` and update `NEXT_PUBLIC_GATEWAY_WS_URL` in `.env.local` to match.

## Optional integrations

Copy [the web template](../.env.local.example) to `.env.local` and [the gateway template](../gateway/.env.example) to `gateway/.env`. Add only the services you need. DashScope powers image understanding, transcription and chat. MiMo provides speech output. Local CosyVoice, the avatar SDK, NetEase Cloud Music and the local emotion classifier each need separate setup. See [setup notes](setup.md) for details.

Keep this prototype on a trusted local machine. The avatar SDK receives a credential in the browser and the music controls can interact with a local player. External services may receive submitted content. Use test credentials and media you have permission to use. Never commit personal files, login data or live credentials.

The garden includes CC0 assets from Kenney's [Fantasy Town](../public/assets/kenny/fantasy-town/License.txt) and [Holiday Kit](../public/assets/kenny/holiday-kit/License.txt).
