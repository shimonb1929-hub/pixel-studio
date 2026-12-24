import polygonClipping from 'polygon-clipping'
import { t } from '../i18n/i18n.ts'
import { rgbToHex } from './color.ts'
import { createId } from './document.ts'
import { flatten } from './combine.ts'
import { cornerNode, type PathNode, type ShapePath } from './path.ts'
import { shapeFromPaths } from './traceLayers.ts'
import type { LayerGroup, Point, ShapeFill, ShapeLayer, ShapeOutline } from './types.ts'

// Opening an SVG (a logo or drawing from another program) as shapes that stay sharp and can be
// recolored, moved and edited point by point, like shapes drawn here. Each filled or outlined part
// becomes one shape, kept together. The browser itself works out where everything is (with every
// transform applied) and which colors it has; the SVG is never run, only read: scripts, links,
// pictures and anything that could reach outside are taken out first.

export interface SvgShapes {
  width: number
  height: number
  shapes: ShapeLayer[]
  // The shapes are all there is to it: no words, pictures, shines or see-through edges were left out.
  whole: boolean
}

// More parts than this and the SVG opens as a picture instead: it would be too many layers.
const MAX_SHAPES = 400
// Small icons are made bigger, so they are easy to work on.
const MIN_SIDE = 1000

const DRAWN = 'path, rect, circle, ellipse, line, polyline, polygon'
const UNSAFE = 'script, foreignObject, iframe, image, use, a, animate, animateMotion, animateTransform, set, audio, video, style[media], feImage'

function number(value: string | null, fallback = 0): number {
  const n = Number.parseFloat(value ?? '')
  return Number.isFinite(n) ? n : fallback
}

// Parts that don't come along as shapes, or not quite the same.
const LEFT_OUT = 'text, image, foreignObject, use, filter, mask, clipPath, marker, pattern, linearGradient, radialGradient'

