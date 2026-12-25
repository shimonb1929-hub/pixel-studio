import { createId } from '../editor/document.ts'
import { syncEveryPage } from '../editor/everyPage.ts'
import type { Rect } from '../editor/geometry.ts'
import { defaultGap, marginFor } from '../editor/pageLayout.ts'
import { allPages, emptyPageLike, pageIndex, replacePages } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, Layer, ShapeLayer, TextLayer, TextStyle } from '../editor/types.ts'
import { live, msg } from '../i18n/i18n.ts'
import { boxIn } from './fillPages.ts'
import { reflowText, sampleFor } from './textFlow.ts'
import { fitText } from './textLayer.ts'

// Ideas for arranging the pages of a booklet or a sheet: where the title, the long text and the
// other boxes go. They are only places, with no looks of their own, and everything they put on the
// page can be moved, resized and changed like anything else.

// How one page is shared out. All shares are of the space inside the margins.
export interface PagePlan {
  // Space for a title across the top. 1 is a page with only a title.
  title?: number
  // Space for a photo, under the title. 1 is a whole page of it.
  photo?: number
  // A box across the bottom with words of its own.
  foot?: number
  // A narrow column with words of its own, on the outside of the page.
  side?: number
  // Boxes beside and under each other, each with its own words: across, then down.
  boxes?: [number, number]
}

export interface PageIdea {
  id: string
  name: string
  description: string
  columns: number
  // The first page, then the others. A page with a partner beside it can have its own plan: `right`
  // is the second of the two as they're read.
  first: PagePlan
  inside: PagePlan
  second?: PagePlan
}

export const PAGE_IDEAS: PageIdea[] = live([
  { id: 'book', name: msg('Like a book'), description: msg('A title on the first page, and one wide column of text on every page.'), columns: 1, first: { title: 0.22 }, inside: {} },
  { id: 'columns', name: msg('Two columns'), description: msg('A title on the first page, and the text in two columns on every page.'), columns: 2, first: { title: 0.22 }, inside: {} },
  { id: 'newspaper', name: msg('Like a newspaper'), description: msg('A title across the top and three narrow columns under it.'), columns: 3, first: { title: 0.16 }, inside: {} },
  { id: 'cover', name: msg('With a cover'), description: msg('The first page is only the title. The text starts inside, in two columns.'), columns: 2, first: { title: 1 }, inside: {} },
  { id: 'side', name: msg('Notes on the side'), description: msg('A wide column of text, with a narrow one for other words on the outside of each page.'), columns: 1, first: { title: 0.2, side: 0.28 }, inside: { side: 0.28 } },
  { id: 'foot', name: msg('A box at the bottom'), description: msg('The text on top, and a box with other words at the bottom of every page.'), columns: 2, first: { title: 0.18, foot: 0.2 }, inside: { foot: 0.2 } },
  { id: 'boxes', name: msg('Boxes'), description: msg('Four boxes on each page, each with its own words. Good for notices and announcements.'), columns: 1, first: { title: 0.16, boxes: [2, 2] }, inside: { boxes: [2, 2] } },
  { id: 'photo', name: msg('Photo on top'), description: msg('Room for a photo at the top of each page and the text under it. Drop your photo on the gray place.'), columns: 2, first: { title: 0.16, photo: 0.34 }, inside: { photo: 0.34 } },
  { id: 'facing', name: msg('Photo beside words'), description: msg('In the open booklet, one page is all photo and the page beside it is all words.'), columns: 1, first: { title: 1 }, inside: { photo: 1 }, second: {} },
])

export interface PageChoice {
  idea: string
  columns: number
  pages: number
  // Pages in pairs, like an open book.
  double: boolean
  // Which way the words read, for the side the booklet opens from and the order of the columns.
  rtl: boolean
  // A number at the bottom of every page, and the booklet's name at the top.
  numbers: boolean
  header: boolean
}

export interface PlacedPage {
  title?: Rect
  photo?: Rect
  foot?: Rect
  side?: Rect
  boxes?: Rect[]
  // The columns the long text runs through, in the order they're read.
  columns: Rect[]
}

// The plan of a page: `nth` of the ones being made, `index` in the design, both counted from 0.
export function planOf(idea: PageIdea, nth: number, index = nth): PagePlan {
  if (nth === 0) return idea.first
  return idea.second && index % 2 === 0 ? idea.second : idea.inside
}

