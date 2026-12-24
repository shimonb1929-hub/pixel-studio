import { describe, expect, it } from 'vitest'
import { allPages, goToPage, pageIndex, removePage } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, Layer, ShapeLayer } from '../editor/types.ts'
import { clipMoment, clipSeconds, clipSounds, isClip, withClip, type ClipLayer } from './clips.ts'
import { mixBox, sameThings } from './glide.ts'
import { lookAt, timeline, videoLength, withMotion, withScene } from './motion.ts'
import { readClip, readClipFile, readMotion, readSound } from './read.ts'
import { addScenes, changeEverywhere, copyScene, cutScene, isVideo } from './scenes.ts'
import { soundLength } from './audio.ts'
import { CHARACTER_PRESETS } from './character.ts'
import { stepsOf } from './frame.ts'
import { cutSound, linesOf, MIN_SOUND_PART, startAt, trimSound, withLine } from './sounds.ts'
import type { Sound, VideoClip } from './types.ts'

const box = { cx: 50, cy: 50, width: 20, height: 20, rotation: 0 }
const shape = (name: string, change: Partial<ShapeLayer> = {}): Layer => ({ id: `s-${name}`, kind: 'shape', name, visible: true, opacity: 1, locked: false, adjust: null, box, geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false }, fill: { kind: 'color', color: '#ff0000' }, outline: null, ...change })
const clip: VideoClip = { id: 'c', data: new Blob(['x']), duration: 10, sound: true, from: 0, length: null, speed: 1, volume: 1 }
// Drawing a clip needs a browser; its timing doesn't.
const canvas = { width: 100, height: 100 } as HTMLCanvasElement
const clipLayer = (change: Partial<VideoClip> = {}): ClipLayer => ({ id: 'v', kind: 'raster', name: 'Clip', visible: true, opacity: 1, locked: false, adjust: null, canvas, x: 0, y: 0, box, clip: { ...clip, ...change } })
const design = (layers: Layer[]): EditorDocument => ({ id: 'd', name: 'Test', width: 100, height: 100, background: '#ffffff', layers, activeLayerId: '', selection: null })
const page = { width: 100, height: 100 }
const bounds = { x: 40, y: 40, width: 20, height: 20 }

describe('video clips', () => {
  it('play the chosen part, at their speed', () => {
    const slow = withClip(clipLayer(), { from: 2, length: 4, speed: 0.5 }).clip
    expect(clipSeconds(slow)).toBe(8)
    expect(clipMoment(slow, 0)).toBe(2)
    expect(clipMoment(slow, 2)).toBe(3)
    // Then they stay on their last moment, or start over.
    expect(clipMoment(slow, 20)).toBeCloseTo(6, 2)
    expect(clipMoment({ ...slow, again: true }, 9)).toBeCloseTo(2.5)
  })

  it('never start after they end, and playing to the end is the end', () => {
    expect(withClip(clipLayer(), { from: 50 }).clip.from).toBeCloseTo(9.8)
    expect(withClip(clipLayer(), { from: 3, length: 9 }).clip.length).toBeNull()
  })

  it('sound only while they show', () => {
    const late = withMotion(clipLayer(), { start: 1 })
    const d = withScene(design([late]), 'd-page', { seconds: 4 })
    expect(clipSounds(d)).toMatchObject([{ start: 1, seconds: 3, skip: 0 }])
    expect(clipSounds(design([clipLayer({ volume: 0 })]))).toEqual([])
  })

  it('are read from a project, and damaged ones refused', () => {
    const { data: _, ...saved } = clip
    expect(readClip(saved)).toEqual(saved)
    expect(readClip({ ...saved, speed: 0 })).toBeNull()
    expect(readClip({ ...saved, length: -1 })).toBeNull()
    expect(readClipFile({ id: 'c', bytes: 5, type: 'video/mp4', apart: true })).toEqual({ id: 'c', bytes: 5, type: 'video/mp4', apart: true })
    expect(readClipFile({ id: 'c', bytes: 5, type: 'text/html' })).toBeNull()
  })
})

