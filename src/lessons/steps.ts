import { isRtl, t } from '../i18n/i18n.ts'
import type { EditorDocument, Layer, ToolId } from '../editor/types.ts'
import { TOOLS } from '../tools.ts'
import type { HandStep } from './hand.ts'
import { findOnScreen, findSlider, type LessonRun, type LessonStep, type Need, type PagePoint } from './lesson.ts'

// The small things lessons are made of: press a tool, draw a shape, pick a color, slide a slider…
// Each knows where to point, when it is really done, and how the guide's arrow does it.

type Say = () => string

export const toolButton = (id: ToolId) => `[data-tour="tool-${id}"]`
export const named = (label: string) => `[aria-label="${CSS.escape(label)}"]`
export const PAGE = '[data-tour="canvas"]'
const SETTINGS = '[data-tour="settings"]'
// Some names say more than fits a sentence, like "Copy paint (Clone)": the word on the button does.
export const toolName = (id: ToolId) => {
  const tool = TOOLS.find((one) => one.id === id)!
  return tool.name.includes('(') || id === 'push' ? tool.label : tool.name
}

const size = (run: LessonRun) => run.doc() ?? { width: 1200, height: 800 }

// ---------------------------------------------------------------------------------------------
// What may need putting right first

function toolNeed(id: ToolId): Need {
  if (!findOnScreen(toolButton(id))) return { say: t('Press *More* to see more tools.'), at: { css: '[data-tour="more-tools"]' }, show: (h) => h.click('[data-tour="more-tools"]') }
  return { say: t('Press *{tool}* first.', { tool: toolName(id) }), at: { css: toolButton(id) }, show: (h) => h.click(toolButton(id)) }
}

export const needTool = (id: ToolId) => (run: LessonRun) => (run.host.getTool() === id ? null : toolNeed(id))

// The thing has to be picked. With another tool in use, a click would draw or paint instead.
export const needPicked = (name: string) => (run: LessonRun): Need | null => {
  const layer = run.thing(name)
  if (!layer || run.picked()?.id === layer.id) return null
  if (run.host.getTool() !== 'move') return toolNeed('move')
  const at = run.middle(layer)
  return {
    say: layer.kind === 'text' ? t('Click your words to pick them.') : t('Click it on the page to pick it.'),
    at: { page: run.place(layer) ?? [0.4, 0.4, 0.6, 0.6] },
    show: (h) => h.drag(size(run), [at], { ms: 100 }),
  }
}

const needPagePicked = (run: LessonRun): Need | null => {
  if (!run.picked()) return null
  if (run.host.getTool() !== 'move') return toolNeed('move')
  return { say: t('Click an empty part of the page.'), at: { page: [0, 0, 1, 1] }, show: (h) => pickPage(h, run) }
}

// Finds a spot of the page with nothing on it and clicks there.
export function emptySpot(run: LessonRun): PagePoint {
  const doc = run.doc()
  const places = doc?.layers.map((l) => run.place(l)).filter((p) => p !== null) ?? []
  for (const y of [0.1, 0.5, 0.9, 0.3, 0.7])
    for (const x of [0.08, 0.92, 0.3, 0.7, 0.5])
      if (!places.some((p) => x > p[0] - 0.03 && x < p[2] + 0.03 && y > p[1] - 0.05 && y < p[3] + 0.05)) return [x, y]
  return [0.03, 0.04]
}
const pickPage = (h: HandStep, run: LessonRun) => h.drag(size(run), [emptySpot(run)], { ms: 100 })

// ---------------------------------------------------------------------------------------------
// Pressing things

// Press a tool in the dock.
export function press(tool: ToolId, say: Say = () => t('Press *{tool}*.', { tool: toolName(tool) }), id = `press-${tool}`): LessonStep {
  return {
    id,
    say,
    at: () => ({ css: toolButton(tool) }),
    done: (run) => run.host.getTool() === tool && run.host.typing() === null,
    skipIfDone: true,
    needs: [() => (findOnScreen(toolButton(tool)) ? null : toolNeed(tool))],
    show: (h) => h.click(toolButton(tool)),
  }
}

