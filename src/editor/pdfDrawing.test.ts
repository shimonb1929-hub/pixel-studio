import { describe, expect, it } from 'vitest'
import { buildPdf } from './pdf.ts'
import { inks, PdfPath, shapeIsLines, toInks } from './pdfDrawing.ts'
import { SvgPath } from './svgExport.ts'
import type { ShapeLayer } from './types.ts'

const square = (outline: ShapeLayer['outline']): ShapeLayer => ({
  id: 's',
  kind: 'shape',
  name: 'Shape',
  visible: true,
  opacity: 1,
  locked: false,
  adjust: null,
  box: { cx: 50, cy: 50, width: 40, height: 40, rotation: 0 },
  geometry: { type: 'rectangle', corners: 0, sides: 5, arrow: false },
  fill: { kind: 'color', color: '#3b5bfd' },
  outline,
})

const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes)

describe('print-shop PDF', () => {
  it('turns colors into the four print inks', () => {
    expect(inks('#000000')).toBe('0 0 0 1')
    expect(inks('#ffffff')).toBe('0 0 0 0')
    expect(inks('#ff0000')).toBe('0 1 1 0')
    expect(inks('#00ffff')).toBe('1 0 0 0')
  })

  it('turns pixels into ink bytes, keeping how see-through they are', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 128, 0, 0, 0, 0])
    const made = toInks(pixels)!
    expect([...made.inks]).toEqual([0, 255, 255, 0, 0, 0, 0, 255, 0, 0, 0, 0])
    expect([...made.alpha!]).toEqual([255, 128, 0])
    expect(toInks(new Uint8ClampedArray([255, 255, 255, 255]))!.alpha).toBeNull()
    expect(toInks(new Uint8ClampedArray([9, 9, 9, 0]))).toBeNull()
  })

  it('writes shapes as PDF lines and curves, round corners and ovals included', () => {
    const square = new PdfPath()
    square.roundRect(0, 0, 10, 20, 0)
    expect(square.d).toBe('0 0 10 20 re ')
    const round = new PdfPath()
    round.roundRect(0, 0, 10, 10, 2)
    expect(round.d.match(/ c /g)).toHaveLength(4)
    const oval = new PdfPath()
    oval.ellipse(0, 0, 5, 3)
    expect(oval.d.startsWith('5 0 m ')).toBe(true)
    expect(oval.d.match(/ c /g)).toHaveLength(4)
  })

  it('starts ovals in the same place in SVG as on the design, so dots and dashes sit the same', () => {
    const oval = new SvgPath()
    oval.ellipse(0, 0, 5, 3)
    expect(oval.d).toBe('M5 0A5 3 0 1 1 -5 0A5 3 0 1 1 5 0Z')
  })

  it('draws plain outlines as lines, and outlines inside or outside the edge as pictures', () => {
    expect(shapeIsLines(square({ color: '#000000', width: 4 }))).toBe(true)
    expect(shapeIsLines(square({ color: '#000000', width: 4, place: 'inside' }))).toBe(false)
  })

  it('writes drawn pages with pictures in print inks, their see-through parts, and how things mix', () => {
    const page = {
      width: 100,
      height: 100,
      imageBox: { x: 0, y: 0, width: 100, height: 100 },
      drawing: {
        content: '/GS0 gs 0 1 1 0 k 0 0 10 10 re f\nq 10 0 0 -10 0 10 cm /Im0 Do Q\n',
        images: [{ width: 1, height: 1, data: new Uint8Array([1, 2, 3, 4]), alpha: new Uint8Array([5]) }],
        states: [{ opacity: 0.5, blend: 'Multiply' }],
      },
      marks: [[0, 1, 2, 1]] as [number, number, number, number][],
    }
    const file = text(buildPdf([page], 'Flyer'))
    expect(file).toContain('/ColorSpace /DeviceCMYK /BitsPerComponent 8 /Filter /FlateDecode /SMask')
    expect(file).toContain('/ColorSpace /DeviceGray')
    expect(file).toContain('/ExtGState << /GS0 << /Type /ExtGState /ca 0.5 /CA 0.5 /BM /Multiply >> >>')
    expect(file).toContain('/Group << /Type /Group /S /Transparency /CS /DeviceCMYK >>')
    expect(file).toContain('0 1 1 0 k 0 0 10 10 re f')
    // Cut lines print on every ink's plate.
    expect(file).toContain('1 1 1 1 K 0.25 w')
    expect(file).not.toContain('/DeviceRGB')
  })
})
