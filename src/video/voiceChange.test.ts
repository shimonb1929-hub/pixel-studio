import { describe, expect, it } from 'vitest'
import { isPlainVoice, PLAIN_VOICE, shiftPitch, stretchSound, VOICE_PRESET_LOOKS } from './voiceChange.ts'

const RATE = 16000

function tone(freq: number, seconds = 1): Float32Array {
  const s = new Float32Array(RATE * seconds)
  for (let i = 0; i < s.length; i++) s[i] = Math.sin((2 * Math.PI * freq * i) / RATE) * 0.5
  return s
}

// Notes a second, from how often the sound crosses zero (the edges left out).
function pitch(s: Float32Array): number {
  let crossings = 0
  const from = Math.floor(s.length * 0.1)
  const to = Math.floor(s.length * 0.9)
  for (let i = from + 1; i < to; i++) if ((s[i] >= 0) !== (s[i - 1] >= 0)) crossings++
  return crossings / 2 / ((to - from) / RATE)
}

describe('changing how a voice sounds', () => {
  it('stretches without changing how high it is', () => {
    const long = stretchSound(tone(200), RATE, 1.5)
    expect(long.length).toBe(RATE * 1.5)
    expect(pitch(long)).toBeGreaterThan(185)
    expect(pitch(long)).toBeLessThan(215)
  })

  it('goes an octave up or down and keeps the same length', () => {
    const up = shiftPitch(tone(200), RATE, 12)
    const down = shiftPitch(tone(200), RATE, -12)
    expect(up.length).toBe(RATE)
    expect(down.length).toBe(RATE)
    expect(pitch(up)).toBeGreaterThan(370)
    expect(pitch(up)).toBeLessThan(430)
    expect(pitch(down)).toBeGreaterThan(90)
    expect(pitch(down)).toBeLessThan(110)
  })

  it('knows a plain voice from a changed one', () => {
    expect(isPlainVoice(PLAIN_VOICE)).toBe(true)
    expect(isPlainVoice(VOICE_PRESET_LOOKS.deeper)).toBe(false)
  })
})
