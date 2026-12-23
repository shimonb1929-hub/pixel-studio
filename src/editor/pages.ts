import { createId, duplicateLayer } from './document.ts'
import { renameStories } from '../text/textFlow.ts'
import type { DesignPage, EditorDocument, Layer } from './types.ts'

// Designs with several pages, like a booklet or a menu. Only the page being worked on is "open":
// its content sits on the design itself, so every tool works on it unchanged. The other pages wait
// in `pages` until they're picked. Each page has its own size: the design's width and height are the
// open page's.

export function pageCount(doc: EditorDocument): number {
  return doc.pages?.length ?? 1
}

export function pageIndex(doc: EditorDocument): number {
  return doc.pages ? (doc.pageIndex ?? 0) : 0
}

function openPage(doc: EditorDocument): DesignPage {
  const id = doc.pages?.[pageIndex(doc)]?.id ?? `${doc.id}-page`
  return { id, width: doc.width, height: doc.height, background: doc.background, pageGradient: doc.pageGradient ?? null, layers: doc.layers, activeLayerId: doc.activeLayerId }
}

// Every page as it is now, in order.
export function allPages(doc: EditorDocument): DesignPage[] {
  if (!doc.pages) return [openPage(doc)]
  const index = pageIndex(doc)
  return doc.pages.map((page, i) => (i === index ? openPage(doc) : page))
}

// The design showing `pages[index]`, or a plain one-page design when only one page is left.
function withPages(doc: EditorDocument, pages: DesignPage[], index: number): EditorDocument {
  const page = pages[index]
  // A selection belongs to the page it was made on.
  const next: EditorDocument = { ...doc, width: page.width, height: page.height, background: page.background, pageGradient: page.pageGradient ?? null, layers: page.layers, activeLayerId: page.activeLayerId, selection: null }
  if (pages.length === 1) {
    delete next.pages
    delete next.pageIndex
    // The one page goes by the design's own id from now on, and its scene with it.
    if (doc.video) {
      const { [page.id]: scene } = doc.video.scenes
      next.video = { ...doc.video, scenes: scene ? { [`${doc.id}-page`]: scene } : {} }
    }
    return next
  }
  return { ...next, pages, pageIndex: index }
}

export function goToPage(doc: EditorDocument, index: number): EditorDocument {
  if (index === pageIndex(doc) || index < 0 || index >= pageCount(doc)) return doc
  return withPages(doc, allPages(doc), index)
}

// The design with every page's layers changed. The same design when nothing changes.
export function mapPages(doc: EditorDocument, change: (layers: Layer[]) => Layer[]): EditorDocument {
  const layers = change(doc.layers)
  const next = layers === doc.layers ? doc : { ...doc, layers }
  if (!doc.pages) return next
  const index = pageIndex(doc)
  let changed = false
  const pages = doc.pages.map((page, i) => {
    if (i === index) return page
    const layers = change(page.layers)
    if (layers === page.layers) return page
    changed = true
    return { ...page, layers }
  })
  return changed ? { ...next, pages } : next
}

// Copies of a page's layers for another page. Copies keep their names; pixels are copied, since
// painting changes them in place. Text running on from box to box keeps doing so on the copy, as a
// story of its own.
export function copyPageLayers(layers: Layer[]): Layer[] {
  return renameStories(layers.map((layer) => ({ ...duplicateLayer(layer), name: layer.name, locked: layer.locked, ...(layer.kind === 'text' && layer.flow ? { flow: layer.flow } : {}), ...(layer.everyPage ? { everyPage: layer.everyPage } : {}) }) as Layer))
}

// An empty page like another one: the same size and color, with the things that are on every page.
export function emptyPageLike(page: DesignPage): DesignPage {
  const shared = page.layers.filter((l) => l.everyPage).map((l): Layer => {
    const { group: _, ...rest } = l
    return { ...rest, id: createId('layer') } as Layer
  })
  return { id: createId('page'), width: page.width, height: page.height, background: page.background, pageGradient: page.pageGradient ?? null, layers: shared, activeLayerId: '' }
}

// Adds a page after the one being worked on and goes to it: empty with the same page color, or a
// copy of it.
export function addPage(doc: EditorDocument, copy = false): EditorDocument {
  const pages = allPages(doc)
  const index = pageIndex(doc)
  const current = pages[index]
  let page = emptyPageLike(current)
  if (copy) {
    const layers = copyPageLayers(current.layers)
    const active = current.layers.findIndex((l) => l.id === current.activeLayerId)
    page = { ...page, layers, activeLayerId: layers[active]?.id ?? '' }
  }
  pages.splice(index + 1, 0, page)
  return withPages(doc, pages, index + 1)
}

// The design with other pages, showing `pages[index]`.
export function replacePages(doc: EditorDocument, pages: DesignPage[], index: number): EditorDocument {
  return withPages(doc, pages, index)
}

