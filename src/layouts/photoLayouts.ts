import { createCanvas, getContext2d } from '../editor/document.ts'
import { hexToLab, labToHex, type PaletteColor } from '../editor/palette.ts'
import { cachedContentBounds } from '../editor/pixels.ts'
import { contrastRatio } from '../editor/readable.ts'
import { boxedLayer, photoOnMainThing, previewCopy } from '../editor/smartPhoto.ts'
import type { PixelLayer } from '../editor/types.ts'
import { live, msg, t } from '../i18n/i18n.ts'
import { buildLayout, type LayoutColors, type LayoutPhoto, type LayoutPlan } from './layouts.ts'

// Layouts made around one photo of the user's own: posters, flyers, invitations, cards, sheets and
// posts. The photo sits inside shapes, showing its main thing, and everything else is words and
// shapes, so every part can be changed. Words never sit on the bare photo: they are on the page or
// on a solid color, so they can always be read.

const CARD = { width: 1500, height: 2100 }
const A4 = { width: 2480, height: 3508 }
const A3 = { width: 3508, height: 4961 }
const LETTER = { width: 2550, height: 3300 }

const SERIF = 'frank-ruhl-libre'
const SANS = 'heebo'
const ROUND = 'playpen-sans-hebrew'

// The height of a page as a share of its width, for things that run from top to bottom.
const tall = (page: { width: number; height: number }) => page.height / page.width

