import { isBent, isWarped, warpedPaths } from './warp.ts'
import { drawText, textCurve, textLocalPoint, textReach, textRowHeight } from '../text/textLayer.ts'
import { avoidSlots } from '../text/avoid.ts'
import { tableParts } from './table.ts'
import { hitsCurved } from '../text/textCurve.ts'
import { createCanvas, getContext2d, MAX_LAYER_SIDE } from './document.ts'
import { intersectRect, polygonBounds, snapRect, type Rect } from './geometry.ts'
import { canvasGradient } from './gradient.ts'
import { photoPlacement } from './photoFill.ts'
import { patternPath, type Pattern } from './pattern.ts'
import { thickThinOutline, thicknessAt, outlineCap, outlineIsPlain, outlineJoin, MITER_LIMIT, sharpestPoint } from './outlineStyle.ts'
import { cornerNode, endDirection, isStraight, mapPath, reversePath, segmentAt, segmentCount, trimForArrow, trimPathStart, tracePath, type ShapePath } from './path.ts'
import { layerVersion } from './pixelVersion.ts'
import { drawSharp, sharpMisses } from './sharp.ts'
import { applyAffine, boxCorners, boxMatrix, invertAffine, multiplyAffine, type Affine, type TransformBox } from './transform.ts'
import type { EditorDocument, Layer, LayerHide, OutlinePlace, PixelLayer, Point, ShapeGeometry, ShapeLayer, ShapeOutline, TextLayer } from './types.ts'

// What every kind of layer can do: be drawn, be measured, be picked on the design, and be turned
// into plain pixels for the tools that work on pixels.

export { photoPlacement }

export function isPixelLayer(layer: Layer | null | undefined): layer is PixelLayer {
  return layer?.kind === 'raster'
}

export function isShapeLayer(layer: Layer | null | undefined): layer is ShapeLayer {
  return layer?.kind === 'shape'
}

export function isTextLayer(layer: Layer | null | undefined): layer is TextLayer {
  return layer?.kind === 'text'
}

// How far a shape's outline (and an arrow head) reaches past its box.
function shapeReach(layer: ShapeLayer): number {
  const { geometry, outline, box } = layer
  if (!outline || outline.width <= 0) return 1
  const half = outlinePlace(geometry, outline) === 'outside' ? outline.width : outline.width / 2
  // Sharp corners come to a point further out than the line is thick, and square ends stick out.
  const pointed = outlineJoin(outline) === 'miter' ? sharpestPoint(warpedPaths(geometry, Math.abs(box.width), Math.abs(box.height), polygonPoints(geometry, Math.abs(box.width), Math.abs(box.height))), Math.abs(box.width), Math.abs(box.height)) : 1
  const ends = outlineCap(outline, isLineShape(geometry)) === 'square' ? Math.SQRT2 : 1
  return half * Math.max(pointed, ends) + (hasArrow(geometry) ? Math.max(outline.width * 2.5, arrowLength(outline.width, geometry) * 0.7) : 0) + 1
}

// The area a layer covers, in whole design pixels.
export function layerBounds(layer: Layer): Rect {
  if (layer.kind === 'raster' && !layer.box) return { x: layer.x, y: layer.y, width: layer.canvas.width, height: layer.canvas.height }
  const box = layer.box!
  const bounds = polygonBounds(boxCorners(box))!
  const reach = layer.kind === 'shape' ? shapeReach(layer) : layer.kind === 'text' ? textReach(layer) : layer.kind === 'table' ? layer.lines.width + layer.style.size * 0.6 : 0
  return snapRect({ x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + 2 * reach, height: bounds.height + 2 * reach })
}

// The arrow heads of a line, to give them to another one.
export function arrowsOf({ arrow, arrowStart, arrowLook, arrowSize }: ShapeGeometry): Pick<ShapeGeometry, 'arrow' | 'arrowStart' | 'arrowLook' | 'arrowSize'> {
  return { arrow, ...(arrowStart ? { arrowStart } : {}), ...(arrowLook ? { arrowLook } : {}), ...(arrowSize !== undefined ? { arrowSize } : {}) }
}

// Lines, and pen paths that don't close, can have an arrow head at their end, their start or both.
export function hasArrow(geometry: ShapeGeometry): boolean {
  if (!geometry.arrow && !geometry.arrowStart) return false
  if (geometry.type === 'line') return true
  return geometry.type === 'path' && !!geometry.path && !geometry.path.closed && segmentCount(geometry.path) > 0
}

// Lines, and pen paths that don't close, are lines: they have a color and a thickness, no inside.
export function isLineShape(geometry: ShapeGeometry): boolean {
  return geometry.type === 'line' || (geometry.type === 'path' && !geometry.path?.closed)
}

