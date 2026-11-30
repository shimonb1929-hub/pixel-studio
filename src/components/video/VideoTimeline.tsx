import { Copy, Play, Plus } from 'lucide-react'
import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { EditorDocument, Layer } from '../../editor/types.ts'
import { pageIndex } from '../../editor/pages.ts'
import { t } from '../../i18n/i18n.ts'
import { clamp, formatTime, motionOf, shownSpan, timeline, videoLength } from '../../video/motion.ts'
import type { LayerMotion } from '../../video/types.ts'
import { changeName, moveName, seconds } from '../../video/words.ts'
import { PageThumb } from '../PagesBar.tsx'
import { Tooltip } from '../Tooltip.tsx'
import { Button } from '../ui.tsx'

interface VideoTimelineProps {
  doc: EditorDocument
  revision: number
  onGoTo: (index: number) => void
  onAddScene: () => void
  onCopyScene: () => void
  onPick: (layerId: string) => void
  onMotion: (layerId: string, change: Partial<LayerMotion>, label: string, mergeKey: string) => void
  onPlay: (from: number) => void
}

const SNAP = 0.1

// The bottom of the video studio: the scenes in a row, each as wide as it is long, and under them a
// bar for each thing in the scene that shows when it comes and goes (pro: Timeline). Drag a bar to
// move it in time, or its ends to make it show sooner or longer.
export function VideoTimeline({ doc, revision, onGoTo, onAddScene, onCopyScene, onPick, onMotion, onPlay }: VideoTimelineProps) {
  const scenes = timeline(doc)
  const current = pageIndex(doc)
  const scene = scenes[current]
  const total = videoLength(doc)
  const trackRef = useRef<HTMLDivElement>(null)
  // Things on top come first, as in the Layers panel.
  const layers = [...doc.layers].reverse().filter((l) => l.visible)

  function drag(event: ReactPointerEvent, layer: Layer, part: 'start' | 'end' | 'both') {
    event.preventDefault()
    event.stopPropagation()
    onPick(layer.id)
    const track = trackRef.current
    if (!track) return
    const width = track.getBoundingClientRect().width
    const length = scene.scene.seconds
    const motion = motionOf(layer)
    const span = shownSpan(motion, length)
    const startX = event.clientX
    const rtl = getComputedStyle(track).direction === 'rtl'
    const key = `timeline-${layer.id}-${part}-${Date.now()}`
    const move = (e: PointerEvent) => {
      const dx = ((e.clientX - startX) / width) * length * (rtl ? -1 : 1)
      const snap = (v: number) => Math.round(v / SNAP) * SNAP
      let start = span.start
      let end = span.end
      if (part === 'start') start = clamp(snap(span.start + dx), 0, span.end - SNAP)
      else if (part === 'end') end = clamp(snap(span.end + dx), span.start + SNAP, length)
      else {
        const room = span.end - span.start
        start = clamp(snap(span.start + dx), 0, length - room)
        end = start + room
      }
      onMotion(layer.id, { start: Math.max(0, start), end: end >= length - 0.05 ? null : end }, t('When it shows'), key)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  return (
    <section aria-label={t('Timeline')} className="shrink-0 rounded-card border border-line bg-surface p-2 shadow-card">
      <div className="flex items-center gap-2">
        <Button variant="primary" className="h-10 shrink-0 px-4" aria-label={t('Play')} onClick={() => onPlay(scene?.start ?? 0)} tip={{ title: t('Play'), description: t('Watch the video from this scene, big, with its sound.'), pro: false }}>
          <Play size={17} />
          <span className="hidden sm:inline">{t('Play')}</span>
        </Button>
        <span dir="ltr" className="shrink-0 text-[12px] tabular-nums text-ink-2">{formatTime(total)}</span>
        <ol className="flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto py-0.5">
          {scenes.map((s, i) => (
            <li key={s.page.id} className="shrink-0" style={{ width: `max(84px, ${(s.scene.seconds / Math.max(1, total)) * 100}%)` }}>
              <Tooltip side="top" title={t('Scene {number}', { number: i + 1 })} description={`${seconds(s.scene.seconds)}${i > 0 && s.scene.change ? ` · ${changeName(s.scene.change.kind)}` : ''}. ${t('Click to work on this scene.')}`}>
                <button
                  type="button"
                  aria-current={i === current ? 'true' : undefined}
                  aria-label={t('Scene {number}', { number: i + 1 })}
                  onClick={() => onGoTo(i)}
                  className={`flex h-12 w-full items-center gap-2 overflow-hidden rounded-lg border px-1.5 text-start ${i === current ? 'border-accent bg-accent-soft' : 'border-line bg-subtle hover:border-ink-3'}`}
                >
                  <PageThumb doc={doc} page={s.page} revision={revision} />
                  <span className="min-w-0 truncate text-[11px] text-ink-2">
                    <span className="font-semibold text-ink">{i + 1}</span> · {seconds(s.scene.seconds)}
                  </span>
                </button>
              </Tooltip>
            </li>
          ))}
        </ol>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Add a scene')} onClick={onAddScene} tip={{ title: t('Add a scene'), description: t('A new empty page after this one, as the next scene.') }}>
          <Plus size={17} />
        </Button>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Copy this scene')} onClick={onCopyScene} tip={{ title: t('Copy this scene'), description: t('A copy of this scene after it, with all its things and moves. Change it to make the next step of a story.') }}>
          <Copy size={16} />
        </Button>
      </div>

      {scene && layers.length > 0 && (
        <div className="mt-2 max-h-36 overflow-y-auto">
          {layers.map((layer) => {
            const motion = motionOf(layer)
            const span = shownSpan(motion, scene.scene.seconds)
            const length = scene.scene.seconds || 1
            const left = (span.start / length) * 100
            const width = Math.max(1, ((span.end - span.start) / length) * 100)
            const enter = motion.enter ? Math.min(100, (Math.min(motion.enter.seconds, span.end - span.start) / Math.max(0.01, span.end - span.start)) * 100) : 0
            const exit = motion.exit && motion.end !== null ? Math.min(100 - enter, (Math.min(motion.exit.seconds, span.end - span.start) / Math.max(0.01, span.end - span.start)) * 100) : 0
            const picked = layer.id === doc.activeLayerId
            const what = [motion.enter && `${t('Comes in')}: ${moveName(motion.enter.kind)}`, motion.exit && motion.end !== null && `${t('Goes out')}: ${moveName(motion.exit.kind)}`].filter(Boolean).join(' · ')
            return (
              <div key={layer.id} className="flex h-7 items-center gap-2">
                <button type="button" onClick={() => onPick(layer.id)} className={`w-28 shrink-0 truncate text-start text-[11px] ${picked ? 'font-semibold text-accent' : 'text-ink-2 hover:text-ink'}`}>
                  {layer.name}
                </button>
                <div ref={layer === layers[0] ? trackRef : undefined} className="relative h-5 min-w-0 flex-1 rounded-md bg-subtle">
                  <Tooltip
                    side="top"
                    title={layer.name}
                    description={`${seconds(span.start)} – ${seconds(span.end)}${what ? ` · ${what}` : ''}. ${t('Drag to move it in time. Drag an end to make it show sooner or longer.')}`}
                    className="absolute inset-0"
                  >
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label={t('When “{name}” shows', { name: layer.name })}
                      aria-valuemin={0}
                      aria-valuemax={scene.scene.seconds}
                      aria-valuenow={span.start}
                      aria-valuetext={`${seconds(span.start)} – ${seconds(span.end)}`}
                      onPointerDown={(e) => drag(e, layer, 'both')}
                      className={`absolute inset-y-0 flex cursor-grab overflow-hidden rounded-md ${picked ? 'bg-accent/70' : 'bg-ink-3/40'}`}
                      style={{ insetInlineStart: `${left}%`, width: `${width}%`, position: 'absolute' }}
                    >
                      {enter > 0 && <span className="h-full bg-accent" style={{ width: `${enter}%` }} />}
                      <span className="flex-1" />
                      {exit > 0 && <span className="h-full bg-accent" style={{ width: `${exit}%` }} />}
                      <span onPointerDown={(e) => drag(e, layer, 'start')} className="absolute inset-y-0 start-0 w-2 cursor-ew-resize bg-white/30" />
                      <span onPointerDown={(e) => drag(e, layer, 'end')} className="absolute inset-y-0 end-0 w-2 cursor-ew-resize bg-white/30" />
                    </div>
                  </Tooltip>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
