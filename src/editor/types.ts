import type { Made } from './made.ts'
import type { Warp } from './warp.ts'
import type { ListCount, ListKind, TextAlign, TextDirection } from '../text/layout.ts'
import type { Adjustments } from './adjust.ts'
import type { BlendMode, LayerEffects } from './effects.ts'
import type { Gradient } from './gradient.ts'
import type { Pattern } from './pattern.ts'
import type { ShapePath } from './path.ts'
import type { Selection } from './selection.ts'
import type { TransformBox } from './transform.ts'
import type { TextPath } from '../text/textCurve.ts'
import type { LayerMotion, VideoClip, VideoSettings } from '../video/types.ts'
import type { CharacterSettings } from '../video/lips.ts'

export interface Point {
  x: number
  y: number
}

// Layers kept together act as one thing: picked, moved and resized together. They always sit next
// to each other in the stack.
export interface LayerGroup {
  id: string
  name: string
  // Set on a chart, QR code or barcode: what it was made from, so it can be changed again.
  made?: Made
}

// What every layer has, whatever is on it.
interface LayerBase {
  id: string
  name: string
  visible: boolean
  opacity: number
  // A locked layer can't be picked or moved on the design by accident. Painting on it still works.
  locked: boolean
  // Adjustments that stay editable: they show on top of the layer without changing what's on it,
  // so they can be changed again or removed at any time.
  adjust: Adjustments | null
  // Set when it's kept together with other layers.
  group?: LayerGroup
  // A shadow, glow or outline around what's on the layer. Like adjustments, they never change what's
  // on it, so they can be changed again or taken off at any time. Missing means none.
  effects?: LayerEffects | null
  // How the layer mixes with what's below it. Missing means normal.
  blend?: BlendMode
  // Set when it's on every page: each page has a copy with the same `everyPage`, kept the same.
  everyPage?: string
  // Set on linked copies: things with the same `linked` look the same. Change how one looks and
  // the others change too; each keeps its own place, size and turn.
  linked?: string
  // Parts of the layer that are softly hidden. Like adjustments, hiding never changes what's on the
  // layer, so hidden parts can be brought back at any time. Missing means nothing is hidden.
  hide?: LayerHide | null
  // Pictures and shapes: set when text in a box nearby flows around it instead of running under
  // it. Missing means text ignores it.
  textWrap?: TextWrap | null
  // A web address (or mailto:) that opens when it is clicked in a downloaded PDF or SVG. Missing
  // means none.
  link?: string
  // In a video: when it shows in its scene, and how it comes in, goes out and moves. Missing means
  // it shows the whole scene, still.
  motion?: LayerMotion
}

// How hidden each spot of a layer is: solid hides it, see-through shows it, and in between fades it.
// The canvas moves, resizes and turns with the layer: it covers `rect` of the layer's frame, where
// 0, 0 is the top-left of the layer's box (or of its pixels) and 1, 1 the bottom-right. For shapes and
// text it reaches a little past, for outlines and letters that reach past their box.
export interface LayerHide {
  canvas: HTMLCanvasElement
  rect: { x: number; y: number; width: number; height: number }
}

// How text flows around a picture or shape (what design programs call text wrap): close around
// its outline, around the box it sits in, or only above and below it, with some space kept free.
export type TextWrapMode = 'shape' | 'box' | 'jump'

export interface TextWrap {
  mode: TextWrapMode
  // Space kept free between it and the text, in design pixels.
  gap: number
}

// Something a text flows around, in the text's own coordinates: from the top-left of its box,
// unturned and unflipped. Worked out again after every change, from the things the text overlaps.
export interface AvoidArea {
  // Its outlines; text keeps out of everything between their leftmost and rightmost points, row by row.
  outlines: Point[][]
  gap: number
  // Which side of it the text runs down, or 'none' when text only goes above and below it.
  side: 'left' | 'right' | 'none'
}

