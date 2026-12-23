import { describe, expect, it } from 'vitest'
import { columnShares, readPastedRows, rowsReadRtl } from './pastedRows.ts'

const TABLE = '<html><table><tr><td>a</td></tr></table></html>'

describe('readPastedRows', () => {
  it('reads rows copied in a spreadsheet, with short rows filled up', () => {
    expect(readPastedRows('Name\tPrice\r\nSoup\t$5\r\nFish\t$12\r\n', TABLE)).toEqual([
      ['Name', 'Price'],
      ['Soup', '$5'],
      ['Fish', '$12'],
    ])
    expect(readPastedRows('a\tb\nc\td\ne\tf\ng\th\ni', TABLE)?.at(-1)).toEqual(['i', ''])
  })

  it('keeps an Enter and quotes inside a cell', () => {
    expect(readPastedRows('"two\nlines"\t"say ""hi"""\nx\ty')).toEqual([
      ['two\nlines', 'say "hi"'],
      ['x', 'y'],
    ])
    // An inch mark or ראשי תיבות at the start of a cell is part of the words.
    expect(readPastedRows('"5 inch\t1\n6 inch\t2')).toEqual([
      ['"5 inch', '1'],
      ['6 inch', '2'],
    ])
  })

  it('leaves ordinary words alone', () => {
    expect(readPastedRows('Just some words\nand more')).toBeNull()
    expect(readPastedRows('\tAn indented paragraph\nand another')).toBeNull()
    expect(readPastedRows('Soup\t$5')).toBeNull()
    // A web page can use a table only to place things.
    expect(readPastedRows('Dear friend,\nThank you', TABLE)).toBeNull()
  })
})

describe('columnShares and rowsReadRtl', () => {
  it('gives longer words more room', () => {
    const [words, price] = columnShares([['A long name of a dish', '$5']])
    expect(words).toBeGreaterThan(price * 3)
    expect(words + price).toBeCloseTo(1)
  })

  it('knows a Hebrew or Yiddish list', () => {
    expect(rowsReadRtl([['מרק', '5'], ['דג', '12']])).toBe(true)
    expect(rowsReadRtl([['Soup', '5'], ['דג', '12'], ['Bread', '2']])).toBe(false)
  })
})
