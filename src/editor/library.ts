import { t } from '../i18n/i18n.ts'
import { keepBlobs, unpackBlob, type Kept } from './blobStore.ts'
import { createDesignId } from './document.ts'
import { renameProject } from './project.ts'
// "Your designs": every design is kept in the browser (IndexedDB) as you work, so closing the
// tab or the design never loses anything. The list holds small summaries with a preview; each
// design's full project is stored separately and only read when it's opened.
// Earlier versions: for every ten minutes of work, how the design looked at the end of them is kept
// as well, so going back to how it looked this morning (or before a change that went wrong) is
// always possible.

export interface SavedDesign {
  id: string
  name: string
  width: number
  height: number
  // When it was last changed, in milliseconds since 1970.
  updatedAt: number
  thumbnail: Blob
}

const DB_NAME = 'pixel-studio'
// "My layouts": designs kept to start new ones from (pro programs call these templates). They
// live in a database of their own, so they never mix with the designs being worked on.
const LAYOUTS_DB = 'pixel-studio-my-layouts'
// 2 adds earlier versions of designs.
const DB_VERSION = 2
const SUMMARIES = 'designs'
const PROJECTS = 'projects'
const VERSIONS = 'versions'
const BY_DESIGN = 'design'

// Each version holds the last of this much work, and only this many are kept.
export const VERSION_EVERY_MS = 10 * 60_000
export const MAX_VERSIONS = 20

export interface DesignVersion {
  key: number
  designId: string
  savedAt: number
  thumbnail: Blob
}

// How a summary is kept (see blobStore.ts).
type StoredDesign = Omit<SavedDesign, 'thumbnail'> & { thumbnail: Kept }

interface StoredVersion extends Omit<DesignVersion, 'key' | 'thumbnail'> {
  key?: number
  thumbnail: Kept
  project: Kept
  // When the stretch of work this version holds began; later saves in it replace the version.
  startedAt: number
  // Kept on purpose (before going back to another version): later saves never replace it.
  fixed?: boolean
}

// 'auto' keeps the latest of each stretch of work, 'keep' always adds a version that stays as it
// is, and 'none' leaves the versions alone.
export type VersionKeeping = 'auto' | 'keep' | 'none'

// Says in plain words why the browser wouldn't keep a design.
export class StorageError extends Error {}

const opening = new Map<string, Promise<IDBDatabase>>()

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new StorageError(t('Saving was stopped.')))
  })
}

function describe(error: unknown): StorageError {
  if (error instanceof StorageError) return error
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new StorageError(t('This browser is out of space for designs. Delete designs you no longer need from the start screen.'))
  }
  return new StorageError(t("This browser isn't letting Pixel Studio keep designs (it may be a private window)."))
}

function database(name = DB_NAME): Promise<IDBDatabase> {
  let open = opening.get(name)
  if (!open) {
    open = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') throw new StorageError(t("This browser can't keep designs."))
      const req = indexedDB.open(name, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(SUMMARIES)) db.createObjectStore(SUMMARIES, { keyPath: 'id' })
        if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS)
        if (!db.objectStoreNames.contains(VERSIONS)) db.createObjectStore(VERSIONS, { keyPath: 'key', autoIncrement: true }).createIndex(BY_DESIGN, 'designId')
      }
      req.onsuccess = () => {
        const db = req.result
        // Another tab with a newer Pixel Studio needs the database; step aside and reopen later.
        db.onversionchange = () => {
          db.close()
          opening.delete(name)
        }
        resolve(db)
      }
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new StorageError(t('Pixel Studio is open in another tab that needs to be reloaded first.')))
    }).catch((error: unknown) => {
      // Try again next time; the problem may go away (say, after freeing up space).
      opening.delete(name)
      throw describe(error)
    })
    opening.set(name, open)
  }
  return open
}

// Newest first.
export async function listDesigns(name = DB_NAME): Promise<SavedDesign[]> {
  const db = await database(name)
  const designs = await request(db.transaction(SUMMARIES).objectStore(SUMMARIES).getAll() as IDBRequest<StoredDesign[]>)
  return designs.map((design) => ({ ...design, thumbnail: unpackBlob(design.thumbnail) })).sort((a, b) => b.updatedAt - a.updatedAt)
}

// Keeps the design, and (for designs being worked on) its earlier versions (see VersionKeeping).
export async function saveDesign(summary: SavedDesign, project: Blob, name = DB_NAME, keeping: VersionKeeping = name === DB_NAME ? 'auto' : 'none'): Promise<void> {
  try {
    const db = await database(name)
    await keepBlobs([project, summary.thumbnail], async ([project, thumbnail]) => {
      const tx = db.transaction(keeping === 'none' ? [SUMMARIES, PROJECTS] : [SUMMARIES, PROJECTS, VERSIONS], 'readwrite')
      const finished = done(tx)
      // What went wrong is told by the last step, also when an earlier one already failed.
      finished.catch(() => {})
      const kept: StoredDesign = { ...summary, thumbnail }
      tx.objectStore(SUMMARIES).put(kept)
      tx.objectStore(PROJECTS).put(project, summary.id)
      if (keeping !== 'none') await keepVersion(tx.objectStore(VERSIONS), kept, project, keeping === 'keep')
      await finished
    })
  } catch (error) {
    throw describe(error)
  }
}