const OUTSIDE_URL = /url\(\s*["']?(?!#)/i
const withoutOutsideUrls = (css: string) => css.replace(/url\(\s*["']?(?!#)[^)]*\)/gi, 'none').replace(/@import[^;]*;?/gi, '')

// From the SVG's view box to its own size, the way the browser fits one into the other
// (preserveAspectRatio): stretched with "none", otherwise scaled evenly and lined up.
export function viewBoxMatrix(viewBox: [number, number, number, number], width: number, height: number, fit: string | null): { a: number; b: number; c: number; d: number; e: number; f: number } {
  const [vx, vy, vw, vh] = viewBox
  const [align = 'xMidYMid', meetOrSlice = 'meet'] = (fit ?? '').trim().split(/\s+/).filter(Boolean)
  if (align === 'none') return { a: width / vw, b: 0, c: 0, d: height / vh, e: (-vx * width) / vw, f: (-vy * height) / vh }
  const scale = meetOrSlice === 'slice' ? Math.max(width / vw, height / vh) : Math.min(width / vw, height / vh)
  const spare = (room: number, used: number, where: string) => (where === 'Min' ? 0 : where === 'Max' ? room - used : (room - used) / 2)
  const x = spare(width, vw * scale, align.slice(1, 4))
  const y = spare(height, vh * scale, align.slice(5, 8))
  return { a: scale, b: 0, c: 0, d: scale, e: x - vx * scale, f: y - vy * scale }
}

// The size the SVG says it is, in pixels.
function svgSize(svg: SVGSVGElement): { width: number; height: number; viewBox: [number, number, number, number] } {
  const box = (svg.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number)
  const hasBox = box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0
  const attr = (name: string) => {
    const value = svg.getAttribute(name) ?? ''
    // Percentages and other units say nothing about pixels.
    return /^\s*[\d.]+(px)?\s*$/.test(value) ? number(value) : 0
  }
  let width = attr('width') || (hasBox ? box[2] : 0)
  let height = attr('height') || (hasBox ? box[3] : 0)
  if (!width && height && hasBox) width = (height * box[2]) / box[3]
  if (!height && width && hasBox) height = (width * box[3]) / box[2]
  if (!width || !height) {
    width = 1000
    height = 1000
  }
  return { width, height, viewBox: hasBox ? (box as [number, number, number, number]) : [0, 0, width, height] }
}

// ---- Outlines out of SVG path data -----------------------------------------------------------

type Cubic = [Point, Point, Point]

export interface Outline {
  start: Point
  curves: Cubic[]
  closed: boolean
}

function line(a: Point, b: Point): Cubic {
  return [{ ...a }, { ...b }, { ...b }]
}

// An arc from the SVG's endpoint form, as cubic curves (each a quarter turn or less).
function arcCurves(from: Point, rx: number, ry: number, angle: number, large: boolean, sweep: boolean, to: Point): Cubic[] {
  if (rx === 0 || ry === 0) return [line(from, to)]
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const phi = (angle * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (from.x - to.x) / 2
  const dy = (from.y - to.y) / 2
  const x1 = cos * dx + sin * dy
  const y1 = -sin * dx + cos * dy
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
  if (grow > 1) {
    rx *= Math.sqrt(grow)
    ry *= Math.sqrt(grow)
  }
  const top = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
  const bottom = rx * rx * y1 * y1 + ry * ry * x1 * x1
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, top / bottom))
  const cx1 = (factor * rx * y1) / ry
  const cy1 = (-factor * ry * x1) / rx
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2
  const angleOf = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const start = angleOf(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
  let span = angleOf((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
  if (!sweep && span > 0) span -= 2 * Math.PI
  if (sweep && span < 0) span += 2 * Math.PI
  const pieces = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-9))
  const step = span / pieces
  const k = (4 / 3) * Math.tan(step / 4)
  const at = (theta: number) => ({ x: cx + rx * Math.cos(theta) * cos - ry * Math.sin(theta) * sin, y: cy + rx * Math.cos(theta) * sin + ry * Math.sin(theta) * cos })
  const slope = (theta: number) => ({ x: -rx * Math.sin(theta) * cos - ry * Math.cos(theta) * sin, y: -rx * Math.sin(theta) * sin + ry * Math.cos(theta) * cos })
  const curves: Cubic[] = []
  for (let i = 0; i < pieces; i++) {
    const a = start + i * step
    const b = a + step
    const p0 = at(a)
    const p3 = i === pieces - 1 ? { ...to } : at(b)
    const d0 = slope(a)
    const d3 = slope(b)
    curves.push([
      { x: p0.x + k * d0.x, y: p0.y + k * d0.y },
      { x: p3.x - k * d3.x, y: p3.y - k * d3.y },
      p3,
    ])
  }
  return curves
}

const NUMBER = String.raw`([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)`
// The seven numbers of an arc. Its fourth and fifth are always one digit, 0 or 1, and icons often write
// them against what comes next: "a2 2 0 012 2".
const ARC = new RegExp([NUMBER, NUMBER, NUMBER, '([01])', '([01])', NUMBER, NUMBER].join(String.raw`[\s,]*`), 'g')

// Reads SVG path data (M, L, H, V, C, S, Q, T, A, Z, and their small-letter relative forms).
export function parsePathData(d: string): Outline[] {
  const spaced = d.replace(/[aA](?:[^a-zA-Z]|[eE](?=[-+\d]))*/g, (arcs) => arcs.replace(ARC, ' $1 $2 $3 $4 $5 $6 $7 '))
  const tokens = spaced.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []
  const outlines: Outline[] = []
  let current = null as Outline | null
  let at: Point = { x: 0, y: 0 }
  let lastControl: Point | null = null
  let lastQuad: Point | null = null
  let command = ''
  let i = 0
  const next = () => Number(tokens[i++])
  const hasNumber = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i])
  const begin = (p: Point) => {
    current = { start: { ...p }, curves: [], closed: false }
    outlines.push(current)
  }
  const add = (curve: Cubic) => {
    if (!current) begin(at)
    current!.curves.push(curve)
  }
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) command = tokens[i++]
    else if (!command) break
    const rel = command === command.toLowerCase()
    const ox = rel ? at.x : 0
    const oy = rel ? at.y : 0
    const c = command.toUpperCase()
    if (c === 'Z') {
      if (current) {
        current.closed = true
        at = { ...current.start }
      }
      current = null
      lastControl = lastQuad = null
      continue
    }
    if (!hasNumber()) break
    if (c === 'M') {
      at = { x: ox + next(), y: oy + next() }
      begin(at)
      // More pairs after a move are lines.
      command = rel ? 'l' : 'L'
      lastControl = lastQuad = null
    } else if (c === 'L') {
      const p = { x: ox + next(), y: oy + next() }
      add(line(at, p))
      at = p
      lastControl = lastQuad = null
    } else if (c === 'H') {
      const p = { x: (rel ? at.x : 0) + next(), y: at.y }
      add(line(at, p))
      at = p
      lastControl = lastQuad = null
    } else if (c === 'V') {
      const p = { x: at.x, y: (rel ? at.y : 0) + next() }
      add(line(at, p))
      at = p
      lastControl = lastQuad = null
    } else if (c === 'C' || c === 'S') {
      const c1: Point = c === 'C' ? { x: ox + next(), y: oy + next() } : lastControl ? { x: 2 * at.x - lastControl.x, y: 2 * at.y - lastControl.y } : { ...at }
      const c2 = { x: ox + next(), y: oy + next() }
      const p = { x: ox + next(), y: oy + next() }
      add([c1, c2, p])
      lastControl = c2
      lastQuad = null
      at = p
    } else if (c === 'Q' || c === 'T') {
      const q: Point = c === 'Q' ? { x: ox + next(), y: oy + next() } : lastQuad ? { x: 2 * at.x - lastQuad.x, y: 2 * at.y - lastQuad.y } : { ...at }
      const p = { x: ox + next(), y: oy + next() }
      add([
        { x: at.x + (2 / 3) * (q.x - at.x), y: at.y + (2 / 3) * (q.y - at.y) },
        { x: p.x + (2 / 3) * (q.x - p.x), y: p.y + (2 / 3) * (q.y - p.y) },
        p,
      ])
      lastQuad = q
      lastControl = null
      at = p
    } else if (c === 'A') {
      const rx = next()
      const ry = next()
      const angle = next()
      const large = next() !== 0
      const sweep = next() !== 0
      const p = { x: ox + next(), y: oy + next() }
      for (const curve of arcCurves(at, rx, ry, angle, large, sweep, p)) add(curve)
      at = p
      lastControl = lastQuad = null
    } else break
  }
  return outlines.filter((o) => o.curves.length > 0)
}

const KAPPA = 0.5522847498

function ellipseOutline(cx: number, cy: number, rx: number, ry: number): Outline {
  const kx = rx * KAPPA
  const ky = ry * KAPPA
  return {
    start: { x: cx + rx, y: cy },
    closed: true,
    curves: [
      [{ x: cx + rx, y: cy + ky }, { x: cx + kx, y: cy + ry }, { x: cx, y: cy + ry }],
      [{ x: cx - kx, y: cy + ry }, { x: cx - rx, y: cy + ky }, { x: cx - rx, y: cy }],
      [{ x: cx - rx, y: cy - ky }, { x: cx - kx, y: cy - ry }, { x: cx, y: cy - ry }],
      [{ x: cx + kx, y: cy - ry }, { x: cx + rx, y: cy - ky }, { x: cx + rx, y: cy }],
    ],
  }
}

function pointsOutline(points: string | null, closed: boolean): Outline[] {
  const values = (points ?? '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite)
  const list: Point[] = []
  for (let i = 0; i + 1 < values.length; i += 2) list.push({ x: values[i], y: values[i + 1] })
  if (list.length < 2) return []
  return [{ start: list[0], closed, curves: list.slice(1).map((p, i) => line(list[i], p)) }]
}

// The outlines of one drawn element, in its own units.
function outlinesOf(el: Element): Outline[] {
  return outlinesOfPart(el.tagName, (name) => el.getAttribute(name))
}

// The same from a part's kind and its settings, with no page needed.
export function outlinesOfPart(tag: string, get: (name: string) => string | null): Outline[] {
  const a = (name: string) => number(get(name))
  switch (tag.toLowerCase()) {
    case 'path':
      return parsePathData(get('d') ?? '')
    case 'rect': {
      const x = a('x')
      const y = a('y')
      const w = a('width')
      const h = a('height')
      if (w <= 0 || h <= 0) return []
      let rx = get('rx') !== null ? a('rx') : get('ry') !== null ? a('ry') : 0
      let ry = get('ry') !== null ? a('ry') : rx
      rx = Math.min(rx, w / 2)
      ry = Math.min(ry, h / 2)
      if (rx <= 0 || ry <= 0) {
        const corners = [
          { x: x + w, y },
          { x: x + w, y: y + h },
          { x, y: y + h },
          { x, y },
        ]
        return [{ start: { x, y }, closed: true, curves: corners.map((p, i) => line(i === 0 ? { x, y } : corners[i - 1], p)) }]
      }
      const kx = rx * KAPPA
      const ky = ry * KAPPA
      const r = x + w
      const b = y + h
      return [
        {
          start: { x: x + rx, y },
          closed: true,
          curves: [
            line({ x: x + rx, y }, { x: r - rx, y }),
            [{ x: r - rx + kx, y }, { x: r, y: y + ry - ky }, { x: r, y: y + ry }],
            line({ x: r, y: y + ry }, { x: r, y: b - ry }),
            [{ x: r, y: b - ry + ky }, { x: r - rx + kx, y: b }, { x: r - rx, y: b }],
            line({ x: r - rx, y: b }, { x: x + rx, y: b }),
            [{ x: x + rx - kx, y: b }, { x, y: b - ry + ky }, { x, y: b - ry }],
            line({ x, y: b - ry }, { x, y: y + ry }),
            [{ x, y: y + ry - ky }, { x: x + rx - kx, y }, { x: x + rx, y }],
          ],
        },
      ]
    }
    case 'circle':
      return a('r') > 0 ? [ellipseOutline(a('cx'), a('cy'), a('r'), a('r'))] : []
    case 'ellipse':
      return a('rx') > 0 && a('ry') > 0 ? [ellipseOutline(a('cx'), a('cy'), a('rx'), a('ry'))] : []
    case 'line':
      return [{ start: { x: a('x1'), y: a('y1') }, closed: false, curves: [line({ x: a('x1'), y: a('y1') }, { x: a('x2'), y: a('y2') })] }]
    case 'polyline':
      return pointsOutline(get('points'), false)
    case 'polygon':
      return pointsOutline(get('points'), true)
    default:
      return []
  }
}

// An outline as the points of a shape, moved by `place`.
export function toShapePath(outline: Outline, place: (p: Point) => Point): ShapePath {
  const nodes: PathNode[] = [cornerNode(place(outline.start))]
  for (const [c1, c2, p] of outline.curves) {
    nodes[nodes.length - 1].out = place(c1)
    const node = cornerNode(place(p))
    node.in = place(c2)
    nodes.push(node)
  }
  // A closed outline that ends where it started: the last point is the first one.
  if (outline.closed && nodes.length > 1) {
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) {
      first.in = last.in
      nodes.pop()
    }
  }
  return { nodes, closed: outline.closed }
}

// Which way round a ring of points goes, and how big it is (below 0 the other way round).
function turning(ring: Pair[]): number {
  return ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]
    return sum + x * ny - nx * y
  }, 0)
}

