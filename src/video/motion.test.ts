import { describe, expect, it } from 'vitest'
import type { EditorDocument, Layer } from '../editor/types.ts'
import { busyUntil, changeInto, formatTime, lookAt, moveLook, sceneAt, shownSpan, timeline, travelLook, travelOffset, videoLength, withMotion, withScene } from './motion.ts'
import { hideFrom, textPieces } from './frame.ts'
import { readMotion, readScene } from './read.ts'

const page = { width: 400, height: 300 }
const bounds = { x: 100, y: 100, width: 100, height: 50 }

function doc(pages = 1): EditorDocument {
  const base: EditorDocument = { id: 'd', name: 'Test', width: 400, height: 300, background: '#ffffff', layers: [], activeLayerId: '', selection: null }
  if (pages === 1) return base
  return { ...base, pages: Array.from({ length: pages }, (_, i) => ({ id: `p${i}`, width: 400, height: 300, background: '#ffffff', layers: [], activeLayerId: '' })), pageIndex: 0 }
}

const layer = { id: 'l', name: 'Box', visible: true, opacity: 1, locked: false, adjust: null, kind: 'shape' } as unknown as Layer

describe('scenes', () => {
  it('every page is a scene of 4 seconds unless set', () => {
    const d = doc(3)
    expect(videoLength(d)).toBe(12)
    const longer = withScene(d, 'p1', { seconds: 6 })
    expect(timeline(longer).map((s) => [s.start, s.end])).toEqual([[0, 4], [4, 10], [10, 14]])
  })

  it('finds the scene playing at a moment', () => {
    const scenes = timeline(doc(2))
    expect(sceneAt(scenes, 5)?.scene.index).toBe(1)
    expect(sceneAt(scenes, 5)?.local).toBe(1)
    // Past the end stays on the last frame.
    expect(sceneAt(scenes, 99)?.local).toBe(4)
  })

  it('the first scene has no scene change, and a change is never longer than its scene', () => {
    const d = withScene(withScene(doc(2), 'p0', { change: { kind: 'fade', seconds: 1 } }), 'p1', { seconds: 0.5, change: { kind: 'circle', seconds: 2 } })
    const scenes = timeline(d)
    expect(changeInto(scenes[0])).toBeNull()
    expect(changeInto(scenes[1])?.seconds).toBe(0.5)
  })

  it('keeps scene lengths in range', () => {
    expect(timeline(withScene(doc(), 'd-page', { seconds: 0 }))[0].scene.seconds).toBe(0.5)
  })
})

describe('moves', () => {
  it('a thing with no moves shows the whole scene, still', () => {
    expect(lookAt(layer, 2, 4, bounds, page)).toMatchObject({ alpha: 1, dx: 0, scale: 1 })
  })

  it('shows only between its start and end', () => {
    const timed = withMotion(layer, { start: 1, end: 3 })
    expect(lookAt(timed, 0.5, 4, bounds, page)).toBeNull()
    expect(lookAt(timed, 2, 4, bounds, page)).not.toBeNull()
    expect(lookAt(timed, 3.5, 4, bounds, page)).toBeNull()
  })

  it('fades in and out over its seconds', () => {
    const timed = withMotion(layer, { start: 0, end: 4, enter: { kind: 'fade', seconds: 1 }, exit: { kind: 'fade', seconds: 1 } })
    expect(lookAt(timed, 0, 4, bounds, page)!.alpha).toBe(0)
    expect(lookAt(timed, 0.5, 4, bounds, page)!.alpha).toBeCloseTo(0.5)
    expect(lookAt(timed, 2, 4, bounds, page)!.alpha).toBe(1)
    // Going out plays at the end of the scene when no other time was set.
    const whole = withMotion(layer, { exit: { kind: 'fade', seconds: 1 } })
    expect(lookAt(whole, 3.5, 4, bounds, page)!.alpha).toBeCloseTo(0.5)
    expect(lookAt(whole, 4, 4, bounds, page)!.alpha).toBe(0)
    // Without a move out it stays to the end.
    expect(lookAt(withMotion(layer, { enter: { kind: 'fade', seconds: 1 } }), 4, 4, bounds, page)!.alpha).toBe(1)
    const early = withMotion(layer, { start: 0, end: 3, exit: { kind: 'fade', seconds: 1 } })
    expect(lookAt(early, 2.5, 4, bounds, page)!.alpha).toBeCloseTo(0.5)
  })

  it('slides in from just outside the page', () => {
    const start = moveLook({ kind: 'slide', seconds: 1, side: 'left' }, 0, bounds, page, { letters: 0, words: 0 })
    expect(bounds.x + start.dx + bounds.width).toBe(0)
    const right = moveLook({ kind: 'slide', seconds: 1, side: 'right' }, 0, bounds, page, { letters: 0, words: 0 })
    expect(bounds.x + right.dx).toBe(page.width)
    expect(moveLook({ kind: 'slide', seconds: 1, side: 'left' }, 1, bounds, page, { letters: 0, words: 0 }).dx).toBeCloseTo(0)
  })

  it('types letters and words', () => {
    expect(moveLook({ kind: 'type', seconds: 1 }, 0.5, bounds, page, { letters: 10, words: 3 }).letters).toBe(5)
    expect(moveLook({ kind: 'words', seconds: 1 }, 0.5, bounds, page, { letters: 10, words: 3 }).letters).toBe(2)
  })

  it('a thing with nothing set loses its motion', () => {
    expect(withMotion(withMotion(layer, { start: 1 }), { start: 0 }).motion).toBeUndefined()
  })

  it('knows how long the moves need', () => {
    expect(busyUntil([withMotion(layer, { start: 2, enter: { kind: 'fade', seconds: 1 } })])).toBe(3)
  })

  it('something set to come in after the scene is over still shows at its end', () => {
    const late = withMotion(layer, { start: 5 })
    expect(lookAt(late, 2.5, 4, bounds, page)).toBeNull()
    expect(lookAt(late, 3.5, 4, bounds, page)).not.toBeNull()
  })

  it('clamps when it shows to the scene', () => {
    expect(shownSpan({ start: 5, end: 9, enter: null, exit: null }, 4)).toEqual({ start: 3, end: 4 })
  })
})