interface ButtonOptions {
  // The words on it, when several buttons fit.
  text?: () => string
  // When pressing it has done its work. Left out: when it was pressed.
  done?: (run: LessonRun) => boolean
  panel?: 'settings' | 'layers'
  needs?: LessonStep['needs']
  // What has to be picked first ('page' for the page itself).
  picked?: string
  keep?: string
  skipIfDone?: boolean
  show?: LessonStep['show']
}

const pickedNeeds = (picked: string | undefined) => (picked ? [picked === 'page' ? needPagePicked : needPicked(picked)] : [])

// Press a button, found by a CSS selector.
export function button(id: string, say: Say, css: () => string, options: ButtonOptions = {}): LessonStep {
  return {
    id,
    say,
    at: () => ({ css: css(), text: options.text?.(), panel: options.panel }),
    done:
      options.done ??
      ((run) => {
        // Listens for a real press of it, from when the step starts.
        if (!run.notes.listening) {
          run.notes.listening = true
          const heard = (event: Event) => {
            const hit = (event.target as Element | null)?.closest?.(css())
            if (!hit || (options.text && hit.textContent?.trim() !== options.text())) return
            document.removeEventListener('click', heard, true)
            run.notes[`pressed-${id}`] = true
          }
          document.addEventListener('click', heard, true)
        }
        return !!run.notes[`pressed-${id}`]
      }),
    skipIfDone: options.skipIfDone,
    needs: [...(options.needs ?? []), ...pickedNeeds(options.picked)],
    keep: options.keep,
    show: options.show ?? ((h) => h.clickThe(css(), options.text?.())),
  }
}

// Pick one of a few choices, like Oval or Gradient. `within` is where the choices are.
export function choose(id: string, say: Say, label: () => string, options: { within?: string; panel?: 'settings'; tool?: ToolId; picked?: string } = {}): LessonStep {
  const css = () => `${options.within ?? SETTINGS} [role="radio"]${named(label())}`
  const needs = [...(options.tool ? [needTool(options.tool)] : []), ...pickedNeeds(options.picked)]
  return button(id, say, css, { done: () => findOnScreen(css())?.getAttribute('aria-checked') === 'true', skipIfDone: true, panel: options.panel, needs })
}

// ---------------------------------------------------------------------------------------------
// Drawing and moving

// Draw a shape by dragging across the page. Any shape, anywhere, counts.
export function draw(keep: string, say: Say, from: PagePoint, to: PagePoint, outline: 'oval' | 'box' = 'box'): LessonStep {
  return {
    id: `draw-${keep}`,
    say,
    keep,
    at: () => ({ page: box(from, to) }),
    motion: () => ({ kind: 'drag', from, to, outline }),
    done: (run) => run.added().some((l) => l.kind === 'shape'),
    needs: [needTool('shape')],
    show: (h, run) => h.drag(size(run), [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to], { ms: 1100 }),
  }
}

const box = (a: PagePoint, b: PagePoint): [number, number, number, number] => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]

const middleOf = (layer: Layer | null, run: LessonRun) => run.middle(layer)

// Drag something to another place.
export function move(name: string, say: Say, to: PagePoint): LessonStep {
  return {
    id: `move-${name}`,
    say,
    at: (run) => ({ page: run.place(run.thing(name)) ?? [0.4, 0.4, 0.6, 0.6] }),
    motion: (run) => ({ kind: 'drag', from: run.middle(run.thing(name)), to }),
    done: (run) => {
      const now = run.thing(name)
      const was = run.was(name)
      if (!now || !was) return false
      const [ax, ay] = middleOf(now, run)
      const [bx, by] = middleOf(was, run)
      return Math.hypot(ax - bx, ay - by) > 0.02
    },
    needs: [needTool('move')],
    show: (h, run) => h.drag(size(run), [run.middle(run.thing(name)), to], { ms: 1100 }),
  }
}

// Pull a corner to make something bigger (or smaller).
export function resize(name: string, say: Say, by = 1.5): LessonStep {
  const corner = (run: LessonRun): PagePoint => {
    const p = run.place(run.thing(name))
    return p ? [p[2], p[3]] : [0.6, 0.6]
  }
  const target = (run: LessonRun): PagePoint => {
    const [x, y] = corner(run)
    const [cx, cy] = run.middle(run.thing(name))
    return [Math.min(0.97, cx + (x - cx) * by), Math.min(0.97, cy + (y - cy) * by)]
  }
  return {
    id: `resize-${name}`,
    say,
    at: (run) => {
      const [x, y] = corner(run)
      return { page: [x - 0.03, y - 0.045, x + 0.03, y + 0.045] }
    },
    motion: (run) => ({ kind: 'drag', from: corner(run), to: target(run) }),
    done: (run) => {
      const now = run.place(run.thing(name))
      const was = run.before && run.was(name) ? placeIn(run.before, run.was(name)!) : null
      return !!now && !!was && Math.abs((now[2] - now[0]) / (was[2] - was[0]) - 1) > 0.04
    },
    needs: [needPicked(name), needTool('move')],
    show: (h, run) => h.drag(size(run), [corner(run), target(run)], { ms: 1000 }),
  }
}

