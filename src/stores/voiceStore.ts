import { create } from 'zustand'

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

interface VoiceStore {
  // Section
  voiceState: VoiceState
  setVoiceState: (s: VoiceState) => void

  // Section
  isRecording: boolean
  setIsRecording: (v: boolean) => void

  // Section
  transcriptInterim: string
  transcriptFinal: string
  setTranscriptInterim: (t: string) => void
  setTranscriptFinal: (t: string) => void

  // Section
  assistantText: string
  setAssistantText: (t: string) => void
  appendAssistantText: (chunk: string) => void

  // Section
  audioLevel: number  // Section
  setAudioLevel: (v: number) => void

  // Section
  gatewayConnected: boolean
  setGatewayConnected: (v: boolean) => void
  sessionId: string | null
  setSessionId: (id: string | null) => void

  // Section
  error: string | null
  setError: (e: string | null) => void

  // Section
  clearConversation: () => void
}

export const useVoiceStore = create<VoiceStore>((set) => ({
  voiceState: 'idle',
  setVoiceState: (s) => set({ voiceState: s }),

  isRecording: false,
  setIsRecording: (v) => set({ isRecording: v }),

  transcriptInterim: '',
  transcriptFinal: '',
  setTranscriptInterim: (t) => set({ transcriptInterim: t }),
  setTranscriptFinal: (t) => set({ transcriptFinal: t, transcriptInterim: '' }),

  assistantText: '',
  setAssistantText: (t) => set({ assistantText: t }),
  appendAssistantText: (chunk) => set((s) => ({ assistantText: s.assistantText + chunk })),

  audioLevel: 0,
  setAudioLevel: (v) => set({ audioLevel: v }),

  gatewayConnected: false,
  setGatewayConnected: (v) => set({ gatewayConnected: v }),
  sessionId: null,
  setSessionId: (id) => set({ sessionId: id }),

  error: null,
  setError: (e) => set({ error: e }),

  clearConversation: () => set({
    transcriptInterim: '',
    transcriptFinal: '',
    assistantText: '',
    error: null,
  }),
}))