export const PHOTO_LAYOUTS: LayoutPlan[] = live<LayoutPlan[]>([
  {
    id: 'poster-photo-big',
    name: msg('Big photo poster'),
    use: msg('Your photo fills the top and melts into a strong color for the words.'),
    ...A3,
    colors: 'sky',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.115, weight: 900, color: 'onMain', lineHeight: 1 },
      subtitle: { name: msg('Subtitle'), font: SANS, size: 0.04, weight: 500, color: 'onMain', lineHeight: 1.3 },
      details: { name: msg('Details'), font: SANS, size: 0.036, weight: 700, color: 'onMain', lineHeight: 1.3 },
    },
    draw: (k) => {
      const photo = k.photoHeight(1, 0.6, 0.72)
      k.rect(0.5, 0.5, 1, tall(A3))
      k.photo(0.5, photo / 2, 1, photo * tall(A3))
      k.fade(photo - 0.2, photo + 0.002, 'main')
      k.text('title', t('The big day'), { oneLine: true, y: 0.775, width: 0.88 })
      k.text('subtitle', t('Something special is coming. Tell everyone!'), { oneLine: true, y: 0.86, width: 0.88 })
      k.line(0.5, 0.905, 0.12, 'accent', 0.005)
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.94, width: 0.88 })
    },
  },
  {
    id: 'flyer-photo-top',
    name: msg('Photo flyer'),
    use: msg('The photo across the top, with a round badge, a title and the details below.'),
    ...A4,
    colors: 'sunny',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.115, weight: 900, color: 'main', lineHeight: 1.05 },
      body: { name: msg('Body text'), font: SANS, size: 0.036, weight: 400, color: 'ink', lineHeight: 1.45 },
      badge: { name: msg('Badge'), font: SANS, size: 0.032, weight: 800, color: 'onMain', lineHeight: 1.15 },
      details: { name: msg('Details'), font: SANS, size: 0.036, weight: 700, color: 'onMain', lineHeight: 1.3 },
    },
    draw: (k) => {
      const photo = k.photoHeight(1, 0.46, 0.56)
      k.photo(0.5, photo / 2, 1, photo * tall(A4))
      k.oval(k.start(0.82), photo, 0.25, 0.25, { fill: 'main', outline: { color: 'page', width: 0.01 } })
      k.text('badge', t('Free to join'), { x: k.start(0.82), y: photo, width: 0.215 })
      k.text('title', t('Join us'), { oneLine: true, x: k.start(0.37), y: 0.655, width: 0.6, align: 'start' })
      k.text('body', t('An evening of learning, good talk and good company. Bring a friend and come as you are.'), { x: k.start(0.5), y: 0.775, width: 0.86, align: 'start' })
      k.rect(0.5, 0.93, 1, 0.14 * tall(A4))
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.91, width: 0.86 })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.95, width: 0.86 })
    },
  },
  {
    id: 'invitation-photo-arch',
    name: msg('Arch invitation'),
    use: msg('An elegant card with your photo in a tall rounded window.'),
    ...CARD,
    colors: 'rose',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.105, weight: 700, color: 'main', lineHeight: 1.05 },
      small: { name: msg('Small words'), font: SANS, size: 0.032, weight: 500, color: 'ink', letterSpacing: 0.1 },
      details: { name: msg('Details'), font: SERIF, size: 0.045, weight: 500, color: 'ink', lineHeight: 1.35 },
    },
    draw: (k) => {
      k.rect(0.5, 0.5, 0.9, 1.3, { fill: null, outline: { color: 'accent', width: 0.003 } })
      k.rect(0.5, 0.335, 0.56, 0.77, { fill: null, corners: 1, outline: { color: 'accent', width: 0.003 } })
      k.photo(0.5, 0.335, 0.52, 0.73, { corners: 1 })
      k.text('small', t('With joy, we invite you'), { oneLine: true, y: 0.655, width: 0.76 })
      k.text('title', t('You are invited'), { oneLine: true, y: 0.73, width: 0.8 })
      k.line(0.5, 0.79, 0.16, 'accent', 0.003)
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.84, width: 0.76 })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.89, width: 0.76 })
    },
  },
  {
    id: 'post-photo',
    name: msg('Social post'),
    use: msg('A square picture with a short title, for sharing.'),
    width: 1080,
    height: 1080,
    colors: 'forest',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.095, weight: 900, color: 'onMain', lineHeight: 1 },
      subtitle: { name: msg('Subtitle'), font: SANS, size: 0.038, weight: 500, color: 'onMain', lineHeight: 1.3 },
    },
    draw: (k) => {
      const photo = k.photoHeight(1, 0.62, 0.74)
      k.rect(0.5, 0.5, 1, 1)
      k.photo(0.5, photo / 2, 1, photo)
      k.fade(photo - 0.22, photo + 0.003, 'main')
      k.rect(k.start(0.11), 0.735, 0.08, 0.01, { fill: 'accent' })
      k.text('title', t('Big news!'), { oneLine: true, x: k.start(0.5), y: 0.81, width: 0.86, align: 'start' })
      k.text('subtitle', t('Something special is coming. Tell everyone!'), { oneLine: true, x: k.start(0.5), y: 0.905, width: 0.86, align: 'start' })
    },
  },
  {
    id: 'card-photo',
    name: msg('Greeting card'),
    use: msg('Your photo like a printed snapshot, a little tilted, with warm words.'),
    ...CARD,
    colors: 'lavender',
    styles: {
      title: { name: msg('Title'), font: ROUND, size: 0.12, weight: 700, color: 'main', lineHeight: 1.1 },
      subtitle: { name: msg('Subtitle'), font: ROUND, size: 0.048, weight: 500, color: 'ink', lineHeight: 1.3 },
    },
    draw: (k) => {
      const photo = k.photoHeight(0.68, 0.32, 0.56) * tall(CARD)
      const middle = 0.4
      k.oval(k.start(0.95), 0.05, 0.5, 0.5, { fill: 'soft' })
      k.oval(k.start(0.04), 0.93, 0.36, 0.36, { fill: 'soft' })
      k.rect(0.5, middle, 0.76, photo + 0.08, { fill: 'accent', rotation: 4 })
      k.rect(0.5, middle, 0.76, photo + 0.08, { fill: 'paper', rotation: -3, outline: { color: 'soft', width: 0.003 } })
      k.photo(0.5, middle, 0.68, photo, { rotation: -3 })
      k.text('title', t('Thank you'), { oneLine: true, y: 0.82, width: 0.84 })
      k.text('subtitle', t('With warm wishes from all of us'), { oneLine: true, y: 0.905, width: 0.8 })
    },
  },
  {
    id: 'sheet-prices',
    name: msg('Price sheet'),
    use: msg('Your photo, a title and a table of prices to type in.'),
    ...A4,
    colors: 'forest',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.1, weight: 800, color: 'main', lineHeight: 1.05 },
      list: { name: msg('List'), font: SANS, size: 0.034, weight: 500, color: 'ink', lineHeight: 1.25 },
      details: { name: msg('Details'), font: SANS, size: 0.03, weight: 500, color: 'ink', lineHeight: 1.35 },
    },
    draw: (k) => {
      const photo = k.photoHeight(1, 0.3, 0.34)
      k.photo(0.5, photo / 2, 1, photo * tall(A4))
      k.rect(0.5, photo, 1, 0.014, { fill: 'accent' })
      k.text('title', t('Our prices'), { oneLine: true, y: 0.42, width: 0.86 })
      const rows = [t('Coffee'), t('Tea'), t('Orange juice'), t('Fresh bread'), t('Cookies'), t('Chocolate cake')]
      const prices = ['$3', '$2', '$4', '$6', '$5', '$18']
      k.table('list', [[t('What'), t('Price')], ...rows.map((name, i) => [name, prices[i]])], { x: 0.5, y: 0.49, width: 0.84, columns: [3, 1] })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.95, width: 0.84 })
    },
  },
  {
    id: 'story-photo',
    name: msg('Phone story'),
    use: msg('A tall picture that fills a phone screen, with room for a few words.'),
    width: 1080,
    height: 1920,
    colors: 'night',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.125, weight: 900, color: 'onMain', lineHeight: 1 },
      subtitle: { name: msg('Subtitle'), font: SANS, size: 0.05, weight: 500, color: 'onMain', lineHeight: 1.3 },
      badge: { name: msg('Badge'), font: SANS, size: 0.042, weight: 700, color: 'ink', lineHeight: 1.1 },
    },
    draw: (k) => {
      const page = { width: 1080, height: 1920 }
      const photo = k.photoHeight(1, 0.56, 0.66)
      k.rect(0.5, 0.5, 1, tall(page))
      k.photo(0.5, photo / 2, 1, photo * tall(page))
      k.fade(photo - 0.2, photo + 0.002, 'main')
      k.text('title', t('Big news!'), { oneLine: true, y: 0.7, width: 0.86 })
      k.text('subtitle', t('Something special is coming. Tell everyone!'), { y: 0.785, width: 0.76 })
      k.rect(0.5, 0.87, 0.7, 0.11, { fill: 'page', corners: 1 })
      k.text('badge', t('Sunday, June 14 · 7:00 PM'), { y: 0.87, width: 0.64 })
    },
  },
  {
    id: 'sheet-info',
    name: msg('Info sheet'),
    use: msg('A page that explains something: the photo, a title and three short parts.'),
    ...A4,
    colors: 'sky',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.085, weight: 800, color: 'ink', lineHeight: 1.05 },
      subtitle: { name: msg('Subtitle'), font: SANS, size: 0.042, weight: 700, color: 'main', lineHeight: 1.2 },
      body: { name: msg('Body text'), font: SANS, size: 0.031, weight: 400, color: 'ink', lineHeight: 1.5 },
      badge: { name: msg('Badge'), font: SANS, size: 0.045, weight: 800, color: 'onMain', lineHeight: 1 },
    },
    draw: (k) => {
      const photo = k.photoHeight(0.84, 0.3, 0.4)
      const top = 0.18
      k.text('title', t('Good to know'), { oneLine: true, x: k.start(0.5), y: 0.09, width: 0.84, align: 'start' })
      k.rect(k.start(0.14), 0.14, 0.12, 0.012, { fill: 'accent' })
      k.photo(0.5, top + photo / 2, 0.84, photo * tall(A4), { corners: 0.06 })
      const parts = [
        [t('What it is'), t('Say in one or two short sentences what this is about.')],
        [t('When and where'), t('The day, the time and the place.')],
        [t('How to join'), t('How to reach you: a phone number or an address.')],
      ]
      parts.forEach(([heading, words], i) => {
        const y = top + photo + 0.075 + i * 0.115
        k.oval(k.start(0.13), y + 0.012, 0.1, 0.1)
        k.text('badge', String(i + 1), { x: k.start(0.13), y: y + 0.012, width: 0.08 })
        k.text('subtitle', heading, { x: k.start(0.57), y: y - 0.012, width: 0.7, align: 'start' })
        k.text('body', words, { x: k.start(0.57), y: y + 0.008, fromTop: true, width: 0.7, align: 'start' })
      })
    },
  },
  {
    id: 'poster-photo-frame',
    name: msg('Framed poster'),
    use: msg('Your photo like a picture on a wall, with a wide calm edge and a title below.'),
    ...A3,
    colors: 'night',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.085, weight: 800, color: 'ink', lineHeight: 1.05 },
      small: { name: msg('Small words'), font: SANS, size: 0.028, weight: 600, color: 'ink', letterSpacing: 0.16, lineHeight: 1.3 },
    },
    draw: (k) => {
      const photo = k.photoHeight(0.8, 0.42, 0.66)
      // A lower photo leaves more room under it: everything moves down together.
      const top = 0.07 + (0.66 - photo) * 0.35
      const words = top + photo
      k.rect(0.5, top + photo / 2, 0.83, photo * tall(A3) + 0.03, { fill: null, outline: { color: 'accent', width: 0.003 } })
      k.photo(0.5, top + photo / 2, 0.8, photo * tall(A3))
      k.text('title', t('A night to remember'), { y: words + 0.1, width: 0.86 })
      k.line(0.5, words + 0.178, 0.12, 'accent', 0.004)
      k.text('small', t('Sunday, June 14 · 7:00 PM'), { oneLine: true, y: words + 0.206, width: 0.86 })
    },
  },
  {
    id: 'flyer-photo-round',
    name: msg('Round photo flyer'),
    use: msg('Your photo in a big circle, with cheerful dots of color around it.'),
    ...A4,
    colors: 'sunny',
    styles: {
      title: { name: msg('Title'), font: ROUND, size: 0.115, weight: 800, color: 'main', lineHeight: 1.05 },
      subtitle: { name: msg('Subtitle'), font: ROUND, size: 0.045, weight: 600, color: 'ink', lineHeight: 1.3 },
      details: { name: msg('Details'), font: SANS, size: 0.036, weight: 500, color: 'ink', lineHeight: 1.35 },
    },
    draw: (k) => {
      k.oval(k.start(0.62), 0.27, 0.98, 0.98, { fill: 'soft' })
      k.oval(k.start(0.16), 0.13, 0.2, 0.2, { fill: 'accent' })
      k.photo(k.start(0.55), 0.31, 0.78, 0.78, { round: true, outline: { color: 'page', width: 0.012 } })
      k.oval(k.start(0.88), 0.5, 0.12, 0.12, { fill: 'main' })
      k.oval(k.start(0.13), 0.53, 0.07, 0.07, { fill: 'main' })
      k.text('title', t('Bake sale'), { oneLine: true, y: 0.685, width: 0.88 })
      k.text('subtitle', t('Homemade cakes, cookies and more'), { oneLine: true, y: 0.785, width: 0.84 })
      k.line(0.5, 0.84, 0.16, 'accent', 0.006)
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.88, width: 0.84 })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.925, width: 0.84 })
    },
  },
  {
    id: 'invitation-photo-card',
    name: msg('Invitation on a photo'),
    use: msg('The photo fills the top of the card, and the words sit on a plain panel over it.'),
    ...CARD,
    colors: 'forest',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.1, weight: 800, color: 'main', lineHeight: 1.05 },
      details: { name: msg('Details'), font: SANS, size: 0.038, weight: 500, color: 'ink', lineHeight: 1.35 },
    },
    draw: (k) => {
      const photo = k.photoHeight(1, 0.62, 0.7)
      k.rect(0.5, 0.5, 1, tall(CARD), { fill: 'soft' })
      k.photo(0.5, photo / 2, 1, photo * tall(CARD))
      k.rect(0.5, 0.76, 0.84, 0.5, { fill: 'paper' })
      k.rect(0.5, 0.76, 0.8, 0.46, { fill: null, outline: { color: 'accent', width: 0.003 } })
      k.text('title', t('You are invited'), { oneLine: true, y: 0.68, width: 0.74 })
      k.text('details', t('to our celebration'), { y: 0.755, width: 0.72 })
      k.line(0.5, 0.79, 0.14, 'accent', 0.003)
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.825, width: 0.72 })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.867, width: 0.72 })
    },
  },
  {
    id: 'sheet-labels',
    name: msg('Sheet of labels'),
    use: msg('Ten labels on one Letter page. Change the words on one, and they all change.'),
    ...LETTER,
    colors: 'rose',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.044, weight: 800, color: 'main', lineHeight: 1.05 },
      small: { name: msg('Small words'), font: SANS, size: 0.019, weight: 500, color: 'ink', lineHeight: 1.3 },
    },
    draw: (k) => {
      // The size of ready-made sticker sheets: two across and five down, each 4 × 2 inches.
      const inch = 300 / LETTER.width
      const down = 300 / LETTER.height
      for (let row = 0; row < 5; row++) {
        for (const left of [0.156, 4.344]) {
          const y = (0.5 + row * 2 + 1) * down
          // Things in a label start from the side the language starts from.
          const at = (from: number) => (k.rtl ? left + 4 - from : left + from) * inch
          k.rect(at(2), y, 3.96 * inch, 1.96 * inch, { fill: 'paper', corners: 0.12, outline: { color: 'soft', width: 0.0015 }, linked: 'label' })
          k.photo(at(0.95), y, 1.5 * inch, 1.5 * inch, { corners: 0.2, linked: 'photo' })
          k.text('title', t('Homemade'), { oneLine: true, x: at(2.83), y: y - 0.22 * down, width: 2 * inch, align: 'start', linked: 'title' })
          k.rect(at(2.05), y + 0.12 * down, 0.4 * inch, 0.04 * inch, { fill: 'accent', linked: 'line' })
          k.text('small', t('Made with care'), { x: at(2.83), y: y + 0.4 * down, width: 2 * inch, align: 'start', linked: 'small' })
        }
      }
    },
  },
])

