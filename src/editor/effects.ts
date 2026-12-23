import { boxRadii } from './adjust.ts'
import { createCanvas, getContext2d } from './document.ts'
import { distanceToShape } from './distance.ts'
import { containsRect, intersectRect, snapRect, type Rect } from './geometry.ts'
import { live, msg, t } from '../i18n/i18n.ts'

// Effects around what's on a layer (a shadow, a glow, an outline) and how a layer mixes with what's
// below it. Like adjustments, they're settings on the layer: what's on it never changes, so they
// can be changed again or taken off at any time.

// The ways a layer can mix with what's below it. These are the browser's own names, so they look
// the same everywhere.
export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export interface BlendInfo {
  mode: BlendMode
  name: string
  // What it does, in plain words.
  description: string
  // The name other programs use, so people who know them find it.
  proName: string
  // The most useful ones come first; the rest are under "More".
  common: boolean
}

export const BLEND_MODES: BlendInfo[] = live([
  { mode: 'normal', name: msg('Normal'), proName: 'Normal', common: true, description: msg('The layer simply covers what is below it.') },
  {
    mode: 'multiply',
    name: msg('Darken only'),
    proName: 'Multiply',
    common: true,
    description: msg('Only makes things darker: white parts disappear. Great for line drawings, paper textures and shadows on photos.'),
  },
  {
    mode: 'screen',
    name: msg('Lighten only'),
    proName: 'Screen',
    common: true,
    description: msg('Only makes things lighter: black parts disappear. Great for light, fire, sparkles and glows.'),
  },
  {
    mode: 'overlay',
    name: msg('Contrast'),
    proName: 'Overlay',
    common: true,
    description: msg('Light parts brighten and dark parts darken what is below. Great for textures and color tints.'),
  },
  { mode: 'soft-light', name: msg('Soft contrast'), proName: 'Soft light', common: true, description: msg('Like Contrast, but gentler. Good for a soft tint or a light texture.') },
  {
    mode: 'color',
    name: msg('Color only'),
    proName: 'Color',
    common: true,
    description: msg("Gives what's below this layer's colors, keeping its own light and shadow. Great for coloring black-and-white photos."),
  },
  { mode: 'luminosity', name: msg('Light only'), proName: 'Luminosity', common: true, description: msg("Gives what's below this layer's light and shadow, keeping its own colors.") },
  { mode: 'darken', name: msg('Darker of the two'), proName: 'Darken', common: true, description: msg('Each spot shows whichever is darker: this layer or what is below.') },
  { mode: 'lighten', name: msg('Lighter of the two'), proName: 'Lighten', common: true, description: msg('Each spot shows whichever is lighter: this layer or what is below.') },
  { mode: 'difference', name: msg('Difference'), proName: 'Difference', common: true, description: msg('Matching colors turn black. Handy for lining up two photos, and for bold, strange colors.') },
  { mode: 'hard-light', name: msg('Strong contrast'), proName: 'Hard light', common: false, description: msg('Like Contrast, but much stronger.') },
  { mode: 'color-dodge', name: msg('Brighten strongly'), proName: 'Color dodge', common: false, description: msg('Brightens what is below a lot. Good for shining light and glows.') },
  { mode: 'color-burn', name: msg('Darken strongly'), proName: 'Color burn', common: false, description: msg('Darkens what is below a lot, with rich colors.') },
  { mode: 'exclusion', name: msg('Soft difference'), proName: 'Exclusion', common: false, description: msg('Like Difference, but softer and grayer.') },
  { mode: 'hue', name: msg('Hue only'), proName: 'Hue', common: false, description: msg("Gives what's below this layer's hue (red, green, blue…) and keeps the rest.") },
  { mode: 'saturation', name: msg('Color strength only'), proName: 'Saturation', common: false, description: msg("Gives what's below this layer's color strength and keeps the rest.") },
])

export function blendInfo(mode: BlendMode | undefined): BlendInfo {
  return BLEND_MODES.find((b) => b.mode === (mode ?? 'normal')) ?? BLEND_MODES[0]
}

