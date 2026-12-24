import { DEFAULT_BACKGROUND_BLUR, usableSubject } from '../ai/blurBackground.ts'
import { findMainThing, renderBlurredBackground } from '../ai/blurBackgroundRender.ts'
import { cutFrom } from '../ai/cutOut.ts'
import type { FoundMask } from '../ai/segment.ts'
import { NO_ADJUSTMENTS } from '../editor/adjust.ts'
import { createId } from '../editor/document.ts'
import { EFFECT_LOOKS, effectUnit, type LayerEffects } from '../editor/effects.ts'
import type { ShapeLayer } from '../editor/types.ts'
import { live, msg, t } from '../i18n/i18n.ts'
import type { LayoutColors } from '../layouts/layouts.ts'
import type { BoxedPhoto, PhotoIdea } from './photoIdeas.ts'

// Ideas for the main thing in a photo, lifted off its background. The AI on this computer finds it
// once; after that every idea is quick to draw, on the small previews and on the photo itself.

let nextPhoto = 1

// The main thing in a photo, or null when the AI can't tell what it is.
export async function findForIdeas(source: HTMLCanvasElement): Promise<FoundMask | null> {
  const found = await findMainThing(source, `ideas:${nextPhoto++}`)
  return usableSubject(found.mask) ? found : null
}

const effectsOf = (id: string, width: number, height: number): LayerEffects => EFFECT_LOOKS.find((look) => look.id === id)!.effects(effectUnit(width, height))

const WORDS = live({
  color: { name: msg('On a plain color'), description: msg('The main thing alone, on a calm color from your photo. Pick the color to change it.') },
  sticker: { name: msg('Cut-out sticker'), description: msg('The main thing with a thick white edge, and nothing behind it.') },
  shadow: { name: msg('Lifted off'), description: msg('The main thing with a soft shadow, and nothing behind it.') },
  gray: { name: msg('Only it in color'), description: msg('The main thing keeps its colors, and everything behind it turns gray.') },
  blur: { name: msg('Soft background'), description: msg('The main thing stays sharp, and everything behind it goes soft.') },
})

// What shows behind something with no background, in a preview.
const BEHIND = '#d9dee8'

// `photo` in each recipe is the photo standing upright, the way the main thing was found in it.
export function cutIdeas(found: FoundMask, colors: LayoutColors): PhotoIdea[] {
  const idea = (key: keyof typeof WORDS, change: PhotoIdea['change'], backdrop?: string): PhotoIdea => ({ id: `cut-${key}`, row: 'cut', ...WORDS[key], change, upright: true, backdrop })
  const cut = (photo: BoxedPhoto, effects?: string): BoxedPhoto => ({
    ...photo,
    canvas: cutFrom(photo.canvas, found),
    ...(effects ? { effects: effectsOf(effects, photo.box.width, photo.box.height) } : {}),
  })
  const plain = (photo: BoxedPhoto): ShapeLayer => ({
    id: createId('layer'),
    kind: 'shape',
    name: t('Background'),
    visible: true,
    opacity: 1,
    locked: false,
    adjust: null,
    ...(photo.group ? { group: photo.group } : {}),
    box: photo.box,
    geometry: { type: 'rectangle', corners: 0, sides: 4, arrow: false },
    fill: { kind: 'color', color: colors.soft },
    outline: null,
  })
  return [
    idea('color', (photo) => [plain(photo), cut(photo, 'soft-shadow')]),
    idea('sticker', (photo) => [cut(photo, 'sticker')], BEHIND),
    idea('gray', (photo) => [{ ...photo, id: createId('layer'), name: t('Background'), adjust: { ...(photo.adjust ?? NO_ADJUSTMENTS), saturation: -1, vibrance: 0 } }, cut(photo)]),
    idea('blur', (photo) => [{ ...photo, canvas: renderBlurredBackground(photo.canvas, found, DEFAULT_BACKGROUND_BLUR) }]),
    idea('shadow', (photo) => [cut(photo, 'soft-shadow')], BEHIND),
  ]
}
