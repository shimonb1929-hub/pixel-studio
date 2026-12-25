import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping'
import { cleanPaths, curveSteps } from './curveBack.ts'
import { canFill, photoPlacement, polygonPoints } from './objects.ts'
import { geometryToPath, isStraight, pathInDesign, pointOnSegment, segmentAt, segmentCount, type ShapePath } from './path.ts'
import type { PhotoFill, Point, ShapeLayer } from './types.ts'
import { isWarped, warpedPaths } from './warp.ts'

// Making one shape out of several, as in Illustrator's Pathfinder, in plain words:
// join (all of them together), cut out (the ones on top cut holes in the bottom one), overlap (only
// where they all overlap), and apart (everywhere but where they overlap).
export type CombineMode = 'join' | 'cut' | 'overlap' | 'apart'

// A shape's outlines in the design: its main outline first, then the holes and pieces it has.
export function designPaths(layer: Pick<ShapeLayer, 'geometry' | 'box'>): ShapePath[] {
  const { geometry, box } = layer
  const w = Math.max(Math.abs(box.width), 1e-6)
  const h = Math.max(Math.abs(box.height), 1e-6)
  const polygon = polygonPoints(geometry, w, h)
  const own = isWarped(geometry) ? warpedPaths(geometry, w, h, polygon) : [geometryToPath(geometry, w, h, polygon), ...(geometry.parts ?? [])]
  return own.map((path) => pathInDesign(path, box))
}

// The same outlines as rings of points.
export function rings(layer: Pick<ShapeLayer, 'geometry' | 'box'>): Ring[] {
  return designPaths(layer).map(flatten)
}

// A closed path as a ring of points, with its curves followed closely.
export function flatten(path: ShapePath): Ring {
  const points: Pair[] = []
  for (let i = 0; i < segmentCount(path); i++) {
    const s = segmentAt(path, i)
    points.push([s.p0.x, s.p0.y])
    if (isStraight(s)) continue
    const steps = curveSteps(s)
    for (let k = 1; k < steps; k++) {
      const p = pointOnSegment(s, k / steps)
      points.push([p.x, p.y])
    }
  }
  return points
}
type Pair = [number, number]

// One shape's area: its outlines, filled where an odd number of them go around (so holes stay holes).
export function shapeArea(layer: ShapeLayer): MultiPolygon {
  const [first, ...rest] = rings(layer).map((ring): Polygon => [ring])
  return rest.length ? polygonClipping.xor(first, ...rest) : [first]
}

// Which shapes can be combined: closed ones that can be filled, not lines.
export function combinable(layer: ShapeLayer): boolean {
  return canFill(layer.geometry)
}

// The outlines of the combined shape, in the design, with the curves the shapes had. Shapes come bottom
// first. Empty when nothing is left (shapes that don't overlap have no overlap).
export function combinePaths(shapes: ShapeLayer[], mode: CombineMode): ShapePath[] {
  const [bottom, ...others] = shapes.map(shapeArea)
  if (!bottom) return []
  const result =
    others.length === 0
      ? bottom
      : mode === 'join'
        ? polygonClipping.union(bottom, ...others)
        : mode === 'cut'
          ? polygonClipping.difference(bottom, ...others)
          : mode === 'overlap'
            ? polygonClipping.intersection(bottom, ...others)
            : polygonClipping.xor(bottom, ...others)
  return cleanPaths(result, shapes.flatMap(designPaths))
}

// How a photo inside a w × h shape is placed so it stays where it was once the shape is
// `width` × `height` with its middle moved by `shift`. A bigger shape that the photo no longer
// covers gets the photo enlarged just enough, around the same middle.
export function keepPhoto(photo: PhotoFill, w: number, h: number, width: number, height: number, shift: Point): Pick<PhotoFill, 'zoom' | 'x' | 'y'> {
  const place = photoPlacement(photo, w, h)
  const cover = Math.max(width / photo.canvas.width, height / photo.canvas.height)
  const scale = place.width / photo.canvas.width
  const zoom = Math.max(1, scale / cover)
  const grow = (zoom * cover) / scale
  const pw = place.width * grow
  const ph = place.height * grow
  // The photo's middle, relative to the new shape's middle.
  const midX = place.x + place.width / 2 - shift.x
  const midY = place.y + place.height / 2 - shift.y
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  // photoPlacement puts the middle at fill.x * (pw - width) / 2.
  const x = pw - width > 1e-9 ? clamp((2 * midX) / (pw - width)) : 0
  const y = ph - height > 1e-9 ? clamp((2 * midY) / (ph - height)) : 0
  return { zoom, x, y }
}