// Layouts where the photo's main thing stands out from the page, without its background.
export const CUT_LAYOUTS: LayoutPlan[] = live<LayoutPlan[]>([
  {
    id: 'poster-cut',
    name: msg('Stand-out poster'),
    use: msg('The main thing bursts out of a big circle, with a strong title below.'),
    ...A3,
    colors: 'sunny',
    styles: {
      title: { name: msg('Title'), font: SANS, size: 0.125, weight: 900, color: 'main', lineHeight: 1 },
      subtitle: { name: msg('Subtitle'), font: SANS, size: 0.04, weight: 500, color: 'ink', lineHeight: 1.3 },
      details: { name: msg('Details'), font: SANS, size: 0.036, weight: 700, color: 'onMain', lineHeight: 1.3 },
    },
    draw: (k) => {
      k.oval(k.start(0.9), 0.07, 0.3, 0.3, { fill: 'accent' })
      k.oval(k.start(0.09), 0.6, 0.16, 0.16, { fill: 'accent' })
      k.oval(0.5, 0.37, 0.84, 0.84)
      k.thing(0.5, 0.36, 0.92, 0.86, 'floating')
      k.text('title', t('The big day'), { oneLine: true, y: 0.755, width: 0.9 })
      k.text('subtitle', t('Something special is coming. Tell everyone!'), { oneLine: true, y: 0.835, width: 0.88 })
      k.rect(0.5, 0.945, 1, 0.11 * tall(A3))
      k.text('details', t('Sunday, June 14 · 7:00 PM'), { y: 0.945, width: 0.88 })
    },
  },
  {
    id: 'post-cut',
    name: msg('Sticker post'),
    use: msg('The main thing as a big sticker on a strong color, for sharing.'),
    width: 1080,
    height: 1080,
    colors: 'lavender',
    styles: {
      title: { name: msg('Title'), font: ROUND, size: 0.11, weight: 800, color: 'onMain', lineHeight: 1 },
      subtitle: { name: msg('Subtitle'), font: ROUND, size: 0.04, weight: 500, color: 'onMain', lineHeight: 1.3 },
    },
    draw: (k) => {
      k.rect(0.5, 0.5, 1, 1)
      k.star(0.5, 0.37, 0.8, { fill: 'accent', sides: 12, rotation: 8 })
      k.thing(0.5, 0.375, 0.76, 0.6, 'sticker')
      k.text('title', t('Big news!'), { oneLine: true, y: 0.82, width: 0.9 })
      k.text('subtitle', t('Something special is coming. Tell everyone!'), { oneLine: true, y: 0.92, width: 0.9 })
    },
  },
  {
    id: 'flyer-cut',
    name: msg('Product flyer'),
    use: msg('The main thing on a clean page, with a badge and a table of prices.'),
    ...A4,
    colors: 'sky',
    styles: {
      title: { name: msg('Title'), font: SERIF, size: 0.105, weight: 800, color: 'main', lineHeight: 1.05 },
      badge: { name: msg('Badge'), font: SANS, size: 0.055, weight: 900, color: 'onMain', lineHeight: 1 },
      list: { name: msg('List'), font: SANS, size: 0.034, weight: 500, color: 'ink', lineHeight: 1.25 },
      details: { name: msg('Details'), font: SANS, size: 0.032, weight: 500, color: 'ink', lineHeight: 1.35 },
    },
    draw: (k) => {
      k.rect(0.5, 0.22, 1, 0.44 * tall(A4), { fill: 'soft' })
      k.thing(0.5, 0.245, 0.8, 0.56, 'soft-shadow')
      k.oval(k.start(0.84), 0.09, 0.2, 0.2)
      k.text('badge', t('New'), { oneLine: true, x: k.start(0.84), y: 0.09, width: 0.17 })
      k.text('title', t('Just arrived'), { oneLine: true, y: 0.53, width: 0.88 })
      k.table('list', [[t('What'), t('Price')], [t('Small'), '$10'], [t('Medium'), '$15'], [t('Large'), '$20']], { x: 0.5, y: 0.6, width: 0.8, columns: [3, 1] })
      k.text('details', t('Garden Hall, 12 Oak Street'), { y: 0.93, width: 0.84 })
    },
  },
])

