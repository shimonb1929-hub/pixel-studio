import { createCanvas, getContext2d, MAX_DOCUMENT_SIDE } from './document.ts'
import { scaleEffects } from './effects.ts'
import type { Rect } from './geometry.ts'
import { selectionInfo, translateSelection } from './selection.ts'
import { boxFromRect, normalizeAngle, type TransformBox } from './transform.ts'
import type { EditorDocument, Guides, Layer, LayerHide, PixelLayer } from './types.ts'

// Changes that apply to the whole design at once. Each returns a new design and leaves every
// original canvas untouched, so undo can bring them back.

// Guide lines stay with what's on the page when the page changes around it. Ones that end up off
// the page go away.
function movedGuides(doc: EditorDocument, width: number, height: number, move: (guides: Guides) => Guides): Pick<EditorDocument, 'guides'> {
  if (!doc.guides) return {}
  const moved = move(doc.guides)
  const inside = (lines: number[], end: number) => lines.map(Math.round).filter((at) => at >= 0 && at <= end)
  return { guides: { x: inside(moved.x, width), y: inside(moved.y, height) } }
}

// Crops to a rectangle (design coordinates). Nothing outside it is thrown away: layers keep
// their pixels, so cropping again bigger, or undoing, brings them back.
export function cropDocument(doc: EditorDocument, rect: Rect): EditorDocument {
  const x = Math.round(rect.x)
  const y = Math.round(rect.y)
  const width = Math.max(1, Math.min(MAX_DOCUMENT_SIDE, Math.round(rect.width)))
  const height = Math.max(1, Math.min(MAX_DOCUMENT_SIDE, Math.round(rect.height)))
  let selection = doc.selection && translateSelection(doc.selection, -x, -y)
  if (selection && !selectionInfo(selection, width, height).bounds) selection = null
  const layers = doc.layers.map((layer): Layer => {
    if (layer.kind === 'raster' && !layer.box) return { ...layer, x: layer.x - x, y: layer.y - y }
    return { ...layer, box: { ...layer.box!, cx: layer.box!.cx - x, cy: layer.box!.cy - y } }
  })
  return { ...doc, width, height, layers, selection, ...movedGuides(doc, width, height, (g) => ({ x: g.x.map((at) => at - x), y: g.y.map((at) => at - y) })) }
}

// A canvas turned a quarter turn or mirrored, which moves pixels without losing any. `matrix` says
// where they go on the new canvas.
function redrawn(source: HTMLCanvasElement, width: number, height: number, matrix: [number, number, number, number, number, number]): HTMLCanvasElement {
  const canvas = createCanvas(Math.max(1, width), Math.max(1, height))
  const ctx = getContext2d(canvas)
  // Undone afterwards: the canvas keeps its context, and painting on it later expects a fresh one.
  ctx.save()
  ctx.setTransform(...matrix)
  ctx.drawImage(source, 0, 0)
  ctx.restore()
  return canvas
}

const turned = (canvas: HTMLCanvasElement, direction: 1 | -1) =>
  redrawn(canvas, canvas.height, canvas.width, direction === 1 ? [0, 1, -1, 0, canvas.height, 0] : [0, -1, 1, 0, 0, canvas.width])

const mirrored = (canvas: HTMLCanvasElement, axis: 'horizontal' | 'vertical') =>
  redrawn(canvas, canvas.width, canvas.height, axis === 'horizontal' ? [-1, 0, 0, 1, canvas.width, 0] : [1, 0, 0, -1, 0, canvas.height])

// A plain pixel layer turned or mirrored in place. Its softly hidden parts go along.
function redraw(layer: PixelLayer, at: { x: number; y: number }, draw: (canvas: HTMLCanvasElement) => HTMLCanvasElement, hiddenRect: (rect: LayerHide['rect']) => LayerHide['rect']): PixelLayer {
  const hide = layer.hide && { canvas: draw(layer.hide.canvas), rect: hiddenRect(layer.hide.rect) }
  return { ...layer, canvas: draw(layer.canvas), x: at.x, y: at.y, ...(hide ? { hide } : {}) }
}

// A layer with a new box, keeping a shape's outline and text's letters in step with how much it grew.
export function withBox(layer: Layer, box: TransformBox, scale = 1): Layer {
  if (layer.kind === 'shape') {
    const outline = layer.outline && { ...layer.outline, width: layer.outline.width * scale }
    return { ...layer, box, outline }
  }
  if (layer.kind === 'table') return { ...layer, box, style: { ...layer.style, size: layer.style.size * scale }, columnWidths: layer.columnWidths.map((w) => w * scale), padding: layer.padding * scale, ...(layer.rowHeight ? { rowHeight: layer.rowHeight * scale } : {}), lines: { ...layer.lines, width: layer.lines.width * scale } }
  if (layer.kind === 'text') return { ...layer, box, style: { ...layer.style, size: layer.style.size * scale }, ...(layer.flow ? { flow: { ...layer.flow, height: layer.flow.height * scale } } : {}) }
  return { ...layer, box }
}

// The box a layer is shown in; plain pixel layers get one that matches where they sit.
export function boxOf(layer: Layer): TransformBox {
  if (layer.kind === 'raster' && !layer.box) return boxFromRect({ x: layer.x, y: layer.y, width: layer.canvas.width, height: layer.canvas.height })
  return layer.box!
}

