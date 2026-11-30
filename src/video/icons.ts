import { createId } from '../editor/document.ts'
import { outlinesOfPart, toShapePath } from '../editor/svgImport.ts'
import type { Point, ShapeLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { ICON_GROUPS } from './iconCatalog.ts'

// Objects and icons as shapes of their own: one shape per icon, drawn with a round outline, so it
// can be recolored, resized, moved and given moves like anything else.

export type IconPart = [string, Record<string, string>]

export interface IconData {
  // The icons are drawn on a square this many units across.
  size: number
  icons: Record<string, IconPart[]>
}

let loading: Promise<IconData> | null = null

// The drawings come with the app, from our own site, the first time the library opens.
export function loadIcons(): Promise<IconData> {
  loading ??= import('./iconData.json').then((m) => m.default as unknown as IconData)
  loading.catch(() => (loading = null))
  return loading
}

export interface IconChoice {
  id: string
  name: string
}

// Every icon once, in the order of its first group.
export function allIcons(): IconChoice[] {
  const seen = new Set<string>()
  const list: IconChoice[] = []
  for (const group of ICON_GROUPS) {
    for (const [id, name] of group.icons) {
      if (seen.has(id)) continue
      seen.add(id)
      list.push({ id, name: t(name) })
    }
  }
  return list
}

// Icons whose name (in the language shown, or in English) or group has the words searched for.
export function findIcons(query: string, groupId: string | null): IconChoice[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const groups = groupId ? ICON_GROUPS.filter((g) => g.id === groupId) : ICON_GROUPS
  const seen = new Set<string>()
  const list: IconChoice[] = []
  for (const group of groups) {
    const groupWords = `${t(group.name)} ${group.name}`.toLowerCase()
    for (const [id, name] of group.icons) {
      if (seen.has(id)) continue
      const text = `${t(name)} ${name} ${id.replace(/-/g, ' ')} ${groupWords}`.toLowerCase()
      if (words.every((w) => text.includes(w))) {
        seen.add(id)
        list.push({ id, name: t(name) })
      }
    }
  }
  return list
}

// The icon as one shape `side` design pixels across, its middle at `at`.
export function iconShape(data: IconData, id: string, name: string, at: Point, side: number, color: string): ShapeLayer | null {
  const parts = data.icons[id]
  if (!parts) return null
  const half = data.size / 2
  // Points go from -0.5 to 0.5 across the icon's square, as shapes keep them.
  const place = (p: Point) => ({ x: (p.x - half) / data.size, y: (p.y - half) / data.size })
  const paths = parts.flatMap(([tag, attrs]) => outlinesOfPart(tag, (key) => attrs[key] ?? null).map((outline) => toShapePath(outline, place)))
  if (!paths.length) return null
  const [path, ...rest] = paths
  return {
    id: createId('layer'),
    kind: 'shape',
    name,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx: at.x, cy: at.y, width: side, height: side, rotation: 0 },
    geometry: { type: 'path', corners: 0, sides: 5, arrow: false, path, ...(rest.length ? { parts: rest } : {}) },
    fill: { kind: 'none' },
    // Lucide's lines are 2 units thick on its 24-unit square.
    outline: { color, width: Math.max(1, (2 / data.size) * side), ends: 'round', corners: 'round' },
  }
}