function placeIn(doc: EditorDocument, layer: Layer): [number, number, number, number] | null {
  if (!('box' in layer) || !layer.box) return null
  const { cx, cy, width, height } = layer.box
  return [(cx - Math.abs(width) / 2) / doc.width, (cy - Math.abs(height) / 2) / doc.height, (cx + Math.abs(width) / 2) / doc.width, (cy + Math.abs(height) / 2) / doc.height]
}

// Turn something with the round handle above it.
export function turn(name: string, say: Say, by = 0.7): LessonStep {
  // The handle sits a little above the thing, however far the page is zoomed.
  const handle = (run: LessonRun): PagePoint => {
    const p = run.place(run.thing(name)) ?? [0.4, 0.4, 0.6, 0.6]
    return [(p[0] + p[2]) / 2, p[1] - 28 / run.host.getViewport().zoom / size(run).height]
  }
  const to = (run: LessonRun): PagePoint => {
    const [cx, cy] = run.middle(run.thing(name))
    const doc = size(run)
    const far = (cy - handle(run)[1]) * doc.height
    return [cx + (far * Math.sin(by)) / doc.width, cy - (far * Math.cos(by)) / doc.height]
  }
  const angle = (layer: Layer | null) => (layer && 'box' in layer && layer.box ? layer.box.rotation : 0)
  return {
    id: `turn-${name}`,
    say,
    at: (run) => {
      const [x, y] = handle(run)
      return { page: [x - 0.03, y - 0.045, x + 0.03, y + 0.045] }
    },
    motion: (run) => ({ kind: 'drag', from: handle(run), to: to(run) }),
    done: (run) => Math.abs(angle(run.thing(name)) - angle(run.was(name))) > 0.05,
    needs: [needPicked(name), needTool('move')],
    show: (h, run) => h.drag(size(run), [handle(run), to(run)], { ms: 1000 }),
  }
}

// Pick a thing by clicking it.
export function pick(name: string, say: Say, at?: PagePoint): LessonStep {
  const spot = (run: LessonRun) => at ?? run.middle(run.thing(name))
  return {
    id: `pick-${name}`,
    say,
    at: (run) => ({ page: run.place(run.thing(name)) ?? [0.4, 0.4, 0.6, 0.6] }),
    motion: (run) => ({ kind: 'click', at: spot(run) }),
    done: (run) => run.picked()?.id === run.thing(name)?.id,
    skipIfDone: true,
    needs: [needTool('move')],
    show: (h, run) => h.drag(size(run), [spot(run)], { ms: 100 }),
  }
}

// Pick several things at once by dragging a box around them, starting on empty paper.
export function pickAround(id: string, say: Say, from: PagePoint, to: PagePoint, least = 2): LessonStep {
  return {
    id: `around-${id}`,
    say,
    at: () => ({ page: box(from, to) }),
    motion: () => ({ kind: 'drag', from, to, outline: 'box' }),
    done: (run) => run.host.pickedIds().length >= least,
    needs: [needTool('move')],
    show: (h, run) => h.drag(size(run), [from, to], { ms: 1100 }),
  }
}

// Pick the page itself by clicking where it is empty.
export function pickThePage(say: Say): LessonStep {
  return {
    id: 'pick-page',
    say,
    at: () => ({ page: [0, 0, 1, 1] }),
    motion: (run) => ({ kind: 'click', at: emptySpot(run) }),
    done: (run) => !run.picked() && run.host.getTool() === 'move',
    skipIfDone: true,
    needs: [needTool('move')],
    show: (h, run) => pickPage(h, run),
  }
}