export interface ShadowEffect {
  color: string
  // 0 to 1.
  opacity: number
  // How soft the edge is, in design pixels.
  blur: number
  // How far the shadow falls from the object, in design pixels.
  distance: number
  // Which way it falls, in degrees: 0 is right, 90 is down.
  angle: number
}

export interface GlowEffect {
  color: string
  opacity: number
  // How far the glow reaches, in design pixels.
  size: number
}

export interface OutlineEffect {
  color: string
  // In design pixels, all the way around the outside.
  width: number
}

// A shadow cast inside, along the edges, as if the object were pressed into the page.
export interface InnerShadowEffect {
  color: string
  opacity: number
  blur: number
  distance: number
  // Which way it falls, in degrees: 0 is right, 90 is down.
  angle: number
}

// Light and shade along the edges, so it looks raised like a button or carved letters.
export interface RaisedEffect {
  // The color of the lit edge. The other edge is in shade.
  color: string
  // How wide the rounded edge is, in design pixels.
  size: number
  // 0 to 1.
  strength: number
  // Where the light comes from, in degrees: 0 is from the right, 270 from above.
  angle: number
  // True presses it in instead, like a stamp.
  inward?: boolean
}

// A color, or two colors blending into each other, laid over everything on the layer.
export interface ColorOverEffect {
  color: string
  // A second color turns it into a gradient from `color` to `to`.
  to?: string | null
  // Which way the gradient runs, in degrees: 90 runs from top to bottom.
  angle: number
  // 0 to 1.
  opacity: number
}

export interface LayerEffects {
  shadow: ShadowEffect | null
  glow: GlowEffect | null
  outline: OutlineEffect | null
  // Effects drawn on top of what's on the layer, inside its shape. Older designs don't have them.
  innerShadow?: InnerShadowEffect | null
  raised?: RaisedEffect | null
  colorOver?: ColorOverEffect | null
}

export const NO_EFFECTS: LayerEffects = { shadow: null, glow: null, outline: null }

export type EffectKind = keyof LayerEffects
export const EFFECT_KINDS: EffectKind[] = ['shadow', 'glow', 'outline', 'innerShadow', 'raised', 'colorOver']

// What the Color panel can color: each effect's color, and the second color of a gradient over it.
export type EffectColorKind = EffectKind | 'colorOverTo'

// What each color is called in Undo and on its button.
export const EFFECT_COLOR_NAMES: Record<EffectColorKind, string> = live({
  shadow: msg('Shadow color'),
  glow: msg('Glow color'),
  outline: msg('Outline color'),
  innerShadow: msg('Inside shadow color'),
  raised: msg('Shine color'),
  colorOver: msg('Over color'),
  colorOverTo: msg('Second color'),
})
export function effectColorOf(effects: LayerEffects | null | undefined, kind: EffectColorKind): string | null {
  if (!effects) return null
  if (kind === 'colorOverTo') return effects.colorOver?.to ?? null
  return effects[kind]?.color ?? null
}

export function withEffectColor(effects: LayerEffects, kind: EffectColorKind, color: string): LayerEffects {
  if (kind === 'colorOverTo') return effects.colorOver ? { ...effects, colorOver: { ...effects.colorOver, to: color } } : effects
  const effect = effects[kind]
  return effect ? { ...effects, [kind]: { ...effect, color } } : effects
}

export function hasEffects(effects: LayerEffects | null | undefined): effects is LayerEffects {
  return !!effects && EFFECT_KINDS.some((kind) => !!effects[kind])
}

// Whether anything is drawn on top of what's on the layer.
export function hasEffectsOnTop(effects: LayerEffects | null | undefined): boolean {
  return !!effects && !!(effects.innerShadow || effects.raised || effects.colorOver)
}

// Sizes for effects grow with the design, so a shadow looks the same on a phone story and a poster.
export function effectUnit(designWidth: number, designHeight: number): number {
  return Math.max(designWidth, designHeight) / 1000
}

export function defaultShadow(unit: number): ShadowEffect {
  return { color: '#000000', opacity: 0.35, blur: Math.round(24 * unit), distance: Math.round(12 * unit), angle: 90 }
}

export function defaultGlow(unit: number): GlowEffect {
  return { color: '#ffd84d', opacity: 0.9, size: Math.round(30 * unit) }
}

