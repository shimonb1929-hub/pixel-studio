import { Bandage, Brush, LineSquiggle, Scissors, Waves, Stamp, Crop, Eclipse, Eraser, Move, MousePointer2, PaintBucket, Spline, Pipette, Shapes, SlidersHorizontal, SquareDashed, Type, ZoomIn, type LucideIcon } from 'lucide-react'
import type { ToolId } from './editor/types.ts'
import { t } from './i18n/i18n.ts'
import { ALT_LABEL, MOD_LABEL } from './keys.ts'

export interface ToolInfo {
  id: ToolId
  name: string
  // Short label under the icon in the tool dock.
  label: string
  key: string
  icon: LucideIcon
  // Shown when hovering the tool.
  description: string
  // Shown at the top of the canvas while the tool is in use. The Help guide shows it as "How".
  hint: string
  // A shorter hint for over the canvas, when the full one is more than a line. Help has it all.
  shortHint?: string
  // When to reach for this tool, for the Help guide.
  when: string
  // What Photoshop, Illustrator and InDesign call it, so people who know them find their way. Kept
  // in English, as those programs' users know these words (see "Naming" in CLAUDE.md).
  pro: string
  // Extra words people might type into search to find this tool.
  keywords: string[]
  // The dock shows tools in small groups, each with a caption on tall screens: picking and moving
  // things, adding things, painting, fixing photos, and looking around. The most used come first, as
  // a phone shows only the first few without sliding.
  group: 'arrange' | 'add' | 'paint' | 'adjust' | 'view'
  // Not needed to make something: picking a color is in the Color panel, looking around is in the
  // zoom bar. The dock tucks these under "More tools"; their keys and search always reach them.
  extra?: boolean
}