// Make a copy with the little bar under what is picked, then drag it to its own place.
export function copy(name: string, keep: string, say: Say): LessonStep {
  const css = () => `[data-quickbar] ${named(t('Make a copy'))}`
  return button(`copy-${keep}`, say, css, { done: (run) => run.added().length > 0, keep, needs: [needPicked(name)] })
}

// ---------------------------------------------------------------------------------------------
// Colors and sliders

// How something is colored, to notice when it changes.
function look(run: LessonRun, name: string, doc: EditorDocument | null): string {
  if (!doc) return ''
  if (name === 'page') return JSON.stringify([doc.background, doc.pageGradient])
  const id = run.thing(name)?.id
  const layer = doc.layers.find((l) => l.id === id)
  if (layer?.kind === 'text') return JSON.stringify([layer.style.color, layer.style.gradient, layer.spans?.map((s) => s.style.color), !!layer.photo])
  if (layer?.kind === 'table') return JSON.stringify([layer.style.color, layer.header, layer.stripes, layer.background, layer.lines, layer.cellColors])
  if (layer?.kind === 'shape') return layer.fill.kind === 'photo' ? 'photo' : JSON.stringify([layer.fill, layer.outline])
  return ''
}
const recolored = (name: string) => (run: LessonRun) => look(run, name, run.doc()) !== look(run, name, run.before)

// Pick a color for something (or for the page). Any color counts; `swatch` is the one pointed at.
export function color(name: string, say: Say, swatch: () => string, hex: string): LessonStep {
  const css = () => `[data-tour="color"] ${named(swatch())}`
  return {
    id: `color-${name}`,
    say,
    at: () => ({ css: css(), panel: 'settings' }),
    done: recolored(name),
    needs: [name === 'page' ? needPagePicked : needPicked(name)],
    show: async (h, run) => {
      if (!(await h.click(css()))) run.host.pickColor(hex)
    },
  }
}

// Pick a color for the tool in use (the brush, or the Fill bucket). Any press in the Color panel counts.
export function toolColor(id: string, say: Say, swatch: () => string, hex: string, tool: ToolId): LessonStep {
  const css = () => `[data-tour="color"] ${named(swatch())}`
  const now = () => findOnScreen('[data-tour="color"] input')
  return {
    id: `color-${id}`,
    say,
    at: () => ({ css: css(), panel: 'settings' }),
    done: (run) => {
      const field = now() as HTMLInputElement | null
      if (!field) return false
      run.notes.color ??= field.value
      return field.value !== run.notes.color
    },
    needs: [needTool(tool)],
    show: async (h, run) => {
      if (!(await h.click(css()))) run.host.pickColor(hex)
    },
  }
}

// Pick one of the ready gradients.
export function gradient(name: string, say: Say, preset: () => string): LessonStep {
  return {
    id: `gradient-${name}`,
    say,
    at: () => ({ css: `${named(t('Ready-made gradients'))}`, panel: 'settings' }),
    done: recolored(name),
    needs: [name === 'page' ? needPagePicked : needPicked(name)],
    show: (h) => h.click(`${named(t('Ready-made gradients'))} ${named(preset())}`),
  }
}

// Slide a slider, found by the words over it, to about `to` (0 to 1). Any clear change counts.
export function slide(id: string, say: Say, label: () => string, to: number, options: { within?: string; panel?: 'settings'; tool?: ToolId; picked?: string } = {}): LessonStep {
  const find = () => findSlider(label(), options.within)
  return {
    id: `slide-${id}`,
    say,
    at: () => {
      const input = find()
      return input ? { css: `#${CSS.escape(input.id)}`, panel: options.panel } : { css: '#not-there', panel: options.panel }
    },
    done: (run) => {
      const input = find()
      if (!input) return false
      run.notes.slider ??= Number(input.value)
      return Math.abs(Number(input.value) - (run.notes.slider as number)) >= 25
    },
    needs: [...(options.tool ? [needTool(options.tool)] : []), ...pickedNeeds(options.picked)],
    show: (h) => h.slide(label(), to, 900, options.within),
  }
}

// ---------------------------------------------------------------------------------------------
// Words

