import { fontsVersion, nearestWeight } from '../text/fonts.ts'
import type { TextAlign } from '../text/layout.ts'
import { fitText } from '../text/textLayer.ts'
import { createId } from './document.ts'
import { contrastRatio, readableOn } from './readable.ts'
import { boxPoint, type TransformBox } from './transform.ts'
import type { Layer, Point, ShapeLayer, TableJoin, TableLayer, TextLayer, TextStyle } from './types.ts'

// Tables, for menus, price lists, timetables and schedules. A table is one object: picked, moved,
// resized and turned like any other. It keeps the words of each cell and how wide each column is;
// the rows are as tall as their words need, or taller when asked. For drawing and downloading, it's made of plain
// parts (colored rows, lines and a text for each cell), so it looks the same everywhere. With
// columns right to left, the first column is on the right, as Hebrew and Yiddish tables are read.

export const MAX_TABLE_ROWS = 200
export const MAX_TABLE_COLUMNS = 30
// The colors a heading row and stripes start with: soft, so the words stay easy to read.
export const TABLE_HEADING = '#eef2ff'
export const TABLE_STRIPES = '#f4f5f7'

// A rectangle in the table's own space: from its top-left corner, unturned and unflipped.
interface Area {
  x: number
  y: number
  width: number
  height: number
}

export interface TableShape {
  // Each column's left edge and width, by column (the first column is on the right when columns
  // read right to left).
  columns: { x: number; width: number }[]
  rows: { y: number; height: number }[]
  width: number
  height: number
  // Each cell's words, laid out in its own space (before being placed in the design).
  cells: TextLayer[][]
}

// The joined cell a cell is part of, or just the cell itself.
export function cellSpan(table: TableLayer, row: number, column: number): TableJoin {
  return (
    table.joined?.find((j) => row >= j.row && row < j.row + j.rows && column >= j.column && column < j.column + j.columns) ?? { row, column, rows: 1, columns: 1 }
  )
}

// What's under a cell's words: its own color, or its row's.
function cellBackground(table: TableLayer, row: number, column: number): string | null {
  const own = table.cellColors?.[row]?.[column]
  if (own) return own
  if (row === 0 && table.header) return table.header
  const first = table.header !== null ? 1 : 0
  return table.stripes && row >= first && (row - first) % 2 === 1 ? table.stripes : table.background
}

function lineHeightOf(style: TextStyle): number {
  return style.size * style.lineHeight
}

// How the words in a cell look: the heading row is bold.
function cellStyle(table: TableLayer, row: number, column: number): TextStyle {
  const align = table.align[column] ?? 'auto'
  const own = table.cellColors?.[row]?.[column]
  // Words that would get lost on a cell's own color turn light or dark, so they still read.
  const color = own && contrastRatio(table.style.color, own) < 3 ? readableOn(own) : table.style.color
  const style = { ...table.style, color, ...(align === 'auto' ? {} : { align }) }
  if (row === 0 && table.header !== null) return { ...style, weight: nearestWeight(style.font, Math.max(style.weight, 700)) }
  return style
}

// The words of one cell, laid out to its column's width, in its own space.
function cellText(table: TableLayer, row: number, column: number, width: number): TextLayer {
  const style = cellStyle(table, row, column)
  const text = table.cells[row]?.[column] ?? ''
  return fitText({
    id: `${table.id}:${row}:${column}`,
    kind: 'text',
    name: text,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: 0, cy: 0, width: Math.max(1, width), height: lineHeightOf(style), rotation: 0 },
    text,
    style,
    wrap: true,
  })
}

const shapes = new WeakMap<TableLayer, { version: number; shape: TableShape }>()

