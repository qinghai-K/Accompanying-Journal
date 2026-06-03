import type { QualityPreset } from '@/lib/quality'

export interface ParticleData {
  positions: Float32Array
  colors: Float32Array
  randoms: Float32Array
  sizes: Float32Array
  edges: Float32Array
  layers: Float32Array   // Section
  count: number
}

export interface ImageProcessConfig {
  targetCount: number
  depthStrength: number
  jitter: number
  brightnessThreshold: number
  alphaThreshold: number
  haloRatio: number
}

// Section
export interface ImageProcessInput {
  imageDataBuffer: ArrayBuffer
  width: number
  height: number
  config: ImageProcessConfig
  viewportW?: number
  viewportH?: number
}

export interface ParticleUniforms {
  uTime: number
  uParticleSize: number
  uFlowSpeed: number
  uFlowAmplitude: number
  uMouseWorld: [number, number, number]  // Section
  uMouseRadius: number
  uRepulsionStrength: number
  uContrast: number
  uColorShiftSpeed: number
  uAudioLevel: number
  uAudioDance: number
}

export type { QualityPreset }