// Click on the page and type. Done after a couple of letters and a little pause.
export function type(keep: string, say: Say, sample: () => string, spot: PagePoint, rtlSpot: PagePoint = [1 - spot[0], spot[1]]): LessonStep {
  // Hebrew and Yiddish words grow the other way, so they start from the other side.
  const at = isRtl() ? rtlSpot : spot
  const [left, right] = isRtl() ? [at[0] - 0.4, at[0] + 0.04] : [at[0] - 0.04, at[0] + 0.4]
  return {
    id: `type-${keep}`,
    say,
    keep,
    at: (run) => (run.host.typing() === null ? { page: [left, at[1] - 0.07, right, at[1] + 0.12] } : null),
    motion: (run) => (run.host.typing() === null ? { kind: 'click', at } : null),
    done: (run) => {
      const words = run.host.typing()
      // Finished already, with Escape or by picking another tool.
      if (words === null) return run.added().some((l) => l.kind === 'text')
      const now = performance.now()
      run.notes.first ??= words
      if (run.notes.words !== words) {
        run.notes.words = words
        run.notes.since = now
      }
      return words !== run.notes.first && words.trim().length >= 2 && now - (run.notes.since as number) > 1500
    },
    needs: [(run) => (run.host.typing() === null ? needTool('text')(run) : null)],
    show: async (h, run) => {
      if (run.host.typing() === null) await h.drag(size(run), [at], { ms: 100 })
      await h.wait(300)
      if (!run.host.typing()) await h.type(sample(), 90)
      await h.wait(400)
    },
  }
}

// Type into words that are already open, like right after Write inside. Done after a couple of letters
// and a little pause.
export function typeHere(id: string, say: Say, sample: () => string, open?: Need): LessonStep {
  return {
    id,
    say,
    done: (run) => {
      const words = run.host.typing()
      if (words === null) return run.added().some((l) => l.kind === 'text')
      const now = performance.now()
      if (run.notes.words !== words) {
        run.notes.words = words
        run.notes.since = now
      }
      return words.trim().length >= 2 && now - (run.notes.since as number) > 1500
    },
    needs: open && [(run) => (run.host.typing() === null && !run.added().length ? open : null)],
    show: async (h, run) => {
      await h.wait(200)
      if (!run.host.typing()) await h.type(sample(), 90)
      await h.wait(400)
    },
  }
}

// Words on a shape, that stay with it: press Write inside, type, and put them down.
export function writeInside(name: string, press: Say, typing: Say, sample: () => string, ...before: LessonStep[]): LessonStep[] {
  const css = () => `[data-quickbar] ${named(t('Write inside'))}`
  return [
    button(`inside-${name}`, press, css, { done: (run) => run.host.typing() !== null, picked: name }),
    typeHere(`words-${name}`, typing, sample, { say: t('Press *Write inside*.'), at: { css: css() }, show: (h) => h.click(css()) }),
    ...before,
    finishTyping(`${name}-words`, () => t('All done typing? Press *Arrange*.')),
  ]
}

// Put the finished words down by going back to Arrange.
export function finishTyping(keep: string, say: Say): LessonStep {
  return { ...press('move', say, `finish-${keep}`), keep, skipIfDone: false }
}

// Choose another font: open the list, then click one.
export function font(name: string, say: Say): LessonStep {
  const listed = () => `[role="listbox"]${named(t('Fonts'))}`
  const opener = () => `section${named(t('Text'))} button[aria-expanded]`
  const fontOf = (l: Layer | null) => (l?.kind === 'text' ? l.style.font : '')
  return {
    id: `font-${name}`,
    say,
    at: () => ({ css: findOnScreen(listed()) ? listed() : opener(), panel: 'settings' }),
    done: (run) => fontOf(run.thing(name)) !== fontOf(run.was(name)),
    needs: [needPicked(name)],
    show: async (h) => {
      if (!findOnScreen(listed())) await h.click(opener())
      await h.wait(500)
      const options = [...document.querySelectorAll<HTMLElement>(`${listed()} [role="option"][aria-selected="false"]`)]
      const other = options[Math.min(3, options.length - 1)]
      if (other) await h.press(other)
    },
  }
}

// Open the finer settings of the Text panel.
export function openMore(id: string, say: Say, name: string): LessonStep {
  const css = () => `section${named(t('Text'))} button[aria-expanded]`
  return button(id, say, css, { text: () => t('More'), panel: 'settings', picked: name, skipIfDone: true, done: () => findOnScreen(css(), t('More'))?.getAttribute('aria-expanded') === 'true' })
}

// ---------------------------------------------------------------------------------------------
// Painting