// A layer of pixels: a photo, a painting, a pasted picture.
export interface PixelLayer extends LayerBase {
  kind: 'raster'
  // The layer's pixels. The canvas can be bigger or smaller than the design and sit anywhere,
  // so moving a layer never cuts anything off.
  canvas: HTMLCanvasElement
  // Where the canvas's top-left corner sits in the design.
  x: number
  y: number
  // Set once the layer has been resized or turned: the canvas is shown stretched and turned to fill
  // this box instead of sitting at x, y. Only the box changes, so the pixels never lose quality.
  // Painting on the layer first settles it back into plain pixels.
  box: TransformBox | null
  // A talking character: the pixels show him resting, and in the video he is drawn again for each
  // moment, his mouth following his voice.
  character?: CharacterSettings
  // A video clip: the pixels show one moment of it, and in the video its frames play.
  clip?: VideoClip
  // How round its corners are, from just over 0 to 1 (as round as they can be: a circle when it's
  // square), like a rectangle's. Only with a box. Missing means square corners.
  round?: number
  // Set on a photo that was cropped: the whole picture, so it can be cropped again another way.
  whole?: WholePhoto
}

export interface WholePhoto {
  canvas: HTMLCanvasElement
  // Where the part that shows starts in the whole picture, in the picture's own pixels.
  x: number
  y: number
  // The part cut out of it, and the version of its pixels then. Once the photo has other pixels
  // (painted on, background removed), the whole picture doesn't belong to it anymore.
  part: HTMLCanvasElement
  version: number
}

// Arrow heads that aren't a filled point: two open strokes, a round dot, or a short bar across.
export type ArrowLook = 'open' | 'dot' | 'bar'

// 'path' is a shape drawn point by point with the Pen.
export type ShapeType = 'rectangle' | 'ellipse' | 'polygon' | 'star' | 'line' | 'path'

export interface ShapeGeometry {
  type: ShapeType
  // How round a rectangle's corners are, 0 (sharp) to 1 (as round as they can be).
  corners: number
  // How round the corners of any other shape are, 0 to 1 the same way. Missing means sharp.
  round?: number
  // How deep the notches between a star's points go: how far they are from the middle, 0 to 1.
  // Missing means STAR_INNER.
  inner?: number
  // How much of an ellipse is there, like a pie (missing: all of it), and how big the hole in its middle
  // is next to it, like a ring (missing: none).
  slice?: number
  hole?: number
  // Sides of a polygon, or points of a star.
  sides: number
  // Lines (and open pen paths) can end in an arrow head, and start with one.
  arrow: boolean
  arrowStart?: boolean
  // How the arrow heads look (missing: a filled point) and how big they are (missing: 1).
  arrowLook?: ArrowLook
  arrowSize?: number
  // The points of a pen path, relative to the box: -0.5 to 0.5 across its width and height.
  path?: ShapePath
  // More closed outlines of the same shape, from joining or cutting shapes: holes cut into it, and
  // pieces apart from it. With them, a spot is inside when an odd number of outlines go around it.
  parts?: ShapePath[]
  // Bent into an arch, a bulge, a wave, a flag or a twist. Missing means straight.
  warp?: Warp
}

export type ShapeFill =
  | { kind: 'none' }
  | { kind: 'color'; color: string }
  // Colors fading into each other across the shape.
  | { kind: 'gradient'; gradient: Gradient }
  // Little shapes repeated across the inside, like dots or stripes.
  | { kind: 'pattern'; pattern: Pattern }
  // A photo filling the shape.
  | ({ kind: 'photo' } & PhotoFill)

// A photo inside a shape or inside letters. It always covers the whole shape or text box: `zoom`
// enlarges it from there, and x, y (-1 to 1) slide it to show another part of it. The photo keeps
// all its pixels.
export interface PhotoFill {
  canvas: HTMLCanvasElement
  zoom: number
  x: number
  y: number
}

export type OutlineDash = 'solid' | 'dashed' | 'dotted'

// How the ends of a line look: round, cut straight at the end, or cut straight a little past it.
export type OutlineEnds = 'round' | 'flat' | 'square'
// How the outline goes round a corner: rounded, coming to a point, or cut off.
export type OutlineCorners = 'round' | 'sharp' | 'cut'
// Where the outline of a closed shape sits: on its edge (half in, half out), all inside or all outside.
export type OutlinePlace = 'middle' | 'inside' | 'outside'
// A line that gets thicker and thinner along the way: thin at both ends, growing from thin, ending
// thin, or following the hand that drew it (`widths`).
export type ThickThin = 'pointed' | 'grow' | 'shrink' | 'hand'

export interface ShapeOutline {
  color: string
  // In design pixels.
  width: number
  // A line of dashes or dots instead of a solid one. Missing means solid.
  dash?: OutlineDash
  // Missing means round for lines.
  ends?: OutlineEnds
  // Missing means round.
  corners?: OutlineCorners
  // Missing means middle. Only closed shapes use it.
  place?: OutlinePlace
  // Colors fading along the outline instead of `color`.
  gradient?: Gradient
  // Missing means the same thickness all along. Only lines use it.
  thickThin?: ThickThin
  // For 'hand': how thick the line is (0 to 1 of `width`) at evenly spaced spots from start to end.
  widths?: number[]
}

