import { Pause, Play, Scissors } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getContext2d } from '../../editor/document.ts'
import type { EditorDocument } from '../../editor/types.ts'
import { clipsReady, closeClips } from '../../video/clipFrames.ts'
import { drawVideoFrame, videoSize } from '../../video/frame.ts'
import { formatTime, MIN_SCENE_SECONDS, timeline } from '../../video/motion.ts'
import { t } from '../../i18n/i18n.ts'
import { Tooltip } from '../Tooltip.tsx'

interface ScenePreviewProps {
  doc: EditorDocument
  // The part of the video it plays over and over, in seconds: a scene, with the scene change before
  // it when that starts sooner.
  from: number
  start: number
  to: number
  width: number
  // Another look of the design being pointed at: it always plays, and the slider waits.
  trying: boolean
  // The video plays big over everything, so this one rests.
  resting: boolean
  // Cuts the scene in two, `at` seconds into it.
  onCut: (at: number) => void
}

const smallButton = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink disabled:opacity-40'

// A small screen that keeps playing one part of the video, so every choice is seen moving before
// it's kept. It plays what is pointed at, when that differs from what is picked. It can be stopped,
// and slid to any moment of the scene, to look closely or to cut the scene there.
export function ScenePreview({ doc, from, start, to, width, trying, resting, onCut }: ScenePreviewProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const size = videoSize(doc)
  const height = Math.round((width * size.height) / size.width)
  const [stopped, setStopped] = useState(false)
  // Seconds into the video.
  const [time, setTime] = useState(start)
  const timeRef = useRef(time)
  const playing = trying || !stopped
  // The slider stays inside the scene, also when the scene gets shorter.
  const at = Math.min(to, Math.max(start, time))

  useEffect(() => () => closeClips('preview'), [])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || resting) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.round(width * dpr)
    const h = Math.round(height * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = getContext2d(canvas)
    ctx.imageSmoothingQuality = 'high'
    const scenes = timeline(doc)
    if (!playing) {
      const draw = () => drawVideoFrame(ctx, doc, Math.min(at, to - 0.001), scenes, 'preview')
      draw()
      let off = false
      void clipsReady('preview', doc, Math.min(at, to - 0.001), scenes).then(() => {
        if (!off) draw()
      })
      return () => {
        off = true
      }
    }
    const length = Math.max(0.1, to - from)
    // A moment of rest at the end of each round, so the end of a move can be seen.
    const rest = 0.6
    // Going on after a stop starts where it stopped; anything new starts from the beginning.
    const first = !trying && timeRef.current > from && timeRef.current < to ? timeRef.current - from : 0
    const started = performance.now() - first * 1000
    let frame = 0
    let told = 0
    const draw = (now: number) => {
      const elapsed = Math.max(0, (now - started) / 1000) % (length + rest)
      const moment = from + Math.min(elapsed, length - 0.001)
      drawVideoFrame(ctx, doc, moment, scenes, 'preview')
      if (!trying) {
        timeRef.current = moment
        // The slider follows along, without redrawing the panel for every frame.
        if (now - told > 100) {
          told = now
          setTime(moment)
        }
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
    // `at` only matters while stopped; while playing it changes all the time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, from, to, width, height, playing, trying, resting, playing ? 0 : at])

  const into = at - start
  const canCut = into >= MIN_SCENE_SECONDS && to - at >= MIN_SCENE_SECONDS
  return (
    <div>
      <canvas
        ref={ref}
        role="img"
        aria-label={t('Preview of this scene, playing')}
        className="block rounded-lg border border-line bg-[#111]"
        style={{ width, height }}
      />
      <div className="mt-1.5 flex items-center gap-1.5">
        <Tooltip title={stopped ? t('Keep playing') : t('Stop here')} description={t('Stops the preview so you can look at one moment, or lets it go on.')}>
          <button type="button" aria-label={stopped ? t('Keep playing') : t('Stop here')} onClick={() => setStopped((s) => !s)} className={smallButton}>
            {stopped ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </Tooltip>
        <input
          type="range"
          dir="ltr"
          aria-label={t('Moment of the scene')}
          aria-valuetext={formatTime(into, true)}
          min={0}
          max={Math.max(0.01, to - start)}
          step={0.01}
          value={into}
          onChange={(e) => {
            setStopped(true)
            timeRef.current = start + Number(e.target.value)
            setTime(timeRef.current)
          }}
          className="min-w-0 flex-1 accent-[var(--color-accent)]"
        />
        <span dir="ltr" className="w-10 shrink-0 text-end text-[11px] tabular-nums text-ink-3">{formatTime(into, true)}</span>
        <Tooltip title={t('Cut the scene here')} description={t('Makes two scenes out of this one, at this moment. Then change one of them, or delete the part you don’t want.')} pro="Split, Razor">
          <button type="button" aria-label={t('Cut the scene here')} disabled={!canCut} onClick={() => onCut(Math.round(into * 100) / 100)} className={smallButton}>
            <Scissors size={14} />
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
