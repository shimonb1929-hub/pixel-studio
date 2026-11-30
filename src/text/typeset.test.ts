import { describe, expect, it } from 'vitest'
import { graphemes, layoutText, TAB_GAP, type LayoutSettings, type TextMeasure } from './layout.ts'
import { hyphenationReady, hyphenPoints } from './hyphenate.ts'

// Every letter (and space) is 10 pixels wide; the font is 8 above and 2 below the baseline.
const measure: TextMeasure = { width: (text) => graphemes(text).length * 10, ascent: 8, descent: 2 }
const settings = (patch: Partial<LayoutSettings> = {}): LayoutSettings => ({ size: 10, lineHeight: 1.5, align: 'auto', direction: 'auto', ...patch })

describe('tabs', () => {
  it('send the words after the last tab to the far edge, with dots between', () => {
    const layout = layoutText('Tea\t$3\nCoffee\t$4', settings({ tabLeader: 'dots' }), 200, measure)
    for (const line of layout.lines) {
      // Just inside the edge.
      expect(line.width).toBeCloseTo(199.5)
      const tab = line.runs.find((run) => run.tab)!
      expect(tab.tab!.leader).toBe('dots')
      expect(tab.tab!.dots.length).toBeGreaterThan(5)
      // The words after it end at the edge.
      const after = line.runs[line.runs.length - 1]
      expect(line.x + line.runs.reduce((sum, run) => sum + run.width, 0)).toBeCloseTo(199.5)
      expect(after.end - after.start).toBe(2)
    }
    // Dots line up from line to line.
    const dotsAt = layout.lines.map((line) => {
      let x = line.x
      for (const run of line.runs) {
        if (run.tab) return (x + run.tab.from) % 10
        x += run.width
      }
      return -1
    })
    expect(dotsAt[0]).toBeCloseTo(dotsAt[1])
  })

  it('tell the typing box where each tab ends, from the line’s start', () => {
    const [line] = layoutText('Tea\t$3', settings(), 200, measure).lines
    expect(line.tabStops).toEqual([199.5 - 20])
    // Right to left, the price goes to the left edge and the stop counts from the right.
    const [rtl] = layoutText('תה\t12', settings(), 200, measure).lines
    expect(rtl.runs.map((run) => (run.tab ? 'tab' : run.end - run.start))).toEqual([2, 'tab', 2])
    expect(rtl.x).toBeCloseTo(0.5)
    expect(rtl.tabStops![0]).toBeCloseTo(199.5 - 20)
  })

  it('earlier tabs keep a small gap, and text without a box lines up to its widest line', () => {
    const [line] = layoutText('a\tb\tc', settings(), 100, measure).lines
    const tabs = line.runs.filter((run) => run.tab)
    expect(tabs[0].width).toBe(10 * TAB_GAP)
    expect(tabs[1].width).toBeGreaterThan(10 * TAB_GAP)
    const free = layoutText('Tea\t$3\nLong coffee\t$4', settings(), null, measure)
    expect(free.lines[0].width).toBe(free.lines[1].width)
  })

  it('a line that is too long wraps after its tab', () => {
    const layout = layoutText('Hello there\tprice', settings(), 120, measure)
    expect(layout.lines.map((line) => line.text)).toEqual(['Hello there\t'.trimEnd(), 'price'])
  })
})

describe('breaking long words', () => {
  it('finds the places English words may break', async () => {
    await hyphenationReady()
    expect(hyphenPoints('beautiful')).toEqual([4, 6])
    expect(hyphenPoints('beautiful, ')).toEqual([4, 6])
    // Short words, words in capitals and Hebrew don't break.
    expect(hyphenPoints('cat')).toEqual([])
    expect(hyphenPoints('NASA')).toEqual([])
    expect(hyphenPoints('שלוםעליכם')).toEqual([])
  })

  it('breaks a word at the end of a line with a hyphen, as late as fits', async () => {
    await hyphenationReady()
    // "a beauti-" is 9 letters (with the hyphen); 10 fit.
    const layout = layoutText('a beautiful day', settings({ hyphenate: true }), 100, measure)
    expect(layout.lines.map((line) => line.text)).toEqual(['a beauti', 'ful day'])
    expect(layout.lines[0].hyphen).toBe(true)
    expect(layout.lines[0].width).toBe(90)
    // Without it, the word moves down whole.
    expect(layoutText('a beautiful day', settings(), 100, measure).lines.map((line) => line.text)).toEqual(['a', 'beautiful', 'day'])
    // Right-to-left text never breaks words.
    expect(layoutText('שלום beautiful day', settings({ hyphenate: true, direction: 'rtl' }), 100, measure).lines.some((line) => line.hyphen)).toBe(false)
  })
})
