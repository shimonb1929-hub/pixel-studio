import { pixelVersion } from './pixelVersion.ts'
import type { PixelLayer, WholePhoto } from './types.ts'

// The whole picture a photo was cropped from, while the photo is still just a part of it: once
// it's been painted on or changed, the old picture no longer matches.
export function wholePhoto(layer: PixelLayer): WholePhoto | null {
  const { whole } = layer
  return whole && whole.part === layer.canvas && whole.version === pixelVersion(layer.canvas) ? whole : null
}
