import { createId } from '../editor/document.ts'
import type { EditorDocument, Layer, SpanStyle, TextFlow, TextLayer, TextSpan } from '../editor/types.ts'
import { allPages, mapPages } from '../editor/pages.ts'
import { fontsVersion } from './fonts.ts'
import { countPoint, firstStrongDirection, hasRtlLetters, mainDirection, type LayoutLine, type ListCount } from './layout.ts'
import { isSample, sampleText } from './sampleWords.ts'
import { lookAt, PARAGRAPH_KEYS, paragraphLook, styleRange, tidySpans, wholeParagraphs } from './spans.ts'
import { fitText, textLayout, textName } from './textLayer.ts'

// Text that runs on from box to box, like a story in a newspaper: what doesn't fit in one box
// continues in the next. Each box shows its own part of the story as ordinary text, so drawing,
// picking, downloads and PDFs all work as for any text. The whole story is kept on every box, and
// after every change the parts are worked out again. The boxes can be on different pages.

type FlowBox = TextLayer & { flow: TextFlow }

function isFlowing(layer: Layer): layer is FlowBox {
  return layer.kind === 'text' && !!layer.flow
}

// Every story in a design, with its boxes in the order they are read.
function storiesIn(layers: Layer[]): Map<string, FlowBox[]> {
  const stories = new Map<string, FlowBox[]>()
  for (const layer of layers) {
    if (!isFlowing(layer)) continue
    const boxes = stories.get(layer.flow.story)
    if (boxes) boxes.push(layer)
    else stories.set(layer.flow.story, [layer])
  }
  for (const boxes of stories.values()) boxes.sort((a, b) => a.flow.index - b.flow.index)
  return stories
}

function everyLayer(doc: EditorDocument): Layer[] {
  return doc.pages ? allPages(doc).flatMap((page) => page.layers) : doc.layers
}

// The part of the story a box shows, without the line break it may end with.
function shownPart(full: string, start: number, end: number): string {
  const part = full.slice(start, end)
  return part.endsWith('\n') ? part.slice(0, -1) : part
}

// The words with their own look in the whole story: each box's, placed where its part starts. Parts
// no box shows anymore (their box was taken away) have the looks they had.
function storySpans(boxes: FlowBox[]): TextSpan[] {
  const kept = boxes[0].flow.looks ?? []
  const looks: TextSpan[] = []
  let at = 0
  for (const b of boxes) {
    if (b.flow.start > at) looks.push(...spansBetween(kept, at, b.flow.start))
    for (const span of b.spans ?? []) looks.push({ ...span, start: span.start + b.flow.start, end: span.end + b.flow.start })
    at = Math.max(at, b.flow.end)
  }
  looks.push(...spansBetween(kept, at, boxes[0].flow.full.length))
  return looks
}

// The spans between `start` and `end`, counted from the start of the story.
function spansBetween(spans: TextSpan[], start: number, end: number): TextSpan[] {
  return spansIn(spans, start, end).map((span) => ({ ...span, start: span.start + start, end: span.end + start }))
}

// The spans between `start` and `end`, counted from `start`.
function spansIn(spans: TextSpan[], start: number, end: number): TextSpan[] {
  return spans.flatMap((span) => {
    const a = Math.max(span.start, start)
    const b = Math.min(span.end, end)
    return a < b ? [{ ...span, start: a - start, end: b - start }] : []
  })
}

// Keeps the top of a box where it is while its height changes.
function withHeight(layer: TextLayer, height: number): TextLayer {
  const { box } = layer
  const old = Math.abs(box.height)
  const dy = (height - old) / 2
  // Down the box's own up-down direction, so a turned box grows along itself.
  const sign = box.height < 0 ? -1 : 1
  return {
    ...layer,
    box: { ...box, height: sign * height, cx: box.cx - Math.sin(box.rotation) * dy, cy: box.cy + Math.cos(box.rotation) * dy },
  }
}

