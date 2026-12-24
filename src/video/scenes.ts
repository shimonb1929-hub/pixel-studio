import { addPage, allPages, copyPageLayers, goToPage, insertPages, pageIndex, removePage, replacePages } from '../editor/pages.ts'
import { createId, layerFromCanvas } from '../editor/document.ts'
import { isBlank } from '../editor/pixels.ts'
import type { DesignPage, EditorDocument, Layer, PixelLayer } from '../editor/types.ts'
import { clipPart, isClip, MIN_CLIP_SECONDS, newClip, sceneForClip } from './clips.ts'
import { MIN_SCENE_SECONDS, motionOf, sceneOf, shownSpan, withMotion, withScene } from './motion.ts'
import type { LayerMotion, LoopKind, Scene, SceneChange } from './types.ts'

// Working on whole scenes: copying one, cutting it in two, and making scenes out of photos and
// video clips. Each returns a new design.

const tenth = (n: number) => Math.round(n * 10) / 10

// A copy of the scene being worked on, after it, as long as it is and changing in the same way.
export function copyScene(doc: EditorDocument): EditorDocument {
  const from = allPages(doc)[pageIndex(doc)]
  const scene = doc.video?.scenes[from.id]
  const next = addPage(doc, true)
  return scene ? withScene(next, next.pages![pageIndex(next)].id, scene) : next
}

// How the two pieces of a thing go on over a cut `at` seconds into the scene, or null when nothing of
// it is still going then.
function cutOver(layer: Layer, at: number, length: number): { enter: boolean; exit: boolean; needed: boolean } {
  const motion = motionOf(layer)
  const { start, end } = shownSpan(motion, length)
  const earlier = motion.cut?.before ?? 0
  const later = motion.cut?.after ?? 0
  const enter = motion.enter ? Math.min(motion.enter.seconds, end - start + (motion.cut?.enterOver ? earlier + later : 0)) : 0
  const exit = motion.exit ? Math.min(motion.exit.seconds, end - start + (motion.cut?.exitOver ? earlier + later : 0)) : 0
  const over = {
    enter: at - start + (motion.cut?.enterOver ? earlier : 0) < enter - 0.001,
    exit: end - at + (motion.cut?.exitOver ? later : 0) < exit - 0.001,
  }
  return { ...over, needed: over.enter || over.exit || !!motion.loop || !!motion.travel || isClip(layer) }
}

// The part of a thing that shows before a cut `at` seconds into its scene, or null for none.
function before(layer: Layer, at: number, length: number): Layer | null {
  const motion = motionOf(layer)
  const { start, end } = shownSpan(motion, length)
  if (start >= at - 0.05) return null
  if (end <= at + 0.05) return withMotion(layer, { end: end >= at ? null : end })
  // It goes on after the cut, so it neither leaves here nor starts its long moves over there.
  const over = cutOver(layer, at, length)
  const enterOver = over.enter || motion.cut?.enterOver
  const cut = { before: motion.cut?.before ?? 0, after: end - at + (motion.cut?.after ?? 0), ...(enterOver ? { enterOver: true as const } : {}), ...(over.exit ? { exitOver: true as const } : {}) }
  const cutLayer = withMotion(layer, { end: null, exit: over.exit ? motion.exit : null, cut: over.needed || enterOver ? cut : null })
  if (!isClip(cutLayer) || cutLayer.clip.again) return cutLayer
  const { clip } = cutLayer
  const played = (at - start) * clip.speed
  return played < clipPart(clip) - 0.01 ? { ...cutLayer, clip: { ...clip, length: Math.max(MIN_CLIP_SECONDS, played) } } : cutLayer
}

// The part that shows after it.
function after(layer: Layer, at: number, length: number): Layer | null {
  const motion = motionOf(layer)
  const { start, end } = shownSpan(motion, length)
  if (end <= at + 0.05) return null
  const until = motion.end === null ? null : end - at
  if (start >= at - 0.05) return withMotion(layer, { start: Math.max(0, start - at), end: until })
  const over = cutOver(layer, at, length)
  const exitOver = over.exit || motion.cut?.exitOver
  const cut = { before: at - start + (motion.cut?.before ?? 0), after: motion.cut?.after ?? 0, ...(over.enter ? { enterOver: true as const } : {}), ...(exitOver ? { exitOver: true as const } : {}) }
  const change: Partial<LayerMotion> = { start: 0, end: until, enter: over.enter ? motion.enter : null, cut: over.needed || exitOver ? cut : null }
  const cutLayer = withMotion(layer, change)
  if (!isClip(cutLayer) || cutLayer.clip.again) return cutLayer
  const { clip } = cutLayer
  const played = (at - start) * clip.speed
  const most = Math.max(0, clipPart(clip) - MIN_CLIP_SECONDS)
  // A clip that had already ended keeps its last moment, without its sound starting again.
  const ended = played >= clipPart(clip) - 0.01
  const skipped = Math.min(played, most)
  return { ...cutLayer, clip: { ...clip, from: clip.from + skipped, length: clip.length === null ? null : clip.length - skipped, ...(ended ? { volume: 0 } : {}) } }
}

