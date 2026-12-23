import { useSyncExternalStore } from 'react'

// Which lessons were finished, kept in this browser.
const KEY = 'pixel-studio-lessons-done'
const listeners = new Set<() => void>()
let kept: string[] | null = null

function read(): string[] {
  if (kept) return kept
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    kept = Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []
  } catch {
    kept = []
  }
  return kept
}

export function markDone(id: string) {
  if (read().includes(id)) return
  kept = [...read(), id]
  try {
    localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Private windows may not keep it; it still counts until the page is closed.
  }
  for (const listener of listeners) listener()
}

export function useDoneLessons(): string[] {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, read)
}
