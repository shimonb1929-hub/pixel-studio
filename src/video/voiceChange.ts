import { t } from '../i18n/i18n.ts'
import { decodeSound } from './audio.ts'

// Changing how a voice sounds, right on the computer with nothing sent anywhere: higher or deeper
// without getting faster or slower, warmer or brighter, an echo, or a robot sound
// (pro: Pitch shift, Voice changer).

export interface VoiceLook {
  // Half-steps up or down, -12 to 12. The words keep their speed.
  pitch: number
  // Deep sound added or taken away, and bright sound, in decibels (-12 to 12).
  warmth: number
  brightness: number
  // 0 to 1.
  echo: number
  robot: number
}

export const PLAIN_VOICE: VoiceLook = { pitch: 0, warmth: 0, brightness: 0, echo: 0, robot: 0 }

export type VoicePreset = 'deeper' | 'older' | 'boy' | 'giant' | 'radio' | 'hall' | 'robot'
export const VOICE_PRESETS: VoicePreset[] = ['deeper', 'older', 'boy', 'giant', 'radio', 'hall', 'robot']

export const VOICE_PRESET_LOOKS: Record<VoicePreset, VoiceLook> = {
  deeper: { pitch: -4, warmth: 4, brightness: -1, echo: 0, robot: 0 },
  older: { pitch: -2, warmth: -2, brightness: -5, echo: 0.1, robot: 0 },
  boy: { pitch: 5, warmth: -3, brightness: 2, echo: 0, robot: 0 },
  giant: { pitch: -8, warmth: 6, brightness: -3, echo: 0.35, robot: 0 },
  radio: { pitch: 0, warmth: -12, brightness: -8, echo: 0, robot: 0 },
  hall: { pitch: 0, warmth: 0, brightness: 0, echo: 0.7, robot: 0 },
  robot: { pitch: -1, warmth: 0, brightness: 2, echo: 0.1, robot: 1 },
}

export function voicePresetName(preset: VoicePreset): string {
  switch (preset) {
    case 'deeper': return t('Deeper man')
    case 'older': return t('Older man')
    case 'boy': return t('Boy')
    case 'giant': return t('Giant')
    case 'radio': return t('On the radio')
    case 'hall': return t('Big hall')
    case 'robot': return t('Robot')
  }
}

export function isPlainVoice(look: VoiceLook): boolean {
  return !look.pitch && !look.warmth && !look.brightness && !look.echo && !look.robot
}

// Makes a sound longer (stretch above 1) or shorter without changing how high it is, by laying
// down short overlapping pieces of it, each picked to join smoothly onto the last (pro: WSOLA).
export function stretchSound(input: Float32Array, rate: number, stretch: number): Float32Array {
  if (Math.abs(stretch - 1) < 1e-3) return input.slice()
  const size = Math.max(64, Math.round(rate * 0.04) & ~1)
  const half = size / 2
  const search = Math.round(rate * 0.012)
  const window = new Float32Array(size)
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
  const outLength = Math.round(input.length * stretch)
  const out = new Float32Array(outLength + size)
  const weight = new Float32Array(outLength + size)
  const at = (i: number) => (i >= 0 && i < input.length ? input[i] : 0)
  let previous = 0
  for (let o = 0; o < outLength; o += half) {
    const nominal = Math.round(o / stretch)
    let from = nominal
    if (o > 0) {
      // The piece that best continues what the last piece would have gone on to.
      const natural = previous + half
      let best = -Infinity
      for (let d = -search; d <= search; d += 2) {
        const start = nominal + d
        let sum = 0
        for (let i = 0; i < half; i += 4) sum += at(natural + i) * at(start + i)
        if (sum > best) {
          best = sum
          from = start
        }
      }
    }
    for (let i = 0; i < size; i++) {
      out[o + i] += at(from + i) * window[i]
      weight[o + i] += window[i]
    }
    previous = from
  }
  const result = new Float32Array(outLength)
  for (let i = 0; i < outLength; i++) result[i] = weight[i] > 1e-3 ? out[i] / weight[i] : out[i]
  return result
}

