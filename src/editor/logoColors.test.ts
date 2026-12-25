import { describe, expect, it } from 'vitest'
import { changedColors, COLOR_SETS, fromSet, mixed, NO_COLOR_CHANGE } from './logoColors.ts'

const LOGO = ['#102040', '#3060ff', '#ffe08a', '#ffffff']

describe('changing all the colors of a logo', () => {
  it('leaves them alone until something is changed', () => {
    expect([...changedColors(LOGO, NO_COLOR_CHANGE).entries()]).toEqual(LOGO.map((c) => [c, c]))
  })

  it('takes the colors of a set, dark for dark and light for light, and keeps white', () => {
    const set = COLOR_SETS.find((s) => s.id === 'ocean')!
    const map = fromSet(LOGO, set)
    for (const to of Object.values(map)) expect(set.colors).toContain(to)
    expect(map['#102040']).toBe(set.colors[0])
    expect(map['#ffffff']).toBeUndefined()
  })

  it('mixes them round, and comes back to the start', () => {
    let map: Record<string, string> = {}
    for (let i = 0; i < LOGO.length; i++) {
      map = mixed(LOGO, map)
      expect(new Set(Object.values(map)).size).toBe(LOGO.length)
    }
    expect(LOGO.map((c) => map[c])).toEqual(LOGO)
  })

  it('slides the colors around, but grays stay gray', () => {
    const turned = changedColors(['#ff0000', '#808080'], { ...NO_COLOR_CHANGE, hue: 120 / 180 })
    expect(turned.get('#ff0000')).toBe('#00ff00')
    expect(turned.get('#808080')).toBe('#808080')
    const strong = changedColors(['#808080'], { ...NO_COLOR_CHANGE, strength: 1 })
    expect(strong.get('#808080')).toBe('#808080')
  })
})
