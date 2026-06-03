'use client'

import { useEffect, useRef } from 'react'
import { processImageToParticles } from '@/lib/image/processImageToParticles'
import { useParticleStore } from '@/stores/particleStore'
import { DEFAULT_PARTICLE_IMAGE } from '@/lib/constants/defaultAssets'

export function useDefaultImage() {
  const setParticleData   = useParticleStore((s) => s.setParticleData)
  const setImageSize      = useParticleStore((s) => s.setImageSize)
  const setImageSource    = useParticleStore((s) => s.setImageSource)
  const setImageObjectUrl = useParticleStore((s) => s.setImageObjectUrl)
  const particleData      = useParticleStore((s) => s.particleData)
  const ranOnce = useRef(false)

  useEffect(() => {
    if (ranOnce.current || particleData) return
    ranOnce.current = true

    const img = new Image()

    img.onload = () => {
      setImageSize({ w: img.naturalWidth, h: img.naturalHeight })
      setImageObjectUrl(DEFAULT_PARTICLE_IMAGE)

      setTimeout(() => {
        try {
          const data = processImageToParticles(img)
          setParticleData(data)
          setImageSource('default')
        } catch (e) {
          console.error('[defaultImage] particle extraction failed:', e)
        }
      }, 0)
    }

    img.onerror = () => {
      console.warn(`[defaultImage] default image loading failed: ${DEFAULT_PARTICLE_IMAGE}`)
    }

    img.src = DEFAULT_PARTICLE_IMAGE
  }, []) // Section
}