// Cuts the scene being worked on in two, `at` seconds into it, and goes to the second one. The
// video plays exactly as before; now each part can be changed or deleted on its own.
export function cutScene(doc: EditorDocument, at: number): EditorDocument {
  const index = pageIndex(doc)
  const pages = allPages(doc)
  const page = pages[index]
  const scene = sceneOf(doc.video, page.id)
  const moment = tenth(at)
  if (moment < MIN_SCENE_SECONDS || tenth(scene.seconds - moment) < MIN_SCENE_SECONDS) return doc
  const kept = (part: (layer: Layer, at: number, length: number) => Layer | null, layers: Layer[]) => layers.flatMap((layer) => part(layer, moment, scene.seconds) ?? [])
  const first: DesignPage = { ...page, layers: kept(before, page.layers) }
  const second: DesignPage = { ...page, id: createId('page'), layers: copyPageLayers(kept(after, page.layers)), activeLayerId: '' }
  if (!first.layers.some((l) => l.id === first.activeLayerId)) first.activeLayerId = ''
  const next = [...pages]
  next.splice(index, 1, first, second)
  // Both parts have a scene of their own, so the length of the first isn't also the second's.
  const cut = replacePages(doc, next, index + 1)
  return withScene(withScene(cut, first.id, { seconds: moment }), second.id, { seconds: tenth(scene.seconds - moment), change: null })
}

// The same scene change before every scene.
export function changeEverywhere(doc: EditorDocument, change: SceneChange | null): EditorDocument {
  return allPages(doc)
    .slice(1)
    .reduce<EditorDocument>((next, page) => withScene(next, page.id, { change }), doc)
}

// A photo or a video clip picked to become a scene.
export interface SceneMedia {
  name: string
  canvas: HTMLCanvasElement
  // Set for a video file.
  video?: { data: Blob; duration: number; sound: boolean }
}

const PHOTO_SECONDS = 4
// Photos in a row take turns with these, so the slideshow doesn't look the same all along.
const PHOTO_MOVES: LoopKind[] = ['zoom', 'panleft', 'zoomout', 'panright']

// A photo or clip as a thing on the page: `cover` fills the page with it, else it fits inside.
export function mediaLayer(media: SceneMedia, page: { width: number; height: number }, cover: boolean): PixelLayer {
  const { canvas, video } = media
  const fit = cover ? Math.max(page.width / canvas.width, page.height / canvas.height) : Math.min(1, (page.width * 0.8) / canvas.width, (page.height * 0.8) / canvas.height)
  const box = { cx: page.width / 2, cy: page.height / 2, width: canvas.width * fit, height: canvas.height * fit, rotation: 0 }
  return { ...layerFromCanvas(media.name, canvas, Math.round(box.cx - canvas.width / 2), Math.round(box.cy - canvas.height / 2)), box, ...(video ? { clip: newClip(video.data, video.duration, video.sound) } : {}) }
}

// How much of a photo or clip may be cut off by filling the page. A tall phone video on a wide page
// would lose most of it, so then all of it shows, with the page color beside it.
const MOST_CUT = 0.45

function sceneLayer(media: SceneMedia, page: { width: number; height: number }): PixelLayer {
  const { width, height } = media.canvas
  const shape = width / height / (page.width / page.height)
  if (1 - Math.min(shape, 1 / shape) <= MOST_CUT) return mediaLayer(media, page, true)
  const layer = mediaLayer(media, page, true)
  const fit = Math.min(page.width / width, page.height / height)
  return { ...layer, box: { ...layer.box!, width: width * fit, height: height * fit } }
}

// Whether a design has been worked on as a video: scenes, sounds, moves, clips or characters.
export function isVideo(doc: EditorDocument): boolean {
  return !!doc.video || allPages(doc).some((page) => page.layers.some((l) => !!l.motion || (l.kind === 'raster' && (!!l.clip || !!l.character))))
}

// New scenes after the one being worked on, going to the first of them. When that one is still empty
// they take its place, so a video never starts with a blank moment nobody asked for.
export function addScenes(doc: EditorDocument, added: { page: DesignPage; scene: Scene }[]): EditorDocument {
  if (!added.length) return doc
  const empty = doc.layers.every((l) => l.kind === 'raster' && !isClip(l) && isBlank(l.canvas))
  const at = pageIndex(doc)
  // The scenes are set while the pages still have these names (a page left alone gets another).
  const next = added.reduce<EditorDocument>((d, { page, scene }) => withScene(d, page.id, scene), insertPages(doc, added.map(({ page }) => page)))
  return empty ? goToPage(removePage(goToPage(next, at)), at) : next
}

// Photos and clips, each as a scene of its own filling the page, in order: photos move slowly,
// clips play to their end, and each scene melts into the next. An empty scene being worked
// on is used for the first one.
export function scenesFromMedia(doc: EditorDocument, media: SceneMedia[]): EditorDocument {
  if (!media.length) return doc
  const size = { width: doc.width, height: doc.height }
  let photos = 0
  const scenes = media.map((m): { layers: Layer[]; scene: Scene } => {
    const layer = sceneLayer(m, size)
    if (isClip(layer)) return { layers: [layer], scene: { seconds: Math.max(MIN_SCENE_SECONDS, sceneForClip(layer)), change: { kind: 'fade', seconds: 0.5 } } }
    return { layers: [withMotion(layer, { loop: { kind: PHOTO_MOVES[photos++ % PHOTO_MOVES.length], seconds: PHOTO_SECONDS } })], scene: { seconds: PHOTO_SECONDS, change: { kind: 'fade', seconds: 0.8 } } }
  })
  return addScenes(doc, scenes.map(({ layers, scene }) => ({ page: { id: createId('page'), width: size.width, height: size.height, background: '#000000', pageGradient: null, layers, activeLayerId: layers[0].id }, scene })))
}
