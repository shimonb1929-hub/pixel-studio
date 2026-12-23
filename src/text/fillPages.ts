import { createId } from '../editor/document.ts'
import type { Rect } from '../editor/geometry.ts'
import { layerBounds } from '../editor/objects.ts'
import { layoutFrames } from '../editor/pageLayout.ts'
import { allPages, emptyPageLike, pageIndex, replacePages } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, TextFlow, TextLayer, TextSpan } from '../editor/types.ts'
import { hasRtlLetters } from './layout.ts'
import { fitInBox, reflowText, storyBoxes } from './textFlow.ts'
import { isCurved } from './textCurve.ts'
import { textName } from './textLayer.ts'

// Long text over many pages (pro: Autoflow, Smart text reflow): a text that runs off the bottom of
// its page ends there instead, and goes on over as many new pages as it needs. Every page gets a
// box of its own to move and size, and the words keep running through all of them.

// The most pages made at once.
export const MOST_NEW_PAGES = 300

export function readsRtl(text: string, direction: TextLayer['style']['direction']): boolean {
  return direction === 'rtl' || (direction === 'auto' && hasRtlLetters(text))
}

const topOf = (layer: TextLayer) => layer.box.cy - Math.abs(layer.box.height) / 2
const leftOf = (layer: TextLayer) => layer.box.cx - Math.abs(layer.box.width) / 2

// The last box of the story a text belongs to, and the page it's on.
function lastBox(doc: EditorDocument, layer: TextLayer): { box: TextLayer; page: number } {
  const box = storyBoxes(doc, layer).at(-1)!
  return { box, page: allPages(doc).findIndex((p) => p.layers.some((l) => l.id === box.id)) }
}

// Whether a text runs off the bottom of its page, so it could go on over more pages.
export function runsOffPage(doc: EditorDocument, layer: TextLayer): boolean {
  if (layer.pageNumber || layer.everyPage || layer.along || isCurved(layer)) return false
  const { box, page } = lastBox(doc, layer)
  if (page < 0 || box.box.rotation !== 0 || box.everyPage) return false
  const { height } = allPages(doc)[page]
  const line = box.style.size * box.style.lineHeight
  return Math.abs(box.box.height) > 2 * line && topOf(box) + 2 * line < height && topOf(box) + Math.abs(box.box.height) > height
}

// A text box in a place on a page.
export function boxIn(template: TextLayer, frame: Rect, flow?: TextFlow): TextLayer {
  const { flow: _, ...plain } = template
  return { ...plain, id: createId('layer'), wrap: true, box: { cx: frame.x + frame.width / 2, cy: frame.y + frame.height / 2, width: frame.width, height: frame.height, rotation: 0 }, ...(flow ? { flow } : {}) }
}

// The places on a new page for a text to go on in: the page's columns when the box is as wide as
// one, or the same width and place as the box, from margin to margin.
function framesLike(box: TextLayer, page: DesignPage, layout: EditorDocument['layout'], rtl: boolean): { frames: Rect[]; margin: number; columns: boolean } {
  const width = Math.abs(box.box.width)
  const left = leftOf(box)
  const inside = layoutFrames({ width: page.width, height: page.height, layout })
  const columns = inside?.columns ?? []
  if (columns.length > 1 && Math.abs(columns[0].width - width) < width * 0.03) return { frames: rtl ? [...columns].reverse() : columns, margin: columns[0].y, columns: true }
  const side = Math.min(left, page.width - left - width)
  const least = Math.min(page.width, page.height) * 0.04
  const margin = layout?.margin || Math.max(least, Math.min(side, page.height * 0.15))
  return { frames: [{ x: left, y: margin, width, height: page.height - 2 * margin }], margin, columns: false }
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1

// Ends a text at the bottom of its page and lets it go on over new pages. `added` is how many
// pages were made; `left` whether some of the text still didn't fit.
export function fillPages(doc: EditorDocument, layerId: string): { doc: EditorDocument; added: number; left: boolean } | null {
  const picked = doc.layers.find((l) => l.id === layerId)
  if (picked?.kind !== 'text' || !runsOffPage(doc, picked)) return null
  const { box, page: at } = lastBox(doc, picked)
  const pages = allPages(doc)
  const page = pages[at]
  const full = box.flow?.full ?? box.text
  const rtl = readsRtl(full, box.style.direction)
  const { frames, margin, columns } = framesLike(box, page, doc.layout, rtl)
  const line = box.style.size * box.style.lineHeight
  const top = topOf(box)
  const flow: TextFlow = box.flow ?? { story: createId('story'), index: 0, full, start: 0, end: full.length, height: 0 }
  // The looks of the words not shown yet, counted from the start of the story.
  const looks: TextSpan[] = (box.spans ?? []).map((span) => ({ ...span, start: span.start + flow.start, end: span.end + flow.start }))
  // It ends at the bottom margin, or at the page's edge when it starts below that.
  const height = Math.max(page.height - margin - top, Math.min(page.height - top, 2 * line))
  const first: TextLayer = { ...box, wrap: true, box: { ...box.box, height, cy: top + height / 2 }, flow: { ...flow, height } }
  let start = fitInBox(first, full, looks, flow.start, height).end
  let index = flow.index
  const nextBox = (frame: Rect): TextLayer => {
    index++
    const next = boxIn({ ...box, name: textName(''), text: '', locked: false }, frame, { story: flow.story, index, full, start, end: full.length, height: frame.height })
    delete next.spans
    const { end } = fitInBox(next, full, looks, start, frame.height)
    const spans = looks.filter((s) => s.start < end && s.end > start).map((s) => ({ ...s, start: Math.max(s.start, start) - start, end: Math.min(s.end, end) - start }))
    const text = full.slice(start, end).replace(/\n$/, '')
    const shown: TextLayer = { ...next, name: textName(text), text, flow: { ...next.flow!, start, end }, ...(spans.length ? { spans } : {}) }
    start = end
    return shown
  }
  // Free columns next to the box fill up first.
  const here = page.layers.map((l) => (l.id === box.id ? first : l))
  if (columns) {
    const mine = frames.findIndex((f) => Math.abs(f.x - leftOf(box)) < f.width / 2)
    for (const frame of mine < 0 ? [] : frames.slice(mine + 1)) {
      if (start >= full.length || page.layers.some((l) => l.visible && overlaps(layerBounds(l), frame))) break
      here.push(nextBox(frame))
    }
  }
  const made: DesignPage[] = []
  while (start < full.length && made.length < MOST_NEW_PAGES) {
    const next = emptyPageLike(page)
    for (const frame of frames) if (start < full.length) next.layers = [...next.layers, nextBox(frame)]
    made.push(next)
  }
  const all = pages.flatMap((p, i) => (i === at ? [{ ...p, layers: here }, ...made] : [p]))
  const open = pageIndex(doc)
  return { doc: reflowText(replacePages(doc, all, open > at ? open + made.length : open)), added: made.length, left: start < full.length }
}
