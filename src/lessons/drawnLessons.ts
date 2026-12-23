import { t } from '../i18n/i18n.ts'
import type { LessonStep, PagePoint } from './lesson.ts'
import { button, choose, color, copy, copyFrom, curveCorner, dots, draw, effect, fadeAway, fillArea, finishTyping, font, gradient, lookInside, move, named, needTool, paint, pick, pickThePage, press, resize, scribble, selectArea, slide, slidePage, snip, takeColor, toolColor, toolName, turn, type, zoomIn } from './steps.ts'

// The lessons where a picture is drawn from nothing.

const shapesAgain = (id = 'shapes-again') => press('shape', () => t('Press *Shapes* again.'), id)

export const sunnySteps = (): LessonStep[] => [
  press('shape', () => t('Hi! Let’s draw a sun. Press *Shapes*.')),
  choose('oval', () => t('Pick *Oval*.'), () => t('Oval'), { tool: 'shape' }),
  draw('sun', () => t('Press on the page, drag, and let go. That’s your sun!'), [0.36, 0.3], [0.56, 0.6], 'oval'),
  color('sun', () => t('Now give it a color. Yellow is nice for a sun.'), () => t('Yellow'), '#facc15'),
  shapesAgain(),
  draw('hill', () => t('Draw a wide hill along the bottom.'), [0.03, 0.72], [0.97, 1.08], 'oval'),
  color('hill', () => t('Make your hill green.'), () => t('Green'), '#22c55e'),
  pickThePage(() => t('Now the sky. Click where the page is empty.')),
  color('page', () => t('Pick a blue for the sky.'), () => t('Sky blue'), '#0ea5e9'),
  move('sun', () => t('Drag the sun up into the corner.'), [0.83, 0.34]),
  button('undo', () => t('Oops? Press *Undo*, and the sun jumps back.'), () => `${named(t('Undo'))}`, { done: (run) => run.host.canRedo() }),
  button('redo', () => t('Changed your mind? *Redo* does it again.'), () => `${named(t('Redo'))}`, { done: (run) => !run.host.canRedo() }),
]

