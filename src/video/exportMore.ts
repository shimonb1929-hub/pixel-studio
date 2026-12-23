import { createCanvas, getContext2d } from '../editor/document.ts'
import { gifMaker, type GifFrame } from '../editor/gif.ts'
import type { EditorDocument } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { videoSound } from './audio.ts'
import { loadCaptionFonts } from './captions.ts'
import { clipsReady, closeClips } from './clipFrames.ts'
import { VideoExportError } from './exportVideo.ts'
import { captionLinesOf, drawVideoFrame, videoSize } from './frame.ts'
import { timeline, videoLength } from './motion.ts'
import { wavOf } from './voiceChange.ts'

// The other files a video can be downloaded as: a moving GIF, only its sound, or one moment as a
// picture. All made in the browser, like the video itself.

export const GIF_SIDES = [320, 480, 720] as const
// Frames each second: smooth enough, and small enough to send.
export const GIF_RATE = 12.5
// A GIF of a longer video than this gets very big.
export const LONG_GIF = 20

interface Making {
  onProgress?: (done: number) => void
  signal?: AbortSignal
}

// Draws moments of the video on one canvas, on white as videos have no see-through.
async function momentDrawer(doc: EditorDocument, maxSide: number) {
  const { width, height } = videoSize(doc, maxSide)
  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  ctx.imageSmoothingQuality = 'high'
  const scenes = timeline(doc)
  if (doc.video?.captions) await loadCaptionFonts(doc.video.captions, captionLinesOf(doc))
  return {
    canvas,
    draw: async (time: number) => {
      await clipsReady('file', doc, time, scenes)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      drawVideoFrame(ctx, doc, time, scenes, 'file')
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'source-over'
    },
    pixels: (): GifFrame => ({ width, height, data: ctx.getImageData(0, 0, width, height).data }),
  }
}

const rest = () => new Promise<void>((done) => setTimeout(done, 0))

export async function exportGif(doc: EditorDocument, { maxSide, loop, onProgress, signal }: Making & { maxSide: number; loop: boolean }): Promise<Blob> {
  const length = videoLength(doc)
  const frames = Math.max(1, Math.round(length * GIF_RATE))
  try {
    const { draw, pixels } = await momentDrawer(doc, maxSide)
    const stopped = () => {
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError')
    }
    // Its colors come from moments spread over the whole video.
    const looks = Math.min(24, frames)
    const samples: GifFrame[] = []
    for (let i = 0; i < looks; i++) {
      stopped()
      await draw(((i + 0.5) / looks) * length)
      samples.push(pixels())
    }
    const gif = gifMaker(samples, loop)
    samples.length = 0
    for (let i = 0; i < frames; i++) {
      stopped()
      await draw(i / GIF_RATE)
      gif.add(pixels(), 100 / GIF_RATE)
      onProgress?.((i + 1) / frames)
      // The page keeps answering while it works.
      await rest()
    }
    return new Blob([gif.finish() as BlobPart], { type: 'image/gif' })
  } finally {
    closeClips('file')
  }
}

export async function exportMoment(doc: EditorDocument, time: number, maxSide: number): Promise<Blob> {
  try {
    const { canvas, draw } = await momentDrawer(doc, maxSide)
    await draw(time)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
    if (!blob) throw new VideoExportError(t('The picture couldn’t be made. Please try again.'))
    return blob
  } finally {
    closeClips('file')
  }
}

// The whole video's sound: an M4A, which plays everywhere, or a WAV where the browser can't make one.
export async function exportSound(doc: EditorDocument): Promise<{ blob: Blob; extension: 'm4a' | 'wav' }> {
  const mix = await videoSound(doc)
  if (!mix) throw new VideoExportError(t('This video has no sound yet. Add music or a voice under Sound and words.'))
  const mb = await import('mediabunny')
  const codec = await mb.getFirstEncodableAudioCodec(['aac'], { numberOfChannels: mix.numberOfChannels, sampleRate: mix.sampleRate })
  if (!codec) return { blob: wavOf(mix), extension: 'wav' }
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
  const source = new mb.AudioBufferSource({ codec, quality: mb.QUALITY_HIGH })
  output.addAudioTrack(source)
  await output.start()
  await source.add(mix)
  source.close()
  await output.finalize()
  if (!target.buffer) throw new VideoExportError(t('The sound couldn’t be made. Please try again.'))
  return { blob: new Blob([target.buffer], { type: 'audio/mp4' }), extension: 'm4a' }
}
