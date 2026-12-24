import { useMemo, useState } from 'react'
import type { MultiPolygon } from 'polygon-clipping'
import { nextNumberedName } from '../editor/fileNames.ts'
import { areaOf, joinPieces, NOTHING_BUILT, pieceAt, piecesOf, takeAway, withBuilt, type Build, type Piece } from '../editor/pieces.ts'
import type { EditorDocument, Point, ShapeLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import type { Editor } from './useEditor.ts'

// Build a shape (pro: Shape Builder): the picked shapes show the pieces they fall into, and brushing
// over pieces joins them or takes them away, shown right on the design. Nothing is kept until Done,
// which is one undo step; Esc or Cancel leaves the design as it was.

export type BuildMode = 'join' | 'away'

interface Session {
  // The design the pieces belong to. Once it changes underneath, the session is over.
  base: EditorDocument
  ids: string[]
  pieces: Piece[]
  // Each step so far, the last one showing; Step back goes back one.
  steps: Build[]
  mode: BuildMode
}

export interface BuildShapeState {
  mode: BuildMode
  onMode: (mode: BuildMode) => void
  steps: number
  back: () => void
  apply: () => void
  cancel: () => void
}

// What can be brushed over: a piece, or pieces already joined.
export interface BuildPart {
  id: number
  area: MultiPolygon
  // Joined or made its own already, taken away or never filled, or still waiting.
  kind: 'made' | 'empty' | 'piece'
}

export interface BuildParts {
  mode: BuildMode
  parts: BuildPart[]
  partAt: (point: Point) => number | null
  onBrush: (parts: number[], away: boolean) => void
}

export function useBuildShape(editor: Editor, onProblem: (message: string) => void) {
  const [session, setSession] = useState<Session | null>(null)
  const doc = editor.doc
  const live = session && session.base === doc ? session : null
  const build = live ? live.steps[live.steps.length - 1] : NOTHING_BUILT
  const pieces = live?.pieces ?? null

  const make = (d: EditorDocument, s: Session, b: Build) => {
    const names = d.layers.map((l) => l.name)
    return withBuilt(d, s.ids, s.pieces, b, () => {
      const name = nextNumberedName(t('Shape'), names)
      names.push(name)
      return name
    })
  }

  const shown = useMemo(() => (live && doc ? { ...make(doc, live, build).doc, activeLayerId: doc.activeLayerId } : null), [live, build, doc])

  const parts = useMemo((): BuildPart[] => {
    if (!pieces) return []
    const joined = build.groups.flatMap((g) => g.pieces)
    return [
      ...pieces.flatMap((p, i): BuildPart[] => (joined.includes(i) ? [] : [{ id: i, area: [p.area], kind: !p.covers.length || build.gone.includes(i) ? 'empty' : 'piece' }])),
      ...build.groups.map((g): BuildPart => ({ id: g.pieces[0], area: areaOf(pieces, g.pieces), kind: 'made' })),
    ]
  }, [pieces, build])

  function start(ids: string[]): void {
    const d = editor.getDoc()
    const shapes = d?.layers.filter((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape' && l.visible)
    if (!d || !shapes || shapes.length < 2) {
      onProblem(t('Pick two or more shapes that overlap first: hold Shift and click each one.'))
      return
    }
    const found = piecesOf(shapes)
    if (!found) return onProblem(t('These shapes cross in too many places to brush over. Pick fewer of them.'))
    if (!found.some((p) => p.covers.length !== 1)) return onProblem(t('These shapes don’t overlap. Move them over each other first.'))
    setSession({ base: d, ids: shapes.map((s) => s.id), pieces: found, steps: [NOTHING_BUILT], mode: 'join' })
  }

  // Keeps what was built. The shapes to pick then, or null when nothing was.
  function apply(): string[] | null {
    setSession(null)
    if (!live || live.base !== editor.getDoc() || live.steps.length < 2) return null
    const result = make(live.base, live, build)
    editor.change(t('Build a shape'), () => result.doc)
    return result.made
  }

  const partOf = (piece: number) => build.groups.find((g) => g.pieces.includes(piece))?.pieces[0] ?? piece

  const canvas: BuildParts | null = live
    ? {
        mode: live.mode,
        parts,
        partAt: (point) => {
          const piece = pieceAt(live.pieces, point)
          return piece === null ? null : partOf(piece)
        },
        onBrush: (brushed, away) => {
          const next = away ? takeAway(live.pieces, build, brushed) : joinPieces(live.pieces, build, brushed)
          if (next !== build) setSession({ ...live, steps: [...live.steps, next] })
        },
      }
    : null

  const back = () => live && live.steps.length > 1 && setSession({ ...live, steps: live.steps.slice(0, -1) })

  const panel: Omit<BuildShapeState, 'apply'> | null = live
    ? { mode: live.mode, onMode: (mode) => setSession({ ...live, mode }), steps: live.steps.length - 1, back, cancel: () => setSession(null) }
    : null

  return {
    pending: !!live,
    label: t('Build a shape'),
    shown,
    panel,
    canvas,
    start,
    apply,
    cancel: () => setSession(null),
    // Undo goes back one step at a time, then out.
    undo: () => (live && live.steps.length > 1 ? back() : setSession(null)),
  }
}
