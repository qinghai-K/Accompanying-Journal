import type { SampledPixel } from '@/lib/image/samplePixels'
import { remap } from '@/lib/math/remap'

export type LayerType = 'core' | 'mid' | 'outer' | 'halo'

// Section
export const LAYER_VALUE: Record<LayerType, number> = {
  core:  0.00,
  mid:   0.33,
  outer: 0.67,
  halo:  1.00,
}

interface MapConfig {
  depthStrength: number   // Section
  jitter: number          // Section
  scale: number           // Section
  aspectRatio: number     // Section
  layer: LayerType
}

export interface Particle3D {
  x: number
  y: number
  z: number
  r: number
  g: number
  b: number
  random: number
}

// Section
// Section
// Section
const LAYER_XY_JITTER: Record<LayerType, number> = {
  core:  0.04,   // Section
  mid:   0.25,   // Section
  outer: 0.70,   // Section
  halo:  0.50,   // Section
}

// Section
// Section
// Section
// Section
// Section
// Section
// Section
// Section
// Section
// Section
// Section
// Section
const LAYER_DEPTH_SCALE: Record<LayerType, number> = {
  core:  0.05,   // Section
  mid:   0.18,   // Section
  outer: 0.40,   // Section
  halo:  0.70,   // Section
}

/**
 * Map normalized pixel coordinates into 3D world coordinates.
 *
 * Key design:
 * - The core layer compresses z heavily, keeping projected XY shift very small.
 * - XY jitter is layered so core particles remain almost stable.
 * - The halo keeps enough depth to suggest 3D without entering the subject area.
 */
export function mapPixelTo3D(pixel: SampledPixel, config: MapConfig): Particle3D {
  const { depthStrength, jitter, scale, aspectRatio, layer } = config

  const xyJitter    = jitter * LAYER_XY_JITTER[layer]
  const depthScale  = LAYER_DEPTH_SCALE[layer]

  // Section
  const baseX = (pixel.x - 0.5) * scale * aspectRatio
  const baseY = -(pixel.y - 0.5) * scale

  // Section
  const x = baseX + (Math.random() - 0.5) * xyJitter * scale
  const y = baseY + (Math.random() - 0.5) * xyJitter * scale

  // Section
  const baseZ = remap(pixel.brightness, 0, 1, -depthStrength, depthStrength)
  const z = baseZ * depthScale + (Math.random() - 0.5) * xyJitter * 2

  return {
    x, y, z,
    r: pixel.r,
    g: pixel.g,
    b: pixel.b,
    random: Math.random(),
  }
}
