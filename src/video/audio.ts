import type { EditorDocument } from '../editor/types.ts'
import { videoLength } from './motion.ts'
import { faceTrack, lipTrack } from './lips.ts'
import { clipSoundBuffer } from './clipFrames.ts'
import { clipData, clipPart, clipSounds, type ClipSound } from './clips.ts'
import { stretchSound, wavOf } from './voiceChange.ts'
import type { Sound, VideoClip } from './types.ts'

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

// How long it sounds in a video of `total` seconds: music that plays again and again goes on to the
// end of the video, or to the moment set for it.
export function soundLength(sound: Sound, total: number): number {
  if (!sound.again) return playedLength(sound)
  return playedLength(sound) > 0 ? Math.max(0, (sound.until ?? total) - sound.start) : 0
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

// A clip's own sound, sped up or slowed down with its picture. Voices keep their pitch.
async function clipBuffer(clip: VideoClip): Promise<AudioBuffer | null> {
  const sound = await clipSoundBuffer(clipData(clip), clip.from, clipPart(clip)).catch((error: unknown) => {
    // One damaged sound shouldn't stop the whole video.
    console.warn('Clip sound not read', error)
    return null
  })
  if (!sound || clip.speed === 1) return sound
  // Both sides are changed as one, so they can't drift apart.
  const both = new Float32Array(sound.length)
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const side = sound.getChannelData(c)
    for (let i = 0; i < both.length; i++) both[i] += side[i] / sound.numberOfChannels
  }
  const samples = stretchSound(both, sound.sampleRate, 1 / clip.speed)
  const changed = new AudioBuffer({ length: Math.max(1, samples.length), numberOfChannels: 1, sampleRate: sound.sampleRate })
  changed.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  return changed
}

// The sound of a clip as a file of its own, just the part that plays. Null when it has none.
export async function soundOfClip(clip: VideoClip): Promise<Blob | null> {
  const buffer = await clipBuffer(clip)
  return buffer && wavOf(buffer)
}

// Clips, and sounds that were cut, start and stop this softly, so a cut never clicks.
const SOFT = 0.012

// All the sounds mixed together for `length` seconds, those of video clips too, or null when there
// are none.
export async function mixSound(sounds: Sound[], length: number, sampleRate = SAMPLE_RATE, clips: ClipSound[] = []): Promise<AudioBuffer | null> {
  const playing = sounds.filter((s) => s.volume > 0 && s.start < length && soundLength(s, length) > 0)
  if (length <= 0 || (!playing.length && !clips.length)) return null
  const buffers = await Promise.all(playing.map((s) => decodeSound(s.data)))
  const clipBuffers = await Promise.all(clips.map((c) => clipBuffer(c.clip)))
  if (!playing.length && !clipBuffers.some(Boolean)) return null
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * sampleRate)), sampleRate)
  const voices = voiceSpans(sounds)
  playing.forEach((sound, i) => {
    const source = ctx.createBufferSource()
    source.buffer = buffers[i]
    const gain = ctx.createGain()
    const start = sound.start
    // Longer music goes down softly at the end of the video, not after it.
    const end = Math.min(start + soundLength(sound, length), length)
    const played = end - start
    const v = sound.volume
    const cutStart = sound.from > 0 || !!sound.skip
    const cutEnd = sound.length !== null || !!sound.again
    const up = Math.min(Math.max(sound.fadeIn, cutStart ? SOFT / 2 : 0), played / 2)
    const down = Math.min(Math.max(sound.fadeOut, cutEnd ? SOFT / 2 : 0), played / 2)
    // Comes up and goes down softly.
    gain.gain.setValueAtTime(up > 0 ? 0 : v, start)
    if (up > 0) gain.gain.linearRampToValueAtTime(v, start + up)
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
    if (down > 0) {
      gain.gain.setValueAtTime(v, Math.max(start, end - down))
      gain.gain.linearRampToValueAtTime(0, end)
    }
    source.connect(gain).connect(ctx.destination)
    if (sound.again) {
      source.loop = true
      source.loopStart = sound.from
      source.loopEnd = sound.from + playedLength(sound)
      source.start(start, sound.from + (sound.skip ?? 0))
      source.stop(end)
    } else source.start(start, sound.from, played)
  })
  clips.forEach(({ clip, start, seconds, skip }, i) => {
    const buffer = clipBuffers[i]
    if (!buffer) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = !!clip.again
    const gain = ctx.createGain()
    const soft = Math.min(SOFT, seconds / 4)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(clip.volume, start + soft)
    gain.gain.setValueAtTime(clip.volume, start + seconds - soft)
    gain.gain.linearRampToValueAtTime(0, start + seconds)
    source.connect(gain).connect(ctx.destination)
    source.start(start, skip / clip.speed)
    source.stop(start + seconds)
  })
  return ctx.startRendering()
}

// The whole video's sound, kept until the sounds or the video's length change.
let kept: { sounds: Sound[] | undefined; clips: string; length: number; mix: Promise<AudioBuffer | null> } | null = null

export function videoSound(doc: EditorDocument): Promise<AudioBuffer | null> {
  const length = videoLength(doc)
  const sounds = doc.video?.sounds
  const clips = clipSounds(doc)
  const clipKey = JSON.stringify(clips)
  if (kept && kept.sounds === sounds && kept.clips === clipKey && kept.length === length) return kept.mix
  const mix = sounds?.length || clips.length ? mixSound(sounds ?? [], length, SAMPLE_RATE, clips) : Promise.resolve(null)
  kept = { sounds, clips: clipKey, length, mix }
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