export function defaultOutline(unit: number): OutlineEffect {
  return { color: '#ffffff', width: Math.max(1, Math.round(8 * unit)) }
}

export function defaultInnerShadow(unit: number): InnerShadowEffect {
  return { color: '#000000', opacity: 0.5, blur: Math.round(14 * unit), distance: Math.round(6 * unit), angle: 90 }
}

export function defaultRaised(unit: number): RaisedEffect {
  return { color: '#ffffff', size: Math.max(1, Math.round(14 * unit)), strength: 0.8, angle: 225 }
}

export function defaultColorOver(): ColorOverEffect {
  return { color: '#ffb703', to: null, angle: 90, opacity: 1 }
}

export interface EffectLook {
  id: string
  name: string
  description: string
  effects: (unit: number) => LayerEffects
}

// Ready-made effects, each shown on the picked object itself.
export const EFFECT_LOOKS: EffectLook[] = live([
  { id: 'none', name: msg('None'), description: msg('No shadow, glow or outline.'), effects: () => NO_EFFECTS },
  { id: 'soft-shadow', name: msg('Soft shadow'), description: msg('A soft shadow underneath, as if it sits just above the page.'), effects: (u) => ({ ...NO_EFFECTS, shadow: defaultShadow(u) }) },
  {
    id: 'floating',
    name: msg('Floating'),
    description: msg('A wide, faint shadow far below, as if it floats high above the page.'),
    effects: (u) => ({ ...NO_EFFECTS, shadow: { color: '#000000', opacity: 0.3, blur: Math.round(60 * u), distance: Math.round(36 * u), angle: 90 } }),
  },
  {
    id: 'bold-shadow',
    name: msg('Bold shadow'),
    description: msg('A solid shadow with a hard edge, off to the side. A strong, poster-like look.'),
    effects: (u) => ({ ...NO_EFFECTS, shadow: { color: '#000000', opacity: 0.9, blur: 0, distance: Math.round(12 * u), angle: 45 } }),
  },
  { id: 'glow', name: msg('Glow'), description: msg('A warm light shining around it.'), effects: (u) => ({ ...NO_EFFECTS, glow: defaultGlow(u) }) },
  {
    id: 'neon',
    name: msg('Neon'),
    description: msg('A bright pink light around it, like a neon sign. Looks best on a dark page.'),
    effects: (u) => ({ ...NO_EFFECTS, glow: { color: '#ff2bd6', opacity: 1, size: Math.round(28 * u) } }),
  },
  {
    id: 'sticker',
    name: msg('Sticker'),
    description: msg('A thick white edge and a small shadow, like a sticker.'),
    effects: (u) => ({
      shadow: { color: '#000000', opacity: 0.3, blur: Math.round(16 * u), distance: Math.round(6 * u), angle: 90 },
      glow: null,
      outline: { color: '#ffffff', width: Math.max(1, Math.round(14 * u)) },
    }),
  },
  { id: 'outline', name: msg('Outline'), description: msg('A dark line all the way around it.'), effects: (u) => ({ ...NO_EFFECTS, outline: { color: '#1b1d23', width: Math.max(1, Math.round(6 * u)) } }) },
  {
    id: 'raised',
    name: msg('Button'),
    description: msg('Light and shade on its edges and a soft shadow, so it looks raised like a button.'),
    effects: (u) => ({
      ...NO_EFFECTS,
      shadow: { color: '#000000', opacity: 0.3, blur: Math.round(16 * u), distance: Math.round(8 * u), angle: 90 },
      raised: defaultRaised(u),
    }),
  },
  {
    id: 'pressed',
    name: msg('Pressed in'),
    description: msg('A shadow inside its edges, as if it were pressed into the page.'),
    effects: (u) => ({ ...NO_EFFECTS, innerShadow: defaultInnerShadow(u) }),
  },
  {
    id: 'gold',
    name: msg('Gold'),
    description: msg('Shiny gold colors with raised edges. Great for big titles and badges.'),
    effects: (u) => ({
      ...NO_EFFECTS,
      shadow: { color: '#000000', opacity: 0.35, blur: Math.round(10 * u), distance: Math.round(5 * u), angle: 90 },
      raised: { color: '#fff6d5', size: Math.max(1, Math.round(6 * u)), strength: 0.8, angle: 225 },
      colorOver: { color: '#fbe38e', to: '#b8860b', angle: 90, opacity: 1 },
    }),
  },
  {
    id: 'sunset-colors',
    name: msg('Two colors'),
    description: msg('Pink fading into orange over everything on it. Choose your own two colors after.'),
    effects: () => ({ ...NO_EFFECTS, colorOver: { color: '#ff4f9a', to: '#ffb703', angle: 90, opacity: 1 } }),
  },
])

