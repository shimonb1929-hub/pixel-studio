import { isLineShape } from './objects.ts'
import type { EditorDocument, Layer } from './types.ts'

// Finding everything on the page like the thing that's picked (pro: Select Same).

export type LikeBy = 'kind' | 'color' | 'font'

type LikeKind = 'photo' | 'text' | 'table' | 'line' | 'shape' | 'character'

function kindOf(layer: Layer): LikeKind {
  if (layer.kind === 'raster') return layer.character ? 'character' : 'photo'
  if (layer.kind === 'shape') return isLineShape(layer.geometry) ? 'line' : 'shape'
  return layer.kind
}

// The main color of a thing: the inside of a shape, or its line when it's empty, and the letters of
// text. Photos have none.
export function mainColor(layer: Layer): string | null {
  if (layer.kind === 'text' || layer.kind === 'table') return layer.style.gradient ? null : layer.style.color.toLowerCase()
  if (layer.kind !== 'shape') return null
  if (!isLineShape(layer.geometry) && layer.fill.kind !== 'none') return layer.fill.kind === 'color' ? layer.fill.color.toLowerCase() : null
  return layer.outline && !layer.outline.gradient ? layer.outline.color.toLowerCase() : null
}

const fontOf = (layer: Layer): string | null => (layer.kind === 'text' || layer.kind === 'table' ? layer.style.font : null)

// Whether there is something to go by.
export function canPickLike(layer: Layer | null | undefined, by: LikeBy): boolean {
  if (!layer) return false
  return by === 'kind' || (by === 'color' ? mainColor(layer) !== null : fontOf(layer) !== null)
}

// Everything visible and unlocked on the page that has the same kind, color or font.
export function likeIt(doc: EditorDocument, layer: Layer, by: LikeBy): string[] {
  const same = (other: Layer) =>
    by === 'kind' ? kindOf(other) === kindOf(layer) : by === 'color' ? mainColor(other) === mainColor(layer) : fontOf(other) === fontOf(layer)
  return doc.layers.filter((l) => l.id === layer.id || (l.visible && !l.locked && same(l))).map((l) => l.id)
}
