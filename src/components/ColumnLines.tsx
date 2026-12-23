import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { moveColumnLine, tableLocalPoint, tableShape } from '../editor/table.ts'
import { boxPoint } from '../editor/transform.ts'
import type { Point, TableLayer, Viewport } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'

// The lines between a table's columns, to pull sideways: one column gets wider and the next one
// narrower. A small grip at the top shows where; the whole line can be pulled.

interface ColumnLinesProps {
  table: TableLayer
  viewport: Viewport
  // `drag` tells one pull from the next, so each is one undo step.
  onWidths: (widths: number[], drag: string) => void
}

const GRAB = 9
// Columns closer than this on screen have no room for a grip.
const LEAST = 18

export function ColumnLines({ table, viewport, onWidths }: ColumnLinesProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ pointerId: number; column: number; table: TableLayer; from: Point; id: string } | null>(null)
  const { box } = table
  const z = viewport.zoom
  const shape = tableShape(table)

  function designPoint(event: ReactPointerEvent): Point {
    const rect = (rootRef.current?.offsetParent ?? document.body).getBoundingClientRect()
    return { x: (event.clientX - rect.left - viewport.panX) / z, y: (event.clientY - rect.top - viewport.panY) / z }
  }

  function pull(by: number, drag: { column: number; table: TableLayer; id: string }) {
    onWidths(moveColumnLine(drag.table, drag.column, by).columnWidths, drag.id)
  }

  const height = Math.abs(box.height) * z
  return (
    <div ref={rootRef} className="pointer-events-none absolute left-0 top-0" data-column-lines="">
      {shape.columns.slice(0, -1).map((column, c) => {
        if (Math.min(column.width, shape.columns[c + 1].width) * z < LEAST) return null
        const x = table.rtl ? column.x : column.x + column.width
        const middle = boxPoint(box, (2 * x) / shape.width - 1, 0)
        return (
          <div
            key={c}
            role="slider"
            tabIndex={-1}
            aria-label={t('Line after column {number}: pull it to make the column wider or narrower', { number: c + 1 })}
            aria-valuenow={Math.round(column.width)}
            className="group pointer-events-auto absolute flex touch-none justify-center"
            style={{
              left: middle.x * z + viewport.panX - GRAB / 2,
              top: middle.y * z + viewport.panY - height / 2,
              width: GRAB,
              height,
              transform: `rotate(${box.rotation}rad)${box.height < 0 ? ' scaleY(-1)' : ''}`,
              cursor: 'col-resize',
            }}
            // Typing keeps the keyboard.
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.preventDefault()
              event.stopPropagation()
              event.currentTarget.setPointerCapture(event.pointerId)
              dragRef.current = { pointerId: event.pointerId, column: c, table, from: designPoint(event), id: `${table.id}-${Date.now()}` }
            }}
            onPointerMove={(event) => {
              const drag = dragRef.current
              if (drag?.pointerId !== event.pointerId) return
              // Measured across the table as it was, whichever way it's turned.
              const by = tableLocalPoint(drag.table, designPoint(event)).x - tableLocalPoint(drag.table, drag.from).x
              pull(drag.table.rtl ? -by : by, drag)
            }}
            onPointerUp={() => (dragRef.current = null)}
            onPointerCancel={() => (dragRef.current = null)}
          >
            <span className="absolute -top-[7px] h-[14px] w-[6px] rounded-full border-[1.5px] border-[#3366ff] bg-white" />
            <span className="h-full w-[2px] bg-[#3366ff] opacity-0 transition-opacity group-hover:opacity-100 group-active:opacity-100" />
          </div>
        )
      })}
    </div>
  )
}
