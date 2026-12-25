import { MAX_CHART_COLUMNS, MAX_CHART_ROWS, type ChartType } from './charts.ts'
import type { Made } from './made.ts'
import { MAX_SOUNDS, MAX_WORD, readCaptions, readCharacter, readClip, readClipFile, readMotion, readScene, readSound, savedType, type SavedClip, type SavedClipFile, type SavedSound } from '../video/read.ts'
import { clipData, clipFiles } from '../video/clips.ts'
import type { CaptionSettings, LayerMotion, Scene, Sound, VideoClip } from '../video/types.ts'
import { WARP_KINDS, type WarpKind } from './warp.ts'
import { COLOR_RANGES, CURVE_CHANNELS, NO_ADJUSTMENTS, ONE_WAY_KEYS, SLIDER_KEYS, tidyAdjustments, type Adjustments, type CurvePoint } from './adjust.ts'
import { drawLayer } from './compose.ts'
import { BLEND_MODES, hasEffects, type BlendMode, type LayerEffects } from './effects.ts'
import { createCanvas, createDesignId, createId, getContext2d, layerFromCanvas, MAX_LAYER_SIDE, validateDocumentSize } from './document.ts'
import { EXPORT_FORMATS } from './fileNames.ts'
import { pixelVersion } from './pixelVersion.ts'
import { wholePhoto } from './wholePhoto.ts'
import { MAX_EDGE_CHANGE, type Selection, type SelectionOp } from './selection.ts'
import type { TransformBox } from './transform.ts'
import type { CharacterSettings } from '../video/lips.ts'
import { MAX_LEVEL, type ListKind, type TextAlign, type TextDirection } from '../text/layout.ts'
import { loadDesignFonts } from '../text/textLayer.ts'
import { addFontsFromDesign, FONT_FORMATS, MAX_FONT_BYTES, OWN_FONT_ID, ownFontData, type FontFormat, type OwnFont } from '../text/ownFonts.ts'
import { tidySpans } from '../text/spans.ts'
import type { TextPath } from '../text/textCurve.ts'
import { tidyGroups } from './layers.ts'
import { allPages, pageIndex } from './pages.ts'
import { hasLayout } from './pageLayout.ts'
import { hasGuides, MAX_GUIDES } from './guides.ts'
import type { ArrowLook, DesignPage, EditorDocument, Guides, Layer, LayerHide, PageLayout, PageNumbering, RefillInfo, LayerGroup, NoteOf, SavedTextStyle, Point, ShapeGeometry, ShapeOutline, ShapeType, SpanStyle, TableJoin, TableLayer, TableLines, TabLeader, TextFlow, TextSpan, TextStyle, TextWrap, WholePhoto } from './types.ts'
import type { Gradient, GradientStop } from './gradient.ts'
import { PATTERN_KINDS, type Pattern, type PatternKind } from './pattern.ts'
import { paintPage } from './gradient.ts'
import type { PathNode, ShapePath } from './path.ts'
import { msg, t } from '../i18n/i18n.ts'
import { MAX_PPI } from './units.ts'
import { MAX_DESIGN_COLORS, MAX_TEXT_STYLES } from './designStyles.ts'

// A project keeps everything needed to carry on editing later: the design's size, every layer
// with its pixels, position and settings, and the selection. The same format is used for
// project files people download and for designs kept in the browser.
//
// Layout: the letters "PXSTUDIO", the length of the description as 4 bytes (little-endian),
// the description as JSON text, then the pictures as PNGs, one after another: each pixel layer's
// pixels, each photo inside a shape or text, and each layer's hidden parts, in layer order.
//
// Version 2 added shapes, resized and turned pictures (box), locks and editable adjustments.
// Version 3 added text. Version 4 added the page color, and designs with nothing on the page yet.
// Version 5 added things kept together (group). Version 6 added effects (shadow, glow, outline) and
// blend modes. Version 7 added pen paths and gradient fills. Version 8 added designs with several
// pages (pages): then each page has its own layers, and the pictures come page by page. Version 9
// added margins and columns (layout). Version 10 added text that runs on from box to box (flow).
// Version 11 added things on every page (everyPage) and page numbers (pageNumber). Version 12 added
// lists (a text's style.list) and fonts of your own (fonts): their files come after the pictures.
// Version 13 added text flowing around pictures and shapes (textWrap).
// Version 14 added pages with sizes of their own (width and height on a page). Version 15 added tables.
// Version 16 added bent text (bend) and text along the edge of a shape (along).
// Version 17 added the design's own colors and text styles (colors, textStyles, a text's styleId).
// Version 18 added photos inside text (photo) and softly hidden parts (hide), each with its own
// picture after the layer's other pictures.
// Version 19 added pattern fills for shapes (a fill of kind 'pattern'). Version 20 added linked
// copies (linked), bent shapes (geometry.warp) and the contents list (contents).
// Any layer can also have a web link (link); older versions just leave it out. Version 21 added
// video: how each thing moves (motion) and how long each page lasts as a scene (scene).
// Version 23 added cropped photos that keep their whole picture (whole), which comes right after the
// photo's own pixels, and arrow heads at the start of a line, in other looks and sizes (arrowStart,
// arrowLook, arrowSize), and page numbers that count in other ways (numbering).
// Version 24 added charts, QR codes and barcodes that can be changed again (a group's made).
// Version 25 added table cells with their own color and joined cells.
// Version 26 added stories that run on over several pages; only a story's first box holds all of
// its words. Older files still open.

export const PROJECT_VERSION = 26

const MAGIC = 'PXSTUDIO'
const HEADER_BYTES = MAGIC.length + 4
// Only made-up files go past these. They are far more than anyone makes by hand: a page for every
// name on a long list, or copies of copies, must always open again.
const MAX_LAYERS = 100_000
export const MAX_PAGES = 10_000
const MAX_DESCRIPTION_BYTES = 64 * 1024 * 1024
// All layers together. Far beyond what a browser tab could hold anyway.
const MAX_TOTAL_PIXELS = 1_000_000_000
const MAX_NAME_LENGTH = 200
const MAX_MADE_WORDS = 3000
const CHART_TYPES: ChartType[] = ['columns', 'bars', 'line', 'pie', 'ring']

interface ProjectLayerBase {
  name: string
  visible: boolean
  opacity: number
  locked: boolean
  adjust: Adjustments | null
  // Layers kept together share one group.
  group?: LayerGroup
  effects?: LayerEffects | null
  blend?: BlendMode
  everyPage?: string
  linked?: string
  textWrap?: TextWrap
  link?: string
  motion?: LayerMotion
  // The hidden parts' picture comes after the layer's other pictures.
  hide?: { rect: LayerHide['rect']; width: number; height: number; bytes: number }
}

// A photo inside text, whose picture comes right after the previous one.
interface ProjectPhoto {
  zoom: number
  x: number
  y: number
  width: number
  height: number
  bytes: number
}

export interface ProjectPixelLayer extends ProjectLayerBase {
  kind: 'raster'
  x: number
  y: number
  width: number
  height: number
  box: TransformBox | null
  // The length of this layer's PNG, which comes right after the previous picture's.
  bytes: number
  character?: CharacterSettings
  // How round its corners are. Older versions leave them square.
  round?: number
  // The whole picture a cropped photo was cut from: its picture comes right after the photo's own.
  whole?: { x: number; y: number; width: number; height: number; bytes: number }
  // A video clip: how it plays. Its file is in the project's `clips`, under the same id.
  clip?: SavedClip
}

export type ProjectFill =
  | { kind: 'none' }
  | { kind: 'color'; color: string }
  | { kind: 'gradient'; gradient: Gradient }
  | { kind: 'pattern'; pattern: Pattern }
  | { kind: 'photo'; zoom: number; x: number; y: number; width: number; height: number; bytes: number }

export interface ProjectShapeLayer extends ProjectLayerBase {
  kind: 'shape'
  box: TransformBox
  geometry: ShapeGeometry
  fill: ProjectFill
  outline: ShapeOutline | null
  noteLine?: boolean
}

export interface ProjectTextLayer extends ProjectLayerBase {
  kind: 'text'
  box: TransformBox
  text: string
  style: TextStyle
  spans?: TextSpan[]
  wrap: boolean
  flow?: TextFlow
  pageNumber?: boolean
  numbering?: PageNumbering
  contents?: boolean
  noteOf?: NoteOf
  middle?: boolean
  photo?: ProjectPhoto
  styleId?: string
  along?: TextPath
  refill?: RefillInfo
}

export interface ProjectTableLayer extends ProjectLayerBase {
  kind: 'table'
  box: TransformBox
  cells: string[][]
  columnWidths: number[]
  align: TextAlign[]
  style: TextStyle
  padding: number
  background: string | null
  header: string | null
  stripes: string | null
  lines: TableLines
  rtl: boolean
  cellColors?: (string | null)[][]
  joined?: TableJoin[]
  rowHeight?: number
  place?: 'top' | 'bottom'
  refill?: RefillInfo
}

export type ProjectLayer = ProjectPixelLayer | ProjectShapeLayer | ProjectTextLayer | ProjectTableLayer

// The PNGs a layer brings along, in order: its pixels or its photo, then its hidden parts.
function pictureSizes(layer: ProjectLayer): number[] {
  const own = layer.kind === 'raster' ? (layer.whole ? [layer.bytes, layer.whole.bytes] : [layer.bytes]) : layer.kind === 'text' ? (layer.photo ? [layer.photo.bytes] : []) : layer.kind === 'table' ? [] : layer.fill.kind === 'photo' ? [layer.fill.bytes] : []
  return layer.hide ? [...own, layer.hide.bytes] : own
}