export const signSteps = (): LessonStep[] => [
  press('text', () => t('Let’s write something. Press *Text*.')),
  type('words', () => t('Click here and type a word, like Welcome.'), () => t('Welcome'), [0.2, 0.42]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
  resize('words', () => t('Pull a corner to make your word big.'), 1.7),
  font('words', () => t('Open the fonts, and pick one you like.')),
  color('words', () => t('Give your word a color.'), () => t('Blue'), '#3b5bfd'),
  slide('bend', () => t('Slide *Bend*, and watch your word curve.'), () => t('Bend'), 0.68, { panel: 'settings', picked: 'words' }),
  move('words', () => t('Drag your word to the middle. It snaps into place!'), [0.5, 0.55]),
  pickThePage(() => t('Click where the page is empty.')),
  color('page', () => t('Pick a color for the whole page.'), () => t('Cream'), '#fbe7a1'),
]

export const gardenSteps = (): LessonStep[] => [
  press('brush', () => t('Time to paint! Press *Brush*.')),
  toolColor('green', () => t('Dip your brush in green.'), () => t('Green'), '#22c55e', 'brush'),
  paint('stems', () => t('Paint three stems, from the bottom up.'), 'brush', [
    [[0.25, 0.9], [0.26, 0.7], [0.24, 0.5]],
    [[0.5, 0.9], [0.49, 0.68], [0.5, 0.42]],
    [[0.75, 0.9], [0.74, 0.72], [0.76, 0.52]],
  ]),
  toolColor('petals', () => t('Now a color for the flowers.'), () => t('Red'), '#ef4444', 'brush'),
  slide('size', () => t('Make the brush bigger with *Size*.'), () => t('Size'), 0.6, { within: '[data-tour="settings"]', tool: 'brush' }),
  paint('flowers', () => t('Click the top of each stem. Flowers!'), 'brush', [[[0.24, 0.47]], [[0.5, 0.4]], [[0.76, 0.49]]]),
  press('eraser', () => t('Too long at the bottom? Press *Eraser*.')),
  paint('rub', () => t('Rub along the bottom to make the stems even.'), 'eraser', [[[0.18, 0.91], [0.5, 0.91], [0.82, 0.91]]]),
  press('fill', () => t('Now the big empty part. Press *{tool}*.', { tool: t('Fill bucket') })),
  toolColor('sky', () => t('Pick a color for the sky.'), () => t('Sky blue'), '#0ea5e9', 'fill'),
  paint('fill', () => t('Click the empty page. All filled in!'), 'fill', [[[0.1, 0.35]]]),
]

export const houseSteps = (): LessonStep[] => [
  press('shape', () => t('Let’s build a house. Press *Shapes*.')),
  choose('polygon', () => t('Pick *Polygon*. It will be the roof.'), () => t('Polygon'), { tool: 'shape' }),
  draw('roof', () => t('Draw the roof here.'), [0.27, 0.22], [0.73, 0.56]),
  slide('sides', () => t('Slide *Sides* all the way down. Three sides make a roof!'), () => t('Sides'), 0, { panel: 'settings', picked: 'roof' }),
  color('roof', () => t('Color the roof.'), () => t('Red'), '#ef4444'),
  shapesAgain(),
  choose('rectangle', () => t('Now pick *Rectangle*.'), () => t('Rectangle'), { tool: 'shape' }),
  draw('walls', () => t('Draw the walls, so they cover the bottom of the roof.'), [0.33, 0.42], [0.67, 0.86]),
  color('walls', () => t('Pick a color for the walls.'), () => t('Peach'), '#f3d2b3'),
  pick('roof', () => t('The walls are hiding the roof. Click the roof.'), [0.43, 0.37]),
  button('front', () => t('Press *To front*. Now the roof is on top!'), () => `[data-quickbar] ${named(t('To front'))}`, { done: (run) => run.doc()?.layers.at(-1)?.id === run.thing('roof')?.id, picked: 'roof' }),
  shapesAgain('shapes-window'),
  draw('window', () => t('Draw a small window.'), [0.385, 0.62], [0.455, 0.74]),
  color('window', () => t('Make the window light up.'), () => t('Yellow'), '#facc15'),
  copy('window', 'window2', () => t('One more window. Press *Make a copy*.')),
  move('window2', () => t('Drag the copy to the other side.'), [0.58, 0.68]),
]

export const nightSteps = (): LessonStep[] => [
  pickThePage(() => t('Let’s draw the night. Click the empty page.')),
  choose('page-gradient', () => t('A sky has more than one color. Pick *Gradient*.'), () => t('Gradient'), { within: `section${named(t('Page'))}`, panel: 'settings', picked: 'page' }),
  gradient('page', () => t('Pick *Night sky*, or any colors you like.'), () => t('Night sky')),
  press('shape', () => t('Now the moon. Press *Shapes*.')),
  choose('oval', () => t('Pick *Oval*.'), () => t('Oval'), { tool: 'shape' }),
  draw('moon', () => t('Draw a round moon.'), [0.64, 0.17], [0.77, 0.372], 'oval'),
  color('moon', () => t('Give the moon a pale color.'), () => t('Cream'), '#fbe7a1'),
  effect('moon', () => t('Pick *Glow*, and the moon shines.'), () => t('Glow')),
  shapesAgain(),
  choose('star', () => t('Pick *Star*.'), () => t('Star'), { tool: 'shape' }),
  draw('star', () => t('Draw a small star.'), [0.16, 0.2], [0.2, 0.262]),
  color('star', () => t('Pick a color for your star.'), () => t('White'), '#ffffff'),
  copy('star', 'star2', () => t('One star is lonely. Press *Make a copy*.')),
  move('star2', () => t('Drag it somewhere else in the sky.'), [0.4, 0.3]),
  copy('star2', 'star3', () => t('And one more. *Make a copy*!')),
  move('star3', () => t('Drag this one too.'), [0.9, 0.2]),
  press('pen', () => t('Now mountains. Press *Curve*.')),
  dots('hills', () => t('Click the dots in order, then dot 1 again.'), [[0.02, 0.75], [0.2, 0.5], [0.36, 0.7], [0.58, 0.44], [0.78, 0.68], [0.98, 0.56], [0.98, 0.97], [0.02, 0.97]]),
  color('hills', () => t('Mountains at night are dark. Pick a color.'), () => t('Dark gray'), '#4b5262'),
  press('text', () => t('Last, a title. Press *Text*.')),
  type('title', () => t('Click on the mountains and type a name for your picture.'), () => t('Good night'), [0.3, 0.84]),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  color('title', () => t('Pick a light color, so it is easy to read.'), () => t('White'), '#ffffff'),
]

export const leafSteps = (): LessonStep[] => [
  press('pen', () => t('This one draws any shape you can think of. Press *Curve*.')),
  dots('leaf', () => t('Click the dots in order, then dot 1 again.'), [[0.5, 0.2], [0.62, 0.52], [0.5, 0.88], [0.38, 0.52]]),
  curveCorner('right', () => t('Double-click this corner to make it round.'), 'leaf', 1),
  curveCorner('left', () => t('Now the other side. See? A leaf!'), 'leaf', 3),
  color('leaf', () => t('Give your leaf a color.'), () => t('Green'), '#22c55e'),
  press('move', () => t('Press *Arrange*, to move it around.'), 'arrange'),
  copy('leaf', 'leaf2', () => t('Leaves like friends. Press *Make a copy*.')),
  move('leaf2', () => t('Drag the copy to the side.'), [0.76, 0.56]),
  resize('leaf2', () => t('Pull a corner to make it smaller.'), 0.6),
  turn('leaf2', () => t('Turn it with the round handle on top.')),
  color('leaf2', () => t('Give the small one its own color.'), () => t('Orange'), '#f97316'),
]

export const appleSteps = (): LessonStep[] => [
  press('shape', () => t('Let’s draw an apple. Press *Shapes*.')),
  choose('oval', () => t('Pick *Oval*.'), () => t('Oval'), { tool: 'shape' }),
  draw('apple', () => t('Draw a big round apple.'), [0.3, 0.3], [0.56, 0.69], 'oval'),
  color('apple', () => t('Make the apple red.'), () => t('Red'), '#ef4444'),
  press('draw', () => t('It needs a stem. Press *Draw*.')),
  scribble('stem', () => t('Draw a little stem on top, like with a pencil.'), [[0.43, 0.31], [0.435, 0.24], [0.46, 0.18]]),
  press('move', () => t('Press *Arrange*, then we cut it.'), 'ready'),
  pick('apple', () => t('Click the apple.')),
  press('cut', () => t('Now the fun part. Press *Scissors*.')),
  snip('half', () => t('Drag straight down through the apple. Snip!'), [0.43, 0.2], [0.43, 0.8]),
  press('move', () => t('Press *Arrange*, to pull it apart.'), 'apart'),
  // Both halves are picked after the cut. Letting go of them first moves only one.
  pickThePage(() => t('Click an empty part of the page.')),
  move('half', () => t('Drag one half to the side.'), [0.75, 0.5]),
  press('picker', () => t('Want the very same red again? Press *Color picker*.')),
  takeColor('apple', () => t('Click the apple, and you have its red.')),
  press('brush', () => t('Now press *Brush*, to paint with that red.')),
  paint('dot', () => t('Paint a tiny apple in the corner.'), 'brush', [[[0.12, 0.82], [0.14, 0.8], [0.15, 0.83], [0.12, 0.84]]]),
]

const FLOWER: PagePoint = [0.3, 0.5]

export const tricksSteps = (): LessonStep[] => [
  press('brush', () => t('Let’s paint a flower. Press *Brush*.')),
  toolColor('petals', () => t('Pick a color for your flower.'), () => t('Red'), '#ef4444', 'brush'),
  slide('size', () => t('Make the brush bigger with *Size*.'), () => t('Size'), 0.6, { within: '[data-tour="settings"]', tool: 'brush' }),
  paint('petals', () => t('Click five times, close together. A flower!'), 'brush', [[[0.3, 0.42]], [[0.345, 0.475]], [[0.33, 0.56]], [[0.27, 0.56]], [[0.255, 0.475]]]),
  press('clone', () => t('One flower is lonely. Press *{tool}*.', { tool: toolName('clone') })),
  slide('copy-size', () => t('Make the brush bigger with *Size*.'), () => t('Size'), 0.6, { within: '[data-tour="settings"]', tool: 'clone' }),
  copyFrom(() => t('Click the middle of the flower, to copy from there.'), FLOWER),
  paint('grow', () => t('Now rub around over here. A second flower grows!'), 'clone', [
    [[0.7, 0.5], [0.66, 0.42], [0.72, 0.4], [0.76, 0.47], [0.74, 0.57], [0.67, 0.58], [0.64, 0.5], [0.7, 0.5]],
  ]),
  press('push', () => t('Press *{tool}*. It moves paint, as if it were still wet.', { tool: toolName('push') })),
  paint('stretch', () => t('Drag a petal outward. See it stretch?'), 'push', [[[0.3, 0.42], [0.3, 0.34], [0.3, 0.25]]]),
  press('zoom', () => t('Press *Zoom*, to look from close up.')),
  zoomIn(() => t('Click the flower a few times. It gets bigger and bigger!'), FLOWER),
  press('hand', () => t('Press *Hand*, to slide the page around.')),
  slidePage(() => t('Drag the page, to get to the other flower.'), [0.4, 0.5], [0.2, 0.5]),
  button('fit', () => t('Press *Fit*, to see everything again.'), () => named(t('Fit on screen'))),
]

export const sunsetSteps = (): LessonStep[] => [
  press('select', () => t('First, only the sky. Press *Select*.')),
  selectArea('sky', () => t('Drag over the top part of the page.'), [0.005, 0.005], [0.995, 0.6]),
  toolColor('sky', () => t('Pick a warm color.'), () => t('Orange'), '#f97316', 'select'),
  fillArea('fill-sky', () => t('Press *Fill*. Only the part you picked gets the color.')),
  button('swap', () => t('Press *Swap*, to pick the other part instead.'), () => `[data-tour="settings"] ${named(t('Select everything else'))}`, { needs: [needTool('select')] }),
  toolColor('sea', () => t('Now a color for the sea.'), () => t('Blue'), '#3b5bfd', 'select'),
  fillArea('fill-sea', () => t('And *Fill* again.')),
  button('let-go', () => t('Press *Let go*. Now you can work on everything again.'), () => `[data-tour="settings"] ${named(t('Let go'))}`, { done: (run) => !run.doc()?.selection, needs: [needTool('select')] }),
  press('shape', () => t('Now the sun. Press *Shapes*.')),
  choose('oval', () => t('Pick *Oval*.'), () => t('Oval'), { tool: 'shape' }),
  draw('sun', () => t('Draw a big sun, half in the sky and half in the sea.'), [0.39, 0.42], [0.61, 0.75], 'oval'),
  color('sun', () => t('Make the sun bright.'), () => t('Yellow'), '#facc15'),
  press('fade', () => t('Press *Fade*. It makes things melt away softly.')),
  fadeAway('sun', () => t('Pick *Fade bottom*. The sun sinks into the sea!'), () => t('Fade bottom')),
]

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
