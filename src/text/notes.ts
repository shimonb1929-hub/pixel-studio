import { t } from '../i18n/i18n.ts'
import { createId } from '../editor/document.ts'
import { hebrewNumber } from './layout.ts'
import { allPages, mapPages, pageIndex, replacePages } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, Layer, NoteOf, ShapeLayer, TextLayer, TextSpan } from '../editor/types.ts'
import { lookAt, PARAGRAPH_KEYS, replaceSpans, wholeParagraphs } from './spans.ts'
import { changeStories } from './textFlow.ts'
import { changeText, fitText, textName } from './textLayer.ts'
import { readsRtl } from './fillPages.ts'

// Notes at the bottom of the page (pro: Footnotes). A small raised number in a text (letters with a
// `note` in their look) belongs to a text of its own at the bottom of the same page. After every
// change the numbers count again from the first page to the last, and every note goes to the bottom
// of the page its number is on, with a thin line above the first one. Text running from box to box
// keeps out of the way of the notes, so what they push out goes on in the next box.

// How big the words of a note are next to the text they belong to.
const NOTE_SIZE = 0.8
// Room between two notes, and above the first one, as a share of a note's line.
const NOTE_GAP = 0.25
const LINE_ROOM = 0.9

interface Run {
  id: string
  start: number
  end: number
}

// The note numbers in a text, in order. A number typed into is one number, not two.
export function noteRuns(spans: TextSpan[] | undefined): Run[] {
  const runs: Run[] = []
  for (const { start, end, style } of spans ?? []) {
    if (!style.note) continue
    const last = runs.at(-1)
    if (last && last.id === style.note && last.end === start) last.end = end
    else runs.push({ id: style.note, start, end })
  }
  return runs
}

export const isNote = (layer: Layer): layer is TextLayer & { noteOf: NoteOf } => layer.kind === 'text' && !!layer.noteOf
const hasMarks = (layer: Layer): layer is TextLayer => layer.kind === 'text' && !layer.noteOf && !!layer.spans?.some((s) => s.style.note)

export function usesNotes(doc: EditorDocument): boolean {
  return allPages(doc).some((page) => page.layers.some((l) => isNote(l) || hasMarks(l) || (l.kind === 'shape' && l.noteLine)))
}

interface Mark {
  id: string
  page: number
  text: TextLayer
}

const topOf = (l: TextLayer) => l.box.cy - Math.abs(l.box.height) / 2
const leftOf = (l: TextLayer) => l.box.cx - Math.abs(l.box.width) / 2

// Every note number of the design in the order it is read: page by page, down the page, and the
// boxes of one story one after another.
function marksOf(pages: DesignPage[]): Mark[] {
  return pages.flatMap((page, i) => {
    const texts = page.layers.filter(hasMarks)
    const rtl = texts.length > 0 && readsRtl(texts[0].flow?.full ?? texts[0].text, texts[0].style.direction)
    texts.sort((a, b) => {
      if (a.flow && b.flow && a.flow.story === b.flow.story) return a.flow.index - b.flow.index
      const down = topOf(a) - topOf(b)
      return Math.abs(down) > a.style.size ? down : (a.box.cx - b.box.cx) * (rtl ? -1 : 1)
    })
    return texts.flatMap((text) => noteRuns(text.spans).map(({ id }) => ({ id, page: i, text })))
  })
}

// A text with its note numbers said again: `say` gives each its number, or null to take it out.
function retell(text: string, spans: TextSpan[] | undefined, say: (run: Run, nth: number) => string | null): { text: string; changes: { start: number; end: number; length: number }[] } | null {
  const changes: { start: number; end: number; length: number }[] = []
  let out = ''
  let at = 0
  noteRuns(spans).forEach((run, n) => {
    const now = say(run, n) ?? ''
    if (text.slice(run.start, run.end) === now) return
    out += text.slice(at, run.start) + now
    at = run.end
    changes.push({ start: run.start, end: run.end, length: now.length })
  })
  return changes.length ? { text: out + text.slice(at), changes } : null
}