export interface ProjectManifest {
  version: number
  name: string
  width: number
  height: number
  // The page's color, or null when it's see-through. Older files had a layer for it instead.
  background: string | null
  pageGradient?: Gradient
  // A one-page design's scene, when it's a video.
  scene?: Scene
  // Pixels per inch on paper. Older files don't have it.
  ppi?: number
  // Which layer was selected, counted from the bottom; -1 when the page was picked.
  activeLayer: number
  selection: Selection | null
  // Bottom layer first.
  layers: ProjectLayer[]
  // A design with several pages has them here instead of `layers`, and `page` says which page was
  // being worked on.
  pages?: ProjectPage[]
  page?: number
  layout?: PageLayout
  guides?: Guides
  // Facing pages shown side by side.
  spreads?: boolean
  // The design's own colors and text styles. Older files don't have them.
  colors?: string[]
  textStyles?: SavedTextStyle[]
  refill?: EditorDocument['refill']
  // Fonts of your own the text uses, whose files come after the pictures, in this order.
  fonts?: ProjectFont[]
  // A video's music and voices, whose files come after the fonts, in this order, and how the words
  // heard in voices show.
  sounds?: SavedSound[]
  captions?: CaptionSettings
  // The files of video clips, which come after the sounds, in this order. Designs kept in the browser
  // leave them out (`apart`), as each file is kept there once for all of them.
  clips?: SavedClipFile[]
}

export interface ProjectFont {
  id: string
  name: string
  format: FontFormat
  hebrew: boolean
  yiddish: boolean
  bytes: number
}

const MAX_FONTS = 100

export interface ProjectPage {
  // The page's own size. Missing means the design's size (older files, and one-page designs).
  width?: number
  height?: number
  background: string | null
  // Colors fading across the page instead of one color. Older files don't have it.
  pageGradient?: Gradient
  activeLayer: number
  layers: ProjectLayer[]
  // As a scene of a video: how long it lasts and how it comes in. Missing means the usual.
  scene?: Scene
}

// Every page in a project, also for one-page files.
function manifestPages(manifest: ProjectManifest): ProjectPage[] {
  return manifest.pages ?? [{ background: manifest.background, pageGradient: manifest.pageGradient, activeLayer: manifest.activeLayer, layers: manifest.layers, ...(manifest.scene ? { scene: manifest.scene } : {}) }]
}

// A problem with the file itself, explained in plain words.
export class ProjectError extends Error {}

const DAMAGED = msg("This project file is damaged, so it can't be opened.")
const TOO_NEW =
  msg('This project was saved by a newer version of Pixel Studio. Reload this page to get the newest version, then open it again.')

export function packProject(manifest: ProjectManifest, images: Blob[]): Blob {
  const description = new TextEncoder().encode(JSON.stringify(manifest))
  const header = new Uint8Array(HEADER_BYTES)
  header.set(new TextEncoder().encode(MAGIC))
  new DataView(header.buffer).setUint32(MAGIC.length, description.length, true)
  return new Blob([header, description, ...images], { type: EXPORT_FORMATS.project.mime })
}

// The same project under another name, without reading any of its pictures.
export async function renameProject(file: Blob, name: string): Promise<Blob> {
  if (file.size < HEADER_BYTES || !(await hasMagic(file))) throw new ProjectError(t(DAMAGED))
  const length = new DataView(await file.slice(MAGIC.length, HEADER_BYTES).arrayBuffer()).getUint32(0, true)
  const manifest = JSON.parse(await file.slice(HEADER_BYTES, HEADER_BYTES + length).text()) as ProjectManifest
  return packProject({ ...manifest, name: name.slice(0, MAX_NAME_LENGTH) }, [file.slice(HEADER_BYTES + length)])
}

async function hasMagic(file: Blob): Promise<boolean> {
  const start = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer())
  return new TextDecoder().decode(start) === MAGIC
}

// True if the file is a Pixel Studio project, whatever its name.
export async function isProjectFile(file: Blob): Promise<boolean> {
  return file.size >= HEADER_BYTES && hasMagic(file)
}

// Reads the description and finds each picture's PNG, without decoding any pixels yet.
export async function unpackProject(file: Blob): Promise<{ manifest: ProjectManifest; images: Blob[]; fonts: OwnFont[]; sounds: Sound[]; clips: Map<string, Blob> }> {
  if (file.size < HEADER_BYTES || !(await hasMagic(file))) throw new ProjectError(t(DAMAGED))
  const length = new DataView(await file.slice(MAGIC.length, HEADER_BYTES).arrayBuffer()).getUint32(0, true)
  if (length > MAX_DESCRIPTION_BYTES || HEADER_BYTES + length > file.size) throw new ProjectError(t(DAMAGED))
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.slice(HEADER_BYTES, HEADER_BYTES + length).arrayBuffer()))
  } catch {
    throw new ProjectError(t(DAMAGED))
  }
  const manifest = validateManifest(parsed)
  let offset = HEADER_BYTES + length
  const images = manifestPages(manifest).flatMap((page) => page.layers).flatMap(pictureSizes).map((bytes) => {
    const image = file.slice(offset, offset + bytes, 'image/png')
    offset += bytes
    return image
  })
  const fonts = (manifest.fonts ?? []).map(({ bytes, ...font }): OwnFont => {
    const data = file.slice(offset, offset + bytes)
    offset += bytes
    return { ...font, data }
  })
  const sounds: Sound[] = []
  for (const { bytes, type, sameAs, ...sound } of manifest.sounds ?? []) {
    // Pieces cut from one sound share its file.
    if (sameAs !== undefined) {
      if (!sounds[sameAs]) throw new ProjectError(t(DAMAGED))
      sounds.push({ ...sound, data: sounds[sameAs].data })
      continue
    }
    sounds.push({ ...sound, data: file.slice(offset, offset + bytes, type) })
    offset += bytes
  }
  const clips = new Map<string, Blob>()
  for (const { id, bytes, type, apart } of manifest.clips ?? []) {
    if (apart) continue
    clips.set(id, file.slice(offset, offset + bytes, type))
    offset += bytes
  }
  if (offset > file.size) throw new ProjectError(t(DAMAGED))
  return { manifest, images, fonts, sounds, clips }
}

// The video files a kept project uses, without reading anything else in it.
export async function projectClipIds(file: Blob): Promise<string[]> {
  if (!(await isProjectFile(file))) return []
  const length = new DataView(await file.slice(MAGIC.length, HEADER_BYTES).arrayBuffer()).getUint32(0, true)
  const manifest = JSON.parse(await file.slice(HEADER_BYTES, HEADER_BYTES + length).text()) as ProjectManifest
  return (manifest.clips ?? []).map((clip) => clip.id)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWhole(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max
}

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e7
}

function isBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function damaged(): never {
  throw new ProjectError(t(DAMAGED))
}

function readBox(value: unknown): TransformBox {
  if (!isRecord(value)) damaged()
  const { cx, cy, width, height, rotation } = value
  if (!isCoordinate(cx) || !isCoordinate(cy) || !isCoordinate(width) || !isCoordinate(height) || !isBetween(rotation, -10, 10)) damaged()
  if (Math.abs(width) < 0.01 || Math.abs(height) < 0.01) damaged()
  return { cx, cy, width, height, rotation }
}

// Sliders added after the first six may be missing from older projects; they start at 0.
const FIRST_ADJUSTMENT_KEYS = new Set(['brightness', 'contrast', 'saturation', 'warmth', 'blur', 'sharpen'])
const ONE_WAY_ADJUSTMENTS = new Set<string>(ONE_WAY_KEYS)

function readAdjust(value: unknown): Adjustments | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) damaged()
  const settings = { ...NO_ADJUSTMENTS }
  for (const key of SLIDER_KEYS) {
    const v = value[key]
    if (v === undefined && !FIRST_ADJUSTMENT_KEYS.has(key)) continue
    if (!isBetween(v, ONE_WAY_ADJUSTMENTS.has(key) ? 0 : -1, 1)) damaged()
    settings[key] = v
  }
  const { colors, curve, twoColors, motionAngle, focusAt } = value
  if (twoColors !== undefined) {
    if (!Array.isArray(twoColors) || twoColors.length !== 2) damaged()
    settings.twoColors = [readColor(twoColors[0]), readColor(twoColors[1])]
  }
  if (motionAngle !== undefined) {
    if (!isBetween(motionAngle, -360, 360)) damaged()
    settings.motionAngle = motionAngle
  }
  if (focusAt !== undefined) {
    if (!isBetween(focusAt, 0, 1)) damaged()
    settings.focusAt = focusAt
  }
  if (colors !== undefined) {
    if (!isRecord(colors)) damaged()
    settings.colors = {}
    for (const range of COLOR_RANGES) {
      const change = colors[range]
      if (change === undefined) continue
      if (!isRecord(change) || !isBetween(change.hue, -1, 1) || !isBetween(change.strength, -1, 1) || !isBetween(change.light, -1, 1)) damaged()
      settings.colors[range] = { hue: change.hue, strength: change.strength, light: change.light }
    }
  }
  if (curve !== undefined) {
    if (!isRecord(curve)) damaged()
    settings.curve = {}
    for (const channel of CURVE_CHANNELS) {
      const points = curve[channel]
      if (points === undefined) continue
      if (!Array.isArray(points) || points.length > 64) damaged()
      settings.curve[channel] = points.map((point: unknown): CurvePoint => {
        if (!Array.isArray(point) || !isBetween(point[0], 0, 1) || !isBetween(point[1], 0, 1)) damaged()
        return [point[0], point[1]]
      })
    }
  }
  return tidyAdjustments(settings)
}

const MAX_EFFECT_SIZE = 100000

