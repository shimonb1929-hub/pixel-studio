import { arrangeBox, layerInFrame, placeInBox } from './arrange.ts'
import { cropPhoto } from './cropPhoto.ts'
import { isLineShape } from './objects.ts'
import { unitsOf, type Unit } from './organize.ts'
import { boxFromRect, type TransformBox } from './transform.ts'
import type { EditorDocument, Layer } from './types.ts'

// Making the picked things the same size (pro: Make Same Width, Height, Size). They become as big
// as the biggest one, each growing from its own middle.

export type MatchSide = 'width' | 'height' | 'both'

interface Sized {
  unit: Unit
  // The one layer it is, or null for things kept together.
  layer: Layer | null
  box: TransformBox
  width: number
  height: number
}

const scaled = (box: TransformBox, k: number): TransformBox => ({ ...box, width: box.width * k, height: box.height * k })

function sizedOf(doc: EditorDocument, ids: string[]): Sized[] {
  const byId = new Map(doc.layers.map((l) => [l.id, l]))
  return unitsOf(doc, ids).flatMap((unit): Sized[] => {
    const layer = unit.ids.length === 1 ? byId.get(unit.ids[0])! : null
    // One thing is measured along its own sides, even when it's turned.
    const box = (layer && arrangeBox(layer)) ?? boxFromRect(unit.rect)
    return [{ unit, layer, box, width: Math.abs(box.width), height: Math.abs(box.height) }]
  })
}

// A straight line has a length but no height, so it only matches others in width.
function measures(thing: Sized, side: MatchSide): boolean {
  if (side !== 'width' && thing.layer?.kind === 'shape' && isLineShape(thing.layer.geometry) && thing.height < 2) return false
  return side === 'width' ? thing.width >= 1 : side === 'height' ? thing.height >= 1 : thing.width >= 1 && thing.height >= 1
}

function place(doc: EditorDocument, thing: Sized, to: TransformBox): Layer[] {
  if (thing.layer) return [placeInBox(thing.layer, to)]
  const ids = new Set(thing.unit.ids)
  return doc.layers.filter((l) => ids.has(l.id)).map((l) => layerInFrame(l, thing.box, to))
}

// Same width or same height keeps everything's proportions. Same size makes shapes exactly as wide
// and tall, crops photos to fit (they keep their whole picture), and makes words and things kept
// together as big as fits. Returns the same design when nothing changes.
export function matchSize(doc: EditorDocument, ids: string[], side: MatchSide): EditorDocument {
  const things = sizedOf(doc, ids).filter((thing) => measures(thing, side))
  if (things.length < 2) return doc
  const width = Math.max(...things.map((s) => s.width))
  const height = Math.max(...things.map((s) => s.height))
  const next = new Map<string, Layer>()
  for (const thing of things) {
    // Locked things keep their size; the others still grow to match them.
    if (thing.unit.fixed) continue
    const kx = width / thing.width
    const ky = height / thing.height
    const same = (k: number) => Math.abs(k - 1) < 1e-6
    let made: Layer[]
    if (side !== 'both') {
      const k = side === 'width' ? kx : ky
      if (same(k)) continue
      made = place(doc, thing, scaled(thing.box, k))
    } else {
      if (same(kx) && same(ky)) continue
      const { layer, box } = thing
      const exact = { ...box, width: Math.sign(box.width || 1) * width, height: Math.sign(box.height || 1) * height }
      if (layer?.kind === 'shape') made = [placeInBox(layer, exact)]
      else if (layer?.kind === 'raster' && !layer.character) {
        // Big enough to cover the size, then cropped to it around its middle.
        const cover = placeInBox(layer, scaled(box, Math.max(kx, ky)))
        const cropped = cover.kind === 'raster' ? cropPhoto(cover, { ...exact, width, height }) : cover
        made = [cropped.kind === 'raster' && cropped.box ? { ...cropped, box: exact } : cropped]
      } else {
        const k = Math.min(kx, ky)
        if (same(k)) continue
        made = place(doc, thing, scaled(box, k))
      }
    }
    for (const layer of made) next.set(layer.id, layer)
  }
  return next.size ? { ...doc, layers: doc.layers.map((l) => next.get(l.id) ?? l) } : doc
}
