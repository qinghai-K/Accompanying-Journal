/**
 * Device capability detection plus quality presets.
 *
 * Preset strategy, called in the browser:
 *   high   -> 100,000 particles, DPR capped at 1.5
 *   medium ->  70,000 particles, DPR capped at 1.25
 *   low    ->  40,000 particles, DPR capped at 1.0
 *
 * Signals, intentionally conservative:
 *   - navigator.deviceMemory in GB, supported by Chrome
 *   - navigator.hardwareConcurrency logical core count
 *   - window.devicePixelRatio, where high DPR often indicates mobile
 */

export type QualityPreset = 'high' | 'medium' | 'low'

export interface QualityConfig {
  preset: QualityPreset
  targetCount: number
  maxDpr: number
}

export function detectQuality(): QualityConfig {
  // Section
  if (typeof window === 'undefined') {
    return { preset: 'medium', targetCount: 70000, maxDpr: 1.25 }
  }

  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
  const cores  = navigator.hardwareConcurrency ?? 4
  const dpr    = window.devicePixelRatio ?? 1

  // Section
  if (memory <= 2 || cores <= 2 || (dpr > 2 && cores <= 4)) {
    return { preset: 'low', targetCount: 40000, maxDpr: 1.0 }
  }

  // Section
  if (memory <= 4 || cores <= 4) {
    return { preset: 'medium', targetCount: 70000, maxDpr: 1.25 }
  }

  // Section
  return { preset: 'high', targetCount: 100000, maxDpr: 1.5 }
}
