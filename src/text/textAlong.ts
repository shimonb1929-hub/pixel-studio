import { designPaths } from '../editor/combine.ts'
import { mapPath, pathBounds } from '../editor/path.ts'
import type { ShapeLayer, TextLayer } from '../editor/types.ts'
import { topOfPath } from './textCurve.ts'
import { fitText } from './textLayer.ts'

// Puts text along the edge of a shape: the words follow the shape's outline, starting out centered
// at its top. The shape itself stays as it is, so it can be kept (a ring of words around a
// circle) or deleted.
export function textAlongShape(text: TextLayer, shape: ShapeLayer): TextLayer {
  const [design] = designPaths(shape)
  const b = pathBounds(design) ?? { minX: shape.box.cx, minY: shape.box.cy, maxX: shape.box.cx, maxY: shape.box.cy }
  const cx = (b.minX + b.maxX) / 2
  const cy = (b.minY + b.maxY) / 2
  const path = mapPath(design, (p) => ({ x: p.x - cx, y: p.y - cy }))
  const { bend: _bend, ...style } = text.style
  void _bend
  return fitText({ ...text, style, wrap: false, along: { path, ...topOfPath(path) }, box: { cx, cy, width: 1, height: 1, rotation: 0 } })
}

// Straight text again, where the curved text was.
export function straighten(text: TextLayer): TextLayer {
  const { bend: _bend, ...style } = text.style
  void _bend
  const { along: _along, ...rest } = text
  void _along
  const fitted = fitText({ ...rest, style })
  return { ...fitted, box: { ...fitted.box, cx: text.box.cx, cy: text.box.cy } }
}
