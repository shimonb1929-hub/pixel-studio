import { describe, expect, it } from 'vitest'
import { cmykToHex, hexToCmyk, hexToHsv, hexToRgb, hsvToHex, hsvToRgb, isLight, normalizeHex, rgbToHex, rgbToHsv } from './color.ts'

describe('normalizeHex', () => {
  it('accepts short and long codes, with or without #', () => {
    expect(normalizeHex('#3366FF')).toBe('#3366ff')
    expect(normalizeHex('3366ff')).toBe('#3366ff')
    expect(normalizeHex('#36f')).toBe('#3366ff')
    expect(normalizeHex(' 36F ')).toBe('#3366ff')
  })

  it('rejects anything that is not a color code', () => {
    expect(normalizeHex('')).toBeNull()
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex('blue')).toBeNull()
    expect(normalizeHex('#gg0000')).toBeNull()
  })
})

describe('conversions', () => {
  it('round-trips hex and rgb', () => {
    expect(hexToRgb('#3366ff')).toEqual({ r: 51, g: 102, b: 255 })
    expect(rgbToHex({ r: 51, g: 102, b: 255 })).toBe('#3366ff')
    expect(rgbToHex({ r: 300, g: -5, b: 127.6 })).toBe('#ff0080')
  })

  it('converts known colors to hsv', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, v: 1 })
    expect(rgbToHsv({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 1, v: 1 })
    expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 1, v: 1 })
    expect(rgbToHsv({ r: 255, g: 255, b: 255 })).toEqual({ h: 0, s: 0, v: 1 })
    expect(rgbToHsv({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, v: 0 })
  })

  it('round-trips every swatch-like color through hsv', () => {
    for (const hex of ['#ef4444', '#14b8a6', '#8b5cf6', '#1b1d23', '#fbe7a1', '#808080']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
    }
  })

  it('wraps hue around the color wheel', () => {
    expect(hsvToRgb({ h: 360, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 0 })
    expect(hsvToRgb({ h: -120, s: 1, v: 1 })).toEqual({ r: 0, g: 0, b: 255 })
  })
})

describe('isLight', () => {
  it('tells light colors from dark ones', () => {
    expect(isLight('#ffffff')).toBe(true)
    expect(isLight('#facc15')).toBe(true)
    expect(isLight('#1b1d23')).toBe(false)
    expect(isLight('#3b5bfd')).toBe(false)
  })
})

describe('print inks', () => {
  it('gives the ink of plain colors and turns back into the same color', () => {
    expect(hexToCmyk('#ff0000')).toEqual({ c: 0, m: 100, y: 100, k: 0 })
    expect(hexToCmyk('#000000')).toEqual({ c: 0, m: 0, y: 0, k: 100 })
    expect(hexToCmyk('#ffffff')).toEqual({ c: 0, m: 0, y: 0, k: 0 })
    expect(cmykToHex({ c: 100, m: 0, y: 0, k: 0 })).toBe('#00ffff')
    // Whole numbers of ink come back within a step or two of the color.
    const back = hexToRgb(cmykToHex(hexToCmyk('#336699')))
    const was = hexToRgb('#336699')
    for (const part of ['r', 'g', 'b'] as const) expect(Math.abs(back[part] - was[part])).toBeLessThanOrEqual(2)
  })

  it('prints blues as blue and purples as purple', () => {
    // A screen mix of all cyan and all magenta prints as a dark purple, so blue gets less magenta.
    expect(hexToCmyk('#0000ff')).toEqual({ c: 100, m: 83, y: 0, k: 0 })
    const purple = hexToCmyk('#8b5cf6')
    expect(purple.c).toBeGreaterThan(purple.m * 0.8)
    // Colors away from blue, and grays, are as they were.
    expect(hexToCmyk('#00ffff')).toEqual({ c: 100, m: 0, y: 0, k: 0 })
    expect(hexToCmyk('#ff00ff')).toEqual({ c: 0, m: 100, y: 0, k: 0 })
    expect(hexToCmyk('#808080')).toEqual({ c: 0, m: 0, y: 0, k: 50 })
  })

  it('gives back the inks that were typed', () => {
    for (const [c, m, y, k] of [[100, 100, 0, 0], [100, 70, 0, 0], [80, 100, 0, 0], [90, 60, 0, 20], [40, 20, 0, 0], [0, 90, 80, 0]]) {
      const back = hexToCmyk(cmykToHex({ c, m, y, k }))
      expect(Math.max(Math.abs(back.c - c), Math.abs(back.m - m), Math.abs(back.y - y), Math.abs(back.k - k)), `${c} ${m} ${y} ${k}`).toBeLessThanOrEqual(1)
    }
  })
})
