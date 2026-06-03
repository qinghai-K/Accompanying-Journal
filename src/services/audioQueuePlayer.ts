/**
 * AudioQueuePlayer: Web Audio playback queue.
 *
 * Goals:
 * - Support continuous streamed chunk playback without gaps.
 * - Use nextStartTime to keep chunks aligned.
 * - Support stop and clear.
 * - Leave room for fade-in and fade-out.
 *
 * Current input: Int16 PCM from TTS chunks.
 * If DashScope TTS returns MP3 later, decode it before enqueueing.
 */

export class AudioQueuePlayer {
  private ctx: AudioContext | null = null
  private nextStartTime = 0
  private playing = false
  private gainNode: GainNode | null = null
  private readonly sampleRate: number

  constructor(sampleRate = 22050) {
    this.sampleRate = sampleRate
  }

  private ensureCtx() {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioContext({ sampleRate: this.sampleRate })
      this.gainNode = this.ctx.createGain()
      this.gainNode.connect(this.ctx.destination)
      this.nextStartTime = 0
    }
    return this.ctx
  }

  /**
   * Enqueue one PCM Int16 chunk.
   * @param int16Buffer  ArrayBuffer（Int16 PCM）
   * @param sampleRate Chunk sample rate, which may differ from the context and require resampling.
   */
  enqueueInt16(int16Buffer: ArrayBuffer, sampleRate?: number): void {
    const ctx = this.ensureCtx()
    const int16 = new Int16Array(int16Buffer)
    if (int16.length === 0) return

    // Section
    const float32 = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768
    }

    // Section
    const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate ?? this.sampleRate)
    audioBuffer.copyToChannel(float32, 0)

    const source = ctx.createBufferSource()
    source.buffer = audioBuffer
    source.connect(this.gainNode!)

    // Section
    const now = ctx.currentTime
    const startAt = Math.max(now, this.nextStartTime)
    source.start(startAt)
    this.nextStartTime = startAt + audioBuffer.duration
    this.playing = true

    source.onended = () => {
      // Section
      if (ctx.currentTime >= this.nextStartTime - 0.01) {
        this.playing = false
      }
    }
  }

  /**
   * Enqueue base64-encoded Int16 PCM from gateway WebSocket messages.
   */
  enqueueBase64(base64: string, sampleRate?: number): void {
    const binary = atob(base64)
    const buf = new ArrayBuffer(binary.length)
    const view = new Uint8Array(buf)
    for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i)
    this.enqueueInt16(buf, sampleRate)
  }

  stop(): void {
    if (this.gainNode) {
      this.gainNode.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.05)
    }
    this.nextStartTime = 0
    this.playing = false
  }

  clear(): void {
    this.stop()
    // Section
    this.ctx?.close()
    this.ctx = null
    this.gainNode = null
  }

  dispose(): void {
    this.clear()
  }

  get isPlaying() { return this.playing }
}
