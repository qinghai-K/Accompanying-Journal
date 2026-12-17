'use client'

import { useEffect, useRef } from 'react'
import { useParticleStore } from '@/stores/particleStore'
import { useBubbleStore } from '@/stores/bubbleStore'
import { useDiaryStore, type ImageInsight } from '@/stores/diaryStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useLangStore } from '@/stores/langStore'

const DEV = process.env.NODE_ENV === 'development'

async function resizeImageToDataUrl(src: string, maxW: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const scale = Math.min(1, maxW / img.naturalWidth)
      const w = Math.round(img.naturalWidth * scale)
      const h = Math.round(img.naturalHeight * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, w, h)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => reject(new Error(`Image resize failed: ${src.slice(0, 80)}`))
    img.src = src
  })
}

async function makeThumbnail(src: string, maxW = 320): Promise<string> {
  return resizeImageToDataUrl(src, maxW, 0.65)
}

async function makeParticleSource(src: string, maxW = 1440): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const scale = Math.min(1, maxW / img.naturalWidth)
      const w = Math.round(img.naturalWidth * scale)
      const h = Math.round(img.naturalHeight * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, w, h)
      resolve(canvas.toDataURL('image/jpeg', 0.94))
    }
    img.onerror = () => reject(new Error(`Particle image load failed: ${src.slice(0, 80)}`))
    img.src = src
  })
}

async function blobUrlToBase64(blobUrl: string): Promise<string> {
  const res = await fetch(blobUrl)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Failed to convert uploaded image blob to base64'))
    reader.readAsDataURL(blob)
  })
}

async function streamSSE(
  url: string,
  body: unknown,
  signal: AbortSignal,
  onDelta: (delta: string) => void,
): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`${url} failed: ${res.status} ${errText}`)
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let result = ''
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const data = line.slice(6).trim()
      if (data === '[DONE]') break
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content ?? ''
        if (delta) {
          result += delta
          onDelta(delta)
        }
      } catch {
        // Section
      }
    }
  }
  return result
}

export function useImageFirstReply() {
  const imageSource = useParticleStore((s) => s.imageSource)
  const imageObjectUrl = useParticleStore((s) => s.imageObjectUrl)
  const prevSource = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (imageSource !== 'uploaded') {
      prevSource.current = imageSource
      return
    }
    if (prevSource.current === 'uploaded') return
    prevSource.current = 'uploaded'
    if (!imageObjectUrl) return

    abortRef.current?.abort('replaced by newer image upload')
    const controller = new AbortController()
    abortRef.current = controller
    const { signal } = controller

    const lang = useLangStore.getState().lang
    useDiaryStore.getState().reset()

    void (async () => {
      if (DEV) console.log('[phase3] start, blobUrl:', imageObjectUrl)

      let imageData = ''
      try {
        imageData = await blobUrlToBase64(imageObjectUrl)
        if (signal.aborted) return
      } catch (e) {
        if (signal.aborted || (e instanceof Error && e.name === 'AbortError')) return
        if (DEV) console.error('[phase3] blob->base64 failed:', e)
        return
      }

      useSessionStore.getState().setCurrentImageBase64(imageData)
      try {
        const particleUrl = await makeParticleSource(imageObjectUrl)
        if (signal.aborted) return
        useSessionStore.getState().setCurrentParticleImageUrl(particleUrl)
      } catch {
        if (signal.aborted) return
        useSessionStore.getState().setCurrentParticleImageUrl(imageData)
      }

      useSessionStore.setState({
        sessionConversationStart: useSessionStore.getState().conversationHistory.length,
      })

      useBubbleStore.getState().startThinking()

      let visionImage = imageData
      try {
        visionImage = await resizeImageToDataUrl(imageObjectUrl, 768, 0.78)
        if (signal.aborted) return
      } catch {
        if (signal.aborted) return
        if (DEV) console.warn('[phase3] vision resize failed, using original base64')
      }

      const analyzePromise = (async (): Promise<ImageInsight | null> => {
        try {
          const res = await fetch('/api/image-analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imageUrl: visionImage }),
            signal,
          })
          if (res.ok) {
            const insight = await res.json() as ImageInsight
            useDiaryStore.getState().setInsight(insight)
            useSessionStore.getState().setImageInsight(insight)
            return insight
          }
        } catch (e) {
          if (signal.aborted || (e instanceof Error && e.name === 'AbortError')) return null
          if (DEV) console.warn('[phase3] analyze error:', e)
        }
        return null
      })()

      try {
        useBubbleStore.getState().show('', true)
        await streamSSE(
          '/api/image-reply',
          { imageUrl: visionImage, lang },
          signal,
          (delta) => useBubbleStore.getState().appendText(delta),
        )

        if (!useBubbleStore.getState().text.trim()) {
          const fallback = lang === 'en'
            ? 'What story is in this photo? Want to tell me about it?'
            : 'What story is inside this photo? Want to tell me about it?'
          useBubbleStore.getState().appendText(fallback)
        }
        useBubbleStore.getState().finishStream()

        const assistantContent = useBubbleStore.getState().text
        if (assistantContent.trim()) {
          useSessionStore.getState().pushConversationTurn({
            role: 'assistant',
            content: assistantContent,
            timestamp: new Date().toISOString(),
          })
          useSessionStore.getState().setCurrentImageReply(assistantContent)
        }
      } catch (e) {
        if (signal.aborted || (e instanceof Error && e.name === 'AbortError')) return
        if (DEV) console.warn('[phase3] first reply error:', e)
        if (!useBubbleStore.getState().text.trim()) {
          const fallback = lang === 'en'
            ? 'What story is in this photo? Want to tell me about it?'
            : 'What story is inside this photo? Want to tell me about it?'
          useBubbleStore.getState().appendText(fallback)
        }
        useBubbleStore.getState().finishStream()
      }

      let insight: ImageInsight | null = null
      try {
        insight = await analyzePromise
      } catch {
        if (signal.aborted) return
      }

      if (!insight) return

      try {
        useSessionStore.getState().setNoteStatus('generating')
        useSessionStore.getState().setCurrentDiary('')
        const history = useSessionStore.getState().conversationHistory.slice(-10)

        await streamSSE(
          '/api/diary',
          { insight, lang, conversationHistory: history },
          signal,
          (delta) => useSessionStore.getState().appendDiary(delta),
        )

        const diaryText = useSessionStore.getState().currentDiary
        useSessionStore.getState().setNoteStatus('ready')

        let coverUrl: string | undefined
        try {
          coverUrl = await makeThumbnail(imageObjectUrl)
          if (signal.aborted) return
          if (coverUrl) useSessionStore.getState().setCurrentCoverUrl(coverUrl)
        } catch {
          if (signal.aborted) return
        }

        useSessionStore.getState().addNote({
          id: `diary-${Date.now()}`,
          type: 'diary',
          title: insight.inferredEmotion || 'Diary',
          content: diaryText,
          createdAt: new Date().toISOString(),
          source: 'image-upload',
          coverUrl,
          particleImageUrl: useSessionStore.getState().currentParticleImageUrl || imageData || coverUrl,
          tags: [insight.inferredEmotion, ...insight.moodTags].filter(Boolean),
        })
      } catch (e) {
        useSessionStore.getState().setNoteStatus('error')
        if (signal.aborted || (e instanceof Error && e.name === 'AbortError')) return
        if (DEV) console.warn('[phase3] diary error:', e)
      }
    })()

    return () => {
      if (!controller.signal.aborted) controller.abort('image-first-reply cleanup')
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [imageSource, imageObjectUrl]) // Section
}