// Whether a shape has an inside that can be filled.
export function canFill(geometry: ShapeGeometry): boolean {
  if (isLineShape(geometry)) return false
  if (geometry.type !== 'path') return true
  // Two points have an inside when a curve joins them, like a leaf or a half moon.
  const nodes = geometry.path?.nodes.length ?? 0
  return nodes > 2 || (nodes === 2 && [0, 1].some((i) => !isStraight(segmentAt(geometry.path!, i))))
}

// A pen path in a w × h shape centered on 0, 0.
export function scaledPath(geometry: ShapeGeometry, w: number, h: number): ShapePath {
  return mapPath(geometry.path ?? { nodes: [], closed: false }, (p) => ({ x: p.x * w, y: p.y * h }))
}

// The corners of a polygon or star in a w × h shape centered on 0, 0.
export function polygonPoints(geometry: ShapeGeometry, w: number, h: number): Point[] {
  const n = Math.max(3, Math.round(geometry.sides))
  const star = geometry.type === 'star'
  const count = star ? n * 2 : n
  const raw = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / count
    const r = star && i % 2 === 1 ? (geometry.inner ?? STAR_INNER) : 1
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r }
  })
  return fittedPoints(raw, w, h)
}

// Corner points of a regular polygon or star, stretched to fill a w × h box around 0, 0.
function fittedPoints(points: Point[], w: number, h: number): Point[] {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const spanX = Math.max(...xs) - minX || 1
  const spanY = Math.max(...ys) - minY || 1
  return points.map((p) => ({ x: ((p.x - minX) / spanX - 0.5) * w, y: ((p.y - minY) / spanY - 0.5) * h }))
}

// Whether any of a pen shape's points is a corner that could be rounded.
export function hasCorners(geometry: ShapeGeometry): boolean {
  return [geometry.path, ...(geometry.parts ?? [])].some((path) => !!path && path.nodes.some((n, i) => !n.smooth && (path.closed || (i > 0 && i < path.nodes.length - 1))))
}

export const STAR_INNER = 0.45

// How long a line's arrow head is.
export function arrowLength(outlineWidth: number, geometry?: ShapeGeometry): number {
  return Math.max(outlineWidth * 3.5, 12) * (geometry?.arrowSize ?? 1)
}

// How far before the tip the line itself stops, so its thick end doesn't poke through the head.
function arrowRoom(outlineWidth: number, geometry: ShapeGeometry): number {
  const length = arrowLength(outlineWidth, geometry)
  if (geometry.arrowLook === 'open') return Math.min(outlineWidth * 1.4, length)
  if (geometry.arrowLook === 'dot') return length * DOT_RADIUS
  if (geometry.arrowLook === 'bar') return outlineWidth
  return length * 0.8
}
const DOT_RADIUS = 0.36

// A shape made by joining or cutting shapes has holes where an even number of its outlines go around.
export function fillRule(geometry: ShapeGeometry): CanvasFillRule {
  return geometry.parts?.length || (geometry.type === 'ellipse' && geometry.hole) ? 'evenodd' : 'nonzero'
}

// What a shape's outline can be traced into: a canvas path, or the words of an SVG path.
export type PathSink = Pick<Path2D, 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'closePath' | 'roundRect' | 'ellipse'>

// The outline of a shape, centered on 0, 0, unturned and unflipped.
export function shapePath(geometry: ShapeGeometry, w: number, h: number, outlineWidth?: number): Path2D
export function shapePath<T extends PathSink>(geometry: ShapeGeometry, w: number, h: number, outlineWidth: number, path: T): T
export function shapePath(geometry: ShapeGeometry, w: number, h: number, outlineWidth = 0, path: PathSink = new Path2D()): PathSink {
  if (isWarped(geometry)) {
    // A bent or rounded shape is drawn from its worked-out outlines; bent lines leave out their arrow heads.
    const arrows = hasArrow(geometry) && !isBent(geometry)
    const room = arrows ? arrowRoom(outlineWidth, geometry) : 0
    for (const part of warpedPaths(geometry, w, h, polygonPoints(geometry, w, h))) {
      let line = mapPath(part, (p) => ({ x: p.x * w, y: p.y * h }))
      if (arrows && geometry.arrowStart) line = trimPathStart(line, room)
      tracePath(path, line, arrows && geometry.arrow ? trimForArrow(line, room) : 1)
    }
    return path
  }
  if (geometry.type === 'rectangle') {
    path.roundRect(-w / 2, -h / 2, w, h, (geometry.corners * Math.min(w, h)) / 2)
  } else if (geometry.type === 'ellipse') {
    path.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
  } else if (geometry.type === 'line') {
    // With an arrow head, the line stops short of the tip so its thick end doesn't poke through.
    const room = arrowRoom(outlineWidth, geometry)
    const end = Math.max(-w / 2, geometry.arrow ? w / 2 - room : w / 2)
    const start = geometry.arrowStart ? -w / 2 + room : -w / 2
    path.moveTo(Math.min(start, Math.max(end, 0)), 0)
    path.lineTo(geometry.arrowStart ? Math.max(end, 0) : end, 0)
  } else if (geometry.type === 'path') {
    // With an arrow head, the path stops short of the tip, as a line does.
    const arrows = hasArrow(geometry)
    const room = arrows ? arrowRoom(outlineWidth, geometry) : 0
    const pen = arrows && geometry.arrowStart ? trimPathStart(scaledPath(geometry, w, h), room) : scaledPath(geometry, w, h)
    tracePath(path, pen, arrows && geometry.arrow ? trimForArrow(pen, room) : 1)
    for (const part of geometry.parts ?? []) tracePath(path, mapPath(part, (p) => ({ x: p.x * w, y: p.y * h })))
  } else {
    polygonPoints(geometry, w, h).forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)))
    path.closePath()
  }
  return path
}