type Pair = [number, number]

function isInside([x, y]: Pair, ring: Pair[]): boolean {
  let inside = false
  ring.forEach(([xi, yi], i) => {
    const [xj, yj] = ring[(i + 1) % ring.length]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  })
  return inside
}

function overlap(a: Pair[], b: Pair[]): boolean {
  try {
    return polygonClipping.intersection([a], [b]).length > 0
  } catch {
    // Rarely, edges that line up exactly trip it up.
    return false
  }
}

// Shapes here are holes where an even number of their outlines go around, but SVG usually says that
// outlines going the same way round lie over each other. Those become shapes of their own, so no
// hole shows where they overlap. Outlines going the other way round stay holes in the one around them.
export function solidParts(paths: ShapePath[]): ShapePath[][] {
  if (paths.length < 2) return [paths]
  const rings = paths.map((path) => {
    const ring = flatten(path)
    const area = turning(ring)
    const [xs, ys] = [ring.map((p) => p[0]), ring.map((p) => p[1])]
    return { path, ring, area: Math.abs(area), way: Math.sign(area), left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
  })
  type Part = (typeof rings)[number] & { around: number; group: Part[] }
  const placed: Part[] = []
  const groups: Part[][] = []
  // The biggest first, so what is around an outline is placed before it.
  for (const ring of [...rings].sort((a, b) => b.area - a.area)) {
    const near = placed.filter((o) => o.left < ring.right && o.right > ring.left && o.top < ring.bottom && o.bottom > ring.top)
    // The smallest one it is in, and how often the outlines there go around it.
    const parent = near.filter((o) => isInside(ring.ring[0], o.ring)).at(-1)
    const around = (parent?.around ?? 0) + ring.way
    const hole = !!parent && parent.around !== 0 && around === 0
    const island = !!parent && parent.around === 0
    const covers = (o: Part) => o.way === ring.way && overlap(o.ring, ring.ring)
    const group = hole || island ? parent.group : (groups.find((g) => !g.some((o) => near.includes(o) && covers(o))) ?? [])
    const part: Part = { ...ring, around, group }
    if (group.length === 0) groups.push(group)
    group.push(part)
    placed.push(part)
  }
  // In the order they were drawn.
  return groups.map((group) => paths.filter((path) => group.some((part) => part.path === path)))
}

// ---- Colors ------------------------------------------------------------------------------------

// A color the browser worked out ("rgb(1, 2, 3)" or "rgba(…)") as a color code and how solid it is.
function readColor(css: string): { color: string; alpha: number } | null {
  const match = css.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/)
  if (!match) return null
  const alpha = match[4] === undefined ? 1 : match[4].endsWith('%') ? Number.parseFloat(match[4]) / 100 : Number(match[4])
  return { color: rgbToHex({ r: Math.round(Number(match[1])), g: Math.round(Number(match[2])), b: Math.round(Number(match[3])) }), alpha }
}

