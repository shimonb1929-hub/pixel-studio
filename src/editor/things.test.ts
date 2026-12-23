import { describe, expect, it } from 'vitest'
import { pasteThings, takeThings, thingsText } from './things.ts'
import type { EditorDocument, Layer, ShapeLayer, TextLayer } from './types.ts'

function shape(id: string, cx: number, group?: string): ShapeLayer {
  return {
    id,
    kind: 'shape',
    name: id,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx, cy: 50, width: 20, height: 20, rotation: 0 },
    geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
    fill: { kind: 'color', color: '#ff0000' },
    outline: null,
    ...(group ? { group: { id: group, name: group } } : {}),
  }
}

function doc(layers: Layer[], active = ''): EditorDocument {
  return { id: 'd', name: 'Test', width: 200, height: 100, background: '#ffffff', layers, activeLayerId: active, selection: null }
}

describe('copy and paste', () => {
  it('pastes beside the original, further each time, and back in place once the original is gone', () => {
    const start = doc([shape('a', 50)], 'a')
    const things = takeThings(start, ['a'])
    const once = pasteThings(start, things)
    const twice = pasteThings(once.doc, things)
    const spots = twice.doc.layers.map((l) => l.box!.cx)
    expect(new Set(spots).size).toBe(3)
    expect(twice.doc.layers.map((l) => l.name)).toEqual(['a', 'a', 'a'])
    expect(pasteThings(doc([]), things).doc.layers[0].box!.cx).toBe(50)
  })

  it('puts things from a bigger design in the middle when their spot is off the page', () => {
    const things = takeThings(doc([shape('a', 900)]), ['a'])
    expect(pasteThings(doc([]), things).doc.layers[0].box!.cx).toBeCloseTo(100, 0)
  })

  it('keeps things together only when all of them were copied', () => {
    const start = doc([shape('a', 20, 'g'), shape('b', 60, 'g'), shape('c', 100)], 'c')
    const both = pasteThings(start, takeThings(start, ['a', 'b']))
    const pasted = both.doc.layers.filter((l) => both.ids.includes(l.id))
    expect(pasted[0].group?.id).toBeDefined()
    expect(pasted[0].group?.id).toBe(pasted[1].group?.id)
    expect(pasted[0].group?.id).not.toBe('g')
    const one = pasteThings(start, takeThings(start, ['a']))
    expect(one.doc.layers.find((l) => l.id === one.ids[0])?.group).toBeUndefined()
  })

  it('gives other programs the words, when there are only words', () => {
    const words = { ...shape('w', 50), kind: 'text', text: 'שלום' } as unknown as TextLayer
    expect(thingsText({ layers: [words] })).toBe('שלום')
    expect(thingsText({ layers: [words, shape('a', 20)] })).toBeNull()
  })
})