describe('cutting a scene in two', () => {
  // Raster copies need a browser, so shapes stand in, and a clip's two halves are checked by its first.
  it('keeps the video playing the same', () => {
    const turning = withMotion(shape('Wheel'), { start: 1, enter: { kind: 'fade', seconds: 0.5 }, exit: { kind: 'fade', seconds: 1 }, travel: { kind: 'across', side: 'right' } })
    const early = withMotion(shape('Early'), { end: 1.5 })
    const late = withMotion(shape('Late'), { start: 3, enter: { kind: 'pop', seconds: 0.4 } })
    const whole = withScene(design([turning, early, late]), 'd-page', { seconds: 6, change: null })
    const cut = cutScene(whole, 2)
    expect(timeline(cut).map((s) => [s.start, s.end])).toEqual([[0, 2], [2, 6]])
    expect(pageIndex(cut)).toBe(1)
    const [first, second] = allPages(cut)
    expect(first.layers.map((l) => l.name)).toEqual(['Wheel', 'Early'])
    expect(second.layers.map((l) => l.name)).toEqual(['Wheel', 'Late'])
    for (const at of [1.2, 1.9]) expect(lookAt(first.layers[0], at, 2, bounds, page)).toEqual(lookAt(turning, at, 6, bounds, page))
    for (const at of [2, 3.3, 5.6]) {
      const a = lookAt(second.layers[0], at - 2, 4, bounds, page)!
      const b = lookAt(turning, at, 6, bounds, page)!
      expect(a.dx).toBeCloseTo(b.dx)
      expect(a.alpha).toBeCloseTo(b.alpha)
    }
    expect(second.layers[1].motion).toMatchObject({ start: 1, enter: { kind: 'pop' } })
    // What's kept in a project is read back.
    expect(readMotion(second.layers[0].motion)).toMatchObject({ cut: { before: 1, after: 0 } })
  })

  it('a move in progress goes on over the cut', () => {
    const moving = withMotion(shape('Box'), { enter: { kind: 'slide', seconds: 2, side: 'left' }, exit: { kind: 'fade', seconds: 2 } } as never)
    const d = design([moving])
    for (const cut of [1, 3]) {
      const scenes = timeline(cutScene(d, cut))
      expect(scenes).toHaveLength(2)
      for (const at of [0.5, 0.9, 1.1, 1.9, 2.5, 3.1, 3.9]) {
        const scene = at < cut ? scenes[0] : scenes[1]
        const seen = lookAt(scene.page.layers[0], at - scene.start, scene.scene.seconds, bounds, page)!
        const meant = lookAt(moving, at, 4, bounds, page)!
        expect(seen.dx).toBeCloseTo(meant.dx)
        expect(seen.alpha).toBeCloseTo(meant.alpha)
      }
      // The way it goes on is kept in a project, and a new move plays whole.
      const { motion } = scenes[1].page.layers[0]
      expect(readMotion(JSON.parse(JSON.stringify(motion)))).toEqual(motion)
      expect(withMotion(scenes[1].page.layers[0], { enter: { kind: 'fade', seconds: 1 } } as never).motion?.cut?.enterOver).toBeUndefined()
    }
  })

  it('leaves a scene alone when a part would be too short', () => {
    const whole = withScene(design([shape('A')]), 'd-page', { seconds: 2 })
    expect(cutScene(whole, 0.2)).toBe(whole)
    expect(cutScene(whole, 1.8)).toBe(whole)
  })
})

describe('whole scenes', () => {
  const added = (id: string): { page: DesignPage; scene: { seconds: number; change: null } } => ({ page: { id, ...page, background: '#000000', pageGradient: null, layers: [shape(id)], activeLayerId: '' }, scene: { seconds: 6, change: null } })

  it('a new scene takes the place of one that is still empty, and comes after one that is not', () => {
    const first = addScenes(design([]), [added('title')])
    expect(allPages(first)).toHaveLength(1)
    expect(first.layers[0].name).toBe('title')
    expect(videoLength(first)).toBe(6)
    const second = addScenes(first, [added('end')])
    expect(allPages(second).map((p) => p.layers[0].name)).toEqual(['title', 'end'])
    expect(pageIndex(second)).toBe(1)
    expect(videoLength(second)).toBe(12)
  })

  it('make a design a video, and so does anything that moves', () => {
    expect(isVideo(design([shape('a')]))).toBe(false)
    expect(isVideo(design([withMotion(shape('a'), { start: 1 })]))).toBe(true)
    expect(isVideo(withScene(design([]), 'd-page', { seconds: 3 }))).toBe(true)
    expect(isVideo(design([clipLayer()]))).toBe(true)
  })

  it('a copy lasts as long as the scene it was made from', () => {
    const d = copyScene(withScene(design([shape('A')]), 'd-page', { seconds: 7 }))
    expect(videoLength(d)).toBe(14)
  })

  it('the scene left alone keeps its length', () => {
    const two = copyScene(withScene(design([shape('A')]), 'd-page', { seconds: 7 }))
    expect(videoLength(removePage(goToPage(two, 0)))).toBe(7)
  })

  it('one change goes before every scene but the first', () => {
    const three = changeEverywhere(copyScene(copyScene(design([shape('A')]))), { kind: 'circle', seconds: 1 })
    expect(timeline(three).map((s) => s.scene.change?.kind ?? null)).toEqual([null, 'circle', 'circle'])
  })
})

