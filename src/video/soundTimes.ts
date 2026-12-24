import type { Sound } from './types.ts'

// When a sound plays in the video, and which part of its file.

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

// The moment of its file a sound is at, `into` seconds after it started.
export function soundMoment(sound: Sound, into: number): number {
  const part = playedLength(sound)
  return sound.from + (sound.again && part > 0 ? ((sound.skip ?? 0) + into) % part : into)
}
