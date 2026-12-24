import { describe, expect, it } from 'vitest'
import type { SpanStyle, TextLayer, TextStyle } from '../editor/types.ts'
import { countOn, countsOn, listKey, listRange, movePoints, styleParagraphs } from './listPoints.ts'
import { paragraphLook } from './spans.ts'

const style: TextStyle = { font: 'inter', size: 20, weight: 400, italic: false, color: '#111111', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }
const layer = (rows: [string, SpanStyle?][]): TextLayer => {
  const text = rows.map(([words]) => words).join('\n')
  let at = 0
  const spans = rows.flatMap(([words, look]) => {
    const start = at
    at = Math.min(text.length, at + words.length + 1)
    return look && at > start ? [{ start, end: at, style: look }] : []
  })
  return { id: 'a', kind: 'text', name: 'Text', visible: true, opacity: 1, locked: false, text, style, spans, wrap: false, box: { cx: 100, cy: 100, width: 200, height: 50, rotation: 0 } } as unknown as TextLayer
}
const looks = (l: TextLayer) => {
  let at = 0
  return l.text.split('\n').map((words) => {
    const { list, level } = paragraphLook(l.spans, l.style, l.text, at, l.emptyEnd)
    at += words.length + 1
    return list ? `${list}${level ?? 0}` : ''
  })
}
const dot: SpanStyle = { list: 'bullet' }
const one: SpanStyle = { list: 'number' }

describe('lists while typing', () => {
  it('Tab and Shift+Tab move points under each other and back out', () => {
    const list = layer([['Title'], ['a', dot], ['b', dot], ['c', dot]])
    const under = listKey(list, 'tab', 8, 8)!
    expect(looks(under)).toEqual(['', 'bullet0', 'bullet1', 'bullet0'])
    expect(looks(listKey(under, 'back-tab', 9, 9)!)).toEqual(looks(list))
    // Several points picked move together; plain words among them stay.
    expect(looks(listKey(list, 'tab', 0, 12)!)).toEqual(['', 'bullet1', 'bullet1', 'bullet1'])
    // In the middle of a point, and in plain words, Tab does what it always does.
    expect(listKey(list, 'tab', 9, 9)).toBeNull()
    expect(listKey(list, 'tab', 0, 0)).toBeNull()
    let deep = list
    for (let i = 0; i < 9; i++) deep = movePoints(deep, 8, 8, 1)
    expect(looks(deep)[2]).toBe('bullet5')
  })

  it('Enter on an empty point ends the list there, even on the last line, which has no letters yet', () => {
    const list = layer([['a', dot], ['b', { ...dot, level: 1 }], ['']])
    expect(looks(list)).toEqual(['bullet0', 'bullet1', 'bullet1'])
    const out = listKey(list, 'enter', 4, 4)!
    expect(looks(out)).toEqual(['bullet0', 'bullet1', 'bullet0'])
    const ended = listKey(out, 'enter', 4, 4)!
    expect(looks(ended)).toEqual(['bullet0', 'bullet1', ''])
    expect(listKey(ended, 'enter', 4, 4)).toBeNull()
    expect(listKey(list, 'enter', 1, 1)).toBeNull()
    // Backspace at the start of a point takes its dot away first.
    expect(looks(listKey(layer([['a', dot], ['b', dot]]), 'backspace', 2, 2)!)).toEqual(['bullet0', ''])
  })

  it('a list chosen on a new line starts there, and in mixed text changes only the list the cursor is in', () => {
    expect(listRange(layer([['a'], ['b']]), 1)).toBeNull()
    const fresh = layer([['Title'], ['']])
    expect(listRange(fresh, 6)).toEqual({ start: 6, end: 6 })
    expect(looks(styleParagraphs(fresh, { start: 6, end: 6 }, dot))).toEqual(['', 'bullet0'])
    const mixed = layer([['Title'], ['a', dot], ['b', dot], ['End']])
    expect(listRange(mixed, 7)).toEqual({ start: 6, end: 10 })
    expect(listRange(mixed, 11)).toEqual({ start: 10, end: 13 })
  })

  it('a list after plain words can go on counting from the one before', () => {
    const two = layer([['a', one], ['words'], ['b', one], ['c', one]])
    expect(countsOn(two, 0)).toBeNull()
    expect(countsOn(two, 10)).toBe(false)
    expect(countsOn(countOn(two, 10, true), 8)).toBe(true)
  })

  it('works on an empty first line', () => {
    const text = layer([[''], ['words']])
    expect(listRange(text, 0)).toEqual({ start: 0, end: 1 })
    expect(looks(styleParagraphs(text, { start: 0, end: 1 }, dot))).toEqual(['bullet0', ''])
  })
})
