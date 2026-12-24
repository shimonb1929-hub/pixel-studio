import { drawLayer } from '../editor/compose.ts'
import { createCanvas, getContext2d } from '../editor/document.ts'
import { paintPage } from '../editor/gradient.ts'
import { layerBounds } from '../editor/objects.ts'
import type { TransformBox } from '../editor/transform.ts'
import type { DesignPage, EditorDocument, Layer, PixelLayer, SpanStyle, TextLayer, TextSpan } from '../editor/types.ts'
import { changeInto, clamp, ease, isWalk, lookAt, motionOf, sceneAt, timeline, videoLength, type Look, type TimedScene } from './motion.ts'
import { drawBlurred } from '../editor/olderBrowsers.ts'
import { drawChange } from './changes.ts'
import { allCaptionLines, drawCaptions, type CaptionLine } from './captions.ts'
import type { Sound } from './types.ts'
import { drawCharacter, CHARACTER_HEIGHT, CHARACTER_WIDTH, WALK_ROUND, type CharacterMoment } from './character.ts'
import { characterMomentAt } from './lips.ts'
import { markPixelsChanged } from '../editor/pixelVersion.ts'
import { neverSharp } from '../editor/sharp.ts'
import { clipAt } from './clipFrames.ts'
import { insideScene, isClip } from './clips.ts'
import { looksSame, mixBox, mixLook, moveTo, sameThings } from './glide.ts'
import { arrangeBox } from '../editor/arrange.ts'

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
// `marked` is for text with a color behind its words, which hides with them.
export function hideFrom(spans: TextSpan[] | undefined, from: number, length: number, marked = false): TextSpan[] {
  if (from >= length) return spans ?? []
  const hidden: SpanStyle = { color: HIDDEN, ...(marked ? { highlight: null } : {}) }
  const out: TextSpan[] = []
  let at = from
  for (const span of spans ?? []) {
    if (span.end <= from) {
      out.push(span)
      continue
    }
    if (span.start < from) out.push({ ...span, end: from })
    const start = Math.max(span.start, from)
    if (start > at) out.push({ start: at, end: start, style: hidden })
    out.push({ start, end: span.end, style: { ...span.style, ...hidden } })
    at = span.end
  }
  if (at < length) out.push({ start: at, end: length, style: hidden })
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
  const marked = !!layer.style.highlight || !!layer.spans?.some((span) => span.style.highlight)
  return { ...layer, spans: hideFrom(layer.spans, from, layer.text.length, marked), typedTo: from }
}

// A page with its things, as a one-page design, so drawing can use the design's own helpers.
function pageDoc(doc: EditorDocument, page: DesignPage): EditorDocument {
  return { ...doc, width: page.width, height: page.height, background: page.background, pageGradient: page.pageGradient ?? null, layers: page.layers, activeLayerId: '', selection: null, pages: undefined, pageIndex: undefined }
}

// Each talking character's own picture, drawn again for every moment.
const characterCanvases = new Map<string, HTMLCanvasElement>()

// A character as he looks at a moment. He is drawn, not a photo, so when he shows bigger than his
// resting pixels (`scale` screen pixels for each of the page's) he is drawn with more of them.
export function characterAt(layer: PixelLayer, moment: CharacterMoment, time: number, scale = 1): PixelLayer {
  if (!layer.character) return layer
  const bigger = layer.box && !layer.hide && !layer.whole ? (Math.abs(layer.box.height) * scale) / layer.canvas.height : 1
  const detail = bigger > 1.05 ? Math.min(3, Math.ceil(bigger * 2) / 2) : 1
  const width = Math.round(layer.canvas.width * detail)
  const height = Math.round(layer.canvas.height * detail)
  let canvas = characterCanvases.get(layer.id)
  if (!canvas || canvas.width !== width || canvas.height !== height) {
    if (characterCanvases.size > 50) characterCanvases.clear()
    canvas = createCanvas(width, height)
    neverSharp(canvas)
    characterCanvases.set(layer.id, canvas)
  }
  const ctx = getContext2d(canvas)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  // He stands in the middle, however wide his picture is.
  const unit = height / CHARACTER_HEIGHT
  ctx.scale(unit, unit)
  ctx.translate((width / unit - CHARACTER_WIDTH) / 2, 0)
  drawCharacter(ctx, layer.character.look, moment, time)
  markPixelsChanged(canvas)
  return { ...layer, canvas }
}

// How many screen pixels one of the page's takes.
function shownScale(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform()
  return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
}

// His steps while he goes from side to side, in or out or along a path: they follow the ground he
// covers, so his feet never slip. `dx` is how far he is from his place now, `next` a moment later.
export function stepsOf(dx: number, next: number, seconds: number, height: number): Pick<CharacterMoment, 'step' | 'walk' | 'turn'> {
  const unit = height / CHARACTER_HEIGHT
  const speed = (next - dx) / seconds / unit
  const walk = Math.min(1, Math.abs(speed) / 60)
  if (walk < 0.02) return {}
  return { step: (dx / (WALK_ROUND * unit)) * Math.PI * 2, walk, turn: Math.sign(speed) * walk }
}