// A shape that stays sharp at any size and stays editable.
export interface ShapeLayer extends LayerBase {
  kind: 'shape'
  // Where the shape sits: its middle, size (negative when flipped) and how far it's turned.
  box: TransformBox
  geometry: ShapeGeometry
  fill: ShapeFill
  outline: ShapeOutline | null
  // The thin line above the notes at the bottom of a page. It is put in place with them.
  noteLine?: boolean
}

export interface TextStyle {
  // A font's id from the font library.
  font: string
  // In design pixels.
  size: number
  weight: number
  italic: boolean
  color: string
  // 'auto' lines each paragraph up the way it reads: right for Hebrew and Yiddish, left for English.
  align: TextAlign
  // 'auto' lets each paragraph's first letter decide which way it reads.
  direction: TextDirection
  // Extra space between letters, as a share of the size (0.1 is a tenth of the size).
  letterSpacing: number
  // Distance between lines, as a multiple of the size.
  lineHeight: number
  // Extra room after each paragraph, as a multiple of the size. Missing or 0 means none.
  paragraphSpace?: number
  // For text wrapped in a box, both as multiples of the size. How far the first line of each
  // paragraph starts further in (pro: First Line Indent); below 0 it sticks out and the other lines
  // start further in instead (pro: Hanging Indent). Missing: none.
  firstLine?: number
  // How far whole paragraphs are moved in from the side they start from (pro: Indent). Missing: none.
  stepIn?: number
  // A big first letter as tall as this many lines (pro: Drop Cap), for text in a box. Missing or 0
  // means none.
  dropCap?: number
  // Colors fading across all the letters instead of one color (words with their own color keep
  // it). Missing means one color.
  gradient?: Gradient | null
  // Each paragraph is a point of a list, with a dot, number or letter before it. Missing: no list.
  list?: ListKind | null
  // For points of a list: how deep under other points (0 to 5, missing: 0), and whether the list goes
  // on counting from the list before it, after plain words in between. Missing: it starts from 1.
  level?: number
  countOn?: boolean
  // Bends the text into an arc: up like a rainbow when above 0, down like a smile below 0, and a
  // full circle at 1 or -1. Missing or 0 means straight.
  bend?: number
  // A line under the letters, or through them. Missing means none.
  underline?: boolean
  strike?: boolean
  // A color behind the words, like a highlighter pen (pro: Highlight). Missing means none.
  highlight?: string | null
  // Small letters raised above the line (m², 1st) or lowered below it (H₂O). Only words picked
  // inside a text get it. Missing means on the line.
  raise?: TextRaise | null
  // Small letters drawn as small capitals (pro: Small Caps). Missing means ordinary letters.
  smallCaps?: boolean
  // What fills the gap a Tab makes (pro: Tab Leader): dots or a line, like between a dish and its
  // price on a menu. The words after the last Tab on a line go to the far edge. Missing: an empty gap.
  tabLeader?: TabLeader | null
  // Long English words may break at the end of a line with a hyphen (pro: Hyphenation), for text
  // wrapped in a box. Missing means words never break.
  hyphenate?: boolean
}

export type TabLeader = 'dots' | 'line'

export type TextRaise = 'up' | 'down'

// How some letters look different from the rest of their text: only what differs is kept.
export type SpanStyle = Partial<Pick<TextStyle, 'font' | 'weight' | 'italic' | 'color' | 'underline' | 'strike' | 'highlight' | 'raise' | 'letterSpacing' | 'smallCaps'>> & {
  // Bigger or smaller than the rest of the text: 2 is twice its size.
  scale?: number
  // How the paragraph these letters are in lines up. Its first letter decides.
  align?: TextAlign
  // How that paragraph's lines are moved in, and whether it's a point of a list, decided the same way.
  firstLine?: number
  stepIn?: number
  list?: ListKind | null
  level?: number
  countOn?: boolean
  // These letters are the number of a note at the bottom of the page (the note with this id).
  note?: string
}

// Letters from `start` up to `end` that look different. Spans never overlap and are in order.
export interface TextSpan {
  start: number
  end: number
  style: SpanStyle
}

