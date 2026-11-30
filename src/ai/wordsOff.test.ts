import { describe, expect, it } from 'vitest'
import { letterMarks, takeWordsOff } from './wordsOff.ts'
import type { FoundLine } from './ocrLayout.ts'

// A sign: a soft blue wall that gets lighter to the right, with a line of dark "letters" (bars).
function sign(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  const wall = (x: number) => [120 + (x / width) * 60, 160 + (x / width) * 40, 220, 255]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const letter = y >= 40 && y < 60 && x >= 30 && x < 170 && x % 10 < 4
      data.set(letter ? [20, 20, 30, 255] : wall(x), (y * width + x) * 4)
    }
  }
  return { data, wall }
}

describe('take the words off a picture', () => {
  it('finds the letters, not the wall behind them', () => {
    const { data } = sign(200, 100)
    const marks = letterMarks(data, 200, { x: 30, y: 40, width: 140, height: 20 })
    expect(marks[0]).toBe(1)
    expect(marks[5]).toBe(0)
    const share = marks.reduce((a, b) => a + b, 0) / marks.length
    expect(share).toBeGreaterThan(0.35)
    expect(share).toBeLessThan(0.45)
  })

  it('fills the letters in with the wall around them', () => {
    const { data, wall } = sign(200, 100)
    const line: FoundLine = { text: 'HELLO', box: { x0: 30, y0: 40, x1: 170, y1: 60 }, baseline: null, confidence: 90 }
    takeWordsOff(data, 200, 100, [line])
    let worst = 0
    for (let y = 40; y < 60; y++) {
      for (let x = 30; x < 170; x++) {
        const i = (y * 200 + x) * 4
        const want = wall(x)
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(data[i + c] - want[c]))
      }
    }
    expect(worst).toBeLessThan(30)
    // Far from the words, nothing changed.
    expect(Array.from(data.slice(0, 4))).toEqual(wall(0).map(Math.round))
  })
})