// Turns the context so 0, 0 is the shape's middle, with its turn and flips. Returns its size.
function enterShape(ctx: CanvasRenderingContext2D, box: TransformBox): { w: number; h: number } {
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.rotation)
  ctx.scale(box.width < 0 ? -1 : 1, box.height < 0 ? -1 : 1)
  return { w: Math.abs(box.width), h: Math.abs(box.height) }
}

// The pattern's little shapes are worked out once for each pattern and size.
const patternPaths = new WeakMap<Pattern, { w: number; h: number; path: Path2D }>()
function cachedPatternPath(pattern: Pattern, w: number, h: number): Path2D {
  const kept = patternPaths.get(pattern)
  if (kept && kept.w === w && kept.h === h) return kept.path
  const path = patternPath(pattern, w, h, new Path2D())
  patternPaths.set(pattern, { w, h, path })
  return path
}

// A thin line along a shape's edge, `width` thick: it shows where a shape is when its color doesn't.
export function drawShapeEdge(ctx: CanvasRenderingContext2D, layer: ShapeLayer, width: number): void {
  ctx.save()
  const { w, h } = enterShape(ctx, layer.box)
  const path = shapePath(layer.geometry, w, h, layer.outline?.width ?? 0)
  for (const [color, times] of [['rgba(255, 255, 255, 0.9)', 2.5], ['#3366ff', 1]] as const) {
    ctx.lineWidth = width * times
    ctx.strokeStyle = color
    ctx.stroke(path)
  }
  ctx.restore()
}

export function drawShape(ctx: CanvasRenderingContext2D, layer: ShapeLayer): void {
  const { geometry, fill, outline } = layer
  ctx.save()
  const { w, h } = enterShape(ctx, layer.box)
  const path = shapePath(geometry, w, h, outline?.width ?? 0)
  if (canFill(geometry)) {
    if (fill.kind === 'color') {
      ctx.fillStyle = fill.color
      ctx.fill(path, fillRule(geometry))
    } else if (fill.kind === 'gradient') {
      ctx.fillStyle = canvasGradient(ctx, fill.gradient, w, h)
      ctx.fill(path, fillRule(geometry))
    } else if (fill.kind === 'pattern') {
      ctx.save()
      ctx.clip(path, fillRule(geometry))
      if (fill.pattern.background) {
        ctx.fillStyle = fill.pattern.background
        ctx.fill(path, fillRule(geometry))
      }
      ctx.fillStyle = fill.pattern.color
      ctx.fill(cachedPatternPath(fill.pattern, w, h))
      ctx.restore()
    } else if (fill.kind === 'photo') {
      ctx.save()
      ctx.clip(path, fillRule(geometry))
      const place = photoPlacement(fill, w, h)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      drawSharp(ctx, fill.canvas, place.x, place.y, place.width, place.height)
      ctx.restore()
    }
  }
  if (outline && outline.width > 0) {
    const paint = outline.gradient ? canvasGradient(ctx, outline.gradient, w, h) : outline.color
    const thin = thickThinPath(geometry, outline, w, h)
    if (thin) {
      ctx.fillStyle = paint
      ctx.fill(thin)
    } else {
      const place = outlinePlace(geometry, outline)
      ctx.lineWidth = place === 'middle' ? outline.width : outline.width * 2
      ctx.strokeStyle = paint
      ctx.lineJoin = outlineJoin(outline)
      ctx.miterLimit = MITER_LIMIT
      ctx.lineCap = outlineCap(outline, isLineShape(geometry))
      const dash = outlineDash(outline)
      if (dash) ctx.setLineDash(dash.pattern)
      if (place !== 'middle') {
        // Inside: only the part of a twice-as-thick line that is inside the shape shows. Outside:
        // only the part outside it.
        ctx.save()
        ctx.clip(place === 'inside' ? path : outsideOf(path, w, h, outline.width), place === 'inside' ? fillRule(geometry) : 'evenodd')
        ctx.stroke(path)
        ctx.restore()
      } else {
        ctx.stroke(path)
      }
      ctx.setLineDash([])
    }
    if (hasArrow(geometry)) {
      ctx.fillStyle = paint
      ctx.fill(arrowHeads(geometry, outline, w, h, new Path2D()))
    }
  }
  ctx.restore()
}

