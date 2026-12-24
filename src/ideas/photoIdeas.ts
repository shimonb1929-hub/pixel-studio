import { autoColor, autoLight, LOOKS, NO_ADJUSTMENTS, sameAdjustments, tidyAdjustments, type Adjustments } from '../editor/adjust.ts'
import { createCanvas, getContext2d } from '../editor/document.ts'
import { cleanScan } from '../editor/scan.ts'
import { boxedLayer, photoTilt, smallPixels, straightenLayer } from '../editor/smartPhoto.ts'
import { levelingTurn } from '../editor/straightenBox.ts'
import type { TransformBox } from '../editor/transform.ts'
import type { EditorDocument, Layer, PixelLayer } from '../editor/types.ts'
import { live, msg } from '../i18n/i18n.ts'
import type { LayoutPlan } from '../layouts/layouts.ts'
import { CUT_LAYOUTS, PHOTO_LAYOUTS } from '../layouts/photoLayouts.ts'
import { grainFix, grainIn, hazeFix, hazeIn, isPageIn, photoFeel, type PhotoFeel } from './measure.ts'

// Show me ideas: what one photo could become. Every idea is a small recipe that turns the photo into
// the things that take its place on the page, so the very same recipe draws the preview on a small
// copy and does the real thing on the photo itself. All of it stays changeable afterwards.

export type IdeaRow = 'better' | 'look' | 'cut' | 'make'

export type BoxedPhoto = PixelLayer & { box: TransformBox }

export interface PhotoIdea {
  id: string
  row: Exclude<IdeaRow, 'make'>
  name: string
  description: string
  // What takes the photo's place.
  change: (photo: BoxedPhoto, page: { width: number; height: number }) => Layer[]
  // Work that goes on after "Use this one": the full photo cleaned like a scan in the background, or
  // Bigger and sharper opened for it.
  then?: 'scan' | 'upscale'
  // Works on the photo standing upright (its quarter turns and mirroring done to its pixels).
  upright?: boolean
  // The color behind it in the preview, for an idea that leaves see-through parts.
  backdrop?: string
}

// Something to make with the photo: a poster, a card, a sheet of labels. It opens as a new design, so
// the photo stays as it was.
export interface MakeIdea {
  id: string
  row: 'make'
  name: string
  description: string
  layout: LayoutPlan
  // The photo's settings in it.
  adjust: Adjustments | null
  // Cuts the main thing out of the photo, for a layout where it stands on its own.
  cut?: (photo: HTMLCanvasElement) => HTMLCanvasElement
}

export type Idea = PhotoIdea | MakeIdea

export const IDEA_ROWS: { value: IdeaRow; label: string; description: string }[] = live([
  { value: 'better', label: msg('Make it better'), description: msg('Fixes for this photo. The ones it needs most come first.') },
  { value: 'look', label: msg('Give it a look'), description: msg('A new mood for the photo. The ones that suit it come first.') },
  { value: 'cut', label: msg('Lift the main thing out'), description: msg('The AI finds what your photo is of and takes it off its background. Your photo stays on this computer.') },
  { value: 'make', label: msg('Make something with it'), description: msg('Opens as a new design, so your photo stays as it is. Every part can be changed.') },
])

// How many ideas a row shows before "More".
export const FIRST_IDEAS = 4

const WORDS = live({
  all: { name: msg('Fix everything'), description: msg('Does all the fixes this photo needs, together.') },
  light: { name: msg('Fix light'), description: msg('Opens up the dark parts and calms the bright ones.') },
  colors: { name: msg('Fix colors'), description: msg('Takes away a yellow, blue or green tinge, so white looks white.') },
  straighten: { name: msg('Straighten'), description: msg('Turns the photo a little, so it is level.') },
  haze: { name: msg('Clear haze'), description: msg('Takes away the milky veil, so far-off things get their color back.') },
  grain: { name: msg('Clean grain'), description: msg('Takes away the fine speckles of a photo taken in low light.') },
  scan: { name: msg('Clean up a scan'), description: msg('White paper, no shadows, and dark, crisp writing.') },
  bigger: { name: msg('Bigger and sharper'), description: msg('This photo is small. This gives it more pixels, so it prints sharp. You see it up close first.') },
  crisp: { name: msg('Crisper'), description: msg('Makes the edges and small details clearer.') },
  lively: { name: msg('Livelier colors'), description: msg('Gives dull colors a gentle boost, and leaves the strong ones alone.') },
  softer: { name: msg('Calmer light'), description: msg('Softens hard shadows and very bright spots.') },
  corners: { name: msg('Look at the middle'), description: msg('Darkens the corners a little, so the middle stands out.') },
})

