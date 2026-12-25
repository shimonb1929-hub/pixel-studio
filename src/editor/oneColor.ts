import polygonClipping, { type MultiPolygon } from 'polygon-clipping'
import { cleanPaths } from './curveBack.ts'
import { hexToRgb, normalizeHex } from './color.ts'
import { shapeWithPaths } from './cutPaths.ts'
import type { ShapePath } from './path.ts'
import { luminance } from './readable.ts'
import { coverOf } from './together.ts'
import type { ShapeFill, ShapeLayer } from './types.ts'

// A logo in one color, for stamps, engraving, embroidery and cheap printing: one clean shape. Things
// lying on top of others in another color are cut out of them, so nothing disappears: a white
// star on a blue circle becomes a star-shaped hole.

function lightOf(color: string): number {
  return luminance(hexToRgb(normalizeHex(color.slice(0, 7)) ?? '#000000'))
}

// The color a fill mostly looks like.
export function mainColor(fill: ShapeFill): string | null {
  if (fill.kind === 'color') return fill.color
  if (fill.kind === 'gradient') return fill.gradient.stops[Math.floor(fill.gradient.stops.length / 2)].color
  if (fill.kind === 'pattern') return fill.pattern.background ?? fill.pattern.color
  return fill.kind === 'photo' ? '#808080' : null
}

function sizeOf(area: MultiPolygon): number {
  let sum = 0
  for (const polygon of area)
    polygon.forEach((ring, i) => {
      let a = 0
      for (let k = 0; k < ring.length; k++) a += ring[k][0] * ring[(k + 1) % ring.length][1] - ring[(k + 1) % ring.length][0] * ring[k][1]
      sum += ((i ? -1 : 1) * Math.abs(a)) / 2
    })
  return sum
}

// Lighter than this counts as the paper itself, when nothing is below it and something lies on it.
const PAPER = 0.85

interface Region {
  area: MultiPolygon
  color: string
  ink: boolean
}

// The shapes as one shape in `color`, bottom shape first. Null when nothing would be left.
export function oneColor(shapes: ShapeLayer[], color: string, id: string, name: string): ShapeLayer | null {
  const parts: { area: MultiPolygon; from: ShapePath[]; color: string; empty?: boolean }[] = []
  for (const shape of shapes) {
    const fill = mainColor(shape.fill)
    const line = shape.outline && shape.outline.width > 0 ? shape.outline.color : null
    // The inside and an outline in another color are two things, one over the other.
    // A light inside with a dark line around it stays a line around nothing.
    const empty = !!fill && !!line && lightOf(fill) - lightOf(line) > 0.25
    if (fill) parts.push({ ...coverOf(line === fill ? shape : { ...shape, outline: null }), color: fill, empty })
    if (line && line !== fill) parts.push({ ...coverOf({ ...shape, fill: { kind: 'none' } }), color: line })
  }
  const solid = parts.filter((p) => p.area.length)
  if (!solid.length) return null
  const allLight = solid.every((p) => lightOf(p.color) > PAPER)
  let regions: Region[] = []
  solid.forEach(({ area, color: own, empty }, at) => {
    // What it mostly lies on.
    let below: Region | null = null
    let most = sizeOf(area) * 0.5
    for (const region of regions) {
      const over = sizeOf(polygonClipping.intersection(region.area, area))
      if (over > most) {
        most = over
        below = region
      }
    }
    const ink = below ? (below.color.toLowerCase() === own.toLowerCase() ? below.ink : !below.ink) : empty ? false : allLight || lightOf(own) <= PAPER || !solid.slice(at + 1).some((p) => sizeOf(polygonClipping.intersection(area, p.area)) > sizeOf(p.area) * 0.5)
    regions = regions.flatMap((r) => {
      const rest = polygonClipping.difference(r.area, area)
      return rest.length ? [{ ...r, area: rest }] : []
    })
    regions.push({ area, color: own, ink })
  })
  const inks = regions.filter((r) => r.ink).map((r) => r.area)
  if (!inks.length) return null
  const paths = cleanPaths(polygonClipping.union(inks[0], ...inks.slice(1)), solid.flatMap((p) => p.from))
  if (!paths.length) return null
  const { effects: _e, blend: _b, linked: _l, everyPage: _p, hide: _h, link: _k, motion: _m, group: _g, ...look } = shapes[0]
  return shapeWithPaths({ ...look, opacity: 1, adjust: null, fill: { kind: 'color', color }, outline: null }, paths, id, name)
}
