import { createCanvas, createId, getContext2d } from '../editor/document.ts'
import { keepTogether } from '../editor/layers.ts'
import { goToPage, insertPages } from '../editor/pages.ts'
import type { DesignPage, EditorDocument, Layer, TextLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { buildLayout, loadLayoutFonts, type LayoutPlan } from '../layouts/layouts.ts'

// What lessons start from, so there is real work to do right away: a page that needs tidying, a sheet
// full of plain words, the pages of a booklet. Only shapes, words and colors, like the ready layouts.

type Things = Record<string, Layer | undefined>

const texts = (doc: EditorDocument) => doc.layers.filter((l): l is TextLayer => l.kind === 'text')

// Nothing is picked at first, so the learner picks it.
async function pageFrom(plan: LayoutPlan): Promise<EditorDocument> {
  await loadLayoutFonts(plan)
  return { ...buildLayout(plan), activeLayerId: '' }
}

// ---------------------------------------------------------------------------------------------
// A messy page: a title in the wrong place, crooked cards, a badge behind one of them, and a leftover

const GOODS = () => [
  { name: t('Apples'), price: '$3', x: 0.19, y: 0.46 },
  { name: t('Bread'), price: '$4', x: 0.48, y: 0.6 },
  { name: t('Honey'), price: '$9', x: 0.78, y: 0.43 },
]

const MESSY: LayoutPlan = {
  id: 'lesson-messy',
  name: '',
  use: '',
  width: 1200,
  height: 800,
  colors: 'sunny',
  styles: {
    title: { name: 'Title', font: 'heebo', size: 0.045, weight: 800, color: 'ink' },
    name: { name: 'Details', font: 'heebo', size: 0.036, weight: 600, color: 'ink' },
    price: { name: 'Subtitle', font: 'heebo', size: 0.07, weight: 900, color: 'main' },
  },
  draw: (k) => {
    k.rect(0.09, 0.12, 0.1, 0.06, { fill: 'soft' })
    k.star(0.86, 0.29, 0.14, { fill: 'accent', sides: 12 })
    for (const { name, price, x, y } of GOODS()) {
      k.rect(x, y, 0.23, 0.2, { fill: 'paper', corners: 0.15, outline: { color: 'soft', width: 0.004 } })
      k.text('name', name, { x, y: y - 0.07, width: 0.2 })
      k.text('price', price, { x, y: y + 0.05, width: 0.2 })
    }
    k.text('title', t('Fresh today'), { x: 0.24, y: 0.9, width: 0.3 })
  },
}

export async function messyPage(): Promise<EditorDocument> {
  let doc = await pageFrom(MESSY)
  // Each card is one thing: its paper, its name and its price.
  const cards = doc.layers.slice(2, 11).map((l) => l.id)
  for (let i = 0; i < 3; i++) doc = keepTogether(doc, cards.slice(i * 3, i * 3 + 3), { id: `lesson-card-${i}`, name: GOODS()[i].name })
  return { ...doc, activeLayerId: '' }
}

export const messyThings = (doc: EditorDocument): Things => ({ leftover: doc.layers[0], badge: doc.layers[1], card: doc.layers[2], title: doc.layers.at(-1) })

// ---------------------------------------------------------------------------------------------
// A weekly sheet: all its words are there, but plain

const WEEKLY: LayoutPlan = {
  id: 'lesson-weekly',
  name: '',
  use: '',
  width: 1240,
  height: 1600,
  colors: 'sky',
  styles: {
    date: { name: 'Small words', font: 'heebo', size: 0.032, weight: 600, color: 'main' },
    body: { name: 'Body text', font: 'heebo', size: 0.03, weight: 400, color: 'ink', lineHeight: 1.5 },
  },
  draw: (k) => {
    k.rect(0.5, 0.11, 1, 0.22 * (1600 / 1240), { fill: 'soft' })
    k.text('date', t('Week of June 14'), { y: 0.175, width: 0.6 })
    k.text('body', [t('The new garden on Oak Street is open. It has tall trees, a small pond and a quiet corner with benches. Thank you to everyone who helped to plant it.'), t('The library has new shelves, and more than two hundred new books to fill them. Come in, sit down and read. The door is open Sunday to Thursday, until six.'), t('Found on Main Square: a blue umbrella and one warm glove. Ask for them at the front desk.')].join('\n'), {
      y: 0.27,
      width: 0.84,
      align: 'start',
      fromTop: true,
    })
    k.rect(0.5, 0.86, 1, 0.28 * (1600 / 1240), { fill: 'soft' })
    k.text('body', [t('Sunday: garden work, 10:00 AM'), t('Tuesday: story hour, 4:00 PM'), t('Thursday: bake sale, 2:00 PM')].join('\n'), { y: 0.86, width: 0.7, align: 'start' })
  },
}

// Made to be filled in again every week, so "Fill in the words" is right there by the pages.
export async function weeklyPage(): Promise<EditorDocument> {
  const doc = await pageFrom(WEEKLY)
  const { date } = weeklyThings(doc)
  return { ...doc, refill: {}, layers: doc.layers.map((l) => (l.id === date?.id ? { ...l, name: t('Date') } : l)) }
}

export function weeklyThings(doc: EditorDocument): Things {
  const [date, story, times] = texts(doc)
  return { date, story, times }
}

// ---------------------------------------------------------------------------------------------
// A booklet: a cover, and a long text that runs off the second page

const BOOKLET: LayoutPlan = {
  id: 'lesson-booklet',
  name: '',
  use: '',
  width: 900,
  height: 1200,
  colors: 'forest',
  styles: {
    title: { name: 'Title', font: 'frank-ruhl-libre', size: 0.12, weight: 800, color: 'main', lineHeight: 1.1 },
    body: { name: 'Body text', font: 'frank-ruhl-libre', size: 0.052, weight: 400, color: 'ink', lineHeight: 1.5 },
  },
  draw: () => {},
}

const story = () =>
  [
    t('A garden starts small. All you need is a sunny spot, some good soil and a little time during the week.'),
    t('First, choose your spot. Most vegetables want six hours of sun. Stay close to water, so you do not have to carry it far.'),
    t('Next, get the soil ready. Dig as deep as your shovel, take out the stones, and mix in old leaves or compost.'),
    t('Now plant your seeds. Small seeds go just under the top of the soil. Big seeds go twice as deep as they are wide.'),
    t('Water in the morning, slowly, close to the ground. If the soil feels wet, wait another day.'),
    t('Pull out weeds while they are small. A few minutes now and then is easier than a whole afternoon once a month.'),
    t('Pick your vegetables as soon as they are ready. The more you pick, the more will grow.'),
    t('At the end of the season, keep a few seeds in a dry envelope. Next year they will be a new garden.'),
  ].join('\n')

export async function bookletPage(): Promise<EditorDocument> {
  const cover = await pageFrom({
    ...BOOKLET,
    draw: (k) => {
      k.rect(0.5, 0.5, 0.86, 0.9 * (1200 / 900), { fill: null, outline: { color: 'accent', width: 0.008 } })
      k.line(0.5, 0.56, 0.24, 'accent', 0.008)
      k.text('title', t('Your first garden'), { y: 0.36, width: 0.7 })
    },
  })
  const inside = buildLayout({ ...BOOKLET, draw: (k) => k.text('body', story(), { y: 0.09, width: 0.8, align: 'start', fromTop: true }) })
  const second: DesignPage = { id: createId('page'), width: inside.width, height: inside.height, background: '#ffffff', layers: inside.layers, activeLayerId: '' }
  return goToPage(insertPages(cover, [second]), 0)
}

export const bookletThings = (doc: EditorDocument): Things => ({ title: texts(doc)[0], story: doc.pages?.[1]?.layers[0] })

// ---------------------------------------------------------------------------------------------
// Photos. The app has no pictures of its own, so "Show me" makes plain shapes out of colors to
// practice on, and the learner's own photo works just the same.

type Point = [number, number]

function blob(ctx: CanvasRenderingContext2D, color: string, [cx, cy]: Point, [rx, ry]: Point) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(cx * width, cy * height, rx * width, ry * height, 0, 0, Math.PI * 2)
  ctx.fill()
}

