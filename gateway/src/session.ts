import { WebSocket } from 'ws'

export type SessionState = 'idle' | 'listening' | 'thinking' | 'speaking'

export type GatewayMessage =
  | { type: 'connected'; sessionId: string }
  | { type: 'asr_interim'; text: string }
  | { type: 'asr_final'; text: string }
  | { type: 'tts_chunk'; audio: string; isLast: boolean }
  | { type: 'state_change'; state: SessionState }
  | { type: 'error'; message: string }
  | { type: 'pong' }

export type ClientMessage =
  | { type: 'start_asr'; lang?: 'zh' | 'en' }
  | { type: 'stop_asr' }
  | { type: 'audio_chunk'; data: string }
  | { type: 'ping' }

type AsrResult = { text: string }

function encodeWav(pcmData: Buffer, sampleRate = 16000, channels = 1, bitsPerSample = 16): Buffer {
  const dataSize = pcmData.byteLength
  const wav = Buffer.alloc(44 + dataSize)
  wav.write('RIFF', 0, 'ascii')
  wav.writeUInt32LE(36 + dataSize, 4)
  wav.write('WAVE', 8, 'ascii')
  wav.write('fmt ', 12, 'ascii')
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(channels, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * channels * (bitsPerSample / 8), 28)
  wav.writeUInt16LE(channels * (bitsPerSample / 8), 32)
  wav.writeUInt16LE(bitsPerSample, 34)
  wav.write('data', 36, 'ascii')
  wav.writeUInt32LE(dataSize, 40)
  pcmData.copy(wav, 44)
  return wav
}

export class Session {
  readonly id: string
  private ws: WebSocket
  private state: SessionState = 'idle'
  private asrLang: 'zh' | 'en' = 'zh'
  private audioChunks: Buffer[] = []
  private interimTimer: ReturnType<typeof setTimeout> | null = null
  private lastInterimText = ''
  private transcribing = false

  constructor(id: string, ws: WebSocket) {
    this.id = id
    this.ws = ws
  }

  private send(msg: GatewayMessage) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  private setState(state: SessionState) {
    this.state = state
    this.send({ type: 'state_change', state })
  }

  private startInterimPolling() {
    if (this.interimTimer) clearTimeout(this.interimTimer)
    this.interimTimer = setTimeout(() => {
      this.interimTimer = null
      if (this.state !== 'listening' || this.transcribing || this.audioChunks.length === 0) return
      void this.transcribe(false)
    }, 700)
  }

  private stopInterimPolling() {
    if (this.interimTimer) {
      clearTimeout(this.interimTimer)
      this.interimTimer = null
    }
  }

  private async transcribe(isFinal: boolean) {
    if (this.audioChunks.length === 0 || this.transcribing) return
    this.transcribing = true
    const blob = new Blob(this.audioChunks, { type: 'audio/webm' })
    try {
      const pcm = Buffer.from(await blob.arrayBuffer())
      const wav = encodeWav(pcm)
      const form = new FormData()
      form.append('audio', new Blob([wav], { type: 'audio/wav' }), 'recording.wav')
      form.append('lang', this.asrLang)
      const res = await fetch('http://127.0.0.1:3000/api/asr', {
        method: 'POST',
        body: form,
      })
      if (!res.ok) {
        const err = await res.text().catch(() => '')
        this.send({ type: 'error', message: `ASR error ${res.status}: ${err}` })
        return
      }
      const data = (await res.json()) as AsrResult
      const text = data.text?.trim() ?? ''
      if (!text) return
      if (!isFinal && text === this.lastInterimText) return
      if (isFinal) {
        this.send({ type: 'asr_final', text })
      } else {
        this.lastInterimText = text
        this.send({ type: 'asr_interim', text })
      }
    } catch (error) {
      this.send({ type: 'error', message: error instanceof Error ? error.message : 'ASR unavailable' })
    } finally {
      this.transcribing = false
    }
  }

  handleMessage(raw: string) {
    let msg: ClientMessage
    try {
      msg = JSON.parse(raw) as ClientMessage
    } catch {
      this.send({ type: 'error', message: 'Invalid JSON' })
      return
    }

    switch (msg.type) {
      case 'ping':
        this.send({ type: 'pong' })
        break
      case 'start_asr':
        this.asrLang = msg.lang === 'en' ? 'en' : 'zh'
        this.audioChunks = []
        this.lastInterimText = ''
        this.setState('listening')
        break
      case 'stop_asr':
        this.stopInterimPolling()
        void this.transcribe(true).then(() => {
          this.audioChunks = []
          this.lastInterimText = ''
          this.setState('idle')
        })
        break
      case 'audio_chunk':
        this.audioChunks.push(Buffer.from(msg.data, 'base64'))
        if (this.state === 'listening') this.startInterimPolling()
        break
      default:
        this.send({ type: 'error', message: 'Unknown message type' })
    }
  }

  dispose() {
    this.stopInterimPolling()
    this.audioChunks = []
  }
}
