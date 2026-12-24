import { describe, expect, it } from 'vitest'
import { actionBlocker, NEEDS_DOCUMENT_HINT, searchActions, searchEverything, type Action } from './actions.ts'

const noop = () => {}

const ACTIONS: Action[] = [
  { id: 'new', group: 'Design', title: 'New design…', description: 'Start a fresh, empty design.', keywords: ['blank', 'create'], run: noop },
  { id: 'open', group: 'Design', title: 'Open a picture…', description: 'Pick a picture from your computer.', keywords: ['photo', 'upload', 'import'], run: noop },
  { id: 'download', group: 'Design', title: 'Download…', description: 'Save your design as a PNG or JPG picture.', keywords: ['save', 'export', 'share'], needsDocument: true, run: noop },
  { id: 'zoom-in', group: 'View', title: 'Zoom in', description: 'See your design bigger.', keywords: ['bigger', 'closer', 'magnify'], needsDocument: true, run: noop },
  { id: 'zoom-out', group: 'View', title: 'Zoom out', description: 'See your design smaller.', keywords: ['smaller', 'farther'], needsDocument: true, run: noop },
  { id: 'actual', group: 'View', title: 'Actual size (100%)', description: 'Show the real size.', keywords: ['real', 'original'], needsDocument: true, run: noop },
]

const ids = (query: string) => searchActions(ACTIONS, query).map((a) => a.id)

describe('searchActions', () => {
  it('returns everything for an empty search', () => {
    expect(ids('')).toEqual(ACTIONS.map((a) => a.id))
    expect(ids('   ')).toEqual(ACTIONS.map((a) => a.id))
  })

  it('finds actions by everyday words', () => {
    expect(ids('save')[0]).toBe('download')
    expect(ids('bigger')[0]).toBe('zoom-in')
    expect(ids('photo')[0]).toBe('open')
    expect(ids('100')[0]).toBe('actual')
  })

  it('ranks title matches above keyword matches', () => {
    expect(ids('zoom')).toEqual(['zoom-in', 'zoom-out'])
  })

  it('needs every word to match', () => {
    expect(ids('zoom out')).toEqual(['zoom-out'])
    expect(ids('zoom banana')).toEqual([])
  })

  it('ignores case and accents', () => {
    expect(ids('DOWNLOAD')[0]).toBe('download')
    expect(ids('dówn')[0]).toBe('download')
  })

  it('matches a single letter only at the start of a word', () => {
    expect(ids('w')).toEqual([])
    expect(ids('d')).toEqual(['download', 'new'])
  })

  it('lets little words in a sentence go unmatched', () => {
    expect(ids('make it bigger')[0]).toBe('zoom-in')
    expect(ids('save my design')[0]).toBe('download')
    expect(ids('zoom in')).toEqual(['zoom-in', 'zoom-out'])
    // Little words alone still have to match.
    expect(ids('it the')).toEqual([])
  })

  it('puts a title that starts with what was typed first', () => {
    const undo: Action = { id: 'undo', group: 'Edit', title: 'Undo zoom out', description: 'Take back your last change.', keywords: ['undo'], run: noop }
    expect(searchActions([undo, ...ACTIONS], 'zoom out').map((a) => a.id)).toEqual(['zoom-out', 'undo'])
  })
})

describe('searchEverything', () => {
  const goal = (id: string, title: string, keywords: string[], leadsTo?: string): Action => ({ id, goal: true, leadsTo, group: 'Tools', title, description: '', keywords, run: noop })
  const GOALS = [
    goal('goal-bend', 'Bend words or put them around a circle', ['curve', 'curved text'], 'none'),
    goal('goal-share', 'Send my design to someone', ['share'], 'download'),
    ...Array.from({ length: 6 }, (_, i) => goal(`goal-many-${i}`, 'Print many cards', ['cards'])),
  ]
  const found = (query: string) => searchEverything(ACTIONS, GOALS, query).map((a) => a.id)

  it('finds how to do what no single action does', () => {
    expect(found('curve text')).toEqual(['goal-bend'])
    expect(found('put words around a circle')).toEqual(['goal-bend'])
  })

  it('leaves out ways to do what is already in the list, and never lists many', () => {
    expect(found('share')).toEqual(['download'])
    expect(found('cards')).toHaveLength(4)
  })

  it('lists only the actions before anything is typed', () => {
    expect(found('')).toEqual(ACTIONS.map((a) => a.id))
  })

  it('puts the very word before longer words that start like it', () => {
    const shapes: Action = { ...ACTIONS[0], id: 'shapes', title: 'More shapes', keywords: ['star'] }
    const start: Action = { ...ACTIONS[0], id: 'start', title: 'New design', keywords: ['start'] }
    expect(searchActions([start, shapes], 'star').map((a) => a.id)).toEqual(['shapes', 'start'])
  })
})

describe('actionBlocker', () => {
  it('turns off design actions until a design is open', () => {
    const download = ACTIONS[2]
    expect(actionBlocker(download, false)).toBe(NEEDS_DOCUMENT_HINT)
    expect(actionBlocker(download, true)).toBeNull()
    expect(actionBlocker(ACTIONS[0], false)).toBeNull()
  })

  it('explains other reasons an action is off', () => {
    const undo: Action = { ...ACTIONS[0], id: 'undo', needsDocument: true, disabledReason: 'Nothing to undo yet.' }
    expect(actionBlocker(undo, false)).toBe(NEEDS_DOCUMENT_HINT)
    expect(actionBlocker(undo, true)).toBe('Nothing to undo yet.')
  })
})
