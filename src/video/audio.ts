import type { EditorDocument } from '../editor/types.ts'
import { videoLength } from './motion.ts'
import { faceTrack, lipTrack } from './lips.ts'
import type { Sound } from './types.ts'

// The sound of a video: music and voices, put together into one track for playing and for the
// video file. All of it is worked out in the browser.

export const SAMPLE_RATE = 48000

// Each file is read once.
const decoded = new WeakMap<Blob, Promise<AudioBuffer>>()

export function decodeSound(data: Blob): Promise<AudioBuffer> {
  let promise = decoded.get(data)
  if (!promise) {
    promise = data.arrayBuffer().then((bytes) => new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(bytes))
    decoded.set(data, promise)
    promise.catch(() => decoded.delete(data))
  }
  return promise
}

// The part of the file that plays, in seconds.
export function playedLength(sound: Sound): number {
  const rest = Math.max(0, sound.duration - sound.from)
  return sound.length === null ? rest : Math.min(rest, sound.length)
}

export function soundEnd(sound: Sound): number {
  return sound.start + playedLength(sound)
}

// When voices speak in the video, for making music quieter then.
export function voiceSpans(sounds: Sound[]): { start: number; end: number }[] {
  return sounds.filter((s) => s.kind === 'voice').map((s) => ({ start: s.start, end: soundEnd(s) }))
}

// How loud quieter music gets while a voice speaks.
const QUIETER = 0.3
const QUIETER_RAMP = 0.3

// All the sounds mixed together for `length` seconds, or null when there are none.
export async function mixSound(sounds: Sound[], length: number, sampleRate = SAMPLE_RATE): Promise<AudioBuffer | null> {
  const playing = sounds.filter((s) => s.volume > 0 && s.start < length && playedLength(s) > 0)
  if (!playing.length || length <= 0) return null
  const buffers = await Promise.all(playing.map((s) => decodeSound(s.data)))
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * sampleRate)), sampleRate)
  const voices = voiceSpans(sounds)
  playing.forEach((sound, i) => {
    const source = ctx.createBufferSource()
    source.buffer = buffers[i]
    const gain = ctx.createGain()
    const played = playedLength(sound)
    const start = sound.start
    const end = start + played
    const v = sound.volume
    // Comes up and goes down softly.
    gain.gain.setValueAtTime(sound.fadeIn > 0 ? 0 : v, start)
    if (sound.fadeIn > 0) gain.gain.linearRampToValueAtTime(v, start + Math.min(sound.fadeIn, played / 2))
    if (sound.kind === 'music' && sound.quieter) {
      for (const voice of voices) {
        const from = Math.max(start, voice.start - QUIETER_RAMP)
        const to = Math.min(end, voice.end + QUIETER_RAMP)
        if (to <= from) continue
        gain.gain.setValueAtTime(v, from)
        gain.gain.linearRampToValueAtTime(v * QUIETER, Math.min(to, from + QUIETER_RAMP))
        gain.gain.setValueAtTime(v * QUIETER, Math.max(from + QUIETER_RAMP, to - QUIETER_RAMP))
        gain.gain.linearRampToValueAtTime(v, to)
      }
    }
    if (sound.fadeOut > 0) {
      gain.gain.setValueAtTime(v, Math.max(start, end - Math.min(sound.fadeOut, played / 2)))
      gain.gain.linearRampToValueAtTime(0, end)
    }
    source.connect(gain).connect(ctx.destination)
    source.start(start, sound.from, played)
  })
  return ctx.startRendering()
}

// The whole video's sound, kept until the sounds or the video's length change.
let kept: { sounds: Sound[] | undefined; length: number; mix: Promise<AudioBuffer | null> } | null = null

export function videoSound(doc: EditorDocument): Promise<AudioBuffer | null> {
  const length = videoLength(doc)
  const sounds = doc.video?.sounds
  if (kept && kept.sounds === sounds && kept.length === length) return kept.mix
  const mix = sounds?.length ? mixSound(sounds, length) : Promise.resolve(null)
  kept = { sounds, length, mix }
  return mix
}

// Plays the video's sound from a moment, in step with the picture. `stop` ends it.
export function playSound(mix: AudioBuffer, from: number): { stop: () => void; context: AudioContext } {
  const context = new AudioContext()
  const source = context.createBufferSource()
  source.buffer = mix
  source.connect(context.destination)
  if (from < mix.duration) source.start(0, from)
  return {
    context,
    stop: () => {
      try {
        source.stop()
      } catch {
        // Already ended.
      }
      void context.close()
    },
  }
}

// A sound file, made ready to add: how long it is, read from the file itself.
export async function soundFromFile(data: Blob, name: string, kind: Sound['kind'], id: string, start = 0): Promise<Sound> {
  const buffer = await decodeSound(data)
  const moves = kind === 'voice' ? await voiceMoves(data) : null
  return { id, name, kind, data, duration: buffer.duration, start, from: 0, length: null, volume: kind === 'music' ? 0.7 : 1, fadeIn: kind === 'music' ? 1 : 0, fadeOut: kind === 'music' ? 2 : 0, ...(kind === 'music' ? { quieter: true } : {}), ...(moves ?? {}) }
}

// The voice as plain numbers at 16,000 a second, one channel, which is what speech listening needs.
export async function voiceSamples(data: Blob): Promise<Float32Array> {
  const buffer = await decodeSound(data)
  const rate = 16000
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(buffer.duration * rate)), rate)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.start()
  const rendered = await ctx.startRendering()
  return rendered.getChannelData(0)
}

// How a talking character's mouth and face move with a voice.
export async function voiceMoves(data: Blob): Promise<{ lips: string; face: string }> {
  const samples = await voiceSamples(data)
  return { lips: lipTrack(samples, 16000), face: faceTrack(samples, 16000) }
}
