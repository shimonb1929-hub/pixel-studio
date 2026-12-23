// Undo and redo while typing. The browser's own undo loses its way as soon as the typing box is
// drawn again (a word made bold, a list, a new paragraph), and knows nothing about colors, fonts or
// sizes, so while text is typed every change is kept here: a word at a time, and each change of look
// or place on its own.

export interface TypingHistory<T> {
  past: T[]
  future: T[]
  // What the last step was, and when: letters typed one after the other are one step.
  last: { key: string; time: number } | null
}

const MERGE_MS = 1000
const MAX_STEPS = 300

export function emptyTyping<T>(): TypingHistory<T> {
  return { past: [], future: [], last: null }
}

// Keeps how things were before a change. Changes with the same `key` right after each other are one
// step; without a key, every change is a step of its own.
export function keepStep<T>(history: TypingHistory<T>, before: T, key: string | null, now: number): TypingHistory<T> {
  const goesOn = key !== null && history.last?.key === key && now - history.last.time < MERGE_MS && history.past.length > 0
  return { past: goesOn ? history.past : [...history.past, before].slice(-MAX_STEPS), future: [], last: key === null ? null : { key, time: now } }
}

// Goes one step back: what to show now, and the history after it. Null when nothing is left.
export function stepBack<T>(history: TypingHistory<T>, now: T): { history: TypingHistory<T>; shown: T } | null {
  if (!history.past.length) return null
  return { history: { past: history.past.slice(0, -1), future: [now, ...history.future], last: null }, shown: history.past[history.past.length - 1] }
}

export function stepForward<T>(history: TypingHistory<T>, now: T): { history: TypingHistory<T>; shown: T } | null {
  if (!history.future.length) return null
  return { history: { past: [...history.past, now], future: history.future.slice(1), last: null }, shown: history.future[0] }
}

// Which step a change of the letters belongs to: typing and deleting are apart, and each new word or
// line typed starts a new step. Null: a step of its own (something put in or taken out at once).
export function typingKey(before: string, after: string): string | null {
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head++
  let tail = 0
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++
  const added = after.slice(head, after.length - tail)
  const removed = before.length - head - tail
  if (!added) return removed === 1 ? 'delete' : null
  if (removed || added.length > 2 || added.includes('\n')) return null
  // A space goes with the word before it; the letter after it starts the next word's step.
  const words = before.slice(0, head).split(/\s+(?=\S)/).length
  const starts = !/\s/.test(added) && head > 0 && /\s/.test(before[head - 1])
  return `type:${starts ? words + 1 : words}`
}
