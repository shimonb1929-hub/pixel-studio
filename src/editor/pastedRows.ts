import { hasRtlLetters } from '../text/layout.ts'
import { MAX_TABLE_COLUMNS, MAX_TABLE_ROWS } from './table.ts'

// Rows copied in a spreadsheet (Excel, Google Sheets) or a table in Word arrive as words with a Tab
// between cells and Enter between rows. A cell with an Enter, Tab or quote of its own is in quotes.

function cells(text: string): string[][] {
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  let start = true
  const endCell = () => {
    rows[rows.length - 1].push(cell)
    cell = ''
    start = true
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
      continue
    }
    // Only quotes that close again right before a Tab, Enter or the end go around a cell; a quote
    // in the words themselves (an inch mark, ראשי תיבות) stays.
    if (c === '"' && start && /^"(?:[^"]|"")*"(?=\t|\n|$)/.test(text.slice(i))) quoted = true
    else if (c === '\t') endCell()
    else if (c === '\n') {
      endCell()
      rows.push([])
    } else cell += c
    if (c !== '\t' && c !== '\n') start = false
  }
  endCell()
  return rows
}

// The rows in copied words, or null when they aren't a table. `html` is the same thing copied as a
// web page, when there is one: spreadsheets and Word say there that it's a table.
export function readPastedRows(text: string, html = ''): string[][] | null {
  const tidy = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
  if (!tidy.includes('\t') && !/<table[\s>]/i.test(html)) return null
  const rows = cells(tidy).map((row) => row.map((cell) => cell.trim()))
  while (rows.length > 0 && rows[rows.length - 1].every((c) => !c)) rows.pop()
  const columns = Math.max(0, ...rows.map((r) => r.length))
  if (columns < 2 || rows.length < 1 || rows.length > MAX_TABLE_ROWS || columns > MAX_TABLE_COLUMNS) return null
  // Words with a few Tabs are just words: a table has the same number of cells in (nearly) every row.
  const full = rows.filter((r) => r.length === columns).length
  if (/<table[\s>]/i.test(html) ? full < rows.length * 0.8 : rows.length < 2 || full < rows.length) return null
  return rows.map((row) => [...row, ...Array.from({ length: columns - row.length }, () => '')])
}

// How wide each column is, as a share of the whole: by its longest words, never very thin.
export function columnShares(rows: string[][]): number[] {
  const longest = rows[0].map((_, c) => Math.min(40, Math.max(4, ...rows.map((r) => Math.max(...r[c].split('\n').map((line) => line.length))))))
  const total = longest.reduce((a, b) => a + b, 0)
  return longest.map((n) => n / total)
}

// Most of the cells with letters are Hebrew or Yiddish, so the first column goes on the right.
export function rowsReadRtl(rows: string[][]): boolean {
  const words = rows.flat().filter((cell) => /\p{L}/u.test(cell))
  return words.filter(hasRtlLetters).length * 2 > words.length
}
