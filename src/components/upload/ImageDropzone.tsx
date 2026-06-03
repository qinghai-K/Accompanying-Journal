'use client'

import { useCallback, useRef, useState } from 'react'
import { useImageUpload } from '@/hooks/useImageUpload'
import { useParticleStore } from '@/stores/particleStore'
import { clsx } from 'clsx'

export default function ImageDropzone() {
  const { processFile, loading, error } = useImageUpload()
  const imageSource = useParticleStore((s) => s.imageSource)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const hasImage = imageSource !== null

  const handleFile = useCallback((file: File | undefined) => {
    if (file) processFile(file)
  }, [processFile])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }, [handleFile])

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(true)
  }, [])

  const onDragLeave = useCallback(() => setDragging(false), [])

  const onInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0])
    e.target.value = ''
  }, [handleFile])

  return (
    <div
      onClick={() => !loading && inputRef.current?.click()}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      className={clsx(
        'button button-xs relative flex flex-col items-center justify-center gap-2',
        'w-full select-none',
        hasImage ? 'h-10' : 'h-28',
        dragging ? '!border-blue-300/80' : '',
        loading && 'pointer-events-none opacity-60',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={onInputChange}
      />

      {loading ? (
        <div className="flex items-center gap-2">
          <div className="h-3.5 w-3.5 rounded-full border-2 border-blue-400/70 border-t-transparent animate-spin" />
          <span className="text-[11px] text-white/40">Generating stardust...</span>
        </div>
      ) : hasImage ? (
        <div className="flex items-center gap-2">
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
          <span className="text-[11px] tracking-wide">
            {imageSource === 'uploaded' ? 'Change Image' : 'Custom Image'}
          </span>
        </div>
      ) : (
        <>
          <svg className="h-5 w-5 text-white/30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
          </svg>
          <span className="text-xs text-white/40">
            {dragging ? 'Release to upload' : 'Upload Your Photo'}
          </span>
          <span className="text-[10px] text-white/20">JPG / PNG / WebP</span>
        </>
      )}

      {error && (
        <span className="absolute -bottom-5 left-0 text-[11px] text-red-400/80">{error}</span>
      )}
    </div>
  )
}
