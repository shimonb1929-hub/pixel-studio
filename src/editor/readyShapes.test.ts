import { describe, expect, test } from 'vitest'
import { pathBounds } from './path.ts'
import { READY_SHAPES, readyShapeGeometry, readyShapeRatio } from './readyShapes.ts'

const ids = READY_SHAPES.flatMap((g) => g.shapes.map((s) => s.id))

describe('ready shapes', () => {
  test('each has its own id and name', () => {
    expect(new Set(ids).size).toBe(ids.length)
    const names = READY_SHAPES.flatMap((g) => g.shapes.map((s) => s.name))
    expect(new Set(names).size).toBe(names.length)
  })

  test.each(ids)('%s fills its box exactly, with closed outlines', (id) => {
    const geometry = readyShapeGeometry(id)!
    const paths = [geometry.path!, ...(geometry.parts ?? [])]
    for (const path of paths) {
      expect(path.closed).toBe(true)
      expect(path.nodes.length).toBeGreaterThan(1)
      for (const n of path.nodes) for (const v of [n.x, n.y, n.in.x, n.in.y, n.out.x, n.out.y]) expect(Number.isFinite(v)).toBe(true)
    }
    const bounds = paths.map((p) => pathBounds(p)!)
    expect(Math.min(...bounds.map((b) => b.minX))).toBeCloseTo(-0.5, 5)
    expect(Math.max(...bounds.map((b) => b.maxX))).toBeCloseTo(0.5, 5)
    expect(Math.min(...bounds.map((b) => b.minY))).toBeCloseTo(-0.5, 5)
    expect(Math.max(...bounds.map((b) => b.maxY))).toBeCloseTo(0.5, 5)
    expect(readyShapeRatio(id)).toBeGreaterThan(0.4)
    expect(readyShapeRatio(id)).toBeLessThan(2.6)
  })

  test('holes stay holes', () => {
    for (const id of ['ring', 'frame', 'tag', 'gear']) expect(readyShapeGeometry(id)!.parts).toHaveLength(1)
    expect(readyShapeGeometry('heart')!.parts).toBeUndefined()
    expect(readyShapeGeometry('nothing')).toBeNull()
  })
})
