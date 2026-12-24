import { useMemo, useState } from 'react'
import { collageLayouts, type CollageKind } from '../editor/collage.ts'
import { photoInPlace, uncropped } from '../editor/cropPhoto.ts'
import { createCanvas, getContext2d } from '../editor/document.ts'
import type { Rect } from '../editor/geometry.ts'
import type { EditorDocument, PixelLayer } from '../editor/types.ts'
import { frameOf } from '../editor/arrange.ts'
import type { CollagePanelState } from '../components/CollagePanel.tsx'
import { isRtl, t } from '../i18n/i18n.ts'
import type { Editor } from './useEditor.ts'

// A collage of the picked photos: shows them laid out on the design while the layout and the space
// between change. Nothing changes until Apply, which is one undo step.

interface Session {
  // The design it is shown on. Once that changes underneath (undo, another page), it is over.
  base: EditorDocument
  // The photos in the order they are laid out.
  ids: string[]
  kind: CollageKind
  // Shares of the page's shorter side.
  gap: number
  whole: boolean
}

const START_GAP = 0.02
export const MAX_GAP = 0.08
// Photos are shown this big while choosing, so big ones don't make it slow.
const PREVIEW_SIDE = 900

export function isCollagePhoto(layer: { kind: string; character?: unknown }): boolean {
  return layer.kind === 'raster' && !layer.character
}

// Where the photos go: the whole page with the same space around them, or where they are now.
function areaOf(doc: EditorDocument, ids: string[], whole: boolean, gap: number): Rect {
  const frame = whole ? null : frameOf(doc.layers.filter((l) => ids.includes(l.id)))
  if (frame) return { x: frame.cx - frame.width / 2, y: frame.cy - frame.height / 2, width: frame.width, height: frame.height }
  return { x: gap, y: gap, width: doc.width - 2 * gap, height: doc.height - 2 * gap }
}

// The design with its big photos made small, only for showing. Their looks and places stay.
function smallPhotos(doc: EditorDocument, ids: string[]): EditorDocument {
  return {
    ...doc,
    layers: doc.layers.map((layer) => {
      const photo = ids.includes(layer.id) && layer.kind === 'raster' ? uncropped(layer) : null
      if (!photo) return layer
      const { canvas } = photo
      const k = PREVIEW_SIDE / Math.max(canvas.width, canvas.height)
      if (k >= 1) return photo
      const small = createCanvas(Math.max(1, Math.round(canvas.width * k)), Math.max(1, Math.round(canvas.height * k)))
      const ctx = getContext2d(small)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(canvas, 0, 0, small.width, small.height)
      return { ...photo, canvas: small }
    }),
  }
}

export function useCollage(editor: Editor, onProblem: (message: string) => void) {
  const [session, setSession] = useState<Session | null>(null)
  const doc = editor.doc
  const live = session && session.base === doc ? session : null
  const base = live?.base
  const { ids, whole, gap: share, kind } = live ?? {}

  const small = useMemo(() => (base && ids ? smallPhotos(base, ids) : null), [base, ids])
  const layouts = useMemo(() => {
    if (!base || !small || !ids) return []
    const gap = share! * Math.min(base.width, base.height)
    const photos = ids.map((id) => (small.layers.find((l) => l.id === id) as PixelLayer).canvas)
    return collageLayouts(photos, areaOf(base, ids, whole!, gap), gap, isRtl())
  }, [base, small, ids, share, whole])
  // A way that comes out the same as another isn't offered; then the first one stands in for it.
  const layout = layouts.find((l) => l.kind === kind) ?? layouts[0]

  const place = (d: EditorDocument): EditorDocument => {
    const cells = new Map(ids!.map((id, i) => [id, layout.cells[i]]))
    return { ...d, layers: d.layers.map((l) => (l.kind === 'raster' && cells.has(l.id) ? photoInPlace(l, cells.get(l.id)!) : l)) }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (small && layout ? place(small) : null), [small, layout])

  function start(photos: string[]): boolean {
    const d = editor.getDoc()
    const chosen = d?.layers.filter((l) => photos.includes(l.id) && isCollagePhoto(l)).map((l) => l.id) ?? []
    if (!d || chosen.length < 2) {
      onProblem(t('Pick two or more photos first: hold Shift and click each one.'))
      return false
    }
    setSession({ base: d, ids: chosen, kind: 'rows', gap: START_GAP, whole: true })
    return true
  }

  // Keeps the collage. The photos in it, or null when there was none.
  function apply(): string[] | null {
    setSession(null)
    // Not twice, when the same click asks again.
    if (!live || !layout || live.base !== editor.getDoc()) return null
    editor.change(t('Photo collage'), place)
    return live.ids
  }

  const panel: CollagePanelState | null =
    live && layout
      ? {
          layouts,
          kind: layout.kind,
          onKind: (kind) => setSession({ ...live, kind }),
          gap: live.gap,
          onGap: (gap) => setSession({ ...live, gap }),
          whole: live.whole,
          onWhole: (whole) => setSession({ ...live, whole }),
          onMix: () => setSession({ ...live, ids: [...live.ids.slice(1), live.ids[0]] }),
          count: live.ids.length,
          apply: () => void apply(),
          cancel: () => setSession(null),
        }
      : null

  return { pending: !!live, shown, panel, start, apply, cancel: () => setSession(null) }
}