// A character's steps at a moment of his scene, or none while he stands.
function walking(layer: Layer, look: Look, local: number, sceneSeconds: number, page: DesignPage): Pick<CharacterMoment, 'step' | 'walk' | 'turn'> | undefined {
  const motion = layer.motion
  if (layer.kind !== 'raster' || !layer.character || !motion) return undefined
  const travels = !!motion.travel && motion.travel.kind !== 'loop' && (motion.travel.side === 'left' || motion.travel.side === 'right')
  if (!travels && !isWalk(layer, motion.enter) && !isWalk(layer, motion.exit)) return undefined
  const bounds = layerBounds(layer)
  // At the very end of the scene the moment before tells the same.
  for (const ahead of [0.04, -0.04]) {
    const near = lookAt(layer, local + ahead, sceneSeconds, bounds, page)
    if (near) return stepsOf(look.dx, near.dx, ahead, bounds.height)
  }
  return undefined
}

function drawMoving(ctx: CanvasRenderingContext2D, doc: EditorDocument, layer: Layer, look: Look, time: number, local: number, screen: string, steps?: Pick<CharacterMoment, 'step' | 'walk' | 'turn'>) {
  const bounds = layerBounds(layer)
  const shown =
    layer.kind === 'text' && look.letters !== null
      ? partlyTyped(layer, look.letters, look.wordsOnly)
      : layer.kind === 'raster' && layer.character
        ? characterAt(layer, { ...characterMomentAt(layer.character, doc.video?.sounds, time, layer.id), ...steps }, time, shownScale(ctx) * look.scale)
        : isClip(layer)
          ? clipAt(screen, layer, local - motionOf(layer).start)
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
    const scale = shownScale(ctx)
    const pad = look.blur * 3
    const w = Math.ceil((bounds.width + pad * 2) * scale)
    const h = Math.ceil((bounds.height + pad * 2) * scale)
    if (w > 0 && h > 0 && w * h < 40_000_000) {
      const off = createCanvas(w, h)
      const octx = getContext2d(off)
      octx.setTransform(scale, 0, 0, scale, (-bounds.x + pad) * scale, (-bounds.y + pad) * scale)
      drawLayer(octx, doc, shown)
      drawBlurred(ctx, off, bounds.x - pad, bounds.y - pad, bounds.width + pad * 2, bounds.height + pad * 2, look.blur * scale)
    }
  } else {
    drawLayer(ctx, doc, shown)
  }
  ctx.restore()
}

// Which things of a scene glided in from the scene before it, worked out once.
const glided = new WeakMap<Layer[], { before: Layer[]; pairs: Map<Layer, Layer> }>()

function glidedThings(before: DesignPage, now: DesignPage): Map<Layer, Layer> {
  const kept = glided.get(now.layers)
  if (kept && kept.before === before.layers) return kept.pairs
  const pairs = sameThings(before.layers, now.layers)
  glided.set(now.layers, { before: before.layers, pairs })
  return pairs
}

// A thing that glided in was there already, so it doesn't come in again.
const stayedThings = new WeakMap<Layer, Layer>()
function without(layer: Layer): Layer {
  if (!layer.motion?.enter) return layer
  let kept = stayedThings.get(layer)
  if (!kept) stayedThings.set(layer, (kept = { ...layer, motion: { ...layer.motion, enter: null } }))
  return kept
}

// Draws the moment `p` of the way from one scene gliding into the next, at the page's own size.
function drawGlide(ctx: CanvasRenderingContext2D, doc: EditorDocument, before: TimedScene, scene: TimedScene, local: number, p: number, screen: string) {
  const e = ease.inOut(p)
  const { page } = scene
  const old = pageDoc(doc, before.page)
  const now = pageDoc(doc, page)
  const pairs = glidedThings(before.page, page)
  const stayed = new Set(pairs.values())
  const { width, height } = page
  paintPage(ctx, before.page, width, height, undefined, '#ffffff')
  ctx.save()
  ctx.globalAlpha = e
  paintPage(ctx, page, width, height, undefined, '#ffffff')
  ctx.restore()
  const end = before.scene.seconds
  const lookBefore = (layer: Layer) => lookAt(layer, end, end, layerBounds(layer), before.page, textCounts(layer))
  for (const layer of before.page.layers) {
    if (!layer.visible || layer.opacity <= 0 || stayed.has(layer)) continue
    const look = lookBefore(layer)
    if (look) drawMoving(ctx, old, layer, { ...look, alpha: look.alpha * (1 - e) }, before.start + end, insideScene(end, end), screen)
  }
  for (const layer of page.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    const from = pairs.get(layer)
    const thing = from ? without(layer) : layer
    const look = lookAt(thing, local, scene.scene.seconds, layerBounds(thing), page, textCounts(thing))
    if (!look) continue
    const a = from && arrangeBox(from)
    const b = arrangeBox(layer)
    const was = from && lookBefore(from)
    if (!from || !a || !b || !was) {
      // New here: melts in, or comes in with its own move.
      drawMoving(ctx, now, layer, layer.motion?.enter ? look : { ...look, alpha: look.alpha * e }, scene.start + local, local, screen)
      continue
    }
    const box = mixBox(a, b, e)
    const together = mixLook(was, look, e)
    const same = looksSame(from, layer)
    const at = (layer: Layer, own: TransformBox, alpha: number, d: EditorDocument, time: number, into: number) => {
      ctx.save()
      moveTo(ctx, own, box)
      drawMoving(ctx, d, { ...layer, opacity: 1 }, { ...together, alpha: together.alpha * alpha }, time, into, screen)
      ctx.restore()
    }
    const solid = from.opacity + (layer.opacity - from.opacity) * e
    if (same) at(thing, b, solid, now, scene.start + local, local)
    else {
      // It changed as well as moved: a shape takes on its new look on top of the old one, and
      // anything else melts from one to the other.
      at(from, a, solid * (layer.kind === 'shape' ? Math.min(1, (1 - e) * 4) : 1 - e), old, before.start + end, insideScene(end, end))
      at(thing, b, solid * e, now, scene.start + local, local)
    }
  }
}