// A fill from a gradient or pattern: its first color, so the shape still shows.
function referencedColor(svg: SVGSVGElement, css: string): { color: string; alpha: number } | null {
  const id = css.match(/url\(\s*["']?#([^"')]+)["']?\s*\)/)?.[1]
  const stop = id ? svg.querySelector(`[id="${CSS.escape(id)}"] stop`) : null
  if (!stop) return null
  const style = getComputedStyle(stop)
  const color = readColor(style.stopColor)
  return color ? { color: color.color, alpha: color.alpha * number(style.stopOpacity, 1) } : null
}

function paintOf(svg: SVGSVGElement, css: string): { color: string; alpha: number } | null {
  if (!css || css === 'none') return null
  return css.startsWith('url(') ? referencedColor(svg, css) : readColor(css)
}

const ENDS: Record<string, ShapeOutline['ends']> = { butt: 'flat', square: 'square' }
const CORNERS: Record<string, ShapeOutline['corners']> = { miter: 'sharp', 'miter-clip': 'sharp', arcs: 'sharp', bevel: 'cut' }

// The outline of a part, with its ends, corners and dashes. `grow` is how much bigger than in the SVG it
// is here. `exact` is false when its dashes are longer or shorter than the ones shapes here can have.
function readOutline(style: CSSStyleDeclaration, color: string, grow: number): { outline: ShapeOutline; exact: boolean } {
  const width = number(style.strokeWidth, 1)
  const outline: ShapeOutline = { color, width: width * grow }
  const [ends, corners] = [ENDS[style.strokeLinecap], CORNERS[style.strokeLinejoin]]
  if (corners) outline.corners = corners
  const dashes = (style.strokeDasharray.match(/[\d.]+/g) ?? []).map(Number)
  if (dashes.some((d) => d > 0)) {
    const dotted = dashes[0] === 0 && !ends
    outline.dash = dotted ? 'dotted' : 'dashed'
    if (!dotted) outline.ends = ends ?? 'round'
    const wanted = dotted ? [0, 2] : [3, 2]
    return { outline, exact: dashes.length === 2 && dashes.every((d, i) => Math.abs(d / width - wanted[i]) < 0.05) }
  }
  if (ends) outline.ends = ends
  return { outline, exact: true }
}

