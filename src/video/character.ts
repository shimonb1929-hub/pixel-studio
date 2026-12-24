// Talking characters: flat, simple drawings of men and boys, always fully and modestly dressed,
// drawn here from plain shapes (never pictures). Only the face and hands show. The mouth takes the
// shape of each sound while a voice speaks, and the eyes blink now and then.
//
// A character is drawn on a frame 200 units wide and 500 tall, feet at the bottom.

import type { Habit, Mood } from './lips.ts'

export const CHARACTER_WIDTH = 200
export const CHARACTER_HEIGHT = 500

// How wide his picture has to be for his arms in each pose, in the same units, with him in the middle.
export function pictureWidth(pose: ArmPose): number {
  switch (pose) {
    case 'point': return 400
    case 'wave':
    case 'open': return 310
    default: return 260
  }
}

export type HatKind = 'black-hat' | 'shtreimel' | 'kippah' | 'cap' | 'kippah-knit' | 'helmet' | 'baker' | 'none'
export type BeardKind = 'none' | 'short' | 'full' | 'long'
export type CoatKind = 'long-coat' | 'suit' | 'suit-tie' | 'sweater' | 'vest' | 'doctor' | 'apron'
export type ArmPose = 'down' | 'wave' | 'point' | 'open' | 'calm'
export type AgeKind = 'boy' | 'young' | 'man' | 'grandfather'
export const HAT_KINDS: HatKind[] = ['shtreimel', 'black-hat', 'kippah', 'kippah-knit', 'cap', 'helmet', 'baker', 'none']
export const BEARD_KINDS: BeardKind[] = ['none', 'short', 'full', 'long']
export const COAT_KINDS: CoatKind[] = ['long-coat', 'suit', 'suit-tie', 'sweater', 'vest', 'doctor', 'apron']
export const ARM_POSES: ArmPose[] = ['down', 'wave', 'point', 'open', 'calm']
export const AGE_KINDS: AgeKind[] = ['boy', 'young', 'man', 'grandfather']

// How the mouth looks for a sound (pro: Viseme).
export type MouthShape = 'rest' | 'closed' | 'small' | 'open' | 'wide' | 'round' | 'teeth'

export interface CharacterLook {
  age: AgeKind
  hat: HatKind
  beard: BeardKind
  // Curled side locks.
  peyos: boolean
  glasses: boolean
  coat: CoatKind
  skin: string
  hair: string
  coatColor: string
  hatColor: string
  pose: ArmPose
  // How his face looks when he isn't speaking; speaking moves it from there.
  mood?: Mood
  // What he does with his head now and then. Missing: he just stands.
  habit?: Habit
}

export const SKIN_TONES = ['#f3d2b3', '#e8b98f', '#d39a6a', '#a8734a', '#7a4f32']
export const HAIR_COLORS = ['#1f1a17', '#4a3426', '#8a5a33', '#c9a27a', '#b9b6b1', '#eeeeea']

// Ready characters to start from.
export type CharacterPreset = 'hasid-shtreimel' | 'hasid-hat' | 'hasid-older' | 'hasid-vest' | 'hasid-boy' | 'grandfather' | 'bochur' | 'boy' | 'teacher' | 'worker' | 'businessman' | 'doctor' | 'builder' | 'baker' | 'older-man' | 'schoolboy'

export const CHARACTER_PRESET_LIST: CharacterPreset[] = ['hasid-shtreimel', 'hasid-hat', 'hasid-older', 'hasid-vest', 'hasid-boy', 'grandfather', 'bochur', 'boy', 'teacher', 'worker', 'businessman', 'doctor', 'builder', 'baker', 'older-man', 'schoolboy']

