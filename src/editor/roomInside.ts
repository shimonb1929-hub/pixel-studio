import { applyAffine, boxMatrix, type TransformBox } from './transform.ts'
import { createCanvas } from './document.ts'
import { canFill, fillRule, shapePath } from './objects.ts'
import type { EditorDocument, ShapeLayer, TextLayer } from './types.ts'

// Room for words inside a shape: a box in the shape, as big as fits, near its middle.

// Where a box can start and how big it can be, as shares of the shape.
const PLACES = [0, -0.05, 0.05, -0.1, 0.1, -0.15, 0.15, -0.2, 0.2, -0.25, 0.25]
const HEIGHTS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]

let probe: CanvasRenderingContext2D | null = null

// The room in the shape's own space, measured from its middle; `edge` is kept free around it.
export function roomInside(shape: ShapeLayer): { x: number; y: number; width: number; height: number } {
  const w = Math.abs(shape.box.width)
  const h = Math.abs(shape.box.height)
  const edge = Math.min(w, h) * 0.06 + (shape.outline?.width ?? 0) / 2
  if (shape.geometry.type === 'rectangle' && !shape.geometry.warp) {
    const round = (shape.geometry.corners * Math.min(w, h)) / 2
    const pad = edge + round * 0.3
    return { x: 0, y: 0, width: Math.max(1, w - 2 * pad), height: Math.max(1, h - 2 * edge) }
  }
  probe ??= createCanvas(1, 1).getContext('2d')!
  const path = shapePath(shape.geometry, w, h)
  const rule = fillRule(shape.geometry)
  const inside = (x: number, y: number) => probe!.isPointInPath(path, x, y, rule)
  let best = { x: 0, y: 0, width: w / 2, height: h / 3 }
  let most = 0
  for (const dy of PLACES) {
    for (const share of HEIGHTS) {
      const height = share * h
      const rows = [-0.5, -0.25, 0, 0.25, 0.5].map((r) => dy * h + r * height)
      for (const dx of PLACES) {
        // The widest that fits this high, halving the difference each time.
        let [fits, not] = [0, 1]
        for (let i = 0; i < 6; i++) {
          const at = (fits + not) / 2
          if (rows.every((y) => inside(dx * w - (at * w) / 2, y) && inside(dx * w + (at * w) / 2, y))) fits = at
          else not = at
        }
        // Words like room to run on, and look best in the middle.
        const worth = fits * w * Math.sqrt(height) * (1 - Math.abs(dx) - Math.abs(dy) * 0.6)
        if (worth > most) {
          most = worth
          best = { x: dx * w, y: dy * h, width: fits * w, height }
        }
      }
    }
  }
  return { ...best, width: Math.max(1, best.width - edge), height: Math.max(1, best.height - edge) }
}

// That room as a box in the design, turned with the shape but never mirrored.
export function roomBox(shape: ShapeLayer, room = roomInside(shape)): TransformBox {
  const { box } = shape
  const middle = applyAffine(boxMatrix({ ...box, width: box.width || 1, height: box.height || 1 }, Math.abs(box.width) || 1, Math.abs(box.height) || 1), { x: room.x + Math.abs(box.width) / 2, y: room.y + Math.abs(box.height) / 2 })
  return { cx: middle.x, cy: middle.y, width: room.width, height: room.height, rotation: box.rotation }
}

// The words written inside a shape: kept together with it, growing from their middle.
export function wordsInside(doc: EditorDocument, shape: ShapeLayer): TextLayer | null {
  if (!shape.group) return null
  const members = doc.layers.filter((l) => l.group?.id === shape.group!.id)
  const shapes = members.filter((l): l is ShapeLayer => l.kind === 'shape')
  const words = members.filter((l): l is TextLayer => l.kind === 'text' && !!l.middle)
  if (shapes.length < 2 || !words.length) return words[0] ?? null
  // With more shapes kept together, words belong to the shape they're in the middle of.
  const middles = shapes.filter((s) => canFill(s.geometry)).map((s) => ({ shape: s, room: roomBox(s) }))
  const away = (text: TextLayer, room: TransformBox) => Math.hypot(text.box.cx - room.cx, text.box.cy - room.cy)
  const own = roomBox(shape)
  return words.find((text) => away(text, own) < Math.max(own.width, own.height) / 2 && middles.every((m) => m.shape.id === shape.id || away(text, m.room) >= away(text, own))) ?? null
}
