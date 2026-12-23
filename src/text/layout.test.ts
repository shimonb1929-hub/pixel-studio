import { describe, expect, it } from 'vitest'
import { firstStrongDirection, graphemes, hebrewNumber, indexAt, layoutText, listMarker, mainDirection, readingLevels, visualRuns, wrapParagraph, wrapPieces, type LayoutSettings, type ParagraphSettings, type TextMeasure } from './layout.ts'

// Every letter (and space) is 10 pixels wide; the font is 8 above and 2 below the baseline.
const measure: TextMeasure = { width: (text) => graphemes(text).length * 10, ascent: 8, descent: 2 }
const width = (text: string) => measure.width(text, 'ltr')
const settings = (patch: Partial<LayoutSettings> = {}): LayoutSettings => ({ size: 10, lineHeight: 1.5, align: 'auto', direction: 'auto', ...patch })

describe('which way text reads', () => {
  it('follows the first letter, not numbers or punctuation', () => {
    expect(firstStrongDirection('שלום')).toBe('rtl')
    expect(firstStrongDirection('Hello')).toBe('ltr')
    expect(firstStrongDirection('50% הנחה!')).toBe('rtl')
    expect(firstStrongDirection('2024 Sale')).toBe('ltr')
    expect(firstStrongDirection('...!?')).toBeNull()
    // Yiddish, with its double letters and vowel points.
    expect(firstStrongDirection('״װאַס מאַכסטו?״')).toBe('rtl')
  })

  it('can be set by hand, for Hebrew that starts with an English word', () => {
    expect(mainDirection('iPhone חדש', 'auto')).toBe('ltr')
    expect(mainDirection('iPhone חדש', 'rtl')).toBe('rtl')
  })
})

describe('emoji among Hebrew words', () => {
  it('is a sign, not an English letter, so a price after it stays where it reads', () => {
    // Right to left: the emoji first (on the right), then the price on its left.
    const text = 'מבצע 😀 50%'
    const order = visualRuns(readingLevels(text, 'rtl'), 0, text.length).map((run) => text.slice(run.start, run.end))
    expect(order).toEqual(['50%', 'מבצע 😀 '])
  })
})

describe('wrapping', () => {
  it('wraps after spaces, hyphens and the maqaf, and keeps the spaces with the line', () => {
    expect(wrapPieces('one two  three')).toEqual(['one ', 'two  ', 'three'])
    expect(wrapPieces('well-known')).toEqual(['well-', 'known'])
    // As browsers do, a Hebrew word stays whole across a hyphen or maqaf, with a number or a
    // currency sign after it too; an English word or a bracket after a hyphen may start a line.
    expect(wrapPieces('בית־ספר')).toEqual(['בית־ספר'])
    expect(wrapPieces('ב-12/05 ו־$99 ב-₪3')).toEqual(['ב-12/05 ', 'ו־$99 ', 'ב-₪3'])
    expect(wrapPieces('ה-iPhone ב-(2)')).toEqual(['ה-', 'iPhone ', 'ב-', '(2)'])
    expect(wrapPieces('אַ-12 בּ—x')).toEqual(['אַ-12 ', 'בּ—', 'x'])
    // No break after a hyphen that starts a word, like a minus sign; phone numbers can wrap.
    expect(wrapPieces('price -5 -off')).toEqual(['price ', '-5 ', '-off'])
    expect(wrapPieces('1-800-555')).toEqual(['1-', '800-', '555'])
    // A no-break space keeps words together.
    expect(wrapPieces('10 km')).toEqual(['10 km'])
  })

  it('fills each line as far as it fits', () => {
    expect(wrapParagraph('the quick brown fox', 100, width)).toEqual(['the quick ', 'brown fox'])
    // Spaces at the end of a line don't count toward its width.
    expect(wrapParagraph('abcd efghi', 50, width)).toEqual(['abcd ', 'efghi'])
  })

  it('breaks a word longer than the line between letters, never inside one', () => {
    expect(wrapParagraph('abcdefgh', 30, width)).toEqual(['abc', 'def', 'gh'])
    // A letter with its vowel point stays together.
    expect(wrapParagraph('אַבּגד', 20, width)).toEqual(['אַבּ', 'גד'])
  })

  it('wraps inside words where the browser says it does', () => {
    const breaks = (word: string) => (word === 'and/or' ? [4] : word === 'בן-גוריון' ? [3] : [])
    expect(wrapPieces('this and/or  that', breaks)).toEqual(['this ', 'and/', 'or  ', 'that'])
    expect(wrapPieces('דוד בן-גוריון', breaks)).toEqual(['דוד ', 'בן-', 'גוריון'])
    const layout = layoutText('this and/or', settings(), 100, { ...measure, wordBreaks: breaks })
    expect(layout.lines.map((line) => line.text)).toEqual(['this and/', 'or'])
  })

  it('a space after a letter too wide for the line makes no empty line', () => {
    expect(wrapParagraph('ab cd', 5, width)).toEqual(['a', 'b ', 'c', 'd'])
  })

  it('gives back the paragraph exactly when the lines are put together', () => {
    const paragraph = 'Yiddish: װאָס מאַכסטו? Hebrew: שלום עולם, English and 123-456 numbers.'
    expect(wrapParagraph(paragraph, 70, width).join('')).toBe(paragraph)
  })
})

