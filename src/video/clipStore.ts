import type { EditorDocument } from '../editor/types.ts'
import { encodeProject, projectClipIds } from '../editor/project.ts'
import { listStoredProjects, StorageError } from '../editor/library.ts'
import { keepBlobs, unpackBlob, type Kept } from '../editor/blobStore.ts'
import { t } from '../i18n/i18n.ts'
import { clipData, clipFiles, clipKept } from './clips.ts'

// Video files are big, so designs kept in this browser don't each hold their own copy: every file is
// kept once, here, and designs (and their earlier versions) name the ones they use.

const DB = 'pixel-studio-clips'
const CLIPS = 'clips'
// A file no design uses is let go of only after this long, as another tab may be about to use it.
const SPARE_MS = 24 * 3600_000

interface StoredClip {
  data: Kept
  addedAt: number
}

let opening: Promise<IDBDatabase> | null = null

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(CLIPS)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }).catch((error: unknown) => {
    opening = null
    throw error
  })
  return opening
}

function store(db: IDBDatabase, mode: IDBTransactionMode) {
  const tx = db.transaction(CLIPS, mode)
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
  return { clips: tx.objectStore(CLIPS), done }
}

async function keepClips(doc: EditorDocument): Promise<void> {
  const files = clipFiles(doc)
  if (!files.length) return
  try {
    const db = await database()
    const kept = new Set(await request(store(db, 'readonly').clips.getAllKeys()))
    for (const clip of files) {
      if (kept.has(clip.id)) continue
      await keepBlobs([clipData(clip)], async ([data]) => {
        const { clips, done } = store(db, 'readwrite')
        clips.put({ data, addedAt: Date.now() } satisfies StoredClip, clip.id)
        await done
      })
      const copy = await loadClip(clip.id)
      if (copy) clipKept(clip.id, copy)
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') throw new StorageError(t('This browser is out of space for the video clips in this design. Delete designs you no longer need, or use shorter clips.'))
    throw error
  }
}

export async function loadClip(id: string): Promise<Blob | null> {
  try {
    const stored = await request(store(await database(), 'readonly').clips.get(id) as IDBRequest<StoredClip | undefined>)
    return unpackBlob(stored?.data) ?? null
  } catch {
    return null
  }
}

// A design as a project to keep in this browser, with its video files kept beside it.
export async function encodeKept(doc: EditorDocument): Promise<Blob> {
  await keepClips(doc)
  return encodeProject(doc, true)
}

// Lets go of video files no kept design uses anymore. Only when the app starts, as Undo can bring a
// clip back while a design is open.
export async function tidyClips(): Promise<void> {
  try {
    if (!('databases' in indexedDB) || !(await indexedDB.databases()).some((d) => d.name === DB)) return
    const db = await database()
    const ids = await request(store(db, 'readonly').clips.getAllKeys())
    if (!ids.length) return
    const used = new Set<string>()
    for (const project of await listStoredProjects()) for (const id of await projectClipIds(project)) used.add(id)
    for (const id of ids) {
      if (used.has(String(id))) continue
      const { clips, done } = store(db, 'readwrite')
      const stored = await request(clips.get(id) as IDBRequest<StoredClip | undefined>)
      if (stored && Date.now() - stored.addedAt > SPARE_MS) clips.delete(id)
      await done
    }
  } catch (error) {
    // Nothing is lost: the files stay for the next time.
    console.warn('Spare video clips not cleared', error)
  }
}
