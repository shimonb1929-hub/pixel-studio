import type { LucideIcon } from 'lucide-react'
import type { EditorDocument, Layer, ToolId, Viewport } from '../editor/types.ts'
import type { HandStep } from './hand.ts'

// Lessons are done, not watched: each step asks for one small thing, points at where to do it, and
// waits until the learner has really done it, in their own way. "Show me" does the step for them
// with the real tools, so nobody is ever stuck.

// What a lesson can see and do in the app.
export interface LessonHost {
  getDoc: () => EditorDocument | null
  getTool: () => ToolId
  // Goes up with every brush stroke, eraser stroke and fill.
  getRevision: () => number
  // Everything picked with Arrange: one thing, or several picked together.
  pickedIds: () => string[]
  // The words being typed right now, or null when nothing is being typed.
  typing: () => string | null
  canRedo: () => boolean
  // True once Copy knows what to copy.
  copying: () => boolean
  // How the page is shown, so a place on it can be found on screen.
  getViewport: () => Viewport
  change: (label: string, update: (doc: EditorDocument) => EditorDocument) => void
  select: (layerId: string) => void
  // Chooses a color, exactly as picking it in the Color panel would.
  pickColor: (hex: string) => void
}

// A point of the page: shares of its width and height, 0 to 1.
export type PagePoint = [number, number]

// Where to look: a button or panel (a CSS selector), or a part of the page.
export type Spot =
  // `panel` says which side panel it is in, so a phone's lesson can say to open that panel first.
  // `text` tells apart buttons that only differ in the words on them.
  | { css: string; text?: string; panel?: 'settings' | 'layers' }
  | { page: [left: number, top: number, right: number, bottom: number] }

// The move to make on the page, shown over and over by a pale arrow until the learner starts.
export type Motion =
  | { kind: 'click'; at: PagePoint | PagePoint[] }
  | { kind: 'drag'; from: PagePoint; to: PagePoint; outline?: 'oval' | 'box' }
  | { kind: 'path'; points: PagePoint[] }
  // Numbered dots to click one after the other, ending on the first one again.
  | { kind: 'dots'; points: PagePoint[] }

// Something that has to be put right before the step can be done, like a tool that was changed.
export interface Need {
  say: string
  at: Spot
  show: (hand: HandStep) => Promise<unknown>
}

export interface LessonStep {
  id: string
  // What to do, in one short sentence. *Stars* go around the names of buttons.
  say: () => string
  at?: (run: LessonRun) => Spot | null
  motion?: (run: LessonRun) => Motion | null
  done: (run: LessonRun) => boolean
  // Already so when the step comes up (the right tool is picked, say): go on without a word.
  skipIfDone?: boolean
  needs?: ((run: LessonRun) => Need | null)[]
  // The guide does it with its arrow.
  show: (hand: HandStep, run: LessonRun) => Promise<unknown>
  // What was just added is remembered under this name, for later steps.
  keep?: string
}

export interface Lesson {
  id: string
  chapter: ChapterId
  icon: LucideIcon
  title: () => string
  // What you'll have made, in a few words.
  about: () => string
  minutes: number
  // What it teaches, as short names.
  learn: () => string[]
  // The tools this lesson explains and shows all of. Every tool has exactly one such lesson; other
  // lessons may use it too, without explaining it again.
  tools: ToolId[]
  // The page it starts on.
  page: { width: number; height: number } | (() => Promise<EditorDocument>)
  // Things already on that page, by the names the steps use for them.
  things?: (doc: EditorDocument) => Record<string, Layer | undefined>
  steps: () => LessonStep[]
  // Said at the end.
  end: () => string
}

export type ChapterId = 'first' | 'photos' | 'real'

const visible = (el: Element) => el.getClientRects().length > 0

// The first control on screen that fits, if any.
export function findOnScreen(css: string, text?: string): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>(css)].find((el) => visible(el) && (text === undefined || el.textContent?.trim() === text)) ?? null
}

