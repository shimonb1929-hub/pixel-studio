import { describe, expect, it } from 'vitest'
import { CHARACTER_PRESETS } from './character.ts'
import { blinkAt, characterMomentAt, LIP_LETTERS, LIP_RATE, lipShapeAt, lipTrack } from './lips.ts'
import { readCharacter, readSound } from './read.ts'
import type { Sound } from './types.ts'

const RATE = 16000

// A second of silence, a second of a loud low hum, then a second of quiet hiss.
function voiceLike(): Float32Array {
  const samples = new Float32Array(RATE * 3)
  for (let i = RATE; i < RATE * 2; i++) samples[i] = Math.sin((i / RATE) * 2 * Math.PI * 300) * 0.8
  let seed = 1
  for (let i = RATE * 2; i < RATE * 3; i++) {
    seed = (seed * 16807) % 2147483647
    samples[i] = ((seed / 2147483647) * 2 - 1) * 0.4
  }
  return samples
}

describe('lip sync', () => {
  it('keeps the mouth shut in silence, open while loud and showing teeth on a hiss', () => {
    const lips = lipTrack(voiceLike(), RATE)
    expect(lips).toHaveLength(LIP_RATE * 3)
    expect(LIP_LETTERS.test(lips)).toBe(true)
    expect(lipShapeAt(lips, 0.5)).toBe('rest')
    expect(['open', 'wide', 'round']).toContain(lipShapeAt(lips, 1.5))
    expect(lipShapeAt(lips, 2.5)).toBe('teeth')
    expect(lipShapeAt(lips, 99)).toBe('rest')
  })

  it('stays quiet for a silent voice', () => {
    expect(lipTrack(new Float32Array(RATE), RATE)).toBe('r'.repeat(LIP_RATE))
  })

  it('follows the voice where it plays in the video', () => {
    const lips = 'r'.repeat(30) + 'o'.repeat(30)
    const voice = { id: 'v', name: 'v', kind: 'voice', data: new Blob(), duration: 2, start: 3, from: 0.5, length: null, volume: 1, fadeIn: 0, fadeOut: 0, lips } as Sound
    const settings = { look: CHARACTER_PRESETS['hasid-hat'], voice: 'v' }
    // 3.8 s into the video is 1.3 s into the file.
    expect(characterMomentAt(settings, [voice], 3.8, 'a').mouth).toBe('open')
    expect(characterMomentAt(settings, [voice], 3.2, 'a').mouth).toBe('rest')
    expect(characterMomentAt(settings, [voice], 2, 'a').mouth).toBe('rest')
    expect(characterMomentAt(settings, [voice], 3.8, 'a').gesture).toBeGreaterThan(0)
    expect(characterMomentAt({ ...settings, voice: null }, [voice], 3.8, 'a').mouth).toBe('rest')
  })

  it('blinks now and then, quickly', () => {
    let shut = 0
    for (let i = 0; i < 1000; i++) if (blinkAt(i / 100, 0.3) > 0.5) shut++
    expect(shut).toBeGreaterThan(5)
    expect(shut).toBeLessThan(100)
  })
})

describe('reading characters and mouths', () => {
  it('takes a right character and turns away a wrong one', () => {
    const look = CHARACTER_PRESETS.grandfather
    expect(readCharacter({ look, voice: null })).toEqual({ look, voice: null })
    expect(readCharacter({ look: { ...look, hat: 'crown' }, voice: null })).toBeNull()
    expect(readCharacter({ look: { ...look, skin: 'red' }, voice: null })).toBeNull()
    expect(readCharacter({ look, voice: 5 })).toBeNull()
  })

  it('keeps a voice’s mouth shapes and turns away strange letters', () => {
    const sound = { id: 's', name: 'Voice', kind: 'voice', duration: 1, start: 0, from: 0, length: null, volume: 1, fadeIn: 0, fadeOut: 0, bytes: 10, type: 'audio/wav' }
    expect(readSound({ ...sound, lips: 'rrsoo' })?.lips).toBe('rrsoo')
    expect(readSound({ ...sound, lips: 'rr<x>' })).toBeNull()
  })
})