export function placePage(plan: PagePlan, size: { width: number; height: number; margin: number; gap: number }, columns: number, index: number, { double, rtl }: { double: boolean; rtl: boolean }): PlacedPage {
  const { width, height, margin, gap } = size
  const inside: Rect = { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin }
  if (plan.title === 1) return { title: inside, columns: [] }
  if (plan.photo === 1) return { photo: inside, columns: [] }
  const page: PlacedPage = { columns: [] }
  let { x, y, width: w, height: h } = inside
  const fromTop = (share: number): Rect => {
    const taken = { x, y, width: w, height: Math.round(inside.height * share) }
    y += taken.height + gap
    h -= taken.height + gap
    return taken
  }
  if (plan.title) page.title = fromTop(plan.title)
  if (plan.photo) page.photo = fromTop(plan.photo)
  if (plan.foot) {
    const high = Math.round(inside.height * plan.foot)
    page.foot = { x, y: y + h - high, width: w, height: high }
    h -= high + gap
  }
  if (plan.side) {
    // Page 1 of a book that reads from the left is a right-hand page, so its outside is the right.
    const outsideRight = double ? (index % 2 === 0) !== rtl : !rtl
    const wide = Math.round(inside.width * plan.side)
    page.side = { x: outsideRight ? x + w - wide : x, y, width: wide, height: h }
    if (!outsideRight) x += wide + gap
    w -= wide + gap
  }
  const share = (count: number, space: number) => (space - gap * (count - 1)) / count
  if (plan.boxes) {
    const [across, down] = plan.boxes
    const [bw, bh] = [share(across, w), share(down, h)]
    page.boxes = Array.from({ length: across * down }, (_, i) => {
      const column = rtl ? across - 1 - (i % across) : i % across
      return { x: x + column * (bw + gap), y: y + Math.floor(i / across) * (bh + gap), width: bw, height: bh }
    })
    return page
  }
  const cw = share(columns, w)
  page.columns = Array.from({ length: columns }, (_, i) => ({ x: x + (rtl ? columns - 1 - i : i) * (cw + gap), y, width: cw, height: h }))
  return page
}

export interface PageWords {
  title: string
  long: string
  short: string
  header: string
}

// What each thing is called in the Layers panel and in "Fill in the words".
export interface PageNames {
  title: string
  long: string
  side: string
  foot: string
  box: string
  frame: string
  photo: string
  header: string
  number: string
}

// Whether nothing was put on a page yet, apart from what is on every page.
export function isFreePage(page: Pick<DesignPage, 'layers'>, blank: (canvas: HTMLCanvasElement) => boolean): boolean {
  return page.layers.every((l) => l.everyPage || (l.kind === 'raster' && !l.box && blank(l.canvas)))
}

// A comfortable size for reading: 11 points on paper, or a share of the design for a screen.
export function readingSize(doc: Pick<EditorDocument, 'width' | 'height' | 'ppi'>): number {
  const short = Math.min(doc.width, doc.height)
  const points = (11 / 72) * (doc.ppi ?? 300)
  return Math.max(6, Math.round(short / (doc.ppi ?? 300) > 4 ? points : short * 0.03))
}