// Where the outline of a shape sits: lines always run down the middle.
export function outlinePlace(geometry: ShapeGeometry, outline: ShapeOutline): OutlinePlace {
  return isLineShape(geometry) ? 'middle' : (outline.place ?? 'middle')
}

// Everything around a shape, out past where its outline can reach: a big frame with the shape cut
// out of it (an odd number of outlines go around the inside of the shape).
function outsideOf(path: Path2D, w: number, h: number, width: number): Path2D {
  const far = Math.max(w, h) + width * 4 + 10
  const around = new Path2D()
  around.rect(-far, -far, far * 2, far * 2)
  around.addPath(path)
  return around
}

// A line's path from its start to its end, for drawing it thicker and thinner along the way.
export function linePath(geometry: ShapeGeometry, w: number, h: number): ShapePath | null {
  if (geometry.type === 'line') return { closed: false, nodes: [cornerNode({ x: -w / 2, y: 0 }), cornerNode({ x: w / 2, y: 0 })] }
  if (geometry.type === 'path' && geometry.path && !geometry.path.closed && !isBent(geometry)) return mapPath(warpedPaths(geometry, w, h, [])[0], (p) => ({ x: p.x * w, y: p.y * h }))
  return null
}

// A line that gets thicker and thinner, as a shape to fill; null for an outline of one thickness.
export function thickThinPath(geometry: ShapeGeometry, outline: ShapeOutline, w: number, h: number): Path2D | null
export function thickThinPath<T extends Pick<Path2D, 'moveTo' | 'lineTo' | 'closePath'>>(geometry: ShapeGeometry, outline: ShapeOutline, w: number, h: number, sink: T): T | null
export function thickThinPath(geometry: ShapeGeometry, outline: ShapeOutline, w: number, h: number, sink?: Pick<Path2D, 'moveTo' | 'lineTo' | 'closePath'>) {
  if (!outline.thickThin || outline.width <= 0) return null
  const line = linePath(geometry, w, h)
  if (!line) return null
  const arrows = hasArrow(geometry)
  const short = arrows && geometry.arrow ? arrowRoom(arrowWidth(outline), geometry) : 0
  const startShort = arrows && geometry.arrowStart ? arrowRoom(arrowWidth(outline, 0), geometry) : 0
  if (sink) return thickThinOutline(line, outline, sink, short, startShort)
  const cached = thinCache.get(outline)
  if (cached && cached.geometry === geometry && cached.w === w && cached.h === h) return cached.path
  const path = thickThinOutline(line, outline, new Path2D(), short, startShort)
  thinCache.set(outline, { geometry, w, h, path })
  return path
}
const thinCache = new WeakMap<ShapeOutline, { geometry: ShapeGeometry; w: number; h: number; path: Path2D }>()

// How thick a line is where its arrow head sits: a line that thins out gets a smaller head.
function arrowWidth(outline: ShapeOutline, at = 1): number {
  if (!outline.thickThin) return outline.width
  return outline.width * Math.max(0.35, thicknessAt(outline.thickThin, at, outline.widths))
}

// A line's arrow heads as shapes to fill, each with its tip at an end of the line and pointing the
// way the line goes there.
export function arrowHeads<T extends PathSink>(geometry: ShapeGeometry, outline: ShapeOutline, w: number, h: number, sink: T): T {
  const line = geometry.type === 'path' ? scaledPath(geometry, w, h) : { closed: false, nodes: [cornerNode({ x: -w / 2, y: 0 }), cornerNode({ x: w / 2, y: 0 })] }
  if (geometry.arrow) arrowHead(line, geometry, arrowWidth(outline), sink)
  if (geometry.arrowStart) arrowHead(reversePath(line), geometry, arrowWidth(outline, 0), sink)
  return sink
}

