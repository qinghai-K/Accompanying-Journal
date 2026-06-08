import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ImageInsight } from './diaryStore'

export type NoteType = 'diary' | 'memory' | 'image-insight'
export type NoteStatus = 'idle' | 'generating' | 'ready' | 'error'

export interface ConversationTurn {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface MemoryNote {
  id: string
  type: NoteType
  title: string
  content: string
  createdAt: string            // Section
  source: string               // Section
  coverUrl?: string            // Section
  particleImageUrl?: string    // Section
  tags?: string[]              // Section

  // Section
  updatedAt?: string           // Section
  topic?: string               // Section
  imageUrl?: string            // Section
  imageInsight?: ImageInsight  // Section
  imageReply?: string          // Section
  conversation?: ConversationTurn[]  // Section
  diaryText?: string           // Section
}

interface SessionStore {
  // Section
  currentImageInsight: ImageInsight | null
  currentImageEmotion: string

  // Section
  currentImageBase64: string     // Section
  currentImageReply: string      // Section
  currentCoverUrl: string        // Section
  currentParticleImageUrl: string // Section

  // Section
  sessionConversationStart: number

  // Section
  currentUserUtterance: string
  currentAssistantReply: string
  conversationHistory: ConversationTurn[]

  // Section
  currentDiary: string
  currentNoteStatus: NoteStatus

  // Section
  memoryNotes: MemoryNote[]

