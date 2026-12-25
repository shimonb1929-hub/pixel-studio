import { hasOwnPixels } from './video/clips.ts'
import { canFill } from './editor/objects.ts'
import { canLink } from './editor/linked.ts'
import { stepPair } from './editor/blend.ts'
import { canBeShapes } from './editor/wordShapes.ts'
import type { Action } from './actions.ts'
import { LOOKS } from './editor/adjust.ts'
import { activeLayer, layersToJoin } from './editor/layers.ts'
import { allPages, pageCount, pageIndex } from './editor/pages.ts'
import { photoSources } from './editor/palette.ts'
import { layerPhoto } from './editor/photoFill.ts'
import { hasPageNumbers } from './editor/everyPage.ts'
import type { LineUpEdge } from './editor/organize.ts'
import type { MatchSide } from './editor/matchSize.ts'
import { canPickLike, type LikeBy } from './editor/similar.ts'
import type { EditorDocument, Layer, ToolId } from './editor/types.ts'
import { shortcut } from './keys.ts'
import { TEXT_KINDS, type TextKind } from './text/presets.ts'
import { runsOffPage } from './text/fillPages.ts'
import { TOOLS } from './tools.ts'
import { hasGuides } from './editor/guides.ts'
import { inSentence, msg, t } from './i18n/i18n.ts'

export interface AppCommands {
  newDesign: () => void
  readyLayouts: () => void
  // Keeps the open design as one of the user's own layouts (a template).
  saveAsLayout: () => void
  open: () => void
  addPhoto: () => void
  addText: (kind: TextKind) => void
  addTable: () => void
  writeInside: () => void
  addNote: () => void
  addChart: () => void
  addCalendar: () => void
  addCode: (kind: 'qr' | 'bars') => void
  changeMade: () => void
  signs: () => void
  // Picks the page, so the Color panel colors it.
  colorPage: () => void
  download: () => void
  // Turns the video studio on or off; the second opens it straight on making the video file.
  videoStudio: () => void
  downloadVideo: () => void
  // Opens the window of objects and icons to add.
  // Opens the ready shapes (hearts, speech bubbles, arrows…) of the Shapes tool.
  readyShapes: () => void
  addObject: () => void
  addCharacter: () => void
  // Picks photos and videos, each to become a scene.
  addScenes: () => void
  downloadProject: () => void
  downloadPdf: () => void
  downloadSvg: () => void
  // Opens Download with a less common kind of file picked.
  downloadAs: (format: 'webp' | 'gif' | 'psd') => void
  // Fill in the words: new words into the same design, or into a new one like it.
  fillWords: () => void
  pageIdeas: () => void
  // Make one for each: the page made again for every line of a list.
  makeFromList: () => void
  // The same change on many photos at once, downloaded together.
  changeManyPhotos: () => void
  // A web link on what is picked, for downloaded PDFs.
  addLink: () => void
  renameDesign: () => void
  installApp: () => void
  earlierVersions: () => void
  toggleGrid: () => void
  toggleRulers: () => void
  clearGuides: () => void
  close: () => void
  undo: () => void
  redo: () => void
  copy: () => void
  cut: () => void
  paste: () => void
  selectAll: () => void
  deselect: () => void
  invert: () => void
  // AI selects what the design is mostly of; or exactly the parts of the picked thing that show.
  selectMainThing: () => void
  // Finds the sky in the design or the picked photo and selects it (plain math, no AI download).
  selectSky: () => void
  selectLayerShape: () => void
  fill: () => void
  deleteArea: () => void
  toNewLayer: () => void
  copyLook: () => void
  downloadPicked: () => void
  sheets: (kind: 'many' | 'booklet') => void
  copyAsPicture: () => void
  fullScreen: () => void
  pasteLook: () => void
  // Why the look can't be pasted yet, or null.
  pasteLookBlocked: () => string | null
  print: () => void
  center: () => void
  resizeDesign: () => void
  cropToSelection: () => void
  rotateDesign: (direction: 1 | -1) => void
  flipDesign: (axis: 'horizontal' | 'vertical') => void
  addPage: () => void
  otherSizes: () => void
  pageLayout: () => void
  fillPages: () => void
  copyPage: () => void
  pagesFromFile: () => void
  everyPage: () => void
  pageNumbers: () => void
  contentsList: () => void
  // Facing pages side by side, like an open book, or one page at a time.
  spreads: () => void
  deletePage: () => void
  movePage: (direction: 1 | -1) => void
  movePageTo: (from: number, to: number) => void
  goToPage: (direction: 1 | -1) => void
  layerAdd: () => void
  layerDuplicate: () => void
  layerUp: () => void
  layerDown: () => void
  layerToFront: () => void
  layerToBack: () => void
  layerJoin: () => void
  layerToggle: () => void
  layerDelete: () => void
  keepTogether: () => void
  wordsAlongShape: () => void
  takeApart: () => void
  tidyUp: () => void
  lineUp: (edge: LineUpEdge) => void
  spreadOut: (axis: 'x' | 'y') => void
  matchSize: (side: MatchSide) => void
  pickLike: (by: LikeBy) => void
  lock: () => void
  unlockAll: () => void
  zoomIn: () => void
  zoomOut: () => void
  // Opens "Your panels": which panels show beside the design, their order and width.
  choosePanels: () => void
  fit: () => void
  actualSize: () => void
  search: () => void
  help: () => void
  // Opens the list of lessons, or starts one (see src/lessons/lessons.ts).
  lessons: () => void
  lesson: (id: string) => void
  biggerBrush: () => void
  smallerBrush: () => void
  setTool: (tool: ToolId) => void
  // Opens Adjust with a ready-made look ready to try.
  showLook: (lookId: string) => void
  // Opens Adjust at "Match another photo", "Clean grain" or "Clear haze".
  showAdjustPart: (part: 'match' | 'denoise' | 'dehaze') => void
  // Opens the Effects panel for what is picked.
  showEffects: () => void
  // Shows what the picked photo could become, or asks for a photo first.
  photoIdeas: () => void
  cropPhoto: () => void
  roundPhotos: (round: number | 'circle') => void
  swapPhoto: () => void
  fillPage: () => void
  removeBackground: () => void
  // The design helpers (src/hooks/useSmartDesign.ts): each shows its result first.
  matchPhotoColors: () => void
  tidyPage: () => void
  makeReadable: () => void
  blurBackground: () => void
  turnIntoShapes: () => void
  // Shows the picked photo turned so its lines are level, ready to fine-tune and apply.
  straighten: () => void
  // Shows the picked photo of a page cleaned up: white paper, no shadows, crisp writing.
  cleanScan: () => void
  // Shows four dots on the picked photo's corners: fit it to a place, or make a slanted page face front.
  moveCorners: () => void
  // Makes text in boxes flow around the picked picture or shape.
  textWrap: () => void
  // Open Bigger and sharper, or Words from a picture, for the picked photo.
  upscale: () => void
  findWords: () => void
  fixRedEyes: () => void
  // Copies of what is picked in a row, a grid, around a circle or mirrored, shown first.
  makeCopies: () => void
  // Find words in every text and table and change them.
  findAndChange: () => void
  // A copy that changes together with the picked thing, and letting linked copies change on their own.
  linkedCopy: () => void
  unlinkCopies: () => void
  // The letters of the picked text become shapes.
  wordsIntoShapes: () => void
  // Shapes in between the two picked shapes, shown first.
  stepsBetween: () => void
  buildShape: () => void
  // Bend, give a side to or recolor everything picked, as one logo.
  logoTool: (tool: 'bend' | 'side' | 'colors') => void
  logoFiles: () => void
  collage: () => void
  // What is picked becomes a brush tip.
  makeBrush: () => void
}

interface ActionState {
  doc: EditorDocument | null
  undoLabel: string | null
  redoLabel: string | null
  // Why what's picked can't be kept together or taken apart (null when it can), and the things
  // picked together, if several are.
  organize: { keepTogether: string | null; takeApart: string | null; alongShape: string | null; picked: string[] | null }
  // Whether the grid and the rulers show.
  view?: { grid: boolean; rulers: boolean }
}

const MATCH_SIZES: { id: string; side: MatchSide; title: string; description: string; keywords: string[] }[] = [
  { id: 'same-width', side: 'width', title: msg('Same width'), description: msg('Makes the picked things as wide as the widest one. Each keeps its proportions.'), keywords: ['same width', 'as wide as'] },
  { id: 'same-height', side: 'height', title: msg('Same height'), description: msg('Makes the picked things as tall as the tallest one. Each keeps its proportions.'), keywords: ['same height', 'as tall as'] },
  { id: 'same-both', side: 'both', title: msg('Same size'), description: msg('Makes the picked things exactly as wide and as tall as each other. Photos are cropped to fit, and you can crop them another way later.'), keywords: ['photo grid', 'same photo size'] },
]

const LINE_UPS: { edge: LineUpEdge; title: string; description: string; keywords: string[] }[] = [
  { edge: 'left', title: msg('Line up left edges'), description: msg('Move what is picked so their left edges line up. One thing on its own goes to the left edge of the page.'), keywords: ['align left', 'left'] },
  { edge: 'center', title: msg('Line up centers'), description: msg('Move what is picked so they line up through their centers, one above the other. One thing on its own goes to the middle of the page, left to right.'), keywords: ['align center', 'center horizontally', 'centre'] },
  { edge: 'right', title: msg('Line up right edges'), description: msg('Move what is picked so their right edges line up. One thing on its own goes to the right edge of the page.'), keywords: ['align right', 'right'] },
  { edge: 'top', title: msg('Line up tops'), description: msg('Move what is picked so their tops line up. One thing on its own goes to the top of the page.'), keywords: ['align top', 'top'] },
  { edge: 'middle', title: msg('Line up middles'), description: msg('Move what is picked so they line up through their middles, side by side. One thing on its own goes to the middle of the page, top to bottom.'), keywords: ['align middle', 'center vertically', 'centre'] },
  { edge: 'bottom', title: msg('Line up bottoms'), description: msg('Move what is picked so their bottoms line up. One thing on its own goes to the bottom of the page.'), keywords: ['align bottom', 'bottom'] },
]

// Whether any page has text or a table, so there are words to find.
function hasWords(doc: EditorDocument): boolean {
  return allPages(doc).some((page) => page.layers.some((l) => (l.kind === 'text' && !l.pageNumber) || l.kind === 'table'))
}

const NOTHING_SELECTED = msg('Select an area first, with the Select tool.')