// Text that stays editable and sharp at any size.
export interface TextLayer extends LayerBase {
  kind: 'text'
  // Where the text sits. Its size always fits the text; with `wrap`, the width is where lines wrap.
  box: TransformBox
  text: string
  style: TextStyle
  // Words that have their own font, boldness, slant or color (a bold word, a red name).
  spans?: TextSpan[]
  // Only while a video types it in: letters from here on don't show yet, nor list dots beside them.
  typedTo?: number
  // Only while typing: the look of an empty last paragraph, which has no letters yet to keep it on.
  emptyEnd?: SpanStyle
  // A paragraph box wraps its lines to its width; otherwise lines only break where Enter was pressed.
  wrap: boolean
  // Set when the text runs on from box to box: what doesn't fit in one box continues in the next.
  flow?: TextFlow
  // Set on a note at the bottom of the page, which belongs to a small number in a text.
  noteOf?: NoteOf
  // Words that keep their middle in place as they get longer or shorter, like the words inside a shape.
  middle?: boolean
  // A page number: its text is always the number of the page it's on.
  pageNumber?: boolean
  // How a page number counts. Missing: 1 on the first page, 2 on the next.
  numbering?: PageNumbering
  // The design's contents list: making it again brings its headings and page numbers up to date.
  contents?: boolean
  // A photo showing through the letters instead of a color (words with their own color keep it).
  photo?: PhotoFill
  // Set when the text uses one of the design's saved text styles: changing the style changes it.
  styleId?: string
  // Pictures and shapes this paragraph box flows around. Missing when there are none.
  avoid?: AvoidArea[]
  // Set when the words run along the edge of a shape instead of in straight lines.
  along?: TextPath
  refill?: RefillInfo
}

// What "Fill in the words" remembers about a text or a table (see text/refill.ts).
export interface RefillInfo {
  // The same every time, like the name of a weekly sheet, so it waits apart from what changes.
  keep?: true
  // The size it was designed at, and the size it got so its words fit. Next time it starts from the
  // designed size again. It counts only while the text still has the `fitted` size.
  size?: number
  fitted?: number
  // How the headings inside a story look, for new words that come without any looks.
  heading?: SpanStyle
  // The sentence its sample words are made of, until the real words are put in (text/sampleWords.ts).
  // Every box of a story has it.
  sample?: string
}

// The same for every note of a design, apart from the id.
export interface NoteOf {
  // The same as the `note` of its number.
  id: string
  // Counts with letters (א ב ג) instead of 1 2 3.
  letters?: boolean
  // No thin line above the first note of a page.
  noLine?: boolean
}

export interface PageNumbering {
  // Letters (א ב ג) or small Roman numbers (i ii iii) instead of 1 2 3.
  count?: 'letters' | 'roman'
  // The first number shown. Missing: the page's own place.
  start?: number
  // The first page, often a cover, shows no number.
  skipFirst?: boolean
  // Shows how many pages there are too, like 3 / 12.
  total?: boolean
  // Words before the number, like "Page".
  before?: string
}

export interface TextFlow {
  // How the lists before this box counted, worked out when the story is shared out. Missing: none.
  count?: ListCount
  // Boxes with the same story share one text, shown in order of `index`.
  story: string
  index: number
  // The whole text of the story, and which part of it this box shows (from `start` to `end`).
  full: string
  start: number
  end: number
  // The box's own height; the last box grows to show everything that's left.
  height: number
  // How much of that height, at the bottom, is kept free for the notes of the page. Worked out again
  // after every change; never saved.
  notes?: number
  // The looks of single words in the whole story, so words of a box that is taken away keep theirs.
  // Worked out again after every change; never saved.
  looks?: TextSpan[]
}

export interface TableLines {
  // Lines around every cell, only between the rows, or none.
  kind: 'all' | 'rows' | 'none'
  color: string
  // In design pixels.
  width: number
}

// A table: rows and columns of cells with words, for menus, price lists and timetables.
export interface TableJoin {
  row: number
  column: number
  rows: number
  columns: number
}