function sameEffect<T extends object>(a: T | null | undefined, b: T | null | undefined): boolean {
  if (!a || !b) return !a && !b
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>
  // A missing setting is the same as one that's off (no second color, not pressed in).
  return [...keys].every((key) => (a[key] ?? null) === (b[key] ?? null) || (!a[key] && !b[key]))
}

export function sameEffects(a: LayerEffects | null | undefined, b: LayerEffects | null | undefined): boolean {
  const x = a ?? NO_EFFECTS
  const y = b ?? NO_EFFECTS
  return EFFECT_KINDS.every((kind) => sameEffect<object>(x[kind], y[kind]))
}

export function matchingEffectLook(effects: LayerEffects | null | undefined, unit: number): EffectLook | undefined {
  return EFFECT_LOOKS.find((look) => sameEffects(look.effects(unit), effects))
}

// For Undo: "Undo add shadow".
export function effectsLabel(effects: LayerEffects | null | undefined, unit: number): string {
  if (!hasEffects(effects)) return t('Remove effects')
  const look = matchingEffectLook(effects, unit)
  return look ? t('{look} effect', { look: look.name }) : t('Change effects')
}

// How a glow is made: the shape is first grown a little, then blurred.
const GLOW_SPREAD = 0.3
const GLOW_SIGMA = 0.35

// How far past the object its effects reach, in design pixels.
export function effectsReach(effects: LayerEffects | null | undefined): number {
  if (!hasEffects(effects)) return 0
  const outline = effects.outline?.width ?? 0
  const shadow = effects.shadow ? 1.5 * effects.shadow.blur + effects.shadow.distance : 0
  const glow = effects.glow ? (GLOW_SPREAD + 3 * GLOW_SIGMA) * effects.glow.size : 0
  // Effects inside don't spread past the object, but they look this far across its edge.
  const inner = Math.max(effects.innerShadow ? 1.5 * effects.innerShadow.blur + effects.innerShadow.distance : 0, effects.raised ? 2 * effects.raised.size : 0)
  return Math.ceil(outline + Math.max(shadow, glow, inner)) + 2
}

// Grows a shape (how solid each pixel is, 0 to 1) outward by `amount` pixels, with smooth edges. A
// pixel's middle is half a pixel past the shape's edge, so one `distance` away is covered by an amount of 1.
export function growShape(alpha: Float32Array, width: number, height: number, amount: number): Float32Array {
  if (amount < 0.5) return alpha
  const inside = new Uint8Array(alpha.length)
  for (let i = 0; i < alpha.length; i++) inside[i] = alpha[i] >= 0.5 ? 1 : 0
  const distance = distanceToShape(inside, width, height)
  const out = new Float32Array(alpha.length)
  for (let i = 0; i < alpha.length; i++) out[i] = Math.max(alpha[i], Math.min(1, Math.max(0, amount + 1 - distance[i])))
  return out
}

