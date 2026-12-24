import { useMemo, useRef, useState } from 'react'
import { createCanvas, getContext2d } from '../editor/document.ts'
import { mapPages } from '../editor/pages.ts'
import { fixedCanvas } from '../editor/photoFix.ts'
import type { LayerOverride } from '../editor/render.ts'
import { cleanScan, type ScanLook } from '../editor/scan.ts'
import { boxedLayer, previewCopy } from '../editor/smartPhoto.ts'
import type { PixelLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import type { Editor } from './useEditor.ts'

// Clean up a scan: shows the picked photo of a page with white paper, no shadows and crisp writing.
// Nothing changes until Apply, which is one undo step; Esc or Cancel leaves the photo as it was.

// Previews clean a smaller copy, so switching between the looks is instant even on a big photo.
const PREVIEW_SIDE = 1600

interface Session {
  // The photo as it was when cleaning started. If it changes underneath (undo, another page), the
  // session is over.
  layer: PixelLayer
  look: ScanLook
  // True while the full photo is being cleaned (in the background) after Apply.
  applying?: boolean
  // The smaller copy, cleaned each way so far.
  previews: Partial<Record<ScanLook, HTMLCanvasElement>>
}

export interface CleanScanPanelState {
  name: string
  look: ScanLook
  applying: boolean
  onLook: (look: ScanLook) => void
  apply: () => void
  cancel: () => void
}

// A cleaned copy of `source`, as big as `source`. A smaller copy is cleaned the same way, looking as
// far around in step with its size, so the preview looks like the finished picture.
function cleaned(source: HTMLCanvasElement, look: ScanLook): HTMLCanvasElement {
  const canvas = createCanvas(source.width, source.height)
  const ctx = getContext2d(canvas)
  ctx.drawImage(source, 0, 0)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  cleanScan(image.data, canvas.width, canvas.height, look)
  ctx.putImageData(image, 0, 0)
  return canvas
}

export function useCleanScan(editor: Editor, onProblem: (message: string) => void) {
  const [session, setSession] = useState<Session | null>(null)
  // Goes up whenever a session ends, so a cleaning that finishes after Cancel or undo is dropped.
  const round = useRef(0)
  const doc = editor.doc
  const live = session && doc?.layers.find((l) => l.id === session.layer.id) === session.layer ? session : null

  function start(layerId: string): void {
    const layer = editor.getDoc()?.layers.find((l) => l.id === layerId)
    const boxed = layer?.kind === 'raster' ? boxedLayer(layer) : null
    if (!layer || layer.kind !== 'raster' || !boxed) {
      onProblem(t('Pick a photo first: click it on your design.'))
      return
    }
    const look: ScanLook = 'color'
    setSession({ layer, look, previews: { [look]: cleaned(previewCopy(boxed.canvas, PREVIEW_SIDE), look) } })
  }

  function setLook(look: ScanLook): void {
    if (!live || live.applying) return
    const boxed = boxedLayer(live.layer)
    if (!boxed) return
    const preview = live.previews[look] ?? cleaned(previewCopy(boxed.canvas, PREVIEW_SIDE), look)
    setSession({ ...live, look, previews: { ...live.previews, [look]: preview } })
  }

  function end(): void {
    round.current++
    setSession(null)
  }

  // The full photo is cleaned in the background, so a big photo never freezes the program; the
  // card says so meanwhile. It's one undo step once it's done.
  async function apply(): Promise<void> {
    const boxed = live && boxedLayer(live.layer)
    if (!live || !boxed) return end()
    if (live.applying) return
    const started = ++round.current
    const layer = live.layer
    setSession({ ...live, applying: true })
    const canvas = await fixedCanvas(boxed.canvas, { kind: 'scan', look: live.look })
    if (round.current !== started) return
    // The photo may have been moved meanwhile, or another page opened: it's cleaned where it is now,
    // as long as its picture is still the one that was cleaned.
    const next: PixelLayer = { ...boxed, canvas }
    editor.change(
      t('Clean up a scan'),
      (d) =>
        mapPages(d, (layers) => {
          const now = layers.find((l) => l.id === layer.id)
          if (now?.kind !== 'raster' || (now !== layer && (now.canvas !== boxed.canvas || !now.box))) return layers
          return layers.map((l) => (l === now ? (now === layer ? next : { ...now, canvas }) : l))
        }),
      { bytes: canvas.width * canvas.height * 4 },
    )
    // Another photo's cleaning may have been started by now: that one stays.
    round.current++
    setSession((s) => (s?.layer === layer ? null : s))
  }

  const override = useMemo((): LayerOverride | null => {
    const boxed = live && boxedLayer(live.layer)
    const preview = live?.previews[live.look]
    if (!live || !boxed || !preview) return null
    // The smaller cleaned copy fills the photo's own box, so it shows in the same place and size.
    return { layerId: live.layer.id, layer: { ...boxed, canvas: preview } }
  }, [live])

  const panel: CleanScanPanelState | null = live
    ? { name: live.layer.name, look: live.look, applying: !!live.applying, onLook: setLook, apply: () => void apply(), cancel: end }
    : null

  return {
    start,
    panel,
    override,
    // True while a cleaned page waits to be applied.
    pending: !!live,
    apply: () => void apply(),
    cancel: end,
  }
}
