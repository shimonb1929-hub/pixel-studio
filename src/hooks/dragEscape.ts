// Esc in the middle of a drag drops it, and nothing else hears that key: not a menu or a picked thing
// behind it, and not the click that comes when the mouse or finger is let go. Gives back what stops
// listening, for when the drag ends by itself.
export function onDragEscape(cancel: () => void): () => void {
  const off = () => window.removeEventListener('keydown', onKeyDown, true)
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    off()
    cancel()
    swallowNextClick()
  }
  window.addEventListener('keydown', onKeyDown, true)
  return off
}

function swallowNextClick() {
  const swallow = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
  }
  const letGo = () => {
    window.removeEventListener('pointerup', letGo, true)
    window.removeEventListener('pointercancel', letGo, true)
    window.addEventListener('click', swallow, true)
    // The click, if there is one, comes right after letting go.
    window.setTimeout(() => window.removeEventListener('click', swallow, true), 0)
  }
  window.addEventListener('pointerup', letGo, true)
  window.addEventListener('pointercancel', letGo, true)
}