// Every number belongs to one note and every note to one number. A copied number gets a copy of its
// note, a number whose note was deleted goes away, and so does a note whose number was deleted.
function pairUp(doc: EditorDocument): EditorDocument {
  const notes = new Map<string, TextLayer>()
  const twice: { note: TextLayer; id: string }[] = []
  for (const page of allPages(doc)) {
    for (const layer of page.layers) {
      if (!isNote(layer)) continue
      if (notes.has(layer.noteOf.id)) twice.push({ note: layer, id: layer.noteOf.id })
      else notes.set(layer.noteOf.id, layer)
    }
  }
  const seen = new Set<string>()
  const renamed = new Map<string, NoteOf>()
  const added = new Map<string, TextLayer[]>()
  // Boxes of one story each say the looks of their own part, so numbers are changed box by box.
  const remark = (layer: Layer): Layer => {
    if (!hasMarks(layer)) return layer
    let changed = false
    const spans: TextSpan[] = []
    let last: { id: string; end: number; as: string } | null = null
    for (const span of layer.spans!) {
      const id = span.style.note
      if (!id) {
        spans.push(span)
        continue
      }
      // Letters typed in the middle of a number leave its two halves behind: the first one counts.
      const same: string | null = last && last.id === id && span.start - last.end <= 3 ? last.as : null
      let as: string = same ?? id
      if (!same) {
        if (seen.has(id) && notes.has(id)) {
          as = createId('note')
          const ready = twice.findIndex((t) => t.id === id)
          if (ready >= 0) renamed.set(twice.splice(ready, 1)[0].note.id, { ...notes.get(id)!.noteOf!, id: as })
          else added.set(layer.id, [...(added.get(layer.id) ?? []), { ...notes.get(id)!, id: createId('layer'), noteOf: { ...notes.get(id)!.noteOf!, id: as } }])
        }
        seen.add(as)
      }
      last = { id, end: span.end, as }
      if (as === id) spans.push(span)
      else {
        changed = true
        spans.push({ ...span, style: { ...span.style, note: as } })
      }
    }
    return changed ? { ...layer, spans } : layer
  }
  const next = mapPages(doc, (layers) => {
    let changed = false
    const made = layers.map((l) => {
      const now = remark(l)
      if (now !== l) changed = true
      return now
    })
    return changed ? made : layers
  })
  return mapPages(next, (layers) => {
    let changed = false
    const kept = layers.flatMap((l): Layer[] => {
      const more = added.get(l.id) ?? []
      if (more.length) changed = true
      if (!isNote(l)) return more.length ? [l, ...more] : [l]
      const noteOf = renamed.get(l.id)
      if (noteOf) {
        changed = true
        return [{ ...l, noteOf }]
      }
      if (seen.has(l.noteOf.id) && !twice.some((t) => t.note.id === l.id)) return [l]
      changed = true
      return []
    })
    return changed ? kept : layers
  })
}

// The numbers in the texts and at the start of the notes, counted again.
function countAgain(doc: EditorDocument): EditorDocument {
  const pages = allPages(doc)
  const notes = new Map(pages.flatMap((p) => p.layers.filter(isNote).map((l) => [l.noteOf.id, l] as const)))
  const letters = [...notes.values()].some((l) => l.noteOf.letters)
  const numbers = new Map<string, string>()
  for (const { id } of marksOf(pages)) {
    if (!notes.has(id) || numbers.has(id)) continue
    const n = numbers.size + 1
    numbers.set(id, letters ? hebrewNumber(n) : String(n))
  }
  // Only the first piece of a number says it.
  const say = () => {
    const said = new Set<string>()
    return ({ id }: Run) => (said.has(id) ? null : (said.add(id), numbers.get(id) ?? null))
  }
  const told = changeStories(doc, (text, spans, boxes) => {
    const now = retell(text, spans, say())
    return now && { text: now.text, spans: replaceSpans(spans, boxes[0].style, text.length, now.changes) }
  })
  return mapPages(told, (layers) => {
    let changed = false
    const next = layers.map((layer) => {
      if (layer.kind !== 'text') return layer
      if (isNote(layer)) {
        const own = numberedNote(layer, numbers.get(layer.noteOf.id) ?? '')
        const now = !!own.noteOf.letters === letters ? own : { ...own, noteOf: withLetters(own.noteOf, letters) }
        if (now !== layer) changed = true
        return now
      }
      if (layer.flow || !hasMarks(layer)) return layer
      const now = retell(layer.text, layer.spans, say())
      if (!now) return layer
      changed = true
      return changeText(layer, { text: now.text, spans: replaceSpans(layer.spans, layer.style, layer.text.length, now.changes) })
    })
    return changed ? next : layers
  })
}

