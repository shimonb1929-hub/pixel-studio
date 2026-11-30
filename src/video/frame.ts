import { drawLayer } from '../editor/compose.ts'
import { createCanvas, getContext2d } from '../editor/document.ts'
import { paintPage } from '../editor/gradient.ts'
import { layerBounds } from '../editor/objects.ts'
import type { DesignPage, EditorDocument, Layer, PixelLayer, TextLayer, TextSpan } from '../editor/types.ts'
import { changeInto, clamp, lookAt, sceneAt, timeline, type Look, type TimedScene } from './motion.ts'
import { drawChange } from './changes.ts'
import { allCaptionLines, drawCaptions, type CaptionLine } from './captions.ts'
import type { Sound } from './types.ts'
import { drawCharacter, CHARACTER_HEIGHT, CHARACTER_WIDTH, type CharacterMoment } from './character.ts'
import { characterMomentAt } from './lips.ts'

// Drawing one moment of a video: the scene playing then, each thing as it looks at that moment, and
// the scene change while one scene turns into the next.

const HIDDEN = '#00000000'

const letterSplitter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const wordSplitter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null

// Where each letter (or word) that shows starts and ends in the text. Spaces don't count, so typing
// never stops on an empty spot.
export function textPieces(text: string, words: boolean): { start: number; end: number }[] {
  const pieces: { start: number; end: number }[] = []
  if (words) {
    if (wordSplitter) {
      for (const s of wordSplitter.segment(text)) if (s.isWordLike || /\S/.test(s.segment)) pieces.push({ start: s.index, end: s.index + s.segment.length })
    } else {
      for (const m of text.matchAll(/\S+/g)) pieces.push({ start: m.index!, end: m.index! + m[0].length })
    }
    // Punctuation sticks to the word before it.
    const joined: { start: number; end: number }[] = []
    for (const p of pieces) {
      const last = joined[joined.length - 1]
      const piece = text.slice(p.start, p.end)
      if (last && !/[\p{L}\p{N}]/u.test(piece) && last.end === p.start) last.end = p.end
      else joined.push({ ...p })
    }
    return joined
  }
  if (letterSplitter) {
    for (const s of letterSplitter.segment(text)) if (/\S/.test(s.segment)) pieces.push({ start: s.index, end: s.index + s.segment.length })
  } else {
    for (let i = 0; i < text.length; i++) if (/\S/.test(text[i])) pieces.push({ start: i, end: i + 1 })
  }
  return pieces
}

// The text with everything from `from` on see-through, so the letters before it stay exactly where
// they are on the finished text (wrapping, right-to-left and lining up all stay the same).
export function hideFrom(spans: TextSpan[] | undefined, from: number, length: number): TextSpan[] {
  if (from >= length) return spans ?? []
  const out: TextSpan[] = []
  let at = from
  for (const span of spans ?? []) {
    if (span.end <= from) {
      out.push(span)
      continue
    }
    if (span.start < from) out.push({ ...span, end: from })
    const start = Math.max(span.start, from)
    if (start > at) out.push({ start: at, end: start, style: { color: HIDDEN } })
    out.push({ start, end: span.end, style: { ...span.style, color: HIDDEN } })
    at = span.end
  }
  if (at < length) out.push({ start: at, end: length, style: { color: HIDDEN } })
  return out
}

function textCounts(layer: Layer): { letters: number; words: number } {
  if (layer.kind !== 'text') return { letters: 0, words: 0 }
  return { letters: textPieces(layer.text, false).length, words: textPieces(layer.text, true).length }
}

function partlyTyped(layer: TextLayer, shown: number, words: boolean): TextLayer {
  const pieces = textPieces(layer.text, words)
  if (shown >= pieces.length) return layer
  const from = shown <= 0 ? 0 : pieces[shown - 1].end
  return { ...layer, spans: hideFrom(layer.spans, from, layer.text.length) }
}

// A page with its things, as a one-page design, so drawing can use the design's own helpers.
function pageDoc(doc: EditorDocument, page: DesignPage): EditorDocument {
  return { ...doc, width: page.width, height: page.height, background: page.background, pageGradient: page.pageGradient ?? null, layers: page.layers, activeLayerId: '', selection: null, pages: undefined, pageIndex: undefined }
}

// Each talking character's own picture, drawn again for every moment.
const characterCanvases = new Map<string, HTMLCanvasElement>()

// A character as he looks at a moment, at the size of his resting pixels.
export function characterAt(layer: PixelLayer, moment: CharacterMoment, time: number): PixelLayer {
  if (!layer.character) return layer
  const { width, height } = layer.canvas
  let canvas = characterCanvases.get(layer.id)
  if (!canvas || canvas.width !== width || canvas.height !== height) {
    if (characterCanvases.size > 50) characterCanvases.clear()
    canvas = createCanvas(width, height)
    characterCanvases.set(layer.id, canvas)
  }
  const ctx = getContext2d(canvas)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.scale(width / CHARACTER_WIDTH, height / CHARACTER_HEIGHT)
  drawCharacter(ctx, layer.character.look, moment, time)
  return { ...layer, canvas }
}

