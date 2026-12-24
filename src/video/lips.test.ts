import { describe, expect, it } from 'vitest'
import { CHARACTER_PRESETS } from './character.ts'
import { blinkAt, characterMomentAt, FACE_LETTERS, FACE_RATE, faceTrack, HABITS, habitAt, LIP_LETTERS, LIP_RATE, lipShapeAt, lipsWithLetters, lipTrack } from './lips.ts'
import { asksForPeople, wordsFromLetters } from './voices.ts'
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

// A voice humming at `low` notes a second, then going up to `high`.
function goingUp(low: number, high: number): Float32Array {
  const samples = new Float32Array(RATE * 4)
  let phase = 0
  for (let i = 0; i < samples.length; i++) {
    const f = i < RATE * 2 ? low : high
    phase += (2 * Math.PI * f) / RATE
    samples[i] = Math.sin(phase) * 0.5 + Math.sin(phase * 2) * 0.2
  }
  return samples
}

describe('a face that follows the voice', () => {
  it('raises the eyebrows when the voice goes up', () => {
    const face = faceTrack(goingUp(120, 200), RATE)
    expect(FACE_LETTERS.test(face)).toBe(true)
    expect(face).toHaveLength(FACE_RATE * 4 * 2)
    const brows = (seconds: number) => face.charCodeAt(Math.floor(seconds * FACE_RATE) * 2) - 97
    expect(brows(3.5)).toBeGreaterThan(brows(1))
  })

  it('moves the face while he speaks, and rests in his mood when he is quiet', () => {
    const voice = { id: 'v', name: 'v', kind: 'voice', data: new Blob(), duration: 1, start: 0, from: 0, length: null, volume: 1, fadeIn: 0, fadeOut: 0, lips: 'o'.repeat(30), face: 'uu'.repeat(10) } as Sound
    const look = { ...CHARACTER_PRESETS.teacher, mood: 'serious' as const }
    const speaking = characterMomentAt({ look, voice: 'v' }, [voice], 0.5, 'a')
    const quiet = characterMomentAt({ look, voice: 'v' }, [voice], 3, 'a')
    expect(speaking.brows).toBeGreaterThan(quiet.brows!)
    expect(quiet.brows).toBeLessThan(0)
  })
})

describe('typed voices', () => {
  it('turns letter times into words', () => {
    const chars = [...'שלום עולם']
    const starts = chars.map((_, i) => i * 0.1)
    const ends = chars.map((_, i) => i * 0.1 + 0.08)
    const words = wordsFromLetters({ chars, starts, ends })
    expect(words.map((w) => w.text)).toEqual(['שלום', 'עולם'])
    expect(words[0].start).toBeCloseTo(0)
    expect(words[0].end).toBeCloseTo(0.38)
    expect(words[1].start).toBeCloseTo(0.5)
    expect(words[1].end).toBeCloseTo(0.88)
    expect(wordsFromLetters(null)).toEqual([])
  })
})

describe('kosher sounds', () => {
  it('allows men’s voices and never women’s or mixed groups', () => {
    for (const text of ['a woman laughing', 'girls choir', 'crowd cheering', 'children playing', 'זמרת שרה']) expect(asksForPeople(text)).toBe(true)
    for (const text of ['rain on a window', 'calm piano', 'a man laughing', 'men’s choir singing a niggun', 'here comes the train', 'sheep in a field']) expect(asksForPeople(text)).toBe(false)
  })
})

describe('typed lines', () => {
  it('leaves out notes to the voice, like [happy]', () => {
    const chars = [...'[happy] Good day']
    const times = { chars, starts: chars.map((_, i) => i), ends: chars.map((_, i) => i + 1) }
    expect(wordsFromLetters(times).map((w) => [w.text, w.start])).toEqual([['Good', 8], ['day', 13]])
  })

  it('shuts the lips on m, b and p, rounds them on o, and leaves quiet moments quiet', () => {
    // A tenth of a second for each letter, heard as an open mouth, then quiet.
    const heard = 'o'.repeat(12) + 'r'.repeat(6)
    const times = (text: string) => ({ chars: [...text], starts: [...text].map((_, i) => i / 10), ends: [...text].map((_, i) => (i + 1) / 10) })
    const lips = lipsWithLetters(heard, times('moldoo'))
    expect(lips).toHaveLength(heard.length)
    expect(lips.slice(0, 6)).toBe('ccouuu')
    expect(lips.slice(12)).toBe('rrrrrr')
    expect(lipsWithLetters('o'.repeat(12), times('שלום'))).toBe('oooooouuucco')
  })
})

describe('what he does with his head', () => {
  it('starts and ends still, and is kept with him', () => {
    for (const habit of HABITS) {
      const all = Array.from({ length: 200 }, (_, i) => habitAt(habit, i / 20, 0.4))
      expect(all.some((m) => Math.abs(m.turn) > 0.5 || m.dip > 0.5)).toBe(true)
      expect(all.every((m) => Math.abs(m.turn) <= 1 && m.dip >= 0 && m.dip <= 1)).toBe(true)
      expect(all.some((m) => m.turn === 0 && m.dip === 0)).toBe(true)
      const look = { ...CHARACTER_PRESETS.boy, habit }
      expect(readCharacter({ look, voice: null })).toEqual({ look, voice: null })
    }
    expect(readCharacter({ look: { ...CHARACTER_PRESETS.boy, habit: 'dance' }, voice: null })).toBeNull()
  })
})