describe('gliding', () => {
  it('finds the things that are in both scenes by kind and name', () => {
    const before = [shape('Sun'), shape('Sun'), shape('Hidden', { visible: false })]
    const now = [shape('Sun'), shape('Moon'), shape('Hidden'), withMotion(shape('Sun'), { start: 2 })]
    const pairs = sameThings(before, now)
    expect([...pairs.keys()]).toEqual([now[0]])
    expect(pairs.get(now[0])).toBe(before[0])
  })

  it('turns the short way round', () => {
    const half = mixBox({ ...box, rotation: 3 }, { ...box, cx: 70, rotation: -3 }, 0.5)
    expect(half.cx).toBe(60)
    expect(Math.abs(half.rotation)).toBeCloseTo(Math.PI)
  })
})

it('knows a clip from a photo', () => {
  expect(isClip(clipLayer())).toBe(true)
  expect(isClip(shape('A'))).toBe(false)
  const p: DesignPage = { id: 'p', ...page, background: null, layers: [], activeLayerId: '' }
  expect(isClip(p.layers[0])).toBe(false)
})

describe('sounds', () => {
  const music: Sound = { id: 'm', name: 'Music', kind: 'music', data: new Blob(['x']), duration: 10, start: 1, from: 0, length: null, volume: 1, fadeIn: 1, fadeOut: 2 }
  const withSounds = (sound: Sound): EditorDocument => ({ ...design([]), video: { scenes: {}, sounds: [sound] } })

  it('music that repeats goes on to the end of the video, or to its own end', () => {
    expect(soundLength(music, 60)).toBe(10)
    expect(soundLength({ ...music, again: true }, 60)).toBe(59)
    expect(soundLength({ ...music, again: true, until: 21 }, 60)).toBe(20)
    expect(soundLength({ ...music, again: true, start: 70 }, 60)).toBe(0)
  })

  it('that repeats up to a moment keeps its length when moved', () => {
    const sound = { start: 1, until: 5, again: true } as Sound
    expect(startAt(sound, 3)).toEqual({ start: 3, until: 7 })
    expect(startAt({ start: 1 } as Sound, -2)).toEqual({ start: 0 })
  })

  it('is trimmed at one end while the other stays', () => {
    expect(trimSound(music, { from: 3 })).toEqual({ from: 3, length: null })
    expect(trimSound({ ...music, from: 2, length: 5 }, { from: 4 })).toEqual({ from: 4, length: 3 })
    expect(trimSound({ ...music, from: 2 }, { stop: 6 })).toEqual({ from: 2, length: 4 })
    expect(trimSound({ ...music, from: 2 }, { stop: 1 }).length).toBeCloseTo(MIN_SOUND_PART)
  })

  it('is cut in two pieces that carry on from each other', () => {
    const [a, b] = cutSound(withSounds(music), 'm', 4, 'n').video!.sounds!
    expect(a).toMatchObject({ id: 'm', start: 1, from: 0, length: 4, fadeIn: 1, fadeOut: 0 })
    expect(b).toMatchObject({ id: 'n', piece: 'm', start: 5, from: 4, length: null, fadeIn: 0, fadeOut: 2 })
    const [c, d] = cutSound(withSounds({ ...music, again: true }), 'm', 13, 'n').video!.sounds!
    expect([soundLength(c, 60), soundLength(d, 60), d.skip]).toEqual([13, 46, 3])
    const whole = withSounds(music)
    expect(cutSound(whole, 'm', 9.95, 'n')).toBe(whole)
  })

  it('is read back with its repeats and pieces', () => {
    const { data: _, ...saved } = { ...music, again: true, until: 30, skip: 2, piece: 'k', bytes: 4, type: 'audio/wav', sameAs: 0 }
    expect(readSound(saved)).toEqual(saved)
  })
})