function arrowHead(line: ShapePath, geometry: ShapeGeometry, width: number, sink: PathSink): void {
  const tip = line.nodes[line.nodes.length - 1]
  const dir = geometry.type === 'path' ? endDirection(line) : { x: Math.sign(tip.x) || 1, y: 0 }
  const length = arrowLength(width, geometry)
  // A spot `back` before the tip and `side` to the side of the line.
  const at = (back: number, side: number) => ({ x: tip.x - dir.x * back - dir.y * side, y: tip.y - dir.y * back + dir.x * side })
  const trace = (points: Point[]) => {
    points.forEach((p, i) => (i === 0 ? sink.moveTo(p.x, p.y) : sink.lineTo(p.x, p.y)))
    sink.closePath()
  }
  const half = length * 0.6
  if (geometry.arrowLook === 'dot') {
    const r = length * DOT_RADIUS
    const middle = at(r, 0)
    sink.moveTo(middle.x + r, middle.y)
    sink.ellipse(middle.x, middle.y, r, r, 0, 0, Math.PI * 2)
  } else if (geometry.arrowLook === 'bar') {
    trace([at(0, half), at(width, half), at(width, -half), at(0, -half)])
  } else if (geometry.arrowLook === 'open') {
    // Two strokes as thick as the line, meeting at the tip.
    const inner = Math.min(width * 1.94, length * 0.9)
    trace([at(0, 0), at(length, half), at(length + inner, half), at(inner, 0), at(length + inner, -half), at(length, -half)])
  } else {
    trace([at(0, 0), at(length, half), at(length, -half)])
  }
}

export { outlineCap, outlineIsPlain, outlineJoin }

// The gaps in a dashed or dotted outline, sized by its thickness so it looks the same at any size:
// dashes three times as long as the line is thick, and round dots with room between them.
export function outlineDash(outline: ShapeOutline): { pattern: number[]; cap: CanvasLineCap } | null {
  const w = outline.width
  if (outline.dash === 'dashed') return { pattern: [w * 3, w * 2], cap: 'butt' }
  if (outline.dash === 'dotted') return { pattern: [0, w * 2], cap: 'round' }
  return null
}

// The layer's frame: where the unit square (0, 0 to 1, 1) lands in the design. Its box, or for plain
// pixels the area they cover. Hidden parts are kept in it, so they follow the layer around.
export function layerFrame(layer: Layer): Affine {
  if (layer.kind === 'raster' && !layer.box) return { a: layer.canvas.width, b: 0, c: 0, d: layer.canvas.height, e: layer.x, f: layer.y }
  const box = layer.box!
  // A line has no height; its frame gets a little, so hidden parts still have somewhere to be.
  const at = (v: number) => (v < 0 ? -1 : 1) * Math.max(Math.abs(v), 1)
  return boxMatrix({ ...box, width: at(box.width), height: at(box.height) }, 1, 1)
}

// Where the canvas of hidden parts lands in the design.
export function hidePlacement(layer: Layer, hide: LayerHide): Affine {
  const { canvas, rect } = hide
  return multiplyAffine(layerFrame(layer), { a: rect.width / canvas.width, b: 0, c: 0, d: rect.height / canvas.height, e: rect.x, f: rect.y })
}

// Draws with the layer's hidden parts taken away: `draw` paints onto a canvas of its own, and the
// hidden parts are rubbed out of that before it goes onto `ctx`. `bounds` is what `draw` covers.
export function drawHidden(ctx: CanvasRenderingContext2D, layer: Layer, bounds: Rect, draw: (ctx: CanvasRenderingContext2D) => void): void {
  const hide = layer.hide
  if (!hide) {
    draw(ctx)
    return
  }
  const m = ctx.getTransform()
  const corners = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x, y: bounds.y + bounds.height },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
  ].map((p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }))
  const area = polygonBounds(corners)
  const seen = area && intersectRect(snapRect({ x: area.x - 1, y: area.y - 1, width: area.width + 2, height: area.height + 2 }), { x: 0, y: 0, width: ctx.canvas.width, height: ctx.canvas.height })
  if (!seen || seen.width <= 0 || seen.height <= 0) return
  const own = hiddenCanvas(seen.width, seen.height)
  const octx = getContext2d(own)
  octx.setTransform(1, 0, 0, 1, 0, 0)
  octx.clearRect(0, 0, seen.width, seen.height)
  octx.globalAlpha = 1
  octx.globalCompositeOperation = 'source-over'
  octx.imageSmoothingEnabled = ctx.imageSmoothingEnabled
  octx.imageSmoothingQuality = ctx.imageSmoothingQuality
  octx.setTransform(m.a, m.b, m.c, m.d, m.e - seen.x, m.f - seen.y)
  draw(octx)
  const p = hidePlacement(layer, hide)
  octx.globalCompositeOperation = 'destination-out'
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = 'high'
  octx.transform(p.a, p.b, p.c, p.d, p.e, p.f)
  octx.drawImage(hide.canvas, 0, 0)
  octx.setTransform(1, 0, 0, 1, 0, 0)
  octx.globalCompositeOperation = 'source-over'
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(own, 0, 0, seen.width, seen.height, seen.x, seen.y, seen.width, seen.height)
  ctx.restore()
  releaseHidden(own)
}