function readEffects(value: unknown): LayerEffects | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) damaged()
  const { shadow, glow, outline } = value
  const effects: LayerEffects = { shadow: null, glow: null, outline: null }
  if (shadow !== null && shadow !== undefined) {
    if (!isRecord(shadow) || !isBetween(shadow.opacity, 0, 1) || !isBetween(shadow.blur, 0, MAX_EFFECT_SIZE)) damaged()
    if (!isBetween(shadow.distance, 0, MAX_EFFECT_SIZE) || !isBetween(shadow.angle, -360, 360)) damaged()
    effects.shadow = { color: readColor(shadow.color), opacity: shadow.opacity, blur: shadow.blur, distance: shadow.distance, angle: shadow.angle }
  }
  if (glow !== null && glow !== undefined) {
    if (!isRecord(glow) || !isBetween(glow.opacity, 0, 1) || !isBetween(glow.size, 0, MAX_EFFECT_SIZE)) damaged()
    effects.glow = { color: readColor(glow.color), opacity: glow.opacity, size: glow.size }
  }
  if (outline !== null && outline !== undefined) {
    if (!isRecord(outline) || !isBetween(outline.width, 0, MAX_EFFECT_SIZE)) damaged()
    effects.outline = { color: readColor(outline.color), width: outline.width }
  }
  const { innerShadow, raised, colorOver } = value
  if (innerShadow !== null && innerShadow !== undefined) {
    if (!isRecord(innerShadow) || !isBetween(innerShadow.opacity, 0, 1) || !isBetween(innerShadow.blur, 0, MAX_EFFECT_SIZE)) damaged()
    if (!isBetween(innerShadow.distance, 0, MAX_EFFECT_SIZE) || !isBetween(innerShadow.angle, -360, 360)) damaged()
    effects.innerShadow = {
      color: readColor(innerShadow.color),
      opacity: innerShadow.opacity,
      blur: innerShadow.blur,
      distance: innerShadow.distance,
      angle: innerShadow.angle,
    }
  }
  if (raised !== null && raised !== undefined) {
    if (!isRecord(raised) || !isBetween(raised.size, 0, MAX_EFFECT_SIZE) || !isBetween(raised.strength, 0, 1) || !isBetween(raised.angle, -360, 360)) damaged()
    effects.raised = { color: readColor(raised.color), size: raised.size, strength: raised.strength, angle: raised.angle }
    if (raised.inward === true) effects.raised.inward = true
  }
  if (colorOver !== null && colorOver !== undefined) {
    if (!isRecord(colorOver) || !isBetween(colorOver.opacity, 0, 1) || !isBetween(colorOver.angle, -360, 360)) damaged()
    effects.colorOver = {
      color: readColor(colorOver.color),
      to: colorOver.to === null || colorOver.to === undefined ? null : readColor(colorOver.to),
      angle: colorOver.angle,
      opacity: colorOver.opacity,
    }
  }
  return hasEffects(effects) ? effects : null
}

function readBlend(value: unknown): BlendMode | undefined {
  if (value === undefined || value === 'normal') return undefined
  if (!BLEND_MODES.some((b) => b.mode === value)) damaged()
  return value as BlendMode
}

const COLOR = /^#[0-9a-f]{6}$/i
const SHAPE_TYPES: ShapeType[] = ['rectangle', 'ellipse', 'polygon', 'star', 'line', 'path']
const ARROW_LOOKS: ArrowLook[] = ['open', 'dot', 'bar']
const MAX_PATH_NODES = 100_000
// Path points are relative to the box, so they stay near -0.5 to 0.5; handles may reach further.
const PATH_REACH = 1e6

function readColor(value: unknown): string {
  if (typeof value !== 'string' || !COLOR.test(value)) damaged()
  return value
}

function readPoint(value: unknown): Point {
  if (!isRecord(value) || !isBetween(value.x, -PATH_REACH, PATH_REACH) || !isBetween(value.y, -PATH_REACH, PATH_REACH)) damaged()
  return { x: value.x, y: value.y }
}

function readPath(value: unknown): ShapePath {
  if (!isRecord(value) || !Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > MAX_PATH_NODES || typeof value.closed !== 'boolean') damaged()
  const nodes = value.nodes.map((node: unknown): PathNode => {
    if (!isRecord(node) || typeof node.smooth !== 'boolean') damaged()
    const { x, y } = readPoint(node)
    const round = node.round
    if (round !== undefined && !isBetween(round, 0, 1)) damaged()
    return { x, y, in: readPoint(node.in), out: readPoint(node.out), smooth: node.smooth, ...(round !== undefined ? { round } : {}) }
  })
  return { nodes, closed: value.closed }
}

function readGeometry(value: unknown): ShapeGeometry {
  if (!isRecord(value) || !SHAPE_TYPES.includes(value.type as ShapeType)) damaged()
  if (!isBetween(value.corners, 0, 1) || !isWhole(value.sides, 3, 64) || typeof value.arrow !== 'boolean') damaged()
  const geometry: ShapeGeometry = { type: value.type as ShapeType, corners: value.corners, sides: value.sides, arrow: value.arrow }
  for (const key of ['round', 'inner', 'slice', 'hole'] as const) {
    const amount = value[key]
    if (amount === undefined) continue
    if (!isBetween(amount, 0, 1)) damaged()
    geometry[key] = amount
  }
  if (value.arrowStart === true) geometry.arrowStart = true
  if (value.arrowLook !== undefined) {
    if (!ARROW_LOOKS.includes(value.arrowLook as ArrowLook)) damaged()
    geometry.arrowLook = value.arrowLook as ArrowLook
  }
  if (value.arrowSize !== undefined) {
    if (!isBetween(value.arrowSize, 0.1, 10)) damaged()
    geometry.arrowSize = value.arrowSize
  }
  if (geometry.type === 'path') geometry.path = readPath(value.path)
  if (geometry.type === 'path' && value.parts !== undefined) {
    if (!Array.isArray(value.parts) || value.parts.length > MAX_PATH_NODES) damaged()
    geometry.parts = value.parts.map(readPath)
  }
  if (value.warp !== undefined && value.warp !== null) {
    const warp = value.warp
    if (!isRecord(warp) || !WARP_KINDS.includes(warp.kind as WarpKind) || !isBetween(warp.amount, -1, 1)) damaged()
    geometry.warp = { kind: warp.kind as WarpKind, amount: warp.amount }
  }
  return geometry
}

function readGradient(value: unknown): Gradient {
  if (!isRecord(value) || (value.type !== 'linear' && value.type !== 'radial') || !isBetween(value.angle, -3600, 3600)) damaged()
  if (!Array.isArray(value.stops) || value.stops.length < 2 || value.stops.length > 64) damaged()
  const stops = value.stops.map((stop: unknown): GradientStop => {
    if (!isRecord(stop) || !isBetween(stop.at, 0, 1) || !isBetween(stop.opacity, 0, 1)) damaged()
    return { at: stop.at, color: readColor(stop.color), opacity: stop.opacity }
  })
  return { type: value.type, angle: value.angle, stops }
}

function readPhoto(value: unknown): ProjectPhoto {
  if (
    !isRecord(value) ||
    !isBetween(value.zoom, 1, 20) ||
    !isBetween(value.x, -1, 1) ||
    !isBetween(value.y, -1, 1) ||
    !isWhole(value.width, 1, MAX_LAYER_SIDE) ||
    !isWhole(value.height, 1, MAX_LAYER_SIDE) ||
    !isWhole(value.bytes, 1, Number.MAX_SAFE_INTEGER)
  ) {
    damaged()
  }
  return { zoom: value.zoom, x: value.x, y: value.y, width: value.width, height: value.height, bytes: value.bytes }
}

function readHide(value: unknown): ProjectLayerBase['hide'] {
  if (!isRecord(value) || !isRecord(value.rect)) damaged()
  const { x, y, width, height } = value.rect
  if (!isBetween(x, -1000, 1000) || !isBetween(y, -1000, 1000) || !isBetween(width, 1e-6, 1000) || !isBetween(height, 1e-6, 1000)) damaged()
  if (!isWhole(value.width, 1, MAX_LAYER_SIDE) || !isWhole(value.height, 1, MAX_LAYER_SIDE) || !isWhole(value.bytes, 1, Number.MAX_SAFE_INTEGER)) damaged()
  return { rect: { x, y, width, height }, width: value.width, height: value.height, bytes: value.bytes }
}

function readPattern(value: unknown): Pattern {
  if (!isRecord(value) || !PATTERN_KINDS.includes(value.kind as PatternKind) || !isBetween(value.size, 0.1, 1e6) || !isBetween(value.angle, -360, 360)) damaged()
  return { kind: value.kind as PatternKind, color: readColor(value.color), background: value.background === null ? null : readColor(value.background), size: value.size, angle: value.angle }
}

function readFill(value: unknown): ProjectFill {
  if (!isRecord(value)) damaged()
  if (value.kind === 'none') return { kind: 'none' }
  if (value.kind === 'color') return { kind: 'color', color: readColor(value.color) }
  if (value.kind === 'gradient') return { kind: 'gradient', gradient: readGradient(value.gradient) }
  if (value.kind === 'pattern') return { kind: 'pattern', pattern: readPattern(value.pattern) }
  if (
    value.kind !== 'photo' ||
    !isBetween(value.zoom, 1, 20) ||
    !isBetween(value.x, -1, 1) ||
    !isBetween(value.y, -1, 1) ||
    !isWhole(value.width, 1, MAX_LAYER_SIDE) ||
    !isWhole(value.height, 1, MAX_LAYER_SIDE) ||
    !isWhole(value.bytes, 1, Number.MAX_SAFE_INTEGER)
  ) {
    damaged()
  }
  return { kind: 'photo', zoom: value.zoom, x: value.x, y: value.y, width: value.width, height: value.height, bytes: value.bytes }
}

