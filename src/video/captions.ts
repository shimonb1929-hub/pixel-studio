import { cssFont, DEFAULT_FONT, loadFont } from '../text/fonts.ts'
import { playedLength } from './audio.ts'
import type { CaptionLook, CaptionSettings, Sound, SpokenWord } from './types.ts'

// Words heard in voices, shown on the video in time with the voice (pro: Captions, Subtitles).

export const DEFAULT_CAPTIONS: CaptionSettings = { look: 'box', place: 'bottom', size: 0.06, color: '#ffffff', highlight: '#ffd43b', font: DEFAULT_FONT }
export const CAPTION_LOOKS: CaptionLook[] = ['box', 'clean', 'lights', 'karaoke', 'pop']

// One line of captions: a few words said together. Times are in the video's seconds.
export interface CaptionLine {
  words: SpokenWord[]
  start: number
  end: number
}

const HEBREW = /[֐-׿יִ-ﭏ]/
export const isRightToLeft = (text: string) => HEBREW.test(text)

// Which way a line of words reads: its first word with letters decides, as in any text.
function lineRightToLeft(words: SpokenWord[]): boolean {
  const first = words.find((w) => /\p{L}/u.test(w.text))
  return !!first && isRightToLeft(first.text)
}

// The words in the order they stand from left to right. A few English words (or numbers) inside a
// Hebrew line keep their own order, and so do Hebrew words inside an English one.
export function wordPlaces(words: SpokenWord[], rtl: boolean): number[] {
  const runs: { own: boolean; at: number[] }[] = []
  words.forEach((word, i) => {
    // A word with no letters, like a number, goes along with the words before it.
    const own = /\p{L}/u.test(word.text) ? isRightToLeft(word.text) === rtl : (runs.at(-1)?.own ?? true)
    const last = runs.at(-1)
    if (last?.own === own) last.at.push(i)
    else runs.push({ own, at: [i] })
  })
  const read = runs.flatMap((run) => (run.own ? run.at : run.at.reverse()))
  return rtl ? read.reverse() : read
}

// Lines break at a pause, or when a line would be too long to read in a glance.
export function captionLines(sound: Sound, maxLetters = 32, maxWords = 7, total = Infinity): CaptionLine[] {
  // A voice that plays again and again shows its words each time round.
  const part = playedLength(sound)
  const until = Math.min(total, sound.until ?? total)
  if (sound.again && part > 0 && Number.isFinite(until)) {
    const { again: _, until: __, skip = 0, ...once } = sound
    const lines: CaptionLine[] = []
    for (let start = sound.start - (skip % part); start < until; start += part) {
      const from = Math.max(0, sound.start - start)
      const length = Math.min(part, until - start) - from
      if (length > 0) lines.push(...captionLines({ ...once, start: start + from, from: sound.from + from, length }, maxLetters, maxWords))
    }
    return lines
  }
  const stop = sound.from + playedLength(sound)
  // A word on the edge shows where most of it is heard, so a voice cut in two never shows it twice.
  const heard = (w: SpokenWord) => {
    const middle = (w.start + w.end) / 2
    return middle >= sound.from && middle < stop
  }
  const words = (sound.words ?? [])
    .filter((w) => heard(w) && w.text.trim())
    .map((w) => ({ text: w.text.trim(), start: w.start - sound.from + sound.start, end: w.end - sound.from + sound.start }))
  const lines: CaptionLine[] = []
  let line: SpokenWord[] = []
  let letters = 0
  const finish = () => {
    if (line.length) lines.push({ words: line, start: line[0].start, end: line[line.length - 1].end })
    line = []
    letters = 0
  }
  for (const word of words) {
    const last = line[line.length - 1]
    const pause = last ? word.start - last.end : 0
    if (line.length && (pause > 0.7 || letters + word.text.length + 1 > maxLetters || line.length >= maxWords || /[.!?]$/.test(last.text))) finish()
    line.push(word)
    letters += word.text.length + 1
  }
  finish()
  return lines
}

export function allCaptionLines(sounds: Sound[] | undefined, total = Infinity): CaptionLine[] {
  return (sounds ?? []).filter((s) => s.kind === 'voice' && s.words?.length).flatMap((s) => captionLines(s, undefined, undefined, total)).sort((a, b) => a.start - b.start)
}

// The line showing at a moment: from a moment before its first word to a moment after its last,
// never running into the next line.
export function lineAt(lines: CaptionLine[], time: number): CaptionLine | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const next = lines[i + 1]
    const until = Math.min(line.end + 0.6, next ? next.start : Infinity)
    if (time >= line.start - 0.15 && time < until) return line
  }
  return null
}

