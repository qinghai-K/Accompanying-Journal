/**
 * GatewayClient: communicates with the local gateway WebSocket service.
 *
 * Handles connection, reconnection, messaging, and cleanup.
 * Message type definitions stay in sync with gateway/src/session.ts.
 */

export type GatewayMessage =
  | { type: 'connected'; sessionId: string }
  | { type: 'asr_interim'; text: string }
  | { type: 'asr_final'; text: string }
  | { type: 'tts_chunk'; audio: string; isLast: boolean }
  | { type: 'state_change'; state: string }
  | { type: 'error'; message: string }
  | { type: 'pong' }

type MessageHandler = (msg: GatewayMessage) => void
type StatusHandler = (connected: boolean) => void

export class GatewayClient {
  private ws: WebSocket | null = null
  private url: string
  private onMessageCb: MessageHandler | null = null
  private onStatusCb: StatusHandler | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempts = 0
  private readonly maxReconnects = 5
  private disposed = false

  constructor(url: string) {
    this.url = url
  }

  onMessage(cb: MessageHandler) { this.onMessageCb = cb }
  onStatus(cb: StatusHandler)  { this.onStatusCb = cb }

  connect(): void {
    if (this.disposed) return
    try {
      this.ws = new WebSocket(this.url)
    } catch (e) {
      console.warn('[gateway] WebSocket not available:', e)
      return
    }

    this.ws.onopen = () => {
      console.log('[gateway] connected')
      this.reconnectAttempts = 0
      this.onStatusCb?.(true)
      this.startPing()
    }

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as GatewayMessage
        this.onMessageCb?.(msg)
      } catch { /* ignore malformed */ }
    }

    this.ws.onclose = () => {
      this.onStatusCb?.(false)
      this.scheduleReconnect()
    }

    this.ws.onerror = (e) => {
      console.warn('[gateway] ws error', e)
    }
  }

  private pingTimer: ReturnType<typeof setInterval> | null = null
  private startPing() {
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }))
      }
    }, 20000)
  }

  private scheduleReconnect() {
    if (this.disposed || this.reconnectAttempts >= this.maxReconnects) return
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 16000)
    this.reconnectAttempts++
    console.log(`[gateway] reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`)
    this.reconnectTimer = setTimeout(() => this.connect(), delay)
  }

  send(msg: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  sendAudioChunk(buffer: ArrayBuffer): void {
    // Section
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
    this.send({ type: 'audio_chunk', data: btoa(binary) })
  }

  startAsr(lang: 'zh' | 'en' = 'zh') { this.send({ type: 'start_asr', lang }) }
  stopAsr()  { this.send({ type: 'stop_asr' }) }

  dispose(): void {
    this.disposed = true
    if (this.pingTimer)       clearInterval(this.pingTimer)
    if (this.reconnectTimer)  clearTimeout(this.reconnectTimer)
    this.ws?.close()
    this.ws = null
  }
}
