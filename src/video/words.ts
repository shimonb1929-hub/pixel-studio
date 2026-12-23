import { t } from '../i18n/i18n.ts'
import type { ChangeKind, LoopKind, MoveKind, Side, TravelKind } from './types.ts'

// Plain names and short tips for every move and scene change.

export function moveName(kind: MoveKind): string {
  switch (kind) {
    case 'fade': return t('Fade')
    case 'rise': return t('Rise')
    case 'slide': return t('Slide')
    case 'grow': return t('Grow')
    case 'pop': return t('Pop')
    case 'shrink': return t('Zoom down')
    case 'drop': return t('Drop and bounce')
    case 'spin': return t('Spin')
    case 'wipe': return t('Wipe')
    case 'blur': return t('Blur')
    case 'type': return t('Type letters')
    case 'words': return t('Word by word')
  }
}

export function moveHelp(kind: MoveKind): string {
  switch (kind) {
    case 'fade': return t('Softly shows or hides it.')
    case 'rise': return t('Lifts a little while it fades. Calm and good for almost anything.')
    case 'slide': return t('Glides in from outside the page, or out of it, on the side you pick.')
    case 'grow': return t('Grows from nothing to its size.')
    case 'pop': return t('Grows a little too big, then settles, like a bubble.')
    case 'shrink': return t('Starts big and zooms down to its size.')
    case 'drop': return t('Falls in from above and bounces.')
    case 'spin': return t('Turns round while it grows.')
    case 'wipe': return t('Shows bit by bit from one side.')
    case 'blur': return t('Comes into focus from blurry.')
    case 'type': return t('Words appear letter by letter, as if being typed.')
    case 'words': return t('Words appear one at a time.')
  }
}

export function loopName(kind: LoopKind): string {
  switch (kind) {
    case 'float': return t('Float')
    case 'pulse': return t('Pulse')
    case 'wiggle': return t('Wiggle')
    case 'turn': return t('Keep turning')
    case 'swing': return t('Swing')
    case 'blink': return t('Glow on and off')
    case 'zoom': return t('Slow zoom')
    case 'zoomout': return t('Slow zoom out')
    case 'panleft': return t('Slow slide left')
    case 'panright': return t('Slow slide right')
  }
}

export function loopHelp(kind: LoopKind): string {
  switch (kind) {
    case 'float': return t('Bobs gently up and down.')
    case 'pulse': return t('Grows and shrinks a little, like a heartbeat.')
    case 'wiggle': return t('Shakes now and then to catch the eye.')
    case 'turn': return t('Turns round and round, like a wheel.')
    case 'swing': return t('Swings back and forth.')
    case 'blink': return t('Gets lighter and stronger again.')
    case 'zoom': return t('Slowly moves closer, great for photos.')
    case 'zoomout': return t('Starts close and slowly moves away, great for photos.')
    case 'panleft':
    case 'panright': return t('Looks slowly along the photo from side to side.')
  }
}

export function changeName(kind: ChangeKind): string {
  switch (kind) {
    case 'cut': return t('None')
    case 'fade': return t('Fade')
    case 'glide': return t('Glide')
    case 'dark': return t('Through black')
    case 'light': return t('Through white')
    case 'slide': return t('Slide over')
    case 'push': return t('Push')
    case 'uncover': return t('Uncover')
    case 'wipe': return t('Wipe')
    case 'circle': return t('Circle')
    case 'zoom': return t('Zoom')
    case 'blur': return t('Blur')
    case 'split': return t('Doors')
    case 'blinds': return t('Blinds')
    case 'clock': return t('Clock')
    case 'flip': return t('Flip')
    case 'squares': return t('Squares')
  }
}

export function changeHelp(kind: ChangeKind): string {
  switch (kind) {
    case 'cut': return t('The new scene is just there, with no change.')
    case 'fade': return t('The scenes melt into each other.')
    case 'glide': return t('Copy a scene and move its things about: each one glides, grows and turns to its new place.')
    case 'dark': return t('Fades to black, then into the new scene.')
    case 'light': return t('Fades to white, then into the new scene.')
    case 'slide': return t('The new scene slides in over the old one.')
    case 'push': return t('The new scene pushes the old one out.')
    case 'uncover': return t('The old scene slides away, showing the new one under it.')
    case 'wipe': return t('A straight edge sweeps across, showing the new scene.')
    case 'circle': return t('A circle grows from the middle, showing the new scene.')
    case 'zoom': return t('The old scene zooms away as the new one comes close.')
    case 'blur': return t('The old scene blurs into the new one.')
    case 'split': return t('The old scene opens from the middle like two doors.')
    case 'blinds': return t('Strips open like window blinds.')
    case 'clock': return t('A hand sweeps round like a clock, showing the new scene.')
    case 'flip': return t('The scene flips over like a card.')
    case 'squares': return t('The new scene appears in little squares.')
  }
}

export function sideName(side: Side, out = false): string {
  if (out) {
    switch (side) {
      case 'left': return t('To the left')
      case 'right': return t('To the right')
      case 'top': return t('To the top')
      case 'bottom': return t('To the bottom')
    }
  }
  switch (side) {
    case 'left': return t('From the left')
    case 'right': return t('From the right')
    case 'top': return t('From the top')
    case 'bottom': return t('From the bottom')
  }
}

export function seconds(value: number): string {
  return t('{count} s', { count: (Math.round(value * 10) / 10).toLocaleString() })
}

export function travelName(kind: TravelKind): string {
  switch (kind) {
    case 'across': return t('Across')
    case 'wave': return t('Wavy')
    case 'arc': return t('High curve')
    case 'zigzag': return t('Zigzag')
    case 'loop': return t('Loop-the-loop')
    case 'in': return t('Arrives')
    case 'out': return t('Leaves')
  }
}

export function travelHelp(kind: TravelKind): string {
  switch (kind) {
    case 'across': return t('Goes straight across the page, from one side to the other, like a car driving by.')
    case 'wave': return t('Goes across the page going up and down, like a bird flying.')
    case 'arc': return t('Goes across the page in a high curve, like a thrown ball.')
    case 'zigzag': return t('Goes across the page in sharp zigzags.')
    case 'loop': return t('Goes around in a circle and comes back to its place.')
    case 'in': return t('Comes from outside the page and slows down to stop at its place.')
    case 'out': return t('Starts at its place and speeds away out of the page.')
  }
}

// Which way something travels: to the right, the left, up or down.
export function wayName(side: Side): string {
  switch (side) {
    case 'left': return t('Going left')
    case 'right': return t('Going right')
    case 'top': return t('Going up')
    case 'bottom': return t('Going down')
  }
}
