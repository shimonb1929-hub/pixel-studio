import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { flattenDocument } from '../editor/compose.ts'
import { getContext2d } from '../editor/document.ts'
import { linkAreas } from '../editor/links.ts'
import { pageDocuments, pageIndex, readsRightToLeft } from '../editor/pages.ts'
import type { EditorDocument } from '../editor/types.ts'
import { loadDesignFonts } from '../text/textLayer.ts'
import { t } from '../i18n/i18n.ts'

// Shows the design on the whole screen with nothing around it, a page at a time: to look at it
// calmly, or to show it to a room. Pages turn with a click, a swipe or the arrow keys.

// The buttons fade away when the pointer rests.
const REST_MS = 2200
const SWIPE = 50

export function FullScreenShow({ doc, onClose }: { doc: EditorDocument; onClose: () => void }) {
  const rootRef = useRef<HTMLDialogElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pages = useMemo(() => pageDocuments(doc), [doc])
  const [index, setIndex] = useState(() => pageIndex(doc))
  const [room, setRoom] = useState({ width: window.innerWidth, height: window.innerHeight })
  const [resting, setResting] = useState(false)
  const [fontsReady, setFontsReady] = useState(0)
  const restRef = useRef(0)
  const pressRef = useRef<{ x: number; y: number } | null>(null)
  const closeRef = useRef(onClose)
  useLayoutEffect(() => {
    closeRef.current = onClose
  })
  const page = pages[index]
  const rtl = readsRightToLeft(doc)

  const zoom = Math.min(room.width / page.width, room.height / page.height)
  const width = Math.round(page.width * zoom)
  const height = Math.round(page.height * zoom)

  const turn = (by: number) => setIndex((i) => Math.min(pages.length - 1, Math.max(0, i + by)))

  function wake() {
    setResting(false)
    window.clearTimeout(restRef.current)
    restRef.current = window.setTimeout(() => setResting(true), REST_MS)
  }

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (!root.open) root.showModal()
    // The keys go to the show itself, not to one of its buttons.
    root.focus()
    restRef.current = window.setTimeout(() => setResting(true), REST_MS)
    let entered = false
    // Phones without a real full screen still get the whole window.
    root.requestFullscreen?.().then(() => (entered = true), () => {})
    const onChange = () => {
      if (entered && !document.fullscreenElement) closeRef.current()
    }
    const onResize = () => setRoom({ width: window.innerWidth, height: window.innerHeight })
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('resize', onResize)
    return () => {
      entered = false
      window.clearTimeout(restRef.current)
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('resize', onResize)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  useEffect(() => {
    let gone = false
    loadDesignFonts(page).then(() => !gone && setFontsReady((n) => n + 1), () => {})
    return () => {
      gone = true
    }
  }, [page])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Drawn at the screen's own detail, so words and shapes are sharp.
    const scale = Math.min(6, zoom * (window.devicePixelRatio || 1))
    const picture = flattenDocument(page, '#ffffff', scale)
    canvas.width = picture.width
    canvas.height = picture.height
    getContext2d(canvas).drawImage(picture, 0, 0)
  }, [page, zoom, fontsReady])

  function release(event: PointerEvent) {
    const from = pressRef.current
    pressRef.current = null
    if (!from || (event.target as HTMLElement).closest('button, a')) return
    const across = event.clientX - from.x
    // A swipe pulls the next page in from the side it's on.
    if (Math.abs(across) > SWIPE) turn(across < 0 !== rtl ? 1 : -1)
    else if (event.pointerType === 'mouse' && event.button === 0) turn(1)
  }

  const button = 'flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30 aria-disabled:opacity-30 aria-disabled:hover:bg-white/15'
  const several = pages.length > 1

  return (
    <dialog
      ref={rootRef}
      aria-label={t('Full screen')}
      tabIndex={-1}
      dir={rtl ? 'rtl' : 'ltr'}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => {
        const ahead = rtl ? 'ArrowLeft' : 'ArrowRight'
        const back = rtl ? 'ArrowRight' : 'ArrowLeft'
        const steps: Record<string, number> = { [ahead]: 1, ArrowDown: 1, PageDown: 1, [back]: -1, ArrowUp: -1, PageUp: -1, Home: -pages.length, End: pages.length }
        if (!(event.target as HTMLElement).closest('button, a')) Object.assign(steps, { ' ': 1, Enter: 1 })
        const by = steps[event.key]
        if (event.key === 'Escape') onClose()
        else if (by) turn(by)
        else return
        event.preventDefault()
        event.stopPropagation()
      }}
      onPointerMove={wake}
      onPointerDown={(event) => {
        wake()
        pressRef.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerUp={release}
      className={`m-0 h-dvh max-h-none w-screen max-w-none touch-none select-none overflow-hidden outline-none bg-[#101114] p-0 ${resting ? 'cursor-none' : ''}`}
    >
      <div className="relative flex h-full w-full items-center justify-center">
        <div className="relative" style={{ width, height }}>
          <canvas ref={canvasRef} role="img" aria-label={t('Page {number}', { number: index + 1 })} className="block h-full w-full" />
          {linkAreas(page).map((area, i) => (
            <a
              key={i}
              href={area.url}
              target="_blank"
              rel="noreferrer"
              aria-label={area.url}
              className="absolute"
              style={{ left: area.x * zoom, top: area.y * zoom, width: area.width * zoom, height: area.height * zoom }}
            />
          ))}
        </div>
        <div
          className={`absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 p-4 transition-opacity duration-500 focus-within:opacity-100 ${resting ? 'opacity-0' : ''}`}
        >
          {several && (
            <>
              <button type="button" aria-label={t('Previous page')} className={button} aria-disabled={index === 0} onClick={() => turn(-1)}>
                {rtl ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
              </button>
              <span aria-live="polite" className="rounded-full bg-black/45 px-3 py-1.5 text-[13px] tabular-nums text-white">
                {t('{number} of {count}', { number: index + 1, count: pages.length })}
              </span>
              <button type="button" aria-label={t('Next page')} className={button} aria-disabled={index === pages.length - 1} onClick={() => turn(1)}>
                {rtl ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
              </button>
            </>
          )}
          <button type="button" aria-label={t('Close full screen')} className={button} onClick={onClose}>
            <X size={20} />
          </button>
        </div>
      </div>
    </dialog>
  )
}
