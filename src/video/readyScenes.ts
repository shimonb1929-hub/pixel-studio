import { createId } from '../editor/document.ts'
import type { DesignPage, Layer, ShapeLayer, TextLayer, TextStyle } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { nearestWeight } from '../text/fonts.ts'
import { textSizeFor } from '../text/presets.ts'
import { fitText, textName } from '../text/textLayer.ts'
import { isRightToLeft } from './captions.ts'
import type { LayerMotion, Scene } from './types.ts'

// Ready scenes: a title, points one by one, a big number, a quote, a countdown and an ending, made
// of plain words, colors and shapes, with their moves already set. Every word is yours to change.

export type ReadySceneKind = 'title' | 'points' | 'number' | 'quote' | 'countdown' | 'end'
export const READY_SCENES: ReadySceneKind[] = ['title', 'points', 'number', 'quote', 'countdown', 'end']

export function readySceneName(kind: ReadySceneKind): string {
  switch (kind) {
    case 'title': return t('Title')
    case 'points': return t('Points one by one')
    case 'number': return t('Big number')
    case 'quote': return t('Quote')
    case 'countdown': return t('Countdown')
    case 'end': return t('The end')
  }
}

export function readySceneHelp(kind: ReadySceneKind): string {
  switch (kind) {
    case 'title': return t('A big title that rises in, with a line under it. Good to start a video.')
    case 'points': return t('A heading and three points that come in one after another.')
    case 'number': return t('One big number that pops in, with a few words about it.')
    case 'quote': return t('Words that type themselves in, with big quote marks.')
    case 'countdown': return t('3, 2, 1, each popping in, before something starts.')
    case 'end': return t('Thank you, gently pulsing, to finish a video.')
  }
}

// The background color each ready scene starts with, also shown on its button.
export const READY_COLORS: Record<ReadySceneKind, { background: string; ink: string; soft: string; accent: string }> = {
  title: { background: '#1e3a8a', ink: '#ffffff', soft: '#c7d2fe', accent: '#fbbf24' },
  points: { background: '#f8fafc', ink: '#0f172a', soft: '#475569', accent: '#3b5bfd' },
  number: { background: '#fef3c7', ink: '#7c2d12', soft: '#9a3412', accent: '#f59e0b' },
  quote: { background: '#0f172a', ink: '#f8fafc', soft: '#94a3b8', accent: '#38bdf8' },
  countdown: { background: '#111827', ink: '#ffffff', soft: '#9ca3af', accent: '#f43f5e' },
  end: { background: '#065f46', ink: '#ffffff', soft: '#a7f3d0', accent: '#fde68a' },
}

const motion = (start: number, change: Partial<LayerMotion> = {}): LayerMotion => ({ start, end: null, enter: null, exit: null, ...change })