describe('what characters say', () => {
  const person = (id: string, voice: string | null): Layer => ({ id, kind: 'raster', name: id, visible: true, opacity: 1, locked: false, adjust: null, canvas, x: 0, y: 0, box, character: { look: CHARACTER_PRESETS.teacher, voice } })
  const line = (id: string, duration: number, start = 0, change: Partial<Sound> = {}): Sound => ({ id, name: id, kind: 'voice', data: new Blob(['x']), duration, start, from: 0, length: null, volume: 1, fadeIn: 0, fadeOut: 0, ...change })
  const pages = (layers: Layer[], sounds: Sound[]): EditorDocument => {
    const first: DesignPage = { id: 'one', width: 100, height: 100, background: '#ffffff', layers, activeLayerId: '' }
    return { ...design(layers), pages: [first, { ...first, id: 'two', layers: [] }], pageIndex: 0, video: { scenes: { one: { seconds: 4 }, two: { seconds: 4 } }, sounds } }
  }
  const voiceOf = (doc: EditorDocument, id: string) => {
    const l = doc.layers.find((l) => l.id === id)
    return l?.kind === 'raster' ? l.character?.voice : undefined
  }
  const starts = (doc: EditorDocument) => Object.fromEntries(doc.video!.sounds!.map((s) => [s.id, Math.round(s.start * 100) / 100]))

  it('come one after another, and the scene grows while later scenes keep their sounds', () => {
    let doc = pages([person('a', null)], [line('later', 1, 5)])
    doc = withLine(doc, 'a', line('hello', 2), 'one')
    expect(voiceOf(doc, 'a')).toBe('hello')
    doc = withLine(doc, 'a', line('more', 3), 'one')
    expect(linesOf(doc.video!.sounds, 'hello').map((s) => s.id)).toEqual(['hello', 'more'])
    // 2.35 + 3 + a breath is 5.7: the scene is 1.7 longer, and so the later sound moves by that.
    expect(starts(doc)).toEqual({ hello: 0, more: 2.35, later: 6.7 })
    expect(timeline(doc)[0].end).toBeCloseTo(5.7)
  })

  it('wait for others in the scene, but not for a story told over the whole video', () => {
    const two = pages([person('a', 'first'), person('b', null)], [line('first', 1.5)])
    const talked = withLine(two, 'b', line('answer', 1), 'one')
    expect(starts(talked).answer).toBeCloseTo(1.85)
    expect(voiceOf(talked, 'b')).toBe('answer')
    const story = withLine(pages([person('a', null)], [line('story', 7)]), 'a', line('hi', 1), 'one')
    expect(starts(story).hi).toBe(0)
    expect(timeline(story)[0].end).toBe(4)
  })

  it('can take the place of a line, and the lines after it wait', () => {
    let doc = pages([person('a', 'x')], [line('x', 1), line('y', 1, 1.35, { piece: 'x' })])
    doc = withLine(doc, 'a', line('new', 2), 'one', 'x')
    expect(starts(doc)).toEqual({ y: 2.35, new: 0 })
    expect(linesOf(doc.video!.sounds, voiceOf(doc, 'a')!).map((s) => s.id)).toEqual(['new', 'y'])
  })

  it('walk in from the side at an even pace, with steps that follow the ground', () => {
    const walker = withMotion(person('a', null), { enter: { kind: 'slide', seconds: 2, side: 'left' } })
    const at = (time: number) => lookAt(walker, time, 4, bounds, page)!.dx
    expect(at(0)).toBeCloseTo(-60)
    expect(at(1)).toBeCloseTo(-60 * 0.5 ** 1.5)
    expect(at(3)).toBe(0)
    expect(stepsOf(-60, -58, 0.04, 100)).toMatchObject({ walk: 1, turn: 1 })
    expect(stepsOf(0, 0, 0.04, 100)).toEqual({})
  })
})