// Where every column, row and cell goes. Worked out again only when the table or a font changes.
export function tableShape(table: TableLayer): TableShape {
  const version = fontsVersion()
  const cached = shapes.get(table)
  if (cached && cached.version === version) return cached.shape
  const pad = table.padding
  const width = table.columnWidths.reduce((sum, w) => sum + w, 0)
  let x = table.rtl ? width : 0
  const columns = table.columnWidths.map((w) => {
    if (table.rtl) x -= w
    const column = { x, width: w }
    if (!table.rtl) x += w
    return column
  })
  const spanWidth = (r: number, c: number) => {
    const span = cellSpan(table, r, c)
    if (span.row !== r || span.column !== c) return columns[c].width
    return columns.slice(c, c + span.columns).reduce((sum, column) => sum + column.width, 0)
  }
  const cells = table.cells.map((row, r) => row.map((_, c) => cellText(table, r, c, spanWidth(r, c) - 2 * pad)))
  const tallest = cells.map((row, r) =>
    Math.max(
      r === 0 && table.header !== null ? 0 : (table.rowHeight ?? 0),
      Math.max(lineHeightOf(table.style), ...row.map((cell, c) => (table.joined?.length && cellSpan(table, r, c).rows > 1 ? 0 : Math.abs(cell.box.height)))) + 2 * pad,
    ),
  )
  // Words that need more room than all the rows they're joined over make the last of those taller.
  for (const join of [...(table.joined ?? [])].sort((a, b) => a.row + a.rows - b.row - b.rows)) {
    const last = join.row + join.rows - 1
    const have = tallest.slice(join.row, last + 1).reduce((sum, height) => sum + height, 0)
    tallest[last] += Math.max(0, Math.abs(cells[join.row][join.column].box.height) + 2 * pad - have)
  }
  let y = 0
  const rows = tallest.map((height) => {
    const placed = { y, height }
    y += height
    return placed
  })
  const shape = { columns, rows, width, height: y, cells }
  shapes.set(table, { version, shape })
  return shape
}

// A rectangle of the table as a box in the design, turned and flipped with it.
function placeArea(table: TableLayer, area: Area): TransformBox {
  const { box } = table
  const w = Math.abs(box.width)
  const h = Math.abs(box.height)
  let x = area.x + area.width / 2 - w / 2
  let y = area.y + area.height / 2 - h / 2
  if (box.width < 0) x = -x
  if (box.height < 0) y = -y
  const cos = Math.cos(box.rotation)
  const sin = Math.sin(box.rotation)
  return {
    cx: box.cx + x * cos - y * sin,
    cy: box.cy + x * sin + y * cos,
    width: (box.width < 0 ? -1 : 1) * area.width,
    height: (box.height < 0 ? -1 : 1) * area.height,
    rotation: box.rotation,
  }
}

function block(table: TableLayer, id: string, area: Area, color: string): ShapeLayer {
  return {
    id: `${table.id}:${id}`,
    kind: 'shape',
    name: id,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: placeArea(table, area),
    geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
    fill: { kind: 'color', color },
    outline: null,
  }
}

// The place of a cell in the table's own space, with all the cells joined to it.
function cellArea(table: TableLayer, row: number, column: number, shape: TableShape): Area {
  const span = cellSpan(table, row, column)
  const across = shape.columns.slice(span.column, span.column + span.columns)
  const down = shape.rows.slice(span.row, span.row + span.rows)
  return {
    x: Math.min(...across.map((c) => c.x)),
    y: down[0].y,
    width: across.reduce((sum, c) => sum + c.width, 0),
    height: down.reduce((sum, r) => sum + r.height, 0),
  }
}

// One cell's words placed in the design: in the middle of its row (or at its top or bottom), inside
// the space kept around. A heading is always in the middle.
export function placedCell(table: TableLayer, row: number, column: number, shape = tableShape(table)): TextLayer {
  const cell = shape.cells[row][column]
  const pad = table.padding
  const room = cellArea(table, row, column, shape)
  const height = Math.abs(cell.box.height)
  const place = row === 0 && table.header !== null ? undefined : table.place
  const y = place === 'top' ? room.y + pad : place === 'bottom' ? room.y + room.height - pad - height : room.y + (room.height - height) / 2
  const area = { x: room.x + pad, y, width: Math.max(1, room.width - 2 * pad), height }
  return { ...cell, box: placeArea(table, area) }
}