// Blurs one value per pixel. Past the edges is empty, so blurs fade out instead of smearing.
export function blurValues(values: Float32Array, width: number, height: number, sigma: number): Float32Array {
  const radii = boxRadii(sigma)
  if (sigma < 0.3 || radii.every((r) => r < 1)) return values
  let src = Float32Array.from(values)
  let dst = new Float32Array(values.length)
  for (const r of radii) {
    if (r < 1) continue
    const scale = 1 / (2 * r + 1)
    for (let y = 0; y < height; y++) {
      const row = y * width
      let sum = 0
      for (let k = 0; k <= Math.min(r, width - 1); k++) sum += src[row + k]
      for (let x = 0; x < width; x++) {
        dst[row + x] = sum * scale
        if (x + r + 1 < width) sum += src[row + x + r + 1]
        if (x - r >= 0) sum -= src[row + x - r]
      }
    }
    ;[src, dst] = [dst, src]
    const sums = new Float32Array(width)
    for (let k = 0; k <= Math.min(r, height - 1); k++) for (let x = 0; x < width; x++) sums[x] += src[k * width + x]
    for (let y = 0; y < height; y++) {
      const row = y * width
      const add = (y + r + 1) * width
      const sub = (y - r) * width
      for (let x = 0; x < width; x++) {
        dst[row + x] = sums[x] * scale
        if (y + r + 1 < height) sums[x] += src[add + x]
        if (y - r >= 0) sums[x] -= src[sub + x]
      }
    }
    ;[src, dst] = [dst, src]
  }
  return src
}

function hexToRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1, 7), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// Effects at a given size: pixel sizes already multiplied by how many screen or file pixels one
// design pixel is.
export type ScaledEffects = LayerEffects

export function scaleEffects(effects: LayerEffects, scale: number): ScaledEffects {
  const out: LayerEffects = {
    shadow: effects.shadow && { ...effects.shadow, blur: effects.shadow.blur * scale, distance: effects.shadow.distance * scale },
    glow: effects.glow && { ...effects.glow, size: effects.glow.size * scale },
    outline: effects.outline && { ...effects.outline, width: effects.outline.width * scale },
  }
  if (effects.innerShadow) out.innerShadow = { ...effects.innerShadow, blur: effects.innerShadow.blur * scale, distance: effects.innerShadow.distance * scale }
  if (effects.raised) out.raised = { ...effects.raised, size: effects.raised.size * scale }
  if (effects.colorOver) out.colorOver = { ...effects.colorOver }
  return out
}

// Works out the shadow, glow and outline around a picture whose see-through parts are given by
// `contentAlpha` (0 to 255). Returns RGBA pixels to put behind the picture.
export function effectPixels(contentAlpha: Uint8ClampedArray | Uint8Array, width: number, height: number, effects: ScaledEffects): Uint8ClampedArray<ArrayBuffer> {
  const count = width * height
  const content = new Float32Array(count)
  for (let i = 0; i < count; i++) content[i] = contentAlpha[i] / 255

  // The outline is the shape grown outward; together they make the silhouette that casts the
  // shadow and the glow.
  const outline = effects.outline && effects.outline.width >= 0.25 ? growShape(content, width, height, effects.outline.width) : null
  const silhouette = outline ?? content

  // Premultiplied colors, painted back to front: shadow, then glow, then outline.
  const r = new Float32Array(count)
  const g = new Float32Array(count)
  const b = new Float32Array(count)
  const a = new Float32Array(count)
  const paint = (coverage: (i: number) => number, color: string, opacity: number) => {
    const [cr, cg, cb] = hexToRgb(color)
    for (let i = 0; i < count; i++) {
      // Nothing shows through the object itself, so a see-through object never looks dirty.
      const alpha = Math.min(1, coverage(i)) * opacity * (1 - silhouette[i])
      if (alpha <= 0) continue
      const keep = 1 - alpha
      r[i] = cr * alpha + r[i] * keep
      g[i] = cg * alpha + g[i] * keep
      b[i] = cb * alpha + b[i] * keep
      a[i] = alpha + a[i] * keep
    }
  }

  if (effects.shadow) {
    const { blur, distance, angle } = effects.shadow
    const soft = blurValues(silhouette, width, height, blur / 2)
    const dx = Math.round(Math.cos((angle * Math.PI) / 180) * distance)
    const dy = Math.round(Math.sin((angle * Math.PI) / 180) * distance)
    paint(
      (i) => {
        const x = (i % width) - dx
        const y = Math.floor(i / width) - dy
        return x >= 0 && y >= 0 && x < width && y < height ? soft[y * width + x] : 0
      },
      effects.shadow.color,
      effects.shadow.opacity,
    )
  }
  if (effects.glow && effects.glow.size >= 0.5) {
    const { size } = effects.glow
    const grown = growShape(silhouette, width, height, size * GLOW_SPREAD)
    const soft = blurValues(grown, width, height, size * GLOW_SIGMA)
    paint((i) => soft[i] * 1.4, effects.glow.color, effects.glow.opacity)
  }

  const out = new Uint8ClampedArray(count * 4)
  const [or, og, ob] = outline ? hexToRgb(effects.outline!.color) : [0, 0, 0]
  for (let i = 0; i < count; i++) {
    // The outline sits right under the object, so its soft edge blends into the outline color.
    let pr = r[i]
    let pg = g[i]
    let pb = b[i]
    let pa = a[i]
    if (outline && outline[i] > 0) {
      const alpha = outline[i]
      const keep = 1 - alpha
      pr = or * alpha + pr * keep
      pg = og * alpha + pg * keep
      pb = ob * alpha + pb * keep
      pa = alpha + pa * keep
    }
    if (pa <= 0) continue
    const o = i * 4
    out[o] = pr / pa
    out[o + 1] = pg / pa
    out[o + 2] = pb / pa
    out[o + 3] = pa * 255
  }
  return out
}

