import { blurPixels } from './adjust.ts'
import { createCanvas, getContext2d } from './document.ts'

// Things some browsers can't do on a canvas (Safari above all), done here another way so a design
// looks the same everywhere.

// Safari can't blur while it draws. Asked once.
let blursItself: boolean | undefined

// Draws a picture blurred. `blur` is counted in the canvas's own pixels, whatever its size on the page.
export function drawBlurred(ctx: CanvasRenderingContext2D, picture: CanvasImageSource, x: number, y: number, width: number, height: number, blur: number): void {
  blursItself ??= 'filter' in ctx
  if (blursItself) {
    ctx.filter = `blur(${blur}px)`
    ctx.drawImage(picture, x, y, width, height)
    ctx.filter = 'none'
    return
  }
  const canvas = blurredCopy(picture, ctx, width, height, blur)
  ctx.drawImage(canvas, x, y, width, height)
}

// A smaller copy is enough: nothing fine is left after a blur, and it keeps a video moving smoothly.
function blurredCopy(picture: CanvasImageSource, ctx: CanvasRenderingContext2D, width: number, height: number, blur: number): HTMLCanvasElement {
  const m = ctx.getTransform()
  const shownWidth = width * Math.hypot(m.a, m.b)
  const shownHeight = height * Math.hypot(m.c, m.d)
  const shrink = Math.max(1, blur / 2.5)
  const w = Math.max(1, Math.round(shownWidth / shrink))
  const h = Math.max(1, Math.round(shownHeight / shrink))
  const canvas = createCanvas(w, h)
  const small = getContext2d(canvas)
  small.imageSmoothingQuality = 'high'
  small.drawImage(picture, 0, 0, w, h)
  const pixels = small.getImageData(0, 0, w, h)
  blurPixels(pixels.data, w, h, blur / shrink)
  small.putImageData(pixels, 0, 0)
  return canvas
}

let makesWebp: boolean | undefined

// Safari opens WebP pictures but can't make them.
export function canMakeWebp(): boolean {
  makesWebp ??= createCanvas(1, 1).toDataURL('image/webp').includes('image/webp')
  return makesWebp
}

const splitter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

// Safari before 18.4 draws words without the room asked for between letters. There, words with
// such room are measured with it and drawn letter by letter.
export function teachLetterSpacing(proto = CanvasRenderingContext2D.prototype, always = false): void {
  if ('letterSpacing' in proto && !always) return
  const spacings = new WeakMap<CanvasRenderingContext2D, string>()
  Object.defineProperty(proto, 'letterSpacing', {
    configurable: true,
    get(this: CanvasRenderingContext2D) {
      return spacings.get(this) ?? '0px'
    },
    set(this: CanvasRenderingContext2D, value: string) {
      spacings.set(this, value)
    },
  })
  const { measureText, fillText, strokeText } = proto
  const room = (ctx: CanvasRenderingContext2D) => parseFloat(ctx.letterSpacing) || 0
  const letters = (text: string) => (splitter ? [...splitter.segment(text)].map((s) => s.segment) : [...text])

  proto.measureText = function (text) {
    const measured = measureText.call(this, text)
    const space = room(this)
    if (space) Object.defineProperty(measured, 'width', { value: measured.width + space * letters(text).length })
    return measured
  }
  const spread = (draw: typeof fillText): typeof fillText =>
    function (this: CanvasRenderingContext2D, text, x, y, maxWidth) {
      const space = room(this)
      if (!space) return maxWidth === undefined ? draw.call(this, text, x, y) : draw.call(this, text, x, y, maxWidth)
      const rtl = this.direction === 'rtl'
      const align = this.textAlign
      const total = this.measureText(text).width
      const left = align === 'center' ? x - total / 2 : align === 'right' || align === (rtl ? 'start' : 'end') ? x - total : x
      this.textAlign = 'left'
      // Where each letter goes counts the whole word up to it, so pairs that sit closer still do.
      let before = ''
      letters(text).forEach((letter, i) => {
        before += letter
        const upTo = measureText.call(this, before).width
        const own = measureText.call(this, letter).width
        draw.call(this, letter, rtl ? left + total - upTo - space * (i + 1) : left + upTo - own + space * i, y)
      })
      this.textAlign = align
    }
  proto.fillText = spread(fillText)
  proto.strokeText = spread(strokeText)
}