// Scales the whole design, every layer with it, to a new size in pixels. Layers only get a new
// box, so every picture keeps its original pixels and can be made big again without blur.
export function resizeDocument(doc: EditorDocument, width: number, height: number): EditorDocument {
  const sx = width / doc.width
  const sy = height / doc.height
  const even = Math.sqrt(sx * sy)
  const layers = doc.layers.map((layer) => {
    const box = boxOf(layer)
    // A turned box can't be squashed unevenly without slanting it, so it keeps its shape.
    const straight = Math.abs(Math.sin(box.rotation)) < 1e-9
    const sideways = Math.abs(Math.cos(box.rotation)) < 1e-9
    // Text grows evenly, so its letters keep their shape.
    const [fw, fh] = layer.kind === 'text' || layer.kind === 'table' ? [even, even] : straight ? [sx, sy] : sideways ? [sy, sx] : [even, even]
    return withLooksScaled(withBox(layer, { ...box, cx: box.cx * sx, cy: box.cy * sy, width: box.width * fw, height: box.height * fh }, even), even)
  })
  // Margins and column gaps grow with the design, so the layout keeps its look.
  const layout = doc.layout && { ...doc.layout, margin: Math.round(doc.layout.margin * even), gap: Math.round(doc.layout.gap * even) }
  return { ...doc, width, height, layers, selection: null, ...(layout ? { layout } : {}), ...movedGuides(doc, width, height, (g) => ({ x: g.x.map((at) => at * sx), y: g.y.map((at) => at * sy) })) }
}

// Shadows, a pattern's little shapes and the space text keeps grow with the layer they are on.
export function withLooksScaled(layer: Layer, scale: number): Layer {
  const next = { ...layer }
  if (next.effects) next.effects = scaleEffects(next.effects, scale)
  if (next.textWrap) next.textWrap = { ...next.textWrap, gap: next.textWrap.gap * scale }
  if (next.kind === 'shape' && next.fill.kind === 'pattern') next.fill = { ...next.fill, pattern: { ...next.fill.pattern, size: next.fill.pattern.size * scale } }
  return next
}

// Turns the whole design a quarter turn: 1 is clockwise, -1 counterclockwise.
export function rotateDocument(doc: EditorDocument, direction: 1 | -1): EditorDocument {
  const layers = doc.layers.map((layer): Layer => {
    if (layer.kind === 'raster' && !layer.box) {
      const { width: w, height: h } = layer.canvas
      const at = direction === 1 ? { x: doc.height - (layer.y + h), y: layer.x } : { x: layer.y, y: doc.width - (layer.x + w) }
      return redraw(layer, at, (canvas) => turned(canvas, direction), (r) =>
        direction === 1 ? { x: 1 - r.y - r.height, y: r.x, width: r.height, height: r.width } : { x: r.y, y: 1 - r.x - r.width, width: r.height, height: r.width },
      )
    }
    const box = layer.box!
    const center = direction === 1 ? { cx: doc.height - box.cy, cy: box.cx } : { cx: box.cy, cy: doc.width - box.cx }
    return withBox(layer, { ...box, ...center, rotation: normalizeAngle(box.rotation + (direction * Math.PI) / 2) })
  })
  const guides = movedGuides(doc, doc.height, doc.width, (g) => (direction === 1 ? { x: g.y.map((at) => doc.height - at), y: g.x } : { x: g.y, y: g.x.map((at) => doc.width - at) }))
  return { ...doc, width: doc.height, height: doc.width, layers, selection: null, ...guides }
}

// Mirrors the whole design left-to-right or top-to-bottom.
export function flipDocument(doc: EditorDocument, axis: 'horizontal' | 'vertical'): EditorDocument {
  const layers = doc.layers.map((layer): Layer => {
    if (layer.kind === 'raster' && !layer.box) {
      const { width: w, height: h } = layer.canvas
      const at = axis === 'horizontal' ? { x: doc.width - (layer.x + w), y: layer.y } : { x: layer.x, y: doc.height - (layer.y + h) }
      return redraw(layer, at, (canvas) => mirrored(canvas, axis), (r) => (axis === 'horizontal' ? { ...r, x: 1 - r.x - r.width } : { ...r, y: 1 - r.y - r.height }))
    }
    const box = layer.box!
    const flipped =
      axis === 'horizontal'
        ? { ...box, cx: doc.width - box.cx, width: -box.width, rotation: normalizeAngle(-box.rotation) }
        : { ...box, cy: doc.height - box.cy, height: -box.height, rotation: normalizeAngle(-box.rotation) }
    return withBox(layer, flipped)
  })
  const guides = movedGuides(doc, doc.width, doc.height, (g) => (axis === 'horizontal' ? { ...g, x: g.x.map((at) => doc.width - at) } : { ...g, y: g.y.map((at) => doc.height - at) }))
  return { ...doc, layers, selection: null, ...guides }
}

// Memory the new canvases of a whole-design change take, for the undo history. Only plain pixel
// layers get new canvases; the rest just get a new box.
export function documentBytes(doc: EditorDocument): number {
  return doc.layers.reduce((sum, layer) => (layer.kind === 'raster' && !layer.box ? sum + layer.canvas.width * layer.canvas.height * 4 : sum), 0)
}
