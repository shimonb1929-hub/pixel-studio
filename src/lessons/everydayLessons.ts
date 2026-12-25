import type { EditorDocument, Layer, TableLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import type { HandStep } from './hand.ts'
import type { LessonRun, LessonStep, Need } from './lesson.ts'
import { button, choose, color, download, draw, finishTyping, font, move, named, needTool, openMore, paint, pick, pickAround, press, resize, slide, takeColor, toolColor, turn, toolButton, type, writeInside } from './steps.ts'

// Everyday jobs, for someone's first hour: a sign, a tidy page, a weekly sheet, a price list, a map.
// Each explains one tool (or a few that go together) and shows all of what it does, on real work.

const shapesAgain = (id: string, say = () => t('Press *Shapes* again.')) => press('shape', say, id)

// Shapes: boxes, stars and lines, their settings, and words on them.
export const signSteps = (): LessonStep[] => [
  press('shape', () => t('Let’s make a store sign. Press *Shapes*. It draws boxes, stars, lines and more.')),
  choose('rectangle', () => t('Now pick *Rectangle*.'), () => t('Rectangle'), { tool: 'shape' }),
  draw('board', () => t('Press on the page, drag, and let go. That’s your sign.'), [0.08, 0.3], [0.92, 0.72]),
  color('board', () => t('Give it a color that people notice.'), () => t('Red'), '#ef4444'),
  slide('corners', () => t('Slide *Round corners*. The sign looks softer.'), () => t('Round corners'), 0.35, { panel: 'settings', picked: 'board' }),
  ...writeInside('board', () => t('Press *Write inside*. The words stay in the middle of the shape.'), () => t('Type what’s going on, like Big sale.'), () => t('Big sale')),
  shapesAgain('shapes-star', () => t('Now a price badge. Press *Shapes* again.')),
  choose('star', () => t('Pick *Star*.'), () => t('Star'), { tool: 'shape' }),
  draw('badge', () => t('Draw a star over the corner of your sign.'), [0.68, 0.05], [0.97, 0.48]),
  slide('points', () => t('Slide *Points* up. More points, and it’s a real sale badge.'), () => t('Points'), 0.26, { panel: 'settings', picked: 'badge' }),
  color('badge', () => t('Make the badge yellow, so it stands out.'), () => t('Yellow'), '#facc15'),
  ...writeInside('badge', () => t('Press *Write inside* here too.'), () => t('Type how much people save, like 50% off.'), () => t('50% off'), slide('words-size', () => t('Slide *Size*, so the words fill the badge.'), () => t('Size'), 0.36, { within: `section${named(t('Text'))}`, panel: 'settings' })),
  shapesAgain('shapes-line', () => t('Last, show people the way. Press *Shapes* again.')),
  choose('line', () => t('Pick *Line*.'), () => t('Line'), { tool: 'shape' }),
  draw('arrow', () => t('Draw a line under your sign.'), [0.25, 0.86], [0.75, 0.86]),
  slide('thick', () => t('Slide *Thickness*, to make it strong.'), () => t('Thickness'), 0.55, { panel: 'settings', picked: 'arrow' }),
  choose('head', () => t('Under *Arrow heads*, pick *At the end*. Your line is an arrow!'), () => t('At the end'), { within: `[role="radiogroup"]${named(t('Arrow heads'))}`, panel: 'settings', picked: 'arrow' }),
  choose('dash', () => t('Pick *Dashed*. Lines can be solid, dashed or dotted.'), () => t('Dashed'), { within: `[role="radiogroup"]${named(t('Line style'))}`, panel: 'settings', picked: 'arrow' }),
  button('undo', () => t('Liked it better before? *Undo* takes back your last step.'), () => named(t('Undo')), { done: (run) => run.host.canRedo() }),
  button('redo', () => t('Changed your mind? *Redo* does it again.'), () => named(t('Redo')), { done: (run) => !run.host.canRedo() }),
]

const quick = (label: string) => `[data-quickbar] ${named(label)}`
const setting = (label: string) => `[data-tour="settings"] ${named(label)}`
const several = (run: LessonRun): Need | null => (run.host.pickedIds().length > 1 ? null : { say: t('Drag a box around all three cards.'), at: { page: CARDS }, show: (h: HandStep) => around(h, run) })
const CARDS: [number, number, number, number] = [0.03, 0.34, 0.97, 0.76]
const around: LessonStep['show'] = (h, run) => pickAround('cards', () => '', [CARDS[0], CARDS[1]], [CARDS[2], CARDS[3]]).show(h, run)

const together = (doc: EditorDocument | null) => doc?.layers.filter((l) => l.group).length ?? 0

// Arrange: pick, move, resize, turn, bring to the front, copy, delete, and many things at once.
export const tidySteps = (): LessonStep[] => [
  // Arrange is on already, so this waits for a real press: nobody should miss what it does.
  button('press-move', () => t('This page is a mess! Press *Arrange*. It moves and sizes everything.'), () => toolButton('move')),
  pick('leftover', () => t('This empty box is left over. Click it, to pick it.')),
  button('delete', () => t('Press *Delete*, and it’s gone.'), () => quick(t('Delete')), { picked: 'leftover', done: (run) => (run.doc()?.layers.length ?? 0) < (run.before?.layers.length ?? 0) }),
  move('title', () => t('Drag the big words up to the top. A line shows when they are in the middle.'), [0.5, 0.12]),
  resize('title', () => t('Pull a corner to make them bigger. They never get blurry.'), 1.7),
  pick('badge', () => t('The badge hides behind a card. Click the part you see.'), [0.86, 0.23]),
  button('front', () => t('Press *To front*. Now it’s on top of everything.'), () => quick(t('To front')), { done: (run) => run.doc()?.layers.at(-1)?.id === run.thing('badge')?.id, picked: 'badge' }),
  move('badge', () => t('Drag it up, next to the big words.'), [0.9, 0.14]),
  turn('badge', () => t('Turn it with the round handle on top.'), 0.35),
  pickAround('cards', () => t('Now the cards. Drag a box around all three, and they are picked together.'), [CARDS[0], CARDS[1]], [CARDS[2], CARDS[3]]),
  button('tidy', () => t('Press *Tidy up*. A straight row, with even spaces!'), () => setting(t('Tidy up')), { needs: [several], done: (run) => run.doc()?.layers !== run.before?.layers }),
  move('card', () => t('Drag one card down a little. They all come along.'), [0.17, 0.62]),
  button('copy', () => t('Need them twice? Press *Make a copy*.'), () => quick(t('Make a copy')), { done: (run) => run.added().length > 0 }),
  button('undo', () => t('Too many? *Undo* takes back your last step.'), () => named(t('Undo')), { done: (run) => run.host.canRedo() }),
  pickAround('top', () => t('Now drag a box around the big words and the badge.'), [0.03, 0.02], [0.99, 0.2]),
  button('together', () => t('Press *Keep together*. From now on, they move as one.'), () => setting(t('Keep together')), { needs: [needTool('move')], done: (run) => together(run.doc()) > together(run.before) }),
]

const wordsOf = (layer: Layer | null) => (layer?.kind === 'text' ? layer.text : '')

const styleOf = (run: LessonRun, name: string) => {
  const layer = run.thing(name)
  return layer?.kind === 'text' ? layer.style : null
}
const inText = (group: string) => `[role="radiogroup"]${named(group)}`

// Text: titles, long text, lists, and changing the words again next week.
export const weeklySteps = (): LessonStep[] => [
  press('text', () => t('A sheet you give out every week! Press *Text*. It writes all your words.')),
  type('title', () => t('Click near the top and type the name of your sheet.'), () => t('Town news'), [0.32, 0.07]),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  resize('title', () => t('Pull a corner to make the name big.'), 1.5),
  font('title', () => t('Open the fonts, and pick one you like.')),
  move('title', () => t('Drag it to the middle of the blue part. A line shows when it’s right.'), [0.5, 0.085]),
  pick('story', () => t('Now the long text. Click it.')),
  choose('even', () => t('Pick *Even edges*. Both sides are straight now, like in a newspaper.'), () => t('Even edges'), { within: `section${named(t('Text'))}`, panel: 'settings', picked: 'story' }),
  openMore('more', () => t('Press *More* in the Text panel. The finer settings are there.'), 'story'),
  slide('lines', () => t('Slide *Line spacing*, to give the lines more air.'), () => t('Line spacing'), 0.62, { panel: 'settings', picked: 'story' }),
  {
    ...button('first', () => t('Under *Big first letter*, pick one. It starts like a book!'), () => `${inText(t('Big first letter'))} [role="radio"][aria-checked="false"]`, { panel: 'settings', picked: 'story' }),
    done: (run) => (styleOf(run, 'story')?.dropCap ?? 0) > 0,
  },
  pick('times', () => t('Now the times at the bottom. Click them.')),
  choose('list', () => t('Under *List*, pick *Dots*. Every line gets its own dot.'), () => t('Dots'), { within: inText(t('List')), panel: 'settings', picked: 'times' }),
  button('bold', () => t('Press *Bold*, so nobody misses them.'), () => `section${named(t('Text'))} ${named(t('Bold'))}`, { panel: 'settings', picked: 'times', done: (run) => styleOf(run, 'times')?.weight !== undefined && JSON.stringify(run.thing('times')) !== JSON.stringify(run.was('times')) }),
  button('marker', () => t('Press *Color behind words*, like a highlighter.'), () => `section${named(t('Text'))} ${named(t('Color behind words'))}`, { panel: 'settings', picked: 'times', done: (run) => !!styleOf(run, 'times')?.highlight }),
  // The window covers the lesson's own bar, so all of it is said at once, before it opens.
  button('fill', () => t('A new week? Press *Fill in the words*, change the date, then *Put them in*. The design stays!'), () => named(t('Fill in the words')), {
    done: (run) => !document.querySelector('dialog[open]') && wordsOf(run.thing('date')) !== wordsOf(run.was('date')),
    show: async (h) => {
      await h.click(named(t('Fill in the words')))
      await h.wait(900)
      const box = document.querySelector<HTMLTextAreaElement>(`dialog[open] textarea${named(t('Date'))}`) ?? [...document.querySelectorAll<HTMLLabelElement>('dialog[open] label')].find((l) => l.textContent?.trim() === t('Date'))?.control
      if (box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement) {
        await h.press(box)
        box.focus()
        box.select()
        await h.type(t('Week of June 21'))
      }
      await h.wait(700)
      await h.clickThe('dialog[open] button', t('Put them in'))
    },
  }),
  download(() => t('Press *Download*. *Page* is best for printing. Have a look, then close it.')),
]

const table = (run: LessonRun, doc = run.doc()) => doc?.layers.find((l): l is TableLayer => l.kind === 'table')
const filled = (run: LessonRun) => table(run)?.cells.flat().filter((words) => words.trim()).length ?? 0
const inTable = (label: string) => `section${named(t('Table'))} ${named(label)}`
const tableChanged = (run: LessonRun) => JSON.stringify({ ...table(run), box: 0 }) !== JSON.stringify({ ...table(run, run.before), box: 0 })

// Tables and QR codes.
export const priceSteps = (): LessonStep[] => [
  press('text', () => t('Let’s make a price list. Press *Text*.')),
  button('table', () => t('Press *Table*. It lines everything up by itself.'), () => '[data-tour="settings"] button', { text: () => t('Table'), needs: [needTool('text')], keep: 'table', done: (run) => run.added().some((l) => l.kind === 'table') }),
  {
    ...button('cells', () => t('Type what you sell. The *Tab* key jumps to the next box. Fill a few boxes.'), () => ''),
    at: (run) => {
      const place = run.place(table(run) ?? null)
      return place && { page: place }
    },
    done: (run) => filled(run) >= 4,
    show: async (h) => {
      const words = [t('Cake'), t('Size'), t('Price'), t('Honey cake'), t('Small'), '$12', t('Apple cake'), t('Large'), '$20']
      for (const [i, word] of words.entries()) {
        if (i) await h.key('Tab')
        await h.type(word, 40)
      }
    },
  },
  finishTyping('typed', () => t('All done typing? Press *Arrange*.')),
  button('row', () => t('More to sell? Press *Add a row*.'), () => inTable(t('Add a row')), { panel: 'settings', picked: 'table', done: (run) => (table(run)?.cells.length ?? 0) > (table(run, run.before)?.cells.length ?? 0) }),
  button('stripes', () => t('Press *Stripes*. A long list gets easy to read.'), () => inTable(t('Stripes')), { panel: 'settings', picked: 'table', done: tableChanged }),
  button('fit', () => t('Press *Fit columns to words*. Long words get more room.'), () => `section${named(t('Table'))} button`, { text: () => t('Fit columns to words'), panel: 'settings', picked: 'table' }),
  button('heading', () => t('Every part has its own color. Press *Heading*, to color the top row.'), () => inTable(t('{part} color', { part: t('Heading') })), { panel: 'settings', picked: 'table' }),
  color('table', () => t('Now pick a color for it.'), () => t('Green'), '#22c55e'),
  press('text', () => t('Now a code that phones can read. Press *Text*.'), 'text-code'),
  // The window covers the lesson's own bar, so all of it is said at once, before it opens.
  button('code', () => t('Press *QR code*, type a phone number or a web page, then press *Add*.'), () => '[data-tour="settings"] button', {
    text: () => t('QR code'),
    needs: [needTool('text')],
    keep: 'code',
    done: (run) => run.added().length > 0 && !document.querySelector('dialog[open]'),
    show: async (h) => {
      await h.clickThe('[data-tour="settings"] button', t('QR code'))
      await h.wait(700)
      document.querySelector<HTMLElement>('#code-text')?.focus()
      await h.type('example.com', 60)
      await h.wait(600)
      await h.clickThe('dialog[open] button', t('Add'))
    },
  }),
  press('move', () => t('Press *Arrange*, to move it around.'), 'arrange'),
  move('code', () => t('Drag the code to the bottom of the page.'), [0.5, 0.82]),
  press('text', () => t('Now the big words. Press *Text*.'), 'text-title'),
  type('title', () => t('Click at the top and type a name for your list.'), () => t('Our cakes'), [0.3, 0.13]),
  finishTyping('title', () => t('All done typing? Press *Arrange*.')),
  resize('title', () => t('Pull a corner to make them big.'), 1.5),
]

const marker = () => `[role="radiogroup"]${named(t('Ready-made brushes'))} ${named(t('Marker'))}`

// The painting tools: Brush, Fill bucket, Eraser and Color picker, on a map to an event.
export const mapSteps = (): LessonStep[] => [
  press('brush', () => t('A map, so people find you! Press *Brush*. It paints, like on paper.')),
  button('brushes', () => t('Open the brushes. There are pencils, markers, oil paint and more. Try *Marker*.'), () => '[data-tour="settings"] button[aria-haspopup="dialog"]', {
    needs: [needTool('brush')],
    done: () => !!document.querySelector(`[data-tour="settings"] ${named(t('Brushes: {brush}', { brush: t('Marker') }))}`),
    show: async (h) => {
      if (!document.querySelector(marker())) await h.click('[data-tour="settings"] button[aria-haspopup="dialog"]')
      await h.click(marker())
    },
  }),
  toolColor('roads', () => t('Pick dark gray, for the roads.'), () => t('Dark gray'), '#4b5262', 'brush'),
  slide('size', () => t('Make the brush bigger with *Size*.'), () => t('Size'), 0.6, { within: '[data-tour="settings"]', tool: 'brush' }),
  paint('roads', () => t('Paint two roads that cross, from edge to edge.'), 'brush', [
    [[0, 0.45], [0.3, 0.5], [0.6, 0.48], [1, 0.52]],
    [[0.55, 0], [0.57, 0.3], [0.54, 0.7], [0.56, 1]],
  ]),
  press('fill', () => t('Press *{tool}*. One click colors in a whole closed part.', { tool: t('Fill bucket') })),
  toolColor('park', () => t('A park is green. Pick green.'), () => t('Green'), '#22c55e', 'fill'),
  paint('park', () => t('Click between the roads. There’s your park!'), 'fill', [[[0.25, 0.2]]]),
  press('eraser', () => t('Press *Eraser*. It rubs out paint, so let’s make a path in the park.')),
  choose('block', () => t('Pick *Block*. The other erasers are thin, or soft at the edge.'), () => t('Block'), { tool: 'eraser' }),
  paint('path', () => t('Rub a path through the park.'), 'eraser', [[[0.12, 0.05], [0.2, 0.2], [0.35, 0.28], [0.42, 0.42]]]),
  press('picker', () => t('Need the very same green again? Press *Color picker*. It copies any color.')),
  takeColor('green', () => t('Click the park, and you have its green.'), [0.08, 0.25]),
  press('brush', () => t('Press *Brush* again, to paint with that green.'), 'brush-again'),
  paint('trees', () => t('Click along the road, to plant a few trees.'), 'brush', [[[0.68, 0.78]], [[0.81, 0.77]], [[0.94, 0.79]]]),
  press('shape', () => t('Now show the place. Press *Shapes*.')),
  choose('star', () => t('Pick *Star*.'), () => t('Star'), { tool: 'shape' }),
  draw('place', () => t('Draw a star where the event is.'), [0.7, 0.14], [0.82, 0.32]),
  color('place', () => t('Pick a color that shines out.'), () => t('Red'), '#ef4444'),
  press('text', () => t('Say what it is. Press *Text*.')),
  type('words', () => t('Click under the star and type, like We are here.'), () => t('We are here'), [0.66, 0.38], [0.94, 0.38]),
  finishTyping('words', () => t('All done typing? Press *Arrange*.')),
]