// How much of a story fits in a box: where the next box starts, and the lines that were laid out
// (counted from `start`). A box always holds at least one line, however low it is.
export function fitInBox(box: TextLayer, full: string, looks: TextSpan[], start: number, height: number): { end: number; lines: LayoutLine[]; height: number } {
  const { style } = box
  // Only about as many words as could fit are laid out, so a long story isn't gone through whole
  // for every box.
  let size = Math.max(1000, Math.ceil((3 * Math.abs(box.box.width) * height) / (style.size * style.size * Math.max(0.5, style.lineHeight))))
  for (;;) {
    const stop = full.indexOf('\n', start + size)
    const until = stop < 0 ? full.length : stop + 1
    const text = full.slice(start, until)
    const flow: TextFlow = { story: '', index: 0, height, ...box.flow, full, start, end: until }
    const layout = textLayout({ ...box, wrap: true, text, spans: tidySpans(spansIn(looks, start, until), style, text.length), flow })
    const over = layout.lines.findIndex((line, n) => n > 0 && line.top + line.height > height + 0.5)
    // The empty line after the last line break isn't there when the story goes on.
    if (over >= 0 && (until === full.length || layout.lines[over].start < text.length)) return { end: start + layout.lines[over].start, lines: layout.lines, height: layout.height }
    if (until === full.length) return { end: full.length, lines: layout.lines, height: layout.height }
    size *= 2
  }
}

// How the lists count after the paragraphs that start between `start` and `end`.
function countOver(count: ListCount, full: string, looks: TextSpan[], style: TextLayer['style'], start: number, end: number): ListCount {
  const next = structuredClone(count)
  let at = start === 0 || full[start - 1] === '\n' ? start : full.indexOf('\n', start) + 1
  while (at < end && (at > 0 || start === 0)) {
    const close = full.indexOf('\n', at)
    const stop = close < 0 ? full.length : close
    const words = full.slice(at, stop)
    const look = paragraphLook(looks, style, full, at)
    if (words.trim()) countPoint(next, look)
    // The first letter of a list says which side all of its markers are on.
    const side = look.list ? (next.side ?? firstStrongDirection(words)) : null
    if (side) next.side = side
    else delete next.side
    if (close < 0) break
    at = stop + 1
  }
  return next
}

// Stories that were just split: nothing is worked out again until one of their boxes, or a font,
// changes.
const settled = new WeakMap<FlowBox, { boxes: FlowBox[]; fonts: number }>()

function isSettled(boxes: FlowBox[]): boolean {
  const last = settled.get(boxes[0])
  return !!last && last.fonts === fontsVersion() && last.boxes.length === boxes.length && last.boxes.every((b, i) => b === boxes[i])
}

// As many sample words as there is room for in a story's boxes.
export function sampleFor(boxes: TextLayer[], sentence: string, style: TextLayer['style']): string {
  const area = boxes.reduce((sum, b) => sum + Math.abs(b.box.width) * (b.flow?.height ?? Math.abs(b.box.height)), 0)
  let times = Math.max(1, Math.ceil((2 * area) / (style.size * style.size * style.lineHeight * sentence.length)))
  for (;;) {
    const text = sampleText(sentence, times)
    const end = roomInBoxes(boxes, text, [], style)
    if (end < text.length || times > 20000) return text.slice(0, end).trimEnd() || sentence
    times *= 2
  }
}