function drawMoving(ctx: CanvasRenderingContext2D, doc: EditorDocument, layer: Layer, look: Look, time: number) {
  const bounds = layerBounds(layer)
  const shown =
    layer.kind === 'text' && look.letters !== null
      ? partlyTyped(layer, look.letters, look.wordsOnly)
      : layer.kind === 'raster' && layer.character
        ? characterAt(layer, characterMomentAt(layer.character, doc.video?.sounds, time, layer.id), time)
        : layer
  const alpha = layer.opacity * look.alpha
  if (alpha <= 0.001 || look.scale <= 0.001 || look.wipe <= 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  if (look.dx || look.dy || look.scale !== 1 || look.turn) {
    ctx.translate(cx + look.dx, cy + look.dy)
    if (look.turn) ctx.rotate(look.turn)
    if (look.scale !== 1) ctx.scale(look.scale, look.scale)
    ctx.translate(-cx, -cy)
  }
  if (look.wipe < 1) {
    const reach = 40
    const r = { x: bounds.x - reach, y: bounds.y - reach, width: bounds.width + reach * 2, height: bounds.height + reach * 2 }
    ctx.beginPath()
    if (look.wipeFrom === 'left') ctx.rect(r.x, r.y, r.width * look.wipe, r.height)
    else if (look.wipeFrom === 'right') ctx.rect(r.x + r.width * (1 - look.wipe), r.y, r.width * look.wipe, r.height)
    else if (look.wipeFrom === 'top') ctx.rect(r.x, r.y, r.width, r.height * look.wipe)
    else ctx.rect(r.x, r.y + r.height * (1 - look.wipe), r.width, r.height * look.wipe)
    ctx.clip()
  }
  if (look.blur > 0.3) {
    // Blur is drawn on a picture of its own, so the blur never reaches other things.
    const m = ctx.getTransform()
    const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
    const pad = look.blur * 3
    const w = Math.ceil((bounds.width + pad * 2) * scale)
    const h = Math.ceil((bounds.height + pad * 2) * scale)
    if (w > 0 && h > 0 && w * h < 40_000_000) {
      const off = createCanvas(w, h)
      const octx = getContext2d(off)
      octx.setTransform(scale, 0, 0, scale, (-bounds.x + pad) * scale, (-bounds.y + pad) * scale)
      drawLayer(octx, doc, shown)
      ctx.filter = `blur(${look.blur * scale}px)`
      ctx.drawImage(off, bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.height + pad * 2)
      ctx.filter = 'none'
    }
  } else {
    drawLayer(ctx, doc, shown)
  }
  ctx.restore()
}

// Draws one scene `local` seconds in, at the page's own size (the caller sets the scale).
export function drawScene(ctx: CanvasRenderingContext2D, doc: EditorDocument, scene: TimedScene, local: number) {
  const page = scene.page
  const d = pageDoc(doc, page)
  paintPage(ctx, page, page.width, page.height, undefined, '#ffffff')
  for (const layer of page.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const look = lookAt(layer, local, scene.scene.seconds, layerBounds(layer), page, textCounts(layer))
    if (!look) continue
    drawMoving(ctx, d, layer, look, scene.start + local)
  }
}

// Draws a scene to fit a frame of `width` x `height`, in the middle, on black where its shape
// differs from the video's.
function drawSceneFitted(ctx: CanvasRenderingContext2D, doc: EditorDocument, scene: TimedScene, local: number, width: number, height: number) {
  const page = scene.page
  const scale = Math.min(width / page.width, height / page.height)
  const x = (width - page.width * scale) / 2
  const y = (height - page.height * scale) / 2
  ctx.save()
  if (Math.abs(page.width * scale - width) > 0.5 || Math.abs(page.height * scale - height) > 0.5) {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.transform(scale, 0, 0, scale, x, y)
  ctx.beginPath()
  ctx.rect(0, 0, page.width, page.height)
  ctx.clip()
  drawScene(ctx, doc, scene, local)
  ctx.restore()
}

// The size a video of this design is: its first page's size, made even (video needs that) and no
// bigger than `maxSide` on its long side.
export function videoSize(doc: EditorDocument, maxSide = 1920): { width: number; height: number } {
  const first = timeline(doc)[0]?.page ?? { width: doc.width, height: doc.height }
  const scale = Math.min(1, maxSide / Math.max(first.width, first.height))
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { width: even(first.width), height: even(first.height) }
}

// Two frames kept for scene changes, so they aren't made again for every frame.
const spare: { a: HTMLCanvasElement | null; b: HTMLCanvasElement | null } = { a: null, b: null }

function spareCanvas(key: 'a' | 'b', width: number, height: number): HTMLCanvasElement {
  let c = spare[key]
  if (!c || c.width !== width || c.height !== height) c = spare[key] = createCanvas(width, height)
  const ctx = getContext2d(c)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return c
}

// Caption lines are worked out once for each set of sounds.
const linesKept = new WeakMap<Sound[], CaptionLine[]>()
export function captionLinesOf(doc: EditorDocument): CaptionLine[] {
  const sounds = doc.video?.sounds
  if (!sounds) return []
  let lines = linesKept.get(sounds)
  if (!lines) linesKept.set(sounds, (lines = allCaptionLines(sounds)))
  return lines
}

// Draws the video at `time` seconds onto the whole of `ctx`'s canvas.
export function drawVideoFrame(ctx: CanvasRenderingContext2D, doc: EditorDocument, time: number, scenes = timeline(doc)) {
  const width = ctx.canvas.width
  const height = ctx.canvas.height
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const at = sceneAt(scenes, time)
  if (!at) {
    ctx.restore()
    return
  }
  const change = changeInto(at.scene)
  if (change && at.local < change.seconds) {
    const before = scenes[at.scene.index - 1]
    const from = spareCanvas('a', width, height)
    drawSceneFitted(getContext2d(from), doc, before, before.scene.seconds, width, height)
    const to = spareCanvas('b', width, height)
    drawSceneFitted(getContext2d(to), doc, at.scene, at.local, width, height)
    drawChange(ctx, change, clamp(at.local / change.seconds, 0, 1), from, to)
  } else {
    drawSceneFitted(ctx, doc, at.scene, at.local, width, height)
  }
  const captions = doc.video?.captions
  if (captions) drawCaptions(ctx, captions, captionLinesOf(doc), time, width, height)
  ctx.restore()
}