// The stretches of 0 … count - 1 where something holds, each as [first, after the last].
function runs(count: number, holds: (i: number) => boolean): [number, number][] {
  const found: [number, number][] = []
  for (let i = 0; i < count; i++) {
    if (!holds(i)) continue
    const last = found[found.length - 1]
    if (last?.[1] === i) last[1] = i + 1
    else found.push([i, i + 1])
  }
  return found
}

const allParts = new WeakMap<TableLayer, { version: number; parts: Layer[] }>()

// The table as plain parts, bottom first: its color, the heading row's and every other row's
// colors, the lines, and the words of each cell.
export function tableParts(table: TableLayer): Layer[] {
  const version = fontsVersion()
  const cached = allParts.get(table)
  if (cached && cached.version === version) return cached.parts
  const shape = tableShape(table)
  const { width, height } = shape
  const parts: Layer[] = []
  if (table.background) parts.push(block(table, 'background', { x: 0, y: 0, width, height }, table.background))
  const first = table.header !== null ? 1 : 0
  shape.rows.forEach((row, r) => {
    if (r === 0 && table.header) parts.push(block(table, 'heading', { x: 0, y: row.y, width, height: row.height }, table.header))
    else if (table.stripes && r >= first && (r - first) % 2 === 1) parts.push(block(table, `stripe-${r}`, { x: 0, y: row.y, width, height: row.height }, table.stripes))
  })
  // Joined cells have one color all over, and single cells may have their own.
  table.cells.forEach((row, r) =>
    row.forEach((_, c) => {
      const own = table.cellColors?.[r]?.[c]
      const span = cellSpan(table, r, c)
      if (span.row !== r || span.column !== c || (!own && span.rows === 1)) return
      const color = own ?? cellBackground(table, r, c)
      if (color) parts.push(block(table, `cell-${r}-${c}`, cellArea(table, r, c, shape), color))
    }),
  )
  const { lines } = table
  if (lines.kind !== 'none' && lines.width > 0) {
    const lw = lines.width
    shape.rows.forEach((row, r) => {
      if (r === 0) return
      // The line stops where cells are joined across it.
      for (const [from, to] of runs(shape.columns.length, (c) => cellSpan(table, r, c).row === r)) {
        const run = shape.columns.slice(from, to)
        const x = Math.min(...run.map((c) => c.x))
        parts.push(block(table, `row-line-${r}${from ? `-${from}` : ''}`, { x, y: row.y - lw / 2, width: run.reduce((sum, c) => sum + c.width, 0), height: lw }, lines.color))
      }
    })
    if (lines.kind === 'all') {
      shape.columns.forEach((column, c) => {
        // The line between this column and the next one, on whichever side that is.
        if (c === shape.columns.length - 1) return
        const edge = table.rtl ? column.x : column.x + column.width
        for (const [from, to] of runs(shape.rows.length, (r) => cellSpan(table, r, c + 1).column === c + 1)) {
          const y = shape.rows[from].y
          parts.push(block(table, `column-line-${c}${from ? `-${from}` : ''}`, { x: edge - lw / 2, y, width: lw, height: shape.rows[to - 1].y + shape.rows[to - 1].height - y }, lines.color))
        }
      })
      parts.push(
        block(table, 'top', { x: -lw / 2, y: -lw / 2, width: width + lw, height: lw }, lines.color),
        block(table, 'bottom', { x: -lw / 2, y: height - lw / 2, width: width + lw, height: lw }, lines.color),
        block(table, 'left', { x: -lw / 2, y: -lw / 2, width: lw, height: height + lw }, lines.color),
        block(table, 'right', { x: width - lw / 2, y: -lw / 2, width: lw, height: height + lw }, lines.color),
      )
    }
  }
  shape.cells.forEach((row, r) =>
    row.forEach((cell, c) => {
      const hidden = table.hiddenCell?.row === r && table.hiddenCell.column === c
      if (cell.text && !hidden) parts.push(placedCell(table, r, c, shape))
    }),
  )
  allParts.set(table, { version, parts })
  return parts
}

