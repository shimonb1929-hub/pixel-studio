import { describe, expect, it } from 'vitest'
import { emptyTyping, keepStep, stepBack, stepForward, typingKey, type TypingHistory } from './typingHistory.ts'

// Types letters one after the other, `gap` ms apart, keeping each step.
function type(text: string, letters: string, history: TypingHistory<string>, start = 0, gap = 50): { text: string; history: TypingHistory<string> } {
  let now = start
  for (const letter of letters) {
    const next = text + letter
    history = keepStep(history, text, typingKey(text, next), now)
    text = next
    now += gap
  }
  return { text, history }
}

describe('undo while typing', () => {
  it('goes back a word at a time, in English and Hebrew, and forward again', () => {
    for (const [words, steps] of [['one two three', ['one two ', 'one ', '']], ['שלום לכל העולם', ['שלום לכל ', 'שלום ', '']]] as const) {
      let { text, history } = type('', words, emptyTyping())
      const seen: string[] = []
      for (let back = stepBack(history, text); back; back = stepBack(history, text)) {
        ;({ history, shown: text } = back)
        seen.push(text)
      }
      expect(seen).toEqual(steps)
      for (let on = stepForward(history, text); on; on = stepForward(history, text)) ({ history, shown: text } = on)
      expect(text).toBe(words)
    }
  })

  it('a pause, a new line, deleting and a change of look are steps of their own', () => {
    expect(type('', 'ab', emptyTyping(), 0, 2000).history.past).toEqual(['', 'a'])
    expect(typingKey('one', 'one\n')).toBeNull()
    expect(typingKey('one', 'on')).toBe('delete')
    expect(typingKey('one two', 'one')).toBeNull()
    let history = keepStep(emptyTyping<string>(), 'plain', null, 0)
    history = keepStep(history, 'red', null, 1)
    expect(history.past).toEqual(['plain', 'red'])
  })

  it('typing after going back forgets what was undone', () => {
    const typed = type('', 'one two', emptyTyping())
    const back = stepBack(typed.history, typed.text)!
    expect(stepForward(type(back.shown, 'x', back.history).history, 'one x')).toBeNull()
  })
})