function withLetters(note: NoteOf, on: boolean): NoteOf {
  const { letters: _, ...rest } = note
  return on ? { ...rest, letters: true } : rest
}

// A note starting with its number, whatever was typed over it.
function numberedNote(layer: TextLayer & { noteOf: NoteOf }, number: string): TextLayer & { noteOf: NoteOf } {
  const { id } = layer.noteOf
  const runs = noteRuns(layer.spans)
  if (runs.length === 1 && runs[0].start === 0 && layer.text.slice(0, runs[0].end) === number && layer.text[number.length] === ' ') return layer
  const bare = retell(layer.text, layer.spans, () => null) ?? { text: layer.text, changes: [] }
  const looks = replaceSpans(layer.spans, layer.style, layer.text.length, bare.changes) ?? []
  const words = bare.text.replace(/^ /, '')
  const shift = number.length + 1 - (bare.text.length - words.length)
  const spans: TextSpan[] = [
    { start: 0, end: number.length, style: { raise: 'up', note: id } },
    ...looks.map((s) => ({ ...s, start: Math.max(number.length + 1, s.start + shift), end: s.end + shift })),
  ]
  return changeText(layer, { text: `${number} ${words}`, spans }) as TextLayer & { noteOf: NoteOf }
}

// A copy of a note without the text its number is in: ordinary words, as a note can't be without its
// number. `others` are the things copied with it.
export function loneNote(layer: Layer, others: Layer[]): Layer {
  if (!isNote(layer) || others.some((l) => hasMarks(l) && noteRuns(l.spans).some((run) => run.id === layer.noteOf.id))) return layer
  const { noteOf: _, ...plain } = layer
  const from = layer.text.length - layer.text.replace(/^\S* /, '').length
  const at = noteRuns(layer.spans)[0]?.start === 0 ? from : 0
  const spans = (layer.spans ?? []).flatMap((s) => (s.end > at ? [{ ...s, start: Math.max(0, s.start - at), end: s.end - at }] : []))
  return changeText(plain, { text: layer.text.slice(at), spans })
}

// The words of a note without its number.
export function noteWords(layer: TextLayer): string {
  const run = noteRuns(layer.spans)[0]
  return run?.start === 0 ? layer.text.slice(run.end).trim() : layer.text.trim()
}

// Where the notes of a page go: as wide as the text they belong to (all of its columns on the page),
// down to where its boxes end, or a margin above the edge of the page.
function noteRoom(doc: EditorDocument, page: DesignPage, texts: TextLayer[]): { x: number; width: number; bottom: number } {
  const boxes = page.layers.filter((l): l is TextLayer => l.kind === 'text' && !l.noteOf && texts.some((t) => t.id === l.id || (!!t.flow && t.flow.story === l.flow?.story)))
  const x = Math.max(0, Math.min(...boxes.map(leftOf)))
  const right = Math.min(page.width, Math.max(...boxes.map((b) => leftOf(b) + Math.abs(b.box.width))))
  const margin = doc.layout?.margin || Math.max(page.height * 0.03, Math.min(page.height * 0.08, x))
  // A story's last box can be shorter than the page: the notes still go where its other boxes end.
  const stories = new Set(boxes.flatMap((b) => (b.flow ? [b.flow.story] : [])))
  const alike = stories.size ? allPages(doc).filter((p) => p.height === page.height) : []
  const ends = alike.flatMap((p) => p.layers.flatMap((l) => (l.kind === 'text' && l.flow && stories.has(l.flow.story) ? [topOf(l) + l.flow.height] : [])))
  const bottom = ends.length ? Math.min(page.height, Math.max(...ends)) : page.height - margin
  return { x, width: Math.max(page.width * 0.1, right - x), bottom }
}

