import { useEffect, useRef } from 'react'
import { getContext2d } from '../../editor/document.ts'
import type { EditorDocument } from '../../editor/types.ts'
import { drawVideoFrame, videoSize } from '../../video/frame.ts'
import { timeline } from '../../video/motion.ts'
import { t } from '../../i18n/i18n.ts'

interface ScenePreviewProps {
  doc: EditorDocument
  // The part of the video it plays over and over, in seconds.
  from: number
  to: number
  width: number
}

// A small screen that keeps playing one part of the video, so every choice is seen moving before
// it's kept. It plays what is pointed at, when that differs from what is picked.
export function ScenePreview({ doc, from, to, width }: ScenePreviewProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const size = videoSize(doc)
  const height = Math.round((width * size.height) / size.width)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const ctx = getContext2d(canvas)
    ctx.imageSmoothingQuality = 'high'
    const scenes = timeline(doc)
    const length = Math.max(0.1, to - from)
    // A moment of rest at the end of each round, so the end of a move can be seen.
    const rest = 0.6
    const started = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const elapsed = ((now - started) / 1000) % (length + rest)
      drawVideoFrame(ctx, doc, from + Math.min(elapsed, length - 0.001), scenes)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [doc, from, to, width, height])

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={t('Preview of this scene, playing')}
      className="block rounded-lg border border-line bg-[#111]"
      style={{ width, height }}
    />
  )
}