  // Section
  setImageInsight: (insight: ImageInsight) => void
  setCurrentImageBase64: (base64: string) => void
  setCurrentImageReply: (text: string) => void
  setCurrentCoverUrl: (url: string) => void
  setCurrentParticleImageUrl: (url: string) => void
  setCurrentUserUtterance: (text: string) => void
  setCurrentAssistantReply: (text: string) => void
  appendAssistantReply: (delta: string) => void
  pushConversationTurn: (turn: ConversationTurn) => void
  setCurrentDiary: (text: string) => void
  appendDiary: (delta: string) => void
  setNoteStatus: (status: NoteStatus) => void
  addNote: (note: MemoryNote) => void
  /** Collect all current session data into a full MemoryNote and persist it. */
  saveMemorySession: () => MemoryNote | null
  /** After save: clear saveable data to prevent duplicate saves, without disrupting page display. */
  markSessionSaved: () => void
  /** Delete a memory note by id from persistent storage. */
  deleteMemoryNote: (id: string) => void
  clearSession: () => void
}

const DEV = process.env.NODE_ENV === 'development'
const MAX_STORED_IMAGE_CHARS = 120_000
const MAX_STORED_NOTES = 30
const MAX_STORED_CONVERSATION_TURNS = 20

function keepSmallImage(value?: string) {
  if (!value || value.length > MAX_STORED_IMAGE_CHARS) return undefined
  return value
}

function sanitizeNoteForStorage(note: MemoryNote): MemoryNote {
  const conversation = note.conversation?.slice(-MAX_STORED_CONVERSATION_TURNS)

  return {
    ...note,
    coverUrl: keepSmallImage(note.coverUrl),
    imageUrl: keepSmallImage(note.imageUrl),
    particleImageUrl: keepSmallImage(note.particleImageUrl),
    conversation: conversation && conversation.length > 0 ? conversation : undefined,
  }
}

function sanitizeNotesForStorage(notes: MemoryNote[]) {
  return notes
    .slice(-MAX_STORED_NOTES)
    .map(sanitizeNoteForStorage)
}

export const useSessionStore = create<SessionStore>()(
  persist(
    (set, get) => ({
      currentImageInsight: null,
      currentImageEmotion: '',
      currentImageBase64: '',
      currentImageReply: '',
      currentCoverUrl: '',
      currentParticleImageUrl: '',
      sessionConversationStart: 0,
      currentUserUtterance: '',
      currentAssistantReply: '',
      conversationHistory: [],
      currentDiary: '',
      currentNoteStatus: 'idle',
      memoryNotes: [],

      setImageInsight: (insight) => {
        if (DEV) console.log('[session] image analyze done')
        set({ currentImageInsight: insight, currentImageEmotion: insight.inferredEmotion })
      },

      setCurrentImageBase64: (base64) => set({ currentImageBase64: base64 }),
      setCurrentImageReply: (text) => set({ currentImageReply: text }),
      setCurrentCoverUrl: (url) => set({ currentCoverUrl: url }),
      setCurrentParticleImageUrl: (url) => set({ currentParticleImageUrl: url }),

      setCurrentUserUtterance: (text) => set({ currentUserUtterance: text }),

      setCurrentAssistantReply: (text) => set({ currentAssistantReply: text }),

      appendAssistantReply: (delta) =>
        set((s) => ({ currentAssistantReply: s.currentAssistantReply + delta })),

      pushConversationTurn: (turn) => {
        if (DEV) console.log('[session] chat history updated')
        set((s) => ({ conversationHistory: [...s.conversationHistory, turn] }))
      },

      setCurrentDiary: (text) => set({ currentDiary: text }),

      appendDiary: (delta) => set((s) => ({ currentDiary: s.currentDiary + delta })),

      setNoteStatus: (status) => {
        if (DEV) {
          if (status === 'generating') console.log('[session] diary generating')
          if (status === 'ready')     console.log('[session] diary ready')
        }
        set({ currentNoteStatus: status })
      },

      addNote: (note) => {
        if (DEV) {
          console.log('[session] note saved')
          if (note.type === 'memory') console.log('[session] memory updated')
        }
        set((s) => ({ memoryNotes: [...s.memoryNotes, sanitizeNoteForStorage(note)] }))
      },

      saveMemorySession: () => {
        const s = get()

        // Section
        const hasImage = !!s.currentImageBase64
        const hasConversation = s.conversationHistory.length > s.sessionConversationStart
        if (!hasImage && !hasConversation) {
          if (DEV) console.warn('[session] saveMemorySession: nothing to save')
          return null
        }

        // Section
        const sessionConversation = s.conversationHistory.slice(s.sessionConversationStart)

        const now = new Date().toISOString()
        const insight = s.currentImageInsight

        // Section
        const title = insight?.inferredEmotion
          || (s.currentDiary ? s.currentDiary.slice(0, 30).trim() : '')
          || (s.currentImageReply ? s.currentImageReply.slice(0, 30).trim() : '')
          || 'Memory'

        const note: MemoryNote = {
          id: `memory-${Date.now()}`,
          type: 'memory',
          title,
          content: s.currentDiary || s.currentImageReply || '',
          createdAt: now,
          updatedAt: now,
          source: hasImage ? 'image-upload' : 'chat',
          coverUrl: s.currentCoverUrl && s.currentCoverUrl.length < 100_000
            ? s.currentCoverUrl : undefined,
          particleImageUrl: keepSmallImage(s.currentParticleImageUrl)
            || keepSmallImage(s.currentImageBase64)
            || keepSmallImage(s.currentCoverUrl),
          tags: insight
            ? [insight.inferredEmotion, ...insight.moodTags].filter(Boolean)
            : undefined,
          topic: insight?.imageSummary?.slice(0, 60) || undefined,
          // Section
          imageReply: s.currentImageReply || undefined,
          conversation: sessionConversation.length > 0 ? sessionConversation : undefined,
          diaryText: s.currentDiary || undefined,
        }

        if (DEV) console.log('[session] saveMemorySession: saved', note.id)

        set((prev) => ({ memoryNotes: [...prev.memoryNotes, sanitizeNoteForStorage(note)] }))
        return note
      },

      markSessionSaved: () => {
        const s = get()
        // Section
        // Section
        set({
          currentImageBase64: '',
          currentImageReply: '',
          currentCoverUrl: '',
          currentParticleImageUrl: '',
          currentDiary: '',
          currentNoteStatus: 'idle',
          sessionConversationStart: s.conversationHistory.length,
        })
        if (DEV) console.log('[session] markSessionSaved: session data cleared for dedup')
      },

      deleteMemoryNote: (id) => {
        set((s) => ({ memoryNotes: s.memoryNotes.filter((n) => n.id !== id) }))
      },

      clearSession: () => {
        const s = get()
        set({
          currentImageInsight: null,
          currentImageEmotion: '',
          currentImageBase64: '',
          currentImageReply: '',
          currentCoverUrl: '',
          currentParticleImageUrl: '',
          currentUserUtterance: '',
          currentAssistantReply: '',
          currentDiary: '',
          currentNoteStatus: 'idle',
          // Section
          sessionConversationStart: s.conversationHistory.length,
        })
      },
    }),
    {
      name: 'emo-note-session',
      // Section
      // Section
      // Section
      partialize: (s) => ({
        memoryNotes: sanitizeNotesForStorage(s.memoryNotes),
      }),
      merge: (persisted, current) => {
        const restored = persisted as Partial<SessionStore> | undefined
        return {
          ...current,
          ...restored,
          memoryNotes: sanitizeNotesForStorage(restored?.memoryNotes ?? []),
        }
      },
    },
  ),
)