// Where the words these notes belong to stop on a page. The last box of a story holds all that is left,
// so its words can go on past where the notes would be: then the notes go under them.
function wordsEnd(page: DesignPage, texts: TextLayer[]): number {
  const ends = page.layers.flatMap((l) => {
    if (l.kind !== 'text' || l.noteOf || l.box.rotation !== 0) return []
    if (!texts.some((t) => t.id === l.id || (!!t.flow && t.flow.story === l.flow?.story))) return []
    // A box that runs on into another one already leaves room for the notes.
    if (l.flow && l.flow.end < l.flow.full.length) return []
    return [topOf(l) + Math.abs(fitText(l).box.height)]
  })
  return Math.max(0, ...ends)
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.05

// Every note on its page, one under the other. `later` holds the notes that go on a page after their
// number's, because there's no room for both on one page.
function placeNotes(doc: EditorDocument, later: Map<string, number>): EditorDocument {
  const pages = allPages(doc)
  const marks = marksOf(pages)
  const notes = new Map(pages.flatMap((p, i) => p.layers.filter(isNote).map((note) => [note.noteOf.id, { note, page: i }] as const)))
  let changed = false
  const next = pages.map((page, i): DesignPage => {
    const here = marks.filter((m) => notes.has(m.id) && (later.get(m.id) ?? m.page) === i)
    const oldLine = page.layers.find((l): l is ShapeLayer => l.kind === 'shape' && !!l.noteLine)
    if (here.length === 0) {
      if (!oldLine && !page.layers.some(isNote)) return page
      changed = true
      return { ...page, layers: page.layers.filter((l) => !isNote(l) && l !== oldLine) }
    }
    const placed = here.map((m) => notes.get(m.id)!.note)
    const texts = here.map((m) => (m.page === i ? m.text : (page.layers.find((l): l is TextLayer => l.kind === 'text' && !!l.flow && l.flow.story === m.text.flow?.story) ?? m.text)))
    const room = noteRoom(doc, page, texts.filter((t) => page.layers.includes(t)).length ? texts : page.layers.filter((l): l is TextLayer => l.kind === 'text' && !l.noteOf))
    let bottom = Math.max(room.bottom, Math.min(page.height, wordsEnd(page, texts) + notesHeight(placed)))
    const stacked = [...placed].reverse().map((note) => {
      const line = note.style.size * note.style.lineHeight
      const sized = near(Math.abs(note.box.width), room.width) && note.wrap ? note : fitText({ ...note, wrap: true, box: { ...note.box, width: room.width, rotation: 0 } })
      const height = Math.abs(sized.box.height)
      const box = { cx: room.x + room.width / 2, cy: bottom - height / 2, width: room.width, height, rotation: 0 }
      bottom -= height + line * NOTE_GAP
      const same = near(note.box.cx, box.cx) && near(note.box.cy, box.cy) && near(note.box.width, box.width) && near(note.box.height, box.height) && note.box.rotation === 0
      return same ? note : { ...sized, box }
    }).reverse()
    const first = stacked[0]
    const line = first.style.size * first.style.lineHeight
    const layers: Layer[] = page.layers.filter((l) => !isNote(l) && l !== oldLine)
    const wanted = !stacked.some((n) => n.noteOf!.noLine)
    let above: ShapeLayer | null = null
    if (wanted) {
      const width = room.width * 0.3
      const rtl = readsRtl(first.text, first.style.direction)
      const box = { cx: rtl ? room.x + room.width - width / 2 : room.x + width / 2, cy: topOf(first) - line * 0.35, width, height: Math.max(0.5, first.style.size * 0.05), rotation: 0 }
      const kept = oldLine && near(oldLine.box.cx, box.cx) && near(oldLine.box.cy, box.cy) && near(oldLine.box.width, box.width) && near(oldLine.box.height, box.height)
      above = kept ? oldLine : oldLine ? { ...oldLine, box } : noteLine(box, first.style.color)
    }
    const all = [...layers, ...(above ? [above] : []), ...stacked]
    if (all.length === page.layers.length && all.every((l) => page.layers.includes(l))) return page
    changed = true
    // Notes that were here stay where they were in the list; new ones go on top.
    const byId = new Map(all.map((l) => [l.id, l]))
    const old = page.layers.flatMap((l) => (byId.has(l.id) ? [byId.get(l.id)!] : []))
    const ids = new Set(old.map((l) => l.id))
    return { ...page, layers: [...old, ...all.filter((l) => !ids.has(l.id))] }
  })
  return changed ? { ...replacePages(doc, next, pageIndex(doc)), selection: doc.selection } : doc
}

function noteLine(box: ShapeLayer['box'], color: string): ShapeLayer {
  return {
    id: createId('layer'),
    kind: 'shape',
    name: t('Line above the notes'),
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    noteLine: true,
    box,
    geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false },
    fill: { kind: 'color', color },
    outline: null,
  }
}