describe('laying out', () => {
  it('lines up right-to-left paragraphs on the right and others on the left', () => {
    const layout = layoutText('שלום\nHello', settings(), 100, measure)
    expect(layout.lines.map((l) => [l.direction, l.x])).toEqual([
      ['rtl', 60],
      ['ltr', 0],
    ])
    expect(layout.direction).toBe('rtl')
  })

  it('a paragraph without letters reads like the text around it', () => {
    const layout = layoutText('שלום\n123', settings(), 100, measure)
    expect(layout.lines[1].direction).toBe('rtl')
    expect(layout.lines[1].x).toBe(70)
  })

  it('a chosen direction and alignment apply to every paragraph', () => {
    const layout = layoutText('iPhone חדש\nwow', settings({ direction: 'rtl', align: 'center' }), 200, measure)
    expect(layout.lines.map((l) => l.direction)).toEqual(['rtl', 'rtl'])
    expect(layout.lines.map((l) => l.x)).toEqual([50, 85])
  })

  it('without wrapping, the text is as wide as its longest line', () => {
    const layout = layoutText('Hi\nthere you', settings(), null, measure)
    expect(layout.width).toBe(90)
    expect(layout.height).toBe(30)
    expect(layout.lines.map((l) => l.baseline)).toEqual([10.5, 25.5])
  })

  it('justified lines reach both edges, except the last line of a paragraph', () => {
    const layout = layoutText('aa bb cc dd ee', settings({ align: 'justify' }), 85, measure)
    expect(layout.lines.map((l) => l.text)).toEqual(['aa bb cc', 'dd ee'])
    expect(layout.lines[0].wordSpacing).toBe(2.5)
    expect(layout.lines[1].wordSpacing).toBe(0)
  })

  it('part of a longer text reads and lines up as it does inside the whole', () => {
    // The paragraph goes on after this part, so its last line here reaches both edges too.
    const layout = layoutText('ff\naa bb cc dd ee', settings({ align: 'justify', goesOn: true }), 85, measure)
    expect(layout.lines.map((l) => l.wordSpacing > 0)).toEqual([false, true, true])
    // A Hebrew paragraph that goes on with an English word still reads right to left.
    const inside = layoutText('iPhone חדש\nHello', settings({ lead: 'rtl' }), 200, measure)
    expect(inside.lines.map((l) => l.direction)).toEqual(['rtl', 'ltr'])
  })

  it('moves first lines and whole paragraphs in from the side they start from', () => {
    // Letters are 10 wide, the size is 10.
    const text = 'aa bb cc dd\nאב גד הו זח'
    const book = layoutText(text, settings({ firstLine: 2 }), 80, measure)
    expect(book.lines.map((l) => [l.text, l.x])).toEqual([
      ['aa bb', 20],
      ['cc dd', 0],
      ['אב גד', 10],
      ['הו זח', 30],
    ])
    expect(book.steps).toEqual([
      { direction: 'ltr', side: 'ltr', all: 0, first: 20 },
      { direction: 'rtl', side: 'rtl', all: 0, first: 20 },
    ])
    // Sticking out: the first line starts at the edge and the others further in.
    expect(layoutText(text, settings({ firstLine: -2 }), 80, measure).lines.map((l) => [l.text, l.x])).toEqual([
      ['aa bb cc', 0],
      ['dd', 20],
      ['אב גד הו', 0],
      ['זח', 40],
    ])
    expect(layoutText('aa bb', settings({ stepIn: 3 }), 80, measure).lines.map((l) => [l.text, l.x])).toEqual([['aa bb', 30]])
    // A paragraph that began in the box before has no first line here, and lists have their own room.
    expect(layoutText('aa bb cc', settings({ firstLine: 2, continued: true }), 80, measure).lines[0].x).toBe(0)
    expect(layoutText('aa', settings({ firstLine: 2, list: 'bullet' }), 80, measure).lines[0].x).toBe(layoutText('aa', settings({ list: 'bullet' }), 80, measure).lines[0].x)
    // Never so far that no words fit.
    expect(layoutText('aa', settings({ stepIn: 50 }), 80, measure).lines[0].x).toBeCloseTo(56)
    expect(layoutText('aa', settings(), 80, measure).steps).toBeUndefined()
  })

  it('keeps empty lines', () => {
    const layout = layoutText('a\n\nb', settings(), null, measure)
    expect(layout.lines.map((l) => [l.start, l.end, l.text])).toEqual([
      [0, 1, 'a'],
      [2, 2, ''],
      [3, 4, 'b'],
    ])
  })

  it('adds room after each paragraph, empty ones too, and finds clicks below it', () => {
    const layout = layoutText('a\n\nb', settings({ paragraphSpace: 0.5 }), null, measure)
    // Lines are 15 high, with 5 after each paragraph.
    expect(layout.lines.map((l) => l.top)).toEqual([0, 20, 40])
    expect(layout.height).toBe(55)
    expect(layout.paragraphGap).toBe(5)
    expect(layout.lines[2].baseline - layout.lines[0].baseline).toBe(40)
    expect(indexAt('a\n\nb', layout, 0, 45, measure)).toBe(3)
    expect(indexAt('a\n\nb', layout, 0, 22, measure)).toBe(2)
  })

  it('keeps wrapped lines of one paragraph together', () => {
    const layout = layoutText('aa bb\ncc', settings({ paragraphSpace: 1 }), 25, measure)
    expect(layout.lines.map((l) => [l.text, l.top])).toEqual([
      ['aa', 0],
      ['bb', 15],
      ['cc', 40],
    ])
  })

  it('finds where to put the cursor from a click, on either side', () => {
    const ltr = layoutText('abcd', settings(), null, measure)
    expect(indexAt('abcd', ltr, 21, 5, measure)).toBe(2)
    // Right to left: the start of the text is on the right.
    const rtl = layoutText('אבגד', settings(), 100, measure)
    expect(indexAt('אבגד', rtl, 99, 5, measure)).toBe(0)
    expect(indexAt('אבגד', rtl, 79, 5, measure)).toBe(2)
  })
})