// The words of every cell, placed in the design, for downloads that keep text as text.
export function tableTexts(table: TableLayer): TextLayer[] {
  return tableParts(table).filter((part): part is TextLayer => part.kind === 'text')
}

// A box of a new size whose top stays where it was, at the side columns start from.
function keepTop(box: TransformBox, width: number, height: number, side: -1 | 0 | 1): TransformBox {
  const anchor = boxPoint(box, side, -1)
  const next = { ...box, width: Math.sign(box.width || 1) * width, height: Math.sign(box.height || 1) * height }
  const moved = boxPoint(next, side, -1)
  return { ...next, cx: next.cx + anchor.x - moved.x, cy: next.cy + anchor.y - moved.y }
}

// The table with its box fitted to its columns and rows. The same table when it already fits.
export function fitTable(table: TableLayer): TableLayer {
  const shape = tableShape(table)
  const w = Math.abs(table.box.width)
  const h = Math.abs(table.box.height)
  if (Math.abs(w - shape.width) < 1e-6 && Math.abs(h - shape.height) < 1e-6) return table
  const fitted = { ...table, box: keepTop(table.box, shape.width, shape.height, table.rtl ? 1 : -1) }
  shapes.set(fitted, { version: fontsVersion(), shape })
  return fitted
}

// The table placed in a box dragged with its handles: the side handles make the columns wider or
// narrower; the corners make everything bigger or smaller, words too.
export function tableInBox(table: TableLayer, box: TransformBox): TableLayer {
  const oldWidth = Math.abs(table.box.width) || 1
  const oldHeight = Math.abs(table.box.height) || 1
  const sx = Math.abs(box.width) / oldWidth
  const sy = Math.abs(box.height) / oldHeight
  const resized = Math.abs(sy - 1) > 1e-6
  if (!resized && Math.abs(sx - 1) < 1e-6) return { ...table, box }
  const columnWidths = table.columnWidths.map((w) => Math.max(1, w * sx))
  if (resized) {
    const style = { ...table.style, size: Math.max(1, table.style.size * sy) }
    const next = fitTable({ ...table, style, columnWidths, padding: table.padding * sy, ...(table.rowHeight ? { rowHeight: table.rowHeight * sy } : {}), lines: { ...table.lines, width: table.lines.width * sy }, box })
    // Centered on the dragged box, so the corner that was pulled meets the pointer.
    return { ...next, box: { ...next.box, cx: box.cx, cy: box.cy } }
  }
  const next = fitTable({ ...table, columnWidths, box: { ...box, height: table.box.height } })
  return { ...next, box: keepTop({ ...box, height: table.box.height }, Math.abs(next.box.width), Math.abs(next.box.height), 0) }
}

// A design point in the table's own space: from its top-left corner, unturned and unflipped.
export function tableLocalPoint(table: TableLayer, point: Point): Point {
  const { box } = table
  const dx = point.x - box.cx
  const dy = point.y - box.cy
  const cos = Math.cos(-box.rotation)
  const sin = Math.sin(-box.rotation)
  const x = (dx * cos - dy * sin) * (box.width < 0 ? -1 : 1)
  const y = (dx * sin + dy * cos) * (box.height < 0 ? -1 : 1)
  return { x: x + Math.abs(box.width) / 2, y: y + Math.abs(box.height) / 2 }
}

// The cell under a design point, or null when it's outside the table.
export function cellAt(table: TableLayer, point: Point): { row: number; column: number } | null {
  const local = tableLocalPoint(table, point)
  const shape = tableShape(table)
  if (local.x < 0 || local.y < 0 || local.x > shape.width || local.y > shape.height) return null
  const row = shape.rows.findIndex((r) => local.y < r.y + r.height)
  const column = shape.columns.findIndex((c) => local.x >= c.x && local.x < c.x + c.width)
  if (row < 0 || column < 0) return null
  const span = cellSpan(table, row, column)
  return { row: span.row, column: span.column }
}

