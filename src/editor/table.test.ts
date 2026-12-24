import { describe, expect, it, vi } from 'vitest'
import type { EditorDocument, ShapeLayer, TableLayer, TextLayer, TextStyle } from './types.ts'

// Letters are measured with a canvas, which tests don't have: here every line is as tall as its
// style says, and words wrap by counting letters.
vi.mock('../text/textLayer.ts', () => ({
  fitText: (layer: TextLayer) => {
    const { size, lineHeight } = layer.style
    const lines = Math.max(1, Math.ceil((layer.text.length * size * 0.5) / layer.box.width))
    return { ...layer, box: { ...layer.box, height: lines * size * lineHeight } }
  },
}))

const { addColumn, addRow, cellAt, cellSpan, colorCell, columnAfter, joinCell, moveColumn, moveColumnLine, moveRow, newTable, removeColumn, removeRow, rowAfter, shareColumns, splitCell, tableInBox, tableParts, tableShape, withRowHeight } = await import('./table.ts')
const { resizeDocument } = await import('./documentOps.ts')

const style: TextStyle = { font: 'heebo', size: 20, weight: 400, italic: false, color: '#111111', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }

function table(cells: string[][], rtl = false): TableLayer {
  return { ...newTable(cells.length, cells[0].length, { x: 200, y: 0 }, 100 * cells[0].length, style, rtl, 'Table'), cells }
}
const abc = () => table([['a', 'b', 'c'], ['d', 'e', 'f'], ['g', 'h', 'i']])
const colors = (t: TableLayer) => tableParts(t).filter((p): p is ShapeLayer => p.kind === 'shape' && p.name.startsWith('cell-'))
const words = (t: TableLayer, text: string) => tableParts(t).find((p): p is TextLayer => p.kind === 'text' && p.text === text)!

describe('moving rows and columns', () => {
  it('trades places with the one next to it, colors and all', () => {
    const t = colorCell(abc(), 1, 0, '#ff0000')
    const down = moveRow(t, 1, 1)
    expect(down.cells.map((r) => r[0])).toEqual(['a', 'g', 'd'])
    expect(down.cellColors!.map((r) => r[0])).toEqual([null, null, '#ff0000'])
    expect(moveRow(t, 0, -1)).toBe(t)
    const side = moveColumn({ ...t, columnWidths: [50, 100, 150] }, 0, 1)
    expect(side.cells[0]).toEqual(['b', 'a', 'c'])
    expect(side.columnWidths).toEqual([100, 50, 150])
    expect(side.cellColors![1]).toEqual([null, '#ff0000', null])
  })
})

describe('a cell with its own color', () => {
  it('fills just that cell, and its words stay readable', () => {
    const t = colorCell(abc(), 1, 1, '#112244')
    const [cell] = colors(t)
    expect(cell.box.width).toBeCloseTo(100)
    expect(words(t, 'e').style.color).toBe('#ffffff')
    expect(words(t, 'd').style.color).toBe('#111111')
    // Taking the last color away leaves the table as it was.
    expect(colorCell(t, 1, 1, null).cellColors).toBeUndefined()
  })
})

