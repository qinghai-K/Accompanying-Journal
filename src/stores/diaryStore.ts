import { create } from 'zustand'
import { useSessionStore } from './sessionStore'

export interface ImageInsight {
  imageSummary: string
  visualElements: string[]
  inferredEmotion: string
  moodTags: string[]
  memoryTone: string
  diarySeed: string
}

interface DiaryStore {
  insight: ImageInsight | null
  setInsight: (insight: ImageInsight) => void
  reset: () => void
}

const DEV = process.env.NODE_ENV === 'development'

export const useDiaryStore = create<DiaryStore>((set) => ({
  insight: null,

  setInsight: (insight) => {
    if (DEV) console.log(`[diary] setInsight() — emotion: "${insight.inferredEmotion}", tags: ${JSON.stringify(insight.moodTags)}`)
    set({ insight })
  },

  reset: () => {
    if (DEV) console.log('[diary] reset()')
    set({ insight: null })
    useSessionStore.getState().clearSession()
  },
}))
