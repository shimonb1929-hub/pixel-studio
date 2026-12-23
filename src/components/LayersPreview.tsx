import { useEffect, useRef } from 'react'
import { drawLayer } from '../editor/compose.ts'
import { getContext2d } from '../editor/document.ts'
import type { Rect } from '../editor/geometry.ts'
import { paintPage } from '../editor/gradient.ts'
import type { EditorDocument, Layer } from '../editor/types.ts'

// Things that aren't on the page yet, on the page's own color, for a window that makes them.
export function LayersPreview({ doc, layers, area, width, label }: { doc: EditorDocument; layers: Layer[]; area: Rect; width: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const margin = Math.max(area.width, area.height) * 0.05
  const scale = width / (area.width + 2 * margin)
  const height = Math.round((area.height + 2 * margin) * scale)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const ctx = getContext2d(canvas)
    const k = canvas.width / (area.width + 2 * margin)
    ctx.setTransform(k, 0, 0, k, (margin - area.x) * k, (margin - area.y) * k)
    const shown = { x: area.x - margin, y: area.y - margin, width: area.width + 2 * margin, height: area.height + 2 * margin }
    // One color stands in for a page whose colors fade, as only a part of it is seen here.
    ctx.fillStyle = doc.background ?? '#ffffff'
    ctx.fillRect(shown.x, shown.y, shown.width, shown.height)
    if (doc.pageGradient) paintPage(ctx, doc, doc.width, doc.height, shown)
    for (const layer of layers) {
      ctx.globalAlpha = layer.opacity
      drawLayer(ctx, doc, layer)
    }
  }, [doc, layers, area, width, height, margin])

  return <canvas ref={ref} role="img" aria-label={label} className="mx-auto block max-w-full rounded-xl ring-1 ring-line" style={{ width, aspectRatio: `${width} / ${height}` }} />
}
