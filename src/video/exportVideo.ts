import { createCanvas, getContext2d } from '../editor/document.ts'
import type { EditorDocument } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { clipsReady, closeClips } from './clipFrames.ts'
import { captionLinesOf, drawVideoFrame, videoSize } from './frame.ts'
import { videoSound } from './audio.ts'
import { loadCaptionFonts } from './captions.ts'
import { DEFAULT_FRAME_RATE, timeline, videoLength } from './motion.ts'

// Making the video file, all inside the browser: each frame is drawn and handed to the browser's
// own video maker (WebCodecs), and mediabunny puts the frames into an MP4 file. Nothing is sent
// anywhere, so it works offline and behind filters like NetFree, with no watermark and no limit.

export interface VideoExportOptions {
  // The long side of the video, in pixels.
  maxSide: number
  frameRate: number
  onProgress?: (done: number) => void
  signal?: AbortSignal
}

export interface MadeVideo {
  blob: Blob
  extension: 'mp4' | 'webm'
}

export class VideoExportError extends Error {}

export const VIDEO_SIZES = [
  { id: 'phone', side: 720 },
  { id: 'hd', side: 1280 },
  { id: 'fullhd', side: 1920 },
  { id: 'big', side: 3840 },
] as const

export function canMakeVideo(): boolean {
  return typeof window !== 'undefined' && 'VideoEncoder' in window
}

export async function exportVideo(doc: EditorDocument, options: VideoExportOptions): Promise<MadeVideo> {
  if (!canMakeVideo()) throw new VideoExportError(t('This browser can’t make videos. Try Chrome, Edge or a newer Safari or Firefox.'))
  const mb = await import('mediabunny')
  const { width, height } = videoSize(doc, options.maxSide)
  const frameRate = options.frameRate || DEFAULT_FRAME_RATE
  const length = videoLength(doc)
  const frames = Math.max(1, Math.round(length * frameRate))

  // MP4 with H.264 plays everywhere (phones, WhatsApp, YouTube); WebM is the fallback.
  let codec = await mb.getFirstEncodableVideoCodec(['avc'], { width, height })
  let mp4 = true
  if (!codec) {
    codec = await mb.getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], { width, height })
    mp4 = false
  }
  if (!codec) throw new VideoExportError(t('This browser can’t make a video this big. Try a smaller size.'))

  const canvas = createCanvas(width, height)
  const ctx = getContext2d(canvas)
  ctx.imageSmoothingQuality = 'high'
  const target = new mb.BufferTarget()
  const output = new mb.Output({ format: mp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target })
  const source = new mb.CanvasSource(canvas, { codec, quality: mb.QUALITY_HIGH, keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate })
  // The sound: AAC in MP4 where the browser can make it, else Opus (which newer players all play).
  const mix = await videoSound(doc)
  let audio: InstanceType<typeof mb.AudioBufferSource> | null = null
  if (mix) {
    const audioCodec = await mb.getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus', 'vorbis'], { numberOfChannels: 2, sampleRate: mix.sampleRate })
    if (audioCodec) {
      audio = new mb.AudioBufferSource({ codec: audioCodec, quality: mb.QUALITY_HIGH })
      output.addAudioTrack(audio)
    }
  }
  if (doc.video?.captions) await loadCaptionFonts(doc.video.captions, captionLinesOf(doc))
  await output.start()
  if (audio && mix) {
    await audio.add(mix)
    audio.close()
  }
  const scenes = timeline(doc)
  try {
    for (let i = 0; i < frames; i++) {
      if (options.signal?.aborted) {
        await output.cancel()
        throw new DOMException('Stopped', 'AbortError')
      }
      const time = i / frameRate
      // A white page under everything, as videos have no see-through.
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      await clipsReady('file', doc, time, scenes)
      drawVideoFrame(ctx, doc, time, scenes, 'file')
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'source-over'
      await source.add(time, 1 / frameRate)
      options.onProgress?.((i + 1) / frames)
    }
    source.close()
    await output.finalize()
  } catch (error) {
    if (output.state !== 'canceled' && output.state !== 'finalized') await output.cancel().catch(() => {})
    throw error
  } finally {
    closeClips('file')
  }
  const buffer = target.buffer
  if (!buffer) throw new VideoExportError(t('The video couldn’t be made. Please try again.'))
  return { blob: new Blob([buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), extension: mp4 ? 'mp4' : 'webm' }
}