// --- The photo ---

// A photo as it stands on the page: a quarter turn or a flip done to it is done to its pixels too.
export function uprightPhoto(layer: PixelLayer): PixelLayer {
  const box = boxedLayer(layer)?.box
  if (!box) return layer
  const turns = ((Math.round(box.rotation / (Math.PI / 2)) % 4) + 4) % 4
  const flipX = box.width < 0
  const flipY = box.height < 0
  if (turns === 0 && !flipX && !flipY) return layer
  const { canvas: source } = layer
  const canvas = turns % 2 ? createCanvas(source.height, source.width) : createCanvas(source.width, source.height)
  const ctx = getContext2d(canvas)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((turns * Math.PI) / 2)
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  const [width, height] = [Math.abs(box.width), Math.abs(box.height)]
  // The same place on the page, with only what is left of its turn.
  const upright = { cx: box.cx, cy: box.cy, width: turns % 2 ? height : width, height: turns % 2 ? width : height, rotation: box.rotation - (Math.round(box.rotation / (Math.PI / 2)) * Math.PI) / 2 }
  return { ...layer, canvas, box: upright, hide: null }
}

// A cut-out without the empty room around it.
function trimmed(cut: HTMLCanvasElement): HTMLCanvasElement {
  const bounds = cachedContentBounds({ canvas: cut, x: 0, y: 0 } as PixelLayer)
  if (!bounds) return cut
  const canvas = createCanvas(bounds.width, bounds.height)
  getContext2d(canvas).drawImage(cut, -bounds.x, -bounds.y)
  return canvas
}