// Hills under the sky, in bright or in tired colors.
export function hills(width: number, height: number, dull: boolean): HTMLCanvasElement {
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  const tones = dull ? ['#7d8a99', '#b3b0a4'] : ['#2f8fe0', '#ffd9a0']
  sky.addColorStop(0, tones[0])
  sky.addColorStop(1, tones[1])
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  blob(ctx, dull ? '#c9c3a8' : '#ffe27a', [0.7, 0.3], [0.07, 0.105])
  blob(ctx, dull ? '#6f7f73' : '#4fb286', [0.2, 1.05], [0.55, 0.45])
  blob(ctx, dull ? '#5d6d5c' : '#2e8b57', [0.8, 1.1], [0.6, 0.45])
  return canvas
}

// The marks of age on the old photo.
export const SPOT: Point = [0.32, 0.27]
export const SCRATCH: Point[] = [[0.44, 0.44], [0.48, 0.36], [0.52, 0.3], [0.56, 0.22]]
export const POLE: [Point, Point] = [[0.2, 0.36], [0.2, 0.78]]

export function oldPhoto(width: number, height: number): HTMLCanvasElement {
  const canvas = hills(width, height, true)
  const ctx = getContext2d(canvas)
  // A speck of dust, a scratch, and a pole that spoils the view.
  blob(ctx, '#2a2a2e', SPOT, [0.011, 0.0165])
  ctx.strokeStyle = '#eceae2'
  ctx.lineWidth = width / 300
  ctx.beginPath()
  for (const [x, y] of SCRATCH) ctx.lineTo(x * width, y * height)
  ctx.stroke()
  ctx.fillStyle = '#3b3f45'
  ctx.fillRect((POLE[0][0] - 0.006) * width, POLE[0][1] * height, 0.012 * width, (POLE[1][1] - POLE[0][1]) * height)
  return canvas
}

