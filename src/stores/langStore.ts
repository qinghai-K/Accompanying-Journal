import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Lang = 'zh' | 'en'

interface LangStore {
  lang: Lang
  setLang: (l: Lang) => void
}

export const useLangStore = create<LangStore>()(
  persist(
    (set) => ({
      lang: 'zh',
      setLang: (l) => set({ lang: l }),
    }),
    {
      name: 'emo-note-lang',
      version: 1,
      migrate: () => ({ lang: 'zh' }),
    },
  ),
)
