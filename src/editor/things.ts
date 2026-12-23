import { arrangeBox, slideLayer } from './arrange.ts'
import { layersPicture } from './compose.ts'
import { createId, duplicateLayer } from './document.ts'
import { layerBounds } from './objects.ts'
import { unionRect, type Rect } from './geometry.ts'
import { tidyGroups } from './layers.ts'
import { copiedPage } from '../text/pastedWords.ts'
import type { EditorDocument, Layer, LayerGroup } from './types.ts'

// Copied things: words stay words, shapes stay shapes and photos keep all their pixels, so what is
// pasted (on this page, another page or another design) can still be changed like the original.

export interface Things {
  // Bottom first, as they were when they were copied.
  layers: Layer[]
}

// A copy that later changes to the design can't touch. Painting changes a picture's pixels in
// place, so pictures get pixels of their own.
function copyOf(layer: Layer): Layer {
  return { ...duplicateLayer(layer), name: layer.name }
}

export function takeThings(doc: EditorDocument, ids: string[]): Things {
  const chosen = doc.layers.filter((l) => ids.includes(l.id))
  // Things only stay together when everything they're kept together with was copied too.
  const whole = (group: LayerGroup) => doc.layers.filter((l) => l.group?.id === group.id).every((l) => ids.includes(l.id))
  return {
    layers: chosen.map((layer) => {
      const { group, ...rest } = copyOf(layer)
      return (group && whole(group) ? { ...rest, group } : rest) as Layer
    }),
  }
}

// How the things look together, for pasting into other programs.
export function thingsPicture(doc: EditorDocument, things: Things) {
  return layersPicture(doc, things.layers.map((l) => ({ ...l, visible: true })))
}

// The words in the things, when there's nothing but words: a table as rows other programs can read.
export function thingsText({ layers }: Things): string | null {
  const parts: string[] = []
  for (const layer of layers) {
    if (layer.kind === 'text') parts.push(layer.text)
    else if (layer.kind === 'table') parts.push(layer.cells.map((row) => row.map((cell) => (/["\n\t]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)).join('\t')).join('\n'))
    else return null
  }
  const text = parts.join('\n')
  return text.trim() ? text : null
}

// The same words as a web page, with their looks. Tables stay rows of plain words.
export function thingsPage({ layers }: Things): string | null {
  const words = layers.map((layer) => (layer.kind === 'text' && layer.text.trim() ? copiedPage(layer) : null))
  return words.length && words.every((html) => html !== null) ? words.join('') : null
}

function boundsOf(layers: Layer[]): Rect | null {
  return layers.reduce<Rect | null>((all, layer) => unionRect(all, layerBounds(layer)), null)
}

function sameSpot(a: Layer, b: Layer): boolean {
  if (a.kind !== b.kind) return false
  const p = arrangeBox(a)
  const q = arrangeBox(b)
  if (!p || !q) return false
  return Math.abs(p.cx - q.cx) < 0.5 && Math.abs(p.cy - q.cy) < 0.5 && Math.abs(p.width - q.width) < 0.5 && Math.abs(p.height - q.height) < 0.5
}

// How far the things move when they're pasted. They go back where they were copied from; when
// something just like them is still there, a little beside it, so the copy can be seen; and when
// that spot is outside this design, to its middle.
export function pasteShift(doc: EditorDocument, things: Things): { dx: number; dy: number } {
  const bounds = boundsOf(things.layers)
  if (!bounds) return { dx: 0, dy: 0 }
  const outside = bounds.x >= doc.width || bounds.y >= doc.height || bounds.x + bounds.width <= 0 || bounds.y + bounds.height <= 0
  const start = outside
    ? { dx: Math.round((doc.width - bounds.width) / 2 - bounds.x), dy: Math.round((doc.height - bounds.height) / 2 - bounds.y) }
    : { dx: 0, dy: 0 }
  const step = Math.max(8, Math.round(Math.min(doc.width, doc.height) * 0.03))
  const top = things.layers[things.layers.length - 1]
  let shift = start
  for (let i = 0; i < 40; i++) {
    const placed = slideLayer(top, shift.dx, shift.dy)
    if (!doc.layers.some((l) => sameSpot(l, placed))) break
    shift = { dx: shift.dx + step, dy: shift.dy + step }
  }
  return shift
}

// The design with the things on it, above what's picked. `ids` are the new things.
export function pasteThings(doc: EditorDocument, things: Things, { dx, dy } = pasteShift(doc, things)): { doc: EditorDocument; ids: string[] } {
  if (things.layers.length === 0) return { doc, ids: [] }
  const groups = new Map<string, LayerGroup>()
  const added = things.layers.map((layer) => {
    const made = { ...slideLayer(copyOf(layer), dx, dy) }
    if (layer.group) {
      if (!groups.has(layer.group.id)) groups.set(layer.group.id, { ...layer.group, id: createId('group') })
      made.group = groups.get(layer.group.id)
    }
    // A saved text style or linked copies that aren't in this design have nothing to follow here.
    if (made.kind === 'text' && made.styleId && !doc.textStyles?.some((s) => s.id === made.styleId)) delete made.styleId
    if (made.linked && !doc.layers.some((l) => l.linked === made.linked)) delete made.linked
    return made as Layer
  })
  let index = doc.layers.findIndex((l) => l.id === doc.activeLayerId)
  const group = doc.layers[index]?.group?.id
  while (group && doc.layers[index + 1]?.group?.id === group) index++
  const layers = [...doc.layers]
  layers.splice(index === -1 ? layers.length : index + 1, 0, ...added)
  const ids = added.map((l) => l.id)
  return { doc: tidyGroups({ ...doc, layers, activeLayerId: ids[ids.length - 1], selection: null }), ids }
}
