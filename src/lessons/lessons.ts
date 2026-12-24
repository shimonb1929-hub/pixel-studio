import { BookOpen, Clapperboard, ImageUp, Images, LayoutGrid, Leaf, MailOpen, Map, Newspaper, PartyPopper, ReceiptText, ShoppingBag, Store, WandSparkles } from 'lucide-react'
import { msg, live, t } from '../i18n/i18n.ts'
import type { ToolId } from '../editor/types.ts'
import type { ChapterId, Lesson } from './lesson.ts'
import { mapSteps, priceSteps, signSteps, tidySteps, weeklySteps } from './everydayLessons.ts'
import { dullPhotoSteps, flyerSteps, oldPhotoSteps, productSteps } from './photoLessons.ts'
import { bookletPage, bookletThings, messyPage, messyThings, weeklyPage, weeklyThings } from './practice.ts'
import { bookletSteps, cardSteps, invitationPage, invitationSteps, invitationThings, logoSteps, videoSteps } from './realLessons.ts'

// All the lessons, in the order they are best taken. Each one is a real job, and ends with something
// finished that can be used. Together they explain every tool, each in one lesson of its own (see
// `tools`). Never pictures, and never people: only shapes, words and colors.

export const CHAPTERS: { id: ChapterId; name: string; about: string }[] = live([
  { id: 'first', name: msg('Everyday jobs'), about: msg('Start here. Signs, sheets, lists and maps, made with the tools you need most.') },
  { id: 'photos', name: msg('Your photos'), about: msg('Fix them, make them shine, and put them to work.') },
  { id: 'real', name: msg('Whole projects'), about: msg('Cards, invitations, a logo, a booklet and a video.') },
])

const WIDE = { width: 1200, height: 800 }

