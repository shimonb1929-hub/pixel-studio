import { Ellipsis, Plus, Proportions } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { drawLayer } from '../editor/compose.ts'
import { getContext2d } from '../editor/document.ts'
import { paintPage } from '../editor/gradient.ts'
import { allPages, pageIndex } from '../editor/pages.ts'
import type { DesignPage, EditorDocument } from '../editor/types.ts'
import { Tooltip } from './Tooltip.tsx'
import { unitShort } from './unitWords.ts'
import { documentPpi, formatInUnit, useUnit } from '../editor/units.ts'
import { useEscape } from '../hooks/useEscape.ts'
import { t } from '../i18n/i18n.ts'

const THUMB_HEIGHT = 36
const THUMB_MAX_WIDTH = 56

// A small picture of one page, drawn again a moment after it changes.
export function PageThumb({ doc, page, revision }: { doc: EditorDocument; page: DesignPage; revision: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scale = Math.min(THUMB_HEIGHT / page.height, THUMB_MAX_WIDTH / page.width)
  const width = Math.max(1, Math.round(page.width * scale))
  const height = Math.max(1, Math.round(page.height * scale))

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const canvas = ref.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      const ctx = getContext2d(canvas)
      ctx.imageSmoothingQuality = 'high'
      const s = canvas.width / page.width
      ctx.setTransform(s, 0, 0, s, 0, 0)
      paintPage(ctx, page, page.width, page.height, undefined, '#ffffff')
      for (const layer of page.layers) {
        if (!layer.visible || layer.opacity <= 0) continue
        ctx.globalAlpha = layer.opacity
        drawLayer(ctx, doc, layer)
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [doc, page, revision, width, height])

  return <canvas ref={ref} aria-hidden className="block rounded-[3px]" style={{ width, height }} />
}

interface PagesBarProps {
  doc: EditorDocument
  revision: number
  onGoTo: (index: number) => void
  onAdd: () => void
  onOtherSizes: () => void
  onCopy: () => void
  // Adds the pages of other files after this one.
  onFromFile: () => void
  onMove: (direction: 1 | -1) => void
  // A page was dragged to another place in the row.
  onMoveTo: (from: number, to: number) => void
  onDelete: () => void
  // Puts the picked thing on every page, or back on this page only.
  everyPage: { label: string; disabled: boolean; run: () => void }
  pageNumbers: { label: string; run: () => void }
  contentsList: { label: string; run: () => void }
  // Facing pages side by side, like an open book.
  spreads: { on: boolean; run: () => void }
}

// The pages of the design, in a row at the bottom. With one page it's just a button to add more.
export function PagesBar({ doc, revision, onGoTo, onAdd, onOtherSizes, onCopy, onFromFile, onMove, onMoveTo, onDelete, everyPage, pageNumbers, contentsList, spreads }: PagesBarProps) {
  const pages = allPages(doc)
  const current = pageIndex(doc)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [menuOpen])
  useEscape(menuOpen, () => setMenuOpen(false))

  // With more pages than fit in the row, the page being worked on is always one you can see.
  useEffect(() => {
    rowRef.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current, pages.length])

  // Dragging a page along the row: which one, and the gap it would land in (0 is before the first).
  const [drag, setDrag] = useState<{ from: number; gap: number } | null>(null)
  // Set right after a drag, so letting go isn't also taken as a click.
  const draggedRef = useRef(false)

  function gapAt(x: number): number {
    const row = rowRef.current
    if (!row) return 0
    const rtl = getComputedStyle(row).direction === 'rtl'
    const middles = Array.from(row.children, (item) => {
      const rect = item.getBoundingClientRect()
      return rect.left + rect.width / 2
    })
    const at = middles.findIndex((middle) => (rtl ? x > middle : x < middle))
    return at < 0 ? middles.length : at
  }

  // The mouse drags right away; a finger holds for a moment first, so sliding still scrolls the row.
  function startDrag(event: ReactPointerEvent, from: number) {
    if (event.button !== 0) return
    const touch = event.pointerType === 'touch'
    const start = { x: event.clientX, y: event.clientY }
    let x = start.x
    let on = false
    let gap = from
    const begin = () => {
      on = true
      gap = gapAt(x)
      setDrag({ from, gap })
    }
    const hold = touch ? window.setTimeout(begin, 350) : 0
    const move = (e: PointerEvent) => {
      x = e.clientX
      const far = Math.hypot(e.clientX - start.x, e.clientY - start.y)
      if (!on) {
        if (touch) {
          if (far > 8) stop()
          return
        }
        if (far < 5) return
        begin()
      }
      const row = rowRef.current
      if (row) {
        const rect = row.getBoundingClientRect()
        if (x < rect.left + 24) row.scrollLeft -= 12
        else if (x > rect.right - 24) row.scrollLeft += 12
      }
      gap = gapAt(x)
      setDrag({ from, gap })
    }
    // While a page is held, the finger moves it instead of scrolling.
    const still = (e: TouchEvent) => {
      if (on) e.preventDefault()
    }
    const stop = () => {
      window.clearTimeout(hold)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('touchmove', still)
      setDrag(null)
    }
    const drop = () => {
      const dragged = on
      stop()
      if (!dragged) return
      draggedRef.current = true
      window.setTimeout(() => (draggedRef.current = false), 0)
      const to = gap > from ? gap - 1 : gap
      if (to !== from) onMoveTo(from, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('touchmove', still, { passive: false })
  }

  const landing = drag && drag.gap !== drag.from && drag.gap !== drag.from + 1 ? drag.gap : null
  const several = pages.length > 1
  const sizes = new Set(pages.map((page) => `${page.width}x${page.height}`)).size > 1
  const [unit] = useUnit()
  const ppi = documentPpi(doc)
  const items: { label: string; run: () => void; disabled?: boolean; phone?: boolean }[] = [
    { label: t('Copy this page'), run: onCopy },
    { label: t('Add pages from a file…'), run: onFromFile },
    { label: t('Move page earlier'), run: () => onMove(-1), disabled: current === 0 },
    { label: t('Move page later'), run: () => onMove(1), disabled: current === pages.length - 1 },
    { label: everyPage.label, run: everyPage.run, disabled: everyPage.disabled },
    { label: pageNumbers.label, run: pageNumbers.run },
    ...(several ? [{ label: contentsList.label, run: contentsList.run }] : []),
    ...(pages.length > 2 || spreads.on ? [{ label: spreads.on ? t('See one page at a time') : t('See pages side by side'), run: spreads.run }] : []),
    { label: t('Make other sizes'), run: onOtherSizes, phone: true },
    { label: t('Delete this page'), run: onDelete },
  ]

  return (
    <nav
      aria-label={t('Pages')}
      className={`absolute bottom-3 end-3 flex max-w-[40%] items-center gap-1 rounded-xl border border-line bg-surface/95 p-1 shadow-card backdrop-blur lg:max-w-[min(40%,calc(50%-8rem))] ${menuOpen ? 'z-30' : 'z-10'}`}
    >
      {several && (
        <ol
          ref={rowRef}
          onClickCapture={(event) => {
            if (draggedRef.current) event.stopPropagation()
          }}
          className="flex min-w-0 select-none items-center gap-1 overflow-x-auto"
        >
          {pages.map((page, i) => (
            // Side by side, each pair of pages that face each other sits together.
            <li key={page.id} onPointerDown={(event) => startDrag(event, i)} className={`relative shrink-0 ${spreads.on && i > 0 && i % 2 === 1 ? 'ms-2' : ''} ${drag?.from === i ? 'opacity-50' : ''}`}>
              {landing === i && <span aria-hidden className="pointer-events-none absolute inset-y-1 -start-[3px] z-10 w-0.5 rounded-full bg-accent" />}
              {landing === pages.length && i === pages.length - 1 && <span aria-hidden className="pointer-events-none absolute inset-y-1 end-0 z-10 w-0.5 rounded-full bg-accent" />}
              <Tooltip
                side="top"
                title={sizes ? `${t('Page {number}', { number: i + 1 })} · ${formatInUnit(page.width, unit, ppi)} × ${formatInUnit(page.height, unit, ppi)} ${unitShort(unit)}` : t('Page {number}', { number: i + 1 })}
                description={t('Click to work on this page, or drag it to another place in the row. Page Up and Page Down go to the page before or after.')}
              >
                <button
                  type="button"
                  aria-label={t('Page {number}', { number: i + 1 })}
                  aria-current={i === current ? 'page' : undefined}
                  onClick={() => onGoTo(i)}
                  className={`flex flex-col items-center gap-0.5 rounded-lg px-1 pb-0.5 pt-1 text-[11px] tabular-nums transition-colors ${
                    i === current ? 'bg-accent-soft font-semibold text-accent' : 'text-ink-2 hover:bg-subtle'
                  }`}
                >
                  <span className={`rounded-[4px] ${i === current ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}>
                    <PageThumb doc={doc} page={page} revision={i === current ? revision : 0} />
                  </span>
                  {i + 1}
                </button>
              </Tooltip>
            </li>
          ))}
        </ol>
      )}
      <Tooltip
        side="top"
        title={t('Add page')}
        description={t('Add an empty page after this one, the same size, for booklets, menus and cards. A PDF download has every page.')}
      >
        <button
          type="button"
          aria-label={t('Add page')}
          onClick={onAdd}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
        >
          <Plus size={16} />
          {!several && t('Page')}
        </button>
      </Tooltip>
      <Tooltip
        side="top"
        title={t('Make other sizes')}
        description={t('Make this page again at other sizes, like a phone story, a post and a banner. Everything is moved to fit each size. Pro programs call this alternate layouts or magic resize.')}
        // On a phone the row of pages needs the room, so this is in the page options there.
        className={several ? 'hidden md:inline-flex' : 'inline-flex'}
      >
        <button
          type="button"
          aria-label={t('Make other sizes')}
          onClick={onOtherSizes}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
        >
          <Proportions size={16} />
        </button>
      </Tooltip>
      {several && (
        <div ref={menuRef} className="relative shrink-0">
          <Tooltip side="top" title={t('Page options')} description={t('Copy, move or delete the page you are working on.')}>
            <button
              type="button"
              aria-label={t('Page options')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-subtle hover:text-ink"
            >
              <Ellipsis size={16} />
            </button>
          </Tooltip>
          {menuOpen && (
            <div role="menu" className="absolute bottom-10 end-0 max-h-[calc(100vh-14rem)] w-56 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float">
              {items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  aria-disabled={item.disabled || undefined}
                  onClick={() => {
                    if (item.disabled) return
                    setMenuOpen(false)
                    item.run()
                  }}
                  className={`block w-full rounded-lg px-3 py-2 text-start text-[13px] text-ink hover:bg-subtle aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:hover:bg-transparent ${item.phone ? 'md:hidden' : ''}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  )
}