// What was found out about a photo.
export interface PhotoFacts {
  // What each fix would set. Left out when the photo doesn't need it.
  light: Partial<Adjustments> | null
  colors: Partial<Adjustments> | null
  haze: Partial<Adjustments> | null
  grain: Partial<Adjustments> | null
  // How far to turn it to make it level, in degrees; 0 when it already is.
  turn: number
  page: boolean
  small: boolean
  feel: PhotoFeel
}

const biggest = (settings: Partial<Adjustments>) => Math.max(0, ...Object.values(settings).map((v) => (typeof v === 'number' ? Math.abs(v) : 0)))
const worth = (settings: Partial<Adjustments>, least: number) => (biggest(settings) >= least ? settings : null)

// A part of the photo at its own size, from the middle, to look for grain in.
function closeUp(canvas: HTMLCanvasElement, side: number): ImageData {
  const width = Math.min(side, canvas.width)
  const height = Math.min(side, canvas.height)
  const part = createCanvas(width, height)
  const ctx = getContext2d(part)
  ctx.drawImage(canvas, Math.round((canvas.width - width) / 2), Math.round((canvas.height - height) / 2), width, height, 0, 0, width, height)
  return ctx.getImageData(0, 0, width, height)
}

const SMALL_PHOTO = 1200

export async function factsOf(layer: PixelLayer): Promise<PhotoFacts> {
  const small = smallPixels(layer.canvas, 400)
  const page = isPageIn(small)
  const boxed = boxedLayer(layer)
  const tilt = await photoTilt(layer)
  const turn = tilt && boxed ? Math.round(levelingTurn(boxed.box, tilt.angle) * 10) / 10 : 0
  return {
    // A page's own fix whitens the paper, which these would only half do.
    light: page ? null : worth(autoLight(small.data), 0.12),
    colors: page ? null : worth(autoColor(small.data), 0.1),
    haze: page ? null : worth(hazeFix(hazeIn(small)), 0.1),
    grain: worth(grainFix(grainIn(closeUp(layer.canvas, 640))), 0.1),
    turn: Math.abs(turn) >= 0.4 ? turn : 0,
    page,
    small: Math.max(layer.canvas.width, layer.canvas.height) < SMALL_PHOTO,
    feel: photoFeel(small.data),
  }
}

// The small preview of a cleaned page (the full photo is cleaned in the background).
function cleanedPage(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = createCanvas(source.width, source.height)
  const ctx = getContext2d(canvas)
  ctx.drawImage(source, 0, 0)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  cleanScan(image.data, canvas.width, canvas.height, 'color')
  ctx.putImageData(image, 0, 0)
  return canvas
}

// The photo with some sliders set; the others stay as they were.
const adjusted = (settings: Partial<Adjustments>) => (photo: BoxedPhoto): Layer[] => [
  { ...photo, adjust: tidyAdjustments({ ...(photo.adjust ?? NO_ADJUSTMENTS), ...settings }) },
]

// Fixes for the photo, the ones it needs first, then small changes any photo can take.
export function fixesFor(facts: PhotoFacts, now: Adjustments | null): PhotoIdea[] {
  const idea = (key: keyof typeof WORDS, change: PhotoIdea['change'], then?: PhotoIdea['then']): PhotoIdea => ({ id: key, row: 'better', ...WORDS[key], change, then })
  // A fix that was already used isn't offered again.
  const changes = (settings: Partial<Adjustments>) => !sameAdjustments({ ...(now ?? NO_ADJUSTMENTS), ...settings }, now ?? NO_ADJUSTMENTS)
  const turned: PhotoIdea['change'] = (photo, page) => [straightenLayer(photo, facts.turn, page)]
  const needed: PhotoIdea[] = []
  const sliders: Partial<Adjustments>[] = []
  if (facts.page) needed.push(idea('scan', (photo) => [{ ...photo, canvas: cleanedPage(photo.canvas) }], 'scan'))
  for (const key of ['light', 'colors', 'haze', 'grain'] as const) {
    const settings = facts[key]
    if (!settings || !changes(settings)) continue
    needed.push(idea(key, adjusted(settings)))
    sliders.push(settings)
  }
  if (facts.turn) needed.push(idea('straighten', turned))
  if (sliders.length + (facts.turn ? 1 : 0) > 1) {
    const settings = Object.assign({}, ...sliders) as Partial<Adjustments>
    needed.unshift(idea('all', (photo, page) => adjusted(settings)((facts.turn ? straightenLayer(photo, facts.turn, page) : photo) as BoxedPhoto)))
  }
  if (facts.small) needed.push(idea('bigger', (photo) => [photo], 'upscale'))
  const extras: [keyof typeof WORDS, Partial<Adjustments>][] = [
    ['crisp', { sharpen: 0.35, clarity: 0.2 }],
    ['lively', { vibrance: 0.45 }],
    ['softer', { highlights: -0.4, shadows: 0.35 }],
    ['corners', { vignette: 0.35 }],
  ]
  // Without any color there is nothing to make livelier.
  const fits = extras.filter(([key, settings]) => changes(settings) && !(key === 'lively' && facts.feel.color < 0.03))
  return [...needed, ...fits.map(([key, settings]) => idea(key, adjusted(settings)))]
}

