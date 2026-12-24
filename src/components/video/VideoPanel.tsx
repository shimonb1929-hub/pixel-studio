import { CircleHelp, CopyCheck, Download, Play } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useElementSize } from '../../hooks/useElementSize.ts'
import { allPages } from '../../editor/pages.ts'
import type { EditorDocument, Layer } from '../../editor/types.ts'
import { t } from '../../i18n/i18n.ts'
import {
  CHANGE_KINDS,
  clamp,
  DEFAULT_CHANGE_SECONDS,
  DEFAULT_MOVE_SECONDS,
  MOVE_KINDS,
  motionOf,
  shownSpan,
  SIDED_CHANGES,
  SIDED_MOVES,
  TEXT_MOVES,
  TRAVEL_KINDS,
  withMotion,
  withScene,
  type TimedScene,
} from '../../video/motion.ts'
import type { LayerMotion, Loop, LoopKind, Move, MoveKind, Scene, SceneChange, Side, Travel, TravelKind } from '../../video/types.ts'
import { changeHelp, changeName, loopHelp, loopName, moveHelp, moveName, seconds, sideName, travelHelp, travelName, wayName } from '../../video/words.ts'
import { Tooltip } from '../Tooltip.tsx'
import { Button, Slider } from '../ui.tsx'
import { ScenePreview } from './ScenePreview.tsx'

const LOOP_KINDS: LoopKind[] = ['float', 'pulse', 'wiggle', 'swing', 'turn', 'blink', 'zoom', 'zoomout', 'panleft', 'panright']
// Photo moves are slow: one round takes the whole scene.
const PHOTO_MOVES: LoopKind[] = ['zoom', 'zoomout', 'panleft', 'panright']
const SIDES: Side[] = ['left', 'right', 'top', 'bottom']

// Move lengths: 0.2 to 3 seconds.
const moveSeconds = (p: number) => Math.round((0.2 + p * 2.8) * 10) / 10
const movePosition = (s: number) => clamp((s - 0.2) / 2.8, 0, 1)
// Scene lengths: half a second to a minute, finer at the short end.
// A scene that is already longer (a long clip or voice) gets a slider as long as it needs.
const sceneSeconds = (p: number, most: number) => Math.round((0.5 + (most - 0.5) * p * p) * 10) / 10
const scenePosition = (s: number, most: number) => clamp(Math.sqrt((s - 0.5) / (most - 0.5)), 0, 1)

interface VideoPanelProps {
  doc: EditorDocument
  layer: Layer | null
  scene: TimedScene
  // The video is playing big, over everything.
  resting: boolean
  onMotion: (change: Partial<LayerMotion>, label: string, mergeKey?: string) => void
  onScene: (change: Partial<Scene>, label: string, mergeKey?: string) => void
  // Cuts the scene in two, `at` seconds into it.
  onCut: (at: number) => void
  // Gives every scene this one's scene change.
  onEverywhere: () => void
  // Lets go of the picked thing, so the scene itself can be set.
  onScenePanel: () => void
  onPlay: () => void
  onDownload: () => void
}

function Choice({ label, help, on, onPick, onPoint }: { label: string; help: string; on: boolean; onPick: () => void; onPoint: (pointing: boolean) => void }) {
  return (
    <Tooltip title={label} description={help}>
      <button
        type="button"
        aria-pressed={on}
        onClick={onPick}
        onPointerEnter={() => onPoint(true)}
        onPointerLeave={() => onPoint(false)}
        onFocus={() => onPoint(true)}
        onBlur={() => onPoint(false)}
        className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-ink-2 hover:bg-subtle hover:text-ink'}`}
      >
        {label}
      </button>
    </Tooltip>
  )
}

function Group({ title, help, children }: { title: string; help: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <Tooltip title={title} description={help}>
        <h3 className="mb-2 flex cursor-help items-center gap-1.5 text-[12px] font-semibold text-ink">
          {title}
          <CircleHelp size={12} className="text-ink-3" aria-hidden />
        </h3>
      </Tooltip>
      {children}
    </div>
  )
}

function SidePicker({ side, out, onSide }: { side: Side; out?: boolean; onSide: (side: Side) => void }) {
  return (
    <div role="radiogroup" aria-label={t('Which side')} className="mt-2 grid grid-cols-2 gap-1">
      {SIDES.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={side === s}
          onClick={() => onSide(s)}
          className={`rounded-md px-2 py-1 text-[11px] ${side === s ? 'bg-accent-soft font-semibold text-accent' : 'bg-subtle text-ink-2 hover:text-ink'}`}
        >
          {sideName(s, out)}
        </button>
      ))}
    </div>
  )
}

