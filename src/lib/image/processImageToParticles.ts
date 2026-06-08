import type { ParticleData, ImageProcessConfig, ImageProcessInput } from '@/types/particle'

const WORLD_HEIGHT = 4.0

const DEFAULT_CONFIG: ImageProcessConfig = {
  targetCount: 52000,
  depthStrength: 0.70,
  jitter: 0.018,
  brightnessThreshold: 0.02,
  alphaThreshold: 0.08,
  haloRatio: 0.55,
}

interface Candidate {
  nx: number
  ny: number
  wx: number
  wy: number
  r: number
  g: number
  b: number
  brightness: number
  edge: number
  border: number
  normalX: number
  normalY: number
}

function luma(r: number, g: number, b: number) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function lift(v: number) {
  if (v < 0.004) return 0.025
  return Math.pow(v, 0.68)
}

function coolEdgeColor(r: number, g: number, b: number, edge: number) {
  const br = luma(r, g, b)
  const silver = 0.58 + br * 0.45
  const blue = 0.78 + br * 0.30
  return [
    clamp(lift(r) * 0.38 + silver * 0.50 + edge * 0.10, 0, 1),
    clamp(lift(g) * 0.42 + silver * 0.58 + edge * 0.10, 0, 1),
    clamp(lift(b) * 0.52 + blue * 0.58 + edge * 0.14, 0, 1),
  ] as const
}

