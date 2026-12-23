import type { ToolId } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { TOOLS } from '../tools.ts'
import { plainWords, type Lesson } from './lesson.ts'

// Tools a step may ask for first.
const ASKED: ToolId[] = ['move', 'select', 'shape', 'pen', 'text', 'fade', 'crop', 'adjust']

// Said when something has to be put right before a step (see `needs` in steps.ts and `whatNow`).
const helpLines = () => [
  t('Press *More* to see more tools.'),
  t('Click your words to pick them.'),
  t('Click it on the page to pick it.'),
  t('Click an empty part of the page.'),
  t('Open *Effects*.'),
  t('Open this first.'),
  t('Close this, to see your page.'),
  t('Press *Page options*.'),
  ...ASKED.map((id) => t('Press *{tool}* first.', { tool: TOOLS.find((tool) => tool.id === id)!.name })),
]

// Every line the guide says, in the language of the screen, in the order it is said: this is the
// script for recording the voice.
export function spokenLines(lessons: Lesson[]): string[] {
  const lines = lessons.flatMap((lesson) => [...lesson.steps().map((step) => step.say()), lesson.end()])
  return [...new Set([...lines, ...helpLines()].map(plainWords))]
}