// Whether a scene comes in by gliding: only between pages of the same size.
function glides(before: TimedScene | undefined, scene: TimedScene): before is TimedScene {
  return !!before && changeInto(scene)?.kind === 'glide' && before.page.width === scene.page.width && before.page.height === scene.page.height
}

// Draws one scene `local` seconds in, at the page's own size (the caller sets the scale).
export function drawScene(ctx: CanvasRenderingContext2D, doc: EditorDocument, scene: TimedScene, local: number, screen = 'page', before?: TimedScene) {
  const page = scene.page
  const d = pageDoc(doc, page)
  paintPage(ctx, page, page.width, page.height, undefined, '#ffffff')
  const pairs = glides(before, scene) ? glidedThings(before.page, page) : null
  for (const own of page.layers) {
    if (!own.visible || own.opacity <= 0) continue
    const layer = pairs?.has(own) ? without(own) : own
    const look = lookAt(layer, local, scene.scene.seconds, layerBounds(layer), page, textCounts(layer))
    if (!look) continue
    drawMoving(ctx, d, layer, look, scene.start + local, insideScene(local, scene.scene.seconds), screen, walking(layer, look, local, scene.scene.seconds, page))
  }
}

// Draws a scene to fit a frame of `width` x `height`, in the middle, on black where its shape
// differs from the video's.
function drawSceneFitted(ctx: CanvasRenderingContext2D, doc: EditorDocument, scene: TimedScene, local: number, width: number, height: number, screen: string, before?: TimedScene, glide?: number) {
  const page = scene.page
  const scale = Math.min(width / page.width, height / page.height)
  const x = (width - page.width * scale) / 2
  const y = (height - page.height * scale) / 2
  ctx.save()
  // A video's sides are even numbers. A page that is off by only that fills it, with no thin black line.
  if (x <= 1 && y <= 1) ctx.transform(width / page.width, 0, 0, height / page.height, 0, 0)
  else {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, width, height)
    ctx.transform(scale, 0, 0, scale, x, y)
  }
  ctx.beginPath()
  ctx.rect(0, 0, page.width, page.height)
  ctx.clip()
  if (before && glide !== undefined) drawGlide(ctx, doc, before, scene, local, glide, screen)
  else drawScene(ctx, doc, scene, local, screen, before)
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
const linesKept = new WeakMap<Sound[], { total: number; lines: CaptionLine[] }>()
export function captionLinesOf(doc: EditorDocument): CaptionLine[] {
  const sounds = doc.video?.sounds
  if (!sounds) return []
  const total = videoLength(doc)
  let kept = linesKept.get(sounds)
  if (kept?.total !== total) linesKept.set(sounds, (kept = { total, lines: allCaptionLines(sounds, total) }))
  return kept.lines
}

// Draws the video at `time` seconds onto the whole of `ctx`'s canvas. `screen` names where it plays,
// as each screen follows the video clips on its own.
export function drawVideoFrame(ctx: CanvasRenderingContext2D, doc: EditorDocument, time: number, scenes = timeline(doc), screen = 'page') {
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
  const before = scenes[at.scene.index - 1] as TimedScene | undefined
  if (change && before && at.local < change.seconds && glides(before, at.scene)) {
    drawSceneFitted(ctx, doc, at.scene, at.local, width, height, screen, before, clamp(at.local / change.seconds, 0, 1))
  } else if (change && before && at.local < change.seconds) {
    const from = spareCanvas('a', width, height)
    drawSceneFitted(getContext2d(from), doc, before, before.scene.seconds, width, height, screen, scenes[before.index - 1])
    const to = spareCanvas('b', width, height)
    drawSceneFitted(getContext2d(to), doc, at.scene, at.local, width, height, screen)
    drawChange(ctx, change, clamp(at.local / change.seconds, 0, 1), from, to)
  } else {
    drawSceneFitted(ctx, doc, at.scene, at.local, width, height, screen, before)
  }
  const captions = doc.video?.captions
  if (captions) drawCaptions(ctx, captions, captionLinesOf(doc), time, width, height)
  ctx.restore()
}