// Splits each story over its boxes again, on every page. Returns the same design when nothing
// changes.
export function reflowText(doc: EditorDocument): EditorDocument {
  const replaced = new Map<string, TextLayer>()
  for (const boxes of storiesIn(everyLayer(doc)).values()) {
    if (isSettled(boxes)) continue
    const { style } = boxes[0]
    // Every box has the whole story; the first one's copy is the one kept. Sample words always fill
    // all of the boxes.
    const sample = isSample(boxes[0].flow.full, boxes[0].refill?.sample) ? boxes[0].refill!.sample! : null
    const full = sample ? sampleFor(boxes, sample, style) : boxes[0].flow.full
    const looks = tidySpans(storySpans(boxes), style, full.length) ?? []
    const spansFor = (start: number, end: number, length: number) => tidySpans(spansIn(looks, start, end), style, length)
    if (boxes.length === 1) {
      // A box left on its own is ordinary text again.
      const { flow: _, spans: __, ...plain } = boxes[0]
      const name = plain.name === textName(plain.text) ? textName(full) : plain.name
      const spans = spansFor(0, full.length, full.length)
      replaced.set(boxes[0].id, fitText({ ...plain, name, text: full, ...(spans ? { spans } : {}) }))
      continue
    }
    const before = boxes[0].flow.looks
    const kept = before && JSON.stringify(before) === JSON.stringify(looks) ? before : looks
    let start = 0
    const lists = !!style.list || looks.some((span) => span.style.list)
    let count: ListCount = { points: [], ended: false }
    const now = boxes.map((layer, i): FlowBox => {
      const last = i === boxes.length - 1
      // The first line that reaches past the box's height starts the next box.
      const end = last ? full.length : fitInBox({ ...layer, style, flow: { ...layer.flow, count: lists && start > 0 ? count : undefined } }, full, looks, start, layer.flow.height - (layer.flow.notes ?? 0)).end
      // The empty line at the very end shows too, as in any text.
      const text = last ? full.slice(start) : shownPart(full, start, end)
      const flow: TextFlow = { ...layer.flow, index: i, full, start, end }
      if (kept.length) flow.looks = kept
      else delete flow.looks
      if (lists && start > 0) flow.count = count
      else delete flow.count
      if (lists) count = countOver(count, full, looks, style, start, end)
      // Names follow the words each box shows, unless a box was given a name of its own.
      const name = layer.name === textName(layer.text) ? textName(text) : layer.name
      const { spans: _, ...unstyled } = layer
      const spans = spansFor(start, end, text.length)
      const shown: FlowBox = { ...unstyled, name, style, wrap: true, text, flow, ...(spans ? { spans } : {}) }
      const next = withHeight(shown, last ? Math.max(flow.height, Math.abs(fitText(shown).box.height)) : flow.height) as FlowBox
      start = end
      if (sameLayer(layer, next)) return layer
      replaced.set(layer.id, next)
      return next
    })
    settled.set(now[0], { boxes: now, fonts: fontsVersion() })
  }
  return replaced.size ? putBoxes(doc, replaced) : doc
}

// The design with these texts in the place of the ones with the same ids, on any page.
function putBoxes(doc: EditorDocument, boxes: Map<string, Layer>): EditorDocument {
  return mapPages(doc, (layers) => (layers.some((l) => boxes.has(l.id)) ? layers.map((l) => boxes.get(l.id) ?? l) : layers))
}

// Texts changed on whatever page they are.
export function changeTexts(doc: EditorDocument, ids: string[], change: (layer: TextLayer) => TextLayer): EditorDocument {
  const chosen = new Set(ids)
  return putBoxes(doc, new Map(everyLayer(doc).flatMap((l) => (l.kind === 'text' && chosen.has(l.id) ? [[l.id, change(l)] as const] : []))))
}

function sameLayer(a: Layer, b: TextLayer): boolean {
  if (a.kind !== 'text') return false
  const fa = a.flow
  const fb = b.flow
  const sameFlow = fa === fb || (!!fa && !!fb && fa.story === fb.story && fa.index === fb.index && fa.full === fb.full && fa.start === fb.start && fa.end === fb.end && fa.height === fb.height && fa.looks === fb.looks && JSON.stringify(fa.count) === JSON.stringify(fb.count))
  return sameFlow && JSON.stringify(a.spans) === JSON.stringify(b.spans) && a.name === b.name && a.text === b.text && a.wrap === b.wrap && a.style === b.style && a.box.cx === b.box.cx && a.box.cy === b.box.cy && a.box.width === b.box.width && a.box.height === b.box.height
}