// Canvases for drawing hidden layers, reused so the screen doesn't make new ones on every frame.
// A layer drawn while another is being drawn (inside effects) takes a second one.
const hiddenPool: HTMLCanvasElement[] = []
function hiddenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = hiddenPool.pop() ?? createCanvas(width, height)
  if (canvas.width < width || canvas.height < height) {
    canvas.width = Math.max(canvas.width, width)
    canvas.height = Math.max(canvas.height, height)
  }
  return canvas
}
function releaseHidden(canvas: HTMLCanvasElement) {
  // Very big ones are let go, so a poster doesn't keep a huge canvas around.
  if (hiddenPool.length < 2 && canvas.width * canvas.height <= 4096 * 4096) hiddenPool.push(canvas)
}

// Draws what's on a layer (without its adjustments or opacity), in design coordinates. Hidden parts
// stay hidden.
export function drawLayerContent(ctx: CanvasRenderingContext2D, layer: Layer): void {
  if (layer.hide) {
    drawHidden(ctx, layer, layerBounds(layer), (c) => drawOwnContent(c, layer))
    return
  }
  drawOwnContent(ctx, layer)
}

// Whether parts of a layer lie over each other: an outline over its fill, a line under its arrow
// head, a pattern over its background, or words over a table's colors.
export function partsOverlap(layer: Layer): boolean {
  if (layer.kind === 'table') return true
  if (layer.kind !== 'shape') return false
  const { geometry, fill, outline } = layer
  const filled = canFill(geometry) && fill.kind !== 'none'
  if (filled && fill.kind === 'pattern' && fill.pattern.background) return true
  if (!outline || outline.width <= 0) return false
  return hasArrow(geometry) || (filled && outlinePlace(geometry, outline) !== 'outside')
}

// Everything on a layer, hidden parts too.
export function drawOwnContent(ctx: CanvasRenderingContext2D, layer: Layer): void {
  if (layer.kind === 'shape') {
    drawShape(ctx, layer)
    return
  }
  if (layer.kind === 'text') {
    drawText(ctx, layer)
    return
  }
  if (layer.kind === 'table') {
    for (const part of tableParts(layer)) drawLayerContent(ctx, part)
    return
  }
  if (!layer.box) {
    ctx.drawImage(layer.canvas, layer.x, layer.y)
    return
  }
  const m = boxMatrix(layer.box, layer.canvas.width, layer.canvas.height)
  ctx.save()
  if (layer.round) clipRound(ctx, layer.box, layer.round)
  ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f)
  // Stretched or turned pictures need smoothing. One at its own size, only slid by whole pixels or
  // flipped, draws exactly like a plain layer, so it stays just as crisp when zoomed in.
  const near = (value: number, target: number) => Math.abs(value - target) < 1e-9
  const ownSize = near(Math.abs(m.a), 1) && near(m.b, 0) && near(m.c, 0) && near(Math.abs(m.d), 1)
  if (!ownSize || !near(m.e, Math.round(m.e)) || !near(m.f, Math.round(m.f))) {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
  }
  // Shown bigger than its own pixels, it's drawn from a sharp bigger copy of them.
  drawSharp(ctx, layer.canvas, 0, 0, layer.canvas.width, layer.canvas.height)
  ctx.restore()
}

// A photo's round corners: the same roundness all round, however the photo is stretched.
export function roundPath(box: TransformBox, round: number): Path2D {
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  const path = new Path2D()
  path.roundRect(-w / 2, -h / 2, w, h, (round * Math.min(w, h)) / 2)
  return path
}

function clipRound(ctx: CanvasRenderingContext2D, box: TransformBox, round: number): void {
  ctx.translate(box.cx, box.cy)
  ctx.rotate(box.rotation)
  ctx.clip(roundPath(box, round))
  ctx.rotate(-box.rotation)
  ctx.translate(-box.cx, -box.cy)
}

