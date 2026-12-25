import { useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { onDragEscape } from './dragEscape.ts'

// Dragging things in a row (pages, scenes) to another place in it. The row's children are the things.
export function useRowDrag(rowRef: RefObject<HTMLElement | null>, count: number, onMoveTo: (from: number, to: number) => void) {
  // Which one is being dragged, and the gap it would land in (0 is before the first).
  const [drag, setDrag] = useState<{ from: number; gap: number } | null>(null)
  // Set right after a drag, so letting go isn't also taken as a click.
  const draggedRef = useRef(false)

  function gapAt(x: number): number {
    const row = rowRef.current
    if (!row) return 0
    const rtl = getComputedStyle(row).direction === 'rtl'
    const middles = Array.from(row.children, (item) => {
      const rect = item.getBoundingClientRect()
      return rect.left + rect.width / 2
    })
    const at = middles.findIndex((middle) => (rtl ? x > middle : x < middle))
    return at < 0 ? middles.length : at
  }

  // The mouse drags right away; a finger holds for a moment first, so sliding still scrolls the row.
  function startDrag(event: ReactPointerEvent, from: number) {
    if (event.button !== 0) return
    const touch = event.pointerType === 'touch'
    const start = { x: event.clientX, y: event.clientY }
    let x = start.x
    let on = false
    let gap = from
    let stopListening = () => {}
    const begin = () => {
      on = true
      stopListening = onDragEscape(() => stop())
      gap = gapAt(x)
      setDrag({ from, gap })
    }
    const hold = touch ? window.setTimeout(begin, 350) : 0
    const move = (e: PointerEvent) => {
      x = e.clientX
      const far = Math.hypot(e.clientX - start.x, e.clientY - start.y)
      if (!on) {
        if (touch) {
          if (far > 8) stop()
          return
        }
        if (far < 5) return
        begin()
      }
      const row = rowRef.current
      if (row) {
        const rect = row.getBoundingClientRect()
        if (x < rect.left + 24) row.scrollLeft -= 12
        else if (x > rect.right - 24) row.scrollLeft += 12
      }
      gap = gapAt(x)
      setDrag({ from, gap })
    }
    // While a page is held, the finger moves it instead of scrolling.
    const still = (e: TouchEvent) => {
      if (on) e.preventDefault()
    }
    const stop = () => {
      window.clearTimeout(hold)
      stopListening()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', drop)
      window.removeEventListener('pointercancel', stop)
      window.removeEventListener('touchmove', still)
      setDrag(null)
    }
    const drop = () => {
      const dragged = on
      stop()
      if (!dragged) return
      draggedRef.current = true
      window.setTimeout(() => (draggedRef.current = false), 0)
      const to = gap > from ? gap - 1 : gap
      if (to !== from) onMoveTo(from, to)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', drop)
    window.addEventListener('pointercancel', stop)
    window.addEventListener('touchmove', still, { passive: false })
  }

  // The gap to show it would land in: none when it would stay where it is.
  const landing = drag && drag.gap !== drag.from && drag.gap !== drag.from + 1 && drag.gap <= count ? drag.gap : null
  return { drag, draggedRef, startDrag, landing }
}
