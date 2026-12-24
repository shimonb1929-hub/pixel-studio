import { describe, expect, it, vi } from 'vitest'
import type { PaletteColor } from '../editor/palette.ts'
import type { ShapeLayer, TextLayer } from '../editor/types.ts'
import type { LayoutPhoto } from './layouts.ts'

// Measuring letters needs a browser; here a text's box just stays as it is.
vi.mock('../text/textLayer.ts', () => ({
  fitText: (layer: TextLayer) => layer,
  textName: (text: string) => text.slice(0, 28),
  changeText: (layer: TextLayer) => layer,
}))

const { LAYOUT_COLORS, buildLayout } = await import('./layouts.ts')
const { CUT_LAYOUTS, PHOTO_LAYOUTS, buildPhotoLayout, photoColors } = await import('./photoLayouts.ts')
const { contrastRatio } = await import('../editor/readable.ts')

const canvas = {} as HTMLCanvasElement
const photo = (width: number, height: number): LayoutPhoto => ({ width, height, adjust: null, fill: () => ({ kind: 'photo', canvas, zoom: 1, x: 0, y: 0 }) })
const isPhoto = (layer: { kind: string }): layer is ShapeLayer => layer.kind === 'shape' && (layer as ShapeLayer).fill.kind === 'photo'

describe('layouts around a photo', () => {
  it('has twelve, each with its own name', () => {
    expect(PHOTO_LAYOUTS).toHaveLength(12)
    expect(new Set(PHOTO_LAYOUTS.map((l) => l.id)).size).toBe(12)
    expect(new Set(PHOTO_LAYOUTS.map((l) => l.name)).size).toBe(12)
  })

  for (const layout of PHOTO_LAYOUTS) {
    it(`${layout.id} shows the photo, whatever its shape, and holds no picture of its own`, () => {
      // Without a photo there is no picture in it at all.
      expect(buildLayout(layout).layers.some((l) => l.kind === 'raster' || isPhoto(l))).toBe(false)
      for (const [w, h] of [[3000, 900], [1600, 1100], [1100, 1600], [900, 3000]]) {
        const doc = buildPhotoLayout(layout, LAYOUT_COLORS[0], photo(w, h))
        const photos = doc.layers.filter(isPhoto)
        expect(photos.length).toBe(layout.id === 'sheet-labels' ? 10 : 1)
        for (const { box } of photos) {
          expect(box.cy - box.height / 2).toBeGreaterThan(-2)
          expect(box.cy + box.height / 2).toBeLessThan(doc.height)
        }
      }
    })
  }

  for (const layout of CUT_LAYOUTS) {
    it(`${layout.id} holds the main thing once, kept in its own shape`, () => {
      expect(buildLayout(layout).layers.some((l) => l.kind === 'raster')).toBe(false)
      const thing = { width: 300, height: 100 } as HTMLCanvasElement
      const doc = buildPhotoLayout(layout, LAYOUT_COLORS[0], { ...photo(4, 3), thing })
      const things = doc.layers.filter((l) => l.kind === 'raster')
      expect(things).toHaveLength(1)
      const box = things[0].box!
      expect(box.width / box.height).toBeCloseTo(3)
      expect(box.width).toBeLessThan(doc.width)
    })
  }

  it('changes all the labels when one changes', () => {
    const labels = buildPhotoLayout(PHOTO_LAYOUTS.find((l) => l.id === 'sheet-labels')!, LAYOUT_COLORS[0], photo(4, 3)).layers
    const titles = labels.filter((l) => l.kind === 'text' && l.text === 'Homemade')
    expect(titles).toHaveLength(10)
    expect(titles[0].linked).toBeTruthy()
    expect(new Set(titles.map((l) => l.linked)).size).toBe(1)
  })
})

describe('colors from the photo', () => {
  const color = (hex: string, share: number, lightness: number, chroma: number): PaletteColor => ({ hex, share, lightness, chroma })
  const palettes: Record<string, PaletteColor[]> = {
    colorful: [color('#2b6e8f', 0.4, 0.5, 0.09), color('#b5432e', 0.1, 0.52, 0.16), color('#cfe2f2', 0.4, 0.9, 0.03)],
    yellow: [color('#ffe94a', 0.8, 0.92, 0.17), color('#fff6b0', 0.2, 0.96, 0.08)],
    gray: [color('#222222', 0.5, 0.25, 0), color('#dddddd', 0.5, 0.9, 0)],
    nothing: [],
  }
  for (const [name, palette] of Object.entries(palettes)) {
    it(`always reads well: ${name}`, () => {
      const set = photoColors(palette)
      expect(contrastRatio(set.onMain, set.main)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(set.main, set.page)).toBeGreaterThanOrEqual(4.5)
      for (const under of [set.page, set.paper, set.soft]) expect(contrastRatio(set.ink, under)).toBeGreaterThanOrEqual(7)
    })
  }

  it('stays gray for a gray photo', () => {
    const { main } = photoColors(palettes.gray)
    expect(main.slice(1, 3)).toBe(main.slice(3, 5))
  })
})
