import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { TextLayer, TextStyle } from '../editor/types.ts'
import { stubLetters } from './evenLetters.ts'
import { DEFAULT_TEXT_STYLE } from './presets.ts'
import { changeText, keepOnPage, newTextBox } from './textLayer.ts'

beforeAll(stubLetters)
afterAll(() => vi.unstubAllGlobals())

const style: TextStyle = { ...DEFAULT_TEXT_STYLE, size: 20, lineHeight: 1 }

// Words typed letter by letter from a click at x, on a page 400 wide.
function typed(words: string, x: number): TextLayer {
  let layer: TextLayer = { id: 'a', kind: 'text', name: 'a', visible: true, opacity: 1, locked: false, adjust: null, box: newTextBox({ x, y: 50 }, style), text: '', style, wrap: false }
  for (let i = 1; i <= words.length; i++) layer = keepOnPage(changeText(layer, { text: words.slice(0, i) }), 400)
  return layer
}
const sides = ({ box }: TextLayer) => [box.cx - box.width / 2, box.cx + box.width / 2]

describe('new words near the edge of the page', () => {
  it('slide onto the page, in Hebrew from the left and in English from the right', () => {
    for (const [words, x] of [['שלום עולם טוב', 50], ['Hello good day', 360]] as const) {
      const layer = typed(words, x)
      const [left, right] = sides(layer)
      expect(layer.wrap ?? false, words).toBe(false)
      expect(left).toBeGreaterThanOrEqual(-0.01)
      expect(right).toBeLessThanOrEqual(400.01)
    }
  })

  it('wrap once they are a good part of the page wide', () => {
    const layer = typed('שלום עולם טוב '.repeat(6).trim(), 50)
    expect(layer.wrap).toBe(true)
    const [left, right] = sides(layer)
    expect(left).toBeGreaterThanOrEqual(-0.01)
    expect(right - left).toBeGreaterThanOrEqual(155)
  })
})
