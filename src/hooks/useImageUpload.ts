'use client'

import { useCallback, useEffect, useState } from 'react'
import { processImageToParticles } from '@/lib/image/processImageToParticles'
import { useParticleStore } from '@/stores/particleStore'
import { detectQuality } from '@/lib/quality'

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

export function useImageUpload() {
  const setParticleData   = useParticleStore((s) => s.setParticleData)
  const setImageSize      = useParticleStore((s) => s.setImageSize)
  const setImageSource    = useParticleStore((s) => s.setImageSource)
  const setTargetCount    = useParticleStore((s) => s.setTargetCount)
  const setImageObjectUrl = useParticleStore((s) => s.setImageObjectUrl)

  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  useEffect(() => {
    const { targetCount: detected, preset } = detectQuality()
    setTargetCount(detected)
    if (process.env.NODE_ENV === 'development') {
      console.log(`[Quality] preset=${preset}, targetCount=${detected}`)
    }
  }, [setTargetCount])

  const processFile = useCallback((file: File) => {
    if (!ACCEPTED.includes(file.type)) {
      setError('Only JPG, PNG, and WebP are supported')
      return
    }
    setError(null)
    setLoading(true)

    const url = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      setImageSize({ w: img.naturalWidth, h: img.naturalHeight })
      setImageObjectUrl(url)

      setTimeout(() => {
        try {
          const data = processImageToParticles(img)
          setParticleData(data)
          setImageSource('uploaded')
        } catch (e) {
          setError('Image processing failed')
          console.error(e)
        } finally {
          setLoading(false)
        }
      }, 0)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setError('Image loading failed')
      setLoading(false)
    }
    img.src = url
  }, [setParticleData, setImageSize, setImageSource, setImageObjectUrl])

  return { processFile, loading, error }
}