export const CHARACTER_PRESETS: Record<CharacterPreset, CharacterLook> = {
  'hasid-shtreimel': { age: 'man', hat: 'shtreimel', beard: 'full', peyos: true, glasses: false, coat: 'long-coat', skin: SKIN_TONES[0], hair: HAIR_COLORS[1], coatColor: '#15171c', hatColor: '#6b4527', pose: 'down' },
  'hasid-hat': { age: 'man', hat: 'black-hat', beard: 'full', peyos: true, glasses: true, coat: 'long-coat', skin: SKIN_TONES[1], hair: HAIR_COLORS[0], coatColor: '#15171c', hatColor: '#15171c', pose: 'wave' },
  'hasid-older': { age: 'grandfather', hat: 'shtreimel', beard: 'long', peyos: true, glasses: false, coat: 'long-coat', skin: SKIN_TONES[0], hair: HAIR_COLORS[5], coatColor: '#15171c', hatColor: '#5a3a22', pose: 'calm' },
  'hasid-vest': { age: 'man', hat: 'kippah', beard: 'full', peyos: true, glasses: false, coat: 'vest', skin: SKIN_TONES[0], hair: HAIR_COLORS[2], coatColor: '#15171c', hatColor: '#15171c', pose: 'open' },
  'hasid-boy': { age: 'boy', hat: 'black-hat', beard: 'none', peyos: true, glasses: false, coat: 'long-coat', skin: SKIN_TONES[0], hair: HAIR_COLORS[3], coatColor: '#15171c', hatColor: '#15171c', pose: 'down' },
  grandfather: { age: 'grandfather', hat: 'black-hat', beard: 'long', peyos: true, glasses: true, coat: 'long-coat', skin: SKIN_TONES[0], hair: HAIR_COLORS[5], coatColor: '#1d2330', hatColor: '#15171c', pose: 'open' },
  bochur: { age: 'young', hat: 'black-hat', beard: 'none', peyos: true, glasses: false, coat: 'suit', skin: SKIN_TONES[0], hair: HAIR_COLORS[0], coatColor: '#1b1e26', hatColor: '#15171c', pose: 'point' },
  boy: { age: 'boy', hat: 'kippah', beard: 'none', peyos: true, glasses: false, coat: 'vest', skin: SKIN_TONES[1], hair: HAIR_COLORS[2], coatColor: '#2b4a7a', hatColor: '#15171c', pose: 'wave' },
  teacher: { age: 'man', hat: 'kippah-knit', beard: 'short', peyos: false, glasses: true, coat: 'sweater', skin: SKIN_TONES[2], hair: HAIR_COLORS[1], coatColor: '#3f5d4a', hatColor: '#2c4f8a', pose: 'calm' },
  worker: { age: 'man', hat: 'cap', beard: 'short', peyos: false, glasses: false, coat: 'vest', skin: SKIN_TONES[3], hair: HAIR_COLORS[0], coatColor: '#c2621a', hatColor: '#2f3a4a', pose: 'down' },
  businessman: { age: 'man', hat: 'none', beard: 'none', peyos: false, glasses: false, coat: 'suit-tie', skin: SKIN_TONES[1], hair: HAIR_COLORS[1], coatColor: '#33415c', hatColor: '#2f3a4a', pose: 'point' },
  doctor: { age: 'man', hat: 'none', beard: 'short', peyos: false, glasses: true, coat: 'doctor', skin: SKIN_TONES[2], hair: HAIR_COLORS[0], coatColor: '#dfe7ef', hatColor: '#2f3a4a', pose: 'calm' },
  builder: { age: 'man', hat: 'helmet', beard: 'short', peyos: false, glasses: false, coat: 'vest', skin: SKIN_TONES[1], hair: HAIR_COLORS[2], coatColor: '#e07a1f', hatColor: '#f2c230', pose: 'wave' },
  baker: { age: 'man', hat: 'baker', beard: 'none', peyos: false, glasses: false, coat: 'apron', skin: SKIN_TONES[0], hair: HAIR_COLORS[2], coatColor: '#b9483f', hatColor: '#f4f4f1', pose: 'open' },
  'older-man': { age: 'grandfather', hat: 'cap', beard: 'short', peyos: false, glasses: true, coat: 'sweater', skin: SKIN_TONES[1], hair: HAIR_COLORS[4], coatColor: '#7a5a3c', hatColor: '#5b6470', pose: 'down' },
  schoolboy: { age: 'boy', hat: 'none', beard: 'none', peyos: false, glasses: true, coat: 'sweater', skin: SKIN_TONES[3], hair: HAIR_COLORS[0], coatColor: '#2f7f8c', hatColor: '#2f3a4a', pose: 'wave' },
}

// What the character is doing at a moment: the mouth's shape, how far the eyes are closed, and a
// little life in the head and arms.
export interface CharacterMoment {
  mouth: MouthShape
  // 0 open to 1 shut.
  blink: number
  // A small tilt of the head, in radians.
  nod: number
  // 0 to 1: how much the arms move along while talking.
  gesture: number
  // -1 frowning to 1 raised, and -1 a frown of the mouth to 1 a big smile.
  brows?: number
  smile?: number
  // The head turned to a side, -1 to 1 (to the right of the picture), and lowered, 0 to 1.
  turn?: number
  dip?: number
  // While he walks: where he is in his steps, in radians, and how big they are, 0 to 1.
  step?: number
  walk?: number
}

