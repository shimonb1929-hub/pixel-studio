import type { Piece } from './pixels.ts'
import type { Things } from './things.ts'
import { t } from '../i18n/i18n.ts'

// Pixel Studio keeps its own copy of what you copied: whole things as they are (words stay words),
// or the part of a picture inside a selected area, with where it came from, so pasting puts it back
// in the same spot. It also tries to put a picture (and the words, when it's all words) on the
// computer's clipboard, so you can paste into other programs.
export interface Clip {
  // How it looks, and where that sits in the design.
  picture: Piece
  // Whole things, when no area was selected.
  things?: Things
  // The words, when there's nothing but words.
  text?: string | null
  // The same words as a web page, so they keep their looks in other programs.
  html?: string | null
}

let internal: Clip | null = null
// Whether it has reached the computer's clipboard yet.
let systemCopy: 'pending' | 'written' | 'failed' = 'failed'
// Leaving the window means something may have been copied in another program since.
let leftSinceCopy = false

if (typeof window !== 'undefined') window.addEventListener('blur', () => (leftSinceCopy = true))

export function getClipboard(): Clip | null {
  return internal
}

// Whether what was copied here is surely the latest thing copied.
export function clipboardIsOurs(): boolean {
  return internal !== null && !leftSinceCopy
}

export function setClipboard(clip: Clip): void {
  internal = clip
  leftSinceCopy = false
  systemCopy = 'pending'
  void writeSystemClipboard(clip.picture.canvas, clip.text, clip.html).then((ok) => {
    if (internal === clip) systemCopy = ok ? 'written' : 'failed'
  })
}

// When something is pasted from the computer's clipboard, works out whether it's really Pixel
// Studio's own last copy (which should go back where it came from). Call it the moment the paste
// happens: the returned check uses the clipboard state of that moment, even after a pasted picture
// has taken a while to decode. It's given the picture's size, or null when only words were pasted.
export function ownCopyCheck(): (size: { width: number; height: number } | null) => Clip | null {
  const clip = internal
  const state = systemCopy
  const left = leftSinceCopy
  return (size) => {
    if (!clip) return null
    // Copying to the computer's clipboard takes a moment, or may not be allowed. Until it's
    // there, a quick Ctrl+V brings back whatever was copied before, so the latest copy here wins,
    // unless you've been to another program since.
    if (state !== 'written') return left ? null : clip
    const { canvas } = clip.picture
    return size && canvas.width === size.width && canvas.height === size.height ? clip : null
  }
}

async function writeSystemClipboard(canvas: HTMLCanvasElement, text?: string | null, html?: string | null): Promise<boolean> {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false
    const blob = new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Could not copy')))), 'image/png'),
    )
    const parts: Record<string, Blob | Promise<Blob>> = { 'image/png': blob }
    if (text) parts['text/plain'] = new Blob([text], { type: 'text/plain' })
    if (html) parts['text/html'] = new Blob([html], { type: 'text/html' })
    await navigator.clipboard.write([new ClipboardItem(parts)])
    return true
  } catch {
    // Some browsers don't allow this; copying still works inside Pixel Studio.
    return false
  }
}

// Puts a finished picture on the computer's clipboard, for pasting into a message or a document.
export function copyPicture(canvas: HTMLCanvasElement): Promise<boolean> {
  return writeSystemClipboard(canvas)
}

export interface Incoming {
  files: File[]
  text: string
  html: string
}

// What's on the computer's clipboard right now, for a Paste button (Ctrl+V brings it along by
// itself). The browser may ask first. Null when it can't be read.
export async function readSystemClipboard(): Promise<Incoming | null> {
  try {
    if (!navigator.clipboard?.read) {
      const text = await navigator.clipboard.readText()
      return { files: [], text, html: '' }
    }
    const incoming: Incoming = { files: [], text: '', html: '' }
    for (const item of await navigator.clipboard.read()) {
      const picture = item.types.find((type) => type.startsWith('image/'))
      if (picture) incoming.files.push(new File([await item.getType(picture)], 'clipboard', { type: picture }))
      if (item.types.includes('text/plain')) incoming.text += await (await item.getType('text/plain')).text()
      if (item.types.includes('text/html')) incoming.html += await (await item.getType('text/html')).text()
    }
    return incoming
  } catch {
    return null
  }
}
