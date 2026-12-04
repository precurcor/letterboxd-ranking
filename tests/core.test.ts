import { describe, expect, it } from 'vitest'
import 'fake-indexeddb/auto'
import { bins, elo, expected, project, slider, stars } from '../src/domain/elo'
import { fit, startDraft } from '../src/domain/estimator'
import { empty } from '../src/domain/types'
import {
  acceptDraft,
  advance,
  draftVote,
  editFilm,
  importLibrary,
  newFilm,
  undo,
  vote,
} from '../src/application/library'
import { read, write } from '../src/adapters/storage'
import { csvTarget, readSheets } from '../src/adapters/csv'
import { backup, restore } from '../src/adapters/backup'
export const film = (id: string, r = 3) =>
  newFilm({ title: id, year: 2000, uri: '', tmdb: '', imdb: '', stars: r }, id)
const lib = () => ({ ...empty(), films: [film('a', 5), film('b', 4)] })
describe('precise Elo', () => {
  it('maps all half-star centres, rounds ties upward and clamps display only', () => {
    for (const b of bins) expect(stars(elo(b))).toBe(b)
    expect(stars(1449.999)).toBe(3)
    expect(stars(1450)).toBe(3.5)
    expect(stars(-400)).toBe(0.5)
    expect(stars(2e6)).toBe(5)
  })
  it('uses exact K, ordinary, strong, draw and upset deltas', () => {
    const apply = (x: number, a = 1600, b = 1600) =>
      project(a, b, slider(x), 64, [false, false], null)
    expect(apply(-0.5)).toEqual([1632, 1568])
    expect(apply(-1)).toEqual([1664, 1536])
    expect(apply(0)).toEqual([1600, 1600])
    expect(apply(0.5, 1800, 1600)[0]).toBeCloseTo(1800 - 48.6238, 3)
    expect(apply(0, 1800, 1600)[0]).toBeLessThan(1800)
    expect(apply(1)).toEqual(apply(-1).reverse())
    expect(expected(1e300, -1e300)).toBe(1)
    expect(expected(-1e300, 1e300)).toBe(0)
  })
  it('freezes locked anchors and applies real bounds independently', () => {
    expect(project(1800, 1800, slider(-1), 64, [false, false], [0.5, 5])).toEqual([1800, 1736])
    expect(project(1800, 1800, slider(-1), 64, [true, false], null)).toEqual([1800, 1736])
  })
})
it('commits the preview, records draws, skips without voting and reverses actions exactly', () => {
  const s = advance(lib()),
    pair = s.pair!,
    scores = pair.map((id) => s.films.find((f) => f.id === id)!.elo!) as [number, number]
  const preview = project(...scores, slider(0), 64, [false, false], null)
  const next = vote(s, pair, slider(0), 'fixture')
  expect(next.votes[0].after).toEqual(preview)
  expect(advance(next).votes).toEqual(next.votes)
  const edit = editFilm(next, 'a', { locked: true }, 'lock')
  expect(() => editFilm(edit, 'a', { elo: 900 }, 'manual')).toThrow()
  expect(undo(edit)).toEqual(next)
  expect(undo(next)).toEqual(s)
})
it('fits finite monotone estimates against a frozen snapshot', () => {
  const s = lib(),
    d = startDraft(film('new'), undefined, s.films),
    state = { ...s, draft: d }
  expect(fit(d).rating).toBe(1700)
  const v = draftVote(state, slider(-0.5))
  expect(fit(v.draft!).rating).toBeGreaterThan(1700)
  const all = (score: number) => ({
    ...d,
    evidence: Array.from({ length: 20 }, () => ({ s: score, w: 2, anchor: 'a' })),
  })
  expect(fit(all(0)).rating).toBeLessThan(1700)
  expect(fit(all(1)).rating).toBeGreaterThan(1700)
  expect(Number.isFinite(fit(all(1)).rating)).toBe(true)
  const est = fit(v.draft!).rating,
    accepted = acceptDraft(v, stars(est))
  expect(accepted.films.at(-1)?.elo).toBe(est)
  expect(accepted.films.slice(0, 2)).toEqual(s.films)
  expect(accepted.votes).toEqual([])
  expect(undo(accepted)).toEqual(v)
  expect(acceptDraft(v, 1).films.at(-1)?.elo).toBe(1000)
})
it('handles CSV quoting, Unicode, duplicate ratings, watched enrichment and conflicts', () => {
  const csv = (text: string) => readSheets([{ text, watched: false }])
  const p = csv(
    '\uFEFFTitle,Year,Rating,Rating10\r\n"Café, ""2""\nfilm",2001,4,8\r\nOther,2002,2,4\r\nOther,2002,2,4\r\nBad,2002,4,4',
  )
  expect(p.rows[0].title).toBe('Café, "2"\nfilm')
  expect(p.skipped).toBe(1)
  expect(p.duplicates).toBe(1)
  const s = importLibrary(lib(), p)
  expect(s.votes).toEqual([])
  expect(s.films).toHaveLength(2)
  expect(importLibrary(s, csv('Title,Year\nOther,2002\nNew,2004')).films).toHaveLength(3)
  expect(csv('Title,Year,Rating\nA,2000,2\nA,2000,3').conflicts).toBe(1)
  expect(() => csvTarget.encode([{ ...p.rows[0], title: '=1+2' }])).toThrow()
  expect(csvTarget.encode(p.rows)[0]).toContain('"Café, ""2""\nfilm"')
})
it('validates backup references, schema and undo before restore', () => {
  const s = advance(lib()),
    updated = vote(s, s.pair!, slider(-0.5), 'test')
  expect(restore(backup(updated))).toEqual(updated)
  for (const v of [
    { ...s, version: 3 },
    { ...s, pair: ['missing', 'b'] },
    { ...s, films: [s.films[0], s.films[0]] },
  ])
    expect(() => restore(JSON.stringify(v))).toThrow()
})
it('persists reloads and rejects a competing stale write atomically', async () => {
  const db = 'test-' + crypto.randomUUID(),
    initial = await read(db)
  const s = lib()
  await write(initial.revision, s, db)
  expect((await read(db)).library).toEqual(s)
  await expect(write(initial.revision, empty(), db)).rejects.toThrow(/Another tab/)
  expect((await read(db)).library).toEqual(s)
})
it('re-estimates a rated film only upon acceptance and restores the old baseline and draft on undo', () => {
  const s = lib(),
    f = s.films[0],
    d = startDraft(f, f, s.films)
  expect(d.prior).toBe(f.elo)
  expect(d.anchors.map((a) => a.id)).toEqual(['b'])
  expect(() => startDraft(f, { ...f, locked: true }, s.films)).toThrow(/Unlock/)
  const skipped = draftVote({ ...s, draft: d }, null)
  expect(skipped.films).toEqual(s.films)
  expect(skipped.draft!.evidence).toHaveLength(0)
  const voted = draftVote(skipped, slider(0.5))
  expect(voted.draft!.evidence[0].s).toBe(1)
  const accepted = acceptDraft(voted, 2)
  expect(accepted.films[0].baseline).toBe(5)
  expect(accepted.films[1]).toEqual(s.films[1])
  expect(undo(restore(backup(accepted)))).toEqual(voted)
})
it('restores earlier version-one snapshots without comparison filters', () => {
  const s = lib(),
    old: Partial<typeof s> = { ...s }
  delete old.filters
  expect(restore(JSON.stringify(old))).toEqual(s)
})