function readOutline(value: unknown): ShapeOutline | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value) || !isBetween(value.width, 0, 10000)) damaged()
  if (value.dash !== undefined && value.dash !== 'dashed' && value.dash !== 'dotted' && value.dash !== 'solid') damaged()
  const outline: ShapeOutline = { color: readColor(value.color), width: value.width }
  if (value.dash === 'dashed' || value.dash === 'dotted') outline.dash = value.dash
  const oneOf = <T extends string>(v: unknown, kinds: T[]): T | undefined => {
    if (v === undefined) return undefined
    if (!kinds.includes(v as T)) damaged()
    return v as T
  }
  const ends = oneOf(value.ends, ['round', 'flat', 'square'])
  if (ends) outline.ends = ends
  const corners = oneOf(value.corners, ['round', 'sharp', 'cut'])
  if (corners) outline.corners = corners
  const place = oneOf(value.place, ['middle', 'inside', 'outside'])
  if (place && place !== 'middle') outline.place = place
  if (value.gradient !== undefined) outline.gradient = readGradient(value.gradient)
  const thickThin = oneOf(value.thickThin, ['pointed', 'grow', 'shrink', 'hand'])
  if (thickThin) outline.thickThin = thickThin
  if (value.widths !== undefined) {
    if (!Array.isArray(value.widths) || value.widths.length > 512 || !value.widths.every((v) => isBetween(v, 0, 1))) damaged()
    outline.widths = value.widths as number[]
  }
  return outline
}

const TEXT_ALIGNS: TextAlign[] = ['auto', 'left', 'center', 'right', 'justify']
const TEXT_DIRECTIONS: TextDirection[] = ['auto', 'rtl', 'ltr']
const LIST_KINDS: ListKind[] = ['bullet', 'number', 'letter']
const MAX_TEXT_LENGTH = 1_000_000

function readFlow(value: unknown): TextFlow {
  if (!value || typeof value !== 'object') damaged()
  const flow = value as Record<string, unknown>
  const whole = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max
  if (typeof flow.story !== 'string' || flow.story.length > 100 || typeof flow.full !== 'string' || flow.full.length > MAX_TEXT_LENGTH) damaged()
  const full = flow.full as string
  if (!whole(flow.index, MAX_LAYERS) || !whole(flow.start, full.length) || !whole(flow.end, full.length) || (flow.start as number) > (flow.end as number)) damaged()
  if (typeof flow.height !== 'number' || !Number.isFinite(flow.height) || flow.height <= 0) damaged()
  return { story: flow.story as string, index: flow.index as number, full, start: flow.start as number, end: flow.end as number, height: flow.height as number }
}

const isLevel = (value: unknown): value is number => Number.isInteger(value) && isBetween(value, 0, MAX_LEVEL)

function readTextStyle(value: unknown): TextStyle {
  if (!isRecord(value)) damaged()
  const { font, size, weight, italic, color, align, direction, letterSpacing, lineHeight, paragraphSpace, firstLine, stepIn, dropCap, gradient, list, level, countOn, bend, underline, strike, highlight, smallCaps, tabLeader, hyphenate } = value
  if (typeof font !== 'string' || font.length === 0 || font.length > 100) damaged()
  if (!isBetween(size, 0.1, 100000) || !isBetween(weight, 1, 1000) || typeof italic !== 'boolean') damaged()
  if (!TEXT_ALIGNS.includes(align as TextAlign) || !TEXT_DIRECTIONS.includes(direction as TextDirection)) damaged()
  if (!isBetween(letterSpacing, -1, 5) || !isBetween(lineHeight, 0.3, 10)) damaged()
  if (list !== undefined && list !== null && !LIST_KINDS.includes(list as ListKind)) damaged()
  if ((level !== undefined && !isLevel(level)) || (countOn !== undefined && typeof countOn !== 'boolean')) damaged()
  if (bend !== undefined && !isBetween(bend, -1, 1)) damaged()
  if (paragraphSpace !== undefined && !isBetween(paragraphSpace, 0, 10)) damaged()
  if ((firstLine !== undefined && !isBetween(firstLine, -20, 20)) || (stepIn !== undefined && !isBetween(stepIn, 0, 50))) damaged()
  if (dropCap !== undefined && !isBetween(dropCap, 0, 10)) damaged()
  if ((underline !== undefined && typeof underline !== 'boolean') || (strike !== undefined && typeof strike !== 'boolean')) damaged()
  if ((smallCaps !== undefined && typeof smallCaps !== 'boolean') || (hyphenate !== undefined && typeof hyphenate !== 'boolean')) damaged()
  if (tabLeader !== undefined && tabLeader !== null && tabLeader !== 'dots' && tabLeader !== 'line') damaged()
  return {
    font,
    size,
    weight,
    italic,
    color: readColor(color),
    align: align as TextAlign,
    direction: direction as TextDirection,
    letterSpacing,
    lineHeight,
    ...(paragraphSpace ? { paragraphSpace: paragraphSpace as number } : {}),
    ...(firstLine ? { firstLine: firstLine as number } : {}),
    ...(stepIn ? { stepIn: stepIn as number } : {}),
    ...(dropCap ? { dropCap: dropCap as number } : {}),
    ...(gradient === undefined || gradient === null ? {} : { gradient: readGradient(gradient) }),
    ...(list ? { list: list as ListKind } : {}),
    ...(level ? { level: level as number } : {}),
    ...(countOn ? { countOn: true } : {}),
    ...(bend ? { bend: bend as number } : {}),
    ...(underline ? { underline: true } : {}),
    ...(strike ? { strike: true } : {}),
    ...(highlight === undefined || highlight === null ? {} : { highlight: readColor(highlight) }),
    ...(smallCaps ? { smallCaps: true } : {}),
    ...(tabLeader ? { tabLeader: tabLeader as TabLeader } : {}),
    ...(hyphenate ? { hyphenate: true } : {}),
  }
}

const MAX_TABLE_SIDE = 1000

// Cells with a color of their own, and cells joined into one.
function readCellExtras({ cellColors, joined }: Record<string, unknown>, rows: number, columns: number): Pick<TableLayer, 'cellColors' | 'joined'> {
  const extras: Pick<TableLayer, 'cellColors' | 'joined'> = {}
  if (cellColors !== undefined) {
    if (!Array.isArray(cellColors) || cellColors.length !== rows || !cellColors.every((row) => Array.isArray(row) && row.length === columns)) damaged()
    extras.cellColors = cellColors.map((row: unknown[]) => row.map((color) => (color === null ? null : readColor(color))))
  }
  if (joined !== undefined) {
    if (!Array.isArray(joined)) damaged()
    const taken = new Set<string>()
    extras.joined = joined.map((join): TableJoin => {
      if (!isRecord(join)) damaged()
      const { row, column, rows: down, columns: across } = join
      const whole = (n: unknown, least: number, most: number): n is number => Number.isInteger(n) && isBetween(n, least, most)
      if (!whole(row, 0, rows - 1) || !whole(column, 0, columns - 1) || !whole(down, 1, rows - row) || !whole(across, 1, columns - column)) damaged()
      for (let r = row; r < row + down; r++) {
        for (let c = column; c < column + across; c++) {
          // Two joined cells can't lie over each other.
          if (taken.has(`${r}:${c}`)) damaged()
          taken.add(`${r}:${c}`)
        }
      }
      return { row, column, rows: down, columns: across }
    })
  }
  return extras
}

function readTable(layer: Record<string, unknown>, base: ProjectLayerBase): ProjectTableLayer {
  const { cells, columnWidths, align, padding, background, header, stripes, lines, rtl } = layer
  if (!Array.isArray(columnWidths) || columnWidths.length < 1 || columnWidths.length > MAX_TABLE_SIDE || !columnWidths.every((w) => isBetween(w, 0.1, 1e6))) damaged()
  const columns = columnWidths.length
  if (!Array.isArray(cells) || cells.length < 1 || cells.length > MAX_TABLE_SIDE) damaged()
  let length = 0
  for (const row of cells) {
    if (!Array.isArray(row) || row.length !== columns || !row.every((cell) => typeof cell === 'string')) damaged()
    length += row.reduce((sum: number, cell: string) => sum + cell.length, 0)
  }
  if (length > MAX_TEXT_LENGTH) damaged()
  if (!Array.isArray(align) || align.length !== columns || !align.every((a) => TEXT_ALIGNS.includes(a as TextAlign))) damaged()
  if (!isBetween(padding, 0, 1e5) || typeof rtl !== 'boolean') damaged()
  const rowHeight = layer.rowHeight === undefined ? undefined : isBetween(layer.rowHeight, 0, 1e5) ? layer.rowHeight : damaged()
  const place = layer.place === undefined ? undefined : layer.place === 'top' || layer.place === 'bottom' ? layer.place : damaged()
  if (!isRecord(lines) || (lines.kind !== 'all' && lines.kind !== 'rows' && lines.kind !== 'none') || !isBetween(lines.width, 0, 1e4)) damaged()
  const color = (value: unknown) => (value === null || value === undefined ? null : readColor(value))
  const style = readTextStyle(layer.style)
  return {
    ...base,
    kind: 'table',
    box: readBox(layer.box),
    cells: cells as string[][],
    columnWidths: columnWidths as number[],
    align: align as TextAlign[],
    // Cells are plain words: no list points or fading colors.
    style: { ...style, list: null, gradient: null },
    padding,
    background: color(background),
    header: color(header),
    stripes: color(stripes),
    lines: { kind: lines.kind, color: readColor(lines.color), width: lines.width },
    rtl,
    ...readCellExtras(layer, cells.length, columns),
    ...(rowHeight ? { rowHeight } : {}),
    ...(place ? { place } : {}),
    ...(layer.refill === undefined ? {} : { refill: readRefill(layer.refill, style) }),
  }
}

function readTextPath(value: unknown): TextPath {
  if (!isRecord(value) || !isBetween(value.at, 0, 1) || typeof value.flip !== 'boolean') damaged()
  return { path: readPath(value.path), at: value.at, flip: value.flip }
}

