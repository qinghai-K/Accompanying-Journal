import { create } from 'zustand'
import type { ParticleData } from '@/types/particle'
import type * as THREE from 'three'

type SceneState = 'idle' | 'listening' | 'thinking' | 'speaking'

export type ImageSource = 'default' | 'uploaded' | null

interface ParticleStore {
  particleData: ParticleData | null
  setParticleData: (data: ParticleData | null) => void

  imageSource: ImageSource
  setImageSource: (source: ImageSource) => void

  imageObjectUrl: string | null
  setImageObjectUrl: (url: string | null) => void

  imageSize: { w: number; h: number } | null
  setImageSize: (size: { w: number; h: number } | null) => void

  targetCount: number
  setTargetCount: (n: number) => void

  particleSize: number
  flowSpeed: number
  flowAmplitude: number
  mouseRadius: number
  forceX: number
  forceY: number
  forceZ: number
  glowIntensity: number
  gridScatter: number
  maskRadius: number
  maskSoftness: number
  imageGlow: number
  bloomStrength: number
  bloomRadius: number
  contrast: number
  colorShiftSpeed: number
  setParam: <K extends keyof ParamKeys>(key: K, value: number) => void

  audioLevel: number
  audioDance: number
  setAudioLevel: (v: number) => void
  setAudioDance: (v: number) => void

  sceneState: SceneState
  setSceneState: (s: SceneState) => void

  updateAudioLevel: (level: number) => void
  updateSceneState: (state: SceneState) => void

  interactionPoint: THREE.Vector3Like | null
  setInteractionPoint: (p: THREE.Vector3Like | null) => void
}

type ParamKeys = Pick<
  ParticleStore,
  | 'particleSize' | 'flowSpeed' | 'flowAmplitude'
  | 'mouseRadius' | 'forceX' | 'forceY' | 'forceZ'
  | 'glowIntensity' | 'gridScatter' | 'maskRadius' | 'maskSoftness'
  | 'imageGlow' | 'bloomStrength' | 'bloomRadius'
  | 'contrast' | 'colorShiftSpeed'
>

export const useParticleStore = create<ParticleStore>((set, get) => ({
  particleData: null,
  setParticleData: (data) => set({ particleData: data }),

  imageSource: null,
  setImageSource: (source) => set({ imageSource: source }),

  imageObjectUrl: null,
  setImageObjectUrl: (url) => {
    const prev = get().imageObjectUrl
    if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev)
    set({ imageObjectUrl: url })
  },

  imageSize: null,
  setImageSize: (size) => set({ imageSize: size }),

  targetCount: 80000,
  setTargetCount: (n) => set({ targetCount: n }),

  // Section
  particleSize:    0.42,
  flowSpeed:       0.10,
  flowAmplitude:   0.055,
  mouseRadius:     0.80,
  forceX:          0.15,
  forceY:          0.15,
  forceZ:          0.10,
  glowIntensity:   2.05,
  gridScatter:     0.62,
  maskRadius:      0.42,
  maskSoftness:    0.18,
  imageGlow:       0.82,
  bloomStrength:   1.22,
  bloomRadius:     0.72,
  contrast:        1.22,
  colorShiftSpeed: 0.05,
  setParam: (key, value) => set({ [key]: value }),

  audioLevel: 0,
  audioDance: 0,
  setAudioLevel: (v) => set({ audioLevel: v }),
  setAudioDance: (v) => set({ audioDance: v }),

  sceneState: 'idle',
  setSceneState: (s) => set({ sceneState: s }),

  updateAudioLevel: (level) => set({ audioLevel: level }),
  updateSceneState: (state) => set({ sceneState: state }),

  interactionPoint: null,
  setInteractionPoint: (p) => set({ interactionPoint: p }),
}))
