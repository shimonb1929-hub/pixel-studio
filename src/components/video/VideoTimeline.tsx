import { Ellipsis, Film, LayoutTemplate, MessageCircleMore, Mic, Music, Play, Plus, Shapes } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { EditorDocument, Layer } from '../../editor/types.ts'
import { pageIndex } from '../../editor/pages.ts'
import { t } from '../../i18n/i18n.ts'
import { clamp, formatTime, motionOf, shownSpan, timeline, videoLength } from '../../video/motion.ts'
import { playedLength, soundLength } from '../../video/audio.ts'
import { MIN_SOUND_PART, startAt, trimSound } from '../../video/sounds.ts'
import type { LayerMotion, Sound } from '../../video/types.ts'
import { READY_COLORS, READY_SCENES, readySceneHelp, readySceneName, type ReadySceneKind } from '../../video/readyScenes.ts'
import { changeName, moveName, seconds } from '../../video/words.ts'
import { useRowDrag } from '../../hooks/useRowDrag.ts'
import { PageThumb } from '../PagesBar.tsx'
import { Tooltip } from '../Tooltip.tsx'
import { Button } from '../ui.tsx'

interface VideoTimelineProps {
  doc: EditorDocument
  revision: number
  onGoTo: (index: number) => void
  onAddScene: () => void
  onAddObject: () => void
  onAddCharacter: () => void
  onReadyScene: (kind: ReadySceneKind) => void
  onCopyScene: () => void
  // Photos and videos, each as a scene of its own.
  onAddMedia: () => void
  onMoveScene: (from: number, to: number) => void
  onDeleteScene: () => void
  onPick: (layerId: string) => void
  onMotion: (layerId: string, change: Partial<LayerMotion>, label: string, mergeKey: string) => void
  onPlay: (from: number) => void
  onSound: (id: string, change: Partial<Sound>, label: string, mergeKey: string) => void
}

const SNAP = 0.1
// Each drag is one change to undo.
let drags = 0

