import { BLEED_INCHES, POINTS_PER_INCH } from './pdfLayout.ts'

// Putting many small designs on one sheet of paper (cards, labels, tickets), or pages two to a
// side in the right order for a booklet that folds in the middle. Everything here is in points.

export type SheetKind = 'one' | 'many' | 'booklet'
export type PaperId = 'letter' | 'legal' | 'tabloid' | 'a4' | 'a3'

export interface SheetSettings {
  kind: SheetKind
  paper: PaperId
  // Many on a sheet: fill a whole sheet with each page, instead of the pages one after another.
  repeat?: boolean
  // A booklet that opens from the right, as Hebrew and Yiddish books do.
  rightToLeft?: boolean
}

// Inches, standing up.
export const PAPERS: Record<PaperId, [number, number]> = {
  letter: [8.5, 11],
  legal: [8.5, 14],
  tabloid: [11, 17],
  a4: [210 / 25.4, 297 / 25.4],
  a3: [297 / 25.4, 420 / 25.4],
}

export interface SheetPlace {
  // Which page of the design goes here.
  page: number
  // Where the finished (cut) page sits, from the sheet's top-left corner.
  x: number
  y: number
  width: number
  height: number
}

export interface Sheet {
  width: number
  height: number
  places: SheetPlace[]
  // Short lines at the sheet's edges that show where to cut.
  marks: [number, number, number, number][]
}

// Home printers can't print right up to the edge of the paper.
const EDGE = 0.25 * POINTS_PER_INCH
const MARK_LENGTH = 0.16 * POINTS_PER_INCH
const MARK_GAP = 0.04 * POINTS_PER_INCH

export interface SheetGrid {
  width: number
  height: number
  across: number
  down: number
  gap: number
}

// How many designs of a size fit on a paper, with the paper standing or lying, whichever holds
// more. With an extra edge for cutting, there's room for it around every one. Null when not even
// one fits.
export function sheetGrid(paper: PaperId, width: number, height: number, bleed: boolean): SheetGrid | null {
  if (!(width > 0) || !(height > 0)) return null
  const gap = bleed ? 2 * BLEED_INCHES * POINTS_PER_INCH : 0
  const [short, long] = PAPERS[paper].map((side) => side * POINTS_PER_INCH)
  const count = (room: number, size: number) => Math.max(0, Math.floor((room - 2 * EDGE + 0.01) / (size + gap)))
  const grids = [
    [short, long],
    [long, short],
  ].map(([w, h]) => ({ width: w, height: h, across: count(w, width), down: count(h, height), gap }))
  const best = grids[1].across * grids[1].down > grids[0].across * grids[0].down ? grids[1] : grids[0]
  return best.across * best.down > 0 ? best : null
}

// Lines past the outside of the group for every cut.
function cutMarks(grid: SheetGrid, left: number, top: number, width: number, height: number): Sheet['marks'] {
  const right = left + grid.across * width + (grid.across - 1) * grid.gap
  const bottom = top + grid.down * height + (grid.down - 1) * grid.gap
  const reach = grid.gap / 2 + MARK_GAP
  const cuts = (start: number, count: number, size: number) =>
    [...new Set(Array.from({ length: count }, (_, i) => [start + i * (size + grid.gap), start + i * (size + grid.gap) + size]).flat().map((v) => Math.round(v * 100) / 100))]
  const marks: Sheet['marks'] = []
  for (const x of cuts(left, grid.across, width)) {
    marks.push([x, top - reach - MARK_LENGTH, x, top - reach], [x, bottom + reach, x, bottom + reach + MARK_LENGTH])
  }
  for (const y of cuts(top, grid.down, height)) {
    marks.push([left - reach - MARK_LENGTH, y, left - reach, y], [right + reach, y, right + reach + MARK_LENGTH, y])
  }
  return marks
}

// The sheets for many designs together. One page alone fills its sheet.
export function manySheets(pages: number, width: number, height: number, paper: PaperId, options: { bleed: boolean; cropMarks: boolean; repeat?: boolean }): Sheet[] {
  const grid = sheetGrid(paper, width, height, options.bleed)
  if (!grid) return []
  const each = grid.across * grid.down
  const left = (grid.width - grid.across * width - (grid.across - 1) * grid.gap) / 2
  const top = (grid.height - grid.down * height - (grid.down - 1) * grid.gap) / 2
  const order: number[] = []
  if (pages === 1 || options.repeat) for (let page = 0; page < pages; page++) for (let i = 0; i < each; i++) order.push(page)
  else for (let page = 0; page < pages; page++) order.push(page)
  const marks = options.cropMarks ? cutMarks(grid, left, top, width, height) : []
  const sheets: Sheet[] = []
  for (let from = 0; from < order.length; from += each) {
    sheets.push({
      width: grid.width,
      height: grid.height,
      marks,
      places: order.slice(from, from + each).map((page, i) => ({
        page,
        x: left + (i % grid.across) * (width + grid.gap),
        y: top + Math.floor(i / grid.across) * (height + grid.gap),
        width,
        height,
      })),
    })
  }
  return sheets
}

// The sheets for a booklet: each sheet of paper gets two pages on its front and two on its back,
// ordered so that folding the pile in the middle puts every page in its place. Empty pages at the
// end make the number come out even.
export function bookletSheets(sizes: { width: number; height: number }[], paper: PaperId, rightToLeft: boolean): Sheet[] {
  const [short, long] = PAPERS[paper].map((side) => side * POINTS_PER_INCH)
  // A page lying down folds better on paper standing up, but books turn on their side edge, so the
  // paper always lies down and every page is made to fit its half.
  const half = long / 2
  const total = Math.ceil(sizes.length / 4) * 4
  const sheets: Sheet[] = []
  for (let i = 0; i < total / 2; i++) {
    // Front sides (even i) have the later page on the left, back sides the earlier one.
    const early = i
    const late = total - 1 - i
    const pair = (i % 2 === 0) !== rightToLeft ? [late, early] : [early, late]
    sheets.push({
      width: long,
      height: short,
      marks: [],
      places: pair.flatMap((page, side) => {
        const size = sizes[page]
        if (!size) return []
        const scale = Math.min(half / size.width, short / size.height)
        const width = size.width * scale
        const height = size.height * scale
        // Pages lean on the fold, as in a book; what's left over is at the outside.
        return [{ page, x: side === 0 ? half - width : half, y: (short - height) / 2, width, height }]
      }),
    })
  }
  return sheets
}