// How far he gets in one round of two steps, in the units of his frame.
export const WALK_ROUND = 150

export const RESTING: CharacterMoment = { mouth: 'rest', blink: 0, nod: 0, gesture: 0 }

function shade(color: string, amount: number): string {
  const n = Number.parseInt(color.slice(1, 7), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const f = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)
  return `#${[f(r), f(g), f(b)].map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('')}`
}

// Sizes that change with age: a boy is smaller, with a bigger head for his size.
function proportions(age: AgeKind) {
  switch (age) {
    case 'boy':
      return { scale: 0.74, head: 1.12 }
    case 'young':
      return { scale: 0.94, head: 1 }
    case 'grandfather':
      return { scale: 0.97, head: 1 }
    default:
      return { scale: 1, head: 1 }
  }
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
}

// One arm from the shoulder, turned by `angle` (0 hangs straight down), with the hand at its end.
function arm(ctx: CanvasRenderingContext2D, look: CharacterLook, sx: number, sy: number, angle: number, bend: number, side: 1 | -1) {
  const sleeve = look.coat === 'vest' || look.coat === 'apron' ? '#f4f4f1' : look.coat === 'sweater' ? look.coatColor : look.coat === 'doctor' ? shade(look.coatColor, -0.05) : shade(look.coatColor, look.coat === 'long-coat' ? 0.06 : 0.04)
  const upper = 62
  const lower = 58
  ctx.save()
  ctx.translate(sx, sy)
  ctx.rotate(angle * side)
  // The upper arm, then the forearm bent at the elbow.
  round(ctx, -13, -6, 26, upper + 8, 13, sleeve)
  ctx.translate(0, upper)
  ctx.rotate(bend * side)
  round(ctx, -12, -6, 24, lower + 4, 12, sleeve)
  // A cuff, and the hand.
  round(ctx, -12, lower - 8, 24, 8, 3, look.coat === 'vest' || look.coat === 'apron' || look.coat === 'sweater' ? shade(sleeve, -0.08) : '#f4f4f1')
  ellipse(ctx, 0, lower + 9, 11, 13, look.skin)
  ellipse(ctx, -side * 8, lower + 4, 4.5, 7, look.skin)
  ctx.restore()
}

function armAngles(pose: ArmPose, gesture: number, t: number): { left: [number, number]; right: [number, number] } {
  // Angles are for the arm on the character's right (our left); the other side mirrors.
  const sway = Math.sin(t * 5.3) * 0.12 * gesture
  switch (pose) {
    case 'wave':
      return { left: [0.1 + sway, 0.08], right: [2.2, 0.7 + Math.sin(t * 7) * 0.28] }
    case 'point':
      return { left: [0.1 + sway, 0.08], right: [1.35 + sway * 0.5, 0.12] }
    case 'open':
      return { left: [0.42 + sway, 0.55], right: [0.42 - sway, 0.55] }
    case 'calm':
      return { left: [0.12, -1.25 + sway * 0.4], right: [0.12, -1.25 - sway * 0.4] }
    default:
      return { left: [0.1 + sway, 0.08 - sway], right: [0.1 - sway, 0.08 + sway] }
  }
}

// How far each leg swings while walking, in radians: one forward while the other is back.
const swing = (moment: CharacterMoment) => Math.sin(moment.step ?? 0) * 0.27 * (moment.walk ?? 0)

function drawLegs(ctx: CanvasRenderingContext2D, look: CharacterLook, top: number, moment: CharacterMoment) {
  const trousers = look.coat === 'long-coat' ? '#15171c' : look.coat === 'doctor' || look.coat === 'apron' ? '#2b3444' : shade(look.coatColor, -0.35)
  const angle = swing(moment)
  // Each leg turns at the hip, with its shoe.
  for (const [x, shoe, a] of [[66, 76, angle], [104, 124, -angle]]) {
    ctx.save()
    ctx.translate(x + 15, 330)
    ctx.rotate(a)
    ctx.translate(-x - 15, -330)
    round(ctx, x, top, 30, 470 - top, 10, trousers)
    ellipse(ctx, shoe, 480, 26, 12, '#101114')
    ellipse(ctx, shoe - 6, 476, 9, 3, '#3a3d45')
    ctx.restore()
  }
}

