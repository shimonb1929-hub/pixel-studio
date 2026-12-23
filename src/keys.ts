export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

const MODIFIER_LABELS = {
  mod: isMac ? 'Cmd' : 'Ctrl',
  alt: isMac ? 'Option' : 'Alt',
  shift: 'Shift',
}

export const ALT_LABEL = MODIFIER_LABELS.alt
export const MOD_LABEL = MODIFIER_LABELS.mod

// shortcut('mod', 'shift', 'E') -> "Ctrl+Shift+E" (or "Cmd+Shift+E" on a Mac)
export function shortcut(...parts: string[]): string {
  return parts.map((part) => MODIFIER_LABELS[part as keyof typeof MODIFIER_LABELS] ?? part).join('+')
}

// Inputs that aren't for typing, like sliders, shouldn't swallow shortcuts such as Ctrl+Z.
const NON_TEXT_INPUTS = new Set(['range', 'checkbox', 'radio', 'button', 'color', 'file'])

// What was reached with the Tab key, if anything. Noted when it gets the focus: once a key is
// pressed, browsers can't tell a button reached with the keyboard from one that was clicked.
let tabbedTo: HTMLElement | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('focusin', (event) => {
    tabbedTo = event.target instanceof HTMLElement && event.target.matches(':focus-visible') ? event.target : null
  }, true)
}

// True when someone went to a button with the keyboard: Enter then presses it, and doesn't also
// finish something else on the design. A button that was only clicked doesn't count.
export function isFocusedButton(target: EventTarget | null): boolean {
  return tabbedTo !== null && target === tabbedTo && tabbedTo.matches('button, a[href]')
}

// True when someone went to a box to tick with the keyboard: only Space can tick it.
export function isFocusedTick(target: EventTarget | null): boolean {
  return tabbedTo !== null && target === tabbedTo && tabbedTo.matches('input[type="checkbox"], input[type="radio"]')
}

// True when keys pressed should go into a text box rather than trigger shortcuts.
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type)
}