describe('reading order', () => {
  const pieces = (text: string, direction: 'ltr' | 'rtl', from = 0, to = text.length) =>
    visualRuns(readingLevels(text, direction), from, to).map((r) => [text.slice(r.start, r.end), r.level % 2 === 1 ? 'rtl' : 'ltr'])

  it('puts English and numbers inside Hebrew in their own left-to-right pieces', () => {
    expect(pieces('מבצע 50% הנחה', 'rtl')).toEqual([
      [' הנחה', 'rtl'],
      ['50%', 'ltr'],
      ['מבצע ', 'rtl'],
    ])
  })

  it('keeps punctuation with its words when a wrapped line ends with it', () => {
    const paragraph = 'שלום Sale ends 10:00. iPhone חדש'
    const end = paragraph.indexOf('. ') + 1
    // The line "שלום Sale ends 10:00." ends with the period, which belongs to the English words
    // that go on to the next line, so it stays on their right.
    expect(pieces(paragraph, 'rtl', 0, end).map(([text]) => text)).toEqual(['Sale ends 10:00.', 'שלום '])
  })

  it('a right-to-left paragraph ending in a "!" puts it on the left', () => {
    expect(pieces('שלום!', 'rtl')).toEqual([['שלום!', 'rtl']])
  })
})

describe('lines in reading order', () => {
  it('measures each piece and adds them up for the line', () => {
    const layout = layoutText('אבג abc', settings(), null, measure)
    expect(layout.lines[0].runs.map((r) => [r.start, r.end, r.rtl])).toEqual([
      [4, 7, false],
      [0, 4, true],
    ])
    expect(layout.lines[0].width).toBe(70)
  })
})

