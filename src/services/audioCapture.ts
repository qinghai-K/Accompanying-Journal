type ChunkCallback = (buf: ArrayBuffer) => void
type LevelCallback = (level: number) => void

export class AudioCapture {
  private ctx: AudioContext | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private workletNode: AudioWorkletNode | null = null
  private stream: MediaStream | null = null
  private onChunkCb: ChunkCallback | null = null
  private onLevelCb: LevelCallback | null = null

  onChunk(cb: ChunkCallback) { this.onChunkCb = cb }
  onLevel(cb: LevelCallback) { this.onLevelCb = cb }

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        sampleRate: 16000,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })

    try {
      this.ctx = new AudioContext({ sampleRate: 16000 })
    } catch {
      this.ctx = new AudioContext()
    }

    await this.ctx.audioWorklet.addModule('/workers/audioProcessor.worklet.js')

    this.source = this.ctx.createMediaStreamSource(this.stream)
    this.workletNode = new AudioWorkletNode(this.ctx, 'audio-processor')

    this.workletNode.port.onmessage = (event) => {
      if (event.data.type === 'chunk') {
        this.onChunkCb?.(event.data.buffer)
        this.onLevelCb?.(event.data.level)
      }
    }

    this.source.connect(this.workletNode)
  }

  stop(): void {
    this.source?.disconnect()
    this.workletNode?.disconnect()
    this.workletNode?.port.close()
    this.stream?.getTracks().forEach((track) => track.stop())
  }

  async dispose(): Promise<void> {
    this.stop()
    await this.ctx?.close()
    this.ctx = null
    this.source = null
    this.workletNode = null
    this.stream = null
    this.onChunkCb = null
    this.onLevelCb = null
  }
}