// Words with their own look. Spans that reach past the text are cut to fit it.
function readSpans(value: unknown, base: TextStyle, length: number): TextSpan[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > MAX_TEXT_LENGTH) damaged()
  const spans = value.map((span): TextSpan => {
    if (!isRecord(span) || !Number.isInteger(span.start) || !Number.isInteger(span.end) || !isRecord(span.style)) damaged()
    const { font, weight, italic, color, underline, strike, highlight, raise, letterSpacing, smallCaps, scale, align, firstLine, stepIn, list, level, countOn, note } = span.style
    const style: SpanStyle = {}
    for (const [key, flag] of [['underline', underline], ['strike', strike], ['smallCaps', smallCaps], ['countOn', countOn]] as const) {
      if (flag === undefined) continue
      if (typeof flag !== 'boolean') damaged()
      style[key] = flag
    }
    if (raise !== undefined && raise !== null) {
      if (raise !== 'up' && raise !== 'down') damaged()
      style.raise = raise
    }
    if (note !== undefined) {
      if (typeof note !== 'string' || !note || note.length > 100) damaged()
      style.note = note
    }
    if (font !== undefined) {
      if (typeof font !== 'string' || font.length === 0 || font.length > 100) damaged()
      style.font = font
    }
    if (weight !== undefined) {
      if (!isBetween(weight, 1, 1000)) damaged()
      style.weight = weight
    }
    if (italic !== undefined) {
      if (typeof italic !== 'boolean') damaged()
      style.italic = italic
    }
    if (color !== undefined) style.color = readColor(color)
    if (highlight !== undefined) style.highlight = highlight === null ? null : readColor(highlight)
    if (letterSpacing !== undefined) {
      if (!isBetween(letterSpacing, -1, 5)) damaged()
      style.letterSpacing = letterSpacing
    }
    if (scale !== undefined) {
      if (!isBetween(scale, 0.001, 1000)) damaged()
      style.scale = scale
    }
    if (align !== undefined) {
      if (!TEXT_ALIGNS.includes(align as TextStyle['align'])) damaged()
      style.align = align as TextStyle['align']
    }
    if (firstLine !== undefined) {
      if (!isBetween(firstLine, -20, 20)) damaged()
      style.firstLine = firstLine
    }
    if (stepIn !== undefined) {
      if (!isBetween(stepIn, 0, 50)) damaged()
      style.stepIn = stepIn
    }
    if (list !== undefined) {
      if (list !== null && !LIST_KINDS.includes(list as ListKind)) damaged()
      style.list = list as ListKind | null
    }
    if (level !== undefined) {
      if (!isLevel(level)) damaged()
      style.level = level
    }
    return { start: span.start as number, end: span.end as number, style }
  })
  return tidySpans(spans, base, length)
}

// Which number a note at the bottom of the page belongs to, and how the notes count.
function readNoteOf(value: unknown): NoteOf {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id || value.id.length > 100) damaged()
  return { id: value.id, ...(value.letters === true ? { letters: true } : {}), ...(value.noLine === true ? { noLine: true } : {}) }
}

// Looks of words from the clipboard, checked the same way; it throws when they aren't right.
export function checkSpans(value: unknown, base: TextStyle, length: number): TextSpan[] {
  return readSpans(value, base, length) ?? []
}

function readGroup(group: unknown): { group?: LayerGroup } {
  if (group === undefined) return {}
  if (!isRecord(group) || typeof group.id !== 'string' || group.id.length > MAX_NAME_LENGTH || typeof group.name !== 'string') damaged()
  return { group: { id: group.id, name: group.name.slice(0, MAX_NAME_LENGTH), ...(group.made === undefined ? {} : { made: readMade(group.made) }) } }
}

function readWords(value: unknown, most: number): string[] {
  if (!Array.isArray(value) || value.length > most || !value.every((v) => typeof v === 'string' && v.length <= MAX_MADE_WORDS)) damaged()
  return value as string[]
}

// The colors of single bars, by "set:row".
function readOwnColors(value: unknown): Record<string, string> {
  if (!isRecord(value)) damaged()
  const own = Object.entries(value)
  if (own.length > MAX_CHART_ROWS * MAX_CHART_COLUMNS || own.some(([key]) => !/^\d+:\d+$/.test(key))) damaged()
  return Object.fromEntries(own.map(([key, color]) => [key, readColor(color)]))
}

// What a chart or code was made from.
function readMade(value: unknown): Made {
  if (!isRecord(value) || !isRecord(value.from) || !isRecord(value.frame)) damaged()
  const { from, frame } = value
  if (!isBetween(frame.x, -1000, 1000) || !isBetween(frame.y, -1000, 1000) || !isBetween(frame.width, 0, 1000) || !isBetween(frame.height, 0, 1000)) damaged()
  const place = { x: frame.x, y: frame.y, width: frame.width, height: frame.height }
  if (from.kind === 'code') {
    if ((from.code !== 'qr' && from.code !== 'bars') || typeof from.text !== 'string' || from.text.length > MAX_MADE_WORDS) damaged()
    return { from: { kind: 'code', code: from.code, text: from.text }, frame: place }
  }
  const { chart } = from
  if (from.kind !== 'chart' || !isRecord(chart) || !CHART_TYPES.includes(chart.type as ChartType) || typeof chart.numbers !== 'boolean' || typeof chart.scale !== 'boolean') damaged()
  if (!Array.isArray(chart.cells) || chart.cells.length > MAX_CHART_ROWS) damaged()
  return {
    from: {
      kind: 'chart',
      chart: {
        type: chart.type as ChartType,
        cells: chart.cells.map((row) => readWords(row, MAX_CHART_COLUMNS + 1)),
        titles: readWords(chart.titles, MAX_CHART_COLUMNS),
        numbers: chart.numbers,
        scale: chart.scale,
        ...(chart.colors === undefined ? {} : { colors: readWords(chart.colors, MAX_CHART_ROWS).map(readColor) }),
        ...(chart.own === undefined ? {} : { own: readOwnColors(chart.own) }),
      },
    },
    frame: place,
  }
}

// Checks one layer's description. Settings missing from version 1 files get their defaults.
function readLayer(layer: unknown): ProjectLayer {
  if (!isRecord(layer) || typeof layer.name !== 'string' || typeof layer.visible !== 'boolean' || !isBetween(layer.opacity, 0, 1)) damaged()
  if (layer.locked !== undefined && typeof layer.locked !== 'boolean') damaged()
  const base: ProjectLayerBase = {
    name: layer.name.slice(0, MAX_NAME_LENGTH),
    visible: layer.visible,
    opacity: layer.opacity,
    locked: layer.locked === true,
    adjust: readAdjust(layer.adjust),
    ...readGroup(layer.group),
  }
  const effects = readEffects(layer.effects)
  if (effects) base.effects = effects
  const blend = readBlend(layer.blend)
  if (blend) base.blend = blend
  if (layer.everyPage !== undefined) {
    if (typeof layer.everyPage !== 'string' || !layer.everyPage || layer.everyPage.length > 100) damaged()
    base.everyPage = layer.everyPage
  }
  if (layer.linked !== undefined) {
    if (typeof layer.linked !== 'string' || !layer.linked || layer.linked.length > 100) damaged()
    base.linked = layer.linked
  }
  if (layer.link !== undefined) {
    if (typeof layer.link !== 'string' || layer.link.length > 2000) damaged()
    if (layer.link) base.link = layer.link
  }
  if (layer.motion !== undefined) {
    const motion = readMotion(layer.motion)
    if (!motion) damaged()
    base.motion = motion
  }
  if (layer.hide !== undefined && layer.hide !== null) base.hide = readHide(layer.hide)
  if (layer.textWrap !== undefined && layer.textWrap !== null) {
    const wrap = layer.textWrap
    if (!isRecord(wrap) || (wrap.mode !== 'shape' && wrap.mode !== 'box' && wrap.mode !== 'jump') || !isBetween(wrap.gap, 0, 1e6)) damaged()
    base.textWrap = { mode: wrap.mode, gap: wrap.gap as number }
  }
  if (layer.kind === 'shape') {
    return { ...base, kind: 'shape', box: readBox(layer.box), geometry: readGeometry(layer.geometry), fill: readFill(layer.fill), outline: readOutline(layer.outline), ...(layer.noteLine === true ? { noteLine: true } : {}) }
  }
  if (layer.kind === 'table') return readTable(layer, base)
  if (layer.kind === 'text') {
    if (typeof layer.text !== 'string' || layer.text.length > MAX_TEXT_LENGTH || typeof layer.wrap !== 'boolean') damaged()
    const style = readTextStyle(layer.style)
    const spans = readSpans(layer.spans, style, layer.text.length)
    const text: ProjectTextLayer = { ...base, kind: 'text', box: readBox(layer.box), text: layer.text, style, ...(spans ? { spans } : {}), wrap: layer.wrap }
    if (layer.flow !== undefined) text.flow = readFlow(layer.flow)
    if (layer.along !== undefined) text.along = readTextPath(layer.along)
    if (layer.middle !== undefined) {
      if (layer.middle !== true) damaged()
      text.middle = true
    }
    if (layer.noteOf !== undefined) text.noteOf = readNoteOf(layer.noteOf)
    if (layer.contents !== undefined) {
      if (layer.contents !== true) damaged()
      text.contents = true
    }
    if (layer.pageNumber !== undefined) {
      if (layer.pageNumber !== true) damaged()
      text.pageNumber = true
      if (layer.numbering !== undefined) text.numbering = readNumbering(layer.numbering)
    }
    if (layer.photo !== undefined) text.photo = readPhoto(layer.photo)
    if (layer.styleId !== undefined) {
      if (typeof layer.styleId !== 'string' || !layer.styleId || layer.styleId.length > 100) damaged()
      text.styleId = layer.styleId
    }
    if (layer.refill !== undefined) text.refill = readRefill(layer.refill, style)
    return text
  }
  if (
    layer.kind !== 'raster' ||
    !isWhole(layer.x, -1e7, 1e7) ||
    !isWhole(layer.y, -1e7, 1e7) ||
    !isWhole(layer.width, 1, MAX_LAYER_SIDE) ||
    !isWhole(layer.height, 1, MAX_LAYER_SIDE) ||
    !isWhole(layer.bytes, 1, Number.MAX_SAFE_INTEGER)
  ) {
    damaged()
  }
  const box = layer.box === null || layer.box === undefined ? null : readBox(layer.box)
  const character = layer.character === undefined ? undefined : (readCharacter(layer.character) ?? damaged())
  if (layer.round !== undefined && (!box || !isBetween(layer.round, 0, 1))) damaged()
  const round = layer.round as number | undefined
  const whole = layer.whole === undefined ? undefined : readWhole(layer.whole, layer.width, layer.height)
  const clip = layer.clip === undefined ? undefined : (readClip(layer.clip) ?? damaged())
  return { ...base, kind: 'raster', x: layer.x, y: layer.y, width: layer.width, height: layer.height, box, bytes: layer.bytes, ...(character ? { character } : {}), ...(round ? { round } : {}), ...(whole ? { whole } : {}), ...(clip ? { clip } : {}) }
}

