import { fitText } from '../text/textLayer.ts'
import { nearestWeight } from '../text/fonts.ts'
import { CHART_COLORS, planChart, type ChartPart, type ChartSpec, type MeasureWords } from './charts.ts'
import { gridOutlines, outlinePaths, type BarPattern, type CodeKind } from './codes.ts'
import { isLight } from './color.ts'
import { createId } from './document.ts'
import { polygonBounds, type Rect } from './geometry.ts'
import { boxCorners } from './transform.ts'
import { groupMembers, insertLayerAboveActive } from './layers.ts'
import { cornerNode, fitPathToBox, mapPath, type ShapePath } from './path.ts'
import { parsePathData, toShapePath } from './svgImport.ts'
import type { EditorDocument, Layer, LayerGroup, Point, ShapeFill, ShapeLayer, ShapeOutline, TextLayer, TextStyle } from './types.ts'
import { t } from '../i18n/i18n.ts'

// Charts and codes are made of ordinary shapes and words kept together, so any part can be picked
// and colored. What they were made from is kept with them, so they can be opened and changed again.

export type MadeFrom = { kind: 'chart'; chart: ChartSpec } | { kind: 'code'; code: CodeKind; text: string }

export interface Made {
  from: MadeFrom
  // Where the parts reach, compared with the place they were laid out in, so making it again puts
  // everything exactly where it was.
  frame: Rect
}

type Part = ShapeLayer | TextLayer

const base = (name: string) => ({ id: createId('layer'), name: name || t('Shape'), visible: true, opacity: 1, locked: false, adjust: null })

function pathShape(name: string, paths: ShapePath[], fill: ShapeFill, outline: ShapeOutline | null = null): ShapeLayer {
  // One box around all the outlines; each keeps its place in it.
  const { box, path } = fitPathToBox({ closed: true, nodes: paths.flatMap((p) => p.nodes) })
  const into = (p: Point) => ({ x: (p.x - box.cx) / box.width, y: (p.y - box.cy) / box.height })
  const [first, ...rest] = paths.length === 1 ? [{ ...path, closed: paths[0].closed }] : paths.map((p) => mapPath(p, into))
  return { ...base(name), kind: 'shape', box, geometry: { type: 'path', corners: 0, sides: 5, arrow: false, path: first, ...(rest.length ? { parts: rest } : {}) }, fill, outline }
}

function block(name: string, type: 'rectangle' | 'ellipse', rect: Rect, color: string): ShapeLayer {
  return {
    ...base(name),
    kind: 'shape',
    box: { cx: rect.x + rect.width / 2, cy: rect.y + rect.height / 2, width: rect.width, height: rect.height, rotation: 0 },
    geometry: { type, corners: 0, sides: 5, arrow: false },
    fill: { kind: 'color', color },
    outline: null,
  }
}

function wordStyle(style: TextStyle, size: number, bold: boolean, color: string): TextStyle {
  return { font: style.font, size, weight: nearestWeight(style.font, bold ? 700 : 400), italic: false, color, align: 'center', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }
}

function words(text: string, style: TextStyle, wrap?: number): TextLayer {
  return fitText({ ...base(text), kind: 'text', box: { cx: 0, cy: 0, width: wrap || 1, height: style.size, rotation: 0 }, text, style, wrap: !!wrap })
}

function measureWith(style: TextStyle): MeasureWords {
  return (text, size, bold, wrap) => {
    const { box } = words(text, wordStyle(style, size, bold, '#000000'), wrap)
    return { width: box.width, height: box.height }
  }
}

function colorAt(colors: string[], i: number): string {
  return colors[i] ?? CHART_COLORS[i % CHART_COLORS.length]
}

function chartPart(part: ChartPart, { colors = [], own = {} }: ChartSpec, style: TextStyle): Part {
  switch (part.kind) {
    case 'bar':
      return block(part.name, 'rectangle', part, own[part.own] ?? colorAt(colors, part.color))
    case 'dot':
      return block(part.name, 'ellipse', { x: part.x - part.r, y: part.y - part.r, width: part.r * 2, height: part.r * 2 }, own[part.own ?? ''] ?? colorAt(colors, part.color))
    case 'area':
      return pathShape(part.name, parsePathData(part.d).map((o) => toShapePath(o, (p) => p)), { kind: 'color', color: colorAt(colors, part.color) })
    case 'path':
      return pathShape(part.name || t('Line'), [{ closed: false, nodes: part.points.map(cornerNode) }], { kind: 'none' }, { color: colorAt(colors, part.color), width: part.thickness, ends: 'round', corners: 'round' })
    case 'rule':
      return {
        ...pathShape(t('Line'), [{ closed: false, nodes: [cornerNode({ x: part.x1, y: part.y1 }), cornerNode({ x: part.x2, y: part.y2 })] }], { kind: 'none' }, { color: style.color, width: Math.max(0.5, style.size * 0.06) }),
        opacity: part.strong ? 0.5 : 0.18,
      }
    case 'words': {
      const color = part.on === undefined ? style.color : isLight(colorAt(colors, part.on)) ? '#1b1d23' : '#ffffff'
      const made = words(part.text, wordStyle(style, part.size, part.bold, color), part.wrap)
      const { width, height } = made.box
      const cx = part.at === 'center' ? part.x : part.at === 'left' ? part.x + width / 2 : part.x - width / 2
      return { ...made, box: { ...made.box, cx, cy: part.wrap === undefined ? part.y : part.y + height / 2 } }
    }
  }
}