// A look on a photo that is too dark or washed out gets the light fixed too, so a dark photo doesn't
// end up black. Any other photo gets just the look.
function onFixedLight(look: Adjustments, light: Partial<Adjustments> | null): Adjustments {
  if (!light) return look
  const out = { ...look }
  for (const key of ['brightness', 'highlights', 'shadows', 'whites', 'blacks'] as const) out[key] = Math.max(-1, Math.min(1, out[key] + (light[key] ?? 0)))
  return out
}

// The ready looks, the ones that suit the photo first.
export function looksFor({ feel, light: fix }: Pick<PhotoFacts, 'feel' | 'light'>, now: Adjustments | null): PhotoIdea[] {
  const light = feel.light < 0.33 || feel.light > 0.78 ? fix : null
  const gray = feel.color < 0.03
  // Higher comes first; looks that suit any photo sit in the middle.
  const suits: Record<string, number> = {
    vivid: feel.color < 0.2 ? 3 : 0.5,
    warm: feel.warmth < 0.02 ? 2.6 : 1.4,
    cool: feel.warmth > 0.15 ? 1.6 : 0.8,
    mono: 2.2,
    dramatic: feel.contrast < 0.6 ? 2.4 : 1.5,
    soft: feel.contrast > 0.75 ? 2.5 : 1.3,
    'two-tone': gray ? 3 : 1.2,
    old: gray ? 2.8 : 1.1,
    poster: feel.contrast > 0.6 && !gray ? 1.45 : 0.7,
    dreamy: 0.9,
    'tiny-world': 0.6,
  }
  const pointless = gray ? ['mono', 'vivid'] : []
  return LOOKS.filter((look) => look.id !== 'original' && !pointless.includes(look.id) && !sameAdjustments(onFixedLight(look.settings, light), now ?? NO_ADJUSTMENTS))
    .sort((p, q) => (suits[q.id] ?? 0) - (suits[p.id] ?? 0))
    .map((look) => ({ id: `look-${look.id}`, row: 'look', name: look.name, description: look.description, change: (photo) => [{ ...photo, adjust: tidyAdjustments(onFixedLight(look.settings, light)) }] }))
}

// Things to make with the photo. A photo nobody has adjusted yet gets the light and color fixes it
// needs in them, so a dim photo still makes a bright poster; they can be changed in Adjust.
export function makeIdeas(facts: Pick<PhotoFacts, 'light' | 'colors' | 'haze'>, now: Adjustments | null, cut?: MakeIdea['cut']): MakeIdea[] {
  const fixes = { ...facts.light, ...facts.colors, ...facts.haze }
  const adjust = now ?? (Object.keys(fixes).length > 0 ? tidyAdjustments({ ...NO_ADJUSTMENTS, ...fixes }) : null)
  const idea = (layout: LayoutPlan): MakeIdea => ({ id: layout.id, row: 'make', name: layout.name, description: layout.use, layout, adjust })
  return [...(cut ? CUT_LAYOUTS.map((layout) => ({ ...idea(layout), cut })) : []), ...PHOTO_LAYOUTS.map(idea)]
}

// --- Previews ---

// The photo alone on a page its own shape, shrunk to `side`, for drawing ideas quickly.
export function smallPhoto(layer: PixelLayer, side: number): BoxedPhoto {
  const source = layer.canvas
  const scale = Math.min(1, side / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, height)
  return { id: layer.id, kind: 'raster', name: layer.name, visible: true, opacity: 1, locked: false, adjust: layer.adjust, canvas, x: 0, y: 0, box: { cx: width / 2, cy: height / 2, width, height, rotation: 0 } }
}

export function photoPage(photo: BoxedPhoto, layers: Layer[], backdrop: string | null = null): EditorDocument {
  return { id: 'idea', name: '', width: photo.canvas.width, height: photo.canvas.height, background: backdrop, layers, activeLayerId: photo.id, selection: null }
}