// Paint (or rub out) with the tool in use: `strokes` separate strokes.
export function paint(id: string, say: Say, tool: ToolId, paths: PagePoint[][], strokes = paths.length): LessonStep {
  const all = paths.flat()
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const clicks = paths.every((p) => p.length === 1)
  return {
    id,
    say,
    at: () => ({ page: [Math.min(...xs) - 0.05, Math.min(...ys) - 0.07, Math.max(...xs) + 0.05, Math.max(...ys) + 0.07] }),
    motion: (run) => {
      const n = Math.min(run.strokes(), paths.length - 1)
      return clicks ? { kind: 'click', at: paths[n][0] } : { kind: 'path', points: paths[n] }
    },
    done: (run) => run.strokes() >= strokes,
    needs: [needTool(tool)],
    show: async (h, run) => {
      for (const path of paths.slice(run.strokes())) {
        await h.drag(size(run), path, { ms: clicks ? 100 : 500 })
        h.sound(tool === 'eraser' ? 'rub' : 'brush')
      }
    },
  }
}

// ---------------------------------------------------------------------------------------------
// Bigger moves

// Click from dot to dot with Curve, ending on the first one, to make a shape.
export function dots(keep: string, say: Say, points: PagePoint[]): LessonStep {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return {
    id: `dots-${keep}`,
    say,
    keep,
    at: () => ({ page: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }),
    motion: () => ({ kind: 'dots', points }),
    done: (run) => run.added().some((l) => l.kind === 'shape'),
    needs: [needTool('pen')],
    show: async (h, run) => {
      for (const point of [...points, points[0]]) await h.drag(size(run), [point], { ms: 80 })
    },
  }
}

// Double-click words to type in them again.
export function rewrite(name: string, say: Say, sample: () => string): LessonStep {
  return {
    id: `rewrite-${name}`,
    say,
    at: (run) => (run.host.typing() === null ? { page: run.place(run.thing(name)) ?? [0.3, 0.4, 0.7, 0.6] } : null),
    motion: (run) => (run.host.typing() === null ? { kind: 'click', at: run.middle(run.thing(name)) } : null),
    done: (run) => {
      const words = run.host.typing()
      const now = run.thing(name)
      const was = run.was(name)
      if (words === null) return now?.kind === 'text' && was?.kind === 'text' && now.text !== was.text
      const time = performance.now()
      if (run.notes.words !== words) {
        run.notes.words = words
        run.notes.since = time
      }
      return was?.kind === 'text' && words !== was.text && words.trim().length >= 2 && time - (run.notes.since as number) > 1500
    },
    needs: [(run) => (run.host.typing() === null ? needTool('move')(run) : null)],
    show: async (h, run) => {
      if (run.host.typing() === null) await h.doubleClick(size(run), run.middle(run.thing(name)))
      await h.wait(300)
      document.execCommand('selectAll')
      await h.type(sample(), 80)
      await h.wait(400)
    },
  }
}

// Pick a ready effect, opening the Effects panel first when it's folded.
export function effect(name: string, say: Say, look: () => string): LessonStep {
  const css = () => `[data-tour="effects"] [role="radio"]${named(look())}`
  const opener = '[data-tour="effects"] button[aria-expanded="false"]'
  const effects = (layer: Layer | null) => JSON.stringify(layer?.effects ?? null)
  return {
    id: `effect-${name}`,
    say,
    at: () => ({ css: css(), panel: 'settings' }),
    done: (run) => effects(run.thing(name)) !== effects(run.was(name)),
    needs: [
      needPicked(name),
      () => (!findOnScreen(css()) && findOnScreen(opener) ? { say: t('Open *Effects*.'), at: { css: opener }, show: (h) => h.click(opener) } : null),
    ],
    show: (h) => h.click(css()),
  }
}

// Open a window, look at it, and close it again.
export function lookInside(id: string, say: Say, css: () => string, inside: () => string, ms = 2600): LessonStep {
  return button(id, say, css, {
    done: (run) => {
      const open = !!document.querySelector(inside())
      if (open) run.notes.seen = true
      return !!run.notes.seen && !open
    },
    show: async (h) => {
      await h.click(css())
      await h.wait(ms)
      const close = document.querySelector<HTMLElement>(`${inside()} ${named(t('Close'))}`)
      if (close) await h.press(close)
    },
  })
}

