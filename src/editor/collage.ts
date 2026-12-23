import type { Rect } from './geometry.ts'

// Ways to lay photos out as a collage: each fills the whole area, with the same space between all
// the photos. Photos are cropped to their places, the ways that keep their own shapes only a little.

interface Size {
  width: number
  height: number
}

export type CollageKind = 'rows' | 'columns' | 'big-first' | 'big-top' | 'even'

export interface CollageLayout {
  kind: CollageKind
  // Where each photo goes, in order.
  cells: Rect[]
}

interface Lines {
  // How many photos are in each line, and how thick the line is.
  counts: number[]
  thick: number[]
}

// Splits photos (by width ÷ height) into lines that fill `across`, each line as thick as keeps its
// photos' own shapes, so that all lines together come closest to filling `down`.
function justified(ratios: number[], across: number, down: number, gap: number): Lines {
  const n = ratios.length
  const thickOf = (from: number, to: number) => (across - gap * (to - from - 1)) / ratios.slice(from, to).reduce((a, b) => a + b, 0)
  let best: Lines | null = null
  let least = Infinity
  for (let lines = 1; lines <= n; lines++) {
    const ideal = (down - gap * (lines - 1)) / lines
    if (ideal <= 0) break
    // The split into this many lines that keeps them the most alike.
    const cost: number[][] = Array.from({ length: lines + 1 }, () => Array<number>(n + 1).fill(Infinity))
    const cut: number[][] = Array.from({ length: lines + 1 }, () => Array<number>(n + 1).fill(0))
    cost[0][0] = 0
    for (let line = 1; line <= lines; line++) {
      for (let to = line; to <= n; to++) {
        for (let from = line - 1; from < to; from++) {
          const thick = thickOf(from, to)
          const off = thick > 0 ? Math.abs(Math.log(thick / ideal)) * (to - from) : Infinity
          if (cost[line - 1][from] + off < cost[line][to]) {
            cost[line][to] = cost[line - 1][from] + off
            cut[line][to] = from
          }
        }
      }
    }
    if (cost[lines][n] >= least - 1e-9) continue
    least = cost[lines][n]
    const ends = [n]
    for (let line = lines; line > 0; line--) ends.unshift(cut[line][ends[0]])
    const thick = ends.slice(1).map((to, i) => thickOf(ends[i], to))
    // Stretched or squeezed a little to fill the area exactly; the photos are cropped to it.
    const k = (down - gap * (lines - 1)) / thick.reduce((a, b) => a + b, 0)
    best = { counts: ends.slice(1).map((to, i) => to - ends[i]), thick: thick.map((t) => t * k) }
  }
  return best ?? { counts: [n], thick: [down] }
}

function rowsIn(area: Rect, ratios: number[], gap: number): Rect[] {
  const { counts, thick } = justified(ratios, area.width, area.height, gap)
  const cells: Rect[] = []
  let at = 0
  let y = area.y
  counts.forEach((count, line) => {
    const here = ratios.slice(at, (at += count))
    const total = here.reduce((a, b) => a + b, 0)
    const room = area.width - gap * (count - 1)
    let x = area.x
    for (const ratio of here) {
      const width = (room * ratio) / total
      cells.push({ x, y, width, height: thick[line] })
      x += width + gap
    }
    y += thick[line] + gap
  })
  return cells
}

const turned = ({ x, y, width, height }: Rect): Rect => ({ x: y, y: x, width: height, height: width })

function columnsIn(area: Rect, ratios: number[], gap: number): Rect[] {
  return rowsIn(turned(area), ratios.map((r) => 1 / r), gap).map(turned)
}

// Rows of photos all the same size; a last row with fewer has wider ones.
function evenIn(area: Rect, count: number, gap: number): Rect[] {
  let best = { columns: 1, off: Infinity }
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns)
    const width = (area.width - gap * (columns - 1)) / columns
    const height = (area.height - gap * (rows - 1)) / rows
    if (width <= 0 || height <= 0) continue
    // Close to square, with few empty places to make up for.
    const off = Math.abs(Math.log(width / height)) + (columns * rows - count) * 0.15
    if (off < best.off - 1e-9) best = { columns, off }
  }
  const { columns } = best
  const rows = Math.ceil(count / columns)
  const height = (area.height - gap * (rows - 1)) / rows
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns)
    const inRow = row === rows - 1 ? count - row * columns : columns
    const width = (area.width - gap * (inRow - 1)) / inRow
    return { x: area.x + (i % columns) * (width + gap), y: area.y + row * (height + gap), width, height }
  })
}

// The first photo big on one side (or on top), the others beside it.
function bigIn(area: Rect, count: number, gap: number, top: boolean): Rect[] {
  const frame = top ? turned(area) : area
  const rest = count - 1
  // Many others get two lines, so none is tiny.
  const lines = rest > 4 ? 2 : 1
  const share = rest === 1 ? 0.6 : 0.66
  const big = (frame.width - gap) * share
  const thick = (frame.width - big - gap * lines) / lines
  const cells: Rect[] = [{ x: frame.x, y: frame.y, width: big, height: frame.height }]
  for (let line = 0, at = 0; line < lines; line++) {
    const inLine = line === 0 ? Math.ceil(rest / lines) : rest - at
    const tall = (frame.height - gap * (inLine - 1)) / inLine
    for (let i = 0; i < inLine; i++, at++) cells.push({ x: frame.x + big + gap + line * (thick + gap), y: frame.y + i * (tall + gap), width: thick, height: tall })
  }
  return top ? cells.map(turned) : cells
}

const alike = (a: Rect[], b: Rect[]) => a.every((r, i) => Math.abs(r.x - b[i].x) + Math.abs(r.y - b[i].y) + Math.abs(r.width - b[i].width) + Math.abs(r.height - b[i].height) < 1)

// Every way to lay these photos out in an area, leaving out ones that come out the same. `rtl`
// starts on the right.
export function collageLayouts(photos: Size[], area: Rect, gap: number, rtl = false): CollageLayout[] {
  if (photos.length < 2) return []
  // Very long or tall photos count as less so, or they'd leave slivers for the others.
  const ratios = photos.map((p) => Math.min(2.5, Math.max(0.4, p.width / p.height)))
  const n = photos.length
  const all: CollageLayout[] = [
    { kind: 'rows', cells: rowsIn(area, ratios, gap) },
    { kind: 'columns', cells: columnsIn(area, ratios, gap) },
    { kind: 'even', cells: evenIn(area, n, gap) },
    { kind: 'big-first', cells: bigIn(area, n, gap, false) },
    { kind: 'big-top', cells: bigIn(area, n, gap, true) },
  ]
  const mirrored = rtl ? all.map((l) => ({ ...l, cells: l.cells.map((c) => ({ ...c, x: 2 * area.x + area.width - c.x - c.width })) })) : all
  return mirrored.filter((l, i) => !mirrored.slice(0, i).some((other) => alike(l.cells, other.cells)))
}