// Makes sure the letters of every caption are loaded before a video is made.
export async function loadCaptionFonts(settings: CaptionSettings, lines: CaptionLine[]): Promise<void> {
  const text = lines.map((l) => l.words.map((w) => w.text).join(' ')).join(' ')
  if (text) await loadFont({ font: settings.font, weight: 800, italic: false, size: 16 }, text)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

// Draws the caption showing at `time` on a frame of `width` x `height`.
export function drawCaptions(ctx: CanvasRenderingContext2D, settings: CaptionSettings, lines: CaptionLine[], time: number, width: number, height: number) {
  const line = lineAt(lines, time)
  if (!line) return
  const size = Math.max(8, Math.round(settings.size * height))
  const font = { font: settings.font, weight: 800, italic: false, size }
  // Fonts load in the background while playing; the video file waits for them first.
  void loadFont(font, line.words.map((w) => w.text).join(' '))
  ctx.save()
  ctx.font = cssFont(font)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const rtl = lineRightToLeft(line.words)
  const space = ctx.measureText(' ').width
  // One word at a time: only the word being said.
  const pop = settings.look === 'pop'
  const current = line.words.findIndex((w, i) => time < (line.words[i + 1]?.start ?? Infinity) && time >= w.start - 0.05)
  const shown = pop ? (current >= 0 ? [line.words[current]] : [line.words[0]]) : line.words
  const widths = shown.map((w) => {
    ctx.direction = isRightToLeft(w.text) ? 'rtl' : 'ltr'
    return ctx.measureText(w.text).width
  })
  const total = widths.reduce((a, b) => a + b, 0) + space * (shown.length - 1)
  const scale = Math.min(1, (width * 0.9) / Math.max(1, total))
  const y = settings.place === 'top' ? height * 0.12 : settings.place === 'middle' ? height * 0.5 : height * 0.86
  const cx = width / 2
  ctx.translate(cx, y)
  ctx.scale(scale, scale)
  const left = -total / 2
  const padX = size * 0.45
  const padY = size * 0.28
  if (settings.look === 'box') {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)'
    roundRect(ctx, left - padX, -size / 2 - padY, total + padX * 2, size + padY * 2, size * 0.3)
    ctx.fill()
  }
  let x = left
  for (const i of wordPlaces(shown, rtl)) {
    const word = shown[i]
    const w = widths[i]
    const wx = x
    const said = time >= word.start
    const saying = said && time < (shown[i + 1]?.start ?? word.end + 0.3)
    ctx.direction = isRightToLeft(word.text) ? 'rtl' : 'ltr'
    ctx.textAlign = ctx.direction === 'rtl' ? 'right' : 'left'
    const drawAt = ctx.direction === 'rtl' ? wx + w : wx
    let color = settings.color
    let grow = 1
    if (settings.look === 'lights' && saying) color = settings.highlight
    if (settings.look === 'karaoke') color = said ? settings.highlight : settings.color
    if (pop) {
      const p = Math.min(1, Math.max(0, (time - word.start) / 0.12))
      grow = 0.7 + 0.3 * (1 - (1 - p) ** 3)
    }
    ctx.save()
    if (grow !== 1) {
      ctx.translate(wx + w / 2, 0)
      ctx.scale(grow, grow)
      ctx.translate(-(wx + w / 2), 0)
    }
    if (settings.look !== 'box') {
      // An outline and a soft shadow keep the words readable on any picture.
      ctx.lineJoin = 'round'
      ctx.lineWidth = size * 0.16
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
      ctx.shadowBlur = size * 0.2
      ctx.strokeText(word.text, drawAt, 0)
      ctx.shadowColor = 'transparent'
    }
    ctx.fillStyle = color
    ctx.fillText(word.text, drawAt, 0)
    ctx.restore()
    x += w + space
  }
  ctx.restore()
}

// The words as a subtitles file (.srt), which video sites and players can show.
export function srtOf(lines: CaptionLine[]): string {
  const time = (s: number) => {
    const ms = Math.max(0, Math.round(s * 1000))
    const h = Math.floor(ms / 3600000)
    const m = Math.floor((ms % 3600000) / 60000)
    const sec = Math.floor((ms % 60000) / 1000)
    const pad = (n: number, l = 2) => String(n).padStart(l, '0')
    return `${pad(h)}:${pad(m)}:${pad(sec)},${pad(ms % 1000, 3)}`
  }
  return lines.map((line, i) => `${i + 1}\n${time(line.start)} --> ${time(Math.min(line.end + 0.3, lines[i + 1]?.start ?? Infinity))}\n${line.words.map((w) => w.text).join(' ')}\n`).join('\n')
}