function readNumbering(value: unknown): PageNumbering {
  if (!isRecord(value)) damaged()
  const numbering: PageNumbering = {}
  if (value.count !== undefined) {
    if (value.count !== 'letters' && value.count !== 'roman') damaged()
    numbering.count = value.count
  }
  if (value.start !== undefined) {
    if (!isWhole(value.start, 0, 9999)) damaged()
    numbering.start = value.start
  }
  if (value.skipFirst === true) numbering.skipFirst = true
  if (value.total === true) numbering.total = true
  if (value.before !== undefined) {
    if (typeof value.before !== 'string' || value.before.length > 100) damaged()
    numbering.before = value.before
  }
  return numbering
}

function readWhole(value: unknown, width: number, height: number): ProjectPixelLayer['whole'] {
  if (!isRecord(value) || !isWhole(value.width, 1, MAX_LAYER_SIDE) || !isWhole(value.height, 1, MAX_LAYER_SIDE) || !isWhole(value.bytes, 1, Number.MAX_SAFE_INTEGER)) damaged()
  if (!isWhole(value.x, 0, value.width - width) || !isWhole(value.y, 0, value.height - height)) damaged()
  return { x: value.x, y: value.y, width: value.width, height: value.height, bytes: value.bytes }
}

function picturePixels(layer: ProjectLayer): number {
  const hidden = layer.hide ? layer.hide.width * layer.hide.height : 0
  if (layer.kind === 'raster') return layer.width * layer.height + (layer.whole ? layer.whole.width * layer.whole.height : 0) + hidden
  if (layer.kind === 'text') return (layer.photo ? layer.photo.width * layer.photo.height : 0) + hidden
  if (layer.kind === 'table') return hidden
  return (layer.fill.kind === 'photo' ? layer.fill.width * layer.fill.height : 0) + hidden
}

function readSelection(value: unknown): Selection | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value) || !Array.isArray(value.ops)) throw new ProjectError(t(DAMAGED))
  const ops = value.ops.map((op): SelectionOp => {
    if (isRecord(op) && op.kind === 'invert') return { kind: 'invert' }
    if (isRecord(op) && (op.kind === 'grow' || op.kind === 'soften')) {
      if (!isBetween(op.by, -MAX_EDGE_CHANGE, MAX_EDGE_CHANGE)) throw new ProjectError(t(DAMAGED))
      return { kind: op.kind, by: op.by as number }
    }
    if (!isRecord(op) || op.kind !== 'polygon' || typeof op.subtract !== 'boolean' || !Array.isArray(op.points)) {
      throw new ProjectError(t(DAMAGED))
    }
    const points = op.points.map((p) => {
      if (!isRecord(p) || !isCoordinate(p.x) || !isCoordinate(p.y)) throw new ProjectError(t(DAMAGED))
      return { x: p.x, y: p.y }
    })
    return { kind: 'polygon', subtract: op.subtract, points }
  })
  return ops.length > 0 ? { ops } : null
}

// A story's words are the same on every box, so a file has them once, on the first of its boxes.
export function storiesOnce(pages: ProjectPage[]): ProjectPage[] {
  const seen = new Set<string>()
  return pages.map((page) => ({
    ...page,
    layers: page.layers.map((layer) => {
      if (layer.kind !== 'text' || !layer.flow) return layer
      const { looks: _, count: ___, ...flow } = layer.flow
      if (!seen.has(flow.story)) {
        seen.add(flow.story)
        return { ...layer, flow }
      }
      const { full: __, ...rest } = flow
      return { ...layer, flow: rest as TextFlow }
    }),
  }))
}

// Gives every box the words of its story again. Boxes with no story to be found are left as they
// are, and turned away as damaged later.
function withStories(value: Record<string, unknown>): Record<string, unknown> {
  const words = new Map<string, string>()
  const fill = (page: unknown): unknown => {
    if (!isRecord(page) || !Array.isArray(page.layers)) return page
    const layers = page.layers.map((layer: unknown) => {
      if (!isRecord(layer) || !isRecord(layer.flow) || typeof layer.flow.story !== 'string') return layer
      const { story, full } = layer.flow
      if (typeof full === 'string') words.set(story, full)
      return full === undefined && words.has(story) ? { ...layer, flow: { ...layer.flow, full: words.get(story) } } : layer
    })
    return { ...page, layers }
  }
  const main = fill(value) as Record<string, unknown>
  return Array.isArray(value.pages) ? { ...main, pages: value.pages.map(fill) } : main
}

// Checks everything in a project's description, so a damaged or made-up file can't break the editor.
export function validateManifest(value: unknown): ProjectManifest {
  if (!isRecord(value) || !Number.isInteger(value.version) || (value.version as number) < 1) damaged()
  if ((value.version as number) > PROJECT_VERSION) throw new ProjectError(t(TOO_NEW))
  value = withStories(value)
  if (!isRecord(value)) damaged()
  const { name, width, height, ppi } = value
  if (ppi !== undefined && !isBetween(ppi, 1, MAX_PPI)) damaged()
  if (typeof name !== 'string' || typeof width !== 'number' || typeof height !== 'number' || validateDocumentSize(width, height)) damaged()
  const main = readPage(value)
  let pages: ProjectPage[] | undefined
  let page: number | undefined
  if (value.pages !== undefined) {
    if (!Array.isArray(value.pages) || value.pages.length < 1 || value.pages.length > MAX_PAGES) damaged()
    pages = value.pages.map((p) => (isRecord(p) ? readPage(p) : damaged()))
    if (!isWhole(value.page, 0, pages.length - 1)) damaged()
    page = value.page
  }
  const all = pages ?? [main]
  if (all.reduce((sum, p) => sum + p.layers.length, 0) > MAX_LAYERS) damaged()
  const totalPixels = all.flatMap((p) => p.layers).reduce((sum, layer) => sum + picturePixels(layer), 0)
  if (totalPixels > MAX_TOTAL_PIXELS) throw new ProjectError(t('This project is too big for Pixel Studio to open.'))
  return {
    version: value.version as number,
    name: name.slice(0, MAX_NAME_LENGTH),
    width,
    height,
    ...main,
    ...(ppi === undefined ? {} : { ppi }),
    selection: readSelection(value.selection),
    ...(pages ? { pages, page } : {}),
    ...(value.layout === undefined ? {} : { layout: readLayout(value.layout) }),
    ...(value.guides === undefined ? {} : { guides: readGuides(value.guides) }),
    ...(value.spreads === true ? { spreads: true } : {}),
    ...(value.colors === undefined ? {} : { colors: readColors(value.colors) }),
    ...(value.textStyles === undefined ? {} : { textStyles: readTextStyles(value.textStyles) }),
    ...(isRecord(value.refill) ? { refill: { ...(value.refill.pages === true ? { pages: true as const } : {}), ...(value.refill.filled === true ? { filled: true as const } : {}) } } : {}),
    ...(value.fonts === undefined ? {} : { fonts: readFonts(value.fonts) }),
    ...(value.sounds === undefined ? {} : { sounds: readSounds(value.sounds) }),
    ...(value.captions === undefined ? {} : { captions: readCaptions(value.captions) ?? damaged() }),
    ...(value.clips === undefined ? {} : { clips: readClipFiles(value.clips) }),
  }
}

// What "Fill in the words" remembers about a text. Older files, and older versions, do without it.
function readRefill(value: unknown, style: TextStyle): RefillInfo {
  if (!isRecord(value)) damaged()
  const { keep, size, fitted, heading, sample } = value
  const sized = isBetween(size, 0.1, 100000) && isBetween(fitted, 0.1, 100000)
  const look = heading === undefined ? undefined : readSpans([{ start: 0, end: 1, style: heading }], style, 1)?.[0]?.style
  return { ...(keep === true ? { keep: true } : {}), ...(sized ? { size: size as number, fitted: fitted as number } : {}), ...(look ? { heading: look } : {}), ...(typeof sample === 'string' && sample.length > 0 && sample.length <= 1000 ? { sample } : {}) }
}

function readClipFiles(value: unknown): SavedClipFile[] {
  if (!Array.isArray(value) || value.length > MAX_LAYERS) damaged()
  return value.map((clip) => readClipFile(clip) ?? damaged())
}

function readSounds(value: unknown): SavedSound[] {
  if (!Array.isArray(value) || value.length > MAX_SOUNDS) damaged()
  return value.map((sound) => readSound(sound) ?? damaged())
}

function readColors(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_DESIGN_COLORS) damaged()
  return value.map(readColor)
}

function readTextStyles(value: unknown): SavedTextStyle[] {
  if (!Array.isArray(value) || value.length > MAX_TEXT_STYLES) damaged()
  return value.map((saved): SavedTextStyle => {
    if (!isRecord(saved) || typeof saved.id !== 'string' || !saved.id || saved.id.length > 100 || typeof saved.name !== 'string') damaged()
    return { id: saved.id, name: saved.name.slice(0, MAX_NAME_LENGTH), style: readTextStyle(saved.style) }
  })
}