// A new ready scene the size of `size`, its words in `base`'s font.
export function readyScene(kind: ReadySceneKind, size: { width: number; height: number }, base: TextStyle): { page: DesignPage; scene: Scene } {
  const { width: w, height: h } = size
  const colors = READY_COLORS[kind]
  const text = (words: string, share: number, weight: number, color: string, x: number, y: number, m: LayerMotion): TextLayer => {
    const style: TextStyle = { ...base, size: textSizeFor(w, h, share), weight: nearestWeight(base.font, weight), color, align: 'center', lineHeight: 1.15 }
    const layer: TextLayer = { id: createId('layer'), kind: 'text', name: textName(words), visible: true, opacity: 1, locked: false, adjust: null, box: { cx: x, cy: y, width: 1, height: style.size * style.lineHeight, rotation: 0 }, text: words, style, wrap: false, motion: m }
    const fitted = fitText(layer)
    return { ...fitted, box: { ...fitted.box, cx: x, cy: y } }
  }
  const shape = (name: string, type: 'rectangle' | 'ellipse', cx: number, cy: number, width: number, height: number, color: string, m: LayerMotion, corners = 1): ShapeLayer => ({
    id: createId('layer'),
    kind: 'shape',
    name,
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    box: { cx, cy, width, height, rotation: 0 },
    geometry: { type, corners, sides: 5, arrow: false },
    fill: { kind: 'color', color },
    outline: null,
    motion: m,
  })
  const short = Math.min(w, h)
  let layers: Layer[] = []
  let seconds = 4
  switch (kind) {
    case 'title':
      layers = [
        shape(t('Line'), 'rectangle', w / 2, h * 0.56, w * 0.18, Math.max(4, short * 0.012), colors.accent, motion(0.6, { enter: { kind: 'wipe', seconds: 0.6, side: 'left' } })),
        text(t('Your title'), 0.13, 800, colors.ink, w / 2, h * 0.44, motion(0.2, { enter: { kind: 'rise', seconds: 0.8 } })),
        text(t('A few words about it'), 0.055, 500, colors.soft, w / 2, h * 0.66, motion(1, { enter: { kind: 'fade', seconds: 0.8 } })),
      ]
      break
    case 'points': {
      layers = [text(t('Three things to know'), 0.08, 800, colors.ink, w / 2, h * 0.2, motion(0.1, { enter: { kind: 'rise', seconds: 0.6 } }))]
      const words = [t('The first point'), t('The second point'), t('The third point')]
      // Points start beside their dots: on the left in English, on the right in Hebrew and Yiddish.
      const rtl = isRightToLeft(words.join(''))
      const dotX = rtl ? w * 0.75 : w * 0.25
      words.forEach((said, i) => {
        const y = h * (0.42 + i * 0.17)
        const start = 0.8 + i * 0.8
        layers.push(shape(t('Dot {number}', { number: i + 1 }), 'ellipse', dotX, y, short * 0.035, short * 0.035, colors.accent, motion(start, { enter: { kind: 'pop', seconds: 0.4 } })))
        const point = text(said, 0.055, 600, colors.soft, 0, y, motion(start + 0.15, { enter: { kind: 'rise', seconds: 0.5 } }))
        const half = Math.abs(point.box.width) / 2
        const gap = short * 0.05
        layers.push({ ...point, box: { ...point.box, cx: rtl ? dotX - gap - half : dotX + gap + half } })
      })
      seconds = 5.5
      break
    }
    case 'number':
      layers = [
        shape(t('Circle'), 'ellipse', w / 2, h * 0.42, short * 0.5, short * 0.5, colors.accent, motion(0, { enter: { kind: 'grow', seconds: 0.6 }, loop: { kind: 'pulse', seconds: 2.4 } })),
        text('100%', 0.16, 900, colors.ink, w / 2, h * 0.42, motion(0.4, { enter: { kind: 'pop', seconds: 0.6 } })),
        text(t('finished on time'), 0.06, 600, colors.soft, w / 2, h * 0.8, motion(1.1, { enter: { kind: 'rise', seconds: 0.6 } })),
      ]
      break
    case 'quote':
      layers = [
        text('“', 0.3, 900, colors.accent, w / 2, h * 0.22, motion(0, { enter: { kind: 'fade', seconds: 0.6 } })),
        text(t('Every great thing starts small.'), 0.07, 700, colors.ink, w / 2, h * 0.5, motion(0.5, { enter: { kind: 'type', seconds: 1.8 } })),
        text(t('Your name'), 0.045, 500, colors.soft, w / 2, h * 0.7, motion(2.6, { enter: { kind: 'fade', seconds: 0.6 } })),
      ]
      seconds = 5
      break
    case 'countdown':
      layers = [
        shape(t('Ring'), 'ellipse', w / 2, h / 2, short * 0.55, short * 0.55, colors.accent, motion(0, { enter: { kind: 'grow', seconds: 0.5 }, loop: { kind: 'pulse', seconds: 1 } })),
        ...['3', '2', '1'].map((n, i) => text(n, 0.3, 900, colors.ink, w / 2, h / 2, motion(i, { end: i + 1, enter: { kind: 'pop', seconds: 0.4 }, exit: { kind: 'fade', seconds: 0.2 } }))),
        text(t('Go!'), 0.2, 900, colors.ink, w / 2, h / 2, motion(3, { enter: { kind: 'pop', seconds: 0.4 } })),
      ]
      break
    case 'end':
      layers = [
        text(t('Thank you'), 0.14, 800, colors.ink, w / 2, h * 0.45, motion(0.2, { enter: { kind: 'pop', seconds: 0.7 }, loop: { kind: 'pulse', seconds: 2 } })),
        text(t('See you next time'), 0.055, 500, colors.soft, w / 2, h * 0.64, motion(1, { enter: { kind: 'fade', seconds: 0.8 } })),
        shape(t('Line'), 'rectangle', w / 2, h * 0.74, w * 0.12, Math.max(4, short * 0.01), colors.accent, motion(1.3, { enter: { kind: 'wipe', seconds: 0.5, side: 'left' } })),
      ]
      break
  }
  const page: DesignPage = { id: createId('page'), width: w, height: h, background: colors.background, pageGradient: null, layers, activeLayerId: '' }
  return { page, scene: { seconds, change: { kind: 'fade', seconds: 0.8 } } }
}
