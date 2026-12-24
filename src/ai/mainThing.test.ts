import { describe, expect, it } from 'vitest'
import { edgeShare, turnedAround } from './mainThing.ts'

const WIDTH = 200
const HEIGHT = 120
const draw = (on: (x: number, y: number) => boolean) => Uint8Array.from({ length: WIDTH * HEIGHT }, (_, i) => (on(i % WIDTH, Math.floor(i / WIDTH)) ? 1 : 0))
const box = (x: number, y: number) => x >= 80 && x < 120 && y >= 40 && y < 80

describe('the main thing', () => {
  it('knows a background by the edge it covers', () => {
    expect(edgeShare(draw(box), WIDTH, HEIGHT)).toBe(0)
    expect(edgeShare(draw((x, y) => !box(x, y)), WIDTH, HEIGHT)).toBe(1)
  })

  it('turns a background around, without the thin line where water meets sky', () => {
    const line = (y: number) => y === 60
    const mask = draw((x, y) => !box(x, y) && !line(y))
    const found = turnedAround({ mask, alpha: mask.map((v) => v * 255), width: WIDTH, height: HEIGHT })
    const at = (x: number, y: number) => [found.mask[y * WIDTH + x], found.alpha[y * WIDTH + x]]
    expect(at(100, 60)).toEqual([1, 255])
    expect(at(81, 41)).toEqual([1, 255])
    expect(at(20, 60)).toEqual([0, 0])
    expect(at(180, 10)).toEqual([0, 0])
  })
})
