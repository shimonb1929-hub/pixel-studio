import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { hexToRgb, normalizeHex, rgbToHex } from '../editor/color.ts'
import { colorsOf, recolorLayers } from '../editor/designStyles.ts'
import { frameOf } from '../editor/arrange.ts'
import { changedColors, NO_COLOR_CHANGE, type ColorChange } from '../editor/logoColors.ts'
import { mainColor } from '../editor/oneColor.ts'
import { bendTogether, canGoTogether, withSide, wordsReady, type Side } from '../editor/together.ts'
import type { EditorDocument } from '../editor/types.ts'
import type { Warp } from '../editor/warp.ts'
import { t } from '../i18n/i18n.ts'
import type { Editor } from './useEditor.ts'

// Working on a whole logo at once: bend it, give it a side, or change all its colors. Shown right on
// the design while it is being tried out; nothing is kept until Apply, which is one undo step.

export type LogoTool = 'bend' | 'side' | 'colors'

interface Session {
  tool: LogoTool
  // The design it is shown on. Once it changes underneath, the session is over.
  base: EditorDocument
  // The same design with its picked words turned into shapes, and what is worked on in it.
  ready: EditorDocument
  ids: string[]
  warp: Warp
  side: Side
  // The longest a side can be.
  most: number
  colors: string[]
  change: ColorChange
}

export interface WholeLogoState {
  tool: LogoTool
  warp: Warp
  onWarp: (warp: Warp) => void
  side: Side
  most: number
  onSide: (side: Partial<Side>) => void
  colors: string[]
  change: ColorChange
  shownColors: Map<string, string>
  onChange: (change: Partial<ColorChange>) => void
  apply: () => void
  cancel: () => void
}

const toolLabel = (tool: LogoTool) => (tool === 'bend' ? t('Bend together') : tool === 'side' ? t('3D side') : t('Change all colors'))

export function useWholeLogo(editor: Editor, onProblem: (message: string) => void, onInfo: (message: string) => void) {
  const [session, setSession] = useState<Session | null>(null)
  // Words take a moment to become shapes; only the last thing asked for opens.
  const asked = useRef(0)
  const doc = editor.doc
  const live = session && session.base === doc ? session : null

  const make = (s: Session): { doc: EditorDocument; ids: string[] } => {
    if (s.tool === 'bend') return { doc: bendTogether(s.ready, s.ids, s.warp), ids: s.ids }
    if (s.tool === 'side') return withSide(s.ready, s.ids, s.side, t('Side'), t('Logo'))
    return { doc: recolorLayers(s.ready, s.ids, changedColors(s.colors, s.change)), ids: s.ids }
  }

  // Dragging a slider stays smooth: the design follows as fast as it can.
  const latest = useDeferredValue(live)
  const shown = useMemo(() => (live && latest && latest.base === doc ? { ...make(latest).doc, activeLayerId: doc.activeLayerId } : null), [live && latest, doc])

  async function start(tool: LogoTool, ids: string[]): Promise<void> {
    const turn = ++asked.current
    const base = editor.getDoc()
    if (!base) return
    const layers = base.layers.filter((l) => ids.includes(l.id) && l.visible)
    if (tool === 'colors') {
      const open = layers.filter((l) => !l.locked)
      const colors = colorsOf(open)
      if (!colors.length) return onProblem(t('Pick some shapes or words first.'))
      setSession({ tool, base, ready: base, ids: open.map((l) => l.id), warp: { kind: 'arch', amount: 0.5 }, side: { depth: 0, angle: 45, color: '#000000' }, most: 1, colors, change: NO_COLOR_CHANGE })
      return
    }
    if (!canGoTogether(layers)) return onProblem(layers.some((l) => l.locked) ? t('Something picked is locked. Unlock it first.') : t('Pick some shapes or words first.'))
    // Said only when it takes a while, as when a font has to be fetched.
    const slow = setTimeout(() => onInfo(t('Turning the words into shapes…')), 900)
    const ready = await wordsReady(base, layers.map((l) => l.id)).finally(() => clearTimeout(slow))
    if (turn !== asked.current || editor.getDoc() !== base) return
    if (!ready) return onProblem(t('These words have no letters to turn into shapes.'))
    const frame = frameOf(ready.doc.layers.filter((l) => ready.ids.includes(l.id)))
    const most = Math.max(20, frame ? Math.max(Math.abs(frame.width), Math.abs(frame.height)) : 100)
    const first = ready.doc.layers.find((l) => ready.ids.includes(l.id) && l.kind === 'shape')
    const color = (first?.kind === 'shape' && (mainColor(first.fill) ?? first.outline?.color)) || '#333333'
    const { r, g, b } = hexToRgb(normalizeHex(color.slice(0, 7)) ?? '#333333')
    setSession({
      tool,
      base,
      ready: ready.doc,
      ids: ready.ids,
      warp: { kind: 'arch', amount: 0.5 },
      side: { depth: Math.round(most * 0.06), angle: 45, color: rgbToHex(r + g + b < 60 ? { r: 130, g: 135, b: 145 } : { r: r * 0.5, g: g * 0.5, b: b * 0.5 }) },
      most: Math.round(most),
      colors: [],
      change: NO_COLOR_CHANGE,
    })
  }

  // Keeps it. The things to pick then, or null when nothing changed.
  function apply(): string[] | null {
    setSession(null)
    if (!live || live.base !== editor.getDoc()) return null
    // Nothing changed: the words stay words.
    if (live.tool === 'bend' ? !live.warp.amount : live.tool === 'side' ? !live.side.depth : [...changedColors(live.colors, live.change)].every(([from, to]) => from === to)) return null
    const result = make(live)
    editor.change(toolLabel(live.tool), () => ({ ...result.doc, activeLayerId: result.ids[result.ids.length - 1] ?? '' }))
    return result.ids
  }

  const cancel = () => setSession(null)

  const panel: Omit<WholeLogoState, 'apply'> | null = live
    ? {
        tool: live.tool,
        warp: live.warp,
        onWarp: (warp) => setSession({ ...live, warp }),
        side: live.side,
        most: live.most,
        onSide: (side) => setSession({ ...live, side: { ...live.side, ...side } }),
        colors: live.colors,
        change: live.change,
        shownColors: changedColors(live.colors, live.change),
        onChange: (change) => setSession({ ...live, change: { ...live.change, ...change } }),
        cancel,
      }
    : null

  return { pending: !!live, label: live ? toolLabel(live.tool) : '', shown, panel, start, apply, cancel, undo: cancel }
}
