// What a video is made of. A video is a design whose pages are its scenes, played one after
// another. Each scene lasts some seconds and can start with a scene change (pro: Transition); each
// thing on it can come in, go out and move while it shows (pro: Entrance, Exit and Emphasis
// animations), at times set on the timeline.

// How something comes in. Going out uses the same moves, played backwards.
export type MoveKind =
  | 'fade' // from see-through to solid
  | 'slide' // from outside the page on one side
  | 'rise' // a short soft lift from just below, the calm everyday move
  | 'grow' // from nothing to full size
  | 'pop' // grows a little too big, then settles
  | 'shrink' // from big down to its size
  | 'drop' // falls in from above and bounces
  | 'spin' // turns in while growing
  | 'wipe' // shown bit by bit from one side
  | 'blur' // from blurry to sharp
  | 'type' // words: letter by letter, as if typed
  | 'words' // words: word by word

export type Side = 'left' | 'right' | 'top' | 'bottom'

export interface Move {
  kind: MoveKind
  // How long the move takes, in seconds.
  seconds: number
  // Where slides and wipes come from. Missing means the left (or the top for drop).
  side?: Side
}

// A move that keeps going while it shows (pro: Emphasis, Loop animation).
export type LoopKind = 'float' | 'pulse' | 'wiggle' | 'turn' | 'swing' | 'blink' | 'zoom'

export interface Loop {
  kind: LoopKind
  // Seconds for one round of it.
  seconds: number
}

// When a thing shows in its scene and how it comes and goes. Missing means it shows the whole scene
// without moving.
export interface LayerMotion {
  // Seconds after the scene starts that it comes in.
  start: number
  // Seconds after the scene starts that it is gone. Null means it stays until the scene ends.
  end: number | null
  enter: Move | null
  exit: Move | null
  loop?: Loop | null
}

// How one scene changes into the next (pro: Transition).
export type ChangeKind =
  | 'cut' // no change, the next scene is just there
  | 'fade'
  | 'dark' // fades through black
  | 'light' // fades through white
  | 'slide' // the new scene slides in over the old one
  | 'push' // the new scene pushes the old one out
  | 'uncover' // the old scene slides away, showing the new one under it
  | 'wipe'
  | 'circle' // a growing circle from the middle
  | 'zoom'
  | 'blur'
  | 'split' // opens from the middle like doors
  | 'blinds'
  | 'clock' // a hand sweeping round like a clock
  | 'flip'
  | 'squares' // the new scene appears in little squares

export interface SceneChange {
  kind: ChangeKind
  seconds: number
  side?: Side
}

export interface Scene {
  // How long the scene lasts, in seconds, scene change included.
  seconds: number
  // How this scene comes in after the one before it. Missing means a cut.
  change?: SceneChange | null
}

export interface VideoSettings {
  // Each scene's settings, by the id of its page. A page with none gets the usual length.
  scenes: Record<string, Scene>
  frameRate?: number
}
