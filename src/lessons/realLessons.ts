import { createCanvas, getContext2d, layerFromCanvas } from '../editor/document.ts'
import { insertLayerAboveActive } from '../editor/layers.ts'
import type { EditorDocument, Layer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { buildLayout, LAYOUTS, loadLayoutFonts } from '../layouts/layouts.ts'
import type { LessonRun, LessonStep } from './lesson.ts'
import { button, choose, color, copy, draw, effect, finishTyping, font, gradient, lookInside, move, named, needTool, paint, pickThePage, press, resize, rewrite, slide, type } from './steps.ts'

// The lessons that end with something to print, send or hang up.

const exportWindow = () => 'dialog[open]'
const download = (say: () => string) => lookInside('download', say, () => '[data-tour="download"]', exportWindow)

export const cardSteps = (): LessonStep[] => [
  pickThePage(() => t('Let’s make a card! Click the empty page.')),
  choose('page-gradient', () => t('Colors can fade into each other. Pick *Gradient*.'), () => t('Gradient'), { within: `section${named(t('Page'))}`, panel: 'settings', picked: 'page' }),
  gradient('page', () => t('Pick the colors you like best.'), () => t('Purple dream')),
  press('text', () => t('Now the big words. Press *Text*.')),
  type('words', () => t('Click here and type Mazel Tov!'), () => t('Mazel Tov!'), [0.2, 0.42]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
  resize('words', () => t('Pull a corner to make them big.'), 1.6),
  button('center', () => t('Press *Center*. Right in the middle!'), () => `[data-tour="settings"] ${named(t('Center on design'))}`, { picked: 'words', needs: [needTool('move')] }),
  color('words', () => t('Give the words a color.'), () => t('White'), '#ffffff'),
  effect('words', () => t('Pick *Soft shadow*. Now they stand out from the page.'), () => t('Soft shadow')),
  press('shape', () => t('A card needs some sparkle. Press *Shapes*.')),
  choose('star', () => t('Pick *Star*.'), () => t('Star'), { tool: 'shape' }),
  draw('star', () => t('Draw a star in a corner.'), [0.1, 0.1], [0.19, 0.229]),
  color('star', () => t('Make it golden.'), () => t('Yellow'), '#facc15'),
  effect('star', () => t('Pick *Glow*, and your star shines.'), () => t('Glow')),
  copy('star', 'star2', () => t('One more star. Press *Make a copy*.')),
  move('star2', () => t('Drag it to another corner.'), [0.85, 0.8]),
  download(() => t('Press *Download*. Here you save it as a picture, or to print. Have a look, then close it.')),
]

// ---------------------------------------------------------------------------------------------
// The invitation starts from a ready layout

export async function invitationPage(): Promise<EditorDocument> {
  const layout = LAYOUTS.find((one) => one.id === 'invitation-circles')!
  await loadLayoutFonts(layout)
  return { ...buildLayout(layout), activeLayerId: '' }
}

// The biggest words are the title.
export function invitationThings(doc: EditorDocument): Record<string, Layer | undefined> {
  const texts = doc.layers.filter((l) => l.kind === 'text').sort((a, b) => b.style.size - a.style.size)
  return { title: texts[0], small: texts.at(-1) }
}

export const invitationSteps = (): LessonStep[] => [
  rewrite('title', () => t('This card is ready-made, and all of it can change. Double-click the big words and type your own.'), () => t('Our party')),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  font('title', () => t('Open the fonts, and pick one you like.')),
  button('everywhere', () => t('This color is in more places on the card. Press *Change it everywhere…*'), () => '[data-tour="color"] button', {
    text: () => t('Change it everywhere…'),
    panel: 'settings',
    picked: 'title',
    done: () => !!document.querySelector(`[role="group"]${named(t('Changing a color everywhere'))}`),
  }),
  {
    ...button('new-color', () => t('Pick another color, and watch the whole card change.'), () => `[data-tour="color"] ${named(t('Blue'))}`, { panel: 'settings' }),
    done: (run) => colors(run.doc()) !== colors(run.before),
  },
  button('done', () => t('Do you like it? Press *Done*.'), () => `[role="group"]${named(t('Changing a color everywhere'))} button`, {
    text: () => t('Done'),
    panel: 'settings',
    done: () => !document.querySelector(`[role="group"]${named(t('Changing a color everywhere'))}`),
  }),
  download(() => t('Press *Download*. *Page* is best for printing. Have a look, then close it.')),
]

const colors = (doc: EditorDocument | null) => JSON.stringify([doc?.background, doc?.layers.map((l) => (l.kind === 'text' ? l.style.color : l.kind === 'shape' && l.fill.kind === 'color' ? l.fill.color : null))])

// ---------------------------------------------------------------------------------------------
// Photos. The app has no pictures of its own, so "Show me" makes plain hills out of colors to
// practice on, and the learner's own photo works just the same.

function practiceColors(width: number, height: number, dull: boolean): HTMLCanvasElement {
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  const tones = dull ? ['#7d8a99', '#b3b0a4'] : ['#2f8fe0', '#ffd9a0']
  sky.addColorStop(0, tones[0])
  sky.addColorStop(1, tones[1])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  const hill = (color: string, cx: number, cy: number, rx: number, ry: number) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(cx * width, cy * height, rx * width, ry * height, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  hill(dull ? '#c9c3a8' : '#ffe27a', 0.7, 0.3, 0.07, 0.105)
  hill(dull ? '#6f7f73' : '#4fb286', 0.2, 1.05, 0.55, 0.45)
  hill(dull ? '#5d6d5c' : '#2e8b57', 0.8, 1.1, 0.6, 0.45)
  // A speck, like dust on a lens, to fix.
  if (dull) hill('#2a2a2e', SPECK[0], SPECK[1], 0.011, 0.0165)
  return canvas
}

const SPECK: [number, number] = [0.32, 0.27]

const fillWithColors = (run: LessonRun, name: string) => {
  const id = run.thing(name)?.id
  run.host.change(t('Fill with a photo'), (doc) => ({
    ...doc,
    layers: doc.layers.map((l) => (l.id === id && l.kind === 'shape' ? { ...l, fill: { kind: 'photo' as const, canvas: practiceColors(900, 900, false), zoom: 1, x: 0, y: 0 } } : l)),
  }))
}

export const photoStarSteps = (): LessonStep[] => [
  press('shape', () => t('A photo can have any shape. Press *Shapes*.')),
  choose('star', () => t('Pick *Star*.'), () => t('Star'), { tool: 'shape' }),
  draw('star', () => t('Draw a big star.'), [0.05, 0.12], [0.55, 0.87]),
  {
    ...button('photo', () => t('Press *Fill with a photo…* and pick one of yours. No photo? Press *Show me*.'), () => `section${named(t('Shape'))} button`, { text: () => t('Fill with a photo…'), panel: 'settings', picked: 'star' }),
    done: (run) => {
      const star = run.thing('star')
      return star?.kind === 'shape' && star.fill.kind === 'photo'
    },
    show: async (h, run) => {
      const own = [...document.querySelectorAll<HTMLElement>(`section${named(t('Shape'))} button`)].find((b) => b.textContent?.trim() === t('Fill with a photo…'))
      if (own) await h.point(own)
      fillWithColors(run, 'star')
    },
  },
  slide('photo', () => t('Slide *Photo size* to look closer.'), () => t('Photo size'), 0.12, { panel: 'settings', picked: 'star' }),
  effect('star', () => t('Pick *Sticker*. It gets a white edge, like a real one!'), () => t('Sticker')),
  press('text', () => t('Now some words next to it. Press *Text*.')),
  type('words', () => t('Click here and type what your photo is about.'), () => t('My best day'), [0.6, 0.45], [0.96, 0.45]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
  pickThePage(() => t('Click where the page is empty.')),
  color('page', () => t('Pick a color that goes well with your photo.'), () => t('Sky blue'), '#0ea5e9'),
]

const applied = (run: LessonRun) => run.doc() !== run.before

export const shineSteps = (): LessonStep[] => [
  {
    ...button('add', () => t('Press *Photo* and pick one of yours. No photo? Press *Show me*.'), () => '[data-tour="add-photo"]', { keep: 'photo' }),
    done: (run) => run.added().some((l) => l.kind === 'raster'),
    show: async (h, run) => {
      const own = h.find('[data-tour="add-photo"]')
      if (own) await h.point(own)
      const canvas = practiceColors(1200, 800, true)
      const layer = layerFromCanvas(t('Practice colors'), canvas)
      run.host.change(t('Add a photo'), (doc) => insertLayerAboveActive(doc, layer))
    },
  },
  press('heal', () => t('Is there a little spot you don’t like? Press *{tool}*.', { tool: t('Fix spots') })),
  paint('heal', () => t('Click the spot, and it’s gone.'), 'heal', [[SPECK]], 1),
  press('adjust', () => t('Now the light. Press *{tool}*.', { tool: t('Adjust') })),
  button('light', () => t('Press *Fix light*. The photo gets clearer by itself.'), () => `section${named(t('Adjust'))} button`, { text: () => t('Fix light'), panel: 'settings', needs: [needTool('adjust')] }),
  button('look', () => t('Try a few looks, and pick the one you like.'), () => `[role="radiogroup"]${named(t('Looks'))} ${named(t('Vivid'))}`, {
    panel: 'settings',
    needs: [needTool('adjust')],
    done: (run) => {
      const on = document.querySelector(`[role="radiogroup"]${named(t('Looks'))} [aria-checked="true"]`)?.getAttribute('aria-label') ?? ''
      run.notes.look ??= on
      return !!on && on !== run.notes.look
    },
  }),
  button('apply', () => t('Press *Apply* to keep it.'), () => '[data-tour="settings"] button', { text: () => t('Apply'), done: applied }),
  press('crop', () => t('Last, cut it to size. Press *Crop*.')),
  choose('square', () => t('Pick *Square*.'), () => t('Square'), { tool: 'crop' }),
  button('crop', () => t('Drag the frame to the best part, then press *Crop*.'), () => '[data-tour="settings"] button', {
    text: () => t('Crop'),
    needs: [needTool('crop')],
    done: (run) => run.doc()?.width !== run.before?.width || run.doc()?.height !== run.before?.height,
  }),
  press('move', () => t('All done! Press *Arrange* to see it.'), 'see'),
  // The window covers the lesson's own bar, so all of it is said at once, before it opens.
  button('ideas', () => t('Want more? Press *Show me ideas*, tap one you like, then press *Use this one*.'), () => '[data-tour="show-ideas"]', {
    panel: 'settings',
    picked: 'photo',
    needs: [needTool('move')],
    done: (run) => {
      const now = run.thing('photo')
      const was = run.was('photo')
      if (document.querySelector('dialog[open]') || now?.kind !== 'raster') return false
      return run.added().length > 0 || (was?.kind === 'raster' && (now.adjust !== was.adjust || now.canvas !== was.canvas))
    },
    show: async (h) => {
      await h.click('[data-tour="show-ideas"]')
      await h.wait(1500)
      await h.clickThe(`dialog[open] section${named(t('Give it a look'))} button[aria-pressed="false"]`, undefined)
      await h.wait(1500)
      await h.clickThe('dialog[open] button', t('Use this one'))
    },
  }),
]

// ---------------------------------------------------------------------------------------------

export const bookSteps = (): LessonStep[] => [
  color('page', () => t('First the cover. Pick a color for it.'), () => t('Sky blue'), '#0ea5e9'),
  press('text', () => t('Every book has a name. Press *Text*.')),
  type('title', () => t('Click here and type the name of your book.'), () => t('My little boat'), [0.2, 0.4]),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  resize('title', () => t('Pull a corner to make the name big.'), 1.5),
  button('add-page', () => t('Turn the page! Press *Add page*.'), () => named(t('Add page')), { done: (run) => (run.doc()?.pages?.length ?? 1) > (run.before?.pages?.length ?? 1) }),
  press('text', () => t('Here the story begins. Press *Text*.'), 'text-2'),
  type('story', () => t('Click here and type how your story starts.'), () => t('Once there was a little boat.'), [0.15, 0.35]),
  finishTyping('story', () => t('All done typing? Press *Arrange*.')),
  button('options', () => t('Books have page numbers. Press *Page options*.'), () => named(t('Page options')), { done: () => !!document.querySelector(`nav [role="menu"]`) }),
  button('numbers', () => t('Press *Add page numbers*.'), () => 'nav [role="menuitem"]', {
    text: () => t('Add page numbers'),
    needs: [() => (document.querySelector('nav [role="menu"]') ? null : { say: t('Press *Page options*.'), at: { css: named(t('Page options')) }, show: (h) => h.click(named(t('Page options'))) })],
    done: (run) => !!run.doc()?.pages?.some((page) => page.layers?.some((l) => l.kind === 'text' && l.pageNumber)) || !!run.doc()?.layers.some((l) => l.kind === 'text' && l.pageNumber),
  }),
  button('cover', () => t('Go back to page 1, to see your cover.'), () => `nav ${named(t('Page {number}', { number: 1 }))}`),
  download(() => t('Press *Download*. *Page* saves your whole book to print. Have a look, then close it.')),
]
