import { renameStories } from '../text/textFlow.ts'
import { createId, duplicateLayer } from './document.ts'
import { resizeDocument } from './documentOps.ts'
import { MAX_PAGES } from './project.ts'
import { allPages, insertPages, pageCount, pageDocuments } from './pages.ts'
import type { DesignPage, EditorDocument, Layer } from './types.ts'

// Pages of another file (a design, a PDF, a Word document or photos) added to the open design.

// Things in the other design that belong together (kept together, or linked copies) still do, but
// never with things that were already here, not even when a file is added twice.
function newNames(): (name: string) => string {
  const names = new Map<string, string>()
  return (name) => {
    if (!names.has(name)) names.set(name, createId('joined'))
    return names.get(name)!
  }
}

// The other design's pages with everything on them, ready to go into `doc`.
export function pagesToAdd(doc: EditorDocument, other: EditorDocument): DesignPage[] {
  const shape = doc.width / doc.height
  // The same shape of page (A4 made for a screen, A4 made for print) becomes the same size too.
  const sized = pageDocuments(other).map((page) =>
    (page.width !== doc.width || page.height !== doc.height) && Math.abs(page.width / page.height / shape - 1) < 0.01 ? resizeDocument(page, doc.width, doc.height) : page,
  )
  const ownNumbers = allPages(doc).some((page) => page.layers.some((l) => l.kind === 'text' && l.pageNumber))
  const group = newNames()
  const linked = newNames()
  const pages = sized.map((page) => ({
    page,
    layers: page.layers
      // This design numbers its pages already.
      .filter((l) => !(ownNumbers && l.kind === 'text' && l.pageNumber))
      .map((layer) => {
        // What was on every page of the other design is only on its own pages here.
        const { everyPage: _, ...rest } = layer
        const copy = { ...duplicateLayer(rest as Layer), name: layer.name, locked: layer.locked } as Layer
        if (layer.kind === 'text' && copy.kind === 'text') {
          if (layer.flow) copy.flow = layer.flow
          delete copy.styleId
        }
        if (layer.group) copy.group = { ...layer.group, id: group(layer.group.id) }
        if (layer.linked) copy.linked = linked(layer.linked)
        return copy
      }),
  }))
  // Text that runs from page to page keeps running, as a story of its own.
  const renamed = renameStories(pages.flatMap((p) => p.layers))
  let at = 0
  return pages.map(({ page, layers }) => {
    const mine = renamed.slice(at, (at += layers.length))
    const active = page.layers.findIndex((l) => l.id === page.activeLayerId)
    return {
      id: createId('page'),
      width: page.width,
      height: page.height,
      background: page.background,
      pageGradient: page.pageGradient ?? null,
      layers: mine,
      activeLayerId: mine[active]?.id ?? '',
    }
  })
}

// The design with the other designs' pages after the open one, showing the first of them. `left` counts
// pages there was no more room for.
export function addDesignPages(doc: EditorDocument, others: EditorDocument[]): { doc: EditorDocument; added: number; left: number } {
  const pages = others.flatMap((other) => pagesToAdd(doc, other))
  const room = Math.max(0, MAX_PAGES - pageCount(doc))
  const added = pages.slice(0, room)
  return { doc: insertPages(doc, added), added: added.length, left: pages.length - added.length }
}
