import { create } from 'zustand'
import type { Lang } from './langStore'

export type BubbleRole = 'assistant' | 'user'

interface BubbleStore {
  visible: boolean
  text: string          // Section
  revealedText: string  // Section
  translated: string
  isTranslating: boolean
  isSpeaking: boolean
  isStreaming: boolean
  isThinking: boolean
  isFlipping: boolean
  autoSpeak: boolean
  role: BubbleRole
  replyLang: Lang

  startThinking: () => void
  show: (text: string, autoSpeak?: boolean) => void
  appendText: (delta: string) => void   // Section
  setFullText: (text: string) => void   // Section
  finishStream: () => void
  showUser: (text: string) => void
  startAssistantReply: (autoSpeak?: boolean) => void
  setRevealedText: (t: string) => void
  setFlipping: (v: boolean) => void
  setReplyLang: (lang: Lang) => void
  setAutoSpeak: (v: boolean) => void
  hide: () => void
  setTranslated: (t: string) => void
  setIsTranslating: (v: boolean) => void
  setIsSpeaking: (v: boolean) => void
}

const DEV = process.env.NODE_ENV === 'development'

export const useBubbleStore = create<BubbleStore>((set) => ({
  visible: false,
  text: '',
  revealedText: '',
  translated: '',
  isTranslating: false,
  isSpeaking: false,
  isStreaming: false,
  isThinking: false,
  isFlipping: false,
  autoSpeak: true,
  role: 'assistant',
  replyLang: 'zh',

  startThinking: () => {
    if (DEV) console.log('[bubble] startThinking()')
    set({ visible: true, text: '', revealedText: '', translated: '',
          isTranslating: false, isStreaming: false, isThinking: true, autoSpeak: true, role: 'assistant' })
  },

  show: (text, autoSpeak = true) => {
    if (DEV) console.log(`[bubble] show(), len: ${text.length}`)
    set({ visible: true, text, revealedText: '', translated: '',
          isTranslating: false, isStreaming: text === '', isThinking: false, autoSpeak, role: 'assistant' })
  },

  appendText: (delta) => set((s) => ({ text: s.text + delta, isThinking: false })),

  // Section
  setFullText: (text) => {
    if (DEV) console.log(`[bubble] setFullText(), len: ${text.length}`)
    set({ text, isStreaming: false, isThinking: false })
  },

  finishStream: () => {
    if (DEV) console.log('[bubble] finishStream()')
    set({ isStreaming: false, isThinking: false })
  },

  showUser: (text) => {
    if (DEV) console.log(`[bubble] showUser(): "${text.slice(0, 40)}"`)
    set({ visible: true, text, revealedText: '', translated: '',
          isTranslating: false, isStreaming: false, isThinking: false,
          isSpeaking: false, autoSpeak: true, role: 'user' })
  },

  startAssistantReply: (autoSpeak = true) => {
    if (DEV) console.log('[bubble] startAssistantReply()')
    set({ text: '', revealedText: '', translated: '', isStreaming: true,
          isThinking: true, isSpeaking: false, autoSpeak, role: 'assistant' })
  },

  setRevealedText: (t) => set({ revealedText: t }),

  setFlipping: (v) => set({ isFlipping: v }),
  setReplyLang: (lang) => set({ replyLang: lang }),
  setAutoSpeak: (v) => set({ autoSpeak: v }),

  hide: () => {
    if (DEV) console.log('[bubble] hide()')
    set({ visible: false, isThinking: false, isFlipping: false })
  },

  setTranslated: (t) => set({ translated: t, isTranslating: false }),
  setIsTranslating: (v) => set({ isTranslating: v }),
  setIsSpeaking: (v) => {
    if (DEV) console.log(`[bubble] isSpeaking: ${v}`)
    set({ isSpeaking: v })
  },
}))
