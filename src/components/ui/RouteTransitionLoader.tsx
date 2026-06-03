'use client'

import { MouseEvent, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'

const MIN_LOADING_MS = 520
const DIGITAL_HUMAN_PATH = '/demo'
const HOLD_READY_PATHS = new Set([DIGITAL_HUMAN_PATH])
const DIGITAL_HUMAN_READY_EVENT = 'digital-human-ready'
const ROUTE_LOADING_START_EVENT = 'route-transition:start'
const ROUTE_LOADING_DONE_EVENT = 'route-transition:done'

function isModifiedClick(event: MouseEvent<HTMLElement>) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
}

function getAnchor(target: EventTarget | null) {
  if (!(target instanceof Element)) return null
  return target.closest('a[href]') as HTMLAnchorElement | null
}

export default function RouteTransitionLoader() {
  const router = useRouter()
  const pathname = usePathname()
  const [loading, setLoading] = useState(false)
  const startedAt = useRef(0)
  const targetPath = useRef('')
  const holdUntilReady = useRef(false)
  const hideTimer = useRef<number | null>(null)

  const clearHideTimer = () => {
    if (hideTimer.current === null) return
    window.clearTimeout(hideTimer.current)
    hideTimer.current = null
  }

  const finishLoading = () => {
    const elapsed = Date.now() - startedAt.current
    clearHideTimer()
    hideTimer.current = window.setTimeout(() => {
      holdUntilReady.current = false
      targetPath.current = ''
      setLoading(false)
    }, Math.max(0, MIN_LOADING_MS - elapsed))
  }

  const beginLoading = (path: string, shouldHold = false) => {
    clearHideTimer()
    startedAt.current = Date.now()
    targetPath.current = path
    holdUntilReady.current = shouldHold
    setLoading(true)
  }

  useEffect(() => {
    if (!loading) return
    if (targetPath.current && targetPath.current !== pathname) return
    if (holdUntilReady.current && HOLD_READY_PATHS.has(pathname)) return
    finishLoading()
    return clearHideTimer
  }, [loading, pathname])

  useEffect(() => {
    const onClick = (nativeEvent: globalThis.MouseEvent) => {
      if (nativeEvent.defaultPrevented || isModifiedClick(nativeEvent as unknown as MouseEvent<HTMLElement>)) return
      const anchor = getAnchor(nativeEvent.target)
      if (!anchor) return
      if (anchor.target && anchor.target !== '_self') return
      if (anchor.hasAttribute('download')) return

      const url = new URL(anchor.href)
      if (url.origin !== window.location.origin) return
      if (url.pathname === window.location.pathname && url.search === window.location.search) return

      nativeEvent.preventDefault()
      beginLoading(url.pathname, HOLD_READY_PATHS.has(url.pathname))
      window.setTimeout(() => router.push(`${url.pathname}${url.search}${url.hash}`), 180)
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [router])

  useEffect(() => {
    const onProgrammaticStart = (event: Event) => {
      const detail = (event as CustomEvent<{ targetPath?: string; holdUntilReady?: boolean }>).detail
      beginLoading(detail?.targetPath ?? window.location.pathname, Boolean(detail?.holdUntilReady))
    }
    const onDigitalHumanReady = () => {
      if (targetPath.current === DIGITAL_HUMAN_PATH || window.location.pathname === DIGITAL_HUMAN_PATH) {
        finishLoading()
      }
    }
    const onProgrammaticDone = () => finishLoading()

    window.addEventListener(ROUTE_LOADING_START_EVENT, onProgrammaticStart)
    window.addEventListener(DIGITAL_HUMAN_READY_EVENT, onDigitalHumanReady)
    window.addEventListener(ROUTE_LOADING_DONE_EVENT, onProgrammaticDone)
    return () => {
      window.removeEventListener(ROUTE_LOADING_START_EVENT, onProgrammaticStart)
      window.removeEventListener(DIGITAL_HUMAN_READY_EVENT, onDigitalHumanReady)
      window.removeEventListener(ROUTE_LOADING_DONE_EVENT, onProgrammaticDone)
      clearHideTimer()
    }
  }, [])

  if (!loading) return null

  return (
    <div className="route-transition-loader loading" role="status" aria-label="Loading page">
      <svg viewBox="0 0 64 48" aria-hidden="true">
        <polyline id="back" points="2,24 12,24 18,10 30,40 40,18 48,24 62,24" />
        <polyline id="front" points="2,24 12,24 18,10 30,40 40,18 48,24 62,24" />
      </svg>
    </div>
  )
}
