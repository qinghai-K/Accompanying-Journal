'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import ImageDropzone from '@/components/upload/ImageDropzone'
import SettingsPanel from '@/components/ui/SettingsPanel'
import AiBubble from '@/components/ui/AiBubble'
import DiaryCard from '@/components/ui/DiaryCard'
import LanguageToggle from '@/components/ui/LanguageToggle'
import VoiceBar from '@/components/voice/VoiceBar'
import SaveButton from '@/components/ui/SaveButton'
import PastMemoryLink from '@/components/ui/PastMemoryLink'
import DigitalHumanLink from '@/components/ui/DigitalHumanLink'
import GardenLink from '@/components/ui/GardenLink'
import MoodLink from '@/components/ui/MoodLink'
import CapsuleLink from '@/components/ui/CapsuleLink'
import MoonbeatSidebar from '@/components/music/MoonbeatSidebar'
import { useDefaultImage } from '@/hooks/useDefaultImage'
import { useImageFirstReply } from '@/hooks/useImageFirstReply'

const ParticleScene = dynamic(() => import('@/components/three/ParticleScene'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center">
      <div className="w-6 h-6 rounded-full border-2 border-white/10 border-t-transparent animate-spin" />
    </div>
  ),
})

export default function HomePage() {
  useDefaultImage()
  useImageFirstReply()

  return (
    <main className="relative w-screen h-screen bg-black overflow-hidden select-none">

      {/* Section */}
      <div className="absolute inset-0">
        <ParticleScene />
      </div>

      {/* Section */}
      <div className="absolute top-6 left-6 z-10 flex flex-col gap-2">
        <div className="pointer-events-none">
          <h1 className="text-white/60 text-base font-light tracking-[0.25em] uppercase">
            Emo Note
          </h1>
          <p className="text-white/20 text-[10px] tracking-[0.2em] mt-0.5">Stardust Memory</p>
        </div>
        <div className="pointer-events-auto">
          <LanguageToggle />
        </div>
      </div>

      {/* Section */}
      <div className="absolute top-6 left-1/2 -translate-x-1/2 z-10 pointer-events-auto flex items-center gap-3">
        <PastMemoryLink />
        <DigitalHumanLink />
        <GardenLink />
        <MoodLink />
        <CapsuleLink />
      </div>

      {/* Section */}
      <aside className="absolute top-6 right-6 flex items-start gap-2 z-10">
        <MoonbeatSidebar />
        <div className="w-52">
          <ImageDropzone />
        </div>
        <DiaryCard />
        <SettingsPanel />
      </aside>

      {/* Section */}
      <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none" style={{paddingBottom: '8rem'}}>
        <div className="pointer-events-auto">
          <AiBubble />
        </div>
      </div>

      {/* Section */}
      <div className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none">
        <div className="absolute inset-x-0 bottom-0 h-48
          bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
        <div className="relative flex items-end justify-center gap-3 pb-8 px-4 pointer-events-auto">
          <div className="w-full max-w-md">
            <VoiceBar />
          </div>
          <div className="flex-shrink-0 mb-[2px]">
            <SaveButton />
          </div>
        </div>
      </div>

      <div className="absolute bottom-8 right-6 z-20 pointer-events-auto">
        <Link
          href="/"
          className="button button-sm h-11 tracking-[0.08em]"
        >
          <span className="text-lg leading-none">&lt;</span>
          Back
        </Link>
      </div>

    </main>
  )
}