// Look at how to save it, then close the window again.
export const download = (say: Say) => lookInside('download', say, () => '[data-tour="download"]', () => 'dialog[open]')

// Where a point of a shape made with Curve is on the page.
function nodeAt(run: LessonRun, name: string, node: number): PagePoint {
  const layer = run.thing(name)
  const doc = size(run)
  const point = layer?.kind === 'shape' ? layer.geometry.path?.nodes[node] : undefined
  if (layer?.kind !== 'shape' || !point) return [0.5, 0.5]
  return [(layer.box.cx + point.x * layer.box.width) / doc.width, (layer.box.cy + point.y * layer.box.height) / doc.height]
}

// Double-click a point of a shape made with Curve, to make its corner round.
export function curveCorner(id: string, say: Say, name: string, node: number): LessonStep {
  const smooth = (layer: Layer | null) => (layer?.kind === 'shape' ? layer.geometry.path?.nodes[node]?.smooth === true : false)
  const at = (run: LessonRun) => nodeAt(run, name, node)
  return {
    id: `corner-${id}`,
    say,
    at: (run) => {
      const [x, y] = at(run)
      return { page: [x - 0.03, y - 0.045, x + 0.03, y + 0.045] }
    },
    motion: (run) => ({ kind: 'click', at: at(run) }),
    done: (run) => smooth(run.thing(name)),
    skipIfDone: true,
    needs: [needTool('pen')],
    show: (h, run) => h.doubleClick(size(run), at(run)),
  }
}

// Drag one point of a shape made with Curve to another place.
export function movePoint(id: string, say: Say, name: string, node: number, to: PagePoint): LessonStep {
  const path = (layer: Layer | null) => (layer?.kind === 'shape' ? JSON.stringify([layer.geometry.path, layer.box]) : '')
  return {
    id: `point-${id}`,
    say,
    at: (run) => {
      const [x, y] = nodeAt(run, name, node)
      return { page: [x - 0.03, y - 0.045, x + 0.03, y + 0.045] }
    },
    motion: (run) => ({ kind: 'drag', from: nodeAt(run, name, node), to }),
    done: (run) => path(run.thing(name)) !== path(run.was(name)),
    needs: [needTool('pen')],
    show: (h, run) => h.drag(size(run), [nodeAt(run, name, node), to], { ms: 900 }),
  }
}

// Drag over a part of the page with Select.
export function selectArea(id: string, say: Say, from: PagePoint, to: PagePoint): LessonStep {
  return {
    id: `select-${id}`,
    say,
    at: () => ({ page: box(from, to) }),
    motion: () => ({ kind: 'drag', from, to, outline: 'box' }),
    done: (run) => !!run.doc()?.selection,
    needs: [needTool('select')],
    show: (h, run) => h.drag(size(run), [from, to], { ms: 1100 }),
  }
}

// Click what Select should find, like one color.
export function selectAt(id: string, say: Say, at: PagePoint): LessonStep {
  return {
    id: `select-${id}`,
    say,
    at: () => ({ page: [at[0] - 0.06, at[1] - 0.08, at[0] + 0.06, at[1] + 0.08] }),
    motion: () => ({ kind: 'click', at }),
    done: (run) => !!run.doc()?.selection && run.doc()?.selection !== run.before?.selection,
    needs: [needTool('select')],
    show: (h, run) => h.drag(size(run), [at], { ms: 100 }),
  }
}

// Press what to do with the selected part, in the little bar under the hint (Fill, Delete…).
export function withPart(id: string, say: Say, what: () => string): LessonStep {
  const css = () => `[role="group"]${named(t('What to do with it'))} ${named(what())}`
  return button(id, say, css, { done: (run) => run.strokes() > 0 || run.added().length > 0, needs: [needTool('select')] })
}

// Pick a ready-made fade for something.
export function fadeAway(name: string, say: Say, fade: () => string): LessonStep {
  const css = () => `[role="group"]${named(t('Ready-made fades'))} ${named(fade())}`
  return {
    id: `fade-${name}`,
    say,
    at: () => ({ css: css(), panel: 'settings' }),
    done: (run) => run.thing(name)?.hide !== run.was(name)?.hide,
    needs: [needTool('fade')],
    show: (h) => h.click(css()),
  }
}

