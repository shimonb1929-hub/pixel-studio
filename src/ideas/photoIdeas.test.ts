import { describe, expect, it } from 'vitest'
import { NO_ADJUSTMENTS } from '../editor/adjust.ts'
import type { PixelLayer } from '../editor/types.ts'
import { fixesFor, looksFor, type BoxedPhoto, type PhotoFacts } from './photoIdeas.ts'

const GOOD: PhotoFacts = { light: null, colors: null, haze: null, grain: null, turn: 0, page: false, small: false, feel: { light: 0.5, contrast: 0.7, color: 0.3, warmth: 0 } }
const photo = { id: 'p', kind: 'raster', adjust: { ...NO_ADJUSTMENTS, grain: 0.2 }, box: { cx: 5, cy: 5, width: 10, height: 10, rotation: 0 } } as unknown as BoxedPhoto
const ids = (facts: PhotoFacts) => fixesFor(facts, null).map((idea) => idea.id)

describe('ideas for a photo', () => {
  it('offers only small changes for a photo that needs no fixing', () => {
    expect(ids(GOOD)).toEqual(['crisp', 'lively', 'softer', 'corners'])
  })

  it('puts what the photo needs first, and everything together when there is more than one', () => {
    expect(ids({ ...GOOD, light: { brightness: 0.3 } })[0]).toBe('light')
    const both = { ...GOOD, light: { brightness: 0.3 }, colors: { warmth: -0.4 } }
    expect(ids(both).slice(0, 3)).toEqual(['all', 'light', 'colors'])
    // The photo's other sliders stay as they were.
    const [after] = fixesFor(both, null)[0].change(photo, { width: 10, height: 10 }) as PixelLayer[]
    expect(after.adjust).toMatchObject({ brightness: 0.3, warmth: -0.4, grain: 0.2 })
  })

  it("doesn't offer a fix again once it's used", () => {
    const facts = { ...GOOD, light: { brightness: 0.3 } }
    expect(fixesFor(facts, { ...NO_ADJUSTMENTS, brightness: 0.3 }).map((i) => i.id)).not.toContain('light')
  })

  it('offers a page its own cleaning first', () => {
    expect(ids({ ...GOOD, page: true })[0]).toBe('scan')
  })

  it('fixes the light under a look, so a dark photo stays clear', () => {
    const dark = looksFor({ feel: { ...GOOD.feel, light: 0.2 }, light: { brightness: 0.4 } }, null).find((i) => i.id === 'look-dramatic')!
    expect((dark.change(photo, { width: 10, height: 10 })[0] as PixelLayer).adjust!.brightness).toBeCloseTo(0.34)
  })

  it('leaves out looks that would do nothing to a gray photo', () => {
    const gray = looksFor({ feel: { ...GOOD.feel, color: 0 }, light: null }, null).map((i) => i.id)
    expect(gray).not.toContain('look-mono')
    expect(gray).not.toContain('look-vivid')
  })
})
