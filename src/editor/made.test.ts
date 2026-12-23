import { describe, expect, it, vi } from 'vitest'
import type { ChartSpec } from './charts.ts'
import { groupMembers } from './layers.ts'
import { addMade, changeMade, chartColorsNow, chartLayers, placeOfMade, type MadeFrom } from './made.ts'
import type { EditorDocument, ShapeLayer, TextStyle } from './types.ts'

// Letters are measured with a canvas, which tests don't have; a rough size is enough here.
vi.mock('../text/textLayer.ts', () => ({
  fitText: (layer: { text: string; style: { size: number }; box: object }) => ({ ...layer, box: { ...layer.box, width: Math.max(1, layer.text.length * layer.style.size * 0.5), height: layer.style.size * 1.2 } }),
}))

const style: TextStyle = { font: 'heebo', size: 20, weight: 400, italic: false, color: '#1b1d23', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }
const chart: ChartSpec = { type: 'columns', cells: [['A', '10'], ['B', '20'], ['C', '30']], titles: [''], numbers: true, scale: true }
const rect = { x: 100, y: 80, width: 400, height: 250 }
const from = (spec: ChartSpec): MadeFrom => ({ kind: 'chart', chart: spec })

function withChart(): EditorDocument {
  const page: EditorDocument = { id: 'd', name: 'Test', width: 800, height: 600, background: '#ffffff', layers: [], activeLayerId: '', selection: null }
  return addMade(page, chartLayers(chart, rect, style), from(chart), rect, 'Chart')
}
const groupOf = (doc: EditorDocument) => doc.layers[0].group!
const bars = (doc: EditorDocument) => doc.layers.filter((l): l is ShapeLayer => l.kind === 'shape' && l.fill.kind === 'color')

describe('charts and codes that can be changed again', () => {
  it('knows where it was laid out, also after it was moved and turned', () => {
    const doc = withChart()
    const place = placeOfMade(doc, groupOf(doc))!
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(place.rect[key]).toBeCloseTo(rect[key], 5)

    // Turned a quarter turn about a far corner: made again, every part is where it was.
    const turned = { ...doc, layers: doc.layers.map((l) => ({ ...l, box: { ...l.box!, cx: 700 - l.box!.cy, cy: l.box!.cx, rotation: Math.PI / 2 } })) } as EditorDocument
    const now = placeOfMade(turned, groupOf(turned))!
    const again = changeMade(turned, groupOf(turned).id, chartLayers(chart, now.rect, style), from(chart), now)
    again.layers.forEach((l, i) => {
      expect(l.box!.cx).toBeCloseTo(turned.layers[i].box!.cx, 3)
      expect(l.box!.cy).toBeCloseTo(turned.layers[i].box!.cy, 3)
      expect(l.box!.rotation).toBeCloseTo(Math.PI / 2, 5)
    })
  })

  it('stays in its place in the stack, under one name', () => {
    const doc = withChart()
    const other = { ...doc.layers[0], id: 'other', group: undefined }
    const between = { ...doc, layers: [other, ...doc.layers, { ...other, id: 'top' }] }
    const longer = { ...chart, cells: [...chart.cells, ['D', '5']] }
    const place = placeOfMade(between, groupOf(doc))!
    const changed = changeMade(between, groupOf(doc).id, chartLayers(longer, place.rect, style), from(longer), place)
    expect(changed.layers[0].id).toBe('other')
    expect(changed.layers[changed.layers.length - 1].id).toBe('top')
    expect(groupMembers(changed, groupOf(doc).id)).toHaveLength(changed.layers.length - 2)
    expect(bars(changed)).toHaveLength(4)
  })

  it('keeps colors given by hand: all of a set, or one bar', () => {
    const doc = withChart()
    const paint = (color: (bar: number) => string) => ({ ...doc, layers: doc.layers.map((l) => (l.kind === 'shape' && l.fill.kind === 'color' ? { ...l, fill: { kind: 'color' as const, color: color(bars(doc).indexOf(l)) } } : l)) })
    expect(chartColorsNow(paint(() => '#00ff00'), groupOf(doc))).toEqual({ colors: ['#00ff00'], own: {} })
    const one = chartColorsNow(paint((i) => (i === 1 ? '#ff00ff' : '#3b5bfd')), groupOf(doc))
    expect(one).toEqual({ colors: ['#3b5bfd'], own: { '0:1': '#ff00ff' } })
    const made = chartLayers({ ...chart, ...one }, rect, style).flatMap((l) => (l.kind === 'shape' && l.fill.kind === 'color' ? [l.fill.color] : []))
    expect(made).toEqual(['#3b5bfd', '#ff00ff', '#3b5bfd'])
  })
})
