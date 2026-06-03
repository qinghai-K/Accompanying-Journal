'use client'

import { useLangStore, type Lang } from '@/stores/langStore'
import { stopSpeech } from '@/services/tts'

export default function LanguageToggle() {
  const { lang, setLang } = useLangStore()

  const switchLang = (next: Lang) => {
    if (next === lang) return
    stopSpeech()
    setLang(next)
  }

  return (
    <div className="flex items-center gap-0 overflow-hidden rounded-full border border-white/[0.10] bg-white/[0.04] backdrop-blur-xl">
      <button
        type="button"
        onClick={() => switchLang('zh')}
        className={[
          'px-3 py-1 text-[11px] font-mono tracking-widest transition-colors',
          lang === 'zh'
            ? 'bg-white/[0.08] text-white/80'
            : 'text-white/25 hover:text-white/50',
        ].join(' ')}
      >
        Chinese
      </button>
      <span className="h-3 w-px bg-white/10" />
      <button
        type="button"
        onClick={() => switchLang('en')}
        className={[
          'px-3 py-1 text-[11px] font-mono tracking-widest transition-colors',
          lang === 'en'
            ? 'bg-white/[0.08] text-white/80'
            : 'text-white/25 hover:text-white/50',
        ].join(' ')}
      >
        EN
      </button>
    </div>
  )
}
