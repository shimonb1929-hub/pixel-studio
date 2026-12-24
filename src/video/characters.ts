import { createCanvas, getContext2d, layerFromCanvas } from '../editor/document.ts'
import type { PixelLayer } from '../editor/types.ts'
import { t } from '../i18n/i18n.ts'
import { CHARACTER_HEIGHT, CHARACTER_WIDTH, drawCharacter, pictureWidth, type AgeKind, type ArmPose, type BeardKind, type CharacterLook, type CharacterPreset, type CoatKind, type HatKind } from './character.ts'
import { restingMoment, type CharacterSettings, type Habit, type Mood } from './lips.ts'

// Talking characters as things on the page: a picture of him resting, which the video draws again
// for each moment so his mouth follows his voice.

// His resting picture is drawn this many times the frame's units, so he stays sharp when made big.
const DETAIL = 3

export function characterPicture(look: CharacterLook): HTMLCanvasElement {
  const wide = pictureWidth(look.pose)
  const canvas = createCanvas(wide * DETAIL, CHARACTER_HEIGHT * DETAIL)
  const ctx = getContext2d(canvas)
  ctx.scale(DETAIL, DETAIL)
  ctx.translate((wide - CHARACTER_WIDTH) / 2, 0)
  drawCharacter(ctx, look, restingMoment(look))
  return canvas
}

// A new character standing on the page, as tall as most of it, his feet near the bottom.
export function characterLayer(look: CharacterLook, name: string, page: { width: number; height: number }, voice: string | null, at?: { x: number }): PixelLayer {
  const canvas = characterPicture(look)
  const height = page.height * 0.8
  const width = (height * pictureWidth(look.pose)) / CHARACTER_HEIGHT
  const cx = at?.x ?? page.width / 2
  const cy = page.height * 0.98 - height / 2
  return {
    ...layerFromCanvas(name, canvas, Math.round(cx - canvas.width / 2), Math.round(cy - canvas.height / 2)),
    box: { cx, cy, width, height, rotation: 0 },
    character: { look, voice },
  }
}

// The character with some of his settings changed, his resting picture drawn again.
export function withCharacter(layer: PixelLayer, change: { look?: Partial<CharacterLook>; voice?: string | null }): PixelLayer {
  if (!layer.character) return layer
  const look = { ...layer.character.look, ...change.look }
  const character: CharacterSettings = { look, voice: change.voice === undefined ? layer.character.voice : change.voice }
  const canvas = change.look ? characterPicture(look) : layer.canvas
  if (canvas === layer.canvas) return { ...layer, character }
  // Another pose can need a wider or narrower picture: he keeps his size and his place.
  const wider = canvas.width / canvas.height / (layer.canvas.width / layer.canvas.height)
  const x = layer.x + (layer.canvas.width - canvas.width) / 2
  return { ...layer, canvas, x, character, ...(layer.box ? { box: { ...layer.box, width: layer.box.width * wider } } : {}) }
}

export function presetName(preset: CharacterPreset): string {
  switch (preset) {
    case 'hasid-shtreimel': return t('Chassid with a shtreimel')
    case 'hasid-hat': return t('Chassid with a hat')
    case 'hasid-older': return t('Older chassid with a shtreimel')
    case 'hasid-vest': return t('Chassid in a vest')
    case 'hasid-boy': return t('Chassidish boy')
    case 'grandfather': return t('Grandfather')
    case 'bochur': return t('Yeshiva student')
    case 'boy': return t('Boy')
    case 'teacher': return t('Teacher')
    case 'worker': return t('Worker')
    case 'businessman': return t('Businessman')
    case 'doctor': return t('Doctor')
    case 'builder': return t('Builder')
    case 'baker': return t('Baker')
    case 'older-man': return t('Older man')
    case 'schoolboy': return t('Schoolboy')
  }
}

export function hatName(kind: HatKind): string {
  switch (kind) {
    case 'shtreimel': return t('Shtreimel')
    case 'black-hat': return t('Black hat')
    case 'kippah': return t('Kippah')
    case 'kippah-knit': return t('Knitted kippah')
    case 'cap': return t('Cap')
    case 'helmet': return t('Helmet')
    case 'baker': return t('Baker’s hat')
    case 'none': return t('Just his hair')
  }
}

export function beardName(kind: BeardKind): string {
  switch (kind) {
    case 'none': return t('No beard')
    case 'short': return t('Short beard')
    case 'full': return t('Full beard')
    case 'long': return t('Long beard')
  }
}

export function coatName(kind: CoatKind): string {
  switch (kind) {
    case 'long-coat': return t('Long coat and gartel')
    case 'suit': return t('Suit')
    case 'suit-tie': return t('Suit and tie')
    case 'sweater': return t('Sweater')
    case 'vest': return t('Vest and tzitzis')
    case 'doctor': return t('Doctor’s coat')
    case 'apron': return t('Apron')
  }
}

export function poseName(kind: ArmPose): string {
  switch (kind) {
    case 'down': return t('Arms down')
    case 'wave': return t('Waving')
    case 'point': return t('Pointing')
    case 'open': return t('Open hands')
    case 'calm': return t('Hands together')
  }
}

export function ageName(kind: AgeKind): string {
  switch (kind) {
    case 'boy': return t('Boy')
    case 'young': return t('Young man')
    case 'man': return t('Man')
    case 'grandfather': return t('Grandfather')
  }
}

export function habitName(habit: Habit): string {
  switch (habit) {
    case 'nod': return t('Nods yes')
    case 'shake': return t('Shakes his head no')
    case 'around': return t('Looks around')
  }
}

export function moodName(mood: Mood): string {
  switch (mood) {
    case 'calm': return t('Calm')
    case 'happy': return t('Happy')
    case 'serious': return t('Serious')
    case 'surprised': return t('Surprised')
  }
}