export const LESSONS: Lesson[] = [
  {
    id: 'store-sign',
    chapter: 'first',
    icon: Store,
    title: () => t('A sign for a store'),
    about: () => t('Draw a sale sign with a price badge and an arrow that shows the way.'),
    minutes: 3,
    learn: () => [t('Boxes, stars and lines'), t('Words on a shape'), t('Undo')],
    tools: ['shape'],
    page: WIDE,
    steps: signSteps,
    end: () => t('Your sign is ready to hang up!'),
  },
  {
    id: 'tidy-page',
    chapter: 'first',
    icon: LayoutGrid,
    title: () => t('Tidy up a messy page'),
    about: () => t('Move, size, turn and line up things, one by one and all together.'),
    minutes: 3,
    learn: () => [t('Moving and sizing'), t('What is in front'), t('Many things at once')],
    tools: ['move'],
    page: messyPage,
    things: messyThings,
    steps: tidySteps,
    end: () => t('Look how neat it is now!'),
  },
  {
    id: 'weekly-sheet',
    chapter: 'first',
    icon: Newspaper,
    title: () => t('A weekly sheet'),
    about: () => t('Turn plain words into a nice sheet, and change only the words next week.'),
    minutes: 4,
    learn: () => [t('Titles and fonts'), t('Long text'), t('Lists'), t('New words every week')],
    tools: ['text'],
    page: weeklyPage,
    things: weeklyThings,
    steps: weeklySteps,
    end: () => t('Your sheet is ready to give out!'),
  },
  {
    id: 'price-list',
    chapter: 'first',
    icon: ReceiptText,
    title: () => t('A price list'),
    about: () => t('Rows and columns that line up by themselves, and a code phones can read.'),
    minutes: 3,
    learn: () => [t('Tables'), t('QR codes')],
    tools: [],
    page: { width: 1000, height: 1300 },
    steps: priceSteps,
    end: () => t('Your price list is ready to print!'),
  },
  {
    id: 'map',
    chapter: 'first',
    icon: Map,
    title: () => t('A map to your event'),
    about: () => t('Paint roads and a park, and show everyone where to come.'),
    minutes: 4,
    learn: () => [t('Brushes'), t('Filling with color'), t('Rubbing out'), t('Picking up a color')],
    tools: ['brush', 'fill', 'eraser', 'picker'],
    page: WIDE,
    steps: mapSteps,
    end: () => t('Now everyone can find you!'),
  },
  {
    id: 'old-photo',
    chapter: 'photos',
    icon: ImageUp,
    title: () => t('Fix an old photo'),
    about: () => t('Take away spots, a scratch and a pole that spoils the view.'),
    minutes: 3,
    learn: () => [t('Looking closer'), t('Fixing spots'), t('Covering things up')],
    tools: ['zoom', 'heal', 'hand', 'clone'],
    page: WIDE,
    steps: oldPhotoSteps,
    end: () => t('As good as new!'),
  },
  {
    id: 'dull-photo',
    chapter: 'photos',
    icon: WandSparkles,
    title: () => t('Make a dull photo shine'),
    about: () => t('Better light, stronger colors, and cut to the best part.'),
    minutes: 3,
    learn: () => [t('Better light and colors'), t('Cropping'), t('Show me ideas')],
    tools: ['adjust', 'crop'],
    page: WIDE,
    steps: dullPhotoSteps,
    end: () => t('What a difference! That photo shines.'),
  },
  {
    id: 'product-photo',
    chapter: 'photos',
    icon: ShoppingBag,
    title: () => t('A photo that sells'),
    about: () => t('Smooth out a dent, take away the background, and change one color.'),
    minutes: 4,
    learn: () => [t('Reshaping'), t('Selecting a part'), t('A new background')],
    tools: ['push', 'select'],
    page: WIDE,
    steps: productSteps,
    end: () => t('That looks ready for a catalog!'),
  },
  {
    id: 'photo-flyer',
    chapter: 'photos',
    icon: Images,
    title: () => t('A flyer with photos'),
    about: () => t('Let one photo melt into the page, and put another in a circle.'),
    minutes: 3,
    learn: () => [t('Fading things away'), t('Photos inside shapes'), t('Sticker edges')],
    tools: ['fade'],
    page: WIDE,
    steps: flyerSteps,
    end: () => t('Your flyer is ready!'),
  },
  {
    id: 'mazel-tov',
    chapter: 'real',
    icon: PartyPopper,
    title: () => t('A Mazel Tov card'),
    about: () => t('A card with soft colors, a shadow, a golden star and a line drawn by hand.'),
    minutes: 4,
    learn: () => [t('Colors that fade'), t('Shadow and glow'), t('Drawing by hand'), t('Saving your work')],
    tools: ['draw'],
    page: { width: 1200, height: 840 },
    steps: cardSteps,
    end: () => t('Mazel Tov! Your card is done.'),
  },
  {
    id: 'invitation',
    chapter: 'real',
    icon: MailOpen,
    title: () => t('An invitation'),
    about: () => t('Start from a ready layout, put in your own words, and change its colors.'),
    minutes: 2,
    learn: () => [t('Ready layouts'), t('Changing words'), t('One color, changed everywhere')],
    tools: [],
    page: invitationPage,
    things: invitationThings,
    steps: invitationSteps,
    end: () => t('Your invitation is ready to send!'),
  },
  {
    id: 'logo',
    chapter: 'real',
    icon: Leaf,
    title: () => t('A logo for a business'),
    about: () => t('Draw your own shape, cut it in two colors, and add a name.'),
    minutes: 4,
    learn: () => [t('Your own shapes'), t('Round and sharp points'), t('Cutting shapes')],
    tools: ['pen', 'cut'],
    page: { width: 1000, height: 1000 },
    steps: logoSteps,
    end: () => t('That’s a real logo!'),
  },
  {
    id: 'booklet',
    chapter: 'real',
    icon: BookOpen,
    title: () => t('A booklet'),
    about: () => t('A cover, a long text over many pages, and page numbers.'),
    minutes: 3,
    learn: () => [t('Many pages'), t('Long text'), t('Page numbers')],
    tools: [],
    page: bookletPage,
    things: bookletThings,
    steps: bookletSteps,
    end: () => t('Your booklet is ready to print!'),
  },
  {
    id: 'moving-words',
    chapter: 'real',
    icon: Clapperboard,
    title: () => t('Make your words move'),
    about: () => t('A short video: words that drop in, a second scene, and a change between them.'),
    minutes: 3,
    learn: () => [t('Making things move'), t('Scenes'), t('Playing your video')],
    tools: [],
    page: { width: 1280, height: 720 },
    steps: videoSteps,
    end: () => t('Your first video! Well done.'),
  },
]

// The lesson that explains a tool.
export const lessonFor = (tool: ToolId) => LESSONS.find((lesson) => lesson.tools.includes(tool))

export function lessonAfter(lesson: Lesson): Lesson | null {
  return LESSONS[LESSONS.findIndex((one) => one.id === lesson.id) + 1] ?? null
}

// The one to do next: the first that isn't finished yet, or null when all of them are.
export function nextLesson(done: string[]): Lesson | null {
  return LESSONS.find((lesson) => !done.includes(lesson.id)) ?? null
}