// Scrolls the panel something is in, so it sits well inside it (not half under the panel's faded
// edge), and never moves anything else.
export function bringIntoView(el: HTMLElement, smooth = false) {
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight + 2 || !/auto|scroll/.test(getComputedStyle(box).overflowY)) continue
    const r = el.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    const room = Math.min(48, Math.max(0, (b.height - r.height) / 2))
    const by = r.top < b.top + room / 4 ? r.top - b.top - room : r.bottom > b.bottom - room ? r.bottom - b.bottom + room : 0
    if (by) box.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'auto' })
    return
  }
}

// A slider, found by the words over it.
export function findSlider(label: string, within = 'body'): HTMLInputElement | null {
  for (const el of document.querySelectorAll<HTMLLabelElement>(`${within} label`)) {
    if (el.textContent?.trim() !== label || !visible(el)) continue
    const input = document.getElementById(el.htmlFor)
    if (input instanceof HTMLInputElement) return input
  }
  return null
}

// One go at a lesson: what was made so far, and how things were when the step started.
export class LessonRun {
  private readonly getHost: () => LessonHost
  readonly made: Record<string, string> = {}
  before: EditorDocument | null = null
  beforeRevision = 0
  // True while a mouse button or finger is down, so a step only counts once it is let go.
  pressing = false
  // Notes a step keeps for itself (like where a slider was).
  notes: Record<string, unknown> = {}

  // The app hands out a new host each time it draws, so the newest one is always asked for.
  constructor(getHost: () => LessonHost, things?: Lesson['things']) {
    this.getHost = getHost
    const doc = getHost().getDoc()
    for (const [name, layer] of Object.entries((doc && things?.(doc)) ?? {})) if (layer) this.made[name] = layer.id
  }

  get host(): LessonHost {
    return this.getHost()
  }

  startStep() {
    this.before = this.host.getDoc()
    this.beforeRevision = this.host.getRevision()
    this.notes = {}
  }

  doc(): EditorDocument | null {
    return this.host.getDoc()
  }

  picked(): Layer | null {
    const doc = this.doc()
    return doc?.layers.find((l) => l.id === doc.activeLayerId) ?? null
  }

  // The thing remembered under a name. If it was deleted, whatever is picked or on top stands in.
  thing(name: string): Layer | null {
    const doc = this.doc()
    return doc?.layers.find((l) => l.id === this.made[name]) ?? this.picked() ?? doc?.layers.at(-1) ?? null
  }

  // That same thing, as it was when the step started.
  was(name: string): Layer | null {
    const now = this.thing(name)
    return this.before?.layers.find((l) => l.id === now?.id) ?? null
  }

  added(): Layer[] {
    const had = new Set(this.before?.layers.map((l) => l.id))
    return this.doc()?.layers.filter((l) => !had.has(l.id)) ?? []
  }

  strokes(): number {
    return this.host.getRevision() - this.beforeRevision
  }

  // Where a thing sits on the page, as shares of it.
  place(layer: Layer | null): [number, number, number, number] | null {
    const doc = this.doc()
    if (!doc || !layer) return null
    if ('box' in layer && layer.box) {
      const { cx, cy, width, height, rotation } = layer.box
      const w = (Math.abs(width * Math.cos(rotation)) + Math.abs(height * Math.sin(rotation))) / 2
      const h = (Math.abs(width * Math.sin(rotation)) + Math.abs(height * Math.cos(rotation))) / 2
      return [(cx - w) / doc.width, (cy - h) / doc.height, (cx + w) / doc.width, (cy + h) / doc.height]
    }
    if (layer.kind !== 'raster') return null
    return [layer.x / doc.width, layer.y / doc.height, (layer.x + layer.canvas.width) / doc.width, (layer.y + layer.canvas.height) / doc.height]
  }

  middle(layer: Layer | null): PagePoint {
    const p = this.place(layer)
    return p ? [(p[0] + p[2]) / 2, (p[1] + p[3]) / 2] : [0.5, 0.5]
  }
}

// What a step says, without the stars around button names: what the voice says, and what its
// recording is found by.
export const plainWords = (line: string) => line.replace(/\*/g, '')