// Higher or deeper by `steps` half-steps, at the same speed.
export function shiftPitch(input: Float32Array, rate: number, steps: number): Float32Array {
  if (!steps) return input.slice()
  const ratio = 2 ** (steps / 12)
  // Stretched longer by the ratio, then played faster by it: back to the same length, higher.
  const long = stretchSound(input, rate, ratio)
  const out = new Float32Array(input.length)
  for (let i = 0; i < out.length; i++) {
    const p = i * ratio
    const j = Math.floor(p)
    const k = p - j
    out[i] = (long[j] ?? 0) * (1 - k) + (long[j + 1] ?? 0) * k
  }
  return out
}

// A soft echo made of a few fading repeats, like a room.
function echoOf(rate: number, amount: number): AudioBuffer | null {
  if (amount <= 0) return null
  const length = Math.round(rate * (0.6 + amount * 1.6))
  const ctx = new OfflineAudioContext(1, 1, rate)
  const buffer = ctx.createBuffer(2, length, rate)
  let seed = 7
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    data[0] = 1
    for (let i = 1; i < length; i++) {
      seed = (seed * 16807) % 2147483647
      data[i] = ((seed / 2147483647) * 2 - 1) * Math.pow(1 - i / length, 3) * 0.35 * amount
    }
  }
  return buffer
}

// The voice changed to `look`, as a new sound, kept at its full length (an echo rings on a little).
export async function changeVoiceLook(data: Blob, look: VoiceLook): Promise<AudioBuffer> {
  const source = await decodeSound(data)
  const rate = source.sampleRate
  const channels = Math.min(2, source.numberOfChannels)
  const tail = look.echo > 0 ? Math.round(rate * (0.4 + look.echo)) : 0
  const ctx = new OfflineAudioContext(channels, source.length + tail, rate)
  const shifted = ctx.createBuffer(channels, source.length, rate)
  for (let c = 0; c < channels; c++) shifted.copyToChannel(shiftPitch(source.getChannelData(c), rate, look.pitch) as Float32Array<ArrayBuffer>, c)
  const player = ctx.createBufferSource()
  player.buffer = shifted
  let last: AudioNode = player
  const low = ctx.createBiquadFilter()
  low.type = 'lowshelf'
  low.frequency.value = 220
  low.gain.value = look.warmth
  last.connect(low)
  last = low
  const high = ctx.createBiquadFilter()
  high.type = 'highshelf'
  high.frequency.value = 3200
  high.gain.value = look.brightness
  last.connect(high)
  last = high
  if (look.robot > 0) {
    // A fast hum shakes the voice's loudness, which makes it sound like a machine.
    const shake = ctx.createGain()
    shake.gain.value = 1 - look.robot * 0.5
    const hum = ctx.createOscillator()
    hum.frequency.value = 55
    const depth = ctx.createGain()
    depth.gain.value = look.robot * 0.9
    hum.connect(depth)
    depth.connect(shake.gain)
    hum.start()
    last.connect(shake)
    last = shake
  }
  const out = ctx.createGain()
  out.gain.value = 1
  last.connect(out)
  const room = echoOf(rate, look.echo)
  if (room) {
    const convolver = ctx.createConvolver()
    convolver.normalize = false
    convolver.buffer = room
    const wet = ctx.createGain()
    wet.gain.value = 0.6 * look.echo
    last.connect(convolver)
    convolver.connect(wet)
    wet.connect(ctx.destination)
  }
  out.connect(ctx.destination)
  player.start()
  const rendered = await ctx.startRendering()
  // Never louder than the loudest a sound can be.
  let peak = 0
  for (let c = 0; c < rendered.numberOfChannels; c++) for (const v of rendered.getChannelData(c)) peak = Math.max(peak, Math.abs(v))
  if (peak > 0.98) for (let c = 0; c < rendered.numberOfChannels; c++) {
    const d = rendered.getChannelData(c)
    for (let i = 0; i < d.length; i++) d[i] *= 0.98 / peak
  }
  return rendered
}

// A sound as a WAV file.
export function wavOf(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels
  const length = buffer.length
  const bytes = new ArrayBuffer(44 + length * channels * 2)
  const view = new DataView(bytes)
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + length * channels * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, length * channels * 2, true)
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c))
  let at = 44
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels; c++) {
      const v = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(at, v < 0 ? v * 0x8000 : v * 0x7fff, true)
      at += 2
    }
  }
  return new Blob([bytes], { type: 'audio/wav' })
}