// A necktie from under the collar down to `bottom`.
function drawTie(ctx: CanvasRenderingContext2D, color: string, bottom: number) {
  ctx.beginPath()
  ctx.moveTo(95, 165)
  ctx.lineTo(105, 165)
  ctx.lineTo(103, 174)
  ctx.lineTo(106, bottom - 14)
  ctx.lineTo(100, bottom)
  ctx.lineTo(94, bottom - 14)
  ctx.lineTo(97, 174)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function drawBody(ctx: CanvasRenderingContext2D, look: CharacterLook, moment: CharacterMoment) {
  const coat = look.coatColor
  const shirt = '#f4f4f1'
  if (look.coat === 'long-coat') {
    drawLegs(ctx, look, 400, moment)
    // A long coat to below the knees, with its shine and the line where it closes.
    ctx.beginPath()
    ctx.moveTo(48, 172)
    ctx.quadraticCurveTo(100, 150, 152, 172)
    ctx.lineTo(166, 425)
    ctx.quadraticCurveTo(100, 438, 34, 425)
    ctx.closePath()
    ctx.fillStyle = coat
    ctx.fill()
    ctx.fillStyle = shade(coat, 0.1)
    ctx.fillRect(99, 170, 2, 255)
    // Lapels.
    ctx.beginPath()
    ctx.moveTo(84, 162)
    ctx.lineTo(100, 220)
    ctx.lineTo(116, 162)
    ctx.closePath()
    ctx.fillStyle = shirt
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(84, 160)
    ctx.lineTo(97, 232)
    ctx.lineTo(74, 178)
    ctx.closePath()
    ctx.moveTo(116, 160)
    ctx.lineTo(103, 232)
    ctx.lineTo(126, 178)
    ctx.closePath()
    ctx.fillStyle = shade(coat, 0.16)
    ctx.fill()
    // The gartel, a belt of silk around the waist.
    round(ctx, 37, 262, 126, 14, 4, '#050506')
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(40, 265, 120, 2)
    return
  }
  drawLegs(ctx, look, 340, moment)
  if (look.coat === 'doctor' || look.coat === 'apron') {
    const doctor = look.coat === 'doctor'
    // The doctor's coat goes to the knees; the baker wears a white shirt under his apron.
    ctx.beginPath()
    ctx.moveTo(50, 172)
    ctx.quadraticCurveTo(100, 150, 150, 172)
    ctx.lineTo(doctor ? 160 : 152, doctor ? 392 : 348)
    ctx.quadraticCurveTo(100, doctor ? 402 : 356, doctor ? 40 : 48, doctor ? 392 : 348)
    ctx.closePath()
    ctx.fillStyle = doctor ? coat : shirt
    ctx.fill()
    if (!doctor) {
      // Straps over the shoulders, the bib, the skirt of the apron and its pocket.
      for (const x of [72, 120]) round(ctx, x, 164, 8, 42, 2, coat)
      round(ctx, 68, 200, 64, 80, 6, coat)
      round(ctx, 50, 262, 100, 122, 10, coat)
      round(ctx, 78, 296, 44, 32, 5, shade(coat, -0.14))
      return
    }
    // A shirt and tie at the neck, the line where the coat closes, buttons and pockets.
    ctx.beginPath()
    ctx.moveTo(82, 161)
    ctx.lineTo(100, 236)
    ctx.lineTo(118, 161)
    ctx.closePath()
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    drawTie(ctx, '#2f5d8a', 222)
    ctx.fillStyle = shade(coat, -0.14)
    ctx.fillRect(99, 236, 2, 160)
    for (const y of [256, 286, 316]) ellipse(ctx, 106, y, 3, 3, shade(coat, -0.3))
    for (const x of [58, 114]) round(ctx, x, 312, 28, 5, 2, shade(coat, -0.16))
    return
  }
  if (look.coat === 'suit' || look.coat === 'suit-tie') {
    ctx.beginPath()
    ctx.moveTo(50, 172)
    ctx.quadraticCurveTo(100, 150, 150, 172)
    ctx.lineTo(156, 352)
    ctx.quadraticCurveTo(100, 362, 44, 352)
    ctx.closePath()
    ctx.fillStyle = coat
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(84, 162)
    ctx.lineTo(100, 245)
    ctx.lineTo(116, 162)
    ctx.closePath()
    ctx.fillStyle = shirt
    ctx.fill()
    if (look.coat === 'suit-tie') drawTie(ctx, '#a83a3a', 240)
    ctx.fillStyle = shade(coat, 0.18)
    for (const [a, b, c] of [[84, 74, 98], [116, 126, 102]]) {
      ctx.beginPath()
      ctx.moveTo(a, 160)
      ctx.lineTo(c, 248)
      ctx.lineTo(b, 182)
      ctx.closePath()
      ctx.fill()
    }
    ellipse(ctx, 100, 270, 3, 3, shade(coat, 0.3))
    ellipse(ctx, 100, 300, 3, 3, shade(coat, 0.3))
    return
  }
  if (look.coat === 'sweater') {
    ctx.beginPath()
    ctx.moveTo(50, 172)
    ctx.quadraticCurveTo(100, 150, 150, 172)
    ctx.lineTo(154, 350)
    ctx.quadraticCurveTo(100, 358, 46, 350)
    ctx.closePath()
    ctx.fillStyle = coat
    ctx.fill()
    // A collared shirt showing at the neck, and the sweater's ribbed hem.
    ctx.beginPath()
    ctx.moveTo(86, 160)
    ctx.lineTo(100, 188)
    ctx.lineTo(114, 160)
    ctx.closePath()
    ctx.fillStyle = shirt
    ctx.fill()
    round(ctx, 46, 334, 108, 16, 6, shade(coat, -0.12))
    return
  }
  // A white shirt with a vest over it (sleeves are the shirt's).
  ctx.beginPath()
  ctx.moveTo(50, 172)
  ctx.quadraticCurveTo(100, 150, 150, 172)
  ctx.lineTo(152, 348)
  ctx.quadraticCurveTo(100, 356, 48, 348)
  ctx.closePath()
  ctx.fillStyle = shirt
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(56, 176)
  ctx.lineTo(90, 166)
  ctx.lineTo(100, 250)
  ctx.lineTo(110, 166)
  ctx.lineTo(144, 176)
  ctx.lineTo(148, 346)
  ctx.quadraticCurveTo(100, 356, 52, 346)
  ctx.closePath()
  ctx.fillStyle = coat
  ctx.fill()
  for (const y of [262, 290, 318]) ellipse(ctx, 100, y, 3, 3, shade(coat, 0.35))
  // Tzitzis strings hang below the vest.
  if (look.hat === 'kippah' || look.hat === 'kippah-knit' || look.hat === 'black-hat') {
    ctx.strokeStyle = '#f4f4f1'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    for (const x of [56, 60, 140, 144]) {
      ctx.beginPath()
      ctx.moveTo(x, 344)
      ctx.lineTo(x + (x < 100 ? -2 : 2), 384)
      ctx.stroke()
    }
  }
}

function drawMouth(ctx: CanvasRenderingContext2D, shape: MouthShape, x: number, y: number, look: CharacterLook, smile = 0) {
  const lip = shade(look.skin, -0.32)
  const inside = '#5a1f1f'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (shape) {
    case 'rest':
      ctx.strokeStyle = lip
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(x - 9 - smile, y - 2.5 * smile)
      ctx.quadraticCurveTo(x, y + 1 + 5 * smile, x + 9 + smile, y - 2.5 * smile)
      ctx.stroke()
      return
    case 'closed':
      ctx.strokeStyle = lip
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.moveTo(x - 9, y + 1 - 2 * smile)
      ctx.quadraticCurveTo(x, y + 1 + 2.5 * smile, x + 9, y + 1 - 2 * smile)
      ctx.stroke()
      return
    case 'teeth':
      // Top teeth resting on the lower lip, as in "f" and "v".
      round(ctx, x - 9, y - 3, 18, 8, 4, inside)
      round(ctx, x - 8, y - 3, 16, 4, 2, '#ffffff')
      return
  }
  const [w, h] = shape === 'small' ? [8, 4] : shape === 'open' ? [10, 9] : shape === 'wide' ? [13, 4.5] : [6, 7]
  ctx.beginPath()
  ctx.ellipse(x, y + 1, w, h, 0, 0, Math.PI * 2)
  ctx.fillStyle = inside
  ctx.fill()
  ctx.save()
  ctx.clip()
  // Teeth at the top, and the tongue at the bottom of a wide-open mouth.
  if (shape !== 'round') ctx.fillStyle = '#ffffff'
  if (shape !== 'round') ctx.fillRect(x - w, y + 1 - h, w * 2, Math.max(2, h * 0.45))
  if (shape === 'open') ellipse(ctx, x, y + h, w * 0.7, h * 0.55, '#c8565a')
  ctx.restore()
}

function drawHead(ctx: CanvasRenderingContext2D, look: CharacterLook, moment: CharacterMoment) {
  const skin = look.skin
  const hair = look.hair
  const beardColor = look.age === 'grandfather' ? '#eeeeea' : hair
  // A buttoned shirt collar closes right under the chin, so no neck shows. Then the ears.
  round(ctx, 85, 126, 30, 40, 6, '#f4f4f1')
  ctx.strokeStyle = '#c9cbd0'
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(87, 146)
  ctx.lineTo(100, 153)
  ctx.lineTo(113, 146)
  ctx.moveTo(100, 153)
  ctx.lineTo(100, 164)
  ctx.stroke()
  ellipse(ctx, 58, 96, 8, 12, shade(skin, -0.05))
  ellipse(ctx, 142, 96, 8, 12, shade(skin, -0.05))
  // Hair at the back and sides, under the head covering.
  ctx.beginPath()
  ctx.ellipse(100, 82, 44, 42, 0, Math.PI, Math.PI * 2)
  ctx.fillStyle = hair
  ctx.fill()
  // The face.
  ellipse(ctx, 100, 94, 41, 46, skin)
  // Sideburns.
  round(ctx, 58, 70, 8, 26, 4, hair)
  round(ctx, 134, 70, 8, 26, 4, hair)
  // Peyos: side locks curling down in front of the ears.
  if (look.peyos) {
    ctx.strokeStyle = hair
    ctx.lineWidth = look.age === 'boy' ? 5 : 4.5
    ctx.lineCap = 'round'
    for (const side of [-1, 1] as const) {
      const x = 100 + side * 43
      ctx.beginPath()
      ctx.moveTo(x, 84)
      for (let i = 0; i <= 28; i++) {
        const a = i * 0.75
        const r = 4.5
        ctx.lineTo(x + Math.sin(a) * r * side, 88 + i * 2.6 + Math.cos(a) * 2)
      }
      ctx.stroke()
    }
  }
  // Beard and mustache, with the mouth inside them.
  const beardLength = look.beard === 'long' ? 92 : look.beard === 'full' ? 66 : look.beard === 'short' ? 40 : 0
  if (look.age !== 'boy' && look.age !== 'young' && beardLength) {
    ctx.beginPath()
    ctx.moveTo(59, 92)
    ctx.quadraticCurveTo(60, 120 + beardLength * 0.25, 100, 104 + beardLength)
    ctx.quadraticCurveTo(140, 120 + beardLength * 0.25, 141, 92)
    ctx.quadraticCurveTo(140, 116, 122, 122)
    ctx.quadraticCurveTo(100, 108, 78, 122)
    ctx.quadraticCurveTo(60, 116, 59, 92)
    ctx.closePath()
    ctx.fillStyle = beardColor
    ctx.fill()
    // A few strands inside it, so it reads as a beard.
    ctx.save()
    ctx.clip()
    ctx.strokeStyle = shade(beardColor, beardColor === '#eeeeea' ? -0.12 : 0.15)
    ctx.lineWidth = 1.5
    for (const dx of [-22, -10, 2, 14, 24]) {
      ctx.beginPath()
      ctx.moveTo(100 + dx, 128)
      ctx.quadraticCurveTo(100 + dx * 1.05, 130 + beardLength * 0.4, 100 + dx * 0.7, 104 + beardLength * 0.85)
      ctx.stroke()
    }
    ctx.restore()
  }
  // The face moves a little to the side when the head turns, and down in a nod.
  const turn = moment.turn ?? 0
  ctx.save()
  ctx.translate(turn * 7, (moment.dip ?? 0) * 5)
  // The mouth, then the mustache over its top edge.
  drawMouth(ctx, moment.mouth, 100, 118, look, moment.smile ?? 0)
  if (look.age !== 'boy' && look.age !== 'young' && look.beard !== 'none') {
    ctx.beginPath()
    ctx.moveTo(80, 116)
    ctx.quadraticCurveTo(100, 102, 120, 116)
    ctx.quadraticCurveTo(110, 112, 100, 113)
    ctx.quadraticCurveTo(90, 112, 80, 116)
    ctx.fillStyle = beardColor
    ctx.fill()
  }
  // The nose.
  ctx.beginPath()
  ctx.moveTo(100, 90)
  ctx.quadraticCurveTo(94, 104, 99, 106)
  ctx.quadraticCurveTo(104, 107, 106, 103)
  ctx.strokeStyle = shade(skin, -0.22)
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.stroke()
  // Eyes that blink, and eyebrows.
  for (const x of [84, 116]) {
    if (moment.blink > 0.6) {
      ctx.strokeStyle = '#2a211c'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(x - 5, 88)
      ctx.quadraticCurveTo(x, 91, x + 5, 88)
      ctx.stroke()
    } else {
      // A big smile narrows the eyes a little; raised eyebrows open them wide.
      const open = (1 - moment.blink) * (1 - Math.max(0, (moment.smile ?? 0) - 0.5) * 0.4 + Math.max(0, (moment.brows ?? 0) - 0.4) * 0.45)
      // The eyes look the way the head turns.
      ellipse(ctx, x + turn * 2, 87, 4.6, 5.6 * open, '#2a211c')
      ellipse(ctx, x + turn * 3 + 1.6, 85, 1.5, 1.5, '#ffffff')
    }
    // Eyebrows go up together, and come down toward the nose in a frown.
    // Raised eyebrows lift only a little (a hat brim sits just above) and arch more instead.
    const up = (moment.brows ?? 0) * ((moment.brows ?? 0) > 0 ? 2.2 : 3)
    const frown = Math.max(0, -(moment.brows ?? 0)) * 4
    const inner = x < 100 ? 1 : -1
    ctx.strokeStyle = look.age === 'grandfather' ? '#cfcfca' : shade(hair, 0.05)
    ctx.lineWidth = 3.2
    ctx.beginPath()
    ctx.moveTo(x - 8, 77 - up + (inner < 0 ? frown : 0))
    ctx.quadraticCurveTo(x, 72 - up - Math.max(0, moment.brows ?? 0) * 3.5, x + 8, 76 - up + (inner > 0 ? frown : 0))
    ctx.stroke()
  }
  if (look.glasses) {
    ctx.strokeStyle = '#1b1d23'
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.ellipse(84, 88, 11, 10, 0, 0, Math.PI * 2)
    ctx.moveTo(127, 88)
    ctx.ellipse(116, 88, 11, 10, 0, 0, Math.PI * 2)
    ctx.moveTo(95, 87)
    ctx.quadraticCurveTo(100, 84, 105, 87)
    ctx.moveTo(73, 86)
    ctx.lineTo(60, 84)
    ctx.moveTo(127, 86)
    ctx.lineTo(140, 84)
    ctx.stroke()
  }
  ctx.restore()
  drawHat(ctx, look)
}

function drawHat(ctx: CanvasRenderingContext2D, look: CharacterLook) {
  const color = look.hatColor
  switch (look.hat) {
    case 'black-hat':
      // A round-topped black hat with a wide brim and a ribbon.
      ctx.beginPath()
      ctx.moveTo(64, 62)
      ctx.quadraticCurveTo(60, 14, 100, 16)
      ctx.quadraticCurveTo(140, 14, 136, 62)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(84, 18)
      ctx.quadraticCurveTo(100, 30, 116, 18)
      ctx.strokeStyle = shade(color, 0.18)
      ctx.lineWidth = 2
      ctx.stroke()
      round(ctx, 64, 50, 72, 10, 2, shade(color, 0.12))
      ellipse(ctx, 100, 63, 66, 9, color)
      ctx.beginPath()
      ctx.ellipse(100, 61, 62, 6, 0, Math.PI * 1.05, Math.PI * 1.95)
      ctx.strokeStyle = shade(color, 0.22)
      ctx.lineWidth = 1.5
      ctx.stroke()
      return
    case 'shtreimel': {
      // A round fur hat, with the velvet top just showing.
      ellipse(ctx, 100, 34, 36, 10, '#101114')
      round(ctx, 44, 30, 112, 38, 19, color)
      ctx.strokeStyle = shade(color, -0.25)
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      for (let i = 0; i < 26; i++) {
        const x = 48 + i * 4.1
        ctx.beginPath()
        ctx.moveTo(x, 34 + (i % 3))
        ctx.quadraticCurveTo(x + 3, 48, x - 1, 64 - (i % 2) * 2)
        ctx.stroke()
      }
      ctx.strokeStyle = shade(color, 0.22)
      ctx.lineWidth = 1.5
      for (let i = 0; i < 18; i++) {
        const x = 52 + i * 5.6
        ctx.beginPath()
        ctx.moveTo(x, 40)
        ctx.quadraticCurveTo(x + 2, 50, x, 58)
        ctx.stroke()
      }
      return
    }
    case 'kippah':
    case 'kippah-knit': {
      ctx.beginPath()
      ctx.ellipse(100, 52, 30, 14, 0, Math.PI, Math.PI * 2)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      if (look.hat === 'kippah-knit') {
        ctx.strokeStyle = '#f4f4f1'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.ellipse(100, 52, 22, 8, 0, Math.PI, Math.PI * 2)
        ctx.stroke()
      }
      return
    }
    case 'none':
      // Short hair, parted at the side.
      ctx.beginPath()
      ctx.moveTo(57, 84)
      ctx.quadraticCurveTo(50, 32, 100, 32)
      ctx.quadraticCurveTo(150, 32, 143, 84)
      ctx.quadraticCurveTo(138, 62, 122, 60)
      ctx.quadraticCurveTo(96, 64, 80, 54)
      ctx.quadraticCurveTo(66, 62, 57, 84)
      ctx.closePath()
      ctx.fillStyle = look.hair
      ctx.fill()
      return
    case 'helmet':
      ctx.beginPath()
      ctx.moveTo(58, 62)
      ctx.quadraticCurveTo(58, 20, 100, 20)
      ctx.quadraticCurveTo(142, 20, 142, 62)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      round(ctx, 93, 15, 14, 46, 6, shade(color, -0.12))
      round(ctx, 50, 58, 100, 9, 4.5, shade(color, -0.2))
      return
    case 'baker':
      for (const [cx, cy, r] of [[74, 28, 20], [100, 20, 24], [126, 28, 20]]) ellipse(ctx, cx, cy, r, r, color)
      round(ctx, 64, 32, 72, 34, 5, color)
      round(ctx, 62, 54, 76, 13, 4, shade(color, -0.1))
      return
    case 'cap':
      ctx.beginPath()
      ctx.moveTo(58, 66)
      ctx.quadraticCurveTo(62, 28, 100, 28)
      ctx.quadraticCurveTo(140, 28, 142, 62)
      ctx.closePath()
      ctx.fillStyle = color
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(56, 64)
      ctx.quadraticCurveTo(100, 54, 150, 66)
      ctx.quadraticCurveTo(160, 74, 140, 72)
      ctx.quadraticCurveTo(100, 64, 58, 70)
      ctx.closePath()
      ctx.fillStyle = shade(color, -0.2)
      ctx.fill()
      return
  }
}

// Draws the character on its 200 × 500 frame, `seconds` into the video (for the arms' movement).
export function drawCharacter(ctx: CanvasRenderingContext2D, look: CharacterLook, moment: CharacterMoment = RESTING, seconds = 0) {
  const { scale, head } = proportions(look.age)
  ctx.save()
  // Smaller characters stand on the same ground.
  ctx.translate(CHARACTER_WIDTH / 2, CHARACTER_HEIGHT)
  ctx.scale(scale, scale)
  ctx.translate(-CHARACTER_WIDTH / 2, -CHARACTER_HEIGHT)
  // Breathing.
  const breath = 1 + Math.sin(seconds * 1.6) * 0.004
  ctx.translate(100, 480)
  ctx.scale(1, breath)
  ctx.translate(-100, -480)
  const arms = armAngles(look.pose, moment.gesture, seconds)
  // Walking lifts him a little with every step, and his arms swing against his legs.
  ctx.translate(0, -Math.abs(Math.cos(moment.step ?? 0)) * 4 * (moment.walk ?? 0))
  const armSwing = swing(moment)
  const free = (pose: ArmPose[]) => (pose.includes(look.pose) ? armSwing : 0)
  drawBody(ctx, look, moment)
  arm(ctx, look, 54, 182, arms.right[0] - free(['down']), arms.right[1], 1)
  arm(ctx, look, 146, 182, arms.left[0] + free(['down', 'wave', 'point']), arms.left[1], -1)
  ctx.save()
  ctx.translate(100, 150 + (moment.dip ?? 0) * 5)
  ctx.rotate(moment.nod + (moment.turn ?? 0) * 0.03)
  ctx.scale(head, head)
  ctx.translate(-100, -150)
  drawHead(ctx, look, moment)
  ctx.restore()
  ctx.restore()
}
