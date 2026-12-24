import { drawBlurred } from '../editor/olderBrowsers.ts'
import { ease } from './motion.ts'
import type { SceneChange, Side } from './types.ts'

// Scene changes (pro: Transitions): how the scene before (`from`, frozen on its last moment) turns
// into the next one (`to`, already playing). `p` goes from 0 to 1.

function offset(side: Side, amount: number, width: number, height: number): [number, number] {
  switch (side) {
    case 'left':
      return [-width * amount, 0]
    case 'right':
      return [width * amount, 0]
    case 'top':
      return [0, -height * amount]
    case 'bottom':
      return [0, height * amount]
  }
}

// A fixed order for the little squares, the same on every frame and every computer.
let squareOrder: number[] = []
function squaresOrder(count: number): number[] {
  if (squareOrder.length === count) return squareOrder
  let seed = 7
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  squareOrder = Array.from({ length: count }, () => random())
  return squareOrder
}

export function drawChange(ctx: CanvasRenderingContext2D, change: SceneChange, p: number, from: CanvasImageSource, to: CanvasImageSource) {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  const e = ease.inOut(p)
  // Slides come in from the side that's picked; the new scene enters from there.
  const side = change.side ?? 'right'
  ctx.save()
  switch (change.kind) {
    case 'cut':
      ctx.drawImage(to, 0, 0)
      break
    // Glide is drawn thing by thing (see frame.ts); between scenes of other sizes it melts.
    case 'glide':
    case 'fade':
      ctx.drawImage(from, 0, 0)
      ctx.globalAlpha = e
      ctx.drawImage(to, 0, 0)
      break
    case 'dark':
    case 'light':
      ctx.fillStyle = change.kind === 'dark' ? '#000000' : '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.globalAlpha = p < 0.5 ? 1 - ease.inOut(p * 2) : ease.inOut(p * 2 - 1)
      ctx.drawImage(p < 0.5 ? from : to, 0, 0)
      break
    case 'slide': {
      ctx.drawImage(from, 0, 0)
      const [x, y] = offset(side, 1 - e, width, height)
      ctx.drawImage(to, x, y)
      break
    }
    case 'push': {
      const [x, y] = offset(side, 1 - e, width, height)
      const [fx, fy] = offset(side, -e, width, height)
      ctx.drawImage(from, fx, fy)
      ctx.drawImage(to, x, y)
      break
    }
    case 'uncover': {
      ctx.drawImage(to, 0, 0)
      // The old scene leaves toward the side opposite where a slide would come from.
      const [x, y] = offset(side, -e, width, height)
      ctx.drawImage(from, x, y)
      break
    }
    case 'wipe': {
      ctx.drawImage(from, 0, 0)
      ctx.beginPath()
      if (side === 'right') ctx.rect(width * (1 - e), 0, width * e, height)
      else if (side === 'left') ctx.rect(0, 0, width * e, height)
      else if (side === 'top') ctx.rect(0, 0, width, height * e)
      else ctx.rect(0, height * (1 - e), width, height * e)
      ctx.clip()
      ctx.drawImage(to, 0, 0)
      break
    }
    case 'circle': {
      ctx.drawImage(from, 0, 0)
      ctx.beginPath()
      ctx.arc(width / 2, height / 2, Math.hypot(width, height) / 2 * e, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(to, 0, 0)
      break
    }
    case 'zoom': {
      const grow = 1 + e * 0.6
      ctx.save()
      ctx.globalAlpha = 1 - e
      ctx.translate(width / 2, height / 2)
      ctx.scale(grow, grow)
      ctx.drawImage(from, -width / 2, -height / 2)
      ctx.restore()
      const start = 0.7 + 0.3 * e
      ctx.globalAlpha = e
      ctx.translate(width / 2, height / 2)
      ctx.scale(start, start)
      ctx.drawImage(to, -width / 2, -height / 2)
      break
    }
    case 'blur': {
      const amount = Math.min(width, height) * 0.03
      const blur = amount * Math.sin(Math.PI * Math.min(1, p))
      drawBlurred(ctx, from, 0, 0, width, height, blur)
      ctx.globalAlpha = e
      drawBlurred(ctx, to, 0, 0, width, height, blur)
      break
    }
    case 'split': {
      ctx.drawImage(to, 0, 0)
      const half = width / 2
      const move = half * e
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, half, height)
      ctx.clip()
      ctx.drawImage(from, -move, 0)
      ctx.restore()
      ctx.beginPath()
      ctx.rect(half, 0, half, height)
      ctx.clip()
      ctx.drawImage(from, move, 0)
      break
    }
    case 'blinds': {
      ctx.drawImage(from, 0, 0)
      const count = 8
      const strip = height / count
      ctx.beginPath()
      for (let i = 0; i < count; i++) ctx.rect(0, i * strip, width, strip * e)
      ctx.clip()
      ctx.drawImage(to, 0, 0)
      break
    }
    case 'clock': {
      ctx.drawImage(from, 0, 0)
      const r = Math.hypot(width, height)
      const start = -Math.PI / 2
      ctx.beginPath()
      ctx.moveTo(width / 2, height / 2)
      ctx.arc(width / 2, height / 2, r, start, start + Math.PI * 2 * e)
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(to, 0, 0)
      break
    }
    case 'flip': {
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, width, height)
      const first = p < 0.5
      const squeeze = first ? 1 - ease.inOut(p * 2) : ease.inOut(p * 2 - 1)
      ctx.translate(width / 2, 0)
      ctx.scale(Math.max(0.001, squeeze), 1)
      ctx.drawImage(first ? from : to, -width / 2, 0)
      break
    }
    case 'squares': {
      ctx.drawImage(from, 0, 0)
      const columns = 16
      const size = width / columns
      const rows = Math.ceil(height / size)
      const order = squaresOrder(columns * rows)
      ctx.beginPath()
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) if (order[r * columns + c] < p) ctx.rect(Math.floor(c * size), Math.floor(r * size), Math.ceil(size) + 1, Math.ceil(size) + 1)
      }
      ctx.clip()
      ctx.drawImage(to, 0, 0)
      break
    }
  }
  ctx.restore()
}
