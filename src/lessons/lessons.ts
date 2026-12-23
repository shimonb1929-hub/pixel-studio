import { BookOpen, Clapperboard, Flower2, Home, Leaf, MailOpen, Moon, PartyPopper, Signpost, Star, Sun, Sunset, WandSparkles } from 'lucide-react'
import { msg, live, t } from '../i18n/i18n.ts'
import type { ChapterId, Lesson } from './lesson.ts'
import { bookSteps, cardSteps, invitationPage, invitationSteps, invitationThings, photoStarSteps, shineSteps } from './realLessons.ts'
import { gardenSteps, houseSteps, leafSteps, nightSteps, signSteps, sunnySteps, sunsetSteps, videoSteps } from './drawnLessons.ts'

// All the lessons, in the order they are best taken. Each one ends with something finished that is
// the learner's own. Never pictures, and never people: only shapes, words and colors.

export const CHAPTERS: { id: ChapterId; name: string; about: string }[] = live([
  { id: 'first', name: msg('First steps'), about: msg('Start here. Shapes, words, paint and colors.') },
  { id: 'real', name: msg('Real things to make'), about: msg('Cards, invitations, photos and little books.') },
  { id: 'big', name: msg('Big projects'), about: msg('Whole pictures, your own shapes, and a video.') },
])

const WIDE = { width: 1200, height: 800 }

export const LESSONS: Lesson[] = [
  {
    id: 'sunny-day',
    chapter: 'first',
    icon: Sun,
    title: () => t('A sunny day'),
    about: () => t('Draw a sun and a hill, color them, and move them around.'),
    minutes: 2,
    learn: () => [t('Drawing shapes'), t('Picking colors'), t('Moving things'), t('Undo')],
    page: WIDE,
    steps: sunnySteps,
    end: () => t('You made a sunny day!'),
  },
  {
    id: 'welcome-sign',
    chapter: 'first',
    icon: Signpost,
    title: () => t('A welcome sign'),
    about: () => t('Write big words, and make them look the way you like.'),
    minutes: 2,
    learn: () => [t('Writing words'), t('Fonts'), t('Making things bigger'), t('Bending words')],
    page: WIDE,
    steps: signSteps,
    end: () => t('Your sign is ready to hang up!'),
  },
  {
    id: 'flower-garden',
    chapter: 'first',
    icon: Flower2,
    title: () => t('A flower garden'),
    about: () => t('Paint flowers with a brush, rub out, and fill in the sky.'),
    minutes: 2,
    learn: () => [t('Painting'), t('Brush size'), t('Rubbing out'), t('Filling with color')],
    page: WIDE,
    steps: gardenSteps,
    end: () => t('Look at your garden grow!'),
  },
  {
    id: 'little-house',
    chapter: 'first',
    icon: Home,
    title: () => t('A little house'),
    about: () => t('Build a house from simple shapes, one on top of the other.'),
    minutes: 3,
    learn: () => [t('Putting shapes together'), t('What is in front'), t('Making copies')],
    page: WIDE,
    steps: houseSteps,
    end: () => t('You built a house!'),
  },
  {
    id: 'mazel-tov',
    chapter: 'real',
    icon: PartyPopper,
    title: () => t('A Mazel Tov card'),
    about: () => t('A card with soft colors, a shadow and glowing stars, ready to print.'),
    minutes: 3,
    learn: () => [t('Colors that fade'), t('Shadow and glow'), t('Saving your work')],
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
    page: invitationPage,
    things: invitationThings,
    steps: invitationSteps,
    end: () => t('Your invitation is ready to send!'),
  },
  {
    id: 'photo-star',
    chapter: 'real',
    icon: Star,
    title: () => t('Your photo in a star'),
    about: () => t('Put a photo inside a shape, with words next to it.'),
    minutes: 2,
    learn: () => [t('Photos inside shapes'), t('Sticker edges')],
    page: WIDE,
    steps: photoStarSteps,
    end: () => t('Your photo is a star now!'),
  },
  {
    id: 'photo-shine',
    chapter: 'real',
    icon: WandSparkles,
    title: () => t('Make a photo shine'),
    about: () => t('Clean up a photo, fix its light, and cut it to a square.'),
    minutes: 2,
    learn: () => [t('Fixing spots'), t('Better light and colors'), t('Cropping')],
    page: WIDE,
    steps: shineSteps,
    end: () => t('What a difference! That photo shines.'),
  },
  {
    id: 'little-book',
    chapter: 'real',
    icon: BookOpen,
    title: () => t('A little book'),
    about: () => t('A cover, pages and page numbers, ready to print.'),
    minutes: 3,
    learn: () => [t('Adding pages'), t('Page numbers')],
    page: { width: 1000, height: 1000 },
    steps: bookSteps,
    end: () => t('You wrote a book!'),
  },
  {
    id: 'night',
    chapter: 'big',
    icon: Moon,
    title: () => t('Mountains at night'),
    about: () => t('A glowing moon, stars and mountains, with a title over it all.'),
    minutes: 4,
    learn: () => [t('Glowing things'), t('Shapes from dots'), t('A whole picture')],
    page: { width: 1400, height: 900 },
    steps: nightSteps,
    end: () => t('What a beautiful night!'),
  },
  {
    id: 'leaf',
    chapter: 'big',
    icon: Leaf,
    title: () => t('Draw a leaf'),
    about: () => t('Make a shape no one has made before, and bend it just right.'),
    minutes: 2,
    learn: () => [t('Your own shapes'), t('Round and sharp points'), t('Turning things')],
    page: WIDE,
    steps: leafSteps,
    end: () => t('You can draw any shape now!'),
  },
  {
    id: 'sunset',
    chapter: 'big',
    icon: Sunset,
    title: () => t('Sunset over the sea'),
    about: () => t('Color one part at a time, and let the sun melt into the water.'),
    minutes: 3,
    learn: () => [t('Selecting a part'), t('Fading things away')],
    page: WIDE,
    steps: sunsetSteps,
    end: () => t('The sun has set. Beautiful work!'),
  },
  {
    id: 'moving-words',
    chapter: 'big',
    icon: Clapperboard,
    title: () => t('Make your words move'),
    about: () => t('A short video: words that drop in, a second scene, and a change between them.'),
    minutes: 3,
    learn: () => [t('Making things move'), t('Scenes'), t('Playing your video')],
    page: { width: 1280, height: 720 },
    steps: videoSteps,
    end: () => t('Your first video! Well done.'),
  },
]

export function lessonAfter(lesson: Lesson): Lesson | null {
  return LESSONS[LESSONS.findIndex((one) => one.id === lesson.id) + 1] ?? null
}

// The one to do next: the first that isn't finished yet, or null when all of them are.
export function nextLesson(done: string[]): Lesson | null {
  return LESSONS.find((lesson) => !done.includes(lesson.id)) ?? null
}