describe('lists', () => {
  it('counts in Hebrew letters, writing 15 and 16 as ט״ו and ט״ז', () => {
    expect([1, 2, 10, 11, 15, 16, 19, 20, 99, 100, 115, 400, 500].map(hebrewNumber)).toEqual(['א', 'ב', 'י', 'יא', 'טו', 'טז', 'יט', 'כ', 'צט', 'ק', 'קטו', 'ת', 'תק'])
    expect(listMarker('letter', 3, 'rtl')).toBe('ג.')
    expect(listMarker('letter', 28, 'ltr')).toBe('ab.')
    expect(listMarker('number', 12, 'ltr')).toBe('12.')
    expect(listMarker('bullet', 4, 'rtl')).toBe('•')
  })

  it('keeps room for the markers on the left of English and puts one before each paragraph with words', () => {
    // The room is as wide as "00." (30) plus a gap of 4.5, so 34.5.
    const layout = layoutText('one two\n\nthree', settings({ list: 'number' }), 94.5, measure)
    expect(layout.steps![0]).toEqual({ direction: 'ltr', side: 'ltr', all: 34.5, first: 0 })
    expect(layout.lines.map((l) => [l.text, l.x])).toEqual([
      ['one', 34.5],
      ['two', 34.5],
      ['', 34.5],
      ['three', 34.5],
    ])
    // Wrapped lines and the empty paragraph have none; the numbers carry on after the gap.
    expect(layout.markers!.map((m) => [m.text, m.line, m.x])).toEqual([
      ['1.', 0, 10],
      ['2.', 3, 10],
    ])
  })

  it('puts the markers on the right of Hebrew and Yiddish, counting א ב ג', () => {
    const layout = layoutText('שלום\nװאָס', settings({ list: 'letter' }), null, measure)
    expect(layout.width).toBe(40 + layout.steps![0].all)
    expect(layout.lines.map((l) => l.x)).toEqual([0, 10])
    expect(layout.markers!.map((m) => [m.text, m.x, m.direction])).toEqual([
      ['א.', 44.5, 'rtl'],
      ['ב.', 44.5, 'rtl'],
    ])
  })

  it('carries on counting in the next box of a story', () => {
    // Starting in the middle of the second point: it got its number in the box before.
    const count = { points: [{ kind: 'number' as const, number: 2 }], ended: false }
    const layout = layoutText('cc\nd', settings({ list: 'number', continued: true }), null, measure, undefined, count)
    expect(layout.markers!.map((m) => [m.text, m.line])).toEqual([['3.', 1]])
    // What was counted before isn't changed.
    expect(count.points[0].number).toBe(2)
  })

  it('has points under points, plain words between lists, and lists that go on counting', () => {
    const rows: [string, ParagraphSettings][] = [
      ['Title', {}],
      ['one', { list: 'number' }],
      ['in', { list: 'number', level: 1 }],
      ['in', { list: 'number', level: 1 }],
      ['', { list: 'number' }],
      ['two', { list: 'number' }],
      ['in', { list: 'number', level: 1 }],
      ['words', {}],
      ['three', { list: 'number', countOn: true }],
      ['words', {}],
      ['again', { list: 'number' }],
      ['dot', { list: 'bullet' }],
      ['dash', { list: 'bullet', level: 1 }],
      ['אחד', { list: 'letter' }],
    ]
    const text = rows.map(([words]) => words).join('\n')
    const starts = rows.map((_, i) => rows.slice(0, i).reduce((sum, [words]) => sum + words.length + 1, 0))
    const looks = { tall: () => null, align: () => 'auto' as const, paragraph: (start: number) => rows[starts.indexOf(start)][1] }
    const layout = layoutText(text, settings(), 300, measure, undefined, undefined, undefined, looks)
    expect(layout.markers!.map((m) => [m.line, m.text])).toEqual([
      [1, '1.'],
      [2, 'a.'],
      [3, 'b.'],
      [5, '2.'],
      [6, 'a.'],
      [8, '3.'],
      [10, '1.'],
      [11, '•'],
      [12, '–'],
      [13, 'a.'],
    ])
    // Plain words start at the edge, points after their marker, and deeper ones further in.
    expect(layout.lines.slice(0, 3).map((l) => l.x)).toEqual([0, 34.5, 50.5])
  })

  it('puts the markers of a list on the side it reads from, whatever the words before it', () => {
    const looks = { tall: () => null, align: () => 'auto' as const, paragraph: (start: number): ParagraphSettings => (start > 0 ? { list: 'letter' } : {}) }
    const layout = layoutText('Title\nאחד\niPhone', settings(), 300, measure, undefined, undefined, undefined, looks)
    expect(layout.markers!.map((m) => [m.text, m.direction])).toEqual([
      ['א.', 'rtl'],
      ['ב.', 'rtl'],
    ])
    expect(layout.markers![0].x).toBeGreaterThan(250)
    expect(layout.lines[0].x).toBe(0)
  })
})

