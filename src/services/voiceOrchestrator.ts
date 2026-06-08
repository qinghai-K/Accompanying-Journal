import { useVoiceStore } from '@/stores/voiceStore'
import { useParticleStore } from '@/stores/particleStore'
import { useBubbleStore } from '@/stores/bubbleStore'
import { useDiaryStore } from '@/stores/diaryStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useLangStore } from '@/stores/langStore'
import { stopSpeech } from './tts'
import { AudioCapture } from './audioCapture'
import { AudioQueuePlayer } from './audioQueuePlayer'
import { GatewayClient } from './gatewayClient'

const GATEWAY_URL = process.env.NEXT_PUBLIC_GATEWAY_WS_URL ?? 'ws://127.0.0.1:8080'
const ENABLE_ASR_CORRECTION = process.env.NEXT_PUBLIC_ENABLE_ASR_CORRECTION === 'true'
const DEV = process.env.NODE_ENV === 'development'

interface CorrectionResult {
  correctedText: string
}

function buildWavFromPcm(chunks: ArrayBuffer[], sampleRate = 16000): Blob {
  const dataSize = chunks.reduce((total, chunk) => total + chunk.byteLength, 0)
  const wav = new ArrayBuffer(44 + dataSize)
  const view = new DataView(wav)
  const bytes = new Uint8Array(wav)
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (const chunk of chunks) {
    bytes.set(new Uint8Array(chunk), offset)
    offset += chunk.byteLength
  }

  return new Blob([wav], { type: 'audio/wav' })
}

export class VoiceOrchestrator {
  private capture = new AudioCapture()
  private player = new AudioQueuePlayer(22050)
  private gateway = new GatewayClient(GATEWAY_URL)
  private abortCtrl: AbortController | null = null
  private warmUpDone = false
  private usingGatewayAsr = false
  private usingHttpAsr = false
  private httpAsrChunks: ArrayBuffer[] = []

  private get vs() { return useVoiceStore.getState() }
  private get ps() { return useParticleStore.getState() }
  private get bs() { return useBubbleStore.getState() }
  private get ds() { return useDiaryStore.getState() }
  private get ss() { return useSessionStore.getState() }
  private get ls() { return useLangStore.getState() }

  constructor() {
    this.setupGateway()
    this.setupCapture()
  }

  private setupGateway() {
    this.gateway.onStatus((connected) => {
      this.vs.setGatewayConnected(connected)
      if (DEV) console.log('[voice] gateway connected:', connected)
    })

    this.gateway.onMessage((msg) => {
      switch (msg.type) {
        case 'connected':
          this.vs.setSessionId(msg.sessionId)
          if (!this.warmUpDone) {
            this.warmUpDone = true
            setTimeout(() => this.sendText('Hi,my baby', true), 800)
          }
          break
        case 'asr_interim':
          this.vs.setTranscriptInterim(msg.text)
          break
        case 'asr_final':
          void this.handleFinalAsrText(msg.text)
          break
        case 'tts_chunk':
          if (msg.audio) this.player.enqueueBase64(msg.audio)
          if (msg.isLast) {
            setTimeout(() => { if (!this.player.isPlaying) this.setState('idle') }, 500)
          }
          break
        case 'error':
          this.vs.setError(msg.message)
          break
      }
    })

    this.gateway.connect()
  }

  private setupCapture() {
    this.capture.onChunk((buf) => {
      if (this.usingGatewayAsr) {
        this.gateway.sendAudioChunk(buf)
      } else if (this.usingHttpAsr) {
        this.httpAsrChunks.push(buf.slice(0))
      }
    })
    this.capture.onLevel((level) => {
      this.vs.setAudioLevel(level)
      this.ps.updateAudioLevel(Math.min(level * 8, 1))
    })
  }

  private setState(state: 'idle' | 'listening' | 'thinking' | 'speaking') {
    this.vs.setVoiceState(state)
    this.ps.updateSceneState(state)
    if (DEV) console.log('[voice] state ->', state)
  }

  private wantsListening = false

  async startListening(): Promise<void> {
    this.wantsListening = true
    this.vs.clearConversation()
    this.vs.setError(null)
    this.player.clear()
    this.abortCtrl?.abort()

    try {
      this.usingGatewayAsr = this.vs.gatewayConnected
      this.usingHttpAsr = !this.usingGatewayAsr
      this.httpAsrChunks = []
      await this.capture.start()
      if (this.usingGatewayAsr) this.gateway.startAsr(this.ls.lang)
      this.setState('listening')
      this.vs.setIsRecording(true)
      if (DEV) console.log(`[voice] ${this.usingGatewayAsr ? 'gateway' : 'http'} ASR started`)
    } catch (e) {
      this.usingGatewayAsr = false
      this.usingHttpAsr = false
      this.wantsListening = false
      this.vs.setError(e instanceof Error ? e.message : 'Microphone startup failed')
      this.setState('idle')
    }
  }

  stopListening(): void {
    this.wantsListening = false
    if (!this.usingGatewayAsr && !this.usingHttpAsr) return

    const wasGatewayAsr = this.usingGatewayAsr
    this.capture.stop()
    this.usingGatewayAsr = false
    this.usingHttpAsr = false
    this.vs.setIsRecording(false)
    this.vs.setTranscriptInterim('')

    if (wasGatewayAsr) {
      this.gateway.stopAsr()
      if (this.vs.voiceState === 'listening') this.setState('idle')
      return
    }

    this.setState('thinking')
    void this.transcribeHttpAudio()
  }