// Puts an idea's places on the pages: on the open page and new ones after it, or only on new pages
// when the open one is in use (`free` false). The boxes start with sample words, so the design can
// be judged before the real words are there.
export function makePages(doc: EditorDocument, choice: PageChoice, { style, words, names, free }: { style: TextStyle; words: PageWords; names: PageNames; free: boolean }): EditorDocument {
  const idea = PAGE_IDEAS.find((i) => i.id === choice.idea) ?? PAGE_IDEAS[0]
  const margin = doc.layout?.margin || marginFor('medium', doc.width, doc.height)
  const gap = defaultGap(doc.width, doc.height)
  const size = { width: doc.width, height: doc.height, margin, gap }
  const pages = allPages(doc)
  const at = pageIndex(doc)
  const from = free ? at : at + 1
  const story = createId('story')
  const side = createId('story')
  const template: TextLayer = {
    id: '',
    kind: 'text',
    name: names.long,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: 0, cy: 0, width: 1, height: 1, rotation: 0 },
    text: words.long,
    style,
    wrap: true,
  }
  const running = (id: string, index: number, frame: Rect, name: string, sample: string): TextLayer =>
    boxIn({ ...template, name, text: sample, refill: { sample } }, frame, { story: id, index, full: sample, start: 0, end: sample.length, height: frame.height })
  // Words in a box of their own, as many as fill it.
  const alone = (frame: Rect, name: string, sample: string): TextLayer => {
    const made = { ...boxIn({ ...template, name, refill: { sample } }, frame) }
    const text = sampleFor([made], sample, style)
    const top = frame.y
    const fitted = fitText({ ...made, text })
    return { ...fitted, box: { ...fitted.box, cy: top + Math.abs(fitted.box.height) / 2 } }
  }
  const pad = Math.round(style.size * 0.7)
  const inner = (f: Rect): Rect => ({ x: f.x + pad, y: f.y + pad, width: f.width - 2 * pad, height: f.height - 2 * pad })
  let index = 0
  let sideIndex = 0
  const layersFor = (i: number): Layer[] => {
    const place = placePage(planOf(idea, i, from + i), size, choice.columns, from + i, choice)
    const layers: Layer[] = []
    if (place.photo) layers.push(frameShape(place.photo, names.photo, '#e4e6eb', null))
    for (const frame of place.boxes ?? (place.foot ? [place.foot] : [])) {
      layers.push(frameShape(frame, names.frame, null, { color: style.color, width: Math.max(1, Math.round(style.size * 0.05)) }))
      layers.push(alone(inner(frame), place.boxes ? names.box : names.foot, words.short))
    }
    if (place.side) layers.push(running(side, sideIndex++, place.side, names.side, words.short))
    for (const frame of place.columns) layers.push(running(story, index++, frame, names.long, words.long))
    if (place.title) layers.push(titleIn(place.title, words.title, names.title, template))
    return layers
  }
  // The same on every page: it changes on all of them at once.
  const everywhere: TextLayer[] = []
  const small: TextStyle = { ...style, align: 'center', size: Math.max(6, Math.round(Math.min(style.size * 0.85, margin * 0.4))), lineHeight: 1.2 }
  const across = (y: number, more: Partial<TextLayer> & { name: string; text: string }): TextLayer =>
    fitText({ ...boxIn({ ...template, style: small, middle: true, ...more }, { x: margin, y: y - small.size, width: doc.width - 2 * margin, height: small.size * 2 }), wrap: !more.pageNumber, everyPage: createId('every') })
  if (choice.header) everywhere.push(across(margin / 2, { name: names.header, text: words.header, refill: { sample: words.header } }))
  if (choice.numbers && !pages.some((p) => p.layers.some((l) => l.kind === 'text' && l.pageNumber))) everywhere.push(across(doc.height - margin / 2, { name: names.number, text: '1', pageNumber: true, ...(idea.first.title === 1 && from === 0 ? { numbering: { skipFirst: true } } : {}) }))

  const made = Array.from({ length: choice.pages }, (_, i): DesignPage => {
    const page = free && i === 0 ? pages[at] : emptyPageLike(pages[at])
    const layers = [...page.layers, ...layersFor(i), ...(i === 0 ? everywhere : [])]
    // Nothing is picked yet, so the whole design shows calmly.
    return { ...page, layers, activeLayerId: '' }
  })
  const next = replacePages(doc, [...pages.slice(0, from), ...made, ...pages.slice(at + 1)], from)
  const layout = { margin, columns: idea.first.boxes ? 1 : choice.columns, gap }
  const planned: EditorDocument = { ...next, layout: idea.inside.side ? { ...layout, columns: 1 } : layout, refill: doc.refill ?? {} }
  if (choice.double) planned.spreads = true
  else delete planned.spreads
  return reflowText(syncEveryPage(planned))
}

function titleIn(frame: Rect, sample: string, name: string, template: TextLayer): TextLayer {
  const size = Math.max(6, Math.round(Math.min(frame.height * 0.45, frame.width * 0.11)))
  const made = boxIn({ ...template, name, text: sample, middle: true, style: { ...template.style, size, weight: 700, lineHeight: 1.15, align: 'center' }, refill: { sample } }, frame)
  return fitText(made)
}

function frameShape(frame: Rect, name: string, color: string | null, outline: ShapeLayer['outline']): ShapeLayer {
  return {
    id: createId('layer'),
    kind: 'shape',
    name,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: frame.x + frame.width / 2, cy: frame.y + frame.height / 2, width: frame.width, height: frame.height, rotation: 0 },
    geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
    fill: color ? { kind: 'color', color } : { kind: 'none' },
    outline,
  }
}