const clamp1 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

// Color over, shadow inside and raised edges, changing `data` (RGBA, what's on the layer) in place.
// How see-through each pixel is never changes, so these stay inside the object's shape. `box` is
// the whole object in these pixels, for which way a gradient runs (only part of it may be here).
export function effectsOnTop(data: Uint8ClampedArray, width: number, height: number, effects: ScaledEffects, box: Rect): void {
  if (!hasEffectsOnTop(effects)) return
  const count = width * height
  const content = new Float32Array(count)
  for (let i = 0; i < count; i++) content[i] = data[i * 4 + 3] / 255

  const over = effects.colorOver
  if (over && over.opacity > 0) {
    const from = hexToRgb(over.color)
    const to = over.to ? hexToRgb(over.to) : from
    const ux = Math.cos((over.angle * Math.PI) / 180)
    const uy = Math.sin((over.angle * Math.PI) / 180)
    // The gradient runs from one side of the object to the other along its direction.
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const half = Math.max(1e-6, (Math.abs(ux) * box.width + Math.abs(uy) * box.height) / 2)
    for (let i = 0; i < count; i++) {
      if (content[i] <= 0) continue
      const x = (i % width) + 0.5
      const y = Math.floor(i / width) + 0.5
      const along = clamp1(((x - cx) * ux + (y - cy) * uy) / (2 * half) + 0.5)
      const o = i * 4
      const k = over.opacity
      data[o] += ((from[0] + (to[0] - from[0]) * along) - data[o]) * k
      data[o + 1] += ((from[1] + (to[1] - from[1]) * along) - data[o + 1]) * k
      data[o + 2] += ((from[2] + (to[2] - from[2]) * along) - data[o + 2]) * k
    }
  }

  const inner = effects.innerShadow
  if (inner && inner.opacity > 0) {
    // The shadow comes from the outside of the shape, blurred and moved in.
    const outside = new Float32Array(count)
    for (let i = 0; i < count; i++) outside[i] = 1 - content[i]
    const soft = blurValues(outside, width, height, Math.max(0.5, inner.blur / 2))
    const dx = Math.round(Math.cos((inner.angle * Math.PI) / 180) * inner.distance)
    const dy = Math.round(Math.sin((inner.angle * Math.PI) / 180) * inner.distance)
    const [sr, sg, sb] = hexToRgb(inner.color)
    for (let i = 0; i < count; i++) {
      if (content[i] <= 0) continue
      const x = (i % width) - dx
      const y = Math.floor(i / width) - dy
      // Past the edges counts as outside, as nothing is there.
      const cover = x >= 0 && y >= 0 && x < width && y < height ? soft[y * width + x] : 1
      const k = clamp1(cover * 1.3) * inner.opacity
      if (k <= 0) continue
      const o = i * 4
      data[o] += (sr - data[o]) * k
      data[o + 1] += (sg - data[o + 1]) * k
      data[o + 2] += (sb - data[o + 2]) * k
    }
  }

  const raised = effects.raised
  if (raised && raised.strength > 0 && raised.size >= 0.5) {
    // A smooth height: low at the edges, rising to full height `size` pixels inside. Light falls on
    // the slopes that face it and the others are in shade.
    const sigma = raised.size / 2
    const heightMap = blurValues(content, width, height, sigma)
    const lx = Math.cos((raised.angle * Math.PI) / 180)
    const ly = Math.sin((raised.angle * Math.PI) / 180)
    const sign = raised.inward ? -1 : 1
    // The steepest slope of a blurred edge is about 1 / (2.5 sigma); this makes it about 1.
    const gain = 2.5 * sigma * raised.strength * sign
    const [hr, hg, hb] = hexToRgb(raised.color)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (content[i] <= 0) continue
        const left = heightMap[i - (x > 0 ? 1 : 0)]
        const right = heightMap[i + (x < width - 1 ? 1 : 0)]
        const up = heightMap[i - (y > 0 ? width : 0)]
        const down = heightMap[i + (y < height - 1 ? width : 0)]
        const gx = (right - left) / 2
        const gy = (down - up) / 2
        // Height rises inward; a slope rising away from the light faces it.
        const shade = -(gx * lx + gy * ly) * gain
        if (Math.abs(shade) < 0.002) continue
        const o = i * 4
        if (shade > 0) {
          const k = clamp1(shade)
          data[o] += (hr - data[o]) * k
          data[o + 1] += (hg - data[o + 1]) * k
          data[o + 2] += (hb - data[o + 2]) * k
        } else {
          const k = 1 - 0.85 * clamp1(-shade)
          data[o] *= k
          data[o + 1] *= k
          data[o + 2] *= k
        }
      }
    }
  }
}

