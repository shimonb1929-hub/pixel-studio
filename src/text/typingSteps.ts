// Undo and redo while typing. The browser's own undo only knows letters, and forgets even those as
// soon as a word is made bold; these steps hold the whole text: its words, looks, lists and place.

export interface TypingStep<T> {
  state: T
  // The letters picked (or where the cursor was).
  pick: { start: number; end: number } | null
}

export interface TypingSteps<T> {
  past: TypingStep<T>[]
  future: TypingStep<T>[]
  // What the last step was, so typing on or sliding on belongs to it.
  kind: string | null
  at: number
  letters: number
}

const MOST = 200
// Stopping this long starts a new step.
const PAUSE = 1000
// Long typing without a stop is cut into steps between words.
const LONG = 40

export function noSteps<T>(): TypingSteps<T> {
  return { past: [], future: [], kind: null, at: 0, letters: 0 }
}

// What changed the words: letters typed or taken away one by one belong together, anything else (a
// paste, a corrected word) is a step of its own. `split` says where a new step may start (at a new
// word, in long typing) or does start (at a new line).
export type Split = 'may' | 'does' | null
export function typingKind(before: string, after: string): { kind: string | null; split: Split } {
  const by = after.length - before.length
  if (by === -1) return { kind: 'delete', split: null }
  if (by !== 1) return { kind: null, split: null }
  let at = 0
  while (at < before.length && before[at] === after[at]) at++
  return { kind: 'type', split: after[at] === '\n' ? 'does' : at > 0 && /\s/.test(after[at - 1]) && !/\s/.test(after[at]) ? 'may' : null }
}

// Remembers how things were before a change. Changes of the same `kind` soon after each other are one step.
export function addStep<T>(steps: TypingSteps<T>, before: TypingStep<T>, kind: string | null, now: number, split: Split = null): TypingSteps<T> {
  const goesOn = kind !== null && kind === steps.kind && now - steps.at < PAUSE && steps.past.length > 0 && split !== 'does' && !(split === 'may' && steps.letters >= LONG)
  if (goesOn) return { ...steps, future: [], at: now, letters: steps.letters + 1 }
  return { past: [...steps.past, before].slice(-MOST), future: [], kind, at: now, letters: 1 }
}

export function stepBack<T>(steps: TypingSteps<T>, current: TypingStep<T>): { steps: TypingSteps<T>; to: TypingStep<T> } | null {
  const to = steps.past[steps.past.length - 1]
  return to ? { to, steps: { past: steps.past.slice(0, -1), future: [...steps.future, current], kind: null, at: 0, letters: 0 } } : null
}

export function stepForward<T>(steps: TypingSteps<T>, current: TypingStep<T>): { steps: TypingSteps<T>; to: TypingStep<T> } | null {
  const to = steps.future[steps.future.length - 1]
  return to ? { to, steps: { past: [...steps.past, current], future: steps.future.slice(0, -1), kind: null, at: 0, letters: 0 } } : null
}
