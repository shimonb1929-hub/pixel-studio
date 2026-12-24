import { expect, it } from 'vitest'
import { roomBox, wordsInside } from './roomInside.ts'
import type { EditorDocument, Layer, ShapeLayer, TextLayer } from './types.ts'

const group = { id: 'g', name: 'Boxes' }
const base = { visible: true, opacity: 1, locked: false, adjust: null, group }
const shape = (id: string, cx: number): ShapeLayer => ({
  ...base,
  id,
  kind: 'shape',
  name: id,
  box: { cx, cy: 100, width: 150, height: 80, rotation: 0 },
  geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
  fill: { kind: 'color', color: '#ff0000' },
  outline: null,
})
const words = (id: string, inside: ShapeLayer) => ({ ...base, id, kind: 'text', name: id, text: id, middle: true, box: { ...roomBox(inside), height: 20 } }) as unknown as TextLayer
const design = (layers: Layer[]): EditorDocument => ({ id: 'd', name: 'd', width: 600, height: 200, background: '#ffffff', layers, activeLayerId: '', selection: null })

it('finds the words in each of several shapes kept together', () => {
  const [a, b, c] = [shape('a', 100), shape('b', 300), shape('c', 500)]
  const doc = design([a, words('in a', a), b, words('in b', b), c])
  expect([a, b, c].map((s) => wordsInside(doc, s)?.id)).toEqual(['in a', 'in b', undefined])
})
