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
  | 'zoomout' // slowly moves away
  | 'panleft' // the view slides slowly to one side, for photos (pro: Pan)
  | 'panright'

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
  // Travels along a path for all the time it shows (pro: Motion path).
  travel?: Travel | null
  // Set when the scene was cut in two while it showed: how long it showed in the scenes before this
  // one and shows in those after, so moves that take all its time go on smoothly over the cut.
  // `enterOver` and `exitOver` are set when the cut fell in the middle of coming in or going out, so
  // that move is timed over the whole show too, and each piece plays its own part of it.
  cut?: { before: number; after: number; enterOver?: true; exitOver?: true } | null
}

// A video clip of your own on the page. The layer's pixels show one moment of it, and in the video
// its frames play from when the thing comes in.
export interface VideoClip {
  // Names the file, so a design (and its earlier versions) keeps it only once.
  id: string
  // The video file as it was picked.
  data: Blob
  // How long the whole file is, in seconds.
  duration: number
  // Whether it has a sound of its own.
  sound: boolean
  // Where in the file it starts playing, and how many seconds of the file play (null: to its end).
  from: number
  length: number | null
  // 1 as it was filmed, 2 twice as fast, 0.5 slow motion.
  speed: number
  // 0 silent to 1 as it is (up to 2 louder).
  volume: number
  // Starts over when it ends, for as long as it shows (pro: Loop).
  again?: boolean
}

export type TravelKind =
  | 'across' // straight across the page
  | 'wave' // across, going up and down like a bird
  | 'arc' // across in a high curve, like a thrown ball
  | 'zigzag'
  | 'loop' // a loop-the-loop where it is, and back to its place
  | 'in' // comes from outside the page to its place
  | 'out' // goes from its place out of the page

// A path to travel: toward `side` (left, right, up or down).
export interface Travel {
  kind: TravelKind
  side: Side
  // Turns to face the way it goes, like a plane (pro: Orient to path).
  face?: boolean
}

// How one scene changes into the next (pro: Transition).
export type ChangeKind =
  | 'cut' // no change, the next scene is just there
  | 'fade'
  | 'glide' // things in both scenes move from where they were to where they are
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

// One word heard in a voice, with when it is said, in seconds from the start of the sound file.
export interface SpokenWord {
  text: string
  start: number
  end: number
}

// Music or a voice, playing along with the video (pro: Audio track).
export interface Sound {
  id: string
  name: string
  kind: 'music' | 'voice'
  // The sound file as it was picked or recorded.
  data: Blob
  // How long the whole file is, in seconds.
  duration: number
  // When it starts in the video, in seconds.
  start: number
  // Where in the file it starts playing, and how many seconds of it play (null: to its end).
  from: number
  length: number | null
  // Plays that part again and again (pro: Loop), until this moment of the video, or its end.
  again?: boolean
  until?: number | null
  // Where in the part it begins, once, when it plays again and again and was cut in two.
  skip?: number
  // The sound it was cut from, so a talking character goes on speaking with every piece.
  piece?: string
  // 0 silent to 1 as it is (up to 2 louder).
  volume: number
  // Seconds it takes to come up at the start and go down at the end.
  fadeIn: number
  fadeOut: number
  // Music: gets quieter by itself while a voice speaks (pro: Ducking).
  quieter?: boolean
  // Voices: the words heard in it, once Words from speech has listened to it.
  words?: SpokenWord[]
  // Voices: the mouth shape for every 30th of a second of the file, for talking characters.
  lips?: string
  // Voices: how the face moves with the voice, 10 times a second (see lips.ts).
  face?: string
}

export type CaptionLook = 'clean' | 'box' | 'lights' | 'pop' | 'karaoke'
export type CaptionPlace = 'bottom' | 'middle' | 'top'

// How the words heard in voices show on the video (pro: Captions, Subtitles).
export interface CaptionSettings {
  look: CaptionLook
  place: CaptionPlace
  // Height of the letters as a share of the video's height.
  size: number
  color: string
  // The color of the word being said, for looks that light it up.
  highlight: string
  font: string
}

export interface VideoSettings {
  // Each scene's settings, by the id of its page. A page with none gets the usual length.
  scenes: Record<string, Scene>
  frameRate?: number
  sounds?: Sound[]
  // Missing or null: words heard in voices don't show.
  captions?: CaptionSettings | null
}