describe('typing on words', () => {
  it('counts letters without spaces, keeping Hebrew vowels with their letter', () => {
    expect(textPieces('ab c', false)).toHaveLength(3)
    expect(textPieces('שָׁלוֹם', false)).toHaveLength(4)
  })

  it('counts words, with punctuation kept on the word before it', () => {
    expect(textPieces('Hello, world!', true).map((p) => 'Hello, world!'.slice(p.start, p.end))).toEqual(['Hello,', 'world!'])
    expect(textPieces('שלום עולם', true)).toHaveLength(2)
  })

  it('hides letters from a spot on, keeping other looks', () => {
    const spans = hideFrom([{ start: 0, end: 4, style: { weight: 700 } }], 2, 6)
    expect(spans).toEqual([
      { start: 0, end: 2, style: { weight: 700 } },
      { start: 2, end: 4, style: { weight: 700, color: '#00000000' } },
      { start: 4, end: 6, style: { color: '#00000000' } },
    ])
    expect(hideFrom(undefined, 6, 6)).toEqual([])
  })
})

describe('saved video settings', () => {
  it('reads good settings and refuses damaged ones', () => {
    const motion = { start: 0, end: null, enter: { kind: 'pop', seconds: 0.6 }, exit: null, loop: { kind: 'float', seconds: 2 } }
    expect(readMotion(motion)).toEqual(motion)
    expect(readMotion({ ...motion, enter: { kind: 'explode', seconds: 1 } })).toBeNull()
    expect(readMotion({ ...motion, start: -1 })).toBeNull()
    expect(readScene({ seconds: 5, change: { kind: 'circle', seconds: 1 } })).toEqual({ seconds: 5, change: { kind: 'circle', seconds: 1 } })
    expect(readScene({ seconds: 5, change: { kind: 'circle', seconds: 1, side: 'up' } })).toBeNull()
  })

  it('shows a tenth as it was set', () => {
    for (const [seconds, said] of [[2.3, '0:02.3'], [0.7, '0:00.7'], [1.1, '0:01.1'], [5.6, '0:05.6']] as const) expect(formatTime(seconds, true)).toBe(said)
  })

  it('formats times', () => {
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(4.25, true)).toBe('0:04.2')
  })
})

describe('traveling along a path', () => {
  it('goes across from just outside one side to just outside the other', () => {
    const right = { kind: 'across', side: 'right' } as const
    expect(travelOffset(right, 0, bounds, page)).toEqual({ x: -200, y: 0 })
    expect(travelOffset(right, 1, bounds, page)).toEqual({ x: 300, y: 0 })
    const up = { kind: 'across', side: 'top' } as const
    expect(travelOffset(up, 0, bounds, page)).toEqual({ x: 0, y: 200 })
    expect(travelOffset(up, 1, bounds, page)).toEqual({ x: 0, y: -150 })
  })

  it('arrives at its place, and a loop comes back to it', () => {
    const arrives = travelOffset({ kind: 'in', side: 'left' }, 1, bounds, page)
    expect(arrives.x).toBeCloseTo(0)
    expect(travelOffset({ kind: 'in', side: 'left' }, 0, bounds, page).x).toBe(300)
    const loop = travelOffset({ kind: 'loop', side: 'right' }, 1, bounds, page)
    expect(loop.x).toBeCloseTo(0)
    expect(loop.y).toBeCloseTo(0)
    expect(travelOffset({ kind: 'arc', side: 'right' }, 0.5, bounds, page).y).toBeLessThan(-50)
  })

  it('faces the way it goes when asked, never upside down', () => {
    expect(travelLook({ kind: 'across', side: 'right', face: true }, 0.5, bounds, page).turn).toBeCloseTo(0)
    expect(travelLook({ kind: 'across', side: 'left', face: true }, 0.5, bounds, page).turn).toBeCloseTo(0)
    expect(travelLook({ kind: 'across', side: 'bottom', face: true }, 0.5, bounds, page).turn).toBeCloseTo(Math.PI / 2)
    expect(travelLook({ kind: 'across', side: 'right' }, 0.5, bounds, page).turn).toBe(0)
  })

  it('travels over all the time it shows, and is kept in projects', () => {
    const traveling = withMotion(layer, { start: 1, end: 3, travel: { kind: 'across', side: 'right' } })
    expect(lookAt(traveling, 2, 4, bounds, page)?.dx).toBeCloseTo(50)
    expect(readMotion(traveling.motion)).toEqual(traveling.motion)
    expect(readMotion({ ...traveling.motion, travel: { kind: 'teleport', side: 'right' } })).toBeNull()
    expect(withMotion(traveling, { start: 0, end: null, travel: null }).motion).toBeUndefined()
  })
})
