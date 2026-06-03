/**
 * extractEdgeParticles
 *
 * Extract edge dust and outer stardust particles from uploaded images instead of particleizing the full image.
 *
 * Particle distribution:
 *   - Edge dust: clusters near image contours and high-contrast edges, slightly spreading outward.
 *   - Outer stardust: floats sparsely outside the image edge for a dreamlike feel.
 *
 * The subject is no longer rebuilt; ImagePlane displays it as a high-resolution texture.
 */

import type { ParticleData } from '@/types/particle'

// Section
const WORLD_SCALE = 4.0

// Section
const EDGE_DUST_COUNT  = 18000
const OUTER_HALO_COUNT = 6000
const TOTAL_COUNT      = EDGE_DUST_COUNT + OUTER_HALO_COUNT

// Section
const MAX_SPAWN_POOL = 5000

function perceivedBrightness(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Section
function liftColor(v: number): number {
  if (v < 0.005) return 0.04   // Section
  return Math.pow(v, 0.55)
}

export function extractEdgeParticles(img: HTMLImageElement): ParticleData {
  // Section
  const maxDim = 512
  const scaleF = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
  const W = Math.max(1, Math.floor(img.naturalWidth  * scaleF))
  const H = Math.max(1, Math.floor(img.naturalHeight * scaleF))
  const AR = W / H   // Section

  const canvas = document.createElement('canvas')
  canvas.width  = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, W, H)
  const raw = ctx.getImageData(0, 0, W, H).data
  // Section
  canvas.width = 0; canvas.height = 0

  // Section
  const bright = new Float32Array(W * H)
  const alpha  = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const idx = i * 4
    const r = raw[idx] / 255
    const g = raw[idx + 1] / 255
    const b = raw[idx + 2] / 255
    bright[i] = perceivedBrightness(r, g, b)
    alpha[i]  = raw[idx + 3] / 255
  }

  // Section
  // Section
  interface Candidate {
    nx: number   // Section
    ny: number   // Section
    r: number; g: number; b: number
    score: number
  }

  const STEP = 2   // Section
  const candidates: Candidate[] = []

  for (let py = STEP; py < H - STEP; py += STEP) {
    for (let px = STEP; px < W - STEP; px += STEP) {
      const idx = py * W + px
      if (alpha[idx] < 0.08) continue         // Section
      if (bright[idx] < 0.015) continue       // Section

      // Section
      const bC = bright[idx]
      const bR = bright[py * W + (px + STEP)] ?? bC
      const bL = bright[py * W + (px - STEP)] ?? bC
      const bD = bright[(py + STEP) * W + px] ?? bC
      const bU = bright[(py - STEP) * W + px] ?? bC
      const edgeGrad = (Math.abs(bC - bR) + Math.abs(bC - bL) + Math.abs(bC - bD) + Math.abs(bC - bU))

      // Section
      const nx = px / W
      const ny = py / H
      const borderDist = Math.min(nx, 1 - nx, ny, 1 - ny)
      const borderBonus = Math.max(0, 1 - borderDist / 0.20)   // Section

      const score = edgeGrad * 2 + borderBonus * 0.4

      if (score < 0.05) continue   // Section

      const rawIdx = idx * 4
      candidates.push({
        nx,
        ny,
        r: raw[rawIdx] / 255,
        g: raw[rawIdx + 1] / 255,
        b: raw[rawIdx + 2] / 255,
        score,
      })
    }
  }

  // Section
  if (candidates.length < 50) {
    for (let py = 0; py < H; py += 3) {
      for (let px = 0; px < W; px += 3) {
        const idx = py * W + px
        if (alpha[idx] < 0.08) continue
        const rawIdx = idx * 4
        candidates.push({
          nx: px / W,
          ny: py / H,
          r: raw[rawIdx] / 255,
          g: raw[rawIdx + 1] / 255,
          b: raw[rawIdx + 2] / 255,
          score: 0.5,
        })
      }
    }
  }

  if (candidates.length === 0) {
    // Section
    return {
      positions: new Float32Array(0),
      colors:    new Float32Array(0),
      randoms:   new Float32Array(0),
      sizes:     new Float32Array(0),
      edges:     new Float32Array(0),
      layers:    new Float32Array(0),
      count: 0,
    }
  }

  // Section
  candidates.sort((a, b) => b.score - a.score)
  const pool = candidates.slice(0, MAX_SPAWN_POOL)

  // Section
  const positions = new Float32Array(TOTAL_COUNT * 3)
  const colors    = new Float32Array(TOTAL_COUNT * 3)
  const randoms   = new Float32Array(TOTAL_COUNT)
  const sizes     = new Float32Array(TOTAL_COUNT)
  const edges     = new Float32Array(TOTAL_COUNT)
  const layers    = new Float32Array(TOTAL_COUNT)

  let count = 0

  // Section
  // Section
  // Section
  for (let i = 0; i < EDGE_DUST_COUNT; i++) {
    const src = pool[Math.floor(Math.random() * pool.length)]

    // Section
    const baseWX =  (src.nx - 0.5) * WORLD_SCALE * AR
    const baseWY = -(src.ny - 0.5) * WORLD_SCALE

    // Section
    const dx = baseWX
    const dy = baseWY
    const dist = Math.sqrt(dx * dx + dy * dy) || 1
    const nx = dx / dist
    const ny = dy / dist

    // Section
    const spread = 0.02 + Math.random() * Math.random() * 0.18
    const jitter = (Math.random() - 0.5) * 0.04

    const wx = baseWX + nx * spread + (-ny) * jitter
    const wy = baseWY + ny * spread + ( nx) * jitter
    const wz = (Math.random() - 0.5) * 0.30   // Section

    positions[count * 3]     = wx
    positions[count * 3 + 1] = wy
    positions[count * 3 + 2] = wz

    // Section
    const lift = Math.max(1.0, 0.9 / Math.max(0.1, perceivedBrightness(src.r, src.g, src.b)))
    colors[count * 3]     = Math.min(1, liftColor(src.r) * lift * 0.85)
    colors[count * 3 + 1] = Math.min(1, liftColor(src.g) * lift * 0.85)
    colors[count * 3 + 2] = Math.min(1, liftColor(src.b) * lift * 0.85)

    randoms[count] = Math.random()
    sizes[count]   = 0.30 + Math.random() * 0.40   // Section
    edges[count]   = src.score > 0.3 ? 0.6 : 0.3   // Section
    layers[count]  = 0.50   // Section
    count++
  }

  // Section
  // Section
  // Section
  for (let i = 0; i < OUTER_HALO_COUNT; i++) {
    const src = pool[Math.floor(Math.random() * pool.length)]

    const baseWX =  (src.nx - 0.5) * WORLD_SCALE * AR
    const baseWY = -(src.ny - 0.5) * WORLD_SCALE

    const dx = baseWX
    const dy = baseWY
    const dist = Math.sqrt(dx * dx + dy * dy) || 1
    const nx = dx / dist
    const ny = dy / dist

    // Section
    const t = Math.random()
    const spread = 0.12 + t * t * 0.40
    const angle  = (Math.random() - 0.5) * 0.5   // Section

    const cosA = Math.cos(angle)
    const sinA = Math.sin(angle)
    const nxR  = nx * cosA - ny * sinA
    const nyR  = nx * sinA + ny * cosA

    const wx = baseWX + nxR * spread
    const wy = baseWY + nyR * spread
    const wz = (Math.random() - 0.5) * 0.80   // Section

    positions[count * 3]     = wx
    positions[count * 3 + 1] = wy
    positions[count * 3 + 2] = wz

    // Section
    colors[count * 3]     = Math.min(1, liftColor(src.r) * 0.55)
    colors[count * 3 + 1] = Math.min(1, liftColor(src.g) * 0.55)
    colors[count * 3 + 2] = Math.min(1, liftColor(src.b) * 0.55)

    randoms[count] = Math.random()
    sizes[count]   = 0.18 + Math.random() * 0.25   // Section
    edges[count]   = 0   // Section
    layers[count]  = 1.00   // Section
    count++
  }

  return {
    positions: positions.slice(0, count * 3),
    colors:    colors.slice(0, count * 3),
    randoms:   randoms.slice(0, count),
    sizes:     sizes.slice(0, count),
    edges:     edges.slice(0, count),
    layers:    layers.slice(0, count),
    count,
  }
}
