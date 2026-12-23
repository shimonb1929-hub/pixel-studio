import { describe, expect, it } from 'vitest'
import { addDesignPages } from './joinDesigns.ts'
import { allPages, insertPages, pageCount, pageIndex } from './pages.ts'
import { MAX_PAGES } from './project.ts'
import type { EditorDocument, ShapeLayer } from './types.ts'

const shape = (id: string, more: Partial<ShapeLayer> = {}): ShapeLayer => ({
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
  ...more,
})

const design = (width: number, height: number, layers: ShapeLayer[]): EditorDocument => ({ id: 'd', name: 'Menu', width, height, background: '#ffffff', layers, activeLayerId: layers[0]?.id ?? '', selection: null })

describe('adding the pages of other files', () => {
  it('puts them after the open page, the same shape of page at the same size', () => {
    const mine = design(400, 300, [shape('a')])
    const { doc, added } = addDesignPages(mine, [design(800, 600, [shape('b')]), design(500, 500, [shape('c')])])
    expect(added).toBe(2)
    expect(pageIndex(doc)).toBe(1)
    const pages = allPages(doc)
    expect(pages.map((p) => [p.width, p.height, p.layers[0].name])).toEqual([[400, 300, 'a'], [400, 300, 'b'], [500, 500, 'c']])
    expect((pages[1].layers[0] as ShapeLayer).box).toMatchObject({ cx: 50, cy: 25, width: 20, height: 10 })
    expect((pages[2].layers[0] as ShapeLayer).box).toMatchObject({ cx: 100, width: 40 })
  })

  it('keeps things together among themselves only, even when a file is added twice', () => {
    const kept = { group: { id: 'g', name: 'Logo' }, linked: 'l', everyPage: 'e' }
    const mine = design(400, 300, [shape('a', kept), shape('b', kept)])
    const { doc } = addDesignPages(mine, [mine, mine])
    const things = allPages(doc).map((p) => p.layers)
    const groups = things.map(([a, b]) => (expect(a.group!.id).toBe(b.group!.id), a.group!.id))
    expect(new Set(groups).size).toBe(3)
    expect(new Set(things.map(([a]) => a.linked)).size).toBe(3)
    expect(new Set(things.flat().map((l) => l.id)).size).toBe(6)
    expect(things[1][0].everyPage).toBeUndefined()
  })

  it('stops at the most pages a design can have', () => {
    const mine = design(400, 300, [])
    const many = insertPages(mine, Array.from({ length: MAX_PAGES - 3 }, (_, i) => ({ id: `p${i}`, width: 400, height: 300, background: null, layers: [], activeLayerId: '' })))
    const { doc, added, left } = addDesignPages(many, [mine, mine, mine])
    expect([pageCount(doc), added, left]).toEqual([MAX_PAGES, 2, 1])
  })
})