// A jar on a plain wall, with a dent in its side.
export const DENT: [Point, Point] = [[0.405, 0.52], [0.378, 0.52]]
export const LID: Point = [0.5, 0.275]
export const LABEL: Point = [0.5, 0.72]

export function jarPhoto(width: number, height: number): HTMLCanvasElement {
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  const x = (share: number) => share * width
  const y = (share: number) => share * height
  ctx.fillStyle = '#cfcac0'
  ctx.fillRect(0, 0, width, height)
  // The jar: lighter on one side, darker on the other, so it looks round.
  const glass = ctx.createLinearGradient(x(0.37), 0, x(0.63), 0)
  glass.addColorStop(0, '#b4631c')
  glass.addColorStop(0.35, '#e8a13c')
  glass.addColorStop(1, '#a45614')
  ctx.fillStyle = glass
  ctx.beginPath()
  ctx.moveTo(x(0.41), y(0.32))
  ctx.lineTo(x(0.59), y(0.32))
  ctx.quadraticCurveTo(x(0.63), y(0.34), x(0.63), y(0.42))
  ctx.lineTo(x(0.63), y(0.8))
  ctx.quadraticCurveTo(x(0.63), y(0.86), x(0.59), y(0.86))
  ctx.lineTo(x(0.41), y(0.86))
  ctx.quadraticCurveTo(x(0.37), y(0.86), x(0.37), y(0.8))
  ctx.lineTo(x(0.37), y(0.62))
  ctx.bezierCurveTo(x(0.37), y(0.56), x(0.392), y(0.56), x(0.392), y(0.52))
  ctx.bezierCurveTo(x(0.392), y(0.48), x(0.37), y(0.48), x(0.37), y(0.42))
  ctx.lineTo(x(0.37), y(0.42))
  ctx.quadraticCurveTo(x(0.37), y(0.34), x(0.41), y(0.32))
  ctx.fill()
  ctx.fillStyle = '#7a3b2e'
  ctx.beginPath()
  ctx.roundRect(x(0.4), y(0.23), x(0.2), y(0.09), x(0.01))
  ctx.fill()
  ctx.fillStyle = '#f7d08a'
  ctx.fillRect(x(0.37), y(0.65), x(0.26), y(0.14))
  return canvas
}