// A photo for a layout. `full` is the photo itself when `canvas` is a small copy for a preview, so
// both show the same part of it. `cut` is the photo without its background, for the layouts that use it.
export function layoutPhoto(canvas: HTMLCanvasElement, adjust: PixelLayer['adjust'], { full = canvas, cut }: { full?: HTMLCanvasElement; cut?: HTMLCanvasElement | null } = {}): LayoutPhoto {
  // Many small copies of a photo (labels) share one copy of about the size they need, so the design stays light.
  let little: HTMLCanvasElement | null = null
  return {
    width: canvas.width,
    height: canvas.height,
    adjust,
    ...(cut ? { thing: trimmed(cut) } : {}),
    fill: (width, height) => {
      const needed = Math.max(width, height) * 2.5
      const tiny = Math.max(width, height) < 700 && Math.min(canvas.width, canvas.height) > needed
      if (tiny) little ??= previewCopy(canvas, Math.round((needed * Math.max(canvas.width, canvas.height)) / Math.min(canvas.width, canvas.height)))
      return { kind: 'photo', canvas: tiny ? little! : canvas, zoom: 1, ...photoOnMainThing({ canvas: full, zoom: 1, x: 0, y: 0 }, width, height) }
    },
  }
}

export const buildPhotoLayout = (layout: LayoutPlan, colors: LayoutColors, photo: LayoutPhoto, name = layout.name) => buildLayout(layout, colors, name, undefined, photo)