function readFonts(value: unknown): ProjectFont[] {
  if (!Array.isArray(value) || value.length > MAX_FONTS) damaged()
  return value.map((font): ProjectFont => {
    if (!isRecord(font) || typeof font.id !== 'string' || !OWN_FONT_ID.test(font.id) || typeof font.name !== 'string') damaged()
    if (!FONT_FORMATS.includes(font.format as FontFormat) || typeof font.hebrew !== 'boolean' || typeof font.yiddish !== 'boolean' || !isWhole(font.bytes, 1, MAX_FONT_BYTES)) damaged()
    return { id: font.id, name: font.name.slice(0, MAX_NAME_LENGTH), format: font.format as FontFormat, hebrew: font.hebrew, yiddish: font.yiddish, bytes: font.bytes }
  })
}

function readLayout(value: unknown): PageLayout {
  if (!isRecord(value) || !isBetween(value.margin, 0, 100_000) || !isWhole(value.columns, 1, 24) || !isBetween(value.gap, 0, 100_000)) damaged()
  return { margin: value.margin as number, columns: value.columns as number, gap: value.gap as number }
}

function readGuides(value: unknown): Guides {
  const read = (list: unknown) => (Array.isArray(list) && list.length <= MAX_GUIDES && list.every((at) => isBetween(at, -100_000, 100_000)) ? (list as number[]) : damaged())
  if (!isRecord(value)) damaged()
  return { x: read(value.x), y: read(value.y) }
}

function readPage(value: Record<string, unknown>): ProjectPage {
  const { activeLayer, layers, background, pageGradient, width, height, scene } = value
  if (!Array.isArray(layers) || layers.length > MAX_LAYERS) damaged()
  const sized = width !== undefined || height !== undefined
  if (sized && (typeof width !== 'number' || typeof height !== 'number' || validateDocumentSize(width, height))) damaged()
  const checked = layers.map(readLayer)
  if (!isWhole(activeLayer, -1, checked.length - 1)) damaged()
  const color = background === undefined || background === null ? null : readColor(background)
  const read = scene === undefined ? undefined : (readScene(scene) ?? damaged())
  return { ...(sized ? { width: width as number, height: height as number } : {}), background: color, ...(color && pageGradient !== undefined ? { pageGradient: readGradient(pageGradient) } : {}), activeLayer, layers: checked, ...(read ? { scene: read } : {}) }
}

// Encoding a big picture takes a moment, so each PNG is kept until its pixels change.
const encoded = new WeakMap<HTMLCanvasElement, { version: number; png: Blob }>()

function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const version = pixelVersion(canvas)
  const cached = encoded.get(canvas)
  if (cached && cached.version === version) return Promise.resolve(cached.png)
  return new Promise((resolve, reject) => {
    // The browser copies the pixels right away, so painting while it encodes is fine.
    canvas.toBlob((png) => {
      if (!png) {
        reject(new Error(t('Saving failed. A layer may be too large for this browser.')))
        return
      }
      encoded.set(canvas, { version, png })
      resolve(png)
    }, 'image/png')
  })
}

// The pictures a layer brings along: its pixels, or the photo inside a shape or text, then its
// hidden parts.
function layerPictures(layer: Layer): HTMLCanvasElement[] {
  const whole = layer.kind === 'raster' && wholePhoto(layer)
  const own = layer.kind === 'raster' ? (whole ? [layer.canvas, whole.canvas] : [layer.canvas]) : layer.kind === 'text' ? (layer.photo ? [layer.photo.canvas] : []) : layer.kind === 'table' ? [] : layer.fill.kind === 'photo' ? [layer.fill.canvas] : []
  return layer.hide ? [...own, layer.hide.canvas] : own
}

function savedClip({ data: _, ...clip }: VideoClip): SavedClip {
  return clip
}

function describeLayer(layer: Layer, sizes: number[]): ProjectLayer {
  const base: ProjectLayerBase = {
    name: layer.name,
    visible: layer.visible,
    opacity: layer.opacity,
    locked: layer.locked,
    adjust: layer.adjust,
    ...(layer.group ? { group: layer.group } : {}),
    effects: hasEffects(layer.effects) ? layer.effects : null,
    blend: layer.blend && layer.blend !== 'normal' ? layer.blend : undefined,
    ...(layer.everyPage ? { everyPage: layer.everyPage } : {}),
    ...(layer.linked ? { linked: layer.linked } : {}),
    ...(layer.link ? { link: layer.link } : {}),
    ...(layer.motion ? { motion: layer.motion } : {}),
    ...(layer.hide ? { hide: { rect: layer.hide.rect, width: layer.hide.canvas.width, height: layer.hide.canvas.height, bytes: sizes[sizes.length - 1] } } : {}),
    ...(layer.textWrap && layer.kind !== 'text' ? { textWrap: layer.textWrap } : {}),
  }
  if (layer.kind === 'raster') {
    const whole = wholePhoto(layer)
    return {
      ...base,
      kind: 'raster',
      x: layer.x,
      y: layer.y,
      width: layer.canvas.width,
      height: layer.canvas.height,
      box: layer.box,
      bytes: sizes[0],
      ...(layer.character ? { character: layer.character } : {}),
      ...(layer.round && layer.box ? { round: layer.round } : {}),
      ...(whole ? { whole: { x: whole.x, y: whole.y, width: whole.canvas.width, height: whole.canvas.height, bytes: sizes[1] } } : {}),
      ...(layer.clip ? { clip: savedClip(layer.clip) } : {}),
    }
  }
  if (layer.kind === 'text') {
    const { photo } = layer
    return {
      ...base,
      kind: 'text',
      box: layer.box,
      text: layer.text,
      style: layer.style,
      ...(layer.spans ? { spans: layer.spans } : {}),
      wrap: layer.wrap,
      ...(layer.flow ? { flow: layer.flow } : {}),
      ...(layer.pageNumber ? { pageNumber: true, ...(layer.numbering ? { numbering: layer.numbering } : {}) } : {}),
      ...(layer.contents ? { contents: true } : {}),
      ...(layer.noteOf ? { noteOf: layer.noteOf } : {}),
      ...(layer.middle ? { middle: true } : {}),
      ...(layer.along ? { along: layer.along } : {}),
      ...(layer.styleId ? { styleId: layer.styleId } : {}),
      ...(layer.refill ? { refill: layer.refill } : {}),
      ...(photo ? { photo: { zoom: photo.zoom, x: photo.x, y: photo.y, width: photo.canvas.width, height: photo.canvas.height, bytes: sizes[0] } } : {}),
    }
  }
  if (layer.kind === 'table') {
    const { box, cells, columnWidths, align, style, padding, background, header, stripes, lines, rtl, cellColors, joined, rowHeight, place, refill } = layer
    return { ...base, kind: 'table', box, cells, columnWidths, align, style, padding, background, header, stripes, lines, rtl, ...(cellColors ? { cellColors } : {}), ...(joined ? { joined } : {}), ...(rowHeight ? { rowHeight } : {}), ...(place ? { place } : {}), ...(refill ? { refill } : {}) }
  }
  const { fill } = layer
  const savedFill: ProjectFill =
    fill.kind === 'photo'
      ? { kind: 'photo', zoom: fill.zoom, x: fill.x, y: fill.y, width: fill.canvas.width, height: fill.canvas.height, bytes: sizes[0] }
      : fill
  return { ...base, kind: 'shape', box: layer.box, geometry: layer.geometry, fill: savedFill, outline: layer.outline, ...(layer.noteLine ? { noteLine: true } : {}) }
}

// With `apart`, video files are only named, not put inside: for designs kept in this browser, which
// keeps those files beside them (see clipStore.ts).
export async function encodeProject(doc: EditorDocument, apart = false): Promise<Blob> {
  // Pages are read now, before waiting, so later changes don't end up half in the file.
  const pages = allPages(doc)
  const pictures = await Promise.all(pages.map((page) => Promise.all(page.layers.map((layer) => Promise.all(layerPictures(layer).map(canvasPng))))))
  const several = pages.length > 1
  const described = storiesOnce(pages.map((page, p): ProjectPage => ({
    ...(several ? { width: page.width, height: page.height } : {}),
    background: page.background,
    ...(page.background && page.pageGradient ? { pageGradient: page.pageGradient } : {}),
    activeLayer: page.layers.findIndex((layer) => layer.id === page.activeLayerId),
    layers: page.layers.map((layer, i) => describeLayer(layer, pictures[p][i].map((png) => png.size))),
    ...(doc.video?.scenes[page.id] ? { scene: doc.video.scenes[page.id] } : {}),
  })))
  // Fonts of your own go inside, so the design looks the same on any computer.
  const used = new Set(pages.flatMap((page) => page.layers.flatMap((layer) => (layer.kind === 'text' ? [layer.style.font, ...(layer.spans ?? []).flatMap((span) => (span.style.font ? [span.style.font] : []))] : layer.kind === 'table' ? [layer.style.font] : []))))
  const fonts = [...used].flatMap((id) => {
    const font = ownFontData(id)
    return font ? [font] : []
  })
  const sounds = (doc.video?.sounds ?? []).filter((sound) => sound.data.size > 0)
  const firstWith = (data: Blob) => sounds.findIndex((sound) => sound.data === data)
  const clips = clipFiles(doc)
  const manifest: ProjectManifest = {
    version: PROJECT_VERSION,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    ...(several ? { background: doc.background, ...(described[pageIndex(doc)].pageGradient ? { pageGradient: described[pageIndex(doc)].pageGradient } : {}), activeLayer: -1, layers: [] } : described[0]),
    ...(doc.ppi ? { ppi: doc.ppi } : {}),
    selection: doc.selection,
    ...(several ? { pages: described, page: pageIndex(doc) } : {}),
    ...(hasLayout(doc.layout) ? { layout: doc.layout } : {}),
    ...(hasGuides(doc.guides) ? { guides: doc.guides } : {}),
    ...(doc.spreads ? { spreads: true } : {}),
    ...(doc.colors?.length ? { colors: doc.colors } : {}),
    ...(doc.textStyles?.length ? { textStyles: doc.textStyles } : {}),
    ...(doc.refill ? { refill: doc.refill } : {}),
    ...(fonts.length ? { fonts: fonts.map(({ data, ...font }) => ({ ...font, bytes: data.size })) } : {}),
    ...(sounds.length ? { sounds: sounds.map(({ data, ...sound }, i) => ({ ...sound, ...(sound.words ? { words: sound.words.map((word) => ({ ...word, text: word.text.slice(0, MAX_WORD) })) } : {}), bytes: data.size, type: savedType(data.type), ...(firstWith(data) < i ? { sameAs: firstWith(data) } : {}) })) } : {}),
    ...(doc.video?.captions ? { captions: doc.video.captions } : {}),
    ...(clips.length ? { clips: clips.map((clip) => ({ id: clip.id, bytes: clipData(clip).size, type: savedType(clipData(clip).type), ...(apart ? { apart } : {}) })) } : {}),
  }
  return packProject(manifest, [...pictures.flat(2), ...fonts.map((font) => font.data), ...sounds.filter((sound, i) => firstWith(sound.data) === i).map((sound) => sound.data), ...(apart ? [] : clips.map(clipData))])
}