// A layer's content as plain pixels on a canvas that sits straight in the design. `all` keeps the
// hidden parts too.
function toPixels(layer: Layer, all = false): { canvas: HTMLCanvasElement; x: number; y: number } {
  const rect = layerBounds(layer)
  const width = Math.max(1, Math.min(MAX_LAYER_SIDE, rect.width))
  const height = Math.max(1, Math.min(MAX_LAYER_SIDE, rect.height))
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  // The shift is undone afterwards: the canvas keeps its context, and later painting on it expects
  // a fresh one.
  ctx.save()
  ctx.translate(-rect.x, -rect.y)
  if (all) drawOwnContent(ctx, layer)
  else drawLayerContent(ctx, layer)
  ctx.restore()
  return { canvas, x: rect.x, y: rect.y }
}

// A resized or turned layer, settled into plain pixels so it can be painted on. Layers that are
// already plain come back as they are.
// Hidden parts stay hidden in the same places. Round corners become part of the pixels.
export function settleLayer(layer: PixelLayer): PixelLayer {
  if (!layer.box) return layer
  const { canvas, x, y } = toPixels(layer, true)
  return withPixels(layer, canvas, x, y)
}

// A picture with its pixels put on another canvas (a bigger one, or one trimmed to what's drawn), at
// x, y. Hidden parts stay hidden in the same places on the design.
export function withPixels(layer: PixelLayer, canvas: HTMLCanvasElement, x: number, y: number): PixelLayer {
  const { round: _, ...rest } = layer
  const next: PixelLayer = { ...rest, canvas, x, y, box: null }
  return layer.hide ? { ...next, hide: refitHide(layer.hide, layerFrame(layer), layerFrame(next)) } : next
}

// Hidden parts kept in one frame, moved into another without moving in the design: a pixel layer
// that grew, or a turned picture settled into plain pixels.
export function refitHide(hide: LayerHide, from: Affine, to: Affine): LayerHide {
  const { canvas, rect } = hide
  // Old frame to new frame.
  const map = multiplyAffine(invertAffine(to), from)
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x, y: rect.y + rect.height },
    { x: rect.x + rect.width, y: rect.y + rect.height },
  ].map((p) => applyAffine(map, p))
  const next = polygonBounds(corners)!
  // Only slid or stretched: the same picture of hidden parts fits, just placed differently.
  if (Math.abs(map.b) < 1e-9 && Math.abs(map.c) < 1e-9 && map.a > 0 && map.d > 0) return { canvas, rect: next }
  // Same detail as before, about.
  const detail = Math.sqrt((canvas.width * canvas.height) / Math.max(1e-12, rect.width * rect.height * Math.abs(map.a * map.d - map.b * map.c)))
  const width = Math.max(1, Math.min(MAX_HIDE_SIDE, Math.round(next.width * detail)))
  const height = Math.max(1, Math.min(MAX_HIDE_SIDE, Math.round(next.height * detail)))
  const out = createCanvas(width, height)
  const ctx = getContext2d(out)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  // New canvas pixels to new frame, then to old frame, then to old canvas pixels.
  const toOld = multiplyAffine(
    { a: canvas.width / rect.width, b: 0, c: 0, d: canvas.height / rect.height, e: (-rect.x * canvas.width) / rect.width, f: (-rect.y * canvas.height) / rect.height },
    multiplyAffine(invertAffine(map), { a: next.width / width, b: 0, c: 0, d: next.height / height, e: next.x, f: next.y }),
  )
  const back = invertAffine(toOld)
  ctx.setTransform(back.a, back.b, back.c, back.d, back.e, back.f)
  ctx.drawImage(canvas, 0, 0)
  return { canvas: out, rect: next }
}

// Hidden parts are kept at most this many pixels across: they're soft, so more would only fill memory.
export const MAX_HIDE_SIDE = 2048

// Shapes, text and settled copies never change in place, so each is worked out once (text again
// when a font arrives).
const pixelCopies = new WeakMap<Layer, { version: number; copy: PixelLayer }>()

// Any layer as plain pixels that sit straight in the design, for the tools that work on pixels.
// Plain pixel layers come back as they are (not copied).
export function layerPixels(layer: Layer): PixelLayer {
  if (layer.kind === 'raster' && !layer.box && !layer.hide) return layer
  const version = layerVersion(layer)
  const cached = pixelCopies.get(layer)
  if (cached && cached.version === version) return cached.copy
  const misses = sharpMisses()
  const { canvas, x, y } = toPixels(layer)
  const copy: PixelLayer = { id: layer.id, kind: 'raster', name: layer.name, visible: layer.visible, opacity: layer.opacity, locked: layer.locked, adjust: layer.adjust, canvas, x, y, box: null }
  // Drawn for the screen before its sharp copy was ready: good for now, but not kept.
  if (sharpMisses() === misses) pixelCopies.set(layer, { version, copy })
  return copy
}

// One pixel, read back to see whether something is there.
let probe: CanvasRenderingContext2D | null = null
function probeContext(): CanvasRenderingContext2D {
  if (!probe) probe = createCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  return probe
}