export interface TableLayer extends LayerBase {
  kind: 'table'
  // Where it sits. Its size always fits its columns and rows.
  box: TransformBox
  // The words in each cell, row by row; every row has one for each column.
  cells: string[][]
  // How wide each column is, in design pixels, first column first.
  columnWidths: number[]
  // How each column lines its words up ('auto': the way they read).
  align: TextAlign[]
  // How the words in every cell look.
  style: TextStyle
  // Space between a cell's edges and its words, in design pixels.
  padding: number
  // The color under every cell, or null to see the page through.
  background: string | null
  // The top row is a heading row, with bold words on this color. Null: no heading row.
  header: string | null
  // Every other row gets this color, so long lists are easy to read across. Null: none.
  stripes: string | null
  lines: TableLines
  // Cells with a color of their own, laid out like `cells`. Null: what the row has.
  cellColors?: (string | null)[][]
  // Cells joined into one bigger cell, by the first of them. The others have no words.
  joined?: TableJoin[]
  // Rows under the heading row are at least this tall, in design pixels. Missing: as tall as their words.
  rowHeight?: number
  // Where words sit in a cell taller than they are. Missing: in the middle.
  place?: 'top' | 'bottom'
  // The first column is on the right, the way Hebrew and Yiddish tables read.
  rtl: boolean
  refill?: RefillInfo
  // While a cell is being typed in, its words are shown in the typing box, not on the table.
  // Never saved.
  hiddenCell?: { row: number; column: number }
}

// One object in the design. Bottom layer first.
export type Layer = PixelLayer | ShapeLayer | TextLayer | TableLayer

// One page of a design with several pages. Pages can each have their own size, like a post, a
// story and a banner of the same design side by side.
export interface DesignPage {
  id: string
  width: number
  height: number
  background: string | null
  pageGradient?: Gradient | null
  // Bottom layer first.
  layers: Layer[]
  activeLayerId: string
}

export interface EditorDocument {
  id: string
  name: string
  width: number
  height: number
  // The color of the page under everything, or null for a see-through page.
  background: string | null
  // Colors fading across the whole page instead of one color. Only used when `background` is set
  // (which keeps the gradient's first color). Missing means a plain color.
  pageGradient?: Gradient | null
  // Bottom layer first, top layer last.
  layers: Layer[]
  // The layer that painting and layer actions apply to. Empty when the page itself is picked.
  activeLayerId: string
  // The selected area; painting and editing stay inside it. Null means nothing is selected.
  selection: Selection | null
  // How many pixels make an inch on paper, for showing sizes in inches, centimeters or millimeters.
  // Missing means 300.
  ppi?: number
  // Every page of a design with several pages, in order. The page being worked on is the one at
  // `pageIndex`: its entry here is out of date, since its content lives in `background`, `layers`
  // and `activeLayerId` above, so everything else keeps working on one page. Missing for a design
  // with one page.
  pages?: DesignPage[]
  pageIndex?: number
  // Margins and columns: faint lines things line up with. Shared by every page; never printed.
  layout?: PageLayout
  // Guide lines pulled out of the rulers: across lines at each `y`, up-and-down lines at each `x`,
  // in design pixels. Things line up with them. Shared by every page; never printed.
  guides?: Guides
  // Facing pages shown side by side, like an open book (pro: Spreads, Facing Pages). Missing: one
  // page at a time.
  spreads?: boolean
  // The design's own colors, kept to use again anywhere in it. Shared by every page.
  colors?: string[]
  // The design's own text styles ("Title", "Details"): texts that use one change with it.
  textStyles?: SavedTextStyle[]
  // Made to be filled in again and again, like a weekly sheet: the button for it shows by the pages.
  // `pages`: long words get more pages instead of smaller letters. `filled`: it has been filled in
  // once, so the next time is most likely a new one.
  refill?: { pages?: true; filled?: true }
  // Set once the design has been made into a video: how long each page (scene) lasts and how it
  // changes into the next. Missing means every page gets the usual length.
  video?: VideoSettings
}

export interface Guides {
  x: number[]
  y: number[]
}

// A look for text kept under a name. `direction` is never taken from it.
export interface SavedTextStyle {
  id: string
  name: string
  style: TextStyle
}

// In design pixels.
export interface PageLayout {
  // Space kept free around the edge of the page.
  margin: number
  columns: number
  // Space between columns.
  gap: number
}

// Where the document sits on screen: a screen point equals
// document point * zoom + pan, all in CSS pixels.
export interface Viewport {
  zoom: number
  panX: number
  panY: number
}

export type ToolId = 'move' | 'select' | 'crop' | 'shape' | 'pen' | 'draw' | 'cut' | 'text' | 'brush' | 'eraser' | 'fade' | 'fill' | 'picker' | 'adjust' | 'heal' | 'clone' | 'push' | 'hand' | 'zoom'