async function decodePicture(png: Blob, width: number, height: number): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(png)
  } catch {
    damaged()
  }
  try {
    if (bitmap.width !== width || bitmap.height !== height) damaged()
    const canvas = createCanvas(width, height)
    getContext2d(canvas).drawImage(bitmap, 0, 0)
    return canvas
  } finally {
    bitmap.close()
  }
}

async function decodeLayer(info: ProjectLayer, pngs: Blob[], clips: Map<string, Blob>): Promise<Layer> {
  const layer = await decodeLayerKind(info, pngs, clips)
  const hide = info.hide ? { canvas: await decodePicture(pngs[pngs.length - 1], info.hide.width, info.hide.height), rect: info.hide.rect } : null
  return { ...layer, ...(info.group ? { group: info.group } : {}), ...(hide ? { hide } : {}) }
}

async function decodeLayerKind(info: ProjectLayer, pngs: Blob[], clips: Map<string, Blob>): Promise<Layer> {
  const { name, visible, opacity, locked, adjust } = info
  const extras: Pick<Layer, 'effects' | 'blend' | 'everyPage' | 'linked' | 'textWrap' | 'link' | 'motion'> = {}
  if (info.motion) extras.motion = info.motion
  if (info.everyPage) extras.everyPage = info.everyPage
  if (info.link) extras.link = info.link
  if (info.linked) extras.linked = info.linked
  if (info.textWrap && info.kind !== 'text') extras.textWrap = info.textWrap
  if (info.effects) extras.effects = info.effects
  if (info.blend) extras.blend = info.blend
  if (info.kind === 'raster') {
    const canvas = await decodePicture(pngs[0], info.width, info.height)
    const whole: WholePhoto | null = info.whole ? { canvas: await decodePicture(pngs[1], info.whole.width, info.whole.height), x: info.whole.x, y: info.whole.y, part: canvas, version: pixelVersion(canvas) } : null
    // Without its file, a clip is a still picture of itself.
    const file = info.clip && clips.get(info.clip.id)
    return { ...layerFromCanvas(name, canvas, info.x, info.y), box: info.box, visible, opacity, locked, adjust, ...extras, ...(info.character ? { character: info.character } : {}), ...(info.round ? { round: info.round } : {}), ...(whole ? { whole } : {}), ...(info.clip && file ? { clip: { ...info.clip, data: file } } : {}) }
  }
  if (info.kind === 'table') {
    const { box, cells, columnWidths, align, style, padding, background, header, stripes, lines, rtl, cellColors, joined, rowHeight, place } = info
    return { id: createId('layer'), kind: 'table', name, visible, opacity, locked, adjust, ...extras, box, cells, columnWidths, align, style, padding, background, header, stripes, lines, rtl, ...(cellColors ? { cellColors } : {}), ...(joined ? { joined } : {}), ...(rowHeight ? { rowHeight } : {}), ...(place ? { place } : {}) }
  }
  if (info.kind === 'text') {
    const photo = info.photo ? { canvas: await decodePicture(pngs[0], info.photo.width, info.photo.height), zoom: info.photo.zoom, x: info.photo.x, y: info.photo.y } : null
    return {
      id: createId('layer'),
      kind: 'text',
      name,
      visible,
      opacity,
      locked,
      adjust,
      ...extras,
      box: info.box,
      text: info.text,
      style: info.style,
      ...(info.spans ? { spans: info.spans } : {}),
      wrap: info.wrap,
      ...(info.flow ? { flow: info.flow } : {}),
      ...(info.pageNumber ? { pageNumber: true, ...(info.numbering ? { numbering: info.numbering } : {}) } : {}),
      ...(info.contents ? { contents: true } : {}),
      ...(info.noteOf ? { noteOf: info.noteOf } : {}),
      ...(info.middle ? { middle: true } : {}),
      ...(info.along ? { along: info.along } : {}),
      ...(info.styleId ? { styleId: info.styleId } : {}),
      ...(info.refill ? { refill: info.refill } : {}),
      ...(photo ? { photo } : {}),
    }
  }
  const fill =
    info.fill.kind === 'photo'
      ? { kind: 'photo' as const, canvas: await decodePicture(pngs[0], info.fill.width, info.fill.height), zoom: info.fill.zoom, x: info.fill.x, y: info.fill.y }
      : info.fill
  return { id: createId('layer'), kind: 'shape', name, visible, opacity, locked, adjust, ...extras, box: info.box, geometry: info.geometry, fill, outline: info.outline, ...(info.noteLine ? { noteLine: true } : {}) }
}

// Turns a project back into a design. `id` keeps a design kept in the browser under its own
// name; files opened from the computer get a new one, so they never replace a kept design.
export async function decodeProject(file: Blob, id = createDesignId()): Promise<EditorDocument> {
  const { manifest, images, fonts, sounds, clips } = await unpackProject(file)
  for (const clip of manifest.clips ?? []) {
    if (!clip.apart) continue
    // Only when there are any: this part of the app isn't needed otherwise.
    const data = await (await import('../video/clipStore.ts')).loadClip(clip.id)
    if (data) clips.set(clip.id, data)
  }
  await addFontsFromDesign(fonts)
  let next = 0
  // Groups get new ids, like layers do, and only whole groups are kept.
  const groupIds = new Map<string, string>()
  const pages = await Promise.all(
    manifestPages(manifest).map(async (info): Promise<DesignPage> => {
      const layers = await Promise.all(
        info.layers.map((layerInfo) => {
          const count = pictureSizes(layerInfo).length
          const pngs = images.slice(next, next + count)
          next += count
          return decodeLayer(layerInfo, pngs, clips)
        }),
      )
      const regrouped = layers.map((layer) => {
        if (!layer.group) return layer
        if (!groupIds.has(layer.group.id)) groupIds.set(layer.group.id, createId('group'))
        return { ...layer, group: { ...layer.group, id: groupIds.get(layer.group.id)! } }
      })
      const tidy = tidyGroups({ id, name: '', width: 1, height: 1, background: null, layers: regrouped, activeLayerId: regrouped[info.activeLayer]?.id ?? '', selection: null })
      return { id: createId('page'), width: info.width ?? manifest.width, height: info.height ?? manifest.height, background: info.background, pageGradient: info.pageGradient ?? null, layers: tidy.layers, activeLayerId: tidy.activeLayerId }
    }),
  )
  const index = manifest.page ?? 0
  const open = pages[index]
  // Scenes are kept by page; a design with one page keeps its page under the design's own id.
  const scenes: Record<string, Scene> = {}
  manifestPages(manifest).forEach((info, i) => {
    if (info.scene) scenes[pages.length > 1 ? pages[i].id : `${id}-page`] = info.scene
  })
  return {
    id,
    name: manifest.name,
    width: open.width,
    height: open.height,
    background: open.background,
    pageGradient: open.pageGradient ?? null,
    ...(manifest.ppi ? { ppi: manifest.ppi } : {}),
    layers: open.layers,
    activeLayerId: open.activeLayerId,
    selection: manifest.selection,
    ...(pages.length > 1 ? { pages, pageIndex: index } : {}),
    ...(manifest.layout ? { layout: manifest.layout } : {}),
    ...(hasGuides(manifest.guides) ? { guides: manifest.guides } : {}),
    ...(manifest.spreads ? { spreads: true } : {}),
    ...(manifest.colors ? { colors: manifest.colors } : {}),
    ...(manifest.textStyles ? { textStyles: manifest.textStyles } : {}),
    ...(manifest.refill ? { refill: manifest.refill } : {}),
    ...(Object.keys(scenes).length || sounds.length || manifest.captions
      ? { video: { scenes, ...(sounds.length ? { sounds } : {}), ...(manifest.captions ? { captions: manifest.captions } : {}) } }
      : {}),
  }
}

// A small picture of the whole design, for the list of designs on the start screen.
export async function designThumbnail(doc: EditorDocument, maxSide = 320): Promise<Blob> {
  await loadDesignFonts(doc)
  const scale = Math.min(1, maxSide / Math.max(doc.width, doc.height))
  const canvas = createCanvas(Math.max(1, Math.round(doc.width * scale)), Math.max(1, Math.round(doc.height * scale)))
  const ctx = getContext2d(canvas)
  ctx.imageSmoothingQuality = 'high'
  ctx.scale(scale, scale)
  paintPage(ctx, doc, doc.width, doc.height)
  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    drawLayer(ctx, doc, layer)
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('Could not make a preview.')))), 'image/png'),
  )
}
