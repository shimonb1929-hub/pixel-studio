import { layerFromCanvas } from '../editor/document.ts'
import { insertLayerAboveActive } from '../editor/layers.ts'
import { t } from '../i18n/i18n.ts'
import type { LessonRun, LessonStep, PagePoint } from './lesson.ts'
import { DENT, hills, jarPhoto, LABEL, LID, oldPhoto, POLE, SCRATCH, SPOT } from './practice.ts'
import { button, choose, color, copyFrom, draw, effect, fadeAway, finishTyping, gradient, move, named, needTool, paint, pickThePage, press, resize, selectAt, slide, slidePage, toolColor, toolName, type, withPart, zoomIn } from './steps.ts'

// Jobs with a photo of your own. The app has no pictures of its own, so "Show me" makes plain shapes
// out of colors to practice on, and every step works on the learner's own photo just the same.

const setting = (label: string) => `[data-tour="settings"] ${named(label)}`

function addPhoto(say: () => string, practice: () => HTMLCanvasElement): LessonStep {
  return {
    ...button('add', say, () => '[data-tour="add-photo"]', { keep: 'photo' }),
    done: (run) => run.added().some((l) => l.kind === 'raster'),
    show: async (h, run) => {
      const own = h.find('[data-tour="add-photo"]')
      if (own) await h.point(own)
      const layer = layerFromCanvas(t('Practice colors'), practice())
      run.host.change(t('Add a photo'), (doc) => insertLayerAboveActive(doc, layer))
    },
  }
}

const fitPage = (id: string) => button(id, () => t('Press *Fit*, to see everything again.'), () => named(t('Fit on screen')))

// Zoom, Fix spots, Hand and Copy, on an old photo.
export const oldPhotoSteps = (): LessonStep[] => [
  addPhoto(() => t('Got an old photo? Press *Photo* and pick it. No photo? Press *Show me*.'), () => oldPhoto(1200, 800)),
  press('zoom', () => t('First look from close up. Press *Zoom*.')),
  zoomIn(() => t('Click a spot that needs fixing, a few times. It gets bigger and bigger!'), SPOT),
  press('heal', () => t('Press *{tool}*. It wipes away dust, scratches and small things.', { tool: t('Fix spots') })),
  paint('spot', () => t('Click the spot, and it’s gone.'), 'heal', [[SPOT]], 1),
  press('hand', () => t('Press *Hand*. It slides the page, to see another part from close up.')),
  slidePage(() => t('Drag the page along, and look for more spots.'), [0.3, 0.35], [0.4, 0.45]),
  fitPage('fit'),
  press('heal', () => t('There’s a scratch too. Press *{tool}* again.', { tool: t('Fix spots') }), 'heal-again'),
  slide('heal-size', () => t('Slide *Size*, so the brush is a bit wider than the scratch.'), () => t('Size'), 0.2, { within: '[data-tour="settings"]', tool: 'heal' }),
  paint('scratch', () => t('Paint along the whole scratch, then let go.'), 'heal', [SCRATCH], 1),
  press('clone', () => t('Press *{tool}*. You choose what covers the bad part, like grass or sky.', { tool: toolName('clone') })),
  slide('copy-size', () => t('Slide *Size*, so the brush is wider than the pole.'), () => t('Size'), 0.4, { within: '[data-tour="settings"]', tool: 'clone' }),
  copyFrom(() => t('Click a clean part, right beside what you want to cover.'), [POLE[0][0] - 0.07, POLE[0][1] - 0.03]),
  paint('cover', () => t('Now paint down over the pole. The clean part covers it!'), 'clone', [[[POLE[0][0], POLE[0][1] - 0.03], [POLE[0][0], 0.5], [POLE[1][0], POLE[1][1] + 0.03]]]),
]

const applied = (run: LessonRun) => run.doc() !== run.before
const inAdjust = { panel: 'settings' as const, needs: [needTool('adjust')] }

