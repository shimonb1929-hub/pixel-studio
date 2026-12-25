import { describe, expect, it } from 'vitest'
import { filledLetter, mergeSolids, readOutline } from './letterShapes.ts'
import type { ShapePath } from './path.ts'

const box = (x: number, y: number, w: number, h: number, way = 1) =>
  way > 0 ? `${x} ${y} m ${x + w} ${y} l ${x + w} ${y + h} l ${x} ${y + h} l h ` : `${x} ${y} m ${x} ${y + h} l ${x + w} ${y + h} l ${x + w} ${y} l h `
const nodes = (paths: ShapePath[]) => paths.map((p) => p.nodes.length)

describe('letters from their font', () => {
  it('reads corners and curves, without a double point where it closes', () => {
    const [path] = readOutline('0 0 m 10 0 l 15 0 20 5 20 10 c 20 20 0 20 0 0 c h ')
    expect(path.closed).toBe(true)
    expect(path.nodes).toHaveLength(3)
    expect(path.nodes[1]).toMatchObject({ x: 10, y: 0, out: { x: 15, y: 0 } })
    expect(path.nodes[0].in).toEqual({ x: 0, y: 20 })
  })

  it('leaves a letter with a hole alone, and joins parts that lie over each other', () => {
    const o = readOutline(box(0, 0, 100, 100) + box(20, 20, 60, 60, -1))
    expect(filledLetter(o)).toBe(o)
    // A plus made of two bars.
    expect(nodes(filledLetter(readOutline(box(40, 0, 20, 100) + box(0, 40, 100, 20))))).toEqual([12])
    // An 8: two rings over each other, both with their holes.
    const eight = readOutline(box(0, 0, 100, 60) + box(20, 20, 60, 20, -1) + box(0, 50, 100, 60) + box(20, 70, 60, 20, -1))
    expect(nodes(filledLetter(eight)).sort()).toEqual([4, 4, 4])
  })

  it('letters that touch become one outline', () => {
    const [a, b, c] = [box(0, 0, 50, 50), box(40, 10, 50, 20), box(200, 0, 10, 10)].map(readOutline)
    expect(nodes(mergeSolids([a, b, c]))).toHaveLength(2)
    expect(mergeSolids([c])[0]).toBe(c[0])
  })
})