// ---------------------------------------------------------------------------------------------
// The tools under More

// Drag across a shape with Scissors, to cut it in two.
export function snip(keep: string, say: Say, from: PagePoint, to: PagePoint): LessonStep {
  return {
    id: `snip-${keep}`,
    say,
    keep,
    at: () => ({ page: [Math.min(from[0], to[0]) - 0.06, Math.min(from[1], to[1]), Math.max(from[0], to[0]) + 0.06, Math.max(from[1], to[1])] }),
    motion: () => ({ kind: 'drag', from, to }),
    done: (run) => run.added().length > 0,
    needs: [needTool('cut')],
    show: (h, run) => h.drag(size(run), [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to], { ms: 900 }),
  }
}

// Draw a line by hand with Draw.
export function scribble(keep: string, say: Say, points: PagePoint[]): LessonStep {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return {
    id: `scribble-${keep}`,
    say,
    keep,
    at: () => ({ page: [Math.min(...xs) - 0.05, Math.min(...ys) - 0.05, Math.max(...xs) + 0.05, Math.max(...ys) + 0.05] }),
    motion: () => ({ kind: 'path', points }),
    done: (run) => run.added().some((l) => l.kind === 'shape'),
    needs: [needTool('draw')],
    show: (h, run) => h.drag(size(run), points, { ms: 700 }),
  }
}

// Click a color on the page with the Color picker. The tool before it comes back by itself.
export function takeColor(id: string, say: Say, at: PagePoint): LessonStep {
  const now = () => (findOnScreen('[data-tour="color"] input') as HTMLInputElement | null)?.value
  return {
    id: `take-${id}`,
    say,
    at: () => ({ page: [at[0] - 0.06, at[1] - 0.08, at[0] + 0.06, at[1] + 0.08] }),
    motion: () => ({ kind: 'click', at }),
    done: (run) => {
      run.notes.color ??= now()
      // The picker puts itself away once it has a color.
      return run.host.getTool() !== 'picker' && (!!run.notes.held || now() !== run.notes.color)
    },
    needs: [
      (run) => {
        if (run.host.getTool() === 'picker') run.notes.held = true
        return run.notes.held ? null : needTool('picker')(run)
      },
    ],
    show: (h, run) => h.drag(size(run), [at], { ms: 100 }),
  }
}

// Click what Copy should copy.
export function copyFrom(say: Say, at: PagePoint): LessonStep {
  return {
    id: 'copy-from',
    say,
    at: () => ({ page: [at[0] - 0.07, at[1] - 0.1, at[0] + 0.07, at[1] + 0.1] }),
    motion: () => ({ kind: 'click', at }),
    done: (run) => run.host.copying(),
    skipIfDone: true,
    needs: [needTool('clone')],
    show: (h, run) => h.drag(size(run), [at], { ms: 100 }),
  }
}

// Click to look closer.
export function zoomIn(say: Say, at: PagePoint): LessonStep {
  return {
    id: 'zoom-in',
    say,
    at: () => ({ page: [at[0] - 0.09, at[1] - 0.13, at[0] + 0.09, at[1] + 0.13] }),
    motion: () => ({ kind: 'click', at }),
    done: (run) => {
      const { zoom } = run.host.getViewport()
      run.notes.zoom ??= zoom
      return zoom > (run.notes.zoom as number) * 1.4
    },
    needs: [needTool('zoom')],
    show: async (h, run) => {
      const { zoom } = run.host.getViewport()
      for (let i = 0; i < 4 && run.host.getViewport().zoom <= zoom * 1.4; i++) {
        await h.drag(size(run), [at], { ms: 100 })
        await h.wait(250)
      }
    },
  }
}

// Slide the whole page along with the Hand.
export function slidePage(say: Say, from: PagePoint, to: PagePoint): LessonStep {
  return {
    id: 'slide-page',
    say,
    at: () => ({ page: [0, 0, 1, 1] }),
    motion: () => ({ kind: 'drag', from, to }),
    done: (run) => {
      const { panX: x, panY: y } = run.host.getViewport()
      run.notes.x ??= x
      run.notes.y ??= y
      return Math.hypot(x - (run.notes.x as number), y - (run.notes.y as number)) > 25
    },
    needs: [needTool('hand')],
    show: (h, run) => h.drag(size(run), [from, to], { ms: 900 }),
  }
}