// Drawing a layer with its effects and blend mode.

export interface DrawOptions {
  // False draws the layer as if it were alone (for small previews of one layer).
  blend?: boolean
  // True when parts of the layer lie over each other, like an outline over its fill. See-through or
  // mixed with what's below, it's put together first, so it stays one thing: the fill never shows
  // through the outline.
  together?: boolean
}

interface GroupCache {
  key: string
  // Where the canvas sits, in target pixels counted from the whole-pixel part of the offset.
  rect: Rect
  canvas: HTMLCanvasElement
}

// Kept per layer (or per set of preview pictures), a few sizes each: the screen and the small
// previews in the Layers panel draw the same layer at different sizes.
const groups = new WeakMap<object, GroupCache[]>()
const KEEP_SIZES = 3
// Never work on more than this many pixels for one layer's effects; past it, effects are worked out
// at less detail (they are soft, so this barely shows).
const MAX_EFFECT_PIXELS = 4096 * 4096

function grow(rect: Rect, by: number): Rect {
  return { x: rect.x - by, y: rect.y - by, width: rect.width + 2 * by, height: rect.height + 2 * by }
}

// Draws a layer through `draw` (in design coordinates, onto a context set up like `ctx`), with its
// effects behind it, and mixed with what's below by its blend mode. The caller sets the opacity.
// `bounds` is the area `draw` covers, in design pixels. `cacheKey` stands for what `draw` draws,
// and `version` changes when that changes without a new object.
export function drawWithEffects(
  ctx: CanvasRenderingContext2D,
  effects: LayerEffects | null | undefined,
  blend: BlendMode | undefined,
  bounds: Rect,
  draw: (ctx: CanvasRenderingContext2D) => void,
  cacheKey: object,
  version: number,
  options: DrawOptions = {},
): void {
  const mode = options.blend === false ? 'normal' : (blend ?? 'normal')
  if (!hasEffects(effects) && !(options.together && (mode !== 'normal' || ctx.globalAlpha < 1))) {
    if (mode === 'normal') {
      draw(ctx)
      return
    }
    ctx.save()
    ctx.globalCompositeOperation = mode
    draw(ctx)
    ctx.restore()
    return
  }

  // Effects are worked out in the target's own pixels, lined up with them, so the object stays
  // exactly as sharp as it is without effects.
  const m = ctx.getTransform()
  const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c))
  if (!(scale > 0)) return
  const anchorX = Math.floor(m.e)
  const anchorY = Math.floor(m.f)
  const fracX = m.e - anchorX
  const fracY = m.f - anchorY
  const reach = effectsReach(effects) * scale
  const whole = snapRect(grow({ x: bounds.x * m.a + fracX, y: bounds.y * m.d + fracY, width: bounds.width * m.a, height: bounds.height * m.d }, reach))
  // Only what can be seen on the target matters, and what's near enough to cast effects onto it.
  const visible = intersectRect(whole, { x: -anchorX, y: -anchorY, width: ctx.canvas.width, height: ctx.canvas.height })
  if (!visible) return

  const key = `${m.a},${m.b},${m.c},${m.d},${fracX.toFixed(3)},${fracY.toFixed(3)},${version},${options.blend !== false}`
  const kept = groups.get(cacheKey) ?? []
  let group = kept.find((g) => g.key === key && containsRect(g.rect, visible))
  if (!group) {
    // Work out a bit more than is visible, so moving around the design doesn't need it again.
    const margin = Math.max(visible.width, visible.height) / 2 + reach
    let rect = intersectRect(whole, snapRect(grow(visible, margin)))!
    if (rect.width * rect.height > MAX_EFFECT_PIXELS) rect = intersectRect(whole, snapRect(grow(visible, reach)))!
    const area = rect.width * rect.height
    const shrink = area > MAX_EFFECT_PIXELS ? Math.sqrt(MAX_EFFECT_PIXELS / area) : 1
    group = { key, rect, canvas: renderGroup(ctx, effects ?? NO_EFFECTS, rect, m, anchorX, anchorY, draw, shrink, bounds) }
    const next = [group, ...kept.filter((g) => g.key !== key)].slice(0, KEEP_SIZES)
    groups.set(cacheKey, next)
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = mode === 'normal' ? 'source-over' : mode
  ctx.drawImage(group.canvas, group.rect.x + anchorX, group.rect.y + anchorY, group.rect.width, group.rect.height)
  ctx.restore()
}