async function keepVersion(versions: IDBObjectStore, summary: StoredDesign, project: Kept, fixed: boolean) {
  const keys = await request(versions.index(BY_DESIGN).getAllKeys(summary.id) as IDBRequest<number[]>)
  const newest = keys.length ? await request(versions.get(keys[keys.length - 1]) as IDBRequest<StoredVersion | undefined>) : undefined
  const version = { designId: summary.id, savedAt: summary.updatedAt, thumbnail: summary.thumbnail, project }
  if (!fixed && newest && !newest.fixed && summary.updatedAt - newest.startedAt < VERSION_EVERY_MS) {
    versions.put({ ...newest, ...version } satisfies StoredVersion)
    return
  }
  versions.add({ ...version, startedAt: summary.updatedAt, ...(fixed ? { fixed } : {}) } satisfies StoredVersion)
  // Keys only grow, so the first ones are the oldest.
  for (const key of keys.slice(0, Math.max(0, keys.length + 1 - MAX_VERSIONS))) versions.delete(key)
}

// Newest first, without their projects.
export async function listVersions(designId: string): Promise<DesignVersion[]> {
  const db = await database()
  const stored = await request(db.transaction(VERSIONS).objectStore(VERSIONS).index(BY_DESIGN).getAll(designId) as IDBRequest<StoredVersion[]>)
  return stored.map(({ key, designId, savedAt, thumbnail }) => ({ key: key!, designId, savedAt, thumbnail: unpackBlob(thumbnail) })).sort((a, b) => b.savedAt - a.savedAt || b.key - a.key)
}

export async function loadVersion(key: number): Promise<Blob | null> {
  const db = await database()
  const stored = await request(db.transaction(VERSIONS).objectStore(VERSIONS).get(key) as IDBRequest<StoredVersion | undefined>)
  return unpackBlob(stored?.project) ?? null
}

export async function loadDesign(id: string, name = DB_NAME): Promise<Blob | null> {
  const db = await database(name)
  const project = await request(db.transaction(PROJECTS).objectStore(PROJECTS).get(id) as IDBRequest<Kept | undefined>)
  return unpackBlob(project) ?? null
}

// Gives a design another name. When it was last changed stays, so it keeps its place in the list.
export async function renameDesign(design: SavedDesign, name: string): Promise<void> {
  const project = await loadDesign(design.id)
  if (project) await saveDesign({ ...design, name }, await renameProject(project, name), DB_NAME, 'none')
}

// A second design just like it, to try something without touching the first.
export async function copyDesign(design: SavedDesign, name: string): Promise<void> {
  const project = await loadDesign(design.id)
  if (project) await saveDesign({ ...design, id: createDesignId(), name, updatedAt: Date.now() }, await renameProject(project, name))
}

export async function deleteDesign(id: string, name = DB_NAME): Promise<void> {
  const db = await database(name)
  const tx = db.transaction([SUMMARIES, PROJECTS, VERSIONS], 'readwrite')
  tx.objectStore(SUMMARIES).delete(id)
  tx.objectStore(PROJECTS).delete(id)
  const versions = tx.objectStore(VERSIONS)
  for (const key of await request(versions.index(BY_DESIGN).getAllKeys(id))) versions.delete(key)
  await done(tx)
}

// Every project kept in this browser: designs, their earlier versions and layouts.
export async function listStoredProjects(): Promise<Blob[]> {
  const projects: Blob[] = []
  for (const name of [DB_NAME, LAYOUTS_DB]) {
    const db = await database(name)
    const tx = db.transaction([PROJECTS, VERSIONS])
    const [current, earlier] = await Promise.all([request(tx.objectStore(PROJECTS).getAll() as IDBRequest<Kept[]>), request(tx.objectStore(VERSIONS).getAll() as IDBRequest<StoredVersion[]>)])
    projects.push(...[...current, ...earlier.map((version) => version.project)].map((kept) => unpackBlob(kept)))
  }
  return projects
}

// My layouts: kept the same way as designs, in their own place.
export const listMyLayouts = () => listDesigns(LAYOUTS_DB)
export const saveMyLayout = (summary: SavedDesign, project: Blob) => saveDesign(summary, project, LAYOUTS_DB)
export const loadMyLayout = (id: string) => loadDesign(id, LAYOUTS_DB)
export const deleteMyLayout = (id: string) => deleteDesign(id, LAYOUTS_DB)