function pagesOfNotes(doc: EditorDocument): Map<string, number> {
  return new Map(allPages(doc).flatMap((p, i) => p.layers.filter(isNote).map((l) => [l.noteOf.id, i] as const)))
}

// The design with its notes counted and in place, and its text shared out around them (`settle`).
export function settleNotes(doc: EditorDocument, settle: (doc: EditorDocument) => EditorDocument): EditorDocument {
  let now = countAgain(pairUp(doc))
  const been = new Map([...pagesOfNotes(now)].map(([id, page]) => [id, new Set([page])]))
  const later = new Map<string, number>()
  for (let i = 0; i < 12; i++) {
    const placed = placeNotes(now, later)
    if (placed === now && i > 0) return now
    for (const [id, page] of pagesOfNotes(placed)) {
      const pages = been.get(id) ?? new Set()
      const before = pagesOfNotes(now).get(id)
      // Back on a page it was sent away from: the number stays there, and the note goes after it.
      if (before !== undefined && before !== page && pages.has(page) && !later.has(id)) later.set(id, Math.max(before, page))
      been.set(id, pages.add(page))
    }
    const shared = settle(later.size ? placeNotes(placed, later) : placed)
    const counted = countAgain(shared)
    now = counted === shared ? shared : settle(counted)
  }
  return now
}

// A number after the letters before `at`, and its empty note. The design then counts it and puts it
// in its place. In a story, the letters are counted from `from` (where this box's words start): the
// number can belong in the next box, when words just typed ran on into it.
export function addNote(doc: EditorDocument, layerId: string, at: number, name: string, from?: number): { doc: EditorDocument; noteId: string } | null {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (layer?.kind !== 'text' || !canHaveNotes(layer)) return null
  const like = allPages(doc).flatMap((p) => p.layers).find(isNote)
  const id = createId('note')
  const rtl = readsRtl(layer.flow?.full ?? layer.text, layer.style.direction)
  const { style } = layer
  const note: TextLayer = fitText({
    id: createId('layer'),
    kind: 'text',
    name,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: layer.box.cx, cy: layer.box.cy, width: Math.abs(layer.box.width), height: 10, rotation: 0 },
    text: '0 ',
    spans: [{ start: 0, end: 1, style: { raise: 'up', note: id } }],
    style: like?.style ?? { ...style, size: Math.max(1, Math.round(style.size * NOTE_SIZE * 10) / 10), align: 'auto', direction: rtl ? 'rtl' : 'ltr', dropCap: 0, firstLine: 0, stepIn: 0, paragraphSpace: 0, list: null, bend: 0, gradient: null },
    wrap: true,
    noteOf: { ...like?.noteOf, id },
  })
  const { flow } = layer
  const told = flow
    ? changeStories(doc, (text, spans, boxes) => (boxes[0].flow!.story === flow.story ? withMark({ text, spans }, (from ?? flow.start) + at, id) : null))
    : { ...doc, layers: doc.layers.map((l) => (l.id === layerId ? fitText({ ...layer, ...withMark(layer, at, id) }) : l)) }
  return { doc: { ...told, layers: told.layers.flatMap((l): Layer[] => (l.id === layerId ? [l, note] : [l])) }, noteId: note.id }
}