export function processImageData(input: ImageProcessInput): ParticleData {
  const { imageDataBuffer, width, height, config: cfg, viewportW, viewportH } = input
  const data = new Uint8ClampedArray(imageDataBuffer)
  const ar = width / height
  const totalPixels = width * height
  const rawStep = Math.sqrt(totalPixels / cfg.targetCount)
  const step = Math.max(1, Math.round(rawStep))

  const maskMax = Math.floor(cfg.targetCount * 0.22)
  const shellMax = Math.floor(cfg.targetCount * 0.36)
  const wispMax = Math.floor(cfg.targetCount * cfg.haloRatio)
  const ambientMax = Math.floor(cfg.targetCount * 0.07)
  const maxCount = maskMax + shellMax + wispMax + ambientMax

  const positions = new Float32Array(maxCount * 3)
  const colors = new Float32Array(maxCount * 3)
  const randoms = new Float32Array(maxCount)
  const sizes = new Float32Array(maxCount)
  const edges = new Float32Array(maxCount)
  const layers = new Float32Array(maxCount)
  const candidates: Candidate[] = []

  const pixel = (px: number, py: number) => {
    const x = Math.max(0, Math.min(width - 1, px))
    const y = Math.max(0, Math.min(height - 1, py))
    const i = (y * width + x) * 4
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    const a = data[i + 3] / 255
    return { r, g, b, a, brightness: luma(r, g, b) }
  }

  let count = 0

  for (let py = 0; py < height; py += step) {
    for (let px = 0; px < width; px += step) {
      const p = pixel(px, py)
      if (p.a < cfg.alphaThreshold || p.brightness < cfg.brightnessThreshold) continue

      const nx = px / width
      const ny = py / height
      const wx = (nx - 0.5) * WORLD_HEIGHT * ar
      const wy = -(ny - 0.5) * WORLD_HEIGHT
      const dx = nx - 0.5
      const dy = ny - 0.5
      const center = clamp(1 - Math.sqrt(dx * dx + dy * dy) * 1.8, 0, 1)

      const right = pixel(px + step, py).brightness
      const left = pixel(px - step, py).brightness
      const down = pixel(px, py + step).brightness
      const up = pixel(px, py - step).brightness
      const gx = right - left
      const gy = down - up
      const grad = Math.sqrt(gx * gx + gy * gy)
      const border = clamp(1 - Math.min(nx, 1 - nx, ny, 1 - ny) / 0.18, 0, 1)
      const edge = clamp(grad * 6.8 + border * 0.28 + p.brightness * 0.12, 0, 1)

      const radialLen = Math.sqrt(wx * wx + wy * wy) || 1
      let normalX = wx / radialLen
      let normalY = wy / radialLen
      if (grad > 0.018) {
        normalX = gx
        normalY = -gy
        const nLen = Math.sqrt(normalX * normalX + normalY * normalY) || 1
        normalX /= nLen
        normalY /= nLen
        if (normalX * wx + normalY * wy < 0) {
          normalX *= -1
          normalY *= -1
        }
      }

      if (edge > 0.20 || border > 0.25) {
        candidates.push({ nx, ny, wx, wy, r: p.r, g: p.g, b: p.b, brightness: p.brightness, edge, border, normalX, normalY })
        if (count < maskMax && (edge > 0.34 || Math.random() < edge * 0.18)) {
          const depth = (p.brightness - 0.32) * cfg.depthStrength + edge * 0.18
          positions[count * 3] = wx + (Math.random() - 0.5) * cfg.jitter
          positions[count * 3 + 1] = wy + (Math.random() - 0.5) * cfg.jitter
          positions[count * 3 + 2] = depth + (Math.random() - 0.5) * cfg.jitter * 2.2
          const color = coolEdgeColor(p.r, p.g, p.b, edge)
          colors[count * 3] = color[0]
          colors[count * 3 + 1] = color[1]
          colors[count * 3 + 2] = color[2]
          randoms[count] = Math.random()
          sizes[count] = 0.12 + p.brightness * 0.20 + edge * 0.26
          edges[count] = edge
          layers[count] = 0.34
          count++
        }
      }
    }
  }

  if (candidates.length === 0) {
    return {
      positions: positions.slice(0, count * 3),
      colors: colors.slice(0, count * 3),
      randoms: randoms.slice(0, count),
      sizes: sizes.slice(0, count),
      edges: edges.slice(0, count),
      layers: layers.slice(0, count),
      count,
    }
  }

  candidates.sort((a, b) => (b.edge + b.border * 0.4) - (a.edge + a.border * 0.4))
  const edgePool = candidates.slice(0, Math.min(candidates.length, 6500))
  const pick = () => edgePool[Math.floor(Math.random() * edgePool.length)]

  const addParticle = (
    x: number,
    y: number,
    z: number,
    color: readonly [number, number, number],
    size: number,
    edge: number,
    layer: number,
  ) => {
    if (count >= maxCount) return
    positions[count * 3] = x
    positions[count * 3 + 1] = y
    positions[count * 3 + 2] = z
    colors[count * 3] = color[0]
    colors[count * 3 + 1] = color[1]
    colors[count * 3 + 2] = color[2]
    randoms[count] = Math.random()
    sizes[count] = size
    edges[count] = edge
    layers[count] = layer
    count++
  }

  for (let i = 0; i < shellMax; i++) {
    const c = pick()
    const t = Math.random()
    const tangentX = -c.normalY
    const tangentY = c.normalX
    const spread = 0.025 + t * t * 0.20
    const side = (Math.random() - 0.5) * 0.09
    const color = coolEdgeColor(c.r, c.g, c.b, c.edge)
    addParticle(
      c.wx + c.normalX * spread + tangentX * side,
      c.wy + c.normalY * spread + tangentY * side,
      (Math.random() - 0.5) * 0.42 + c.edge * 0.16,
      color,
      0.18 + Math.random() * 0.34,
      0.72 + c.edge * 0.28,
      0.52,
    )
  }

  const strandCount = Math.max(180, Math.floor(wispMax / 28))
  for (let s = 0; s < strandCount && count < maxCount; s++) {
    const c = pick()
    const tangentX = -c.normalY
    const tangentY = c.normalX
    const strandLen = 0.34 + Math.random() * Math.random() * 1.65
    const strandWidth = 0.05 + Math.random() * 0.22
    const points = 14 + Math.floor(Math.random() * 22)
    const phase = Math.random() * Math.PI * 2
    const color = coolEdgeColor(c.r, c.g, c.b, c.edge)

    for (let i = 0; i < points && count < maxCount; i++) {
      const q = i / Math.max(1, points - 1)
      const curl = Math.sin(q * Math.PI * (1.15 + Math.random() * 0.45) + phase) * strandWidth * q
      const scatter = (Math.random() - 0.5) * 0.035 * (1 + q)
      const fade = 1 - q
      addParticle(
        c.wx + c.normalX * strandLen * q + tangentX * (curl + scatter),
        c.wy + c.normalY * strandLen * q + tangentY * (curl + scatter),
        (Math.random() - 0.5) * 0.72 + q * 0.35,
        [
          color[0] * (0.58 + fade * 0.34),
          color[1] * (0.62 + fade * 0.32),
          color[2] * (0.72 + fade * 0.28),
        ],
        (0.10 + Math.random() * 0.24) * (0.55 + fade * 0.75),
        0.80 + fade * 0.20,
        0.86,
      )
    }
  }

  const imgHalfW = WORLD_HEIGHT * ar * 0.5
  const imgHalfH = WORLD_HEIGHT * 0.5
  const vpHalfW = viewportW ? viewportW * 0.5 : imgHalfW * 1.8
  const vpHalfH = viewportH ? viewportH * 0.5 : imgHalfH * 1.8
  for (let i = 0; i < ambientMax && count < maxCount; i++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 0.62 + Math.random() * Math.random() * 1.25
    addParticle(
      Math.cos(angle) * (imgHalfW + radius * (vpHalfW - imgHalfW)),
      Math.sin(angle) * (imgHalfH + radius * (vpHalfH - imgHalfH)),
      (Math.random() - 0.5) * 2.1,
      [0.13 + Math.random() * 0.10, 0.17 + Math.random() * 0.14, 0.28 + Math.random() * 0.24],
      0.08 + Math.random() * 0.18,
      0.2,
      1.0,
    )
  }

  return {
    positions: positions.slice(0, count * 3),
    colors: colors.slice(0, count * 3),
    randoms: randoms.slice(0, count),
    sizes: sizes.slice(0, count),
    edges: edges.slice(0, count),
    layers: layers.slice(0, count),
    count,
  }
}

export function processImageToParticles(
  img: HTMLImageElement,
  config: Partial<ImageProcessConfig> = {},
): ParticleData {
  const cfg = { ...DEFAULT_CONFIG, ...config }
  const maxDim = 512
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.floor(img.naturalHeight * scale))

  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  canvas.width = 0
  canvas.height = 0

  const viewH = 2 * Math.tan((60 / 2) * (Math.PI / 180)) * 5
  const viewW = viewH * (window.innerWidth / window.innerHeight)

  return processImageData({
    imageDataBuffer: imageData.data.buffer,
    width: imageData.width,
    height: imageData.height,
    config: cfg,
    viewportW: viewW,
    viewportH: viewH,
  })
}
