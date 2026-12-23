import { describe, expect, it } from 'vitest'
import { fillPageBox, frameInside } from './cropPhoto.ts'

const photo = { cx: 100, cy: 100, width: 200, height: 100, rotation: 0 }

describe('frameInside', () => {
  it('keeps a crop frame inside the photo, stopping the side that goes past it', () => {
    const frame = frameInside(photo, { cx: 180, cy: 100, width: 100, height: 60, rotation: 0 }, false)
    expect(frame).toMatchObject({ cx: 165, width: 70, cy: 100, height: 60 })
  })

  it('gets smaller instead of changing a fixed shape', () => {
    const frame = frameInside(photo, { cx: 300, cy: 100, width: 300, height: 300, rotation: 0 }, true)
    expect(frame).toMatchObject({ width: 100, height: 100, cx: 150, cy: 100 })
  })

  it('works along the sides of a turned and flipped photo', () => {
    const turned = { ...photo, width: -200, rotation: Math.PI / 2 }
    const frame = frameInside(turned, { cx: 100, cy: 400, width: 50, height: 50, rotation: Math.PI / 2 }, true)
    expect(frame.cx).toBeCloseTo(100)
    expect(frame.cy).toBeCloseTo(175)
  })
})

describe('fillPageBox', () => {
  it('covers the whole page without stretching the photo', () => {
    expect(fillPageBox(photo, { width: 400, height: 400 })).toMatchObject({ cx: 200, cy: 200, width: 800, height: 400, rotation: 0 })
  })

  it('straightens a photo that leans, but leaves one on its side', () => {
    expect(fillPageBox({ ...photo, rotation: 0.2 }, { width: 200, height: 100 }).rotation).toBe(0)
    const side = fillPageBox({ ...photo, rotation: Math.PI / 2 + 0.1 }, { width: 100, height: 200 })
    expect(side).toMatchObject({ width: 200, height: 100 })
    expect(side.rotation).toBeCloseTo(Math.PI / 2)
  })
})