// A chart's parts from back to front: lines, plain words, the bars and slices, and the words on
// them. The colored parts are near the front, so they're what the panels show when it's picked.
function orderedParts(...plan: Parameters<typeof planChart>): ChartPart[] {
  const place = (part: ChartPart) => (part.kind === 'rule' ? 0 : part.kind === 'words' ? (part.on === undefined ? 1 : 3) : 2)
  return planChart(...plan).sort((a, b) => place(a) - place(b))
}

// A chart filling a place on the page. The style gives the words their font and color.
export function chartLayers(spec: ChartSpec, rect: Rect, style: TextStyle): Part[] {
  const sized = { ...style, size: Math.min(rect.width * 0.036, rect.height * 0.05) }
  return orderedParts(spec, rect, measureWith(style)).map((part) => chartPart(part, spec, sized))
}

export const CODE_INK = '#111111'

// A QR code on its own white card: phones need the light edge to find it, whatever is behind.
export function qrLayers(grid: boolean[][], rect: Rect, ink = CODE_INK, paper = '#ffffff'): Part[] {
  const side = Math.min(rect.width, rect.height)
  const x = rect.x + (rect.width - side) / 2
  const y = rect.y + (rect.height - side) / 2
  const unit = side / (grid.length + 8)
  const paths = outlinePaths(gridOutlines(grid), (p) => ({ x: x + (p.x + 4) * unit, y: y + (p.y + 4) * unit }))
  return [block(t('White card'), 'rectangle', { x, y, width: side, height: side }, paper), pathShape(t('QR code'), paths, { kind: 'color', color: ink })]
}

// A barcode with its number below, on a white card.
export function barLayers(pattern: BarPattern, rect: Rect, style: TextStyle, ink = CODE_INK, paper = '#ffffff'): Part[] {
  const width = pattern.bars.length + 20
  const unit = Math.min(rect.width / width, rect.height / (width * 0.6))
  const w = width * unit
  const h = w * 0.6
  const x = rect.x + (rect.width - w) / 2
  const y = rect.y + (rect.height - h) / 2
  const size = h * 0.13
  const outlines = gridOutlines([pattern.bars])
  const paths = outlinePaths(outlines, (p) => ({ x: x + (p.x + 10) * unit, y: y + h * 0.09 + p.y * h * 0.68 }))
  let label = words(pattern.words, { ...wordStyle(style, size, false, ink), direction: 'ltr' })
  if (label.box.width > w * 0.9) label = words(pattern.words, { ...wordStyle(style, (size * w * 0.9) / label.box.width, false, ink), direction: 'ltr' })
  return [
    block(t('White card'), 'rectangle', { x, y, width: w, height: h }, paper),
    pathShape(t('Barcode'), paths, { kind: 'color', color: ink }),
    { ...label, box: { ...label.box, cx: x + w / 2, cy: y + h * 0.885 } },
  ]
}

// Exactly around the boxes of things: no room for thick lines, and no rounding, so nothing drifts
// however often it's made again.
function boundsOf(layers: Layer[]): Rect | null {
  return layers.reduce<Rect | null>((all, l) => {
    const b = l.box && polygonBounds(boxCorners(l.box))
    if (!b || !all) return b ?? all
    const x = Math.min(all.x, b.x)
    const y = Math.min(all.y, b.y)
    return { x, y, width: Math.max(all.x + all.width, b.x + b.width) - x, height: Math.max(all.y + all.height, b.y + b.height) - y }
  }, null)
}

function madeWith(from: MadeFrom, layers: Layer[], rect: Rect): Made {
  const b = boundsOf(layers) ?? rect
  return { from, frame: { x: (rect.x - b.x) / b.width, y: (rect.y - b.y) / b.height, width: rect.width / b.width, height: rect.height / b.height } }
}

// Where something made is now: the place it was laid out in, before it was turned about a point.
export interface MadePlace {
  rect: Rect
  turn: number
  center: Point
}

function turned<T extends Layer>(layer: T, angle: number, center: Point): T {
  if (!angle || !layer.box) return layer
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const [dx, dy] = [layer.box.cx - center.x, layer.box.cy - center.y]
  return { ...layer, box: { ...layer.box, cx: center.x + dx * cos - dy * sin, cy: center.y + dx * sin + dy * cos, rotation: layer.box.rotation + angle } }
}

