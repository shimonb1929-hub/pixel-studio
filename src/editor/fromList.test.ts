import { describe, expect, it } from 'vitest'
import { firstLineIsTitles, guessColumns, listLines, readList } from './fromList.ts'
import type { TextLayer } from './types.ts'

function text(id: string, words: string, y: number): TextLayer {
  return { id, kind: 'text', name: words, visible: true, opacity: 1, locked: false, adjust: null, text: words, wrap: false, box: { cx: 100, cy: y, width: 100, height: 20, rotation: 0 }, style: {} as TextLayer['style'] }
}

describe('making designs from a list', () => {
  it('reads a typed list, one design a line, keeping commas in names', () => {
    expect(readList('Moshe Cohen\n\n  Levi, Dovid  \r\nשרה\n').rows).toEqual([['Moshe Cohen'], ['Levi, Dovid'], ['שרה']])
  })

  it('reads columns pasted from a spreadsheet, and CSV files with quotes', () => {
    expect(readList('Name\tGrade\nMoshe\t5\n').rows).toEqual([['Name', 'Grade'], ['Moshe', '5']])
    const csv = readList('﻿Name,Note\n"Cohen, Moshe","Said ""hi"""\nLevi,\n', true)
    expect(csv.rows).toEqual([['Name', 'Note'], ['Cohen, Moshe', 'Said "hi"'], ['Levi', '']])
    expect(csv.columns).toBe(2)
    expect(readList('a;b\nc;d', true).rows).toEqual([['a', 'b'], ['c', 'd']])
    // A quoted cell can hold its own line breaks.
    expect(readList('Name,Address\nAlice,"First line\nSecond line"\nBob,Home', true).rows).toEqual([['Name', 'Address'], ['Alice', 'First line\nSecond line'], ['Bob', 'Home']])
    expect(readList('Alice\t"One\r\nTwo"\nBob\tHome').rows).toEqual([['Alice', 'One\r\nTwo'], ['Bob', 'Home']])
  })

  it('knows when the first line names the columns', () => {
    const texts = [text('title', 'Certificate', 10), text('name', 'Name', 50), text('note', 'For {Reason}', 90)]
    expect(firstLineIsTitles(readList('name\treason\nMoshe\tReading'), texts)).toBe(true)
    expect(firstLineIsTitles(readList('Moshe\nDovid'), texts)).toBe(false)
  })

  it('guesses which text each column goes into', () => {
    const texts = [text('title', 'Certificate', 10), text('name', 'Your name', 50), text('date', 'Date', 90)]
    const titled = readList('Date\tYour name\n1/2\tMoshe')
    expect(guessColumns(titled, texts, true, '')).toEqual([-1, 1, 0])
    // No titles: the picked text takes the first column, the next text the second.
    expect(guessColumns(readList('Moshe\t1/2'), texts, false, 'name')).toEqual([-1, 0, 1])
    expect(guessColumns(readList('Moshe'), texts, false, '')).toEqual([0, -1, -1])
    expect(listLines(titled, true)).toEqual([['1/2', 'Moshe']])
  })
})