// The words of one cell changed.
export function withCell(table: TableLayer, row: number, column: number, text: string): TableLayer {
  const cells = table.cells.map((cells, r) => (r === row ? cells.map((t, c) => (c === column ? text : t)) : cells))
  return fitTable({ ...table, cells })
}

// The colors of the cells, changed the way the cells were.
function withColors(table: TableLayer, change: (colors: (string | null)[][]) => (string | null)[][]): Pick<TableLayer, 'cellColors'> {
  if (!table.cellColors) return {}
  const cellColors = change(table.cellColors)
  return { cellColors: cellColors.some((row) => row.some(Boolean)) ? cellColors : undefined }
}

// Joined cells after rows (or columns) were put in or taken away. A join down to one cell is gone.
function withJoins(table: TableLayer, change: (join: TableJoin) => TableJoin): Pick<TableLayer, 'joined'> {
  if (!table.joined) return {}
  const joined = table.joined.map(change).filter((j) => j.rows > 0 && j.columns > 0 && j.rows * j.columns > 1)
  return { joined: joined.length ? joined : undefined }
}

// Where a stretch of rows (or columns) is after one was put in before `at`, or taken away at `at`.
const stretched = (from: number, count: number, at: number): [number, number] => (at <= from ? [from + 1, count] : at < from + count ? [from, count + 1] : [from, count])
const shrunk = (from: number, count: number, at: number): [number, number] => (at < from ? [from - 1, count] : at < from + count ? [from, count - 1] : [from, count])

// Where a new row under a cell, or a new column after it, goes: past all the cells joined with it.
export function rowAfter(table: TableLayer, { row, column }: { row: number; column: number }): number {
  const span = cellSpan(table, row, column)
  return span.row + span.rows
}

export function columnAfter(table: TableLayer, { row, column }: { row: number; column: number }): number {
  const span = cellSpan(table, row, column)
  return span.column + span.columns
}

// A new row before `at` (at the end when `at` is the number of rows).
export function addRow(table: TableLayer, at: number): TableLayer {
  if (table.cells.length >= MAX_TABLE_ROWS) return table
  const insert = <T,>(list: T[][], empty: T) => [...list.slice(0, at), table.columnWidths.map(() => empty), ...list.slice(at)]
  return fitTable({
    ...table,
    cells: insert(table.cells, ''),
    ...withColors(table, (colors) => insert(colors, null)),
    ...withJoins(table, (j) => {
      const [row, rows] = stretched(j.row, j.rows, at)
      return { ...j, row, rows }
    }),
  })
}

export function removeRow(table: TableLayer, at: number): TableLayer {
  if (table.cells.length <= 1) return table
  // The words of joined cells are kept with the first of them; they move down when that goes.
  const keep = (list: string[][]) => list.map((row, r) => (r === at + 1 ? row.map((words, c) => (startsTallJoin(table, at, c) ? table.cells[at][c] : words)) : row)).filter((_, r) => r !== at)
  return fitTable({
    ...table,
    cells: keep(table.cells),
    ...withColors(table, (colors) => colors.map((row, r) => (r === at + 1 ? row.map((color, c) => (startsTallJoin(table, at, c) ? colors[at][c] : color)) : row)).filter((_, r) => r !== at)),
    ...withJoins(table, (j) => {
      const [row, rows] = shrunk(j.row, j.rows, at)
      return { ...j, row, rows }
    }),
  })
}

const startsTallJoin = (table: TableLayer, row: number, column: number) => !!table.joined?.some((j) => j.row === row && j.column === column && j.rows > 1)
const startsWideJoin = (table: TableLayer, row: number, column: number) => !!table.joined?.some((j) => j.row === row && j.column === column && j.columns > 1)