// The story after one box's part was typed over (`spans` are the looks of the typed part).
export function editFlowPart(doc: EditorDocument, layerId: string, text: string, spans?: TextSpan[]): EditorDocument {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (!layer || !isFlowing(layer)) return doc
  const { full, start, end, story } = layer.flow
  const boxes = storiesIn(everyLayer(doc)).get(story)!
  const sample = boxes[0].refill?.sample
  if (isSample(full, sample) && !isSample(text, sample)) {
    // Sample words make way for the first real ones, which start in the first box.
    const told = turnColumns(doc, story, mainDirection(text, layer.style.direction) === 'rtl')
    return retellStory(told, story, text, spans ?? [], layer.style)
  }
  const ending = full.slice(start, end).endsWith('\n') && layer !== boxes.at(-1) ? '\n' : ''
  const next = full.slice(0, start) + text + ending + full.slice(end)
  const old = storySpans(boxes)
  const after = start + text.length + ending.length
  const looks = [
    ...spansIn(old, 0, start),
    ...(spans ?? []).map((span) => ({ ...span, start: span.start + start, end: span.end + start })),
    ...spansIn(old, end, full.length).map((span) => ({ ...span, start: span.start + after, end: span.end + after })),
  ]
  const whole = wholeLooks(looks, layer.style, next, start, start + text.length, lookAt(old, start))
  return reflowText(putBoxes(doc, new Map(retold(boxes, next, whole).map((b) => [b.id, b]))))
}

// A paragraph that began in the box before, or goes on in the next one, lines up and is moved in the
// same way all through, whichever part of it was typed in (from `start` to `end`). `was` is how its
// letters in this box looked before.
function wholeLooks(looks: TextSpan[], style: TextLayer['style'], full: string, start: number, end: number, was: SpanStyle): TextSpan[] {
  let whole = looks
  const placeOf = (look: SpanStyle): SpanStyle => Object.fromEntries(PARAGRAPH_KEYS.map((key) => [key, look[key]]))
  // (Null is a choice too: no list, in a text that is one.)
  const said = (look: SpanStyle, key: (typeof PARAGRAPH_KEYS)[number]) => (look[key] === undefined ? style[key] : look[key]) || null
  const same = (a: SpanStyle, b: SpanStyle) => PARAGRAPH_KEYS.every((key) => said(a, key) === said(b, key))
  const spread = (paragraph: { start: number; end: number }, look: SpanStyle) => (whole = styleRange(whole, style, full.length, paragraph.start, paragraph.end, placeOf(look)) ?? [])
  const first = wholeParagraphs(full, start, start)
  const now = lookAt(looks, start)
  if (first.start < start && start < end && !same(now, was)) spread(first, now)
  const last = wholeParagraphs(full, end, end)
  if (last.start < end && end < last.end && !same(lookAt(whole, last.start), lookAt(whole, end))) spread(last, lookAt(whole, last.start))
  return whole
}

// The boxes of a story with other words. The first box holds the whole story for a moment;
// splitting it again shares it out.
function retold(boxes: FlowBox[], full: string, looks: TextSpan[]): FlowBox[] {
  return boxes.map((l, i): FlowBox => {
    const { spans: _, ...rest } = l
    const { looks: __, ...flow } = l.flow
    if (i > 0) return { ...rest, flow: { ...flow, full, start: full.length, end: full.length } }
    return { ...rest, ...(looks.length ? { spans: looks } : {}), flow: { ...flow, full, start: 0, end: full.length } }
  })
}

// A story told again with other words, looks and style, shared out over its boxes.
export function retellStory(doc: EditorDocument, story: string, full: string, looks: TextSpan[], style: TextLayer['style']): EditorDocument {
  const boxes = storiesIn(everyLayer(doc)).get(story)
  if (!boxes) return doc
  const told = retold(boxes, full, looks)
  // The first box's style is the whole story's.
  told[0] = { ...told[0], style }
  return reflowText(putBoxes(doc, new Map(told.map((b) => [b.id, b]))))
}

