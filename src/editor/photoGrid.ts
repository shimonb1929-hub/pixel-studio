import type { TransformBox } from './transform.ts'

// Several photos added at once go side by side in neat rows, each whole and with the same space
// around it, so all of them can be seen and picked right away.

interface Size {
  width: number
  height: number
}

// How much of the page the photos fill, and the space between them, as shares of its shorter side.
const FILL = 0.88
const GAP = 0.03

// Where each photo goes on a page of this size, in order. `rtl` starts each row on the right.
export function photoGrid(photos: Size[], page: Size, rtl = false): TransformBox[] {
  const n = photos.length
  if (n === 0) return []
  const area = { width: page.width * FILL, height: page.height * FILL }
  const gap = Math.min(page.width, page.height) * GAP
  // The number of columns that shows the photos the biggest.
  let best = { columns: 1, total: -1 }
  for (let columns = 1; columns <= n; columns++) {
    const cell = cellSize(area, columns, Math.ceil(n / columns), gap)
    if (cell.width <= 0 || cell.height <= 0) continue
    const total = photos.reduce((sum, p) => {
      const k = Math.min(cell.width / p.width, cell.height / p.height)
      return sum + p.width * k * p.height * k
    }, 0)
    if (total > best.total * 1.001) best = { columns, total }
  }
  const { columns } = best
  const rows = Math.ceil(n / columns)
  const cell = cellSize(area, columns, rows, gap)
  const top = (page.height - area.height) / 2
  return photos.map((photo, i) => {
    const row = Math.floor(i / columns)
    // The last row can have fewer photos: they sit in the middle.
    const inRow = row === rows - 1 ? n - row * columns : columns
    const column = rtl ? inRow - 1 - (i % columns) : i % columns
    const rowWidth = inRow * cell.width + (inRow - 1) * gap
    const k = Math.min(1, cell.width / photo.width, cell.height / photo.height)
    return {
      cx: Math.round((page.width - rowWidth) / 2 + column * (cell.width + gap) + cell.width / 2),
      cy: Math.round(top + row * (cell.height + gap) + cell.height / 2),
      width: photo.width * k,
      height: photo.height * k,
      rotation: 0,
    }
  })
}

function cellSize(area: Size, columns: number, rows: number, gap: number): Size {
  return { width: (area.width - (columns - 1) * gap) / columns, height: (area.height - (rows - 1) * gap) / rows }
}