// A new column before `at`, as wide as the column next to it; the table grows by that much.
export function addColumn(table: TableLayer, at: number): TableLayer {
  if (table.columnWidths.length >= MAX_TABLE_COLUMNS) return table
  const width = table.columnWidths[Math.min(at, table.columnWidths.length - 1)] ?? table.style.size * 6
  const insert = <T,>(list: T[], value: T) => [...list.slice(0, at), value, ...list.slice(at)]
  return fitTable({
    ...table,
    columnWidths: insert(table.columnWidths, width),
    align: insert(table.align, 'auto' as TextAlign),
    cells: table.cells.map((row) => insert(row, '')),
    ...withColors(table, (colors) => colors.map((row) => insert(row, null))),
    ...withJoins(table, (j) => {
      const [column, columns] = stretched(j.column, j.columns, at)
      return { ...j, column, columns }
    }),
  })
}

export function removeColumn(table: TableLayer, at: number): TableLayer {
  if (table.columnWidths.length <= 1) return table
  const without = <T,>(list: T[]) => list.filter((_, c) => c !== at)
  const keep = <T,>(list: T[][]) => list.map((row, r) => without(row.map((value, c) => (c === at + 1 && startsWideJoin(table, r, at) ? row[at] : value))))
  return fitTable({
    ...table,
    columnWidths: without(table.columnWidths),
    align: without(table.align),
    cells: keep(table.cells),
    ...withColors(table, keep),
    ...withJoins(table, (j) => {
      const [column, columns] = shrunk(j.column, j.columns, at)
      return { ...j, column, columns }
    }),
  })
}

function swapped<T>(list: T[], a: number, b: number): T[] {
  return list.map((value, i) => (i === a ? list[b] : i === b ? list[a] : value))
}

// A row trades places with the one above (-1) or below (1) it. The same table when there is none, or
// when cells are joined across them.
export function moveRow(table: TableLayer, row: number, step: 1 | -1): TableLayer {
  const other = row + step
  if (other < 0 || other >= table.cells.length || table.joined?.some((j) => j.rows > 1 && [row, other].some((r) => r >= j.row && r < j.row + j.rows))) return table
  const swap = <T,>(list: T[]) => swapped(list, row, other)
  return fitTable({ ...table, cells: swap(table.cells), ...withColors(table, swap), ...withJoins(table, (j) => ({ ...j, row: j.row === row ? other : j.row === other ? row : j.row })) })
}

export function moveColumn(table: TableLayer, column: number, step: 1 | -1): TableLayer {
  const other = column + step
  if (other < 0 || other >= table.columnWidths.length || table.joined?.some((j) => j.columns > 1 && [column, other].some((c) => c >= j.column && c < j.column + j.columns))) return table
  const swap = <T,>(list: T[]) => swapped(list, column, other)
  return fitTable({
    ...table,
    columnWidths: swap(table.columnWidths),
    align: swap(table.align),
    cells: table.cells.map(swap),
    ...withColors(table, (colors) => colors.map(swap)),
    ...withJoins(table, (j) => ({ ...j, column: j.column === column ? other : j.column === other ? column : j.column })),
  })
}

// One cell's color; null goes back to its row's.
export function colorCell(table: TableLayer, row: number, column: number, color: string | null): TableLayer {
  const colors = table.cellColors ?? table.cells.map((cells) => cells.map(() => null))
  const cellColors = colors.map((cells, r) => (r === row ? cells.map((now, c) => (c === column ? color : now)) : cells))
  return { ...table, ...withColors({ ...table, cellColors }, (all) => all) }
}