// ---- Putting it together -----------------------------------------------------------------------

export async function svgToShapes(text: string, group: LayerGroup): Promise<SvgShapes | null> {
  const parsed = new DOMParser().parseFromString(text, 'image/svg+xml')
  const source = parsed.documentElement
  if (source.tagName.toLowerCase() !== 'svg' || parsed.querySelector('parsererror')) return null
  let whole = !source.querySelector(LEFT_OUT)
  for (const el of [...source.querySelectorAll(UNSAFE)]) el.remove()
  for (const el of [source, ...source.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on') || ((name === 'href' || name === 'xlink:href') && !attr.value.startsWith('#'))) el.removeAttribute(attr.name)
      // Inline styles and paints may name things inside the SVG (url(#shine)), never load anything.
      else if (OUTSIDE_URL.test(attr.value)) {
        if (name === 'style') attr.value = withoutOutsideUrls(attr.value)
        else el.removeAttribute(attr.name)
      }
    }
  }
  // Styles may only name things inside the SVG, never load anything.
  for (const style of [...source.querySelectorAll('style')]) style.textContent = withoutOutsideUrls((style.textContent ?? '').replace(/@import[^;]*;?/gi, ''))

  const svg = document.importNode(source, true) as unknown as SVGSVGElement
  const size = svgSize(svg)
  const grow = Math.max(1, MIN_SIDE / Math.max(size.width, size.height))
  const width = Math.round(size.width * grow)
  const height = Math.round(size.height * grow)
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', size.viewBox.join(' '))
  const holder = document.createElement('div')
  holder.setAttribute('aria-hidden', 'true')
  holder.style.cssText = 'position:fixed;left:-100000px;top:0;width:0;height:0;overflow:hidden;pointer-events:none;'
  holder.appendChild(svg)
  document.body.appendChild(holder)
  try {
    const drawn = [...svg.querySelectorAll(DRAWN)].filter((el) => !el.closest('defs, clipPath, mask, marker, pattern, symbol'))
    if (drawn.length === 0 || drawn.length > MAX_SHAPES) return null
    const root = svg.getScreenCTM()
    const fit = viewBoxMatrix(size.viewBox, width, height, svg.getAttribute('preserveAspectRatio'))
    const fitted = new DOMMatrix([fit.a, fit.b, fit.c, fit.d, fit.e, fit.f])
    const shapes: ShapeLayer[] = []
    for (const el of drawn as SVGGraphicsElement[]) {
      const style = getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden') continue
      const screen = el.getScreenCTM()
      if (!screen || !root) continue
      // From the part's own units to the SVG's view box, and from there to the design's pixels.
      const m = fitted.multiply(root.inverse().multiply(screen))
      const place = (p: Point) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f })
      const outlines = outlinesOf(el)
      if (outlines.length === 0) continue
      let opacity = 1
      for (let node: Element | null = el; node && node !== svg; node = node.parentElement) opacity *= number(getComputedStyle(node).opacity, 1)
      const fillPaint = paintOf(svg, style.fill)
      const fillAlpha = (fillPaint?.alpha ?? 1) * number(style.fillOpacity, 1)
      const strokePaint = paintOf(svg, style.stroke)
      const strokeAlpha = (strokePaint?.alpha ?? 1) * number(style.strokeOpacity, 1)
      const scale = style.vectorEffect === 'non-scaling-stroke' ? grow : Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))
      const read = strokePaint && strokeAlpha > 0 && number(style.strokeWidth, 1) > 0 ? readOutline(style, strokePaint.color, scale) : null
      if (read && !read.exact) whole = false
      const outline = read?.outline ?? null
      const filled = !!fillPaint && fillAlpha > 0 && el.tagName.toLowerCase() !== 'line'
      if (!filled && !outline) continue
      const add = (paths: ShapePath[], look: { fill: ShapeFill; outline: ShapeOutline | null }, alpha: number) => {
        const { box, path, parts } = shapeFromPaths(paths, 0)
        shapes.push({
          id: createId('layer'),
          kind: 'shape',
          name: t('Part {n}', { n: shapes.length + 1 }),
          visible: true,
          // How see-through the fill or outline is comes along as how solid the whole shape is.
          opacity: Math.max(0, Math.min(1, opacity * alpha)),
          locked: false,
          adjust: null,
          group,
          box,
          geometry: { type: 'path', corners: 0, sides: 5, arrow: false, path, ...(parts.length ? { parts } : {}) },
          ...look,
        })
      }
      const drawnPaths = outlines.map((o) => toShapePath(o, place))
      if (!filled) {
        add(drawnPaths, { fill: { kind: 'none' }, outline }, strokeAlpha)
        continue
      }
      // Filled parts are closed, as SVG fills them.
      const fill: ShapeFill = { kind: 'color', color: fillPaint.color }
      const closed = outlines.map((o) => toShapePath({ ...o, closed: true }, place))
      const solids = style.fillRule === 'evenodd' ? [closed] : solidParts(closed)
      // The outline goes with the fill when it goes around the same edge and is just as solid.
      const together = solids.length === 1 && outlines.every((o) => o.closed) && Math.abs(strokeAlpha - fillAlpha) < 0.01
      for (const solid of solids) add(solid, { fill, outline: together ? outline : null }, fillAlpha)
      if (outline && !together) add(drawnPaths, { fill: { kind: 'none' }, outline }, strokeAlpha)
    }
    if (shapes.length === 0) return null
    // One part alone isn't kept together with anything.
    if (shapes.length === 1) delete shapes[0].group
    return { width, height, shapes, whole }
  } finally {
    holder.remove()
  }
}

export function isSvg(file: File): boolean {
  return file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)
}

// The code of an SVG copied as words, as design programs and logo sites give it.
export function isSvgCode(text: string): boolean {
  return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(text) && /<\/svg>\s*$/i.test(text)
}

// The shapes made to fit in a space, with their middle at a point.
export function placeShapes({ width, height, shapes }: SvgShapes, space: { width: number; height: number }, at: Point): ShapeLayer[] {
  const scale = Math.min(space.width / width, space.height / height)
  return shapes.map((shape) => ({
    ...shape,
    box: { ...shape.box, cx: at.x + (shape.box.cx - width / 2) * scale, cy: at.y + (shape.box.cy - height / 2) * scale, width: shape.box.width * scale, height: shape.box.height * scale },
    outline: shape.outline && { ...shape.outline, width: shape.outline.width * scale },
  }))
}
