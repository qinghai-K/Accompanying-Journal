import { perceivedBrightness } from '@/lib/math/remap'
import type { ImageProcessConfig } from '@/types/particle'

export interface SampledPixel {
  x: number
  y: number
  r: number
  g: number
  b: number
  brightness: number
  saturation: number
  edgeScore: number
  importance: number
}

/**
 * Sampling strategy v2:
 * 1. Use a 5x oversampled rough scan to build a dense candidate set.
 * 2. Compute edgeScore, saturation, brightness, and alpha.
 * 3. importance = 0.30*brightness + 0.35*edgeScore + 0.25*saturation + 0.10*alpha
 * 4. Use a steep probability curve, importance^1.5, to separate subject and background density.
 *    - importance=0.1 keeps about 3%
 *    - importance=0.4 keeps about 25%
 *    - importance=0.7 keeps about 59%
 *    - importance=1.0 keeps about 100%
 */
export function samplePixels(
  imageData: ImageData,
  config: Pick<ImageProcessConfig, 'targetCount' | 'brightnessThreshold' | 'alphaThreshold'>
): SampledPixel[] {
  const { width, height, data } = imageData
  const totalPixels = width * height
  const step = Math.max(1, Math.sqrt(totalPixels / (config.targetCount * 5)))

  const pixels: SampledPixel[] = []

  const getPixel = (ix: number, iy: number) => {
    const i = (Math.min(iy, height - 1) * width + Math.min(ix, width - 1)) * 4
    return {
      r: data[i]     / 255,
      g: data[i + 1] / 255,
      b: data[i + 2] / 255,
      a: data[i + 3] / 255,
    }
  }

  for (let py = 0; py < height; py += step) {
    for (let px = 0; px < width; px += step) {
      const ix = Math.floor(px)
      const iy = Math.floor(py)

      const { r, g, b, a } = getPixel(ix, iy)

      if (a < config.alphaThreshold) continue

      const brightness = perceivedBrightness(r, g, b)
      if (brightness < config.brightnessThreshold) continue
      const right  = getPixel(ix + 1, iy)
      const down   = getPixel(ix, iy + 1)
      const left   = getPixel(ix - 1, iy)
      const up     = getPixel(ix, iy - 1)
      const bRight = perceivedBrightness(right.r, right.g, right.b)
      const bDown  = perceivedBrightness(down.r,  down.g,  down.b)
      const bLeft  = perceivedBrightness(left.r,  left.g,  left.b)
      const bUp    = perceivedBrightness(up.r,    up.g,    up.b)
      const edgeScore = Math.min(1,
        (Math.abs(brightness - bRight) +
         Math.abs(brightness - bDown)  +
         Math.abs(brightness - bLeft)  +
         Math.abs(brightness - bUp)) * 2
      )
      const cMax = Math.max(r, g, b)
      const cMin = Math.min(r, g, b)
      const saturation = cMax > 0.01 ? (cMax - cMin) / cMax : 0
      const importance = 0.30 * brightness + 0.35 * edgeScore + 0.25 * saturation + 0.10 * a
      const keepProb = Math.pow(importance, 1.5)
      if (Math.random() > keepProb) continue

      pixels.push({ x: ix / width, y: iy / height, r, g, b, brightness, saturation, edgeScore, importance })
    }
  }

  return pixels
}