  private async transcribeHttpAudio(): Promise<void> {
    const chunks = this.httpAsrChunks
    this.httpAsrChunks = []

    if (chunks.length === 0) {
      this.vs.setError('No audio was captured.')
      this.setState('idle')
      return
    }

    try {
      const form = new FormData()
      form.append('audio', buildWavFromPcm(chunks), 'recording.wav')
      form.append('lang', this.ls.lang)

      const res = await fetch('/api/asr', { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.text().catch(() => '')
        throw new Error(err || `ASR error ${res.status}`)
      }

      const data = await res.json() as { text?: string }
      const text = String(data.text ?? '').trim()
      if (!text) {
        this.vs.setError('No speech was recognized.')
        this.setState('idle')
        return
      }

      await this.handleFinalAsrText(text)
    } catch (e) {
      this.vs.setError(e instanceof Error ? e.message : 'ASR request failed')
      this.setState('idle')
    }
  }

  private async handleFinalAsrText(rawText: string): Promise<void> {
    const text = rawText.trim()
    if (!text) {
      this.setState('idle')
      return
    }

    this.vs.setTranscriptFinal(text)
    this.setState('thinking')
    this.bs.showUser(text)
    this.ss.setCurrentUserUtterance(text)
    this.ss.pushConversationTurn({ role: 'user', content: text, timestamp: new Date().toISOString() })
    const corrected = await this.correctASR(text)
    await this.runLLM(corrected)
  }

  private async correctASR(rawText: string): Promise<string> {
    if (!ENABLE_ASR_CORRECTION) return rawText

    const insight = this.ds.insight
    const insightStr = insight
      ? `${insight.imageSummary}. Emotion: ${insight.inferredEmotion}. Tags: ${insight.moodTags.join(', ')}`
      : ''

    const vs = this.vs
    const history: Array<{ role: string; content: string }> = []
    if (vs.transcriptFinal) history.push({ role: 'user', content: vs.transcriptFinal })
    if (vs.assistantText) history.push({ role: 'assistant', content: vs.assistantText })

    try {
      const res = await fetch('/api/asr-correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, conversationHistory: history, insight: insightStr, lang: this.ls.lang }),
      })
      if (!res.ok) return rawText
      const result: CorrectionResult = await res.json()
      return result.correctedText
    } catch {
      return rawText
    }
  }

  async sendText(text: string, isWarmUp = false): Promise<void> {
    if (!isWarmUp) {
      this.bs.showUser(text)
      this.vs.setTranscriptFinal(text)
      this.ss.setCurrentUserUtterance(text)
      this.ss.pushConversationTurn({ role: 'user', content: text, timestamp: new Date().toISOString() })
    }
    this.player.clear()
    this.abortCtrl?.abort()
    this.setState('thinking')
    await this.runLLM(text, isWarmUp)
  }

  private async runLLM(userText: string, isWarmUp = false): Promise<void> {
    this.abortCtrl = new AbortController()
    this.setState('thinking')
    const requestLang = this.ls.lang

    if (!isWarmUp) {
      await new Promise<void>((resolve) => setTimeout(resolve, 500))
      if (this.abortCtrl.signal.aborted) return
      this.bs.setReplyLang(requestLang)
      this.bs.setAutoSpeak(true)
      this.bs.startAssistantReply()
    }

    try {
      const history = this.ss.conversationHistory
        .slice(-12)
        .filter((turn) => !(turn.role === 'user' && turn.content === userText))

      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userText, lang: requestLang, history }),
        signal: this.abortCtrl.signal,
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        throw new Error(errBody.error ?? `HTTP ${res.status}`)
      }

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      this.setState('speaking')
      let buffer = ''
      let accumulated = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const data = line.slice(6).trim()
          if (data === '[DONE]') break
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content ?? ''
            if (delta && !isWarmUp) {
              accumulated += delta
              this.vs.appendAssistantText(delta)
              this.bs.appendText(delta)
            }
          } catch {
            // Section
          }
        }
      }

      if (!isWarmUp) {
        this.bs.setFullText(accumulated)
        this.bs.finishStream()
        this.ss.setCurrentAssistantReply(accumulated)
        this.ss.pushConversationTurn({ role: 'assistant', content: accumulated, timestamp: new Date().toISOString() })
      }

      this.setState('idle')
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
      const msg = e instanceof Error ? e.message : 'LLM request failed'
      this.vs.setError(msg)
      if (!isWarmUp) this.bs.finishStream()
      this.setState('idle')
    }
  }

  dispose(): void {
    this.abortCtrl?.abort()
    this.capture.dispose()
    this.player.dispose()
    this.gateway.dispose()
    stopSpeech()
  }
}

let _instance: VoiceOrchestrator | null = null

export function getVoiceOrchestrator(): VoiceOrchestrator {
  if (!_instance) _instance = new VoiceOrchestrator()
  return _instance
}

export function disposeVoiceOrchestrator(): void {
  _instance?.dispose()
  _instance = null
}
