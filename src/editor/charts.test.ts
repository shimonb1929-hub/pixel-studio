import { describe, expect, it } from 'vitest'
import { chartData, planChart, readNumber, scaleSteps, type ChartPart, type ChartSpec, type MeasureWords } from './charts.ts'
import { parsePathData } from './svgImport.ts'

const measure: MeasureWords = (text, size, _bold, wrap) => {
  const width = text.length * size * 0.5
  const lines = wrap ? Math.ceil(width / wrap) : 1
  return { width: wrap ? Math.min(wrap, width) : width, height: lines * size * 1.2 }
}
const rect = { x: 100, y: 50, width: 800, height: 600 }
const spec = (patch: Partial<ChartSpec> = {}): ChartSpec => ({
  type: 'columns',
  cells: [['Sun', '10'], ['Mon', '40'], ['Tue', '20']],
  titles: [],
  numbers: true,
  scale: false,
  ...patch,
})
const of = <K extends ChartPart['kind']>(parts: ChartPart[], kind: K) => parts.filter((p): p is Extract<ChartPart, { kind: K }> => p.kind === kind)

// Nothing may stick out of the chart's own place.
function expectInside(parts: ChartPart[]) {
  for (const part of parts) {
    const box =
      part.kind === 'bar' ? [part.x, part.y, part.x + part.width, part.y + part.height]
      : part.kind === 'dot' ? [part.x - part.r, part.y - part.r, part.x + part.r, part.y + part.r]
      : part.kind === 'rule' ? [Math.min(part.x1, part.x2), Math.min(part.y1, part.y2), Math.max(part.x1, part.x2), Math.max(part.y1, part.y2)]
      : part.kind === 'words' ? (() => {
          const m = measure(part.text, part.size, part.bold, part.wrap)
          const left = part.at === 'left' ? part.x : part.at === 'right' ? part.x - m.width : part.x - m.width / 2
          const top = part.wrap === undefined ? part.y - m.height / 2 : part.y
          return [left, top, left + m.width, top + m.height]
        })()
      : null
    if (!box) continue
    const label = JSON.stringify(part)
    expect(box[0], label).toBeGreaterThanOrEqual(rect.x - 1)
    expect(box[1], label).toBeGreaterThanOrEqual(rect.y - 1)
    expect(box[2], label).toBeLessThanOrEqual(rect.x + rect.width + 1)
    expect(box[3], label).toBeLessThanOrEqual(rect.y + rect.height + 1)
  }
}

describe('reading numbers', () => {
  it('finds the number in what people type', () => {
    expect(['12', '$1,200', '45%', '1.5', '1,5', '1.200,50', '1,200.50', '₪ 3 000', '-8', '($30)', '−4.2', '1.000.000', '.5'].map(readNumber)).toEqual([12, 1200, 45, 1.5, 1.5, 1200.5, 1200.5, 3000, -8, -30, -4.2, 1000000, 0.5])
    expect(['', 'none', '-'].map(readNumber)).toEqual([null, null, null])
  })

  it('leaves out empty rows and columns', () => {
    const data = chartData(spec({ cells: [['A', '1', '', '3'], ['', '', '', ''], ['B', '', '', '4']], titles: ['x', 'y', 'z'] }))
    expect(data.names).toEqual(['A', 'B'])
    expect(data.series.map((s) => [s.title, s.values])).toEqual([['x', [1, null]], ['z', [3, 4]]])
  })
})

describe('scale', () => {
  it('goes up in round steps', () => {
    expect(scaleSteps(3, 38)).toEqual([0, 10, 20, 30, 40])
    expect(scaleSteps(-12, 25)).toEqual([-20, -10, 0, 10, 20, 30])
    expect(scaleSteps(0, 0.9)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(scaleSteps(0, 0)).toEqual([0, 0.25])
  })
})

describe('charts', () => {
  it('makes bars as tall as their numbers, standing on one line', () => {
    const parts = planChart(spec(), rect, measure)
    const bars = of(parts, 'bar')
    expect(bars.map((b) => b.name)).toEqual(['Sun', 'Mon', 'Tue'])
    expect(bars[1].height / bars[0].height).toBeCloseTo(4)
    expect(bars[2].height / bars[0].height).toBeCloseTo(2)
    expect(new Set(bars.map((b) => Math.round(b.y + b.height))).size).toBe(1)
    expect(bars[0].x).toBeLessThan(bars[1].x)
    expect(of(parts, 'words').map((w) => w.text)).toEqual(['10', '40', '20', 'Sun', 'Mon', 'Tue'])
  })

  it('goes from right to left in Hebrew and Yiddish', () => {
    const hebrew = [['ראשון', '10'], ['שני', '40'], ['שלישי', '20']]
    const standing = of(planChart(spec({ cells: hebrew }), rect, measure), 'bar')
    expect(standing[0].x).toBeGreaterThan(standing[1].x)
    const lying = of(planChart(spec({ cells: hebrew, type: 'bars' }), rect, measure), 'bar')
    // The bars start on the right, at the names.
    expect(new Set(lying.map((b) => Math.round(b.x + b.width))).size).toBe(1)
  })

  it('stays inside its place, whatever is in it', () => {
    const long = Array.from({ length: 14 }, (_, i) => [`A rather long name ${i}`, String(1000 * i), String(500 + i)])
    const below = [['Up', '$30', '10'], ['Down', '-$20', '-5'], ['Nothing', '0', '']]
    for (const type of ['columns', 'bars', 'line', 'pie', 'ring'] as const) {
      for (const cells of [spec().cells, long, below, [['Only one', '5']]]) {
        for (const scale of [false, true]) expectInside(planChart(spec({ type, cells, scale, titles: ['This year', 'Last year'] }), rect, measure))
      }
    }
  })

  it('puts bars for less than nothing under the line', () => {
    const [up, down] = of(planChart(spec({ cells: [['Up', '30'], ['Down', '-10']] }), rect, measure), 'bar')
    expect(down.y).toBeCloseTo(up.y + up.height)
    expect(up.height / down.height).toBeCloseTo(3)
  })

  it('cuts a circle by share, and draws a whole one too', () => {
    const parts = planChart(spec({ type: 'pie', cells: [['A', '1'], ['B', '3'], ['C', '0']] }), rect, measure)
    expect(of(parts, 'area').map((a) => a.name)).toEqual(['A', 'B'])
    expect(of(parts, 'words').map((w) => w.text)).toEqual(['25%', '75%', 'A: 1', 'B: 3'])
    for (const type of ['pie', 'ring'] as const) {
      const [whole] = of(planChart(spec({ type, cells: [['All', '7']] }), rect, measure), 'area')
      expect(parsePathData(whole.d)).toHaveLength(type === 'ring' ? 2 : 1)
    }
  })

  it('compares several things side by side, each in its own color with its name', () => {
    const parts = planChart(spec({ cells: [['A', '1', '2'], ['B', '3', '4']], titles: ['Boys', 'Books'] }), rect, measure)
    expect(of(parts, 'bar').map((b) => b.color)).toEqual([0, 1, 0, 1])
    expect(of(parts, 'dot').map((d) => d.name)).toEqual(['Boys', 'Books'])
  })

  it('writes the scale with the sign the numbers have', () => {
    const words = of(planChart(spec({ cells: [['A', '$100'], ['B', '$1,900']], scale: true, numbers: false }), rect, measure), 'words').map((w) => w.text)
    expect(words).toEqual(['$0', '$500', '$1,000', '$1,500', '$2,000', 'A', 'B'])
  })
})
