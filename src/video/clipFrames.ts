import type { AudioBufferSink, CanvasSink, WrappedCanvas } from 'mediabunny'
import { createCanvas, getContext2d } from '../editor/document.ts'
import { markPixelsChanged } from '../editor/pixelVersion.ts'
import { neverSharp } from '../editor/sharp.ts'
import type { DesignPage, EditorDocument } from '../editor/types.ts'
import { wholePhoto } from '../editor/wholePhoto.ts'
import { t } from '../i18n/i18n.ts'
import { clipData, clipMoment, insideScene, isClip, type ClipLayer } from './clips.ts'
import { changeInto, sceneAt, shownSpan, motionOf, timeline, type TimedScene } from './motion.ts'

// Reading video clips: the frames to draw, and the sound. All of it happens in the browser, straight
// from the file on the user's own computer.

// Clips are worked on at up to this many pixels on their long side, sharp enough for Full HD.
const MAX_CLIP_SIDE = 1920

async function openVideo(data: Blob) {
  const mb = await import('mediabunny')
  return { mb, input: new mb.Input({ source: new mb.BlobSource(data), formats: mb.ALL_FORMATS }) }
}

export interface ReadVideo {
  // Its first moment.
  picture: HTMLCanvasElement
  duration: number
  sound: boolean
}

// Opens a video file: how long it is, whether it has sound, and a picture of its start. Throws,
// in plain words, when this browser can't play it.
export async function readVideo(data: Blob): Promise<ReadVideo> {
  let opened: Awaited<ReturnType<typeof openVideo>> | null = null
  try {
    opened = await openVideo(data)
    const { mb, input } = opened
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('no picture')
    if (!(await track.canDecode())) throw new Error('unknown codec')
    const w = await track.getDisplayWidth()
    const h = await track.getDisplayHeight()
    const scale = Math.min(1, MAX_CLIP_SIDE / Math.max(w, h))
    const width = Math.max(1, Math.round(w * scale))
    const height = Math.max(1, Math.round(h * scale))
    const start = Math.max(0, await track.getFirstTimestamp())
    const duration = await track.computeDuration()
    const frame = await new mb.CanvasSink(track, { width, height, fit: 'fill' }).getCanvas(start)
    if (!frame || !(duration > 0)) throw new Error('empty')
    const picture = createCanvas(width, height)
    getContext2d(picture).drawImage(frame.canvas, 0, 0)
    const audio = await input.getPrimaryAudioTrack()
    return { picture, duration, sound: !!audio && (await audio.canDecode()) }
  } catch (error) {
    console.warn('Video file not read', error)
    throw new Error(t('This video can’t be played in this browser. Try an MP4 file, or open Pixel Studio in Chrome or Edge.'), { cause: error })
  } finally {
    opened?.input.dispose()
  }
}

// Follows one clip on one screen (the small preview, the big player, the file being made), keeping
// the frame that shows now and the one after it.
interface Reader {
  data: Blob
  width: number
  height: number
  // Null when the file can't be read.
  sink: Promise<CanvasSink | null>
  close: () => void
  frames: AsyncGenerator<WrappedCanvas, void, unknown> | null
  now: WrappedCanvas | null
  next: WrappedCanvas | null
  wanted: number
  working: Promise<void> | null
  // The moment of the frame drawn on `canvas`, or null before the first one.
  drawn: number | null
  canvas: HTMLCanvasElement
  // The layer last asked for with this frame on it, so an unchanged frame is the same layer.
  shown: { from: ClipLayer; layer: ClipLayer; drawn: number } | null
}

const MAX_READERS = 12
const readers = new Map<string, Reader>()

function closeReader(key: string) {
  const reader = readers.get(key)
  if (!reader) return
  readers.delete(key)
  void reader.frames?.return()
  reader.close()
}

// Lets go of the clips one screen was playing.
export function closeClips(screen: string): void {
  for (const key of [...readers.keys()]) if (key.startsWith(`${screen}:`)) closeReader(key)
}

function readerFor(screen: string, layer: ClipLayer): Reader {
  const key = `${screen}:${layer.id}`
  const whole = wholePhoto(layer)?.canvas ?? layer.canvas
  const kept = readers.get(key)
  const data = clipData(layer.clip)
  if (kept && kept.data === data && kept.width === whole.width && kept.height === whole.height) {
    // The ones used last stay the longest.
    readers.delete(key)
    readers.set(key, kept)
    return kept
  }
  closeReader(key)
  while (readers.size >= MAX_READERS) closeReader(readers.keys().next().value!)
  const canvas = createCanvas(1, 1)
  neverSharp(canvas)
  const opening = openVideo(data)
  const reader: Reader = {
    data,
    width: whole.width,
    height: whole.height,
    sink: opening
      .then(async ({ mb, input }) => {
        const track = await input.getPrimaryVideoTrack()
        return track ? new mb.CanvasSink(track, { width: whole.width, height: whole.height, fit: 'fill', poolSize: 4 }) : null
      })
      .catch((error: unknown) => {
        console.warn('Video clip not read', error)
        return null
      }),
    close: () => void opening.then(({ input }) => input.dispose()).catch(() => {}),
    frames: null,
    now: null,
    next: null,
    wanted: 0,
    working: null,
    drawn: null,
    canvas,
    shown: null,
  }
  readers.set(key, reader)
  return reader
}

// Past this many seconds ahead it's quicker to jump than to read every frame on the way.
const JUMP = 2
const HAIR = 1e-4

async function step(reader: Reader): Promise<WrappedCanvas | null> {
  const { value } = (await reader.frames?.next()) ?? {}
  return value ?? null
}