function renderGroup(
  target: CanvasRenderingContext2D,
  effects: LayerEffects,
  rect: Rect,
  m: DOMMatrix,
  anchorX: number,
  anchorY: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  shrink: number,
  bounds: Rect,
): HTMLCanvasElement {
  const width = Math.max(1, Math.round(rect.width * shrink))
  const height = Math.max(1, Math.round(rect.height * shrink))
  const content = createCanvas(width, height)
  const cctx = content.getContext('2d', { willReadFrequently: true }) ?? getContext2d(content)
  cctx.imageSmoothingEnabled = target.imageSmoothingEnabled
  cctx.imageSmoothingQuality = target.imageSmoothingQuality
  cctx.setTransform(m.a * shrink, m.b * shrink, m.c * shrink, m.d * shrink, (m.e - anchorX - rect.x) * shrink, (m.f - anchorY - rect.y) * shrink)
  draw(cctx)
  cctx.setTransform(1, 0, 0, 1, 0, 0)
  if (!hasEffects(effects)) return content

  const image = cctx.getImageData(0, 0, width, height)
  const alpha = new Uint8ClampedArray(width * height)
  for (let i = 0; i < alpha.length; i++) alpha[i] = image.data[i * 4 + 3]
  const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) * shrink
  const scaled = scaleEffects(effects, scale)
  const behind = effectPixels(alpha, width, height, scaled)
  if (hasEffectsOnTop(effects)) {
    // The object's box in these pixels: its corners, placed the same way as what was drawn.
    const corners = [
      [bounds.x, bounds.y],
      [bounds.x + bounds.width, bounds.y],
      [bounds.x, bounds.y + bounds.height],
      [bounds.x + bounds.width, bounds.y + bounds.height],
    ].map(([x, y]) => [(m.a * x + m.c * y + m.e - anchorX - rect.x) * shrink, (m.b * x + m.d * y + m.f - anchorY - rect.y) * shrink])
    const xs = corners.map((c) => c[0])
    const ys = corners.map((c) => c[1])
    const box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
    effectsOnTop(image.data, width, height, scaled, box)
    cctx.putImageData(image, 0, 0)
  }

  const out = createCanvas(width, height)
  const octx = getContext2d(out)
  octx.putImageData(new ImageData(behind, width, height), 0, 0)
  octx.drawImage(content, 0, 0)
  return out
}