describe('a big first letter', () => {
  // size 10, line height 15; the guessed letter ink is 7 high, so 3 lines make it 10 + 30/0.7 big.
  const capped = (text: string, patch: Partial<LayoutSettings> = {}) => layoutText(text, settings({ dropCap: 3, ...patch }), 200, measure)

  it('stands at the start of English, the first lines wrapping beside it', () => {
    const layout = capped('Once upon a time there was a little letter that grew very big and tall and kept on going')
    const cap = layout.dropCap!
    expect(cap.text).toBe('O')
    expect(cap.x).toBe(0)
    expect(cap.size).toBeCloseTo(10 + 30 / 0.7)
    expect(cap.height).toBe(45)
    // Its baseline is the third line's.
    expect(cap.baseline).toBeCloseTo(layout.lines[2].baseline)
    // The first three lines start after it and are narrower; the fourth has the whole width.
    expect(layout.lines[0].start).toBe(1)
    for (const line of layout.lines.slice(0, 3)) {
      expect(line.x).toBeCloseTo(cap.room)
      expect(line.width).toBeLessThanOrEqual(200 - cap.room + 0.01)
    }
    expect(layout.lines[3].x).toBe(0)
    expect(layout.lines.map((line) => line.text).join(' ')).not.toContain('Once')
  })

  it('stands on the right of Hebrew and Yiddish', () => {
    const layout = capped('בראשית היה רק דף ריק ואז באו המילים אחת אחרי השנייה עד שהדף התמלא כולו במילים יפות')
    const cap = layout.dropCap!
    expect(cap.text).toBe('ב')
    expect(cap.direction).toBe('rtl')
    expect(cap.x + cap.width).toBeCloseTo(200)
    // Lines beside it end before it on the right.
    expect(layout.lines[0].x + layout.lines[0].width).toBeLessThanOrEqual(200 - cap.room + 0.01)
    expect(layout.lines[3].x + layout.lines[3].width).toBeCloseTo(200)
    // A letter with its vowel points stays one letter.
    expect(capped('אַ גוטן טאָג').dropCap!.text).toBe('אַ')
    // A first line without letters reads like the rest of the text.
    expect(capped('100\nשלום לכולם').dropCap!.direction).toBe('rtl')
  })

  it('keeps the text tall enough for itself, even with one short line', () => {
    expect(capped('Hi').height).toBe(45)
  })

  it('is left out where it cannot work', () => {
    expect(capped(' starts with a space').dropCap).toBeUndefined()
    expect(capped('\nnew line').dropCap).toBeUndefined()
    expect(capped('A list', { list: 'bullet' }).dropCap).toBeUndefined()
    expect(layoutText('Not wrapped', settings({ dropCap: 3 }), null, measure).dropCap).toBeUndefined()
    // In a box too narrow for the words beside it.
    expect(layoutText('Narrow', settings({ dropCap: 3 }), 60, measure).dropCap).toBeUndefined()
  })
})

describe('words and paragraphs with a look of their own', () => {
  // Letters 4 to 7 ("big") are twice as big, with twice the line; the second paragraph is centered.
  const text = 'one big two\nmid\nend'
  const looks = {
    tall: (start: number, end: number) => (start < 7 && end > 4 ? { above: 19, below: 11 } : null),
    align: (start: number) => (start === 12 ? ('center' as const) : ('auto' as const)),
  }

  it('a line with a bigger word is taller and moves the lines after it down', () => {
    const { lines, height, lineHeight } = layoutText(text, settings(), 200, measure, undefined, undefined, undefined, looks)
    expect(lineHeight).toBe(15)
    expect(lines.map((l) => [l.top, l.height])).toEqual([
      [0, 30],
      [30, 15],
      [45, 15],
    ])
    // The big letters' baseline is the line's; the others keep theirs.
    expect(lines[0].baseline).toBe(19)
    expect(lines[1].baseline).toBe(30 + 10.5)
    expect(height).toBe(60)
    // Where it wraps, only the line the word is on is tall.
    const wrapped = layoutText(text, settings(), 40, measure, undefined, undefined, undefined, looks)
    expect(wrapped.lines.map((l) => l.height)).toEqual([15, 30, 15, 15, 15])
  })

  it('each paragraph lines up its own way', () => {
    const { lines } = layoutText(text, settings({ align: 'right' }), 200, measure, undefined, undefined, undefined, { ...looks, align: (start) => (start === 12 ? 'center' : 'right') })
    expect(lines.map((l) => l.x)).toEqual([90, 85, 170])
  })

  it('text around things keeps even rows, tall enough for the biggest word', () => {
    const rows = () => ({ x: 0, width: 200, narrowed: false })
    const { lines } = layoutText(text, settings({ rowHeight: 30 }), 200, measure, undefined, undefined, rows, looks)
    expect(lines.map((l) => [l.top, l.height])).toEqual([
      [0, 30],
      [30, 30],
      [60, 30],
    ])
  })
})