async function follow(reader: Reader): Promise<void> {
  const sink = await reader.sink
  if (!sink) return done(reader)
  for (;;) {
    const at = reader.wanted
    const ahead = reader.next && at >= reader.next.timestamp - HAIR
    if (!reader.frames || !reader.now || at < reader.now.timestamp - HAIR || (ahead && at > reader.next!.timestamp + JUMP)) {
      await reader.frames?.return()
      reader.frames = sink.canvases(at)
      reader.now = await step(reader)
      reader.next = await step(reader)
    }
    while (reader.next && reader.next.timestamp <= at + HAIR) {
      reader.now = reader.next
      reader.next = await step(reader)
    }
    if (reader.wanted === at) return done(reader)
  }
}

// Said in the same breath as the last look at `wanted`, so an ask made a moment later is never taken
// for one that this reading still sees to.
function done(reader: Reader): void {
  reader.working = null
}

// Asks for a moment of the clip. While reading is still going on, the newest ask is the one kept.
function want(reader: Reader, at: number): Promise<void> {
  reader.wanted = at
  reader.working ??= follow(reader).catch((error: unknown) => {
    // Closed while reading, or a damaged spot in the file: the last good frame stays.
    if (reader.now) console.warn('Video frame not read', error)
    reader.frames = null
    done(reader)
  })
  return reader.working
}

function shownNow(reader: Reader, layer: ClipLayer): ClipLayer {
  const { now } = reader
  if (!now) return layer
  const kept = reader.shown
  if (kept && kept.from === layer && kept.drawn === now.timestamp) return kept.layer
  const { canvas } = reader
  const { width, height } = layer.canvas
  if (reader.drawn !== now.timestamp || kept?.from !== layer) {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    // A cropped clip shows the same part of every frame.
    const whole = wholePhoto(layer)
    getContext2d(canvas).drawImage(now.canvas, -(whole?.x ?? 0), -(whole?.y ?? 0))
    markPixelsChanged(canvas)
    reader.drawn = now.timestamp
  }
  const { whole: _, ...rest } = layer
  const shown: ClipLayer = { ...rest, canvas }
  reader.shown = { from: layer, layer: shown, drawn: now.timestamp }
  return shown
}

// The clip as it looks `shown` seconds after it came in. The frame is asked for now and may come a
// moment later; until then it shows the last one read (or its own picture).
export function clipAt(screen: string, layer: ClipLayer, shown: number): ClipLayer {
  const reader = readerFor(screen, layer)
  void want(reader, clipMoment(layer.clip, shown, layer.motion))
  return shownNow(reader, layer)
}

function clipsShowing(page: DesignPage, local: number, length: number): { layer: ClipLayer; shown: number }[] {
  return page.layers.flatMap((layer) => {
    if (!isClip(layer) || !layer.visible) return []
    const { start, end } = shownSpan(motionOf(layer), length)
    return local >= start - HAIR && local <= end + HAIR ? [{ layer, shown: insideScene(local, length) - start }] : []
  })
}

// Waits until every clip that shows at a moment of the video has its exact frame ready to draw.
export async function clipsReady(screen: string, doc: EditorDocument, time: number, scenes: TimedScene[] = timeline(doc)): Promise<void> {
  const at = sceneAt(scenes, time)
  if (!at) return
  const showing = clipsShowing(at.scene.page, at.local, at.scene.scene.seconds)
  const change = changeInto(at.scene)
  if (change && at.local < change.seconds) {
    const before = scenes[at.scene.index - 1]
    showing.push(...clipsShowing(before.page, before.scene.seconds, before.scene.seconds))
  }
  for (const { layer, shown } of showing) {
    const reader = readerFor(screen, layer)
    const moment = clipMoment(layer.clip, shown, layer.motion)
    // An ask that was already going may have been for another moment.
    do await want(reader, moment)
    while (reader.working)
  }
}

// ---- Sound ----

const soundsRead = new WeakMap<Blob, Map<string, Promise<AudioBuffer | null>>>()

async function readSound(data: Blob, from: number, seconds: number): Promise<AudioBuffer | null> {
  const { mb, input } = await openVideo(data)
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !(await track.canDecode())) return null
    const sink: AudioBufferSink = new mb.AudioBufferSink(track)
    let whole: AudioBuffer | null = null
    for await (const { buffer, timestamp } of sink.buffers(from, from + seconds)) {
      whole ??= new AudioBuffer({ length: Math.max(1, Math.ceil(seconds * buffer.sampleRate)), numberOfChannels: Math.min(2, buffer.numberOfChannels), sampleRate: buffer.sampleRate })
      const at = Math.round((timestamp - from) * buffer.sampleRate)
      if (at >= whole.length) break
      for (let c = 0; c < whole.numberOfChannels; c++) {
        const samples = buffer.getChannelData(c)
        whole.copyToChannel(at < 0 ? samples.subarray(-at) : samples, c, Math.max(0, at))
      }
    }
    return whole
  } finally {
    input.dispose()
  }
}

// The sound of a part of a video file. The parts asked for last are kept.
export function clipSoundBuffer(data: Blob, from: number, seconds: number): Promise<AudioBuffer | null> {
  let parts = soundsRead.get(data)
  if (!parts) soundsRead.set(data, (parts = new Map()))
  const key = `${from.toFixed(3)}:${seconds.toFixed(3)}`
  let sound = parts.get(key)
  if (!sound) {
    sound = readSound(data, from, seconds)
    sound.catch(() => parts.delete(key))
    if (parts.size >= 4) parts.delete(parts.keys().next().value!)
    parts.set(key, sound)
  }
  return sound
}
