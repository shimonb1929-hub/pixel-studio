import type { EditorDocument, Layer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { buildLayout, LAYOUTS, loadLayoutFonts } from '../layouts/layouts.ts'
import { findOnScreen, type LessonRun, type LessonStep } from './lesson.ts'
import { button, choose, color, curveCorner, dots, download, draw, effect, finishTyping, font, gradient, lookInside, move, movePoint, named, needTool, pick, pickAround, pickThePage, press, resize, rewrite, scribble, slide, snip, type } from './steps.ts'

// Whole projects that end with something to print, send or play.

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
  press('draw', () => t('Now a line by hand. Press *Draw*. It’s a pencil that always stays sharp.')),
  scribble('swirl', () => t('Draw a wavy line under the words, like under a signature.'), [[0.28, 0.72], [0.4, 0.69], [0.5, 0.73], [0.6, 0.69], [0.72, 0.72]]),
  slide('swirl', () => t('Slide *Thickness*. You can change your line any time.'), () => t('Thickness'), 0.4, { panel: 'settings', picked: 'swirl' }),
  choose('pointed', () => t('Under *Thick and thin*, pick *Pointed*. It looks like a real pen!'), () => t('Pointed'), { within: `[role="radiogroup"]${named(t('Thick and thin'))}`, panel: 'settings', picked: 'swirl' }),
  color('swirl', () => t('Make it golden.'), () => t('Yellow'), '#facc15'),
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
// A booklet, from its cover to its page numbers

const pages = (run: LessonRun, doc = run.doc()) => doc?.pages?.length ?? 1
const goTo = (number: number) => `nav ${named(t('Page {number}', { number }))}`

export const bookletSteps = (): LessonStep[] => [
  rewrite('title', () => t('Let’s make a booklet. Double-click the cover’s name and type your own.'), () => t('My garden book')),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  button('inside', () => t('The row at the bottom shows your pages. Click page 2.'), () => goTo(2), { done: (run) => run.doc()?.pageIndex === 1 }),
  pick('story', () => t('This text is too long for its page. Click it.'), [0.5, 0.3]),
  button('go-on', () => t('Press *Go on over new pages*. It makes all the pages it needs!'), () => `[data-quickbar] button, section${named(t('Text'))} button`, { text: () => t('Go on over new pages'), picked: 'story', done: (run) => pages(run) > pages(run, run.before) }),
  button('options', () => t('Books have page numbers. Press *Page options*.'), () => named(t('Page options')), { done: () => !!document.querySelector(`nav [role="menu"]`) }),
  button('numbers', () => t('Press *Add page numbers*.'), () => 'nav [role="menuitem"]', {
    text: () => t('Add page numbers'),
    needs: [() => (document.querySelector('nav [role="menu"]') ? null : { say: t('Press *Page options*.'), at: { css: named(t('Page options')) }, show: (h) => h.click(named(t('Page options'))) })],
    done: (run) => !!run.doc()?.pages?.some((page) => page.layers?.some((l) => l.kind === 'text' && l.pageNumber)) || !!run.doc()?.layers.some((l) => l.kind === 'text' && l.pageNumber),
  }),
  button('next', () => t('Click page 3. The words run on from page to page.'), () => goTo(3), { done: (run) => run.doc()?.pageIndex === 2 }),
  button('add-page', () => t('Want a page for notes? Press *Add page*.'), () => named(t('Add page')), { done: (run) => pages(run) > pages(run, run.before) }),
  button('cover', () => t('Go back to page 1, to see your cover.'), () => goTo(1), { done: (run) => !run.doc()?.pageIndex }),
  download(() => t('Press *Download*. *Page* saves your whole book to print. Have a look, then close it.')),
]

// ---------------------------------------------------------------------------------------------
// A logo: Curve draws it, Scissors cut it

// Look at every file a logo needs: open the Logo menu, choose the files, and close the window again.
function logoFiles(say: () => string): LessonStep {
  const logo = () => `[data-tour="settings"] ${named(t('Logo'))}`
  const menu = '[role="menu"] [role="menuitem"]'
  const all = pickAround('again', () => t('Drag a box around all of it.'), [0.1, 0.02], [0.9, 0.95], 1)
  return {
    ...lookInside('files', say, logo, () => 'dialog[open]'),
    at: () => (findOnScreen(menu, t('Save logo files')) ? { css: menu, text: t('Save logo files') } : { css: logo() }),
    needs: [needTool('move'), (run) => (run.host.pickedIds().length ? null : { say: all.say(), at: { page: [0.1, 0.02, 0.9, 0.95] }, show: (h) => all.show(h, run) })],
    show: async (h) => {
      await h.click(logo())
      await h.clickThe(menu, t('Save logo files'))
      await h.wait(2600)
      const close = document.querySelector<HTMLElement>(`dialog[open] ${named(t('Close'))}`)
      if (close) await h.press(close)
    },
  }
}

export const logoSteps = (): LessonStep[] => [
  press('pen', () => t('Let’s make a logo! Press *Curve*. It draws any shape, from dot to dot.')),
  dots('leaf', () => t('Click the dots in order, then dot 1 again.'), [[0.5, 0.12], [0.62, 0.36], [0.5, 0.62], [0.38, 0.36]]),
  curveCorner('right', () => t('Double-click this corner to make it round.'), 'leaf', 1),
  curveCorner('left', () => t('Now the other side. See? A leaf!'), 'leaf', 3),
  movePoint('top', () => t('Any dot can move. Drag the top one up, for a longer leaf.'), 'leaf', 0, [0.5, 0.07]),
  color('leaf', () => t('Give your leaf a color.'), () => t('Green'), '#22c55e'),
  press('cut', () => t('Press *Scissors*. They cut a shape or a line in two.')),
  snip('half', () => t('Drag straight down through the leaf. Snip!'), [0.5, 0.02], [0.5, 0.7]),
  press('move', () => t('Press *Arrange*, to work on one half.'), 'arrange'),
  // Both halves are picked after the cut. Letting go of them first picks only one.
  pickThePage(() => t('Click an empty part of the page.')),
  color('half', () => t('Make one half another green. Now it looks like a real logo!'), () => t('Teal'), '#14b8a6'),
  press('text', () => t('A logo needs a name. Press *Text*.')),
  type('name', () => t('Click under the leaf and type the name of your business.'), () => t('Green Leaf'), [0.34, 0.74]),
  finishTyping('name', () => t('All done typing? Press *Arrange*.')),
  font('name', () => t('Open the fonts, and pick one you like.')),
  resize('name', () => t('Pull a corner to make the name big.'), 1.4),
  move('name', () => t('Drag it to the middle, just under the leaf.'), [0.5, 0.8]),
  pickAround('all', () => t('Drag a box around all of it.'), [0.1, 0.02], [0.9, 0.95], 3),
  button('together', () => t('Press *Keep together*. Your logo is one thing now, sharp at any size.'), () => `[data-tour="settings"] ${named(t('Keep together'))}`, { done: (run) => !!run.doc()?.layers.some((l) => l.group) }),
  logoFiles(() => t('Ready to use it? Press *Logo*, then *Save logo files*. Have a look, then close it.')),
]

// ---------------------------------------------------------------------------------------------
// A short video

// The choices of the Video panel, like how something comes in.
const videoChoice = (group: string) => `[role="group"]${named(group)} button`

export const videoSteps = (): LessonStep[] => [
  press('text', () => t('Every video starts with an idea. Press *Text*.')),
  type('words', () => t('Click here and type your words, like Coming soon.'), () => t('Coming soon!'), [0.25, 0.42]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
  resize('words', () => t('Pull a corner to make them big.'), 1.5),
  button('video', () => t('Now press *Video*.'), () => `header ${named(t('Video'))}`, { done: () => !!document.querySelector(`section${named(t('Timeline'))}`) }),
  button('enter', () => t('How should they come in? Try *Drop and bounce*.'), () => videoChoice(t('Comes in')), {
    text: () => t('Drop and bounce'),
    panel: 'settings',
    picked: 'words',
    done: (run) => JSON.stringify(run.thing('words')?.motion?.enter ?? null) !== JSON.stringify(run.was('words')?.motion?.enter ?? null),
  }),
  button('loop', () => t('Now something that goes on and on. Try *Float*.'), () => videoChoice(t('Keeps moving')), {
    text: () => t('Float'),
    panel: 'settings',
    picked: 'words',
    done: (run) => JSON.stringify(run.thing('words')?.motion?.loop ?? null) !== JSON.stringify(run.was('words')?.motion?.loop ?? null),
  }),
  button('scene', () => t('A video has scenes, like pages in a book. Press *Add a scene*.'), () => named(t('Add a scene')), { done: (run) => (run.doc()?.pages?.length ?? 1) > (run.before?.pages?.length ?? 1) }),
  color('page', () => t('Give the new scene a color.'), () => t('Yellow'), '#facc15'),
  button('change', () => t('How should one scene turn into the next? Try *Circle*.'), () => videoChoice(t('Scene change')), { text: () => t('Circle'), panel: 'settings', picked: 'page' }),
  button('first', () => t('Go back to scene 1.'), () => `section${named(t('Timeline'))} ${named(t('Scene {number}', { number: 1 }))}`),
  lookInside('play', () => t('Press *Play* and watch your video! Close it when you’ve seen enough.'), () => `section${named(t('Timeline'))} ${named(t('Play'))}`, () => `[role="dialog"]${named(t('Play the video'))}`, 6000),
]
