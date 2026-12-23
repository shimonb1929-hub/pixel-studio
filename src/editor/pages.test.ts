import { describe, expect, it } from 'vitest'
import { resizeDocument } from './documentOps.ts'
import { addPage, allPages, changeEveryPage, facingPage, goToPage, movePage, movePageTo, pageCount, pageDocuments, pageIndex, pageOfLayer, readsRightToLeft, removePage } from './pages.ts'
import type { EditorDocument, ShapeLayer } from './types.ts'

const shape = (id: string): ShapeLayer => ({
  id,
  kind: 'shape',
  name: id,
  visible: true,
  opacity: 1,
  locked: false,
  adjust: null,
  box: { cx: 100, cy: 50, width: 40, height: 20, rotation: 0 },
  geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
  fill: { kind: 'color', color: '#ff0000' },
  outline: null,
})

const design = (): EditorDocument => ({
  id: 'd',
  name: 'Menu',
  width: 400,
  height: 300,
  background: '#ffffff',
  layers: [shape('a')],
  activeLayerId: 'a',
  selection: null,
})

describe('pages', () => {
  it('a new design has one page and no page list', () => {
    expect(pageCount(design())).toBe(1)
    expect(design().pages).toBeUndefined()
  })

  it('adds an empty page after this one, with the same page color, and goes to it', () => {
    const two = addPage(design())
    expect(pageCount(two)).toBe(2)
    expect(pageIndex(two)).toBe(1)
    expect(two.layers).toEqual([])
    expect(two.background).toBe('#ffffff')
    expect(allPages(two)[0].layers.map((l) => l.id)).toEqual(['a'])
  })

  it('keeps each page’s things when going back and forth', () => {
    let doc = addPage(design())
    doc = { ...doc, layers: [shape('b')], activeLayerId: 'b' }
    doc = goToPage(doc, 0)
    expect(doc.layers.map((l) => l.id)).toEqual(['a'])
    doc = goToPage(doc, 1)
    expect(doc.layers.map((l) => l.id)).toEqual(['b'])
    expect(pageOfLayer(doc, 'a')).toBe(0)
  })

  it('copies a page with new layers that keep their names', () => {
    const doc = addPage(design(), true)
    expect(doc.layers).toHaveLength(1)
    expect(doc.layers[0].id).not.toBe('a')
    expect(doc.layers[0].name).toBe('a')
    expect(doc.activeLayerId).toBe(doc.layers[0].id)
  })

  it('moves and deletes pages, back to a plain design at one page', () => {
    let doc = addPage(design())
    doc = { ...doc, layers: [shape('b')] }
    doc = movePage(doc, -1)
    expect(pageIndex(doc)).toBe(0)
    expect(allPages(doc).map((p) => p.layers[0]?.id)).toEqual(['b', 'a'])
    expect(movePage(doc, -1)).toBe(doc)
    doc = removePage(doc)
    expect(pageCount(doc)).toBe(1)
    expect(doc.pages).toBeUndefined()
    expect(doc.layers.map((l) => l.id)).toEqual(['a'])
    expect(removePage(doc)).toBe(doc)
  })

  it('puts a page anywhere in the row, with the open page staying open', () => {
    let doc = design()
    for (const id of ['b', 'c', 'd']) doc = { ...addPage(doc), layers: [shape(id)], activeLayerId: id }
    doc = goToPage(doc, 1)
    const order = (d: typeof doc) => allPages(d).map((p) => p.layers[0]?.id).join('')
    expect(order(doc)).toBe('abcd')
    const last = movePageTo(doc, 0, 3)
    expect(order(last)).toBe('bcda')
    expect([pageIndex(last), last.layers[0].id]).toEqual([0, 'b'])
    const first = movePageTo(doc, 1, 0)
    expect(order(first)).toBe('bacd')
    expect([pageIndex(first), first.layers[0].id]).toEqual([0, 'b'])
    expect(order(movePageTo(doc, 3, 1))).toBe('adbc')
    expect(movePageTo(doc, 2, 2)).toBe(doc)
    expect(movePageTo(doc, 2, 9)).toBe(doc)
  })

  it('resizes every page together', () => {
    let doc = addPage(design())
    doc = { ...doc, layers: [shape('b')] }
    doc = changeEveryPage(doc, (page) => resizeDocument(page, 800, 600))
    expect([doc.width, doc.height]).toEqual([800, 600])
    const [first, second] = pageDocuments(doc)
    expect(first.layers[0].kind === 'shape' && first.layers[0].box.cx).toBe(200)
    expect(second.layers[0].kind === 'shape' && second.layers[0].box.cx).toBe(200)
    expect(pageIndex(doc)).toBe(1)
  })
})

describe('facing pages', () => {
  const book = (pages: number, text = '') => {
    let doc: EditorDocument = { ...design(), spreads: true }
    if (text) doc = { ...doc, layers: [...doc.layers, { id: 't', kind: 'text', name: 't', visible: true, opacity: 1, locked: false, adjust: null, box: { cx: 0, cy: 0, width: 10, height: 10, rotation: 0 }, text, style: { font: 'heebo', size: 20, weight: 400, italic: false, color: '#000000', align: 'auto', direction: 'auto', letterSpacing: 0, lineHeight: 1.2 }, wrap: false }] }
    for (let i = 1; i < pages; i++) doc = addPage(doc)
    return doc
  }

  it('the first page stands alone, then pages pair up 2 with 3, 4 with 5', () => {
    const doc = book(5)
    expect(facingPage(goToPage(doc, 0))).toBeNull()
    expect(facingPage(goToPage(doc, 1))).toEqual({ index: 2, side: 'right' })
    expect(facingPage(goToPage(doc, 2))).toEqual({ index: 1, side: 'left' })
    expect(facingPage(goToPage(doc, 3))).toEqual({ index: 4, side: 'right' })
    // The last page with no partner stands alone; so does every page when it's turned off.
    expect(facingPage(goToPage(book(4), 3))).toBeNull()
    expect(facingPage({ ...goToPage(doc, 1), spreads: undefined })).toBeNull()
  })

  it('a book in Hebrew or Yiddish turns the other way', () => {
    const doc = book(3, 'שלום עליכם')
    expect(readsRightToLeft(doc)).toBe(true)
    expect(facingPage(goToPage(doc, 1))).toEqual({ index: 2, side: 'left' })
    expect(readsRightToLeft(book(3, 'Hello there'))).toBe(false)
  })
})