export const TOOLS: ToolInfo[] = [
  {
    id: 'move',
    get name() {
      return t('Arrange')
    },
    get label() {
      return t('Arrange')
    },
    key: 'V',
    icon: MousePointer2,
    get description() {
      return t('Click anything on your design to pick it. Drag it to move it, pull a corner to resize it, or the round handle to turn it. Drag a box around several things to pick them all. Pictures never lose quality, however often you resize them.')
    },
    get hint() {
      return t('Click something to pick it, or drag a box around several. Drag to move; it lines up by itself (hold {mod} to move freely). Hold {alt} and drag to pull out a copy. Pull a corner to resize, the round handle to turn.', { alt: ALT_LABEL, mod: MOD_LABEL })
    },
    get shortHint() {
      return t('Click something to pick it. Drag it to move it, or pull a corner to resize it.')
    },
    get when() {
      return t('Use it whenever you want to move, resize, turn or flip something you already added: a photo, a shape or some text.')
    },
    pro: 'Move tool, Selection tool',
    keywords: ['move', 'drag', 'position', 'place', 'resize', 'scale', 'rotate', 'turn', 'flip', 'mirror', 'arrange', 'pick', 'bigger', 'smaller', 'transform', 'nudge', 'stretch', 'select several', 'multiple'],
    group: 'arrange',
  },
  {
    id: 'text',
    get name() {
      return t('Text')
    },
    get label() {
      return t('Text')
    },
    key: 'T',
    icon: Type,
    get description() {
      return t('Write words on your design, in English, Hebrew or Yiddish. Click where the text should start, or drag a box for a paragraph. Hebrew and Yiddish read right to left by themselves.')
    },
    get hint() {
      return t('Click where your text starts, or drag a box for a paragraph. Click text to change it: pull a corner to make it bigger or smaller, or drag its edge to move it. Esc when you are done.')
    },
    get shortHint() {
      return t('Click where your words should go, and type.')
    },
    get when() {
      return t('Use it for titles, words, paragraphs and anything you want people to read.')
    },
    pro: 'Type tool',
    keywords: ['text', 'type', 'write', 'words', 'letters', 'font', 'title', 'heading', 'headline', 'caption', 'quote', 'paragraph', 'hebrew', 'yiddish', 'right to left', 'rtl', 'typography', 'text color', 'font color', 'letter color', 'text size', 'font size'],
    group: 'add',
  },
  {
    id: 'shape',
    get name() {
      return t('Shapes')
    },
    get label() {
      return t('Shapes')
    },
    key: 'U',
    icon: Shapes,
    get description() {
      return t('Draw rectangles, ovals, stars, lines, arrows, hearts, speech bubbles and more. They stay sharp at any size, and you can change their colors, outline and corners any time.')
    },
    get hint() {
      return t('Drag to draw a shape, or click empty paper to drop one. Click a shape to pick it. Hold Shift for a perfect square or circle, or a straight line.')
    },
    get shortHint() {
      return t('Drag to draw a shape, or click an empty spot to drop one.')
    },
    get when() {
      return t('Use it for boxes, circles, buttons, badges, lines and arrows, or a shape to put a photo in.')
    },
    pro: 'Rectangle, Ellipse, Polygon, Star, Line and Custom Shape tools',
    keywords: ['shape', 'rectangle', 'square', 'circle', 'oval', 'ellipse', 'triangle', 'polygon', 'hexagon', 'star', 'line', 'arrow', 'box', 'frame', 'vector', 'badge', 'button', 'rounded corners', 'round corners', 'heart', 'speech bubble', 'callout', 'custom shape', 'photo in a shape', 'round photo', 'photo frame', 'picture frame'],
    group: 'add',
  },
  {
    id: 'draw',
    get name() {
      return t('Draw')
    },
    get label() {
      return t('Draw')
    },
    key: 'N',
    icon: LineSquiggle,
    get description() {
      return t('Draw by hand, like with a pencil, and your line stays sharp at any size. Afterwards you can change its color, make it thicker or thinner at the ends, or move its points.')
    },
    get hint() {
      return t('Drag to draw. End where you started for a closed shape you can fill. Steady hand makes lines smoother.')
    },
    get when() {
      return t('Use it for drawings, doodles, handwriting and lettering that you want to keep sharp and change later, like a logo sketch or a signature.')
    },
    pro: 'Pencil tool, Paintbrush tool (vector), Shaper',
    keywords: ['draw', 'pencil', 'freehand', 'sketch', 'doodle', 'hand drawn', 'handwriting', 'signature', 'vector brush', 'line art', 'ink', 'calligraphy', 'lettering', 'outline', 'sharp line', 'smooth line'],
    group: 'add',
  },
  {
    id: 'pen',
    get name() {
      return t('Curve')
    },
    get label() {
      return t('Curve')
    },
    key: 'P',
    icon: Spline,
    get description() {
      return t('Draw any shape you like, point by point: click for sharp corners, or press and drag for smooth curves. Click the first point to close the shape. Afterwards, drag points and lines to reshape it any time. It stays sharp at any size.')
    },
    get hint() {
      return t('Click to add points, or press and drag for a curve. Click the first point to close the shape, or press Enter to finish a line. Drag a point or a line to reshape; double-click a point to make it sharp or smooth.')
    },
    get shortHint() {
      return t('Click to add points. Click the first point to close the shape, or press Enter to finish.')
    },
    get when() {
      return t('Use it to draw your own shape that no ready-made shape has, like a logo, a leaf or a speech bubble.')
    },
    pro: 'Pen tool (Bézier paths)',
    keywords: ['pen', 'path', 'bezier', 'curve', 'vector', 'draw shape', 'custom shape', 'outline', 'trace', 'anchor', 'points', 'logo', 'icon', 'illustration', 'reshape', 'edit points', 'curved arrow'],
    group: 'add',
    extra: true,
  },
  {
    id: 'cut',
    get name() {
      return t('Scissors')
    },
    get label() {
      return t('Scissors')
    },
    key: 'K',
    icon: Scissors,
    get description() {
      return t('Cut shapes and lines, like scissors. Click a line to cut it there, or drag across a shape to cut it in two. The pieces stay sharp and can be moved apart.')
    },
    get hint() {
      return t('Click a line to cut it there. Drag a line across a shape to cut it in two along that line.')
    },
    get when() {
      return t('Use it to split a shape into pieces, open up a circle into an arc, or cut a line in two. To join lines again, pick them and press Join ends.')
    },
    pro: 'Scissors tool, Knife tool',
    keywords: ['cut', 'scissors', 'knife', 'split', 'slice', 'divide', 'break', 'open path', 'cut shape', 'cut line', 'cut in half', 'pieces'],
    group: 'add',
    extra: true,
  },
  {
    id: 'brush',
    get name() {
      return t('Brush')
    },
    get label() {
      return t('Brush')
    },
    key: 'B',
    icon: Brush,
    get description() {
      return t('Paint on the selected layer. Pick a ready-made brush like Pencil or Marker, or adjust size and softness yourself.')
    },
    get hint() {
      return t('Drag to paint. Shift + click draws a straight line. Hold {alt} to pick a color.', { alt: ALT_LABEL })
    },
    get when() {
      return t('Use it to draw or paint by hand, like on paper.')
    },
    pro: 'Brush tool',
    keywords: ['paint', 'draw', 'pencil', 'pen', 'marker', 'sketch', 'color in', 'highlighter', 'oil paint', 'splatter', 'drips', 'spray', 'brushes'],
    group: 'paint',
  },
  {
    id: 'eraser',
    get name() {
      return t('Eraser')
    },
    get label() {
      return t('Eraser')
    },
    key: 'E',
    icon: Eraser,
    get description() {
      return t('Rub out paint on the selected layer. Erased parts become see-through, so the layers underneath show again.')
    },
    get hint() {
      return t('Drag to rub out paint on the selected layer. Shift + click erases in a straight line.')
    },
    get when() {
      return t('Use it to rub out paint you made with the Brush, or part of a picked shape (the shape stays sharp). To remove a whole photo or shape, pick it and press Delete instead.')
    },
    pro: 'Eraser tool',
    keywords: ['erase', 'rub out', 'remove', 'delete paint', 'clean up', 'rubber'],
    group: 'paint',
  },
  {
    id: 'fill',
    get name() {
      return t('Fill bucket')
    },
    get label() {
      return t('Fill')
    },
    key: 'G',
    icon: PaintBucket,
    get description() {
      return t('Click an area to fill it with your color, like coloring in a coloring book. It fills everything of a similar color around where you click.')
    },
    get hint() {
      return t('Click an area to fill it with your color.')
    },
    get when() {
      return t('Use it to color in a closed area with one click, like the inside of a drawing.')
    },
    pro: 'Paint Bucket tool',
    keywords: ['fill', 'bucket', 'paint bucket', 'color in', 'flood', 'coloring'],
    group: 'paint',
  },
  {
    id: 'picker',
    get name() {
      return t('Color picker')
    },
    get label() {
      return t('Picker')
    },
    key: 'I',
    icon: Pipette,
    get description() {
      return t('Pick up any color from your design to paint with it. Tip: with the Brush, hold {alt} to pick a color without switching tools.', { alt: ALT_LABEL })
    },
    get hint() {
      return t('Click anywhere on your design to paint with that color.')
    },
    get when() {
      return t('Use it when you want the exact same color as something in your photo.')
    },
    pro: 'Eyedropper tool',
    keywords: ['eyedropper', 'pick color', 'sample', 'dropper', 'copy color', 'match color'],
    group: 'paint',
    extra: true,
  },
  {
    id: 'adjust',
    get name() {
      return t('Adjust')
    },
    get label() {
      return t('Adjust')
    },
    key: 'A',
    icon: SlidersHorizontal,
    get description() {
      return t('Change the light and colors of the selected layer, or just the selected part: one-click fixes, ready-made looks like Black & white, and sliders for light, dark parts, bright parts, color, one color only, a light curve, sharpness, dark corners and grain. Nothing changes for good until you press Apply.')
    },
    get hint() {
      return t('Pick a look or move the sliders on the right. Press and hold on your design to compare. Enter applies, Esc cancels.')
    },
    get when() {
      return t('Use it when a photo is too dark, too gray, too blue, or you want a look like Black & white.')
    },
    pro: 'Adjustments, Filters (Brightness/Contrast, Hue/Saturation, Gaussian Blur)',
    keywords: [
      'adjust',
      'brightness',
      'lighter',
      'darker',
      'contrast',
      'saturation',
      'color strength',
      'colorful',
      'black and white',
      'grayscale',
      'sepia',
      'warm',
      'cool',
      'blur',
      'sharpen',
      'filter',
      'effect',
      'look',
      'fix photo',
      'enhance',
      'auto',
      'auto tone',
      'auto color',
      'white balance',
      'shadows',
      'highlights',
      'whites',
      'blacks',
      'levels',
      'curves',
      'exposure',
      'vibrance',
      'tint',
      'temperature',
      'hue',
      'hsl',
      'color mixer',
      'clarity',
      'texture',
      'vignette',
      'grain',
      'noise',
      'film',
    ],
    group: 'adjust',
  },
  {
    id: 'crop',
    get name() {
      return t('Crop')
    },
    get label() {
      return t('Crop')
    },
    key: 'C',
    icon: Crop,
    get description() {
      return t('Cut your design, or just the picked photo, down to the part you want to keep. Nothing is thrown away: you can undo it, or crop again to bring parts back.')
    },
    get hint() {
      return t('Drag the edges or corners to choose what to keep. Press Enter to crop, Esc to start over.')
    },
    get shortHint() {
      return t('Drag the edges to choose what to keep, then press Crop.')
    },
    get when() {
      return t("Use it to cut away the edges you don't want, or to make your design square for a post.")
    },
    pro: 'Crop tool',
    keywords: ['crop', 'trim', 'cut down', 'frame', 'canvas size', 'shape'],
    group: 'adjust',
  },
  {
    id: 'heal',
    get name() {
      return t('Fix spots')
    },
    get label() {
      return t('Fix')
    },
    key: 'J',
    icon: Bandage,
    get description() {
      return t('Brush over a spot, a scratch or a small thing you want gone, and it is filled in from what is around it, as if it was never there.')
    },
    get hint() {
      return t('Brush over what you want gone. When you let go, it is filled in from what is around it.')
    },
    get when() {
      return t('Use it to clean up a photo: dust, spots, scratches or a small thing in the way.')
    },
    pro: 'Spot Healing Brush',
    keywords: ['fix', 'heal', 'healing', 'spot', 'blemish', 'scratch', 'dust', 'remove object', 'repair', 'clean up', 'content aware', 'retouch', 'erase thing'],
    group: 'adjust',
  },
  {
    id: 'select',
    get name() {
      return t('Select')
    },
    get label() {
      return t('Select')
    },
    key: 'M',
    icon: SquareDashed,
    get description() {
      return t('Choose part of your design to work on. Painting, erasing, deleting and moving then only affect that part. Draw a rectangle, an oval or any shape by hand, or let it find things for you: the main thing, a thing you click, one color, or what you paint over.')
    },
    get hint() {
      return t('Drag over the part you want; it turns light blue. Hold Shift to add more, {alt} to take away. Click outside it or press Esc to let go.', { alt: ALT_LABEL })
    },
    get shortHint() {
      return t('Drag over the part you want. Press Esc to let go.')
    },
    get when() {
      return t('Use it when only part of a picture should change, like brightening just the sky or cutting one thing out of a photo.')
    },
    pro: 'Marquee, Lasso, Magic Wand, Quick Selection, Object Selection, Select Subject',
    keywords: ['select', 'selection', 'marquee', 'lasso', 'choose area', 'cut out', 'rectangle', 'oval', 'circle', 'magic', 'magic wand', 'quick select', 'quick selection', 'select subject', 'object', 'object selection', 'paint', 'smart', 'main thing', 'ai'],
    group: 'adjust',
  },
  {
    id: 'fade',
    get name() {
      return t('Fade')
    },
    get label() {
      return t('Fade')
    },
    key: 'F',
    icon: Eclipse,
    get description() {
      return t('Softly hide part of a photo, a shape or some words by brushing over it, so it fades into what is behind. Nothing is lost: switch to Bring back and brush to show it again. Ready-made fades are in the Fade panel.')
    },
    get hint() {
      return t('Brush over the part of the picked thing you want to fade away. Hold {alt} to bring hidden parts back.', { alt: ALT_LABEL })
    },
    get when() {
      return t('Use it to let a photo melt softly into the background, to blend two photos into one, or to give a picture soft edges.')
    },
    pro: 'Layer mask',
    keywords: ['fade', 'hide', 'hide part', 'mask', 'layer mask', 'blend', 'blend edges', 'soft edges', 'vignette', 'feather', 'fade out', 'transparent', 'see-through', 'melt', 'merge photos', 'disappear', 'gradient mask'],
    group: 'adjust',
    extra: true,
  },
  {
    id: 'clone',
    get name() {
      return t('Copy paint (Clone)')
    },
    get label() {
      return t('Copy')
    },
    key: 'S',
    icon: Stamp,
    get description() {
      return t('Paint with a copy of another part of your photo. Click the part you want to copy, then paint where it should go: more grass over a path, a second cloud, a wall without a sign. Use it when you choose exactly what to copy; Fix spots chooses for you.')
    },
    get hint() {
      return t('First click the part you want to copy. Then paint where the copy should go. Hold {alt} and click to copy from somewhere else.', { alt: ALT_LABEL })
    },
    get shortHint() {
      return t('First click the part you want to copy. Then paint where the copy should go.')
    },
    get when() {
      return t('Use it when you want to choose exactly which part to copy over something, like more grass over a path.')
    },
    pro: 'Clone Stamp tool',
    keywords: ['clone', 'clone stamp', 'stamp', 'copy', 'copy paint', 'duplicate', 'repeat', 'cover', 'retouch', 'remove object', 'patch', 'repair', 'paint over'],
    group: 'adjust',
    extra: true,
  },
  {
    id: 'push',
    get name() {
      return t('Push and pull')
    },
    get label() {
      return t('Push')
    },
    key: 'W',
    icon: Waves,
    get description() {
      return t('Brush over a photo to push its pixels along, like smudging wet paint, or to make a part a little bigger or smaller: a taller tree, a rounder cloud, a wavier river.')
    },
    get hint() {
      return t('Pick a photo, then drag over it to push that part along. Choose Bigger or Smaller to swell or shrink what is under the brush.')
    },
    get shortHint() {
      return t('Pick a photo, then drag over it to push that part along.')
    },
    get when() {
      return t('Use it to gently reshape part of a photo or drawing without painting on it.')
    },
    pro: 'Liquify, Forward Warp, Bloat, Pucker',
    keywords: ['liquify', 'warp', 'push', 'pull', 'smudge', 'bloat', 'pucker', 'reshape', 'slim', 'bigger', 'smaller', 'distort', 'forward warp'],
    group: 'adjust',
    extra: true,
  },
  {
    id: 'hand',
    get name() {
      return t('Hand')
    },
    get label() {
      return t('Hand')
    },
    key: 'H',
    icon: Move,
    get description() {
      return t('Slide your design around to see a different part of it. It never changes your design. Tip: hold Space to use the Hand at any time.')
    },
    get hint() {
      return t('Drag to slide your design around.')
    },
    get when() {
      return t('Use it when you have zoomed in and want to see another part.')
    },
    pro: 'Hand tool',
    keywords: ['move around', 'pan', 'scroll', 'slide', 'drag', 'navigate', 'look around'],
    group: 'view',
    extra: true,
  },
  {
    id: 'zoom',
    get name() {
      return t('Zoom')
    },
    get label() {
      return t('Zoom')
    },
    key: 'Z',
    icon: ZoomIn,
    get description() {
      return t('Look closer or step back. Click a spot to zoom in on it. Hold {alt} and click to zoom out.', { alt: ALT_LABEL })
    },
    get hint() {
      return t('Click to zoom in. Hold {alt} and click to zoom out.', { alt: ALT_LABEL })
    },
    get when() {
      return t('Use it to look closely at small details, then step back to see everything.')
    },
    pro: 'Zoom tool',
    keywords: ['magnify', 'magnifying glass', 'closer', 'bigger', 'smaller', 'look closer'],
    group: 'view',
    extra: true,
  },
]

export function toolInfo(id: ToolId): ToolInfo {
  return TOOLS.find((tool) => tool.id === id)!
}
