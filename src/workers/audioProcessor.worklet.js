/**
 * AudioWorklet processor: handles audio on a separate thread.
 * Output: Float32 PCM to Int16 PCM, roughly one chunk every 40 ms.
 *
 * This file must stay plain JS because the browser loads it directly.
 * Load it with audioContext.audioWorklet.addModule('/workers/audioProcessor.worklet.js').
 */

class AudioProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [] }

  constructor() {
    super()
    // Section
    this.chunkSize = 640
    this.buffer = new Float32Array(this.chunkSize)
    this.bufferIndex = 0
  }

  process(inputs) {
    const input = inputs[0]
    if (!input || !input[0]) return true

    const channel = input[0]

    for (let i = 0; i < channel.length; i++) {
      this.buffer[this.bufferIndex++] = channel[i]

      if (this.bufferIndex >= this.chunkSize) {
        // Section
        const int16 = new Int16Array(this.chunkSize)
        let sum = 0
        for (let j = 0; j < this.chunkSize; j++) {
          const s = Math.max(-1, Math.min(1, this.buffer[j]))
          int16[j] = s < 0 ? s * 0x8000 : s * 0x7fff
          sum += Math.abs(this.buffer[j])
        }
        const level = sum / this.chunkSize

        // Section
        this.port.postMessage(
          { type: 'chunk', buffer: int16.buffer, level: level },
          [int16.buffer]
        )

        this.bufferIndex = 0
        this.buffer = new Float32Array(this.chunkSize)
      }
    }

    return true
  }
}

registerProcessor('audio-processor', AudioProcessor)