// Columns beside each other are read from the right in Hebrew and Yiddish, and from the left in
// English. When a story's new words read the other way, its columns swap places.
export function turnColumns(doc: EditorDocument, story: string, rtl: boolean): EditorDocument {
  const all = storiesIn(everyLayer(doc)).get(story)
  if (!all || all.some((b) => b.box.rotation !== 0)) return doc
  const pageOf = new Map(allPages(doc).flatMap((page, i) => page.layers.map((l) => [l.id, i] as const)))
  const top = (b: FlowBox) => b.box.cy - Math.abs(b.box.height) / 2
  const rows: FlowBox[][] = []
  for (const box of all) {
    const last = rows.at(-1)?.at(-1)
    if (last && pageOf.get(last.id) === pageOf.get(box.id) && Math.abs(top(last) - top(box)) < box.style.size) rows.at(-1)!.push(box)
    else rows.push([box])
  }
  const turned = new Map<string, Layer>()
  for (const row of rows) {
    if (row.length < 2 || row[0].box.cx > row.at(-1)!.box.cx === rtl) continue
    row.forEach((box, i) => {
      const place = row[row.length - 1 - i]
      turned.set(box.id, { ...box, box: place.box, flow: { ...box.flow, height: place.flow.height } })
    })
  }
  return turned.size ? putBoxes(doc, turned) : doc
}

// How much of these words has room in a story's boxes, with none of them growing.
export function roomInBoxes(boxes: TextLayer[], full: string, looks: TextSpan[], style: TextLayer['style']): number {
  let start = 0
  for (const box of boxes) {
    if (start >= full.length) break
    const height = box.flow ? box.flow.height - (box.flow.notes ?? 0) : Math.abs(box.box.height)
    const { end, lines } = fitInBox({ ...box, style }, full, looks, start, height)
    // A box always takes one line, even where it is too low for it.
    if (end >= full.length && lines[0] && lines[0].height > height + 0.5) return start
    start = end
  }
  return start
}

// The words with their own look of the story a text belongs to, counted from the start of the story.
export function storyLooks(doc: EditorDocument, layer: TextLayer): TextSpan[] {
  const boxes = layer.flow && storiesIn(everyLayer(doc)).get(layer.flow.story)
  return boxes ? storySpans(boxes) : (layer.spans ?? [])
}

// Every box of the story a text belongs to, on any page and in the order they're read, or just the
// text.
export function storyBoxes(doc: EditorDocument, layer: TextLayer): TextLayer[] {
  if (!layer.flow) return [layer]
  return storiesIn(everyLayer(doc)).get(layer.flow.story) ?? [layer]
}

