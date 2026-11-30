import { describe, expect, it } from 'vitest'
import { captionLines, lineAt, srtOf } from './captions.ts'
import { readCaptions, readSound } from './read.ts'
import type { Sound } from './types.ts'

const voice = (words: [string, number, number][], change: Partial<Sound> = {}): Sound => ({
  id: 's1',
  name: 'Voice',
  kind: 'voice',
  data: new Blob(),
  duration: 60,
  start: 0,
  from: 0,
  length: null,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  words: words.map(([text, start, end]) => ({ text, start, end })),
  ...change,
})

describe('words on the video', () => {
  it('breaks lines at pauses and at the end of a sentence', () => {
    const lines = captionLines(voice([['שלום', 0, 0.4], ['לכולם.', 0.5, 1], ['היום', 1.1, 1.4], ['נלמד', 2.5, 2.9]]))
    expect(lines.map((l) => l.words.map((w) => w.text).join(' '))).toEqual(['שלום לכולם.', 'היום', 'נלמד'])
  })

  it('keeps lines short enough to read at a glance', () => {
    const words: [string, number, number][] = Array.from({ length: 20 }, (_, i) => [`word${i}`, i * 0.3, i * 0.3 + 0.25])
    for (const line of captionLines(voice(words))) expect(line.words.length).toBeLessThanOrEqual(7)
  })

  it('follows where the voice starts in the video and what part of the file plays', () => {
    const lines = captionLines(voice([['skipped', 0, 0.5], ['heard', 2, 2.5]], { start: 10, from: 1.5 }))
    expect(lines).toHaveLength(1)
    expect(lines[0].start).toBeCloseTo(10.5)
    expect(lines[0].words[0].text).toBe('heard')
  })

  it('shows a line a moment before it is said and never over the next one', () => {
    const lines = captionLines(voice([['one.', 0, 0.5], ['two', 0.7, 1]]))
    expect(lineAt(lines, -0.1)?.words[0].text).toBe('one.')
    expect(lineAt(lines, 0.65)?.words[0].text).toBe('one.')
    expect(lineAt(lines, 0.75)?.words[0].text).toBe('two')
    expect(lineAt(lines, 5)).toBeNull()
  })

  it('makes a subtitles file', () => {
    const srt = srtOf(captionLines(voice([['Hello', 1, 1.5], ['there.', 1.6, 2.25], ['Bye', 3661, 3661.5]], { duration: 4000 })))
    expect(srt).toBe('1\n00:00:01,000 --> 00:00:02,550\nHello there.\n\n2\n01:01:01,000 --> 01:01:01,800\nBye\n')
    // A line never runs into the next one.
    expect(srtOf(captionLines(voice([['One.', 0, 1], ['Two', 1.1, 2]])))).toContain('00:00:00,000 --> 00:00:01,100')
  })
})

describe('saved sounds', () => {
  const saved = { id: 's1', name: 'Song', kind: 'music', duration: 30, start: 2, from: 0, length: null, volume: 0.7, fadeIn: 1, fadeOut: 2, quieter: true, bytes: 100, type: 'audio/mpeg' }

  it('reads a good sound and its words', () => {
    expect(readSound(saved)).toEqual(saved)
    expect(readSound({ ...saved, kind: 'voice', quieter: undefined, words: [{ text: 'hi', start: 1, end: 0.5 }] })?.words).toEqual([{ text: 'hi', start: 1, end: 1 }])
  })

  it('turns away damaged sounds', () => {
    expect(readSound({ ...saved, kind: 'noise' })).toBeNull()
    expect(readSound({ ...saved, volume: 9 })).toBeNull()
    expect(readSound({ ...saved, bytes: 0 })).toBeNull()
    expect(readSound({ ...saved, type: 'text/html' })).toBeNull()
    expect(readSound({ ...saved, words: [{ text: 5 }] })).toBeNull()
  })

  it('reads how the words look', () => {
    const good = { look: 'karaoke', place: 'top', size: 0.06, color: '#ffffff', highlight: '#ffd43b', font: 'heebo' }
    expect(readCaptions(good)).toEqual(good)
    expect(readCaptions({ ...good, look: 'neon' })).toBeNull()
    expect(readCaptions({ ...good, color: 'red' })).toBeNull()
    expect(readCaptions({ ...good, size: 3 })).toBeNull()
  })
})
