import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface GardenProfile {
  name: string
  personality: string
  lifeStory: string
  favoriteThings: string
  appearance: string
  skinColor: string
  hairColor: string
  outfitColor: string
  accessoryColor: string
  avatarImage?: string
  voiceSampleName?: string
  voiceSampleAudio?: string
}

export interface GardenMessage {
  id: string
  role: 'user' | 'companion'
  text: string
  createdAt: string
}

interface GardenStore {
  profile: GardenProfile
  messages: GardenMessage[]
  setProfile: (patch: Partial<GardenProfile>) => void
  setAvatarImage: (image?: string) => void
  setVoiceSampleName: (name?: string) => void
  setVoiceSampleAudio: (audio?: string) => void
  addMessage: (message: Omit<GardenMessage, 'id' | 'createdAt'>) => GardenMessage
  clearMessages: () => void
}

const defaultProfile: GardenProfile = {
  name: 'Momo',
  personality: 'Warm, quiet, gently humorous, and very patient.',
  lifeStory: 'A small companion living in the Memory Garden, remembering ordinary days, old photos, family stories, favorite songs, and details people do not want to lose.',
  favoriteThings: 'Likes walking, quiet music, caring for flowers and grass, and slowly talking with people.',
  appearance: 'An Animal Crossing inspired small character with a round head, soft eyes, simple clothing, and calm, cute movements.',
  skinColor: '#f2c9a7',
  hairColor: '#6f4a36',
  outfitColor: '#8fb5d9',
  accessoryColor: '#f4a6b8',
}

function localizeLegacyDefaults(profile: Partial<GardenProfile> & { voiceStyle?: string }): GardenProfile {
  return {
    name: profile.name && profile.name !== 'Momo' ? profile.name : defaultProfile.name,
    personality: profile.personality || profile.voiceStyle || defaultProfile.personality,
    lifeStory:
      profile.lifeStory === 'A small companion who remembers ordinary days, old photos, family stories, favorite songs, and the little details people are afraid to forget.'
        ? defaultProfile.lifeStory
        : profile.lifeStory || defaultProfile.lifeStory,
    favoriteThings: profile.favoriteThings || defaultProfile.favoriteThings,
    appearance:
      profile.appearance === 'Animal Crossing inspired small character with a round head, soft eyes, simple clothes, and calm movements.'
        ? defaultProfile.appearance
        : profile.appearance || defaultProfile.appearance,
    skinColor: profile.skinColor || defaultProfile.skinColor,
    hairColor: profile.hairColor || defaultProfile.hairColor,
    outfitColor: profile.outfitColor || defaultProfile.outfitColor,
    accessoryColor: profile.accessoryColor || defaultProfile.accessoryColor,
    avatarImage: profile.avatarImage,
    voiceSampleName: profile.voiceSampleName,
    voiceSampleAudio: profile.voiceSampleAudio,
  }
}

export const useGardenStore = create<GardenStore>()(
  persist(
    (set, get) => ({
      profile: defaultProfile,
      messages: [],

      setProfile: (patch) => set((state) => ({
        profile: { ...state.profile, ...patch },
      })),

      setAvatarImage: (image) => set((state) => ({
        profile: { ...state.profile, avatarImage: image },
      })),

      setVoiceSampleName: (name) => set((state) => ({
        profile: { ...state.profile, voiceSampleName: name },
      })),

      setVoiceSampleAudio: (audio) => set((state) => ({
        profile: { ...state.profile, voiceSampleAudio: audio },
      })),

      addMessage: (message) => {
        const item = {
          ...message,
          id: `garden-message-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          createdAt: new Date().toISOString(),
        }
        set((state) => ({
          messages: [...state.messages, item].slice(-80),
        }))
        return item
      },

      clearMessages: () => set({ messages: [] }),
    }),
    {
      name: 'emo-note-garden',
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<GardenStore> | undefined
        const profile = localizeLegacyDefaults({
          ...currentState.profile,
          ...persisted?.profile,
        })
        return {
          ...currentState,
          ...persisted,
          profile,
        }
      },
      partialize: (state) => ({
        profile: state.profile,
        messages: state.messages.slice(-30),
      }),
    },
  ),
)

export function getGardenContext() {
  const { profile, messages } = useGardenStore.getState()
  return {
    profile,
    messages: messages.slice(-12),
  }
}