describe('joined cells', () => {
  it('become one cell with the words of both, and come apart again', () => {
    const wide = joinCell(abc(), 0, 0, 'next')
    expect(wide.cells[0]).toEqual(['a b', '', 'c'])
    const both = joinCell(wide, 0, 0, 'next')
    expect(both.joined).toEqual([{ row: 0, column: 0, rows: 1, columns: 3 }])
    expect(words(both, 'a b c').box.width).toBeCloseTo(300 - 2 * both.padding)
    // No room left to join, and no line runs through it.
    expect(joinCell(both, 0, 0, 'next')).toBe(both)
    const lines = tableParts(both).filter((p) => p.name.startsWith('column-line'))
    expect(lines).toHaveLength(2)
    for (const line of lines) expect(line.box!.height).toBeCloseTo(tableShape(both).rows[1].height * 2)
    const apart = splitCell(both, 0, 2)
    expect(apart.joined).toBeUndefined()
    expect(apart.cells[0]).toEqual(['a b c', '', ''])
  })

  it('a click anywhere in it finds its first cell, also from right to left', () => {
    const t = joinCell(joinCell(table([['a', 'b', 'c'], ['d', 'e', 'f']], true), 0, 0, 'below'), 1, 1, 'next')
    const { cx, cy, width, height } = t.box
    expect(cellAt(t, { x: cx + width / 2 - 5, y: cy + height / 2 - 5 })).toEqual({ row: 0, column: 0 })
    expect(cellAt(t, { x: cx - width / 2 + 5, y: cy + height / 2 - 5 })).toEqual({ row: 1, column: 1 })
    expect(words(t, 'a d').box.cy).toBeCloseTo(cy)
  })

  it('grow and shrink with the rows and columns in them', () => {
    const t = joinCell(abc(), 1, 0, 'below')
    expect(addRow(t, 2).joined).toEqual([{ row: 1, column: 0, rows: 3, columns: 1 }])
    expect(addRow(t, 0).joined).toEqual([{ row: 2, column: 0, rows: 2, columns: 1 }])
    // The row its words were kept in goes; the words stay.
    const less = removeRow(t, 1)
    expect(less.joined).toBeUndefined()
    expect(less.cells.map((r) => r[0])).toEqual(['a', 'd g'])
    const wide = joinCell(abc(), 0, 0, 'next')
    expect(removeColumn(wide, 0).cells[0]).toEqual(['a b', 'c'])
    expect(addColumn(wide, 1).joined).toEqual([{ row: 0, column: 0, rows: 1, columns: 3 }])
    // Rows joined together don't come apart by moving one of them.
    expect(moveRow(t, 0, 1)).toBe(t)
  })

  it('long words make room for themselves in the last row', () => {
    const t = joinCell(table([['a very long name that takes many lines in here', 'b'], ['', 'c']]), 0, 0, 'below')
    const { rows, cells } = tableShape(t)
    expect(rows[0].height + rows[1].height).toBeCloseTo(Math.abs(cells[0][0].box.height) + 2 * t.padding)
    expect(rows[1].height).toBeGreaterThan(rows[0].height)
  })
})

describe('column widths', () => {
  it('a line between columns moves without changing the table’s width', () => {
    const t = moveColumnLine(abc(), 0, 30)
    expect(t.columnWidths).toEqual([130, 70, 100])
    // Never narrower than a letter needs.
    expect(moveColumnLine(t, 0, 500).columnWidths[1]).toBeCloseTo(2 * t.padding + 20)
    expect(shareColumns(t, [1, 1, 2]).columnWidths).toEqual([75, 75, 150])
  })
})

describe('rows taller than their words', () => {
  it('makes rows under the heading taller, with words at the top, middle or bottom', () => {
    const t = withRowHeight(abc(), 100)
    const shape = tableShape(t)
    expect(shape.rows.map((r) => r.height)).toEqual([tableShape(abc()).rows[0].height, 100, 100])
    expect(t.box.height).toBeCloseTo(shape.height)
    const top = t.box.cy - t.box.height / 2 + shape.rows[1].y
    const middle = (place?: 'top' | 'bottom') => words({ ...t, place }, 'd').box.cy - top
    expect(middle()).toBeCloseTo(50)
    expect(middle('top')).toBeCloseTo(t.padding + 12)
    expect(middle('bottom')).toBeCloseTo(100 - t.padding - 12)
    // Making the table bigger keeps its shape, and 0 fits the rows to their words again.
    const bigger = tableInBox(t, { ...t.box, width: t.box.width * 2, height: t.box.height * 2 })
    expect(bigger.rowHeight).toBe(200)
    expect(withRowHeight(t, 0).rowHeight).toBeUndefined()
    expect(tableShape(withRowHeight(t, 0)).height).toBeCloseTo(tableShape(abc()).height)
  })
})

describe('adding next to a joined cell', () => {
  it('puts a new row under all of it, and a new column after all of it', () => {
    let t = joinCell(abc(), 0, 0, 'below')
    expect(cellSpan(t, 0, 0)).toMatchObject({ rows: 2, columns: 1 })
    const more = addRow(t, rowAfter(t, { row: 0, column: 0 }))
    expect(cellSpan(more, 0, 0)).toMatchObject({ rows: 2, columns: 1 })
    expect(more.cells[2]).toEqual(['', '', ''])
    t = joinCell(abc(), 0, 0, 'next')
    const wider = addColumn(t, columnAfter(t, { row: 0, column: 0 }))
    expect(cellSpan(wider, 0, 0)).toMatchObject({ rows: 1, columns: 2 })
    expect(wider.cells[1]).toEqual(['d', 'e', '', 'f'])
  })
})

describe('a table with a set row height', () => {
  it('has rows that shrink with the design, so it still fits its box', () => {
    const t = withRowHeight(abc(), 60)
    const doc: EditorDocument = { id: 'd', name: 'd', width: 400, height: 300, background: null, layers: [t], activeLayerId: t.id, selection: null }
    const [half] = resizeDocument(doc, 200, 150).layers as TableLayer[]
    expect(half.rowHeight).toBe(30)
    expect(half.box.height).toBeCloseTo(tableShape(half).height)
  })
})
