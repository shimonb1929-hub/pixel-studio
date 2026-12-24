import type { EditorDocument } from '../editor/types.ts'
import { videoLength } from './motion.ts'
import { faceTrack, lipTrack } from './lips.ts'
import { clipSoundBuffer } from './clipFrames.ts'
import { clipData, clipPart, clipSounds, type ClipSound } from './clips.ts'
import { playedLength, soundLength, soundMoment } from './soundTimes.ts'
import { stretchSound, wavOf } from './voiceChange.ts'
import type { Sound, VideoClip } from './types.ts'

// The sound of a video: music and voices, put together into one track for playing and for the
// video file. All of it is worked out in the browser.

export { playedLength, soundEnd, soundLength, soundMoment } from './soundTimes.ts'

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

// When voices are heard in a video of `total` seconds, for making music quieter then. Voices that
// follow closely on each other, or speak together, are one stretch, so the music doesn't jump up
// between them.
export function voiceSpans(sounds: Sound[], total = Infinity): { start: number; end: number }[] {
  const spans = sounds
    .filter((s) => s.kind === 'voice' && s.volume > 0)
    .map((s) => ({ start: s.start, end: s.start + soundLength(s, total) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start)
  const joined: { start: number; end: number }[] = []
  for (const span of spans) {
    const last = joined.at(-1)
    if (last && span.start - last.end <= QUIETER_RAMP * 2) last.end = Math.max(last.end, span.end)
    else joined.push(span)
  }
  return joined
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

// Whether `next` plays on exactly where `first` stops, as when a sound was cut in two and neither piece
// was changed: then there is no dip between them.
function goesOn(first: Sound, next: Sound, total: number): boolean {
  if (first.data !== next.data || first.volume !== next.volume || !first.again !== !next.again || first.fadeOut > 0 || next.fadeIn > 0) return false
  const length = soundLength(first, total)
  if (Math.abs(first.start + length - next.start) > 0.002) return false
  if (!first.again) return Math.abs(first.from + length - next.from) < 0.002
  const part = playedLength(first)
  if (first.from !== next.from || Math.abs(part - playedLength(next)) > 1e-6) return false
  const off = Math.abs(soundMoment(first, length) - soundMoment(next, 0))
  return Math.min(off, part - off) < 0.002
}

// All the sounds mixed together for `length` seconds, those of video clips too, or null when there
// are none.
export async function mixSound(sounds: Sound[], length: number, sampleRate = SAMPLE_RATE, clips: ClipSound[] = []): Promise<AudioBuffer | null> {
  const playing = sounds.filter((s) => s.volume > 0 && s.start < length && soundLength(s, length) > 0)
  if (length <= 0 || (!playing.length && !clips.length)) return null
  const buffers = await Promise.all(playing.map((s) => decodeSound(s.data)))
  const clipBuffers = await Promise.all(clips.map((c) => clipBuffer(c.clip)))
  if (!playing.length && !clipBuffers.some(Boolean)) return null
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * sampleRate)), sampleRate)
  const voices = voiceSpans(sounds, length)
  playing.forEach((sound, i) => {
    const source = ctx.createBufferSource()
    source.buffer = buffers[i]
    const gain = ctx.createGain()
    const start = sound.start
    // Longer music goes down softly at the end of the video, not after it.
    const end = Math.min(start + soundLength(sound, length), length)
    const played = end - start
    const v = sound.volume
    const cutStart = (sound.from > 0 || !!sound.skip) && !playing.some((s) => s !== sound && goesOn(s, sound, length))
    const cutEnd = (sound.length !== null || !!sound.again) && !playing.some((s) => s !== sound && goesOn(sound, s, length))
    const up = Math.min(Math.max(sound.fadeIn, cutStart ? SOFT / 2 : 0), played / 2)
    const down = Math.min(Math.max(sound.fadeOut, cutEnd ? SOFT / 2 : 0), played / 2)
    // Comes up and goes down softly.
    gain.gain.setValueAtTime(up > 0 ? 0 : v, start)
    if (up > 0) gain.gain.linearRampToValueAtTime(v, start + up)
    // Quieter under a voice is worked out apart from that, so it holds while the music comes up or goes down.
    const duck = ctx.createGain()
    if (sound.kind === 'music' && sound.quieter) {
      for (const voice of voices) {
        const from = Math.max(0, voice.start - QUIETER_RAMP)
        if (from >= end || voice.end + QUIETER_RAMP <= start) continue
        duck.gain.setValueAtTime(1, from)
        duck.gain.linearRampToValueAtTime(QUIETER, Math.max(voice.start, 0.001))
        duck.gain.setValueAtTime(QUIETER, voice.end)
        duck.gain.linearRampToValueAtTime(1, voice.end + QUIETER_RAMP)
      }
    }
    if (down > 0) {
      gain.gain.setValueAtTime(v, Math.max(start, end - down))
      gain.gain.linearRampToValueAtTime(0, end)
    }
    source.connect(gain).connect(duck).connect(ctx.destination)
    if (sound.again) {
      source.loop = true
      source.loopStart = sound.from
      source.loopEnd = sound.from + playedLength(sound)
      source.start(start, soundMoment(sound, 0))
      source.stop(end)
    } else source.start(start, sound.from, played)
  })
  clips.forEach(({ clip, start, seconds, skip, joinStart, joinEnd }, i) => {
    const buffer = clipBuffers[i]
    if (!buffer) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = !!clip.again
    const gain = ctx.createGain()
    const soft = Math.min(SOFT, seconds / 4)
    gain.gain.setValueAtTime(joinStart ? clip.volume : 0, start)
    if (!joinStart) gain.gain.linearRampToValueAtTime(clip.volume, start + soft)
    if (!joinEnd) {
      gain.gain.setValueAtTime(clip.volume, start + seconds - soft)
      gain.gain.linearRampToValueAtTime(0, start + seconds)
    }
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
  const made = { sounds, clips: clipKey, length, mix }
  kept = made
  // One that failed is tried again the next time.
  mix.catch(() => {
    if (kept === made) kept = null
  })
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
