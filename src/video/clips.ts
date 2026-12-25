import { createDesignId } from '../editor/document.ts'
import { allPages } from '../editor/pages.ts'
import type { EditorDocument, Layer, PixelLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { MAX_SCENE_SECONDS, motionOf, shownSpan, timeline } from './motion.ts'
import type { LayerMotion, VideoClip } from './types.ts'

// Timing of video clips on the page: which part of the file plays, how fast, and when.

export const MIN_CLIP_SECONDS = 0.2
export const MIN_SPEED = 0.25
export const MAX_SPEED = 4
export const MAX_CLIP_FILE = 1024 * 1024 * 1024
export const VIDEO_FILES = 'video/*,.mp4,.mov,.m4v,.webm,.mkv'

export type ClipLayer = PixelLayer & { clip: VideoClip }

export function isClip(layer: Layer | null | undefined): layer is ClipLayer {
  return layer?.kind === 'raster' && !!layer.clip
}

// Whether a layer is a photo or a drawing whose own pixels can be worked on. A talking character
// and a video clip are drawn again for every moment, so changes to their pixels wouldn't last.
export function hasOwnPixels(layer: Layer | null | undefined): layer is PixelLayer & { clip?: undefined; character?: undefined } {
  return layer?.kind === 'raster' && !layer.character && !layer.clip
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/') || (!file.type && /\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name))
}

// How many seconds of the file play.
export function clipPart(clip: VideoClip): number {
  const rest = Math.max(0, clip.duration - clip.from)
  return clip.length === null ? rest : Math.min(rest, clip.length)
}

// How long it plays in the video, once through.
export function clipSeconds(clip: VideoClip): number {
  return clipPart(clip) / clip.speed
}

// The moment of the file that shows `shown` seconds after the clip came in. A clip that has ended
// stays on its last moment.
export function clipMoment(clip: VideoClip, shown: number, motion?: LayerMotion): number {
  const part = clipPart(clip)
  let at = Math.max(0, shown) * clip.speed
  if (clip.again && part > 0) at = (at + (motion?.cut?.before ?? 0) * clip.speed) % part
  return clip.from + Math.min(at, Math.max(0, part - 0.001))
}

// A scene held on its end (while the next one comes in, or at the end of the video) shows the last
// moment before it, so a clip that plays again and again isn't caught starting over.
export function insideScene(local: number, sceneSeconds: number): number {
  return Math.min(local, sceneSeconds - 0.001)
}

export function withClip(layer: ClipLayer, change: Partial<VideoClip>): ClipLayer {
  const clip = { ...layer.clip, ...change }
  clip.from = Math.min(Math.max(0, clip.from), Math.max(0, clip.duration - MIN_CLIP_SECONDS))
  if (clip.length !== null) {
    clip.length = Math.max(MIN_CLIP_SECONDS, clip.length)
    if (clip.from + clip.length >= clip.duration - 0.01) clip.length = null
  }
  clip.speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, clip.speed))
  return { ...layer, clip }
}

// How long a scene has to be for a clip on it to play to its end.
export function sceneForClip(layer: ClipLayer): number {
  return Math.min(MAX_SCENE_SECONDS, Math.ceil((motionOf(layer).start + clipSeconds(layer.clip)) * 10 - 0.001) / 10)
}

// One clip's sound in the video: the part of the file, and when and how it plays.
export interface ClipSound {
  clip: VideoClip
  start: number
  // How long it plays in the video, in seconds.
  seconds: number
  // Where in the part it starts, for one that plays again and again and was cut.
  skip: number
}

// Whether `next` plays on exactly where `first` stops.
function goesOn(first: ClipSound, next: ClipSound): boolean {
  const a = first.clip
  const b = next.clip
  if (a.id !== b.id || a.speed !== b.speed || a.volume !== b.volume || !a.again !== !b.again) return false
  if (Math.abs(first.start + first.seconds - next.start) > 0.002) return false
  if (!a.again) return Math.abs(a.from + first.seconds * a.speed - b.from) < 0.003
  const part = clipPart(a)
  if (a.from !== b.from || part !== clipPart(b) || part <= 0) return false
  const off = Math.abs(((first.skip + first.seconds * a.speed) % part) - next.skip)
  return Math.min(off, part - off) < 0.003
}

// The part of the file two pieces play together. One that starts over plays the same part all along.
function joinedClip(first: VideoClip, next: VideoClip): VideoClip {
  if (first.again) return first
  return { ...first, length: next.length === null ? null : next.from + next.length - first.from }
}

export function clipSounds(doc: EditorDocument): ClipSound[] {
  const sounds = timeline(doc).flatMap((scene) =>
    scene.page.layers.flatMap((layer): ClipSound[] => {
      if (!isClip(layer) || !layer.visible || !layer.clip.sound || layer.clip.volume <= 0) return []
      const { clip } = layer
      const span = shownSpan(motionOf(layer), scene.scene.seconds)
      const room = span.end - span.start
      const seconds = clip.again ? room : Math.min(room, clipSeconds(clip))
      if (seconds <= 0.01) return []
      const part = clipPart(clip)
      const skip = clip.again && part > 0 ? ((layer.motion?.cut?.before ?? 0) * clip.speed) % part : 0
      return [{ clip, start: scene.start + span.start, seconds, skip }]
    }),
  )
  // A piece that goes straight on into the next, as when a scene was cut in two, plays as one with it:
  // the sound is just as it was before the cut, also sped up, slowed down or starting over.
  const joined: ClipSound[] = []
  for (const sound of sounds) {
    const at = joined.findIndex((before) => goesOn(before, sound))
    if (at < 0) joined.push(sound)
    else joined[at] = { ...joined[at], clip: joinedClip(joined[at].clip, sound.clip), seconds: joined[at].seconds + sound.seconds }
  }
  return joined
}

// Every clip file in a design, once each.
export function clipFiles(doc: EditorDocument): VideoClip[] {
  const files = new Map<string, VideoClip>()
  for (const page of allPages(doc)) for (const layer of page.layers) if (isClip(layer)) files.set(layer.clip.id, layer.clip)
  return [...files.values()]
}

// Once a file is kept in this browser, that copy is used: the picked one may be moved, or be on a
// card that is taken out.
const keptFiles = new Map<string, Blob>()

export function clipKept(id: string, data: Blob): void {
  keptFiles.set(id, data)
}

export function clipData(clip: VideoClip): Blob {
  return keptFiles.get(clip.id) ?? clip.data
}

export function newClip(file: Blob, duration: number, sound: boolean): VideoClip {
  const data = file.type.startsWith('video/') ? file : file.slice(0, file.size, 'video/mp4')
  return { id: createDesignId(), data, duration, sound, from: 0, length: null, speed: 1, volume: 1 }
}

export function speedName(speed: number): string {
  return t('{count}×', { count: speed.toLocaleString(undefined, { maximumFractionDigits: 2 }) })
}
