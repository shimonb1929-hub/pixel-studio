import { Check, Combine, Undo2, X } from 'lucide-react'
import type { MultiPolygon } from 'polygon-clipping'
import { useMemo, useRef, useState } from 'react'
import type { BuildParts, BuildShapeState } from '../hooks/useBuildShape.ts'
import type { Point, Viewport } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { ChoiceGroup } from './Dialog.tsx'
import { Tooltip } from './Tooltip.tsx'
import { Button } from './ui.tsx'

// The small card beside the design while a shape is built from pieces.
export function BuildShapePanel({ state }: { state: BuildShapeState }) {
  return (
    <section
      aria-label={t('Build a shape')}
      onKeyDown={(event) => event.key !== 'Enter' && event.key !== 'Escape' && !event.ctrlKey && !event.metaKey && event.stopPropagation()}
      className="absolute bottom-20 end-3 [@media(max-height:500px)]:bottom-3 z-[22] flex max-h-[calc(100%-5.75rem)] [@media(max-height:500px)]:max-h-[calc(100%-1.5rem)] w-[320px] max-w-[calc(100%-1.5rem)] flex-col gap-3 overflow-y-auto rounded-card border border-line bg-surface/95 p-4 shadow-card backdrop-blur"
    >
      <Tooltip title={t('Build a shape')} description={t('Where shapes cross, they fall into pieces. Join the pieces you want into one shape, and take away the rest.')}>
        <h2 className="flex cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
          <Combine size={15} className="text-accent" aria-hidden />
          {t('Build a shape')}
        </h2>
      </Tooltip>
      <ChoiceGroup
        name={t('What brushing does')}
        value={state.mode}
        onChange={state.onMode}
        options={[
          { value: 'join', label: t('Join pieces'), description: t('Brush over pieces to make them one shape. A click makes one piece a shape of its own, and fills an empty space.') },
          { value: 'away', label: t('Remove pieces'), description: t('Click a piece, or brush over several, to take them away. Holding Alt does the same while joining.') },
        ]}
      />
      <p role="status" className="text-[13px] leading-snug text-ink-2">
        {state.mode === 'join' ? t('Press on a piece and drag over the others to make them one shape.') : t('Click or drag over the pieces you don’t want.')}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" className="me-auto h-8 px-2 text-[13px]" disabled={!state.steps} onClick={state.back} tip={{ title: t('Step back'), description: t('Take back the last thing you did here.'), shortcut: 'Ctrl+Z' }}>
          <Undo2 size={14} />
          {t('Step back')}
        </Button>
        <Button variant="ghost" className="h-8 px-2 text-[13px]" onClick={state.cancel} tip={{ title: t('Cancel'), description: t('Leave the shapes as they were.'), shortcut: 'Esc' }}>
          <X size={14} />
          {t('Cancel')}
        </Button>
        <Button variant="primary" className="h-8 px-3 text-[13px]" onClick={state.apply} tip={{ title: t('Done'), description: t('Keep what you built. You can undo it.'), shortcut: 'Enter' }}>
          <Check size={14} />
          {t('Done')}
        </Button>
      </div>
    </section>
  )
}

const outlineOf = (area: MultiPolygon) => area.map((polygon) => polygon.map((ring) => `M${ring.map(([x, y]) => `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join('L')}Z`).join('')).join('')

// The pieces over the design: thin lines around each, the one under the pointer lit up, and the
// ones being brushed over lit until the button is let go.
export function BuildPieces({ state, viewport }: { state: BuildParts; viewport: Viewport }) {
  const areaRef = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState<number | null>(null)
  const [away, setAway] = useState(false)
  const brush = useRef<{ pointer: number; last: Point; parts: number[] } | null>(null)
  const [brushed, setBrushed] = useState<number[]>([])
  const outlines = useMemo(() => state.parts.map((p) => ({ ...p, d: outlineOf(p.area) })), [state.parts])
  const takes = state.mode === 'away' || away

  const pointOf = (event: React.PointerEvent): Point => {
    const area = areaRef.current?.getBoundingClientRect()
    return { x: (event.clientX - (area?.left ?? 0) - viewport.panX) / viewport.zoom, y: (event.clientY - (area?.top ?? 0) - viewport.panY) / viewport.zoom }
  }

  // Everything between two places the pointer was seen, so a quick brush misses nothing.
  function brushTo(point: Point) {
    const now = brush.current
    if (!now) return
    const steps = Math.min(400, Math.max(1, Math.ceil((Math.hypot(point.x - now.last.x, point.y - now.last.y) * viewport.zoom) / 2)))
    const parts = [...now.parts]
    for (let i = 0; i <= steps; i++) {
      const part = state.partAt({ x: now.last.x + ((point.x - now.last.x) * i) / steps, y: now.last.y + ((point.y - now.last.y) * i) / steps })
      if (part !== null && !parts.includes(part)) parts.push(part)
    }
    now.last = point
    if (parts.length !== now.parts.length) setBrushed((now.parts = parts))
  }

  function end(keep: boolean) {
    const now = brush.current
    brush.current = null
    setBrushed([])
    if (now && keep && now.parts.length) state.onBrush(now.parts, takes)
  }

  const light = takes ? 'var(--color-danger, #d92d20)' : 'var(--color-accent, #3b5bfd)'
  return (
    <div
      ref={areaRef}
      data-build-pieces
      className="absolute inset-0 z-[21] cursor-crosshair touch-none"
      onPointerDown={(event) => {
        if (event.button !== 0 || brush.current) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setAway(event.altKey)
        const at = pointOf(event)
        brush.current = { pointer: event.pointerId, last: at, parts: [] }
        brushTo(at)
      }}
      onPointerMove={(event) => {
        if (!brush.current) {
          setOver(state.partAt(pointOf(event)))
          setAway(event.altKey)
        } else if (brush.current.pointer === event.pointerId) brushTo(pointOf(event))
      }}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      onPointerLeave={() => setOver(null)}
    >
      <svg className="absolute inset-0 h-full w-full" aria-label={t('The pieces')} role="group">
        <g transform={`translate(${viewport.panX} ${viewport.panY}) scale(${viewport.zoom})`}>
          {outlines.map((part, i) => {
            const lit = brushed.includes(part.id) || (!brushed.length && over === part.id)
            return (
              <path
                key={`${part.kind}${part.id}`}
                d={part.d}
                role="button"
                tabIndex={0}
                data-piece={part.kind}
                aria-label={part.kind === 'empty' ? t('Empty space {n}', { n: i + 1 }) : part.kind === 'made' ? t('New shape {n}', { n: i + 1 }) : t('Piece {n}', { n: i + 1 })}
                fillRule="evenodd"
                fill={lit ? light : 'transparent'}
                fillOpacity={0.4}
                stroke={lit || part.kind === 'made' ? light : 'rgba(27,29,35,0.7)'}
                strokeWidth={part.kind === 'made' ? 2 : 1.25}
                strokeDasharray={part.kind === 'empty' ? '3 4' : undefined}
                vectorEffect="non-scaling-stroke"
                className="outline-none focus-visible:stroke-accent focus-visible:[stroke-width:3px]"
                onKeyDown={(event) => {
                  if (event.key !== ' ' && event.key !== 'Enter') return
                  event.preventDefault()
                  event.stopPropagation()
                  // With Shift, it joins the last shape made.
                  const last = event.shiftKey && !takes ? outlines.filter((p) => p.kind === 'made').at(-1) : undefined
                  state.onBrush(last ? [last.id, part.id] : [part.id], takes || event.altKey)
                }}
              />
            )
          })}
        </g>
      </svg>
    </div>
  )
}