// The bottom of the video studio: the scenes in a row, each as wide as it is long, and under them a
// bar for each thing in the scene that shows when it comes and goes (pro: Timeline). Drag a bar to
// move it in time, or its ends to make it show sooner or longer.
export function VideoTimeline({ doc, revision, onGoTo, onAddScene, onAddObject, onAddCharacter, onReadyScene, onCopyScene, onAddMedia, onMoveScene, onDeleteScene, onPick, onMotion, onPlay, onSound }: VideoTimelineProps) {
  const scenes = timeline(doc)
  const current = pageIndex(doc)
  const scene = scenes[current]
  const total = videoLength(doc)
  const trackRef = useRef<HTMLDivElement>(null)
  const soundTrackRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<'ready' | 'scene' | null>(null)
  const readyRef = useRef<HTMLDivElement>(null)
  const sceneMenuRef = useRef<HTMLDivElement>(null)
  // The list of ready scenes and the scene's own list close on a click anywhere else, or Escape.
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const list = open === 'ready' ? readyRef : sceneMenuRef
      if (!list.current?.contains(e.target as Node)) setOpen(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  const rowRef = useRef<HTMLOListElement>(null)
  const { drag: sceneDrag, draggedRef, startDrag, landing } = useRowDrag(rowRef, scenes.length, onMoveScene)
  // With more scenes than fit, the one being worked on is always one you can see.
  useEffect(() => {
    rowRef.current?.children[current]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current, scenes.length])
  const sceneItems = [
    { label: t('Copy this scene'), run: onCopyScene },
    { label: t('Move it earlier'), run: () => onMoveScene(current, current - 1), disabled: current === 0 },
    { label: t('Move it later'), run: () => onMoveScene(current, current + 1), disabled: current >= scenes.length - 1 },
    { label: t('Delete this scene'), run: onDeleteScene, disabled: scenes.length < 2 },
  ]
  const sounds = doc.video?.sounds ?? []
  // Sounds go across the whole video, and a little past it when they go on after it.
  const soundSpan = Math.max(1, total, ...sounds.map((s) => s.start + soundLength(s, total)))

  function dragSound(event: ReactPointerEvent, sound: Sound, part: 'start' | 'end' | 'both') {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const track = soundTrackRef.current
    if (!track) return
    const width = track.getBoundingClientRect().width
    const startX = event.clientX
    const rtl = getComputedStyle(track).direction === 'rtl'
    const key = `timeline-sound-${sound.id}-${part}-${++drags}`
    const move = (e: PointerEvent) => {
      const dx = ((e.clientX - startX) / width) * soundSpan * (rtl ? -1 : 1)
      const snap = (v: number) => Math.round(v / SNAP) * SNAP
      if (part === 'both') {
        onSound(sound.id, startAt(sound, snap(sound.start + dx)), t('Starts at'), key)
      } else if (sound.again) {
        // Music that repeats is made to start later or stop sooner; the part it plays stays.
        const end = sound.start + soundLength(sound, total)
        if (part === 'start') onSound(sound.id, { start: clamp(snap(sound.start + dx), 0, Math.max(0, end - MIN_SOUND_PART)) }, t('Starts at'), key)
        else {
          const until = Math.max(sound.start + MIN_SOUND_PART, snap(end + dx))
          onSound(sound.id, { until: until >= total - 0.15 ? undefined : until }, t('Skip the end'), key)
        }
      } else if (part === 'start') {
        // Its start is left out, and what's left stays where it was in the video.
        const change = trimSound(sound, { from: sound.from + clamp(snap(dx), -Math.min(sound.from, sound.start), sound.duration) })
        onSound(sound.id, { ...change, start: Math.max(0, sound.start + change.from! - sound.from) }, t('Skip the start'), key)
      } else onSound(sound.id, trimSound(sound, { stop: sound.from + playedLength(sound) + snap(dx) }), t('Skip the end'), key)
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
  // Things on top come first, as in the Layers panel.
  // Finished drags and keys end the same way: in the scene, in tenths of a second.
  function showFrom(layer: Layer, start: number, end: number, key: string) {
    const length = scene.scene.seconds
    onMotion(layer.id, { start: Math.max(0, start), end: end >= length - 0.05 ? null : end }, t('When it shows'), key)
  }

  // The arrow keys move a bar, as dragging does.
  function keyStep(event: ReactKeyboardEvent): number {
    const step = event.shiftKey ? 1 : SNAP
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    if (event.ctrlKey || event.metaKey || event.altKey) return 0
    if (event.key === 'ArrowUp') return step
    if (event.key === 'ArrowDown') return -step
    if (event.key === 'ArrowRight') return rtl ? -step : step
    if (event.key === 'ArrowLeft') return rtl ? step : -step
    return 0
  }

  const layers = [...doc.layers].reverse().filter((l) => l.visible)

  function drag(event: ReactPointerEvent, layer: Layer, part: 'start' | 'end' | 'both') {
    if (event.button !== 0) return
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
    const key = `timeline-${layer.id}-${part}-${++drags}`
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
      showFrom(layer, start, end, key)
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
      {/* On a phone the scenes get a row of their own. */}
      <div className="flex flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-2">
        <Button variant="primary" className="h-10 shrink-0 px-4" aria-label={t('Play')} onClick={() => onPlay(scene?.start ?? 0)} tip={{ title: t('Play'), description: t('Watch the video from this scene, big, with its sound.'), pro: false }}>
          <Play size={17} />
          <span className="hidden sm:inline">{t('Play')}</span>
        </Button>
        <span dir="ltr" className="me-auto shrink-0 text-[12px] tabular-nums text-ink-2 sm:me-0">{formatTime(total)}</span>
        <ol
          ref={rowRef}
          onClickCapture={(event) => {
            if (draggedRef.current) event.stopPropagation()
          }}
          className="order-last flex min-w-0 basis-full select-none items-stretch gap-1 overflow-x-auto py-0.5 sm:order-none sm:flex-1 sm:basis-auto"
        >
          {scenes.map((s, i) => (
            <li key={s.page.id} onPointerDown={(event) => startDrag(event, i)} className={`relative shrink-0 ${sceneDrag?.from === i ? 'opacity-50' : ''}`} style={{ width: `max(84px, ${(s.scene.seconds / Math.max(1, total)) * 100}%)` }}>
              {landing === i && <span aria-hidden className="pointer-events-none absolute inset-y-1 -start-[3px] z-10 w-0.5 rounded-full bg-accent" />}
              {landing === scenes.length && i === scenes.length - 1 && <span aria-hidden className="pointer-events-none absolute inset-y-1 end-0 z-10 w-0.5 rounded-full bg-accent" />}
              <Tooltip side="top" title={t('Scene {number}', { number: i + 1 })} description={`${seconds(s.scene.seconds)}${i > 0 && s.scene.change ? ` · ${changeName(s.scene.change.kind)}` : ''}. ${t('Click to work on this scene, or drag it to another place.')}`}>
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
        <div ref={readyRef} className="relative shrink-0">
          <Button variant="ghost" className="h-10 w-10" aria-label={t('Ready scenes')} aria-expanded={open === 'ready'} onClick={() => setOpen((o) => (o === 'ready' ? null : 'ready'))} tip={{ title: t('Ready scenes'), description: t('Scenes with words, colors and moves already set: a title, points, a number, a countdown and more. Change the words to your own.') }}>
            <LayoutTemplate size={17} />
          </Button>
          {open === 'ready' && (
            <div role="menu" aria-label={t('Ready scenes')} className="absolute bottom-full end-0 z-30 mb-2 w-64 rounded-card border border-line bg-surface p-1.5 shadow-float">
              {READY_SCENES.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(null)
                    onReadyScene(kind)
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-start hover:bg-subtle"
                >
                  <span aria-hidden className="mt-0.5 h-7 w-10 shrink-0 rounded-md border border-line" style={{ background: READY_COLORS[kind].background }}>
                    <span className="mx-auto mt-2.5 block h-1 w-5 rounded-full" style={{ background: READY_COLORS[kind].accent }} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold text-ink">{readySceneName(kind)}</span>
                    <span className="block text-[11px] leading-snug text-ink-3">{readySceneHelp(kind)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Add a character')} onClick={onAddCharacter} tip={{ title: t('Add a character'), description: t('A drawn man or boy who talks: his mouth moves with a voice you add or record.') }}>
          <MessageCircleMore size={17} />
        </Button>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Add an object')} onClick={onAddObject} tip={{ title: t('Add an object'), description: t('Plain drawings of things, like a tree, a car or a cake, to put in the scene and make move.') }}>
          <Shapes size={17} />
        </Button>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Add a scene')} onClick={onAddScene} tip={{ title: t('Add a scene'), description: t('A new empty page after this one, as the next scene.') }}>
          <Plus size={17} />
        </Button>
        <Button variant="ghost" className="h-10 w-10 shrink-0" aria-label={t('Photos and clips')} onClick={onAddMedia} tip={{ title: t('Photos and clips'), description: t('Pick photos and videos from your computer. Each one becomes a scene of its own, in order: a slideshow in one step.'), pro: 'Import footage, Slideshow' }}>
          <Film size={17} />
        </Button>
        <div ref={sceneMenuRef} className="relative shrink-0">
          <Button variant="ghost" className="h-10 w-10" aria-label={t('More for this scene')} aria-haspopup="menu" aria-expanded={open === 'scene'} onClick={() => setOpen((o) => (o === 'scene' ? null : 'scene'))} tip={{ title: t('More for this scene'), description: t('Copy it to make the next step of a story, move it earlier or later, or delete it.') }}>
            <Ellipsis size={17} />
          </Button>
          {open === 'scene' && (
            <div role="menu" aria-label={t('More for this scene')} className="absolute bottom-full end-0 z-30 mb-2 w-52 rounded-card border border-line bg-surface p-1.5 shadow-float">
              {sceneItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(null)
                    item.run()
                  }}
                  className="flex w-full items-center rounded-lg px-2 py-2 text-start text-[12px] font-medium text-ink hover:bg-subtle disabled:opacity-40"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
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
            const exit = motion.exit ? Math.min(100 - enter, (Math.min(motion.exit.seconds, span.end - span.start) / Math.max(0.01, span.end - span.start)) * 100) : 0
            const picked = layer.id === doc.activeLayerId
            const what = [motion.enter && `${t('Comes in')}: ${moveName(motion.enter.kind)}`, motion.exit && `${t('Goes out')}: ${moveName(motion.exit.kind)}`].filter(Boolean).join(' · ')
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
                      onKeyDown={(e) => {
                        const step = keyStep(e)
                        if (!step) return
                        e.preventDefault()
                        const room = span.end - span.start
                        const start = clamp(Math.round((span.start + step) * 10) / 10, 0, Math.max(0, length - room))
                        showFrom(layer, start, start + room, `timeline-${layer.id}-keys`)
                      }}
                      className={`touch-pan-y absolute inset-y-0 flex cursor-grab overflow-hidden rounded-md ${picked ? 'bg-accent/70' : 'bg-ink-3/40'}`}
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

      {sounds.length > 0 && (
        <div aria-label={t('Sounds')} role="group" className="mt-1 border-t border-line pt-1">
          {sounds.map((sound, i) => {
            const Icon = sound.kind === 'music' ? Music : Mic
            const played = soundLength(sound, total)
            const once = playedLength(sound)
            return (
              <div key={sound.id} className="flex h-7 items-center gap-2">
                <span className="flex w-28 shrink-0 items-center gap-1 truncate text-[11px] text-ink-2">
                  <Icon size={12} className="shrink-0" aria-hidden />
                  <span className="truncate">{sound.name}</span>
                </span>
                <div ref={i === 0 ? soundTrackRef : undefined} className="relative h-5 min-w-0 flex-1 rounded-md bg-subtle">
                  {total < soundSpan && <span aria-hidden className="absolute inset-y-0 border-e border-dashed border-ink-3" style={{ insetInlineStart: 0, width: `${(total / soundSpan) * 100}%` }} />}
                  <Tooltip side="top" title={sound.name} description={`${formatTime(sound.start)} – ${formatTime(sound.start + played)}. ${t('Drag to move it in time. Drag an end to leave out some of its start or end.')}`} className="absolute inset-0">
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label={t('When “{name}” plays', { name: sound.name })}
                      aria-valuemin={0}
                      aria-valuemax={Math.round(soundSpan * 10) / 10}
                      aria-valuenow={sound.start}
                      aria-valuetext={formatTime(sound.start)}
                      onPointerDown={(e) => dragSound(e, sound, 'both')}
                      onKeyDown={(e) => {
                        const step = keyStep(e)
                        if (!step) return
                        e.preventDefault()
                        onSound(sound.id, startAt(sound, Math.round((sound.start + step) * 10) / 10), t('Starts at'), `timeline-sound-${sound.id}-keys`)
                      }}
                      className={`absolute inset-y-0 cursor-grab touch-pan-y rounded-md ${sound.kind === 'music' ? 'bg-emerald-500/50' : 'bg-sky-500/60'}`}
                      style={{ insetInlineStart: `${(sound.start / soundSpan) * 100}%`, width: `${Math.max(1, (played / soundSpan) * 100)}%` }}
                    >
                      {sound.words?.length ? <span className="absolute inset-x-1 top-1/2 h-px -translate-y-1/2 bg-white/60" /> : null}
                      {/* A line each time it starts over. */}
                      {sound.again &&
                        once > 0 &&
                        played / once < 60 &&
                        Array.from({ length: Math.ceil((played + (sound.skip ?? 0)) / once) - 1 }, (_, n) => ((n + 1) * once - (sound.skip ?? 0)) / played).map((share) => <span key={share} aria-hidden className="absolute inset-y-1 w-px bg-white/70" style={{ insetInlineStart: `${share * 100}%` }} />)}
                      <span onPointerDown={(e) => dragSound(e, sound, 'start')} className="absolute inset-y-0 start-0 w-2 cursor-ew-resize rounded-s-md bg-white/30" />
                      <span onPointerDown={(e) => dragSound(e, sound, 'end')} className="absolute inset-y-0 end-0 w-2 cursor-ew-resize rounded-e-md bg-white/30" />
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