// --- Colors from the photo ---

const tint = (from: { a: number; b: number }, L: number, chroma: number) => {
  const now = Math.hypot(from.a, from.b)
  const k = now > 0.004 ? chroma / now : 0
  return labToHex({ L, a: from.a * k, b: from.b * k })
}

// A set of layout colors made from the photo's own: its clearest color, dark enough for white words,
// a second one for small touches, and a page, soft shapes and words with a hint of the first.
export function photoColors(palette: PaletteColor[]): LayoutColors {
  const labs = palette.map((p) => ({ ...hexToLab(p.hex), chroma: p.chroma, share: p.share }))
  const gray = { L: 0.4, a: 0, b: 0, chroma: 0, share: 0 }
  const byStrength = [...labs].sort((p, q) => Math.min(q.chroma, 0.16) * (0.4 + Math.sqrt(q.share)) - Math.min(p.chroma, 0.16) * (0.4 + Math.sqrt(p.share)))
  const main = byStrength[0] ?? gray
  const clear = main.chroma > 0.02
  const chroma = clear ? Math.min(0.14, Math.max(0.05, main.chroma)) : main.chroma
  let L = Math.min(0.55, Math.max(0.34, main.L))
  let mainHex = tint(main, L, chroma)
  while (contrastRatio('#ffffff', mainHex) < 5 && L > 0.2) mainHex = tint(main, (L -= 0.02), chroma)
  // The second color is the one most unlike the first; without one, a lighter kind of the first.
  const unlike = (p: { a: number; b: number }) => Math.hypot(p.a - main.a, p.b - main.b)
  const other = labs.filter((p) => p.chroma > 0.05 && unlike(p) > 0.07).sort((p, q) => unlike(q) * Math.sqrt(q.share) - unlike(p) * Math.sqrt(p.share))[0]
  const accent = other ? tint(other, Math.min(0.78, Math.max(0.6, other.L)), Math.min(0.16, Math.max(0.08, other.chroma))) : tint(main, 0.74, chroma * 0.8)
  return {
    id: 'photo',
    name: t('From your photo'),
    page: tint(main, 0.98, clear ? 0.008 : 0),
    paper: '#ffffff',
    main: mainHex,
    accent,
    ink: tint(main, 0.26, clear ? 0.03 : 0),
    soft: tint(main, 0.92, clear ? 0.03 : 0),
    onMain: '#ffffff',
  }
}