export function placeOfMade(doc: EditorDocument, group: LayerGroup): MadePlace | null {
  const members = groupMembers(doc, group.id)
  const all = boundsOf(members)
  if (!all || !group.made) return null
  const center = { x: all.x + all.width / 2, y: all.y + all.height / 2 }
  // Turned as one thing, every part is turned the same.
  const angle = members[0].box?.rotation ?? 0
  const turn = members.every((l) => l.box && Math.abs(l.box.rotation - angle) < 1e-6) ? angle : 0
  const b = turn ? boundsOf(members.map((l) => turned(l, -turn, center)))! : all
  const { frame } = group.made
  return { rect: { x: b.x + frame.x * b.width, y: b.y + frame.y * b.height, width: frame.width * b.width, height: frame.height * b.height }, turn, center }
}

// The colors a chart has now, which may have been changed by hand since it was made: each set of
// bars or slice, and any one bar that was given a color of its own.
export function chartColorsNow(doc: EditorDocument, group: LayerGroup): Pick<ChartSpec, 'colors' | 'own'> {
  if (group.made?.from.kind !== 'chart') return {}
  const { chart } = group.made.from
  const before = { colors: chart.colors, own: chart.own }
  const rect = placeOfMade(doc, group)?.rect
  if (!rect) return before
  const rough: MeasureWords = (text, size) => ({ width: text.length * size * 0.5, height: size * 1.2 })
  const planned = orderedParts(chart, rect, rough).flatMap((p) => ('color' in p ? [p] : []))
  // The scale's lines are the only see-through shapes without a color inside.
  const shapes = groupMembers(doc, group.id).flatMap((l) => (l.kind === 'shape' && (l.fill.kind !== 'none' || l.opacity === 1) ? [l] : []))
  // Only when nothing was added or taken away can each part be told from the others.
  if (shapes.length !== planned.length) return before
  const shown = planned.map((part, i) => {
    const { fill, outline } = shapes[i]
    return { part, color: (fill.kind === 'color' ? fill.color : fill.kind === 'none' ? outline?.color : undefined) ?? colorAt(chart.colors ?? [], part.color) }
  })
  const colors = [...(chart.colors ?? [])]
  for (const index of new Set(planned.map((p) => p.color))) {
    const set = shown.filter(({ part }) => part.color === index).map(({ color }) => color)
    const times = (color: string) => set.filter((c) => c === color).length
    // The color most of the set has; when it's a tie, the one it had before.
    const start = colorAt(chart.colors ?? [], index)
    colors[index] = set.reduce((best, color) => (times(color) > times(best) ? color : best), set.includes(start) ? start : set[0])
  }
  const own = Object.fromEntries(shown.flatMap(({ part, color }) => ('own' in part && part.own && color !== colors[part.color] ? [[part.own, color]] : [])))
  return { colors: Array.from(colors, (color, i) => color ?? colorAt([], i)), own }
}

// The color of a chart's plain words and lines now: the first words that aren't on a colored part.
export function chartInkNow(doc: EditorDocument, group: LayerGroup): string | null {
  if (group.made?.from.kind !== 'chart') return null
  const members = groupMembers(doc, group.id)
  const rule = members.find((l) => l.kind === 'shape' && l.opacity < 1 && l.outline)
  if (rule?.kind === 'shape') return rule.outline!.color
  const { chart } = group.made.from
  const plan = orderedParts(chart, { x: 0, y: 0, width: 1000, height: 640 }, (text, size) => ({ width: text.length * size * 0.5, height: size * 1.2 })).filter((p) => p.kind === 'words')
  const texts = members.filter((l) => l.kind === 'text')
  const at = plan.length === texts.length ? plan.findIndex((p) => p.on === undefined) : -1
  return at >= 0 ? texts[at].style.color : null
}

// Puts something newly made on the page, all its parts kept together.
export function addMade(doc: EditorDocument, layers: Layer[], from: MadeFrom, rect: Rect, name: string): EditorDocument {
  const group: LayerGroup = { id: createId('group'), name, made: madeWith(from, layers, rect) }
  return layers.reduce<EditorDocument>((next, layer) => insertLayerAboveActive(next, { ...layer, group }), { ...doc, selection: null })
}

// Changes something made: its new parts take the place of the old ones.
export function changeMade(doc: EditorDocument, groupId: string, layers: Layer[], from: MadeFrom, place: MadePlace): EditorDocument {
  const old = groupMembers(doc, groupId)
  if (!old.length || !layers.length) return doc
  const group: LayerGroup = { ...old[0].group!, made: madeWith(from, layers, place.rect) }
  const first = doc.layers.indexOf(old[0])
  const rest = doc.layers.filter((l) => l.group?.id !== groupId)
  const at = doc.layers.slice(0, first).filter((l) => l.group?.id !== groupId).length
  return { ...doc, layers: [...rest.slice(0, at), ...layers.map((l) => ({ ...turned(l, place.turn, place.center), group })), ...rest.slice(at)], activeLayerId: layers[layers.length - 1].id }
}