export function canHaveNotes(layer: TextLayer): boolean {
  return !layer.noteOf && !layer.pageNumber && !layer.everyPage && !layer.contents && !layer.along && !layer.style.bend
}

// The text with a number in it, which is counted right after.
function withMark(layer: Pick<TextLayer, 'text' | 'spans'>, at: number, id: string): { text: string; spans: TextSpan[] } {
  const { text } = layer
  const spans = (layer.spans ?? []).flatMap((s): TextSpan[] => {
    if (s.end <= at) return [s]
    if (s.start >= at) return [{ ...s, start: s.start + 1, end: s.end + 1 }]
    return [{ ...s, end: at }, { ...s, start: at + 1, end: s.end + 1 }]
  })
  const where = spans.findIndex((s) => s.start > at)
  const line = wholeParagraphs(text, at, at).start
  const before = at > line ? lookAt(layer.spans, at - 1) : {}
  const { highlight: _, underline: __, strike: ___, scale: ____, note: _____, ...own } = before
  // It lines up like the paragraph it goes into, also at its very start.
  const paragraph = lookAt(layer.spans, line)
  const look = { ...own, ...Object.fromEntries(PARAGRAPH_KEYS.map((key) => [key, paragraph[key]])) }
  spans.splice(where < 0 ? spans.length : where, 0, { start: at, end: at + 1, style: { ...look, raise: 'up', note: id } })
  return { text: `${text.slice(0, at)}0${text.slice(at)}`, spans }
}

export function allNotes(doc: EditorDocument): TextLayer[] {
  return allPages(doc).flatMap((p) => p.layers.filter(isNote))
}

// How much of the bottom of a page these notes take, with the room above them.
export function notesHeight(notes: TextLayer[]): number {
  if (!notes.length) return 0
  const lines = notes.map((n) => n.style.size * n.style.lineHeight)
  return notes.reduce((sum, n, i) => sum + Math.abs(n.box.height) + (i > 0 ? lines[i] * NOTE_GAP : 0), noteOutline(notes[0]).gap)
}

// A note that comes with its number and its words, ready to go to its place.
export function readyNote(id: string, number: string, words: { text: string; spans?: TextSpan[] }, style: TextLayer['style'], width: number, letters: boolean): TextLayer {
  const shift = number.length + 1
  return fitText({
    id: createId('layer'),
    kind: 'text',
    name: textName(words.text) || t('Note'),
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: width / 2, cy: 0, width, height: 10, rotation: 0 },
    text: `${number} ${words.text}`,
    spans: [{ start: 0, end: number.length, style: { raise: 'up', note: id } }, ...(words.spans ?? []).map((s) => ({ ...s, start: s.start + shift, end: s.end + shift }))],
    style,
    wrap: true,
    noteOf: { id, ...(letters ? { letters: true as const } : {}) },
  })
}

// Room kept free above the notes of a page.
export function noteOutline(layer: TextLayer): { gap: number } {
  return { gap: layer.style.size * layer.style.lineHeight * LINE_ROOM }
}

// A choice for every note of the design: how they count, and whether a line is above them.
export function changeNotes(doc: EditorDocument, change: (note: NoteOf) => NoteOf): EditorDocument {
  return mapPages(doc, (layers) => (layers.some(isNote) ? layers.map((l) => (isNote(l) ? { ...l, noteOf: change(l.noteOf) } : l)) : layers))
}

