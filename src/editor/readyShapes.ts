import { msg } from '../i18n/i18n.ts'
import { mapPath, pathBounds, type ShapePath } from './path.ts'
import { parsePathData, toShapePath } from './svgImport.ts'
import type { ShapeGeometry } from './types.ts'

// Shapes ready to draw with the Shapes tool, besides rectangles, ovals, polygons, stars and lines.
// Each becomes an ordinary shape made of points, so it can be colored, bent and reshaped.

export interface ReadyShape {
  id: string
  name: string
  // Its outlines, in the words of an SVG path, on a square about 100 units across.
  d: string
}

export interface ReadyShapeGroup {
  id: string
  name: string
  shapes: ReadyShape[]
}

const f = (n: number) => String(Math.round(n * 1000) / 1000)

// Points around a circle, turn by turn: at(i) gives how far each one is from the middle.
function around(count: number, at: (i: number) => number, from = -Math.PI / 2): string {
  const points = Array.from({ length: count }, (_, i) => {
    const angle = from + (i * Math.PI * 2) / count
    return `${f(50 + Math.cos(angle) * at(i))} ${f(50 + Math.sin(angle) * at(i))}`
  })
  return `M${points.join('L')}Z`
}

// Round bumps all around, like a cookie or a flower.
function bumps(count: number, radius: number, deep: number): string {
  const spot = (i: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / count
    return `${f(50 + Math.cos(angle) * radius)} ${f(50 + Math.sin(angle) * radius)}`
  }
  const r = f(radius * Math.sin(Math.PI / count) * deep)
  return `M${spot(0)}${Array.from({ length: count }, (_, i) => `A${r} ${r} 0 ${deep < 1.02 ? 1 : 0} 1 ${spot((i + 1) % count)}`).join('')}Z`
}

const circle = (x: number, y: number, r: number) => `M${x} ${y - r}A${r} ${r} 0 1 1 ${x} ${y + r}A${r} ${r} 0 1 1 ${x} ${y - r}Z`

// A cog: flat teeth around a wheel with a hole in it.
function gear(teeth: number): string {
  const points: string[] = []
  for (let i = 0; i < teeth; i++) {
    for (const [turn, r] of [[-0.3, 36], [-0.17, 47], [0.17, 47], [0.3, 36]]) {
      const angle = -Math.PI / 2 + ((i + turn) * Math.PI * 2) / teeth
      points.push(`${f(50 + Math.cos(angle) * r)} ${f(50 + Math.sin(angle) * r)}`)
    }
  }
  return `M${points.join('L')}Z${circle(50, 50, 15)}`
}

const CLOUD = 'M26 80C12 80 3 70 3 58C3 47 11 39 21 37C23 22 35 12 49 12C62 12 72 20 76 31C89 31 97 41 97 55C97 69 87 80 74 80Z'