// The Video panel: how the picked thing comes in, goes out and moves while it shows, or, with
// nothing picked, how long the scene is and how it changes from the scene before. A small screen
// at the top keeps playing the scene, and plays any choice that's pointed at before it's picked.
export function VideoPanel({ doc, layer, scene, resting, onMotion, onScene, onCut, onEverywhere, onScenePanel, onPlay, onDownload }: VideoPanelProps) {
  const [pointed, setPointed] = useState<EditorDocument | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const box = useElementSize(boxRef)
  const point = (variant: EditorDocument) => (pointing: boolean) => setPointed(pointing ? variant : null)
  const motion = layer ? motionOf(layer) : null
  const length = scene.scene.seconds
  const isText = layer?.kind === 'text'
  const [longest, setLongest] = useState(Math.max(60, length))
  if (length > longest) setLongest(length)

  const layerVariant = (change: Partial<LayerMotion>) =>
    layer ? { ...doc, layers: doc.layers.map((l) => (l.id === layer.id ? withMotion(l, change) : l)) } : doc
  const sceneVariant = (change: Partial<Scene>) => withScene(doc, scene.page.id, change)

  // The preview plays the scene; a scene change is seen from a moment before it.
  const from = Math.max(0, scene.start - (scene.index > 0 && scene.scene.change && scene.scene.change.kind !== 'cut' ? 0.6 : 0))

  const moveChoices = (which: 'enter' | 'exit') => {
    const current = motion?.[which] ?? null
    const kinds = MOVE_KINDS.filter((k) => isText || !TEXT_MOVES.includes(k))
    const make = (kind: MoveKind): Move => ({ kind, seconds: current?.seconds ?? DEFAULT_MOVE_SECONDS, ...(SIDED_MOVES.includes(kind) ? { side: current?.side ?? (which === 'enter' ? 'left' : 'right') } : {}) })
    const label = which === 'enter' ? t('Comes in') : t('Goes out')
    return (
      <>
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          <Choice label={t('None')} help={which === 'enter' ? t('It is simply there from the start.') : t('It stays until the end.')} on={!current} onPick={() => onMotion({ [which]: null }, label)} onPoint={point(layerVariant({ [which]: null }))} />
          {kinds.map((kind) => (
            <Choice key={kind} label={moveName(kind)} help={moveHelp(kind)} on={current?.kind === kind} onPick={() => onMotion({ [which]: make(kind) }, label)} onPoint={point(layerVariant({ [which]: make(kind) }))} />
          ))}
        </div>
        {current && (
          <>
            <Slider
              className="mt-3"
              label={t('How long')}
              help={t('How many seconds the move takes.')}
              pro={false}
              value={movePosition(current.seconds)}
              display={seconds(current.seconds)}
              onChange={(p) => onMotion({ [which]: { ...current, seconds: moveSeconds(p) } }, label, `${which}-seconds-${layer?.id}`)}
            />
            {SIDED_MOVES.includes(current.kind) && <SidePicker side={current.side ?? 'left'} out={which === 'exit'} onSide={(side) => onMotion({ [which]: { ...current, side } }, label)} />}
          </>
        )}
      </>
    )
  }

  const loopChoices = () => {
    const current = motion?.loop ?? null
    const make = (kind: LoopKind): Loop => ({ kind, seconds: current && PHOTO_MOVES.includes(current.kind) === PHOTO_MOVES.includes(kind) ? current.seconds : PHOTO_MOVES.includes(kind) ? clamp(length, 1, 10) : 2 })
    return (
      <>
        <div role="group" aria-label={t('Keeps moving')} className="flex flex-wrap gap-1.5">
          <Choice label={t('None')} help={t('It stays still while it shows.')} on={!current} onPick={() => onMotion({ loop: null }, t('Keeps moving'))} onPoint={point(layerVariant({ loop: null }))} />
          {LOOP_KINDS.map((kind) => (
            <Choice key={kind} label={loopName(kind)} help={loopHelp(kind)} on={current?.kind === kind} onPick={() => onMotion({ loop: make(kind) }, t('Keeps moving'))} onPoint={point(layerVariant({ loop: make(kind) }))} />
          ))}
        </div>
        {current && (
          <Slider
            className="mt-3"
            label={t('How fast')}
            help={t('Seconds for one round of the move. Fewer seconds is faster.')}
            pro={false}
            value={clamp((current.seconds - 0.3) / 9.7, 0, 1)}
            display={seconds(current.seconds)}
            onChange={(p) => onMotion({ loop: { ...current, seconds: Math.round((0.3 + p * 9.7) * 10) / 10 } }, t('Keeps moving'), `loop-seconds-${layer?.id}`)}
          />
        )}
      </>
    )
  }

  const travelChoices = () => {
    const current = motion?.travel ?? null
    const make = (kind: TravelKind): Travel => ({ kind, side: current?.side ?? 'right', ...(current?.face ? { face: true } : {}) })
    const label = t('Travels')
    return (
      <>
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          <Choice label={t('None')} help={t('It stays in its place.')} on={!current} onPick={() => onMotion({ travel: null }, label)} onPoint={point(layerVariant({ travel: null }))} />
          {TRAVEL_KINDS.map((kind) => (
            <Choice key={kind} label={travelName(kind)} help={travelHelp(kind)} on={current?.kind === kind} onPick={() => onMotion({ travel: make(kind) }, label)} onPoint={point(layerVariant({ travel: make(kind) }))} />
          ))}
        </div>
        {current && (
          <>
            <div role="radiogroup" aria-label={t('Which way')} className="mt-2 grid grid-cols-2 gap-1">
              {SIDES.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={current.side === s}
                  onClick={() => onMotion({ travel: { ...current, side: s } }, label)}
                  className={`rounded-md px-2 py-1 text-[11px] ${current.side === s ? 'bg-accent-soft font-semibold text-accent' : 'bg-subtle text-ink-2 hover:text-ink'}`}
                >
                  {wayName(s)}
                </button>
              ))}
            </div>
            <Tooltip title={t('Face the way it goes')} description={t('Turns as it travels, so it always points where it is going, like a plane.')} pro="Orient to path" className="mt-2 flex">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
                <input type="checkbox" checked={!!current.face} onChange={(e) => onMotion({ travel: { ...current, face: e.target.checked || undefined } }, label)} className="h-4 w-4 accent-[var(--color-accent)]" />
                {t('Face the way it goes')}
              </label>
            </Tooltip>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-3">{t('It travels for all the time it shows. Show it for longer to make it slower.')}</p>
          </>
        )}
      </>
    )
  }

  const changeChoices = () => {
    const current = scene.scene.change ?? null
    const make = (kind: SceneChange['kind']): SceneChange | null =>
      kind === 'cut' ? null : { kind, seconds: current?.seconds ?? DEFAULT_CHANGE_SECONDS, ...(SIDED_CHANGES.includes(kind) ? { side: current?.side ?? 'right' } : {}) }
    const label = t('Scene change')
    return (
      <>
        <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
          {CHANGE_KINDS.map((kind) => (
            <Choice
              key={kind}
              label={changeName(kind)}
              help={changeHelp(kind)}
              on={(current?.kind ?? 'cut') === kind}
              onPick={() => onScene({ change: make(kind) }, label)}
              onPoint={point(sceneVariant({ change: make(kind) }))}
            />
          ))}
        </div>
        {current && current.kind !== 'cut' && (
          <>
            <Slider
              className="mt-3"
              label={t('How long')}
              help={t('How many seconds the scene change takes.')}
              pro={false}
              value={movePosition(current.seconds)}
              display={seconds(current.seconds)}
              onChange={(p) => onScene({ change: { ...current, seconds: moveSeconds(p) } }, label, `change-seconds-${scene.page.id}`)}
            />
            {SIDED_CHANGES.includes(current.kind) && <SidePicker side={current.side ?? 'right'} onSide={(side) => onScene({ change: { ...current, side } }, label)} />}
          </>
        )}
        {allPages(doc).length > 2 && (
          <Button className="mt-3 h-8 px-2 text-[12px]" onClick={onEverywhere} tip={{ title: t('Use it before every scene'), description: t('Every scene of the video changes in this same way, for a calm, even look.') }}>
            <CopyCheck size={14} />
            {t('Use it before every scene')}
          </Button>
        )}
      </>
    )
  }

  const span = motion ? shownSpan(motion, length) : null

  return (
    <section aria-label={t('Video')} className="shrink-0 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Tooltip title={t('Video')} description={t('Each page is a scene of the video. Pick something on the page to choose how it comes in and goes out, or click a scene in the row below to set how long it is and how it changes.')}>
          <h2 className="flex min-w-0 cursor-help items-center gap-1.5 text-[14px] font-semibold text-ink">
            {layer ? t('Moves for “{name}”', { name: layer.name }) : t('Scene {number}', { number: scene.index + 1 })}
            <CircleHelp size={14} className="shrink-0 text-ink-3" aria-hidden />
          </h2>
        </Tooltip>
        {layer && (
          <Button variant="ghost" className="h-7 shrink-0 px-2 text-[12px]" onClick={onScenePanel} tip={{ title: t('Set the scene'), description: t('How long this scene is, and how it changes from the scene before.') }}>
            {t('Scene {number}', { number: scene.index + 1 })}
          </Button>
        )}
      </div>

      <div ref={boxRef}>{box.width > 0 && <ScenePreview key={scene.page.id} doc={pointed ?? doc} from={from} start={scene.start} to={scene.end} width={box.width} trying={!!pointed} resting={resting} onCut={onCut} />}</div>

      <div className="mt-3 flex gap-2">
        <Button variant="primary" className="h-9 flex-1" onClick={onPlay} tip={{ title: t('Play the video'), description: t('Watch the whole video, big, with its sound.') }}>
          <Play size={15} />
          {t('Play')}
        </Button>
        <Button className="h-9 flex-1" aria-label={t('Download video')} onClick={onDownload} tip={{ title: t('Download video'), description: t('Make an MP4 video file you can share on any phone or site. It is made right here in your browser.') }}>
          <Download size={15} />
          {t('Video')}
        </Button>
      </div>

      <div className="mt-4">
        {layer && motion && span ? (
          <>
            <Group title={t('Comes in')} help={t('How it appears when its time comes. Point at a choice to see it in the preview.')}>
              {moveChoices('enter')}
            </Group>
            <Group title={t('Goes out')} help={t('How it leaves before the scene ends. With None it stays to the end.')}>
              {moveChoices('exit')}
            </Group>
            <Group title={t('Keeps moving')} help={t('A move that goes on all the time it shows.')}>
              {loopChoices()}
            </Group>
            <Group title={t('Travels')} help={t('A path it goes along while it shows: across the page, in waves, in a curve and more.')}>
              {travelChoices()}
            </Group>
            <Group title={t('When it shows')} help={t('The seconds of the scene it shows in. You can also drag its bar on the timeline below.')}>
              <Slider
                label={t('Comes in at')}
                help={t('Seconds after the scene starts that it comes in.')}
                pro={false}
                value={length ? span.start / length : 0}
                display={seconds(span.start)}
                onChange={(p) => onMotion({ start: Math.round(p * length * 10) / 10, end: motion.end !== null ? Math.max(motion.end, Math.round(p * length * 10) / 10 + 0.1) : null }, t('When it shows'), `start-${layer.id}`)}
              />
              <Slider
                className="mt-3"
                label={t('Goes at')}
                help={t('Seconds after the scene starts that it is gone. All the way right keeps it to the end.')}
                pro={false}
                value={length ? span.end / length : 1}
                display={motion.end === null ? t('The end') : seconds(span.end)}
                onChange={(p) => {
                  const end = Math.round(p * length * 10) / 10
                  onMotion({ end: end >= length - 0.05 ? null : Math.max(end, span.start + 0.1) }, t('When it shows'), `end-${layer.id}`)
                }}
              />
            </Group>
          </>
        ) : (
          <>
            <Group title={t('Scene length')} help={t('How many seconds this scene plays.')}>
              <Slider
                label={t('Scene length')}
                help={t('How many seconds this scene plays, its scene change included.')}
                pro={false}
                value={scenePosition(length, longest)}
                display={seconds(length)}
                onChange={(p) => onScene({ seconds: sceneSeconds(p, longest) }, t('Scene length'), `scene-seconds-${scene.page.id}`)}
              />
            </Group>
            {scene.index > 0 ? (
              <Group title={t('Scene change')} help={t('How the scene before turns into this one. Point at a choice to see it in the preview.')}>
                {changeChoices()}
              </Group>
            ) : (
              <p className="mt-4 text-[12px] leading-relaxed text-ink-3">{t('Add a page to make the next scene. Then pick how it changes from this one.')}</p>
            )}
            <p className="mt-4 text-[12px] leading-relaxed text-ink-3">{t('Pick something on the page to make it move.')}</p>
          </>
        )}
      </div>
    </section>
  )
}
