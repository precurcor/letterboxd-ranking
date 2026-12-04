import { describe, it, expect } from 'vitest'
import { bins, elo, slider, stars } from '../src/domain/elo'
import { allocate, autoSpread, histogram, normalise } from '../src/domain/normalise'
import { hasContent, match, pairKey, tracks, uncertainty } from '../src/domain/match'
import { nextAnchor, startDraft } from '../src/domain/estimator'
import { noFilters, predicate } from '../src/domain/filters'
import {
  applyScores,
  boundsPreview,
  undo,
  editFilm,
  acceptDraft,
  changed,
} from '../src/application/library'
import { empty, matchModes, type Film } from '../src/domain/types'
import { statistics, coverage } from '../src/domain/statistics'
import { event, film, seeded } from './fixtures/model'
it('maps a continuous slider with soft outcomes and double-strength endpoints', () => {
  expect([-1, -0.5, -0.25, 0, 0.25, 0.5, 1].map(slider)).toEqual([
    { s: 1, w: 2 },
    { s: 1, w: 1 },
    { s: 0.75, w: 1 },
    { s: 0.5, w: 1 },
    { s: 0.25, w: 1 },
    { s: 0, w: 1 },
    { s: 0, w: 2 },
  ])
  for (const v of [-0.5, 0.5])
    for (const eps of [-1e-8, 1e-8]) {
      expect(slider(v + eps).s).toBeCloseTo(slider(v).s, 6)
      expect(slider(v + eps).w).toBeCloseTo(slider(v).w, 6)
    }
  expect(() => slider(NaN)).toThrow()
  expect(() => slider(1.1)).toThrow()
})
describe('matchmaking', () => {
  const films = [
    film('a'),
    film('b'),
    { ...film('c'), locked: true },
    { ...film('d'), locked: true },
    { ...film('e'), excluded: true },
    { ...film('f'), elo: null },
  ]
  it('obeys hard constraints and cooldown in every mode', () => {
    const rng = seeded(724)
    for (const mode of matchModes) {
      const recent: string[] = []
      for (let i = 0; i < 5; i++) {
        const pair = match(films, [], recent, mode, rng)!
        expect(pair[0]).not.toBe(pair[1])
        expect(pair).not.toContain('e')
        expect(pair).not.toContain('f')
        expect(pairKey(...pair)).not.toBe(pairKey('d', 'c'))
        expect(recent).not.toContain(pairKey(...pair))
        recent.push(pairKey(...pair))
      }
      expect(match(films, [], recent, mode, rng)?.sort()).toEqual(JSON.parse(recent[0]))
      expect(match(films.slice(2), [], [], mode, rng)).toBeNull()
      expect(match(films.slice(0, 2), [], [pairKey('a', 'b')], mode, rng)?.sort()).toEqual([
        'a',
        'b',
      ])
    }
  })
  it('gives under-compared films more adaptive opportunities', () => {
    const group = Array.from({ length: 10 }, (_, i) => film(String(i)))
    const votes = group.slice(1).flatMap((f, i) => group.slice(i + 2).map((g) => event(f.id, g.id)))
    const rng = seeded(917)
    let adaptive = 0,
      random = 0
    for (let i = 0; i < 1000; i++) {
      if (match(group, votes, [], 'Adaptive', rng)?.includes('0')) adaptive++
      if (match(group, votes, [], 'Random', rng)?.includes('0')) random++
    }
    expect(adaptive).toBeGreaterThan(random * 2)
    expect(random).toBeGreaterThan(140)
  })
  it('prioritises contradictions and shared content, falling back without metadata', () => {
    const group = [film('low', 1), film('high', 5), film('mid', 3)]
    expect(
      match(group, [event('low', 'high')], [], 'Contradiction review', seeded(2))?.sort(),
    ).toEqual(['high', 'low'])
    expect(match(group, [], [], 'Similar content', seeded(3))).toEqual(
      match(group, [], [], 'Adaptive', seeded(3)),
    )
    const meta = {
      id: 3,
      poster: '',
      synopsis: '',
      runtime: 80,
      directors: [],
      genres: [{ id: 7, name: 'Adventure' }],
      cast: [],
    }
    const films = group.map((f, i) => ({ ...f, metadata: i < 2 ? meta : null }))
    expect(hasContent(films[0])).toBe(true)
    expect(match(films, [], [], 'Similar content', seeded(23))?.sort()).toEqual(['high', 'low'])
    const pick = predicate({
      ...noFilters(),
      originalMax: 4,
      yearMin: 1999,
      currentMin: 0.5,
      subset: ['low', 'mid'],
      genre: '7',
    })
    expect(films.filter(pick).map((f) => f.id)).toEqual(['low'])
  })
  it('computes information from pre-vote probabilities and separates repeats', () => {
    const t = tracks([event('a', 'b'), event('b', 'a'), { ...event('a', 'c'), w: 2 }])
    expect(t.get('a')?.count).toBe(3)
    expect(t.get('a')?.opponents.size).toBe(2)
    expect(uncertainty(t.get('a'))).toBeCloseTo(1 / Math.sqrt(5))
  })
})
describe('one-shot normalisation', () => {
  it('allocates quotas with deterministic remainders and fixed spread', () => {
    expect(allocate([1, 1, 1], 5)).toEqual([2, 2, 1])
    expect(autoSpread([3, 3])).toBe(0.85)
    expect(autoSpread([2, 2.5])).toBe(0.35)
    expect(autoSpread([0.5, 5])).toBe(1.8)
    for (const size of [0, 1, 2, 7, 30, 135]) {
      const rng = seeded(size),
        films = Array.from({ length: size }, (_, i) => ({
          ...film('f' + i),
          elo: 500 + Math.floor(rng() * 1650),
        }))
      const p = normalise(films, 2.5, 0.85, null, true),
        next = films
          .map((f) => ({ ...f, elo: p.result.get(f.id) ?? f.elo }))
          .sort(
            (a, b) =>
              films.find((f) => f.id === a.id)!.elo - films.find((f) => f.id === b.id)!.elo ||
              a.id.localeCompare(b.id),
          )
      expect(p.achieved).toEqual(p.requested)
      expect(histogram(next.map((f) => stars(f.elo)))).toEqual(p.achieved)
      expect(next.map((f) => f.elo)).toEqual(next.map((f) => f.elo).sort((a, b) => a - b))
      expect(normalise(next, 2.5, 0.85, null, true).result.size).toBe(0)
    }
  })
  it('keeps locks, reports quota overflow and ties, skips exclusions and respects bounds', () => {
    const films = Array.from({ length: 24 }, (_, i) => ({
      ...film('f' + i),
      elo: i < 8 ? 1800 : 1400,
      locked: i < 8,
      excluded: i === 23,
    }))
    const p = normalise(films, 2, 0.35, [1, 5], true)
    expect(p.overflow).toBe(true)
    expect(p.locked).toBe(8)
    expect(p.split).toBeGreaterThan(0)
    expect(p.total).toBe(23)
    films
      .filter((f) => f.locked || f.excluded)
      .forEach((f) => expect(p.result.has(f.id)).toBe(false))
    const after = applyScores({ ...empty(), films }, p.result, 'normalisation')
    expect(after.films.every((f) => f.elo! >= elo(1) && f.elo! <= elo(5))).toBe(true)
    expect(undo(after)).toEqual({ ...empty(), films })
    expect(normalise(after.films, 2, 0.35, [1, 5], true).result.size).toBe(0)
  })
  it('previews bounds conflicts and restores exact scores and bounds in one undo', () => {
    const s = { ...empty(), films: [film('a', 0.5), film('b', 5)] }
    expect(() => boundsPreview({ ...s, films: [{ ...s.films[0], locked: true }] }, [1, 4])).toThrow(
      /locked/,
    )
    const b = applyScores(s, boundsPreview(s, [1, 4]), 'bounds change', { bounds: [1, 4] })
    expect(b.films.map((f) => f.elo)).toEqual([1000, 1600])
    expect(undo(b)).toEqual(s)
  })
})
it('rotates unseen anchors after a skip, allows direct manual entry without anchors', () => {
  const s = empty(),
    blank = film('new')
  const d = startDraft(blank, undefined, [film('a', 3), film('b', 3.5), film('c', 1.5)])
  const first = nextAnchor(d)
  expect(first.elo).toBe(1400)
  expect(nextAnchor({ ...d, seen: [first.id] }).id).not.toBe(first.id)
  const emptyDraft = startDraft(blank, undefined, [])
  expect(acceptDraft({ ...s, draft: emptyDraft }, 2).films[0].elo).toBe(1200)
})
it('caps undo history, keeps the baseline and computes coverage and statistics', () => {
  let s = { ...empty(), films: [film('a'), film('b')] }
  for (let i = 0; i < 25; i++) s = editFilm(s, 'a', { elo: 1400 + i }, 'manual rating')
  expect(s.undo).toHaveLength(20)
  expect(s.films.some(changed)).toBe(false)
  s = { ...s, votes: [event('a', 'b')] }
  expect(coverage(s)).toMatchObject({ percent: 100, target: 2 })
  const stat = statistics(s)
  expect(stat.meanCount).toBe(1)
  expect(stat.medianDistinct).toBe(1)
  expect(stat.stability).toBeNull()
  expect(stat.original.reduce((a, b) => a + b)).toBe(2)
})
it('retains exact scores already inside their assigned buckets', () => {
  for (const b of bins) {
    const f: Film = { ...film('f', b), elo: elo(b) + 12.2345678 }
    expect(normalise([f], b, 0.35, null, true).result.size).toBe(0)
  }
})