// Puts new pages right after the one being worked on and goes to the first of them.
export function insertPages(doc: EditorDocument, added: DesignPage[]): EditorDocument {
  if (added.length === 0) return doc
  const pages = allPages(doc)
  const index = pageIndex(doc)
  pages.splice(index + 1, 0, ...added)
  return withPages(doc, pages, index + 1)
}

export function removePage(doc: EditorDocument): EditorDocument {
  const pages = allPages(doc)
  if (pages.length < 2) return doc
  const index = pageIndex(doc)
  pages.splice(index, 1)
  return withPages(doc, pages, Math.min(index, pages.length - 1))
}

// Moves the page being worked on one place earlier (-1) or later (1).
export function movePage(doc: EditorDocument, direction: 1 | -1): EditorDocument {
  const pages = allPages(doc)
  const index = pageIndex(doc)
  const target = index + direction
  if (target < 0 || target >= pages.length) return doc
  ;[pages[index], pages[target]] = [pages[target], pages[index]]
  return withPages(doc, pages, target)
}

// Moves a page to another place in the row. The page being worked on stays the one that is open.
export function movePageTo(doc: EditorDocument, from: number, to: number): EditorDocument {
  const pages = allPages(doc)
  if (from === to || !pages[from] || !pages[to]) return doc
  const open = pages[pageIndex(doc)].id
  pages.splice(to, 0, ...pages.splice(from, 1))
  // Nothing on the open page changes, so what's selected on it stays selected.
  return { ...withPages(doc, pages, pages.findIndex((p) => p.id === open)), selection: doc.selection }
}

// A page as a one-page design.
function pageDocument(doc: EditorDocument, page: DesignPage): EditorDocument {
  return { ...doc, pages: undefined, pageIndex: undefined, width: page.width, height: page.height, background: page.background, pageGradient: page.pageGradient ?? null, layers: page.layers, activeLayerId: page.activeLayerId, selection: null }
}

// Whether every page has the same size.
export function pagesSameSize(doc: EditorDocument): boolean {
  return allPages(doc).every((page) => page.width === doc.width && page.height === doc.height)
}

// Runs a change of the whole design (crop, resize, turn) on every page the size of the open one, so
// they all stay the same size. Pages of other sizes (made with Make other sizes) are left as they
// are. `update` gets each page as a one-page design.
export function changeEveryPage(doc: EditorDocument, update: (page: EditorDocument) => EditorDocument): EditorDocument {
  if (!doc.pages) return update(doc)
  const index = pageIndex(doc)
  const results = allPages(doc).map((page, i) => {
    if (i === index) return update({ ...pageDocument(doc, page), selection: doc.selection })
    return page.width === doc.width && page.height === doc.height ? update(pageDocument(doc, page)) : null
  })
  const pages = results.map((r, i): DesignPage => (r ? { id: doc.pages![i].id, width: r.width, height: r.height, background: r.background, pageGradient: r.pageGradient ?? null, layers: r.layers, activeLayerId: r.activeLayerId } : doc.pages![i]))
  const open = results[index]!
  // The open page's result carries everything else the change did to the design (like its size).
  return { ...open, pages, pageIndex: index }
}

// The page holding a layer, or -1.
export function pageOfLayer(doc: EditorDocument, layerId: string): number {
  return allPages(doc).findIndex((page) => page.layers.some((l) => l.id === layerId))
}

// Each page as a one-page design, for downloads and previews.
export function pageDocuments(doc: EditorDocument): EditorDocument[] {
  return allPages(doc).map((page) => pageDocument(doc, page))
}

// Facing pages (pro: Spreads): the first page stands alone, like a book's cover, then the pages go
// in pairs, 2 with 3, 4 with 5. In a book that reads left to right the even page is on the left;
// in Hebrew and Yiddish, which read right to left, it's on the right.
export function facingPage(doc: EditorDocument, rtl = readsRightToLeft(doc)): { index: number; side: 'left' | 'right' } | null {
  if (!doc.spreads) return null
  const count = pageCount(doc)
  const index = pageIndex(doc)
  const number = index + 1
  if (number === 1) return null
  const partner = number % 2 === 0 ? index + 1 : index - 1
  if (partner < 1 || partner >= count) return null
  // The partner of an even page comes after it, which is to the right when reading left to right.
  const after = partner > index
  return { index: partner, side: after !== rtl ? 'right' : 'left' }
}

const RTL_LETTER = /[֐-׿יִ-ﭏ]/g
const LATIN_LETTER = /[A-Za-zÀ-ɏ]/g

// Whether the design's words are mostly Hebrew or Yiddish, so its pages turn the other way.
export function readsRightToLeft(doc: EditorDocument): boolean {
  let rtl = 0
  let ltr = 0
  for (const page of allPages(doc)) {
    for (const layer of page.layers) {
      const text = layer.kind === 'text' ? layer.text : layer.kind === 'table' ? layer.cells.flat().join(' ') : ''
      if (!text) continue
      rtl += text.match(RTL_LETTER)?.length ?? 0
      ltr += text.match(LATIN_LETTER)?.length ?? 0
    }
  }
  return rtl > ltr
}
