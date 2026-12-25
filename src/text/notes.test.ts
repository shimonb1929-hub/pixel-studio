import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createId, duplicateLayer } from '../editor/document.ts'
import { addPage, allPages, copyPageLayers } from '../editor/pages.ts'
import { pasteThings, takeThings } from '../editor/things.ts'
import type { EditorDocument, Layer, SpanStyle, TextLayer, TextStyle } from '../editor/types.ts'
import { stubLetters } from './evenLetters.ts'
import { addNote, loneNote, noteRuns, noteWords } from './notes.ts'
import { DEFAULT_TEXT_STYLE } from './presets.ts'
import { paragraphLook, styleRange } from './spans.ts'
import { continueText, editFlowPart } from './textFlow.ts'
import { changeText, fitText, textLayout } from './textLayer.ts'
import { settleText } from './wrapAround.ts'

beforeAll(stubLetters)
afterAll(() => vi.unstubAllGlobals())

const style: TextStyle = { ...DEFAULT_TEXT_STYLE, size: 20, lineHeight: 1 }
const text = (id: string, words: string, more: Partial<TextLayer> = {}): TextLayer =>
  fitText({ id, kind: 'text', name: id, visible: true, opacity: 1, locked: false, adjust: null, box: { cx: 150, cy: 100, width: 200, height: 20, rotation: 0 }, text: words, style, wrap: true, ...more })
const design = (layers: Layer[]): EditorDocument => ({ ...page(), layers, activeLayerId: layers[0]?.id ?? '' })
const page = (): EditorDocument => ({ id: 'd', name: 'd', width: 600, height: 500, background: '#ffffff', layers: [], activeLayerId: '', selection: null })
const texts = (doc: EditorDocument) => allPages(doc).flatMap((p) => p.layers.filter((l): l is TextLayer => l.kind === 'text'))
const plain = (doc: EditorDocument) => texts(doc).filter((l) => !l.noteOf)
const notes = (doc: EditorDocument) => texts(doc).filter((l) => l.noteOf)
const markers = (layer: TextLayer) => textLayout(layer).markers?.map((m) => m.text)

// A text with a note after its first word.
function withNote(): { doc: EditorDocument; noteId: string } {
  const made = addNote(design([text('a', 'One two')]), 'a', 3, 'Note')!
  const doc = settleText(made.doc)
  return { noteId: made.noteId, doc: { ...doc, layers: doc.layers.map((l) => (l.id === made.noteId && l.kind === 'text' ? changeText(l, { text: `${l.text}About one` }) : l)) } }
}

describe('notes', () => {
  it('goes where the cursor was, also when the words just typed ran on into the next box', () => {
    const words = Array.from({ length: 8 }, (_, i) => `line ${i}`).join('\n')
    let doc = settleText(continueText(design([text('a', words)]), 'a', 10)!.doc)
    const first = plain(doc)[0]
    const typed = `${first.text}\nmore one\nmore two`
    doc = editFlowPart(doc, 'a', typed, first.spans)
    expect(plain(doc)[0].text.length).toBeLessThan(typed.length)
    doc = settleText(addNote(doc, 'a', typed.length, 'Note')!.doc)
    const story = plain(doc)[0].flow!.full
    expect(story).toBe('line 0\nline 1\nline 2\nline 3\nmore one\nmore two1\nline 4\nline 5\nline 6\nline 7')
    expect(notes(doc)).toHaveLength(1)
  })

  it('goes under the words of a last box that holds more than its height', () => {
    const words = Array.from({ length: 8 }, (_, i) => `line ${i}`).join('\n')
    let doc = settleText(continueText(design([text('a', words)]), 'a', 10)!.doc)
    const last = plain(doc)[1]
    doc = editFlowPart(doc, last.id, `${last.text}\n${Array.from({ length: 6 }, (_, i) => `more ${i}`).join('\n')}`, last.spans)
    doc = settleText(addNote(doc, last.id, 4, 'Note')!.doc)
    const box = plain(doc)[1].box
    expect(Math.abs(box.height)).toBeGreaterThan(plain(doc)[1].flow!.height)
    const note = notes(doc)[0].box
    expect(note.cy - note.height / 2).toBeGreaterThan(box.cy + box.height / 2)
    expect(note.cy + note.height / 2).toBeLessThanOrEqual(doc.height)
    // Settled: nothing goes on moving.
    expect(settleText(doc)).toBe(doc)
  })

  it('lines up its number like the paragraph it starts', () => {
    const list: SpanStyle = { list: 'bullet' }
    const doc = settleText(addNote(design([text('a', 'Title\nPoint\nEnd', { spans: [{ start: 6, end: 12, style: list }] })]), 'a', 6, 'Note')!.doc)
    const [made] = plain(doc)
    expect(made.text).toBe('Title\n1Point\nEnd')
    expect([0, 6, 13].map((at) => paragraphLook(made.spans, made.style, made.text, at).list ?? null)).toEqual([null, 'bullet', null])
  })

  it('goes along with a text that is cut and pasted, on another page or in another design', () => {
    const { doc } = withNote()
    const things = takeThings(doc, ['a'])
    for (const to of [addPage({ ...doc, layers: doc.layers.filter((l) => l.id !== 'a') }), page()]) {
      const pasted = settleText(pasteThings(to, things).doc)
      expect(plain(pasted).map((l) => l.text)).toEqual(['One1 two'])
      expect(notes(pasted).map((l) => l.text)).toEqual(['1 About one'])
    }
    // Pasted beside the first one, each has a note of its own.
    const both = settleText(pasteThings(doc, things).doc)
    expect(plain(both).map((l) => l.text)).toEqual(['One1 two', 'One2 two'])
    expect(notes(both).map((l) => l.text).sort()).toEqual(['1 About one', '2 About one'])
  })

  it('is ordinary words when it is copied without its text', () => {
    const { doc, noteId } = withNote()
    const pasted = settleText(pasteThings(page(), takeThings(doc, [noteId])).doc)
    expect(texts(pasted).map((l) => [l.text, l.noteOf])).toEqual([['About one', undefined]])
    expect(noteRuns(texts(pasted)[0].spans)).toEqual([])
    // Copied together with its text it stays a note.
    const things = takeThings(doc, ['a', noteId])
    expect(things.layers.map((l) => l.kind === 'text' && l.text)).toEqual(['One1 two'])
    const note = doc.layers.find((l) => l.id === noteId) as TextLayer
    expect(loneNote(note, doc.layers)).toBe(note)
    const copy = settleText({ ...doc, layers: [...doc.layers, duplicateLayer(loneNote(note, [note]))] })
    expect(plain(copy).map((l) => l.text)).toEqual(['One1 two', 'About one'])
    expect(notes(copy).map(noteWords)).toEqual(['About one'])
  })
})