// Adds an empty box after a text, for the text to continue in: beside it if there's room on the
// page (on the left for Hebrew and Yiddish), otherwise under it. A box that holds all its text gives the second half of it to the new box.
export function continueText(doc: EditorDocument, layerId: string, gap: number): { doc: EditorDocument; id: string } | null {
  const layer = doc.layers.find((l) => l.id === layerId)
  if (layer?.kind !== 'text') return null
  const lineHeight = layer.style.size * layer.style.lineHeight
  const width = Math.abs(layer.box.width)
  let height = Math.abs(layer.box.height)
  let flow: TextFlow
  if (layer.flow) {
    flow = layer.flow
    height = flow.height
  } else {
    const lines = Math.round(height / lineHeight)
    if (lines > 1) height = Math.ceil(lines / 2) * lineHeight
    flow = { story: createId('story'), index: 0, full: layer.text, start: 0, end: layer.text.length, height }
  }
  const { box } = layer
  // Hebrew and Yiddish run on into a box on the left, the way their newspapers' columns go.
  const rtl = layer.style.direction === 'rtl' || (layer.style.direction === 'auto' && hasRtlLetters(flow.full))
  const sideRoom = box.rotation === 0 && (rtl ? box.cx - width / 2 - gap - width >= 0 : box.cx + width / 2 + gap + width <= doc.width)
  const belowRoom = box.rotation === 0 && box.cy - Math.abs(box.height) / 2 + height + gap + height <= doc.height
  const top = box.cy - Math.abs(box.height) / 2
  const nextBox = sideRoom
    ? { ...box, cx: box.cx + (rtl ? -1 : 1) * (width + gap), cy: top + height / 2, height }
    : belowRoom
      ? { ...box, cy: top + height + gap + height / 2, height }
      : { ...box, cx: box.cx + gap, cy: box.cy + gap, height }
  const id = createId('layer')
  const after = flow.index
  // Boxes after this one move one place on, making room for the new box right after it.
  const moved = moveBoxesOn(doc, flow.story, after, 1)
  const layers = moved.layers.flatMap((l): Layer[] => {
    if (l.id !== layer.id) return [l]
    const first: TextLayer = { ...layer, wrap: true, flow: { ...flow, height } }
    const added: TextLayer = { ...layer, id, name: textName(''), text: '', locked: false, box: nextBox, flow: { ...flow, index: after + 1, height } }
    return [first, added]
  })
  return { doc: reflowText({ ...moved, layers, activeLayerId: id }), id }
}

// The boxes of a story after place `after` moved on by `by` places.
function moveBoxesOn(doc: EditorDocument, story: string, after: number, by: number): EditorDocument {
  return mapPages(doc, (layers) => {
    const later = (l: Layer) => isFlowing(l) && l.flow.story === story && l.flow.index > after
    return layers.some(later) ? layers.map((l) => (later(l) ? ({ ...l, flow: { ...(l as FlowBox).flow, index: (l as FlowBox).flow.index + by } } as Layer) : l)) : layers
  })
}

// Turns the stories of a page into new ones, for copies (a copied page keeps its boxes running on).
// A story that also runs through other pages is copied from the first of these boxes to the last.
export function renameStories(layers: Layer[]): Layer[] {
  const renamed = new Map<string, FlowBox>()
  for (const boxes of storiesIn(layers).values()) {
    const story = createId('story')
    const from = Math.min(...boxes.map((b) => b.flow.start))
    const to = Math.max(...boxes.map((b) => b.flow.end))
    const { full: whole } = boxes[0].flow
    const full = to < whole.length ? shownPart(whole, from, to) : whole.slice(from, to)
    for (const b of boxes) {
      const { looks: _, ...flow } = b.flow
      // Words between these boxes, that only a box on another page showed, keep their looks too.
      const looks = spansIn(b.flow.looks ?? [], from, from + full.length)
      const start = Math.min(full.length, flow.start - from)
      renamed.set(b.id, { ...b, flow: { ...flow, story, full, start, end: Math.max(start, Math.min(full.length, flow.end - from)), ...(looks.length ? { looks } : {}) } })
    }
  }
  return renamed.size ? layers.map((l) => renamed.get(l.id) ?? l) : layers
}

// Changes the words of every story in a design, once per story (Find and change). `change` gets the
// story's boxes, all of its words and their looks, and gives back the new words and looks, or null
// to leave the story as it is. The boxes then share the story out again.
export function changeStories(doc: EditorDocument, change: (text: string, spans: TextSpan[] | undefined, boxes: TextLayer[]) => { text: string; spans?: TextSpan[] } | null): EditorDocument {
  const changed = new Map<string, Layer>()
  for (const boxes of storiesIn(everyLayer(doc)).values()) {
    const looks = storySpans(boxes)
    const result = change(boxes[0].flow.full, looks.length ? looks : undefined, boxes)
    if (result) for (const box of retold(boxes, result.text, result.spans ?? [])) changed.set(box.id, box)
  }
  return changed.size ? reflowText(putBoxes(doc, changed)) : doc
}
