import { describe, expect, it } from 'vitest'
import { addStep, noSteps, stepBack, stepForward, typingKind } from './typingSteps.ts'

// Types letters one by one, `gap` milliseconds apart.
function type(from: string, letters: string, gap: number) {
  let steps = noSteps<string>()
  let text = from
  let now = 0
  for (const letter of letters) {
    const next = text + letter
    const { kind, split } = typingKind(text, next)
    steps = addStep(steps, { state: text, pick: null }, kind, (now += gap), split)
    text = next
  }
  return { steps, text }
}

describe('undo while typing', () => {
  it('takes back what was typed in one go as one step, and brings it back', () => {
    const { steps, text } = type('', 'Hello', 100)
    const back = stepBack(steps, { state: text, pick: null })!
    expect(back.to.state).toBe('')
    expect(stepBack(back.steps, back.to)).toBeNull()
    expect(stepForward(back.steps, back.to)!.to.state).toBe('Hello')
  })

  it('starts a new step after a stop, and between words in long typing', () => {
    expect(type('', 'Hello', 1500).steps.past).toHaveLength(5)
    const long = type('', 'one two three four five six seven eight nine ten eleven', 50).steps.past
    expect(long.length).toBe(2)
    expect(long[1].state.endsWith(' ')).toBe(true)
  })

  it('starts a new step at a new line', () => {
    expect(type('', 'ab\ncd', 10).steps.past.map((s) => s.state)).toEqual(['', 'ab'])
  })

  it('keeps a paste, deleting and a new look apart from typing', () => {
    expect(typingKind('ab', 'abcd').kind).toBeNull()
    expect(typingKind('ab', 'a').kind).toBe('delete')
    let { steps } = type('', 'ab', 10)
    steps = addStep(steps, { state: 'ab', pick: { start: 0, end: 2 } }, null, 30)
    steps = addStep(steps, { state: 'AB', pick: null }, null, 40)
    expect(steps.past.map((s) => s.state)).toEqual(['', 'ab', 'AB'])
  })

  it('forgets what was taken back once something new is typed', () => {
    const { steps, text } = type('', 'ab', 10)
    const back = stepBack(steps, { state: text, pick: null })!
    expect(addStep(back.steps, back.to, 'type', 50).future).toEqual([])
  })
})