describe('a paragraph that goes on in the next box', () => {
  const words = 'aaaaaaaa bbbbbbbb cccccccc dddddddd eeeeeeee ffffffff gggggggg hhhhhhhh\nend'
  const aligns = (d: EditorDocument) => plain(d).map((l) => textLayout(l).lines.map((line) => line.x > 0))

  it('lines up the same way in both when it is changed in either one', () => {
    const doc = settleText(continueText(design([text('a', words)]), 'a', 10)!.doc)
    const [first, second] = plain(doc)
    expect(second.text.startsWith('gggg')).toBe(true)
    const middle = (l: TextLayer) => styleRange(l.spans, l.style, l.text.length, 0, l.text.indexOf('\n') < 0 ? l.text.length : l.text.indexOf('\n') + 1, { align: 'center' })
    expect(aligns(doc).flat()).not.toContain(true)
    for (const box of [first, second]) expect(aligns(editFlowPart(doc, box.id, box.text, middle(box)))).toEqual([[true, true, true], [true, false]])
    // Typing plain words changes nothing about it.
    expect(aligns(editFlowPart(doc, second.id, `x${second.text}`, second.spans)).flat()).not.toContain(true)
  })
})

it('keeps the empty line at the end of a text that runs on through boxes', () => {
  let doc = settleText(continueText(design([text('a', 'one\ntwo\nthree\nfour')]), 'a', 10)!.doc)
  const [first, second] = plain(doc)
  doc = editFlowPart(doc, second.id, `${second.text}\n`)
  expect(plain(doc)[1].text).toBe('three\nfour\n')
  doc = editFlowPart(doc, second.id, 'three\nfour\nfive')
  expect(editFlowPart(doc, first.id, 'One\ntwo').layers.map((l) => l.kind === 'text' && l.text)).toEqual(['One\ntwo', 'three\nfour\nfive'])
})

it('copies a page with the first and last box of a text, and the words between keep their looks', () => {
  const words = 'one\ntwo\nthree\nfour\nfive\nsix'
  let doc = settleText(continueText(design([text('a', words, { spans: [{ start: 8, end: 13, style: { italic: true } }] })]), 'a', 10)!.doc)
  doc = settleText(continueText({ ...doc, layers: doc.layers.map((l) => (l.kind === 'text' && l.flow ? { ...l, flow: { ...l.flow, height: 40 } } : l)) }, plain(doc)[1].id, 10)!.doc)
  const [first, middle, last] = plain(doc)
  expect(middle.text).toContain('three')
  const copies = settleText({ ...page(), layers: copyPageLayers([first, last]) })
  expect(plain(copies).map((l) => l.text).join('\n')).toBe(words)
  const { full, looks } = plain(copies)[0].flow!
  expect(looks!.map((s) => [full.slice(s.start, s.end), s.style])).toEqual([['three', { italic: true }]])
})

describe('Hebrew text running on into another box', () => {
  const story = (words: string, more: Partial<TextLayer> = {}) => settleText(continueText(design([text('a', words, { box: { cx: 400, cy: 100, width: 200, height: 20, rotation: 0 }, ...more })]), 'a', 10)!.doc)

  it('keeps counting its list with the same letters on the same side when a point starts with an English word', () => {
    const [first, second] = plain(story('אחת\nשתים\nשלוש\nWord ארבע\nחמש\nשש', { style: { ...style, list: 'letter' } }))
    expect(markers(first)).toEqual(['א.', 'ב.', 'ג.'])
    expect(second.text.startsWith('Word')).toBe(true)
    expect(markers(second)).toEqual(['ד.', 'ה.', 'ו.'])
    expect(textLayout(second).markers![0].x).toBe(textLayout(first).markers![0].x)
  })

  it('keeps lines with only numbers on the right', () => {
    const [first, second] = plain(story('מחירים\n100\n200\n300'))
    expect(second.text).toBe('200\n300')
    expect(textLayout(first).lines[1].x).toBe(170)
    expect(textLayout(second).lines.map((l) => l.x)).toEqual([170, 170])
  })
})

describe('ids of another visit', () => {
  it('never come up again, so a new story is never mixed up with a saved one', async () => {
    const first = Array.from({ length: 200 }, () => createId('story'))
    vi.resetModules()
    const later = (await import('../editor/document.ts')).createId
    const again = Array.from({ length: 200 }, () => later('story'))
    expect(first.filter((id) => again.includes(id))).toEqual([])
  })
})