// A cell joined with the next one in its row, or with the one below. The same table when there is
// none, or when the two don't line up.
export function joinCell(table: TableLayer, row: number, column: number, way: 'next' | 'below'): TableLayer {
  const a = cellSpan(table, row, column)
  const [nextRow, nextColumn] = way === 'next' ? [a.row, a.column + a.columns] : [a.row + a.rows, a.column]
  if (nextRow >= table.cells.length || nextColumn >= table.columnWidths.length) return table
  const b = cellSpan(table, nextRow, nextColumn)
  if (way === 'next' ? b.row !== a.row || b.rows !== a.rows : b.column !== a.column || b.columns !== a.columns) return table
  const join = way === 'next' ? { ...a, columns: a.columns + b.columns } : { ...a, rows: a.rows + b.rows }
  const words = [table.cells[a.row][a.column], table.cells[b.row][b.column]].filter((w) => w.trim()).join(' ')
  return fitTable({
    ...table,
    cells: table.cells.map((cells, r) => cells.map((now, c) => (r === a.row && c === a.column ? words : r === b.row && c === b.column ? '' : now))),
    joined: [...(table.joined ?? []).filter((j) => !(j.row === a.row && j.column === a.column) && !(j.row === b.row && j.column === b.column)), join],
  })
}

// A joined cell back to the cells it was; its words stay in the first.
export function splitCell(table: TableLayer, row: number, column: number): TableLayer {
  const span = cellSpan(table, row, column)
  if (span.rows * span.columns === 1) return table
  const { joined, ...rest } = table
  const left = joined!.filter((j) => j.row !== span.row || j.column !== span.column)
  return fitTable(left.length ? { ...rest, joined: left } : rest)
}

// The line after a column moved by `by`: the next column gives or takes the room, so the table stays
// as wide as it is.
export function moveColumnLine(table: TableLayer, column: number, by: number): TableLayer {
  const [a, b] = [table.columnWidths[column], table.columnWidths[column + 1]]
  if (a === undefined || b === undefined) return table
  const least = Math.min(a, b, 2 * table.padding + table.style.size)
  const moved = Math.min(b - least, Math.max(least - a, by))
  return fitTable({ ...table, columnWidths: table.columnWidths.map((w, c) => (c === column ? w + moved : c === column + 1 ? w - moved : w)) })
}

// Rows at least this tall; 0 makes them as tall as their words again.
export function withRowHeight(table: TableLayer, rowHeight: number): TableLayer {
  const { rowHeight: _, ...rest } = table
  return fitTable(rowHeight > 0 ? { ...rest, rowHeight } : rest)
}

// How tall one line of words makes a row.
export function lowestRow(table: TableLayer): number {
  return lineHeightOf(table.style) + 2 * table.padding
}

// Columns sharing the table's width: each as much as its share says.
export function shareColumns(table: TableLayer, shares: number[]): TableLayer {
  const width = table.columnWidths.reduce((sum, w) => sum + w, 0)
  const all = shares.reduce((sum, s) => sum + s, 0)
  return all > 0 && shares.length === table.columnWidths.length ? fitTable({ ...table, columnWidths: shares.map((s) => (s / all) * width) }) : table
}

// A new table with `rows` × `columns` empty cells, `width` wide, its top middle at `top`.
export function newTable(rows: number, columns: number, top: Point, width: number, textStyle: TextStyle, rtl: boolean, name: string): TableLayer {
  // Cells are plain words: no list points or fading colors.
  const style: TextStyle = { ...textStyle, list: null, gradient: null }
  const size = style.size
  const table: TableLayer = {
    id: createId('layer'),
    kind: 'table',
    name,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: top.x, cy: top.y, width, height: 1, rotation: 0 },
    cells: Array.from({ length: rows }, () => Array.from({ length: columns }, () => '')),
    columnWidths: Array.from({ length: columns }, () => width / columns),
    align: Array.from({ length: columns }, () => 'auto' as TextAlign),
    style,
    padding: Math.round(size * 0.45 * 10) / 10,
    background: null,
    header: TABLE_HEADING,
    stripes: null,
    lines: { kind: 'all', color: '#d0d5dd', width: Math.max(1, Math.round(size / 16)) },
    rtl,
  }
  const fitted = fitTable(table)
  return { ...fitted, box: { ...fitted.box, cx: top.x, cy: top.y + Math.abs(fitted.box.height) / 2 } }
}
