import { expect, it, vi } from 'vitest'
import { backup, restore } from '../src/adapters/backup'
import {
  availableAnchor,
  importLibrary,
  advance,
  changed,
  draftVote,
  editFilm,
  setRemoved,
  undo,
  vote,
} from '../src/application/library'
import { movieId, posterCandidates } from '../src/application/posters'
import type { MetadataProvider, MovieMatch } from '../src/application/providers'
import { startDraft } from '../src/domain/estimator'
import { empty } from '../src/domain/types'
import { film } from './fixtures/model'

it('removal survives backup, preserves exact undo, and skips regular and active draft pairings', () => {
  const films = [film('A'), film('B'), film('C')]
  const draft = startDraft(film('new'), undefined, films)
  const initial = draftVote({ ...empty(), films, draft }, { s: 0.5, w: 1 })
  const target = availableAnchor(initial)!.id
  const before = editFilm(initial, target, { elo: 1423.456789 }, 'manual rating')
  const removed = setRemoved(before, target, true)
  expect(removed.votes).toEqual(before.votes)
  expect(removed.draft).toEqual(before.draft)
  expect(changed(removed.films.find((f) => f.id === target)!)).toBe(false)
  expect(advance(removed).pair).not.toContain(target)
  expect(availableAnchor(removed)!.id).not.toBe(target)
  expect(draftVote(removed, { s: 1, w: 1 }).draft?.seen.at(-1)).not.toBe(target)
  expect(restore(backup(removed))).toEqual(removed)
  expect(undo(removed)).toEqual(before)
  expect(() => editFilm(removed, target, { elo: 1400 }, 'manual rating')).toThrow()
  expect(setRemoved(removed, target, false).films).toEqual(before.films)
  expect(() =>
    setRemoved(editFilm(before, target, { locked: true }, 'lock'), target, true),
  ).toThrow(/Unlock/)
})
it('older backups default to list view and active films', () => {
  const s = { ...empty(), films: [film('A')] }
  const raw = JSON.parse(backup(s))
  delete raw.settings.showFilmRemoval
  delete raw.settings.dashboardView
  delete raw.settings.dashboardMetric
  expect(restore(JSON.stringify(raw))).toEqual(s)
})
const movie = (tmdb: string, title: string, year = 2001, originalTitle = title): MovieMatch => ({
  title,
  year,
  tmdb,
  originalTitle,
  poster: '',
  imdb: '',
  uri: '',
})
function provider(matches: MovieMatch[], complete = true): MetadataProvider {
  return {
    search: vi.fn(async () => ({ matches, complete })),
    findImdb: vi.fn(async () => null),
    details: vi.fn(),
    alternativeTitles: vi.fn(async () => []),
  }
}
it('matches a unique original title and year among noisy results, leaving same-year duplicates and incomplete pages for review', async () => {
  const m = movie('8', 'A New Dawn', 2001, 'À l’aube')
  for (const [p, exact] of [
    [provider([movie('1', 'Other'), m]), m],
    [provider([m, { ...m, tmdb: '9' }]), null],
    [provider([m], false), null],
  ] as const)
    expect((await posterCandidates(p, "A l'aube", 2001)).exact).toEqual(exact)
})
it('uses exact IMDb first, searches other years for review and verifies alternative titles', async () => {
  const m = movie('42', 'Overseas title')
  const p = provider([m])
  vi.mocked(p.findImdb).mockResolvedValueOnce(m)
  expect((await posterCandidates(p, 'Local title', 2001, 'tt1234567')).exact).toEqual(m)
  expect(p.search).not.toHaveBeenCalled()
  vi.mocked(p.alternativeTitles).mockResolvedValue(['Local title'])
  expect((await posterCandidates(p, 'Local title', 2001)).exact).toEqual(m)
  vi.mocked(p.search).mockResolvedValueOnce({ matches: [], complete: true })
  const near = await posterCandidates(p, 'Overseas title', 2000)
  expect(near.matches).toContainEqual(m)
  expect(near.exact).toBeNull()
  expect(movieId('https://www.themoviedb.org/movie/42-film?language=en')).toBe('42')
  expect(movieId('42')).toBe('42')
  expect(movieId('https://example.org/movie/42')).toBe('')
})

it('keeps removals on fresh and watched-only imports, including reviewed films missing from the new export', () => {
  const films = [film('A'), film('B')]
  const removed = { ...setRemoved({ ...empty(), films }, 'A', true) }
  removed.films = removed.films.map((f) =>
    f.removed ? { ...f, removed: { ...f.removed, reviewed: true } } : f,
  )
  const sheet = {
    rows: films.map((f) => ({ ...f, stars: 4 })),
    watchedOnly: false,
    skipped: 0,
    conflicts: 0,
    duplicates: 0,
    issues: [],
  }
  for (const rows of [sheet.rows, sheet.rows.slice(1)]) {
    const imported = importLibrary(removed, { ...sheet, rows })
    expect(imported.films.filter((f) => !f.removed).map((f) => f.title)).toEqual(['B'])
    expect(imported.films.find((f) => f.title === 'A')?.removed).toEqual({
      previousElo: 1400,
      reviewed: true,
    })
    expect(restore(backup(imported))).toEqual(imported)
  }
  expect(importLibrary(removed, sheet, false).films.every((f) => !f.removed)).toBe(true)
  expect(importLibrary(removed, { ...sheet, watchedOnly: true }).films).toEqual(removed.films)
})

it('validates a preloaded pair against the updated pool and records only the actual vote', () => {
  const films = [film('A'), film('B'), film('C'), film('D')]
  const s = { ...empty(), films, pair: ['A', 'B'] as [string, string] }
  const queued: [string, string] = ['C', 'D']
  expect(advance(s, films, queued).pair).toBe(queued)
  const next = vote(s, s.pair, { s: 1, w: 1 }, 'test', undefined, queued)
  expect(next.pair).toBe(queued)
  expect(next.votes).toHaveLength(1)
  expect(undo(next)).toEqual(s)
  const filtered = advance(s, films.slice(0, 2), queued)
  expect(filtered.pair?.sort()).toEqual(['A', 'B'])
  expect(
    advance(
      s,
      films.map((f) => ({ ...f, locked: true })),
      queued,
    ).pair,
  ).toBeNull()
})