// True if a design point is on something visible on the layer. `slack` (design pixels) makes thin
// outlines easier to hit.
export function hitsLayer(layer: Layer, point: Point, slack = 0): boolean {
  if (layer.kind === 'text') {
    // Anywhere in the text's box, so words are easy to click even between letters.
    const { box } = layer
    const dx = point.x - box.cx
    const dy = point.y - box.cy
    const cos = Math.cos(-box.rotation)
    const sin = Math.sin(-box.rotation)
    const curved = textCurve(layer)
    // Curved text is picked by its letters, so a shape inside a ring of words can still be clicked.
    if (curved) {
      const local = { x: (dx * cos - dy * sin) * (box.width < 0 ? -1 : 1) + curved.center.x, y: (dx * sin + dy * cos) * (box.height < 0 ? -1 : 1) + curved.center.y }
      return hitsCurved(curved, local, slack + layer.style.size * 0.15)
    }
    const inBox = Math.abs(dx * cos - dy * sin) <= Math.abs(box.width) / 2 + slack && Math.abs(dx * sin + dy * cos) <= Math.abs(box.height) / 2 + slack
    if (!inBox || !layer.wrap || !layer.avoid?.length) return inBox
    // Where the text flows around a picture or shape, a click goes through to it.
    const lineHeight = textRowHeight(layer)
    const local = textLocalPoint(layer, point)
    const slot = avoidSlots(layer.avoid, Math.abs(box.width), lineHeight, layer.style.size)(Math.max(0, Math.floor(local.y / lineHeight)))
    return !!slot && local.x >= slot.x - slack && local.x <= slot.x + slot.width + slack
  }
  if (layer.kind === 'table') {
    // Anywhere in the table, so every cell is easy to click.
    const { box } = layer
    const dx = point.x - box.cx
    const dy = point.y - box.cy
    const cos = Math.cos(-box.rotation)
    const sin = Math.sin(-box.rotation)
    return Math.abs(dx * cos - dy * sin) <= Math.abs(box.width) / 2 + slack && Math.abs(dx * sin + dy * cos) <= Math.abs(box.height) / 2 + slack
  }
  const ctx = probeContext()
  if (layer.kind === 'shape') {
    const { box, geometry, fill, outline } = layer
    const local = applyAffine(invertAffine(boxMatrix({ ...box, width: Math.sign(box.width) || 1, height: Math.sign(box.height) || 1 }, 1, 1)), point)
    const w = Math.abs(box.width)
    const h = Math.abs(box.height)
    // The matrix above maps the unit square around the middle; shift back so 0, 0 is the middle.
    const x = local.x - 0.5
    const y = local.y - 0.5
    const path = shapePath(geometry, w, h, outline?.width ?? 0)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (canFill(geometry) && fill.kind !== 'none' && ctx.isPointInPath(path, x, y, fillRule(geometry))) return true
    // An outline inside or outside the shape reaches a whole width off its edge.
    const reach = outline && outlinePlace(geometry, outline) !== 'middle' ? outline.width * 2 : (outline?.width ?? 0)
    ctx.lineWidth = reach + slack * 2
    if (ctx.lineWidth > 0 && ctx.isPointInStroke(path, x, y)) return true
    return !!outline && hasArrow(geometry) && ctx.isPointInPath(arrowHeads(geometry, outline, w, h, new Path2D()), x, y)
  }
  const local = layer.box ? applyAffine(invertAffine(boxMatrix(layer.box, layer.canvas.width, layer.canvas.height)), point) : { x: point.x - layer.x, y: point.y - layer.y }
  const px = Math.floor(local.x)
  const py = Math.floor(local.y)
  if (px < 0 || py < 0 || px >= layer.canvas.width || py >= layer.canvas.height) return false
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (layer.box && layer.round) {
    const { cx, cy, rotation } = layer.box
    const dx = point.x - cx
    const dy = point.y - cy
    const cos = Math.cos(-rotation)
    const sin = Math.sin(-rotation)
    if (!ctx.isPointInPath(roundPath(layer.box, layer.round), dx * cos - dy * sin, dx * sin + dy * cos)) return false
  }
  ctx.clearRect(0, 0, 1, 1)
  ctx.drawImage(layer.canvas, px, py, 1, 1, 0, 0, 1, 1)
  return ctx.getImageData(0, 0, 1, 1).data[3] > 24
}

// The top layer under a design point that can be picked: visible and not locked.
export function layerAt(doc: EditorDocument, point: Point, slack = 0): Layer | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i]
    if (!layer.visible || layer.opacity <= 0 || layer.locked) continue
    if (hitsLayer(layer, point, slack)) return layer
  }
  return null
}