// Adjust and Crop, on a photo that came out dull.
export const dullPhotoSteps = (): LessonStep[] => [
  addPhoto(() => t('Press *Photo* and pick one of yours. No photo? Press *Show me*.'), () => hills(1200, 800, true)),
  press('adjust', () => t('Press *{tool}*. It changes the light and the colors of a photo.', { tool: t('Adjust') })),
  button('light', () => t('Press *Fix light*. The photo gets clearer by itself.'), () => `section${named(t('Adjust'))} button`, { text: () => t('Fix light'), ...inAdjust }),
  button('look', () => t('Try a few looks, and pick the one you like.'), () => `[role="radiogroup"]${named(t('Looks'))} ${named(t('Vivid'))}`, {
    ...inAdjust,
    done: (run) => {
      const on = document.querySelector(`[role="radiogroup"]${named(t('Looks'))} [aria-checked="true"]`)?.getAttribute('aria-label') ?? ''
      run.notes.look ??= on
      return !!on && on !== run.notes.look
    },
  }),
  slide('dark', () => t('Slide *Dark parts* up, and see what hides in the shadows.'), () => t('Dark parts'), 0.68, { panel: 'settings', tool: 'adjust' }),
  slide('warm', () => t('Slide *Warmth*. Right feels sunny, left feels cool.'), () => t('Warmth'), 0.62, { panel: 'settings', tool: 'adjust' }),
  slide('strong', () => t('Slide *Color strength*. All the way left is black and white.'), () => t('Color strength'), 0.64, { panel: 'settings', tool: 'adjust' }),
  slide('corners', () => t('Slide *Dark corners*. It pulls your look to the middle.'), () => t('Dark corners'), 0.35, { panel: 'settings', tool: 'adjust' }),
  button('apply', () => t('Press *Apply* to keep it.'), () => '[data-tour="settings"] button', { text: () => t('Apply'), done: applied }),
  press('crop', () => t('Press *Crop*. It cuts away the edges you don’t want.')),
  choose('square', () => t('Pick *Square*. The other sizes are for posts and wide screens.'), () => t('Square'), { tool: 'crop' }),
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

// Push and Select, on a picture of something to sell.
export const productSteps = (): LessonStep[] => [
  addPhoto(() => t('Selling something? Press *Photo* and pick its photo, or press *Show me*.'), () => jarPhoto(1200, 800)),
  press('push', () => t('The jar has a dent. Press *{tool}*. It moves parts of a photo, like soft clay.', { tool: toolName('push') })),
  slide('push-size', () => t('Slide *Size*, so the brush is as big as the dent.'), () => t('Size'), 0.62, { within: '[data-tour="settings"]', tool: 'push' }),
  paint('dent', () => t('Drag the dent outward. The side is smooth again!'), 'push', [DENT]),
  choose('bigger', () => t('Pick *Bigger*. Now the brush makes things swell.'), () => t('Bigger'), { tool: 'push' }),
  paint('label', () => t('Rub the middle of the label, and it grows.'), 'push', [[LABEL, [0.52, 0.725], [0.48, 0.715], [0.51, 0.73], LABEL]]),
  press('select', () => t('Press *Select*. It picks one part, so only that part changes.')),
  button('main', () => t('Press *Main thing* and wait a moment. It finds what you’re selling by itself.'), () => setting(t('Select main thing')), { needs: [needTool('select')], done: (run) => !!run.doc()?.selection, show: async (h, run) => {
    await h.click(setting(t('Select main thing')))
    // Finding it can take a few seconds.
    for (let i = 0; i < 1200 && !run.doc()?.selection; i++) await new Promise((resolve) => window.setTimeout(resolve, 50))
  } }),
  button('swap', () => t('Press *Swap*. Now everything around it is picked instead.'), () => setting(t('Select everything else')), { needs: [needTool('select')] }),
  withPart('remove', () => t('Press *Delete*. The old background is gone!'), () => t('Delete selected area')),
  choose('one-color', () => t('Now pick *Same color*. It finds everything of one color.'), () => t('Same color'), { tool: 'select' }),
  selectAt('lid', () => t('Click the lid of the jar.'), LID),
  toolColor('lid', () => t('Pick another color for it.'), () => t('Green'), '#22c55e', 'select'),
  withPart('fill', () => t('Press *Fill*. Only the part you picked gets the color.'), () => t('Fill with color')),
  button('let-go', () => t('Press *Let go*. Now you can work on everything again.'), () => setting(t('Let go')), { done: (run) => !run.doc()?.selection, needs: [needTool('select')] }),
  press('move', () => t('Press *Arrange*, to work on the whole picture.'), 'arrange'),
  effect('photo', () => t('Pick *Floating*. A soft shadow lifts it off the page.'), () => t('Floating')),
  pickThePage(() => t('Click where the page is empty.')),
  choose('page-gradient', () => t('Colors can fade into each other. Pick *Gradient*.'), () => t('Gradient'), { within: `section${named(t('Page'))}`, panel: 'settings', picked: 'page' }),
  gradient('page', () => t('Pick the colors you like best.'), () => t('Purple dream')),
]

const fillWithColors = (run: LessonRun, name: string) => {
  const id = run.thing(name)?.id
  run.host.change(t('Fill with a photo'), (doc) => ({
    ...doc,
    layers: doc.layers.map((l) => (l.id === id && l.kind === 'shape' ? { ...l, fill: { kind: 'photo' as const, canvas: hills(900, 900, false), zoom: 1, x: 0, y: 0 } } : l)),
  }))
}

// Fading doesn't touch the photo itself, only what is hidden of it.
const brushFade = (id: string, say: () => string, path: PagePoint[]): LessonStep => ({
  ...paint(id, say, 'fade', [path]),
  done: (run) => run.thing('photo')?.hide !== run.was('photo')?.hide,
})

// Fade, and photos inside shapes, on a flyer.
export const flyerSteps = (): LessonStep[] => [
  pickThePage(() => t('Let’s make a flyer with your photos. Click the empty page.')),
  color('page', () => t('Pick a color for the whole page.'), () => t('Cream'), '#fbe7a1'),
  addPhoto(() => t('Press *Photo* and pick one of yours. No photo? Press *Show me*.'), () => hills(1200, 800, false)),
  press('fade', () => t('Press *Fade*. It makes part of a photo melt away softly.')),
  fadeAway('photo', () => t('Pick *Fade bottom*. The photo melts into the page!'), () => t('Fade bottom')),
  brushFade('brush-fade', () => t('You can also brush. Paint over a corner, and it fades.'), [[0.03, 0.05], [0.08, 0.12], [0.03, 0.2]]),
  choose('back', () => t('Too much? Pick *Bring back*. Nothing is ever lost.'), () => t('Bring back'), { tool: 'fade' }),
  brushFade('brush-back', () => t('Brush over the same corner, and the photo comes back.'), [[0.02, 0.02], [0.14, 0.04], [0.02, 0.1], [0.15, 0.16], [0.02, 0.2], [0.14, 0.27], [0.02, 0.3]]),
  press('shape', () => t('A photo can have any shape. Press *Shapes*.')),
  choose('oval', () => t('Pick *Oval*.'), () => t('Oval'), { tool: 'shape' }),
  draw('round', () => t('Draw a circle for a second photo.'), [0.68, 0.45], [0.94, 0.84], 'oval'),
  {
    ...button('photo', () => t('Press *Fill with a photo…* and pick one of yours. No photo? Press *Show me*.'), () => `section${named(t('Shape'))} button`, { text: () => t('Fill with a photo…'), panel: 'settings', picked: 'round' }),
    done: (run) => {
      const shape = run.thing('round')
      return shape?.kind === 'shape' && shape.fill.kind === 'photo'
    },
    show: async (h, run) => {
      const own = [...document.querySelectorAll<HTMLElement>(`section${named(t('Shape'))} button`)].find((b) => b.textContent?.trim() === t('Fill with a photo…'))
      if (own) await h.point(own)
      fillWithColors(run, 'round')
    },
  },
  slide('photo', () => t('Slide *Photo size* to look closer.'), () => t('Photo size'), 0.12, { panel: 'settings', picked: 'round' }),
  effect('round', () => t('Pick *Sticker*. It gets a white edge, like a real one!'), () => t('Sticker')),
  press('text', () => t('Now the big words. Press *Text*.')),
  type('words', () => t('Click here and type what your flyer is about.'), () => t('Garden day'), [0.08, 0.72], [0.62, 0.72]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
  resize('words', () => t('Pull a corner to make them big.'), 1.4),
  move('words', () => t('Drag them to the best place.'), [0.36, 0.8]),
]