// Everything a person can do, in plain words. The menu, the search box and the hover tips all
// come from this one list.
export function buildActions({ doc, undoLabel, redoLabel, organize, view }: ActionState, c: AppCommands): Action[] {
  const active = doc ? activeLayer(doc) : undefined
  // Where what's picked already is. With several things picked, only when all of them are there.
  const pickedIds = organize.picked ?? (active ? [active.id] : [])
  const allPicked = (layers: Layer[]) => pickedIds.length > 0 && layers.every((l) => pickedIds.includes(l.id))
  const atFront = doc && allPicked(doc.layers.slice(-pickedIds.length)) ? (organize.picked ? t('They are already at the front.') : t('This layer is already at the front.')) : undefined
  const atBack = doc && allPicked(doc.layers.slice(0, pickedIds.length)) ? (organize.picked ? t('They are already at the back.') : t('This layer is already at the back.')) : undefined
  const noLayerPicked = doc && !active ? t('Pick something on your design first.') : undefined
  const noSelection = doc && !doc.selection ? t(NOTHING_SELECTED) : undefined
  const onlyPage = doc && pageCount(doc) < 2 ? t('This design has only one page.') : undefined
  const join = doc && active ? layersToJoin(doc, organize.picked ?? [active.id]) : null
  const joinBlocker = join && !Array.isArray(join) ? join.reason : undefined
  const pickFirst = t('Pick something on your design first.')
  const pickSeveral = t('Pick two or more things first: drag a box around them on your design, or hold Shift and click each one.')

  return [
    {
      id: 'new',
      group: 'Design',
      title: t('New design…'),
      description: t('Start a fresh, empty design. You choose its size and background color.'),
      keywords: ['new', 'blank', 'start', 'create', 'canvas', 'empty', 'begin', 'make', 'size'],
      shortcut: shortcut('mod', 'alt', 'N'),
      run: c.newDesign,
    },
    {
      id: 'ready-layouts',
      group: 'Design',
      title: t('Ready layouts…'),
      description: t('Start from a ready-made invitation, flyer or poster, made of shapes, words and colors you can change.'),
      keywords: ['template', 'templates', 'layout', 'invitation', 'invite', 'flyer', 'poster', 'logo', 'badge', 'card', 'ready', 'design', 'example', 'start'],
      run: c.readyLayouts,
    },
    {
      id: 'open',
      group: 'Design',
      title: t('Open…'),
      description: t('Pick a picture, a PDF, a Word document or a Pixel Studio project from your computer to edit it. You can also drop a file onto the window.'),
      keywords: ['open', 'photo', 'picture', 'image', 'upload', 'import', 'load', 'file', 'project', 'continue', 'svg', 'pdf', 'word', 'docx', 'document', 'google docs'],
      shortcut: shortcut('mod', 'O'),
      run: c.open,
    },
    {
      id: 'add-photo',
      group: 'Add',
      title: t('Add a photo…'),
      description:
        t('Put one or more pictures from your computer into this design, each on a layer of its own. They keep all their quality, however often you resize them. Dropping a picture onto a shape fills the shape with it.'),
      keywords: ['add photo', 'add picture', 'insert', 'place', 'import', 'image', 'photo', 'picture', 'logo'],
      shortcut: shortcut('mod', 'shift', 'O'),
      needsDocument: true,
      run: c.addPhoto,
    },
    {
      id: 'color-page',
      group: 'Whole design',
      title: t('Color the page'),
      description: t('Picks the page, so the Color panel colors it. You can also click an empty spot on the page.'),
      keywords: ['background', 'background color', 'page color', 'paper color', 'backdrop', 'fill page'],
      needsDocument: true,
      run: c.colorPage,
    },
    ...(['heading', 'subheading', 'body'] as const).map((kind) => ({
      id: `add-${kind}`,
      group: 'Add' as const,
      title: TEXT_KINDS[kind].addTitle,
      description: t('{description} Type in English, Hebrew or Yiddish; Hebrew and Yiddish read right to left by themselves.', { description: TEXT_KINDS[kind].description }),
      keywords: ['text', 'type', 'write', 'words', 'letters', 'font', 'title', kind, kind === 'body' ? 'paragraph' : 'headline', 'hebrew', 'yiddish', 'caption'],
      needsDocument: true,
      run: () => c.addText(kind),
    })),
    {
      id: 'write-inside',
      group: 'Add',
      title: t('Write inside the shape'),
      description: t('Puts words in the middle of the picked shape, like on a button or a sign. They stay with the shape when it moves. Double-clicking a shape does the same.'),
      keywords: ['text in shape', 'words in a shape', 'button', 'label', 'area type', 'sticker', 'badge', 'speech bubble words', 'type inside'],
      needsDocument: true,
      disabledReason: doc && !(active?.kind === 'shape' && canFill(active.geometry) && !active.locked) ? t('Pick a shape first: click it on your design.') : undefined,
      run: c.writeInside,
    },
    {
      id: 'add-table',
      group: 'Add',
      title: t('Add a table'),
      description: t('Rows and columns of words, for menus, price lists and timetables. Tab goes to the next cell; Hebrew and Yiddish tables read from the right.'),
      keywords: ['table', 'grid', 'rows', 'columns', 'cells', 'menu', 'price list', 'timetable', 'schedule', 'spreadsheet'],
      needsDocument: true,
      run: c.addTable,
    },
    {
      id: 'add-calendar',
      group: 'Add',
      title: t('Add a calendar'),
      description: t('A month or a whole year, with everyday or Hebrew dates and the Jewish holidays. Double-click a day to write in it.'),
      keywords: ['calendar', 'luach', 'month', 'year', 'planner', 'schedule', 'dates', 'hebrew date', 'jewish calendar', 'holidays', 'yom tov', 'wall calendar'],
      needsDocument: true,
      run: c.addCalendar,
    },
    {
      id: 'add-chart',
      group: 'Add',
      title: t('Add a chart'),
      description: t('Type names and numbers, and get bars, a line or slices that show them. You can change the numbers later.'),
      keywords: ['chart', 'graph', 'bar chart', 'column', 'pie', 'donut', 'line graph', 'numbers', 'statistics', 'compare', 'percent', 'report', 'infographic', 'spreadsheet', 'data'],
      needsDocument: true,
      run: c.addChart,
    },
    {
      id: 'add-qr',
      group: 'Add',
      title: t('Add a QR code'),
      description: t('A square that phones read with their camera, to open a web page, call a number or show words. Barcodes are here too.'),
      keywords: ['qr', 'qr code', 'code', 'scan', 'link', 'website', 'phone', 'camera', 'square'],
      needsDocument: true,
      run: () => c.addCode('qr'),
    },
    {
      id: 'add-barcode',
      group: 'Add',
      extra: true,
      title: t('Add a barcode'),
      description: t('The stripes shops scan, from a product number or from English letters and digits.'),
      keywords: ['barcode', 'bar code', 'ean', 'upc', 'isbn', 'code 128', 'product', 'price', 'shop', 'label', 'scan'],
      needsDocument: true,
      run: () => c.addCode('bars'),
    },
    {
      id: 'change-chart',
      group: 'Add',
      extra: true,
      title: t('Change the chart…'),
      description: t('Change its names and numbers, or show them another way. It stays where it is.'),
      keywords: ['edit chart', 'chart data', 'graph', 'numbers', 'update'],
      needsDocument: true,
      disabledReason: active?.group?.made?.from.kind === 'chart' ? undefined : t('Pick a chart first.'),
      run: c.changeMade,
    },
    {
      id: 'change-code',
      group: 'Add',
      extra: true,
      title: t('Change the code…'),
      description: t('Change the link, number or words inside it. It stays where it is.'),
      keywords: ['edit qr', 'edit barcode', 'link', 'update'],
      needsDocument: true,
      disabledReason: active?.group?.made?.from.kind === 'code' ? undefined : t('Pick a QR code or barcode first.'),
      run: c.changeMade,
    },
    {
      id: 'signs',
      group: 'Add',
      title: t('Letters and signs'),
      description: t('Signs that aren’t on your keyboard: ₪, ©, ½, gershayim, vowel points, arrows and more. Click one to put it in your words.'),
      keywords: ['symbol', 'symbols', 'special characters', 'glyphs', 'shekel', 'copyright', 'euro', 'fraction', 'arrow', 'nikud', 'nekudos', 'vowels', 'gershayim', 'accent', 'check mark', 'star', 'bullet', 'dash', 'quotes', 'character map', 'insert'],
      needsDocument: true,
      run: c.signs,
    },
    {
      id: 'download',
      group: 'Design',
      title: t('Download…'),
      description: t('Save your design to your computer as a picture to share, a page to print (PDF), or a project to keep editing.'),
      keywords: ['save', 'export', 'download', 'share', 'png', 'jpg', 'jpeg', 'pdf', 'file', 'keep'],
      shortcut: shortcut('mod', 'S'),
      needsDocument: true,
      run: c.download,
    },
    {
      id: 'print',
      group: 'Design',
      title: t('Print…'),
      description: t('Print your design on your own printer. Each page fills the paper you choose in the print window, sharp at any size.'),
      keywords: ['print', 'printer', 'paper', 'print out', 'hard copy'],
      shortcut: shortcut('mod', 'P'),
      needsDocument: true,
      run: c.print,
    },
    {
      id: 'full-screen',
      group: 'View',
      title: t('Show full screen'),
      description: t('Look at your design on the whole screen with nothing around it, or show it to a room. Turn the pages with a click or the arrow keys.'),
      keywords: ['full screen', 'fullscreen', 'present', 'presentation', 'slideshow', 'slides', 'show', 'preview', 'projector', 'view', 'play'],
      needsDocument: true,
      run: c.fullScreen,
    },
    {
      id: 'many-on-a-sheet',
      group: 'Design',
      extra: true,
      title: t('Many on one sheet of paper…'),
      description: t('Fill a sheet of paper with as many of your cards, labels or tickets as fit, with lines that show where to cut.'),
      keywords: ['business cards', 'cards', 'labels', 'stickers', 'tickets', 'name tags', 'place cards', 'n-up', 'imposition', 'gang', 'sheet', 'avery', 'print many', 'repeat', 'cut'],
      needsDocument: true,
      run: () => c.sheets('many'),
    },
    {
      id: 'booklet',
      group: 'Design',
      extra: true,
      title: t('Print a folded booklet…'),
      description: t('Print your pages as a little book: two on each side of the paper, in the right order for folding in the middle. It can open from the right for Hebrew and Yiddish.'),
      keywords: ['booklet', 'book', 'fold', 'bencher', 'program', 'pamphlet', 'zine', 'staple', 'saddle stitch', 'kuntres', 'imposition', 'both sides', 'duplex'],
      needsDocument: true,
      run: () => c.sheets('booklet'),
    },
    {
      id: 'download-picked',
      group: 'Design',
      extra: true,
      title: t('Download just this…'),
      description: t('Save only what is picked, with nothing around it: a logo, a drawing or a cut-out photo.'),
      keywords: ['export selection', 'export layer', 'save selected', 'only this', 'logo', 'transparent', 'see-through', 'cut out', 'sticker', 'asset'],
      needsDocument: true,
      disabledReason: doc && !active ? t('Pick something first: click it with Arrange.') : undefined,
      run: c.downloadPicked,
    },
    {
      id: 'download-pdf',
      group: 'Design',
      extra: true,
      title: t('Download as PDF…'),
      description: t('Save your design as a PDF page, ready to print at home or at a print shop, or to send. Text stays sharp.'),
      keywords: ['pdf', 'print', 'printer', 'print shop', 'paper', 'bleed', 'crop marks', 'cut', 'send', 'email', 'document'],
      needsDocument: true,
      run: c.downloadPdf,
    },
    {
      id: 'download-svg',
      group: 'Design',
      extra: true,
      title: t('Download as SVG…'),
      description: t('Save your design as an SVG file: shapes and words stay sharp at any size and can be changed in other design programs.'),
      keywords: ['svg', 'vector', 'logo', 'icon', 'sharp', 'scalable', 'illustrator', 'website', 'web'],
      needsDocument: true,
      run: c.downloadSvg,
    },
    {
      id: 'download-photoshop',
      group: 'Design',
      extra: true,
      title: t('Download for Photoshop…'),
      description: t('Save your design as a PSD file that opens in Photoshop with every layer kept apart.'),
      keywords: ['psd', 'photoshop', 'adobe', 'layers', 'send to designer', 'print shop'],
      needsDocument: true,
      run: () => c.downloadAs('psd'),
    },
    {
      id: 'video-studio',
      group: 'Video',
      title: t('Make a video'),
      description: t('Turn your design into a video: each page is a scene, and things come in, go out and move. Press again to go back to designing.'),
      keywords: ['video', 'animation', 'animate', 'movie', 'film', 'clip', 'motion', 'timeline', 'scenes', 'transition', 'mp4', 'animaker', 'reel', 'story'],
      needsDocument: true,
      run: () => c.videoStudio(),
    },
    {
      id: 'more-shapes',
      group: 'Add',
      title: t('Hearts, arrows, speech bubbles and more shapes…'),
      description: t('Opens the ready shapes: signs, speech bubbles, arrows, badges and labels. Pick one, then drag on the page to draw it.'),
      keywords: ['shape', 'shapes', 'heart', 'star', 'arrow', 'speech bubble', 'callout', 'thought bubble', 'cloud', 'block arrow', 'check mark', 'tick', 'x mark', 'lightning', 'moon', 'drop', 'leaf', 'flower', 'egg', 'gear', 'cog', 'burst', 'starburst', 'badge', 'seal', 'shield', 'ribbon', 'banner', 'bookmark', 'price tag', 'ticket', 'coupon', 'ring', 'donut', 'half circle', 'semicircle', 'pie', 'arch', 'diamond', 'parallelogram', 'trapezoid', 'plus', 'frame', 'custom shape'],
      needsDocument: true,
      run: () => c.readyShapes(),
    },
    {
      id: 'add-object',
      group: 'Add',
      title: t('Add an object or icon…'),
      description: t('Pick from hundreds of plain drawings of things, like a tree, a car or a cake, and add one as a shape you can color and move.'),
      keywords: ['icon', 'icons', 'emoji', 'object', 'objects', 'clipart', 'clip art', 'sticker', 'symbol', 'drawing', 'element', 'graphic', 'library'],
      needsDocument: true,
      run: () => c.addObject(),
    },
    {
      id: 'add-character',
      group: 'Video',
      title: t('Add a talking character…'),
      description: t('A drawn man or boy, fully dressed, whose mouth moves with a voice you add or record. Chassidim, a grandfather, a boy and more.'),
      keywords: ['character', 'characters', 'avatar', 'cartoon', 'talking', 'lip sync', 'lipsync', 'chassid', 'hasid', 'speaker', 'animaker', 'puppet'],
      needsDocument: true,
      run: () => c.addCharacter(),
    },
    {
      id: 'add-scenes',
      group: 'Video',
      title: t('Make scenes from photos and clips…'),
      description: t('Pick photos and videos from your computer. Each one becomes a scene of a video, filling the page, in order. Good for a slideshow, or for joining clips.'),
      keywords: ['slideshow', 'slide show', 'video clip', 'clips', 'join videos', 'merge videos', 'combine', 'import video', 'footage', 'montage', 'film', 'mp4', 'mov'],
      needsDocument: true,
      run: () => c.addScenes(),
    },
    {
      id: 'download-video',
      group: 'Video',
      title: t('Download video…'),
      description: t('Make an MP4 video file of your design, with its moves and scene changes, right here in your browser.'),
      keywords: ['mp4', 'video', 'export video', 'render', 'save video', 'movie', 'webm'],
      needsDocument: true,
      run: () => c.downloadVideo(),
    },
    {
      id: 'download-gif',
      group: 'Video',
      extra: true,
      title: t('Download as a moving picture…'),
      description: t('Save your design as a GIF. With several pages, it plays them one after another, like a little film.'),
      keywords: ['gif', 'animation', 'animated', 'moving', 'film', 'frames', 'loop', 'slideshow', 'sticker'],
      needsDocument: true,
      run: () => c.downloadAs('gif'),
    },
    {
      id: 'download-webp',
      group: 'Design',
      extra: true,
      title: t('Download as WebP…'),
      description: t('Save your design as a WebP picture: small files that stay sharp and can be see-through. Great for websites.'),
      keywords: ['webp', 'web', 'website', 'small', 'compress', 'fast'],
      needsDocument: true,
      run: () => c.downloadAs('webp'),
    },
    {
      id: 'change-many-photos',
      group: 'Photo',
      extra: true,
      title: t('Change many photos at once…'),
      description: t('Do the same thing to a whole folder of photos: the look of the picked photo, the background taken away, the same shape or a smaller size. You get them all back in one zip file.'),
      keywords: ['batch', 'many photos', 'all photos', 'folder', 'bulk', 'actions', 'automate', 'resize all', 'same look', 'watermark', 'convert', 'remove background all'],
      run: c.changeManyPhotos,
    },
    {
      id: 'add-link',
      group: 'Layers',
      extra: true,
      title: t('Link to a website…'),
      description: t('Make what is picked open a website, or write an email, when someone clicks it in the downloaded PDF.'),
      keywords: ['link', 'hyperlink', 'url', 'website', 'web', 'click', 'button', 'email', 'mailto', 'interactive pdf'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.addLink,
    },
    {
      id: 'page-ideas',
      group: 'Pages',
      title: t('Booklet or sheet…'),
      description: t('Pick how the pages are arranged, one by one or side by side like an open book, and make it your own. Next week, only put in the new words.'),
      keywords: ['booklet', 'sheet', 'layout', 'layout ideas', 'page layout', 'double page', 'spread', 'columns', 'newsletter', 'newspaper', 'magazine', 'bulletin', 'weekly', 'kuntres', 'both sides', 'long text', 'text boxes', 'master page', 'template'],
      run: c.pageIdeas,
    },
    {
      id: 'fill-words',
      group: 'Pages',
      title: t('Fill in the words…'),
      description: t('All the words of your design in one list. Paste this week’s words over last week’s, and get a new sheet or booklet with the same design.'),
      keywords: ['weekly', 'every week', 'refill', 'again', 'booklet', 'sheet', 'newsletter', 'bulletin', 'parsha', 'template', 'content', 'replace text', 'new issue', 'copyfit', 'fit text', 'form'],
      needsDocument: true,
      run: c.fillWords,
    },
    {
      id: 'make-from-list',
      group: 'Pages',
      title: t('Make one for each…'),
      description: t('Make the page again for every line of a list, each with its own words: name tags, certificates, place cards and invitations.'),
      keywords: ['data merge', 'mail merge', 'merge', 'list', 'names', 'name tags', 'certificates', 'badges', 'csv', 'spreadsheet', 'excel', 'invitations', 'place cards', 'labels', 'variable data'],
      needsDocument: true,
      run: c.makeFromList,
    },
    {
      id: 'download-project',
      group: 'Design',
      title: t('Download project…'),
      description:
        t('Save your design with all its layers as a project file. Open it again later to keep editing, or on another computer.'),
      keywords: ['save project', 'project', 'layers', 'backup', 'keep editing', 'later', 'another computer', 'move', 'file'],
      needsDocument: true,
      run: c.downloadProject,
    },
    {
      id: 'save-as-layout',
      group: 'Design',
      title: t('Keep as my layout'),
      description: t('Keeps the design you have open as a layout, so you can start new designs from it. Find it in Ready layouts, under Mine.'),
      keywords: ['template', 'save template', 'save as template', 'my templates', 'layout', 'reuse', 'start from', 'copy', 'again', 'same design'],
      needsDocument: true,
      run: c.saveAsLayout,
    },
    {
      id: 'rename',
      group: 'Design',
      title: t('Rename design…'),
      description: t("Change your design's name. You'll see it under Your designs, and it becomes the file name when you download."),
      keywords: ['rename', 'name', 'title', 'call', 'label'],
      needsDocument: true,
      run: c.renameDesign,
    },
    {
      id: 'help',
      group: 'Design',
      title: t('Help: which tool do I need?'),
      description: t('Find the right tool for what you want to do, and see what each tool does, when to use it and how. Photoshop, Illustrator and InDesign words work too.'),
      keywords: ['help', 'how', 'how to', 'tutorial', 'learn', 'guide', 'explain', 'which tool', 'what does', 'manual', 'question', 'photoshop', 'illustrator', 'indesign'],
      shortcut: 'F1',
      run: c.help,
    },
    {
      id: 'lessons',
      group: 'Design',
      title: t('Lessons'),
      description: t('Short lessons where you make something real, one small step at a time. A guide talks you through it, and shows you when you are stuck.'),
      keywords: ['lesson', 'lessons', 'tour', 'guided', 'tutorial', 'learn', 'intro', 'introduction', 'walkthrough', 'show me', 'teach', 'beginner', 'start', 'practice', 'course', 'how to', 'step by step'],
      run: c.lessons,
    },
    {
      id: 'earlier-versions',
      group: 'Design',
      title: t('Earlier versions…'),
      description: t('See how this design looked earlier today or on other days, and go back to any of them. How it is now is kept too.'),
      keywords: ['version', 'versions', 'history', 'earlier', 'restore', 'go back', 'older', 'backup', 'revert', 'lost', 'recover', 'yesterday'],
      needsDocument: true,
      run: c.earlierVersions,
    },
    {
      id: 'install',
      group: 'Design',
      title: t('Install as an app'),
      description:
        t('Put Pixel Studio on your computer, phone or tablet with its own icon on the desktop or home screen. It opens in its own window, like any other program, and works without internet.'),
      keywords: ['install', 'app', 'desktop', 'program', 'offline', 'start menu', 'dock', 'shortcut', 'application', 'download', 'home screen', 'icon', 'phone', 'tablet', 'iphone', 'ipad', 'android'],
      run: c.installApp,
    },
    {
      id: 'close',
      group: 'Design',
      title: t('Close design'),
      description: t('Close this design and go back to the start. It stays in this browser, so you can open it again from Your designs.'),
      keywords: ['close', 'exit', 'finish', 'done', 'start over', 'home', 'my designs', 'old design', 'open my design', 'saved designs', 'go back'],
      needsDocument: true,
      run: c.close,
    },
    {
      id: 'undo',
      group: 'Edit',
      title: undoLabel ? t('Undo {step}', { step: inSentence(undoLabel) }) : t('Undo'),
      description: t('Take back your last change. Press again to keep going back.'),
      keywords: ['undo', 'back', 'oops', 'mistake', 'revert', 'take back'],
      shortcut: shortcut('mod', 'Z'),
      needsDocument: true,
      disabledReason: undoLabel ? undefined : t('Nothing to undo yet.'),
      run: c.undo,
    },
    {
      id: 'redo',
      group: 'Edit',
      title: redoLabel ? t('Redo {step}', { step: inSentence(redoLabel) }) : t('Redo'),
      description: t('Bring back a change you just undid.'),
      keywords: ['redo', 'again', 'forward', 'bring back'],
      shortcut: shortcut('mod', 'shift', 'Z'),
      needsDocument: true,
      disabledReason: redoLabel ? undefined : t('Nothing to redo. Redo works right after you undo.'),
      run: c.redo,
    },
    {
      id: 'copy',
      group: 'Edit',
      title: t('Copy'),
      description: t('Copy what is picked, or the selected part of a picture, so you can paste it here, on another page or in another design.'),
      keywords: ['copy', 'duplicate', 'clipboard'],
      shortcut: shortcut('mod', 'C'),
      needsDocument: true,
      run: c.copy,
    },
    {
      id: 'cut',
      group: 'Edit',
      title: t('Cut'),
      description: t('Copy what is picked, or the selected part, and take it away, so you can paste it somewhere else.'),
      keywords: ['cut', 'scissors', 'take out', 'remove and paste'],
      shortcut: shortcut('mod', 'X'),
      needsDocument: true,
      disabledReason: doc && !doc.selection && !active ? t(NOTHING_SELECTED) : undefined,
      run: c.cut,
    },
    {
      id: 'paste',
      group: 'Edit',
      title: t('Paste'),
      description: t('Put in what you copied. Pictures, words and spreadsheet rows copied in other programs can be pasted too.'),
      keywords: ['paste', 'insert', 'put', 'clipboard', 'from word', 'from excel', 'spreadsheet', 'paste text', 'paste table'],
      shortcut: shortcut('mod', 'V'),
      run: c.paste,
    },
    {
      id: 'copy-picture',
      group: 'Edit',
      extra: true,
      title: t('Copy the page as a picture'),
      description: t('Copy this page just as it looks, to paste into a message, an email or a document in another program.'),
      keywords: ['copy merged', 'copy image', 'copy picture', 'screenshot', 'clipboard', 'paste into word', 'whatsapp', 'email', 'send', 'share'],
      needsDocument: true,
      run: c.copyAsPicture,
    },
    {
      id: 'copy-look',
      group: 'Edit',
      title: t('Copy the look'),
      description: t('Remember how the picked thing looks (its colors, outline, shadow and how solid it is), to give the same look to other things.'),
      keywords: ['copy style', 'copy look', 'copy format', 'format painter', 'eyedropper', 'same look', 'match style', 'copy effects'],
      shortcut: shortcut('mod', 'alt', 'C'),
      needsDocument: true,
      disabledReason: doc && !active ? t('Pick something first: click it with Arrange.') : undefined,
      run: c.copyLook,
    },
    {
      id: 'paste-look',
      group: 'Edit',
      title: t('Paste the look'),
      description: t('Give the picked things the look you copied. They keep their own place, size, words and pictures.'),
      keywords: ['paste style', 'paste look', 'paste format', 'apply style', 'same look', 'match style', 'paste effects'],
      shortcut: shortcut('mod', 'alt', 'V'),
      needsDocument: true,
      disabledReason: doc ? (c.pasteLookBlocked() ?? undefined) : undefined,
      run: c.pasteLook,
    },
    {
      id: 'find-and-change',
      group: 'Edit',
      title: t('Find and change words…'),
      description: t('Find words in every text and table, on every page, and change them all at once, like a name or a date that changed. Words keep their font and color.'),
      keywords: ['find', 'replace', 'find and replace', 'change', 'search', 'words', 'text', 'spelling', 'typo', 'everywhere', 'all'],
      shortcut: shortcut('mod', 'F'),
      needsDocument: true,
      disabledReason: doc && !hasWords(doc) ? t('There are no words on this design yet. Add some with Text first.') : undefined,
      run: c.findAndChange,
    },
    {
      id: 'select-all',
      group: 'Select',
      title: t('Select all'),
      description: t('With Arrange, pick everything on your design. With the other tools, select the whole design.'),
      keywords: ['select all', 'everything', 'whole', 'pick all', 'all things'],
      shortcut: shortcut('mod', 'A'),
      needsDocument: true,
      run: c.selectAll,
    },
    {
      id: 'deselect',
      group: 'Select',
      title: t('Let go'),
      description: t('Clear the selection, so you can work on the whole design again.'),
      keywords: ['deselect', 'select none', 'clear selection', 'unselect', 'nothing', 'let go', 'marching ants', 'stop selecting'],
      shortcut: shortcut('mod', 'D'),
      needsDocument: true,
      disabledReason: noSelection && t('Nothing is selected.'),
      run: c.deselect,
    },
    {
      id: 'invert',
      group: 'Select',
      extra: true,
      title: t('Select everything else'),
      description: t('Swap what is selected and what is not.'),
      keywords: ['invert', 'reverse', 'opposite', 'swap', 'everything else'],
      needsDocument: true,
      run: c.invert,
    },
    {
      id: 'select-main-thing',
      group: 'Select',
      title: t('Select main thing'),
      description: t('AI finds what your design or photo is mostly of (a person, a pet, a cup) and selects it right to its edges. Press Swap after it to select the background instead.'),
      keywords: ['select subject', 'subject', 'main thing', 'object', 'person', 'foreground', 'background', 'select background', 'cut out', 'smart select', 'auto select', 'ai'],
      needsDocument: true,
      run: c.selectMainThing,
    },
    {
      id: 'select-sky',
      group: 'Select',
      title: t('Select the sky'),
      description: t('Finds the sky in your photo, clouds and all, and selects it, so you can make just the sky bluer, darker or warmer with Adjust (pro: Select Sky). Press Swap after it to select everything but the sky.'),
      keywords: ['select sky', 'sky', 'sky replacement', 'replace sky', 'clouds', 'blue sky', 'sunset', 'horizon', 'landscape', 'smart select', 'auto select'],
      needsDocument: true,
      run: c.selectSky,
    },
    {
      id: 'select-shape',
      group: 'Select',
      title: t('Select its shape'),
      description: t('Select exactly the parts of the picked thing that show, so you can fill, copy or change just them.'),
      keywords: ['load selection', 'selection from layer', 'layer transparency', 'transparency mask', 'select pixels', 'select layer', 'outline of layer', 'shape of'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.selectLayerShape,
    },
    {
      id: 'fill',
      group: 'Select',
      title: t('Fill with color'),
      description: t('Fill the selected area of the selected layer with your current color. With nothing selected, fills the whole layer.'),
      keywords: ['fill', 'bucket', 'paint area', 'color in', 'flood'],
      shortcut: shortcut('alt', 'Backspace'),
      needsDocument: true,
      run: c.fill,
    },
    {
      id: 'delete-area',
      group: 'Select',
      extra: true,
      title: t('Delete selected area'),
      description: t('Erase everything inside the selection on the selected layer.'),
      keywords: ['delete', 'erase area', 'clear', 'remove', 'cut out'],
      shortcut: 'Delete',
      needsDocument: true,
      disabledReason: noSelection,
      run: c.deleteArea,
    },
    {
      id: 'to-new-layer',
      group: 'Select',
      extra: true,
      title: t('Copy to new layer'),
      description: t('Copy the selected part of the layer onto a new layer of its own, so you can move or change it separately.'),
      keywords: ['new layer from selection', 'separate', 'cut out', 'sticker', 'extract'],
      shortcut: shortcut('mod', 'J'),
      needsDocument: true,
      run: c.toNewLayer,
    },
    {
      id: 'center',
      group: 'Select',
      title: t('Center on design'),
      description: t('Move the selected part (or what is on the selected layer) so it sits exactly in the middle of your design.'),
      keywords: ['center', 'middle', 'align', 'centre'],
      needsDocument: true,
      run: c.center,
    },
    {
      id: 'layer-new',
      group: 'Layers',
      title: t('New layer'),
      description: t('Add an empty drawing above the selected layer. Painting makes one by itself when it needs to.'),
      keywords: ['add layer', 'new sheet', 'transparent layer', 'layer'],
      needsDocument: true,
      run: c.layerAdd,
    },
    {
      id: 'layer-duplicate',
      group: 'Layers',
      title: t('Duplicate layer'),
      description: t('Make an exact copy of the selected layer, placed right above it.'),
      keywords: ['copy layer', 'clone', 'duplicate'],
      shortcut: shortcut('mod', 'J'),
      needsDocument: true,
      run: c.layerDuplicate,
    },
    {
      id: 'layer-up',
      group: 'Layers',
      title: t('Bring forward'),
      description: t('Move the selected thing one step toward the front, over the one above it.'),
      keywords: ['move layer up', 'raise', 'front', 'arrange', 'order', 'on top', 'over'],
      shortcut: shortcut('mod', ']'),
      needsDocument: true,
      disabledReason: noLayerPicked ?? atFront,
      run: c.layerUp,
    },
    {
      id: 'layer-down',
      group: 'Layers',
      title: t('Send backward'),
      description: t('Move the selected thing one step toward the back, behind the one below it.'),
      keywords: ['move layer down', 'lower', 'back', 'behind', 'arrange', 'order', 'under'],
      shortcut: shortcut('mod', '['),
      needsDocument: true,
      disabledReason: noLayerPicked ?? atBack,
      run: c.layerDown,
    },
    {
      id: 'layer-join',
      group: 'Layers',
      title: t('Join into one layer'),
      description: t('Join the picked layers, or the selected layer and the one below it, into one picture layer that looks just the same. You can undo this.'),
      keywords: ['merge', 'merge layers', 'merge down', 'flatten', 'combine layers', 'join layers', 'one layer', 'stamp'],
      shortcut: shortcut('mod', 'E'),
      needsDocument: true,
      disabledReason: noLayerPicked ?? joinBlocker,
      run: c.layerJoin,
    },
    {
      id: 'layer-front',
      group: 'Layers',
      extra: true,
      title: t('Bring to front'),
      description: t('Put the selected thing in front of everything else.'),
      keywords: ['front', 'top', 'on top', 'over everything', 'arrange', 'order', 'raise'],
      shortcut: shortcut('mod', 'shift', ']'),
      needsDocument: true,
      disabledReason: noLayerPicked ?? atFront,
      run: c.layerToFront,
    },
    {
      id: 'layer-back',
      group: 'Layers',
      extra: true,
      title: t('Send to back'),
      description: t('Put the selected thing behind everything else (the page always stays at the very back).'),
      keywords: ['back', 'bottom', 'behind everything', 'arrange', 'order', 'lower'],
      shortcut: shortcut('mod', 'shift', '['),
      needsDocument: true,
      disabledReason: noLayerPicked ?? atBack,
      run: c.layerToBack,
    },
    {
      id: 'layer-visibility',
      group: 'Layers',
      extra: true,
      title: active && !active.visible ? t('Show layer') : t('Hide layer'),
      description: t('Hide or show the selected layer. Hidden layers are left out when you download.'),
      keywords: ['hide', 'show', 'visible', 'invisible', 'eye'],
      needsDocument: true,
      run: c.layerToggle,
    },
    {
      id: 'layer-delete',
      group: 'Layers',
      title: t('Delete layer'),
      description: t('Remove the selected layer and everything on it. You can undo this.'),
      keywords: ['remove layer', 'delete', 'trash', 'throw away'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.layerDelete,
    },
    {
      id: 'make-copies',
      group: 'Layers',
      title: t('Make copies…'),
      description: t('Copies of the picked thing in a row, a grid or around a circle, or a mirror image beside it, like a border of stars or the petals of a flower. You see them before you keep them.'),
      keywords: ['repeat', 'step and repeat', 'copies', 'copy', 'duplicate', 'many', 'row', 'grid', 'circle', 'radial', 'around', 'pattern', 'mirror', 'symmetry', 'border', 'flower', 'tile'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.makeCopies,
    },
    {
      id: 'make-brush',
      group: 'Brush',
      title: t('Make a brush'),
      description: t('Turns what is picked on your design (a star, a leaf you drew, a word) into a brush that paints a trail of it.'),
      keywords: ['define brush', 'brush preset', 'custom brush', 'brush shape', 'stamp', 'own brush', 'my brush', 'brush tip', 'pattern brush', 'scatter brush'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.makeBrush,
    },
    {
      id: 'build-shape',
      group: 'Layers',
      extra: true,
      title: t('Build a shape…'),
      description: t('Where shapes cross, they fall into pieces. Join the pieces you want into one shape, and take away the rest.'),
      keywords: ['shape builder', 'pathfinder', 'divide', 'merge', 'pieces', 'logo', 'combine', 'boolean', 'live paint', 'build', 'join shapes', 'take away'],
      needsDocument: true,
      disabledReason: doc && !(organize.picked && organize.picked.length > 1) ? t('Pick two or more shapes that overlap first: hold Shift and click each one.') : undefined,
      run: c.buildShape,
    },
    {
      id: 'logo-colors',
      group: 'Layers',
      extra: true,
      title: t('Change all colors…'),
      description: t('Try colors that go together on everything picked, mix them up, or slide them all at once.'),
      keywords: ['recolor', 'recolor artwork', 'palette', 'color scheme', 'swatch', 'harmony', 'logo', 'theme', 'color theme', 'random colors', 'shuffle colors'],
      needsDocument: true,
      run: () => c.logoTool('colors'),
    },
    {
      id: 'logo-bend',
      group: 'Layers',
      extra: true,
      title: t('Bend together…'),
      description: t('Bends the words and shapes as one: an arch, a wave, a bulge and more.'),
      keywords: ['envelope', 'distort', 'warp', 'arc', 'arch', 'bend', 'wave', 'flag', 'bulge', 'logo', 'words', 'make with warp'],
      needsDocument: true,
      run: () => c.logoTool('bend'),
    },
    {
      id: 'logo-side',
      group: 'Layers',
      extra: true,
      title: t('3D side…'),
      description: t('Makes it look like a thick solid block, or gives it a long shadow.'),
      keywords: ['3d', 'extrude', 'depth', 'block letters', 'long shadow', 'thick', 'logo', '3d text', '3d words', 'emboss'],
      needsDocument: true,
      run: () => c.logoTool('side'),
    },
    {
      id: 'logo-files',
      group: 'Design',
      extra: true,
      title: t('Logo files…'),
      description: t('All the files shops and websites ask for, in one zip: full color, black, white, one color and small icons.'),
      keywords: ['logo', 'logo package', 'export', 'svg', 'png', 'pdf', 'vector', 'black and white', 'one color', 'favicon', 'icon', 'asset export', 'brand', 'zip'],
      needsDocument: true,
      run: c.logoFiles,
    },
    {
      id: 'steps-between',
      group: 'Layers',
      extra: true,
      title: t('Steps between…'),
      description: t('Shapes in between the two picked ones, slowly turning one into the other: place, size, color and even shape. Good for color ramps, rainbows and 3D letters. You see them before you keep them.'),
      keywords: ['blend', 'blend tool', 'make blend', 'morph', 'tween', 'in between', 'steps', 'transition', 'ramp', 'rainbow', '3d', 'extrude', 'shape blend'],
      needsDocument: true,
      disabledReason: doc && !stepPair(doc, organize.picked ?? (active ? [active.id] : [])) ? t('Pick two shapes first: hold Shift and click both.') : undefined,
      run: c.stepsBetween,
    },
    {
      id: 'linked-copy',
      group: 'Layers',
      extra: true,
      title: t('Linked copy'),
      description: t('A copy that changes together with the picked thing: change the color, shape or words of one, and the other changes too. Each keeps its own place and size.'),
      keywords: ['symbol', 'symbols', 'instance', 'linked', 'link', 'component', 'smart object', 'clone', 'copy', 'duplicate', 'change together', 'same'],
      needsDocument: true,
      disabledReason: noLayerPicked ?? (active && !canLink(active) ? t('Only shapes and words can change together. Photos and drawings are copied with Duplicate.') : undefined),
      run: c.linkedCopy,
    },
    {
      id: 'unlink-copies',
      group: 'Layers',
      extra: true,
      title: t('Stop changing together'),
      description: t('The picked thing changes on its own again, and the copies it was linked with no longer follow it.'),
      keywords: ['unlink', 'break link', 'detach', 'expand symbol', 'own', 'separate', 'symbol', 'instance'],
      needsDocument: true,
      disabledReason: noLayerPicked ?? (active && !active.linked ? t('The picked thing is not a linked copy.') : undefined),
      run: c.unlinkCopies,
    },
    {
      id: 'keep-together',
      group: 'Layers',
      title: t('Keep together'),
      description: t('Make the picked things one: they are picked, moved and resized together. Double-click a part to change just it.'),
      keywords: ['group', 'combine', 'join', 'together', 'one'],
      shortcut: shortcut('mod', 'G'),
      needsDocument: true,
      disabledReason: organize.keepTogether ?? undefined,
      run: c.keepTogether,
    },
    {
      id: 'words-along-shape',
      group: 'Layers',
      extra: true,
      title: t('Words along a shape'),
      description: t('Runs the picked text along the edge of the shape picked with it, like words around a round badge. To bend text into an arch, use Bend in the Text panel.'),
      keywords: ['curve', 'curved', 'circle', 'arc', 'bend', 'path', 'around', 'round', 'badge', 'logo'],
      needsDocument: true,
      disabledReason: organize.alongShape ?? undefined,
      run: c.wordsAlongShape,
    },
    {
      id: 'take-apart',
      group: 'Layers',
      title: t('Take apart'),
      description: t('Let the parts of something kept together be picked and moved on their own again.'),
      keywords: ['ungroup', 'separate', 'split', 'apart', 'break'],
      shortcut: shortcut('mod', 'shift', 'G'),
      needsDocument: true,
      disabledReason: organize.takeApart ?? undefined,
      run: c.takeApart,
    },
    {
      id: 'collage',
      group: 'Photo',
      title: t('Photo collage…'),
      description: t('Lays photos out neatly together on the page, each cropped around its main thing. Takes the picked photos, or every photo on the page, or lets you choose some.'),
      keywords: ['collage', 'photo grid', 'grid', 'mosaic', 'album', 'photos together', 'several photos', 'contact sheet', 'picture package', 'gallery', 'scrapbook', 'lay out photos', 'gridify'],
      needsDocument: true,
      run: c.collage,
    },
    {
      id: 'tidy-up',
      group: 'Layers',
      title: t('Tidy up'),
      description: t('Put the picked things in a neat row or column, with even gaps between them, lined up through their middles.'),
      keywords: ['tidy', 'neat', 'distribute', 'align', 'even', 'row', 'column', 'arrange'],
      needsDocument: true,
      disabledReason: organize.picked ? undefined : pickSeveral,
      run: c.tidyUp,
    },
    ...LINE_UPS.map(({ edge, title, description, keywords }): Action => ({
      id: `line-up-${edge}`,
      group: 'Line up',
      title: t(title),
      description: t(description),
      keywords: [...keywords, 'line up', 'align', 'arrange'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: () => c.lineUp(edge),
    })),
    {
      id: 'space-across',
      group: 'Line up',
      title: t('Space evenly across'),
      description: t('Make the gaps between three or more picked things the same, left to right. The first and last stay put.'),
      keywords: ['distribute horizontally', 'even', 'spacing', 'gaps', 'spread'],
      needsDocument: true,
      disabledReason: organize.picked ? undefined : pickSeveral,
      run: () => c.spreadOut('x'),
    },
    {
      id: 'space-down',
      group: 'Line up',
      title: t('Space evenly down'),
      description: t('Make the gaps between three or more picked things the same, top to bottom. The first and last stay put.'),
      keywords: ['distribute vertically', 'even', 'spacing', 'gaps', 'spread'],
      needsDocument: true,
      disabledReason: organize.picked ? undefined : pickSeveral,
      run: () => c.spreadOut('y'),
    },
    ...MATCH_SIZES.map(({ id, side, title, description, keywords }): Action => ({
      id,
      group: 'Line up',
      title: t(title),
      description: t(description),
      keywords: [...keywords, 'same size', 'match size', 'equal', 'resize'],
      needsDocument: true,
      disabledReason: organize.picked ? undefined : pickSeveral,
      run: () => c.matchSize(side),
    })),
    {
      id: 'pick-same-kind',
      group: 'Layers',
      extra: true,
      title: t('Pick everything of this kind'),
      description: t('Picks all the photos, all the words, all the shapes or all the lines on this page, like the thing you picked.'),
      keywords: ['select same', 'select similar', 'all photos', 'all text', 'all shapes', 'pick all', 'same kind'],
      needsDocument: true,
      disabledReason: canPickLike(active, 'kind') ? undefined : pickFirst,
      run: () => c.pickLike('kind'),
    },
    {
      id: 'pick-same-color',
      group: 'Layers',
      extra: true,
      title: t('Pick everything in this color'),
      description: t('Picks everything on this page that has the same color as the thing you picked, so you can change them all at once.'),
      keywords: ['select same', 'same fill color', 'select similar', 'same color', 'change all colors', 'recolor'],
      needsDocument: true,
      disabledReason: canPickLike(active, 'color') ? undefined : pickFirst,
      run: () => c.pickLike('color'),
    },
    {
      id: 'pick-same-font',
      group: 'Layers',
      extra: true,
      title: t('Pick all words in this font'),
      description: t('Picks all the words on this page that have the same font as the words you picked, so you can change them all at once.'),
      keywords: ['select same', 'same font', 'select similar', 'change all fonts'],
      needsDocument: true,
      disabledReason: canPickLike(active, 'font') ? undefined : t('Pick some words first.'),
      run: () => c.pickLike('font'),
    },
    {
      id: 'lock',
      group: 'Layers',
      title: active?.locked ? t('Unlock layer') : t('Lock layer'),
      description: active?.locked ? t('Let this layer be picked and moved again.') : t('Keep it where it is, so it can’t be moved or changed by accident.'),
      keywords: ['lock', 'unlock', 'freeze', 'fix in place', 'protect', 'pin'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.lock,
    },
    {
      id: 'unlock-all',
      group: 'Layers',
      extra: true,
      title: t('Unlock everything'),
      description: t('Lets everything that is locked on this page be picked and moved again.'),
      keywords: ['unlock all', 'unlock', 'locked'],
      needsDocument: true,
      disabledReason: doc?.layers.some((l) => l.locked) ? undefined : t('Nothing on this page is locked.'),
      run: c.unlockAll,
    },
    {
      id: 'resize-design',
      group: 'Whole design',
      title: t('Resize design…'),
      description: t('Make the whole design, with every layer, bigger or smaller.'),
      keywords: ['resize', 'image size', 'scale', 'bigger', 'smaller', 'dimensions', 'pixels', 'shrink', 'enlarge', 'inches', 'print size', 'dpi', 'ppi', 'resolution'],
      needsDocument: true,
      run: c.resizeDesign,
    },
    {
      id: 'crop-to-selection',
      group: 'Whole design',
      extra: true,
      title: t('Crop to selection'),
      description: t('Cut the design down to the selected area. Nothing is thrown away, so you can undo it.'),
      keywords: ['crop', 'trim', 'cut down', 'selection'],
      needsDocument: true,
      disabledReason: noSelection,
      run: c.cropToSelection,
    },
    {
      id: 'rotate-design-left',
      group: 'Whole design',
      title: t('Turn design left'),
      description: t('Turn the whole design a quarter turn to the left.'),
      keywords: ['rotate', 'turn', 'left', 'counterclockwise', 'sideways', 'portrait', 'landscape'],
      needsDocument: true,
      run: () => c.rotateDesign(-1),
    },
    {
      id: 'rotate-design-right',
      group: 'Whole design',
      title: t('Turn design right'),
      description: t('Turn the whole design a quarter turn to the right.'),
      keywords: ['rotate', 'turn', 'right', 'clockwise', 'sideways', 'portrait', 'landscape'],
      needsDocument: true,
      run: () => c.rotateDesign(1),
    },
    {
      id: 'add-page',
      group: 'Pages',
      title: t('Add page'),
      description: t('Add an empty page after this one, the same size, for booklets, menus and cards. A PDF download has every page.'),
      keywords: ['page', 'add page', 'new page', 'pages', 'booklet', 'menu', 'brochure', 'magazine', 'book', 'card', 'multi', 'more pages'],
      needsDocument: true,
      run: c.addPage,
    },
    {
      id: 'fill-pages',
      group: 'Pages',
      extra: true,
      title: t('Go on over new pages'),
      description: t('Ends a long text at the bottom of its page and adds as many pages as the rest of it needs. The words keep running from page to page when you change them.'),
      keywords: ['autoflow', 'auto flow', 'smart text reflow', 'long text', 'story', 'overflow', 'overset', 'more pages', 'book', 'chapter', 'fill pages', 'thread'],
      needsDocument: true,
      disabledReason: noLayerPicked ?? (active?.kind !== 'text' ? t('Pick a text first.') : doc && runsOffPage(doc, active) ? undefined : t('This text fits on its page.')),
      run: c.fillPages,
    },
    {
      id: 'other-sizes',
      group: 'Pages',
      title: t('Make other sizes…'),
      description: t('Make this page again at other sizes, like a phone story, a post and a banner. Everything is moved to fit each size, and each one becomes a new page. Pro programs call this alternate layouts or magic resize.'),
      keywords: ['resize', 'other sizes', 'sizes', 'alternate layout', 'alternate layouts', 'magic resize', 'story', 'post', 'banner', 'instagram', 'social', 'formats', 'adapt', 'many sizes', 'responsive', 'artboards'],
      needsDocument: true,
      run: c.otherSizes,
    },
    {
      id: 'page-layout',
      group: 'Pages',
      title: t('Margins and columns…'),
      description: t('Faint lines for space around the edge and columns, that things click to as you move them. They are never printed.'),
      keywords: ['margin', 'margins', 'columns', 'column', 'guides', 'guide', 'grid', 'layout', 'gutter', 'edge', 'border', 'line up'],
      needsDocument: true,
      run: c.pageLayout,
    },
    {
      id: 'every-page',
      group: 'Pages',
      title: active?.everyPage ? t('Only on this page') : t('Show on every page'),
      description: active?.everyPage
        ? t('Keep the picked thing on this page only, and take it off the other pages.')
        : t('Put the picked thing on every page, like a logo or a heading at the top. Change it on any page and it changes on all of them.'),
      keywords: ['every page', 'all pages', 'master', 'master page', 'parent page', 'repeat', 'header', 'footer', 'logo', 'same on every page', 'template'],
      needsDocument: true,
      disabledReason: noLayerPicked ?? (active?.kind === 'text' && active.flow ? t('Text that runs on from box to box can’t be the same on every page.') : undefined),
      run: c.everyPage,
    },
    {
      id: 'add-note',
      group: 'Pages',
      title: t('Add a note at the bottom of the page'),
      description: t('Puts a small number in the text where the cursor is, and a note with the same number at the bottom of the page. The numbers count by themselves, in digits or in letters (א ב ג).'),
      keywords: ['footnote', 'foot note', 'endnote', 'reference', 'citation', 'source', 'annotation', 'small number', 'mareh makom', 'haoros'],
      needsDocument: true,
      disabledReason: doc && active?.kind !== 'text' ? t('Click in a text first, where the number of the note should go.') : undefined,
      run: c.addNote,
    },
    {
      id: 'page-numbers',
      group: 'Pages',
      title: doc && hasPageNumbers(doc) ? t('Page number options') : t('Add page numbers'),
      description:
        doc && hasPageNumbers(doc)
          ? t('Choose how the pages count: 1 2 3, א ב ג or i ii iii, the first number, words before it, and no number on the first page.')
          : t('A number at the bottom of every page that counts itself: 1, 2, 3. Move it, or change its font and color, on any page.'),
      keywords: ['page number', 'page numbers', 'numbering', 'number pages', 'footer', 'folio', 'count', 'roman numerals', 'hebrew letters', 'start at'],
      needsDocument: true,
      run: c.pageNumbers,
    },
    {
      id: 'contents-list',
      group: 'Pages',
      extra: true,
      title: t('Contents list'),
      description: t('A list of the headings in your design, each with the number of its page. Headings are the words bigger than the rest. Make it again any time to bring it up to date.'),
      keywords: ['table of contents', 'toc', 'contents', 'index', 'chapters', 'headings', 'book', 'magazine', 'booklet'],
      needsDocument: true,
      run: c.contentsList,
    },
    {
      id: 'spreads',
      group: 'Pages',
      title: doc?.spreads ? t('See one page at a time') : t('See pages side by side'),
      description: t('Shows the pages that face each other in a booklet side by side, like an open book, so you can design both together. Click the other page to work on it.'),
      keywords: ['spread', 'spreads', 'facing pages', 'two pages', 'side by side', 'book', 'booklet', 'magazine', 'open book'],
      needsDocument: true,
      disabledReason: doc && pageCount(doc) < 3 && !doc.spreads ? t('Add pages first: pages face each other from the second page on.') : undefined,
      run: c.spreads,
    },
    {
      id: 'pages-from-file',
      group: 'Pages',
      title: t('Add pages from a file…'),
      description: t('Adds the pages of another design, a PDF, a Word document or photos after this page. Pick several files to join them all.'),
      keywords: ['pages', 'add pages', 'insert pages', 'place', 'import', 'merge pdf', 'join pdf', 'combine', 'join files', 'word', 'pdf', 'another design', 'append', 'put together'],
      needsDocument: true,
      run: c.pagesFromFile,
    },
    {
      id: 'copy-page',
      group: 'Pages',
      title: t('Copy this page'),
      description: t('Add a copy of this page, with everything on it, right after it.'),
      keywords: ['page', 'copy page', 'duplicate page', 'same page', 'repeat'],
      needsDocument: true,
      run: c.copyPage,
    },
    {
      id: 'page-earlier',
      group: 'Pages',
      extra: true,
      title: t('Move page earlier'),
      description: t('Move this page one place toward the start.'),
      keywords: ['page', 'move page', 'order', 'earlier', 'before', 'reorder'],
      needsDocument: true,
      disabledReason: onlyPage ?? (doc && pageIndex(doc) === 0 ? t('This is already the first page.') : undefined),
      run: () => c.movePage(-1),
    },
    {
      id: 'page-later',
      group: 'Pages',
      extra: true,
      title: t('Move page later'),
      description: t('Move this page one place toward the end.'),
      keywords: ['page', 'move page', 'order', 'later', 'after', 'reorder'],
      needsDocument: true,
      disabledReason: onlyPage ?? (doc && pageIndex(doc) === pageCount(doc) - 1 ? t('This is already the last page.') : undefined),
      run: () => c.movePage(1),
    },
    {
      id: 'next-page',
      group: 'Pages',
      extra: true,
      title: t('Next page'),
      description: t('Go to the page after this one.'),
      keywords: ['page', 'next', 'forward', 'go to page'],
      shortcut: shortcut('PageDown'),
      needsDocument: true,
      disabledReason: onlyPage ?? (doc && pageIndex(doc) === pageCount(doc) - 1 ? t('This is already the last page.') : undefined),
      run: () => c.goToPage(1),
    },
    {
      id: 'previous-page',
      group: 'Pages',
      extra: true,
      title: t('Previous page'),
      description: t('Go to the page before this one.'),
      keywords: ['page', 'previous', 'back', 'go to page'],
      shortcut: shortcut('PageUp'),
      needsDocument: true,
      disabledReason: onlyPage ?? (doc && pageIndex(doc) === 0 ? t('This is already the first page.') : undefined),
      run: () => c.goToPage(-1),
    },
    {
      id: 'delete-page',
      group: 'Pages',
      title: t('Delete this page'),
      description: t('Remove this page and everything on it. You can undo it.'),
      keywords: ['page', 'delete page', 'remove page', 'trash'],
      needsDocument: true,
      disabledReason: onlyPage,
      run: c.deletePage,
    },
    {
      id: 'flip-design-horizontal',
      group: 'Whole design',
      extra: true,
      title: t('Flip design left to right'),
      description: t('Mirror the whole design, so the left side becomes the right side.'),
      keywords: ['flip', 'mirror', 'reverse', 'horizontal'],
      needsDocument: true,
      run: () => c.flipDesign('horizontal'),
    },
    {
      id: 'flip-design-vertical',
      group: 'Whole design',
      extra: true,
      title: t('Flip design upside down'),
      description: t('Mirror the whole design top to bottom.'),
      keywords: ['flip', 'mirror', 'upside down', 'vertical'],
      needsDocument: true,
      run: () => c.flipDesign('vertical'),
    },
    {
      id: 'zoom-in',
      group: 'View',
      title: t('Zoom in'),
      description: t('See your design bigger, to work on small details. Your design itself does not change.'),
      keywords: ['bigger', 'closer', 'magnify', 'enlarge', 'larger', 'zoom'],
      shortcut: shortcut('mod', 'Plus'),
      needsDocument: true,
      run: c.zoomIn,
    },
    {
      id: 'zoom-out',
      group: 'View',
      title: t('Zoom out'),
      description: t('See your design smaller, so more of it fits. Your design itself does not change.'),
      keywords: ['smaller', 'farther', 'shrink', 'zoom', 'back', 'away'],
      shortcut: shortcut('mod', 'Minus'),
      needsDocument: true,
      run: c.zoomOut,
    },
    {
      id: 'fit',
      group: 'View',
      title: t('Fit on screen'),
      description: t('Show your whole design, as big as fits in the window.'),
      keywords: ['fit', 'whole', 'all', 'entire', 'screen', 'reset', 'center', 'see everything'],
      shortcut: shortcut('mod', '0'),
      needsDocument: true,
      run: c.fit,
    },
    {
      id: 'grid',
      group: 'View',
      title: view?.grid ? t('Hide the grid') : t('Show the grid'),
      description: t('Squared paper over the page, to place things evenly. Things click onto its lines as you move them. It is never printed or downloaded.'),
      keywords: ['grid', 'squares', 'graph paper', 'snap', 'line up', 'even', 'guides', 'show grid', 'hide grid'],
      shortcut: shortcut('mod', "'"),
      needsDocument: true,
      run: c.toggleGrid,
    },
    {
      id: 'rulers',
      group: 'View',
      title: view?.rulers ? t('Hide the rulers') : t('Show the rulers'),
      description: t('Rulers along the top and left edges, measuring from the corner of the page in the unit you chose for sizes. A blue mark shows where the pointer is. Drag from a ruler to add a guide line.'),
      keywords: ['ruler', 'rulers', 'measure', 'measurement', 'inches', 'centimeters', 'size', 'show rulers', 'hide rulers', 'guides', 'guide lines'],
      needsDocument: true,
      run: c.toggleRulers,
    },
    {
      id: 'clear-guides',
      group: 'View',
      extra: true,
      title: t('Remove all guide lines'),
      description: t('Take away every guide line you pulled out of the rulers. To take away just one, drag it back onto its ruler.'),
      keywords: ['guides', 'guide lines', 'clear guides', 'delete guides', 'remove guides', 'lines'],
      needsDocument: true,
      disabledReason: doc && !hasGuides(doc.guides) ? t('There are no guide lines yet. Show the rulers and drag from one onto your design.') : undefined,
      run: c.clearGuides,
    },
    {
      id: 'actual-size',
      group: 'View',
      extra: true,
      title: t('Actual size (100%)'),
      description: t('Show your design at its real size: each pixel of your design takes one pixel of your screen.'),
      keywords: ['100', 'real', 'actual', 'original', 'pixels', 'true size'],
      shortcut: shortcut('mod', 'alt', '0'),
      needsDocument: true,
      run: c.actualSize,
    },
    {
      id: 'panels',
      group: 'View',
      title: t('Your panels'),
      description: t('Choose which panels you see beside your design, their order, and how wide they are.'),
      keywords: ['panels', 'workspace', 'sidebar', 'hide', 'show', 'wider', 'narrower', 'bigger', 'smaller', 'order', 'customize', 'layout', 'window'],
      needsDocument: true,
      run: c.choosePanels,
    },
    {
      id: 'brush-bigger',
      group: 'Brush',
      title: t('Bigger brush'),
      description: t('Make the brush or eraser thicker.'),
      keywords: ['thicker', 'wider', 'brush size', 'increase size', 'bigger'],
      shortcut: ']',
      run: c.biggerBrush,
    },
    {
      id: 'brush-smaller',
      group: 'Brush',
      title: t('Smaller brush'),
      description: t('Make the brush or eraser thinner.'),
      keywords: ['thinner', 'narrower', 'brush size', 'decrease size', 'smaller'],
      shortcut: '[',
      run: c.smallerBrush,
    },
    {
      id: 'effects',
      group: 'Layers',
      title: t('Shadow, glow or outline…'),
      description: t("Give what is picked a shadow, a glow or an outline, or change how it mixes with what's below. You see each one on your design before you keep it."),
      keywords: ['shadow', 'drop shadow', 'glow', 'outer glow', 'outline', 'stroke', 'border', 'effects', 'fx', 'layer style', 'blend', 'blend mode', 'multiply', 'screen', 'overlay', 'mix'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: c.showEffects,
    },
    {
      id: 'photo-ideas',
      group: 'Photo',
      title: t('Show me ideas…'),
      description: t('Shows what your photo could become: fixes it needs and looks that suit it, each one on the photo itself. With no photo picked, you choose one from your computer.'),
      keywords: ['ideas', 'suggest', 'suggestions', 'possibilities', 'inspire', 'inspiration', 'what can i do', 'options', 'auto', 'enhance', 'improve', 'filters', 'looks', 'professional', 'edit photo', 'magic'],
      run: c.photoIdeas,
    },
    {
      id: 'crop-photo',
      group: 'Photo',
      title: t('Crop this photo'),
      description: t('Cut just the picked photo down to the part you want to see. Nothing is lost: crop it again any time to show another part.'),
      keywords: ['crop', 'crop photo', 'crop picture', 'trim', 'cut photo', 'frame'],
      needsDocument: true,
      disabledReason: doc && (active?.kind !== 'raster' || active.locked || active.character) ? (active?.locked ? t('It is locked. Unlock it first.') : t('Pick a photo first: click it on your design.')) : undefined,
      run: c.cropPhoto,
    },
    {
      id: 'round-photo',
      group: 'Photo',
      title: t('Round the corners of the photo'),
      description: t('Softly rounds the corners of the picked photos. Choose how round with Round corners in the bar at the top.'),
      keywords: ['round corners', 'rounded', 'corner radius', 'soft corners', 'curved edges'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo first: click it on your design.') : undefined,
      run: () => c.roundPhotos(0.2),
    },
    {
      id: 'circle-photo',
      group: 'Photo',
      title: t('Make the photo a circle'),
      description: t('Cuts the picked photos to circles around their main thing. Crop one again to show another part.'),
      keywords: ['circle', 'round photo', 'circular', 'profile', 'ellipse', 'badge', 'crop to circle', 'mask'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo first: click it on your design.') : undefined,
      run: () => c.roundPhotos('circle'),
    },
    {
      id: 'swap-photo',
      group: 'Photo',
      title: t('Swap the photo'),
      description: t('Put another photo in the place of the picked one, with the same size, spot and effects.'),
      keywords: ['replace photo', 'change photo', 'switch', 'exchange', 'replace image', 'replace contents', 'relink'],
      needsDocument: true,
      disabledReason: doc && !(active && (active.kind === 'raster' ? hasOwnPixels(active) : layerPhoto(active))) ? t('Pick a photo first: click it on your design.') : undefined,
      run: c.swapPhoto,
    },
    {
      id: 'fill-page',
      group: 'Photo',
      title: t('Fill the page'),
      description: t('Make the picked photo the background: as big as the page and behind everything else.'),
      keywords: ['background', 'full page', 'cover', 'fit to page', 'set as background', 'stretch', 'wallpaper'],
      needsDocument: true,
      disabledReason: doc && (active?.kind !== 'raster' || active.character) ? t('Pick a photo first: click it on your design.') : undefined,
      run: c.fillPage,
    },
    {
      id: 'remove-background',
      group: 'Photo',
      title: t('Remove background'),
      description: t('AI finds the main thing in the picked photo and makes everything around it see-through. You can undo it.'),
      keywords: ['remove background', 'background eraser', 'cut out', 'cutout', 'transparent', 'see-through', 'isolate', 'remove bg', 'ai'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo or a drawing first: click it on your design.') : undefined,
      run: c.removeBackground,
    },
    {
      id: 'match-photo-colors',
      group: 'Whole design',
      title: t('Match design to photo'),
      description: t('Give the shapes and words on the page the main colors of your photos, with words kept easy to read (pro: recolor to color theme). You see it first; press Apply to keep it.'),
      keywords: ['match', 'photo colors', 'palette', 'color theme', 'theme', 'recolor', 'color scheme', 'harmony', 'extract colors', 'colors from photo', 'matching colors'],
      needsDocument: true,
      disabledReason: doc && !photoSources(doc).canvases.length ? t('Add a photo first: its colors are used for the design.') : undefined,
      run: c.matchPhotoColors,
    },
    {
      id: 'tidy-page',
      group: 'Line up',
      title: t('Tidy the whole page'),
      description: t('Find things that are almost lined up or almost evenly spaced, and nudge them a few pixels so they line up exactly. You see what moves before you keep it.'),
      keywords: ['tidy', 'neat', 'clean up', 'align', 'auto align', 'snap', 'straighten', 'line up', 'even spacing', 'distribute', 'messy', 'page'],
      needsDocument: true,
      run: c.tidyPage,
    },
    {
      id: 'make-readable',
      group: 'Layers',
      title: t('Make words readable'),
      description: t('When the picked words are hard to read over a photo or a color, give them a clearer color, a soft shadow or a box behind them (pro: contrast check). You see it first.'),
      keywords: ['readable', 'contrast', 'legible', 'hard to read', 'text over photo', 'text over image', 'accessibility', 'wcag', 'stand out', 'shadow', 'backing'],
      needsDocument: true,
      disabledReason: doc && active?.kind !== 'text' ? t('Pick some words on your design first.') : undefined,
      run: c.makeReadable,
    },
    {
      id: 'blur-background',
      group: 'Photo',
      title: t('Blur the background'),
      description: t('AI finds the main thing in the picked photo and softly blurs everything behind it, like a portrait from an expensive camera (pro: Lens Blur, depth of field). You see it first; press Apply to keep it.'),
      keywords: ['blur background', 'background blur', 'lens blur', 'depth of field', 'dof', 'portrait mode', 'portrait', 'bokeh', 'soft background', 'focus', 'tilt shift', 'ai'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo or a drawing first: click it on your design.') : undefined,
      run: c.blurBackground,
    },
    {
      id: 'words-into-shapes',
      group: 'Layers',
      extra: true,
      title: t('Words into shapes'),
      description: t('Turns the letters of the picked words into shapes, so you can bend and pull each letter, fill it with a pattern, and the design looks the same on any computer. The words stay hidden below.'),
      keywords: ['create outlines', 'outlines', 'convert to outlines', 'convert to shapes', 'text to shapes', 'text to path', 'letters', 'logo', 'vector', 'expand'],
      needsDocument: true,
      disabledReason: doc && (active?.kind !== 'text' || !canBeShapes(active)) ? t('Pick some words on your design first.') : undefined,
      run: c.wordsIntoShapes,
    },
    {
      id: 'turn-into-shapes',
      group: 'Photo',
      extra: true,
      title: t('Turn into shapes'),
      description: t('Makes sharp shapes out of the picked picture that stay crisp at any size and can be recolored. Best for logos, drawings, signatures and sketches. (pro: Image Trace)'),
      keywords: ['image trace', 'live trace', 'trace', 'vectorize', 'vectorise', 'vector', 'svg', 'turn into shapes', 'convert to vector', 'outline', 'logo', 'signature', 'sketch', 'bitmap to vector', 'potrace', 'sharp', 'crisp'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo or a drawing first: click it on your design.') : undefined,
      run: c.turnIntoShapes,
    },
    {
      id: 'straighten',
      group: 'Photo',
      title: t('Straighten photo'),
      description: t('Finds the horizon, walls or other long straight lines in the picked photo and turns it so they are level (pro: Auto Straighten). You see it first, can turn it a little more or less, and press Apply to keep it.'),
      keywords: ['straighten', 'auto straighten', 'level', 'horizon', 'crooked', 'tilted', 'wonky', 'upright', 'align photo', 'fix angle', 'skew'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo first: click it on your design.') : undefined,
      run: c.straighten,
    },
    {
      id: 'clean-scan',
      group: 'Photo',
      extra: true,
      title: t('Clean up a scan'),
      description: t('Makes the picked photo of a page, a letter or a drawing look scanned: the paper turns white, shadows and uneven light go away, and the writing becomes dark and crisp (pro: document enhance, scan cleanup). You see it first; press Apply to keep it.'),
      keywords: ['scan', 'scanner', 'document', 'enhance', 'clean up', 'cleanup', 'paper', 'page', 'letter', 'receipt', 'whiteboard', 'notes', 'homework', 'shadow', 'white background', 'black and white', 'photocopy', 'camscanner', 'whiten'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo first: click it on your design.') : undefined,
      run: c.cleanScan,
    },
    {
      id: 'move-corners',
      group: 'Photo',
      extra: true,
      title: t('Move the corners'),
      description: t('Drag the four corners of the picked photo to put it onto a sign, a screen or a box, or to make a page or sign photographed at a slant face front, flat and square. You see it first and press Apply to keep it.'),
      keywords: ['distort', 'perspective', 'perspective crop', 'free distort', 'corner pin', 'mockup', 'mock-up', 'skew', 'slant', 'slanted', 'angle', 'keystone', 'scan', 'document', 'flatten', 'face front', 'fit', 'screen', 'sign', 'billboard', 'corners', 'upright'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo first: click it on your design.') : undefined,
      run: c.moveCorners,
    },
    {
      id: 'text-wrap',
      group: 'Layers',
      extra: true,
      title: t('Text around it (text wrap)'),
      description: t('Make text in a box flow around this, instead of running over or under it. It works on text in a box: drag a box with the Text tool.'),
      keywords: ['text wrap', 'wrap text', 'wrap', 'flow around', 'runaround', 'around picture', 'around shape', 'magazine', 'float'],
      needsDocument: true,
      disabledReason: doc && (!active || active.kind === 'text') ? t('Pick a picture or shape first: click it on your design.') : undefined,
      run: c.textWrap,
    },
    {
      id: 'upscale',
      group: 'Photo',
      title: t('Bigger and sharper…'),
      description: t('Give the picked photo two or four times as many pixels, so a small photo looks and prints sharp. It stays the same size on your design. Choose AI for the most detail, or plain math that adds nothing. You see it first. (pro: Super Resolution, Preserve Details upscale)'),
      keywords: ['upscale', 'super resolution', 'preserve details', 'enlarge', 'enhance', 'bigger', 'sharper', 'sharpen', 'resolution', 'more pixels', 'blurry', 'pixelated', 'print', 'dpi', 'ppi', 'hd', 'high resolution', 'quality'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo or a drawing first: click it on your design.') : undefined,
      run: c.upscale,
    },
    {
      id: 'red-eyes',
      group: 'Photo',
      title: t('Fix red eyes'),
      description: t('Click on an eye that came out red from the flash, and it turns dark again. The little glint stays.'),
      keywords: ['red eye', 'redeye', 'flash', 'eyes', 'pupil'],
      needsDocument: true,
      run: c.fixRedEyes,
    },
    {
      id: 'find-words',
      group: 'Photo',
      extra: true,
      title: t('Words from a picture…'),
      description: t('Find the words in the picked photo (a scanned flyer, a photo of a sign) and turn them into real text you can change, in English, Hebrew or Yiddish. (pro: OCR, text recognition)'),
      keywords: ['ocr', 'text recognition', 'recognize text', 'scan', 'scanned', 'read text', 'copy text', 'extract text', 'image to text', 'picture to text', 'words', 'letters', 'flyer', 'sign', 'document', 'hebrew', 'yiddish', 'editable text'],
      needsDocument: true,
      disabledReason: doc && !hasOwnPixels(active) ? t('Pick a photo or a drawing first: click it on your design.') : undefined,
      run: c.findWords,
    },
    {
      id: 'match-colors',
      group: 'Looks',
      title: t('Match colors of another photo'),
      description: t('Pick another photo on your design, and the picked photo takes on its light and colors, so they look like they belong together (pro: Match Color). You see it first; press Apply to keep it.'),
      keywords: ['match color', 'match colors', 'match colour', 'same colors', 'copy colors', 'color transfer', 'consistent', 'belong together', 'histogram'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: () => c.showAdjustPart('match'),
    },
    {
      id: 'clean-grain',
      group: 'Looks',
      title: t('Clean grain'),
      description: t('Take away the specks a photo gets in low light or at night, keeping edges sharp (pro: Reduce Noise). You see it first; press Apply to keep it.'),
      keywords: ['reduce noise', 'noise reduction', 'denoise', 'noise', 'grain', 'grainy', 'speckles', 'specks', 'night photo', 'low light', 'smooth', 'clean up'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: () => c.showAdjustPart('denoise'),
    },
    {
      id: 'clear-haze',
      group: 'Looks',
      title: t('Clear haze'),
      description: t('Take away the milky veil of mist, smog or a window from a photo, so far-off hills and buildings get their color and depth back (pro: Dehaze). You see it first; press Apply to keep it.'),
      keywords: ['dehaze', 'haze', 'hazy', 'mist', 'misty', 'fog', 'foggy', 'smog', 'washed out', 'flat', 'milky', 'clear', 'landscape', 'window', 'add haze'],
      needsDocument: true,
      disabledReason: noLayerPicked,
      run: () => c.showAdjustPart('dehaze'),
    },
    ...LOOKS.filter((look) => look.id !== 'original').map(
      (look): Action => ({
        id: `look-${look.id}`,
        group: 'Looks',
        title: t('{look} look', { look: look.name }),
        description: t('{description} You see it first; press Apply to keep it.', { description: look.description }),
        keywords: [...look.keywords, 'look', 'filter', 'effect'],
        needsDocument: true,
        run: () => c.showLook(look.id),
      }),
    ),
    ...TOOLS.map(
      (tool): Action => ({
        id: `tool-${tool.id}`,
        group: 'Tools',
        title: t('{tool} tool', { tool: tool.name }),
        description: tool.description,
        keywords: tool.keywords,
        shortcut: tool.key,
        run: () => c.setTool(tool.id),
      }),
    ),
  ]
}