export const READY_SHAPES: ReadyShapeGroup[] = [
  {
    id: 'signs',
    name: msg('Everyday shapes'),
    shapes: [
      { id: 'heart', name: msg('Heart'), d: 'M50 90C20 68 5 50 5 31C5 17 16 8 28 8C38 8 46 13 50 22C54 13 62 8 72 8C84 8 95 17 95 31C95 50 80 68 50 90Z' },
      { id: 'check', name: msg('Check mark'), d: 'M8 52L24 36L42 54L78 14L94 30L42 88Z' },
      { id: 'cross-out', name: msg('X mark'), d: 'M22 6L50 34L78 6L94 22L66 50L94 78L78 94L50 66L22 94L6 78L34 50L6 22Z' },
      { id: 'lightning', name: msg('Lightning'), d: 'M58 4L14 56H46L38 96L86 40H54Z' },
      { id: 'moon', name: msg('Moon'), d: 'M62 6A46 46 0 1 0 94 68A38 38 0 0 1 62 6Z' },
      { id: 'cloud', name: msg('Cloud'), d: CLOUD },
      { id: 'drop', name: msg('Drop'), d: 'M50 4C50 4 84 42 84 64A34 34 0 0 1 16 64C16 42 50 4 50 4Z' },
      { id: 'leaf', name: msg('Leaf'), d: 'M10 90C2 40 36 8 92 8C94 62 62 98 10 90Z' },
      { id: 'flower', name: msg('Flower'), d: bumps(6, 34, 1) },
      { id: 'egg', name: msg('Egg'), d: 'M50 4C72 4 88 40 88 62A38 34 0 0 1 12 62C12 40 28 4 50 4Z' },
      { id: 'gear', name: msg('Gear'), d: gear(8) },
    ],
  },
  {
    id: 'talk',
    name: msg('Speech bubbles'),
    shapes: [
      { id: 'speech', name: msg('Speech bubble'), d: 'M14 8H86A10 10 0 0 1 96 18V62A10 10 0 0 1 86 72H44L24 92V72H14A10 10 0 0 1 4 62V18A10 10 0 0 1 14 8Z' },
      { id: 'speech-round', name: msg('Round speech bubble'), d: 'M50 8C77 8 97 24 97 43C97 62 77 78 50 78C45 78 40 77.5 35 76L14 92L19 69C9 62 3 53 3 43C3 24 23 8 50 8Z' },
      { id: 'thought', name: msg('Thought bubble'), d: `${CLOUD}${circle(24, 90, 7)}${circle(10, 102, 4)}` },
    ],
  },
  {
    id: 'arrows',
    name: msg('Arrows'),
    shapes: [
      { id: 'arrow', name: msg('Block arrow'), d: 'M4 34H58V14L96 50L58 86V66H4Z' },
      { id: 'arrow-both', name: msg('Two-way arrow'), d: 'M4 50L30 22V39H70V22L96 50L70 78V61H30V78Z' },
      { id: 'arrow-turn', name: msg('Turning arrow'), d: 'M10 92V46A26 26 0 0 1 36 20H62V4L94 31L62 58V42H40A10 10 0 0 0 30 52V92Z' },
      { id: 'next', name: msg('Next sign'), d: 'M10 8H52L90 50L52 92H10L48 50Z' },
      { id: 'step', name: msg('Step'), d: 'M4 20H70L96 50L70 80H4Z' },
    ],
  },
  {
    id: 'labels',
    name: msg('Badges and labels'),
    shapes: [
      { id: 'burst', name: msg('Burst'), d: around(32, (i) => (i % 2 ? 38 : 47)) },
      { id: 'seal', name: msg('Seal'), d: bumps(14, 42, 1.05) },
      { id: 'shield', name: msg('Shield'), d: 'M50 4C62 12 78 16 92 16V48C92 72 74 88 50 96C26 88 8 72 8 48V16C22 16 38 12 50 4Z' },
      { id: 'ribbon', name: msg('Ribbon'), d: 'M4 30H96L84 50L96 70H4L16 50Z' },
      { id: 'wavy', name: msg('Wavy banner'), d: 'M4 30C32 12 66 48 96 30V70C66 88 32 52 4 70Z' },
      { id: 'bookmark', name: msg('Bookmark'), d: 'M22 4H78V96L50 74L22 96Z' },
      { id: 'tag', name: msg('Price tag'), d: `M34 20H92A4 4 0 0 1 96 24V76A4 4 0 0 1 92 80H34L6 50Z${circle(30, 50, 6)}` },
      { id: 'ticket', name: msg('Ticket'), d: 'M4 24H96V40A10 10 0 0 0 96 60V76H4V60A10 10 0 0 0 4 40Z' },
    ],
  },
  {
    id: 'basic',
    name: msg('More basic shapes'),
    shapes: [
      { id: 'ring', name: msg('Ring'), d: `${circle(50, 50, 46)}${circle(50, 50, 28)}` },
      { id: 'half', name: msg('Half circle'), d: 'M4 73A46 46 0 0 1 96 73Z' },
      { id: 'quarter', name: msg('Quarter circle'), d: 'M8 92V8A84 84 0 0 1 92 92Z' },
      { id: 'pie', name: msg('Pie'), d: 'M50 50V4A46 46 0 1 1 4 50Z' },
      { id: 'arch', name: msg('Arch'), d: 'M14 96V40A36 36 0 0 1 86 40V96Z' },
      { id: 'diamond', name: msg('Diamond'), d: 'M50 4L96 50L50 96L4 50Z' },
      { id: 'right-triangle', name: msg('Corner triangle'), d: 'M8 8V92H92Z' },
      { id: 'slanted', name: msg('Slanted box'), d: 'M28 20H98L72 80H2Z' },
      { id: 'trapezoid', name: msg('Narrow top'), d: 'M24 20H76L98 80H2Z' },
      { id: 'plus', name: msg('Plus'), d: 'M36 6H64V36H94V64H64V94H36V64H6V36H36Z' },
      { id: 'frame', name: msg('Frame'), d: 'M4 4H96V96H4ZM15 15V85H85V15Z' },
    ],
  },
]

const byId = new Map(READY_SHAPES.flatMap((group) => group.shapes).map((shape) => [shape.id, shape]))

export function readyShape(id: string): ReadyShape | null {
  return byId.get(id) ?? null
}

interface Made {
  path: ShapePath
  parts: ShapePath[]
  // Its width over its height, so it can be drawn with its own proportions.
  ratio: number
}

const made = new Map<string, Made>()

function make(shape: ReadyShape): Made {
  const kept = made.get(shape.id)
  if (kept) return kept
  const paths = parsePathData(shape.d).map((outline) => toShapePath(outline, (p) => p))
  const all = paths.map((p) => pathBounds(p)!)
  const minX = Math.min(...all.map((b) => b.minX))
  const minY = Math.min(...all.map((b) => b.minY))
  const w = Math.max(...all.map((b) => b.maxX)) - minX
  const h = Math.max(...all.map((b) => b.maxY)) - minY
  // Points go from -0.5 to 0.5 across the shape's box, as shapes keep them.
  const [path, ...parts] = paths.map((p) => mapPath(p, (at) => ({ x: (at.x - minX) / w - 0.5, y: (at.y - minY) / h - 0.5 })))
  const result = { path, parts, ratio: w / h }
  made.set(shape.id, result)
  return result
}

export function readyShapeRatio(id: string): number {
  const shape = readyShape(id)
  return shape ? make(shape).ratio : 1
}

export function readyShapeGeometry(id: string): ShapeGeometry | null {
  const shape = readyShape(id)
  if (!shape) return null
  const { path, parts } = make(shape)
  return { type: 'path', corners: 0, sides: 6, arrow: false, path, ...(parts.length ? { parts } : {}) }
}
