import { afterAll, describe, expect, it, vi } from 'vitest'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setLanguage } from '../i18n/i18n.ts'
import { TOOLS } from '../tools.ts'
import { lessonFor, nextLesson, lessonAfter, CHAPTERS, LESSONS } from './lessons.ts'
import { plainWords } from './lesson.ts'
import { toolName } from './steps.ts'
import { spokenLines } from './spoken.ts'
import { hasRecording, recordingName } from './voice.ts'
import WAITING from './voice/waiting.json'

vi.stubGlobal('CSS', { escape: (text: string) => text })

describe('lessons', () => {
  it('each have their own name, their own steps, and an end', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
    for (const lesson of LESSONS) {
      const steps = lesson.steps()
      expect(steps.length, lesson.id).toBeGreaterThan(5)
      expect(new Set(steps.map((s) => s.id)).size, `${lesson.id}: two steps with one name`).toBe(steps.length)
      expect(lesson.end(), lesson.id).toBeTruthy()
      expect(lesson.learn().length, lesson.id).toBeGreaterThan(1)
      expect(CHAPTERS.map((c) => c.id)).toContain(lesson.chapter)
    }
  })

  // Watching all the lessons once means knowing every tool.
  it('explain every tool, each in one lesson of its own', () => {
    for (const tool of TOOLS) {
      expect(LESSONS.filter((l) => l.tools.includes(tool.id)).map((l) => l.id), tool.id).toHaveLength(1)
      const asks = lessonFor(tool.id)!.steps().some((step) => step.say().includes(`*${toolName(tool.id)}*`))
      expect(asks, `${lessonFor(tool.id)!.id} never says to press ${tool.name}`).toBe(true)
    }
  })

  it('say one short thing at a time', () => {
    for (const line of spokenLines(LESSONS)) expect(line.length, line).toBeLessThanOrEqual(100)
  })

  it('go on to the next one not done yet', () => {
    expect(nextLesson([])?.id).toBe(LESSONS[0].id)
    expect(nextLesson([LESSONS[0].id])?.id).toBe(LESSONS[1].id)
    expect(nextLesson(LESSONS.map((l) => l.id))).toBeNull()
    expect(lessonAfter(LESSONS[0])?.id).toBe(LESSONS[1].id)
  })
})

// A changed line needs its recording made again. Always a man's voice: English is Liam, Hebrew is
// Itamar (ElevenLabs). Save it as src/lessons/voice/<language>/<name in the message>.mp3.
describe('the voice of the guide', () => {
  afterAll(() => setLanguage('en'))

  it.each(['en', 'he'] as const)('has every line recorded: %s', async (lang) => {
    await setLanguage(lang)
    const lines = spokenLines(LESSONS)
    // Lines in waiting.json are shown but not heard yet: the owner chose to put the lessons live
    // before these were recorded (2026-12-25). Take a line off the list when it is recorded, and
    // never add new ones without asking.
    const waiting: Record<string, string> = WAITING[lang]
    expect(lines.filter((line) => !hasRecording(line, lang) && !(recordingName(line) in waiting)).map((line) => `${recordingName(line)}: ${line}`)).toEqual([])
    const silent = new Set(lines.filter((line) => !hasRecording(line, lang)).map(recordingName))
    expect(Object.keys(waiting).filter((name) => !silent.has(name)), 'recorded or not said anymore').toEqual([])
    // And keeps no recordings of words that are not said anymore.
    const names = new Set(lines.map((line) => `${recordingName(line)}.mp3`))
    expect(readdirSync(join(import.meta.dirname, 'voice', lang)).filter((file) => !names.has(file))).toEqual([])
  })

  it('reads the words without the marks around button names', () => {
    expect(plainWords('Press *Shapes*.')).toBe('Press Shapes.')
    expect(recordingName('Press *Shapes*.')).toBe(recordingName('Press Shapes.'))
  })
})
