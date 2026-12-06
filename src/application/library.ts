import { predicate } from '../domain/filters'
import { bins, bounded, elo, project, stars } from '../domain/elo'
import { fit, nextAnchor } from '../domain/estimator'
import { IdentityIndex, uriKey } from '../domain/identity'
import { match, pairKey } from '../domain/match'
import {
  empty,
  type Film,
  type Library,
  type Outcome,
  type RatingRow,
  type Undo,
} from '../domain/types'
import type { ImportPreview } from './providers'

export const titleOf = (f: { title: string; uri: string; imdb: string; tmdb: string }) =>
  f.title || f.uri || f.imdb || 'TMDB ' + f.tmdb
export const changed = (f: Film) => f.elo !== null && stars(f.elo) !== f.baseline
export const newFilm = (r: RatingRow, id = crypto.randomUUID() as string): Film => ({
  id,
  title: r.title,
  year: r.year,
  uri: r.uri,
  tmdb: r.tmdb,
  imdb: r.imdb,
  baseline: r.stars,
  elo: r.stars === null ? null : elo(r.stars),
  locked: false,
  excluded: false,
  metadata: null,
})
export function importLibrary(state: Library, p: ImportPreview, keepRemovals = true) {
  if (p.conflicts || !p.rows.length)
    throw Error('Resolve conflicts and supply at least one valid film.')
  if (p.watchedOnly) {
    const index = new IdentityIndex(state.films),
      films = [...state.films]
    for (const r of p.rows) {
      if (!index.find(r)) {
        const f = newFilm({ ...r, stars: null })
        films.push(f)
        index.add(f)
      }
    }
    return { ...state, films }
  }
  const cache = new Map<string, Film>()
  for (const f of state.films.filter((f) => f.metadata || f.posterOverride))
    for (const k of [uriKey(f.uri), f.tmdb && 't' + f.tmdb, f.imdb && 'i' + f.imdb])
      if (k) cache.set(k, f)
  const films = p.rows.map((r) => {
    const f = newFilm(r)
    const prior = [uriKey(f.uri), f.tmdb && 't' + f.tmdb, f.imdb && 'i' + f.imdb]
      .map((k) => cache.get(k))
      .find(Boolean)
    if (
      prior?.posterOverride &&
      (!f.uri || !prior.uri || uriKey(f.uri) === uriKey(prior.uri)) &&
      (!f.tmdb || !prior.tmdb || f.tmdb === prior.tmdb) &&
      (!f.imdb || !prior.imdb || f.imdb === prior.imdb)
    )
      f.posterOverride = prior.posterOverride
    if (
      prior?.metadata &&
      (!f.tmdb || f.tmdb === String(prior.metadata.id)) &&
      (!f.imdb || !prior.imdb || f.imdb === prior.imdb)
    ) {
      f.metadata = prior.metadata
      f.tmdb ||= prior.tmdb
    }
    if (f.elo !== null) f.elo = bounded(f.elo, state.settings.bounds)
    return f
  })
  if (keepRemovals) {
    const removed = state.films.filter((f) => f.removed)
    const index = new IdentityIndex(removed)
    const retained = new Set<string>()
    for (const f of films) {
      const old = index.find(f)
      if (!old?.removed) continue
      if (retained.has(old.id))
        throw Error('Multiple import rows match a local removal. Check the film identifiers.')
      retained.add(old.id)
      f.removed = { ...old.removed, previousElo: old.removed.previousElo ?? f.elo }
      f.elo = null
      f.excluded = old.excluded
      if (old.posterOverride) f.posterOverride = old.posterOverride
    }
    films.push(...removed.filter((f) => !retained.has(f.id)))
  }
  return { ...empty(), films, settings: state.settings }
}
export function checkpoint(
  state: Library,
  next: Library,
  ids: string[],
  label: string,
  extra: Partial<Undo> = {},
): Library {
  const byId = new Map(state.films.map((f) => [f.id, f]))
  const undo: Undo = {
    label,
    films: ids.map((id) => ({ id, before: byId.get(id) ?? null })),
    votes: state.votes.length,
    adjustments: state.adjustments.length,
    estimates: state.estimates.length,
    recent: state.recent,
    pair: state.pair,
    ...extra,
  }
  return { ...next, undo: [...state.undo.slice(-19), undo] }
}
export function undo(s: Library): Library {
  const u = s.undo.at(-1)
  if (!u) return s
  if (s.draft && u.draft)
    throw Error('Finish or cancel the active estimate before undoing an earlier accepted rating.')
  const saved = new Map(u.films.map((f) => [f.id, f.before]))
  return {
    ...s,
    filters: {
      ...s.filters,
      subset: s.filters.subset.filter((id) => !saved.has(id) || saved.get(id)),
    },
    films: s.films.flatMap((f) => {
      if (!saved.has(f.id)) return f
      const before = saved.get(f.id)
      if (!before) return []
      return f.posterOverride ? { ...before, posterOverride: f.posterOverride } : before
    }),
    votes: s.votes.slice(0, u.votes),
    adjustments: s.adjustments.slice(0, u.adjustments),
    estimates: s.estimates.slice(0, u.estimates),
    recent: u.recent,
    pair: u.pair,
    draft: u.draft ?? s.draft,
    settings: u.bounds !== undefined ? { ...s.settings, bounds: u.bounds } : s.settings,
    undo: s.undo.slice(0, -1),
  }
}
export function advance(
  s: Library,
  pool = s.films.filter(predicate(s.filters)),
  planned?: Library['pair'],
): Library {
  const recent = s.pair ? [...s.recent, pairKey(...s.pair)].slice(-10) : s.recent
  if (planned && planned[0] !== planned[1]) {
    const [a, b] = planned.map((id) => pool.find((f) => f.id === id))
    if (
      a &&
      b &&
      a.elo !== null &&
      b.elo !== null &&
      !a.excluded &&
      !b.excluded &&
      !(a.locked && b.locked)
    )
      return { ...s, recent, pair: planned }
  }
  return { ...s, recent, pair: match(pool, s.votes, recent, s.settings.match) }
}
export function vote(
  s: Library,
  pair: [string, string],
  outcome: Outcome,
  session: string,
  eligible = predicate(s.filters),
  planned?: Library['pair'],
): Library {
  if (!s.pair || pair.some((id, i) => s.pair![i] !== id))
    throw Error('Pair changed. Review the new pair.')
  const [a, b] = pair.map((id) => s.films.find((f) => f.id === id))
  if (
    !a ||
    !b ||
    a === b ||
    a.excluded ||
    b.excluded ||
    !eligible(a) ||
    !eligible(b) ||
    a.elo === null ||
    b.elo === null ||
    (a.locked && b.locked)
  )
    throw Error('This pair is no longer eligible.')
  const before: [number, number] = [a.elo, b.elo]
  const after = project(...before, outcome, s.settings.k, [a.locked, b.locked], s.settings.bounds)
  const event = {
    left: a.id,
    right: b.id,
    before,
    after,
    ...outcome,
    k: s.settings.k,
    at: Date.now(),
    session,
  }
  const next = {
    ...s,
    films: s.films.map((f) =>
      f === a ? { ...a, elo: after[0] } : f === b ? { ...b, elo: after[1] } : f,
    ),
    votes: [...s.votes, event],
  }
  return checkpoint(s, advance(next, next.films.filter(eligible), planned), pair, 'comparison')
}
export function editFilm(
  s: Library,
  id: string,
  patch: Partial<Pick<Film, 'elo' | 'locked' | 'excluded'>>,
  label: string,
) {
  const film = s.films.find((f) => f.id === id)
  if (!film || film.removed) throw Error('Film unavailable.')
  if (patch.elo !== undefined && film.locked) throw Error('Unlock before editing.')
  if (patch.elo != null && bounded(patch.elo, s.settings.bounds) !== patch.elo)
    throw Error('Rating is outside enabled bounds.')
  const updated = { ...film, ...patch }
  const event = {
    kind: label,
    at: Date.now(),
    changes: [{ id, before: film.elo, after: updated.elo }],
  }
  return checkpoint(
    s,
    {
      ...s,
      pair: null,
      films: s.films.map((f) => (f === film ? updated : f)),
      adjustments: [...s.adjustments, event],
    },
    [id],
    label,
  )
}
export function setRemoved(s: Library, id: string, remove: boolean): Library {
  const film = s.films.find((f) => f.id === id)
  if (!film || !!film.removed === remove) return s
  if (film.locked) throw Error('Unlock this film in the library before removing it.')
  if (remove && s.draft?.existing === id)
    throw Error('Finish or cancel the estimate for this film first.')
  const replacement = { ...film }
  if (remove) {
    replacement.removed = { previousElo: film.elo }
    replacement.elo = null
  } else {
    const previous = film.removed!.previousElo
    if (previous !== null && bounded(previous, s.settings.bounds) !== previous)
      throw Error('Widen the rating bounds to restore the exact previous score.')
    replacement.elo = previous
    delete replacement.removed
  }
  return checkpoint(
    s,
    {
      ...s,
      films: s.films.map((f) => (f.id === id ? replacement : f)),
      pair: s.pair?.includes(id) ? null : s.pair,
    },
    [id],
    remove ? 'film removal' : 'film restoration',
  )
}
export function availableAnchor(s: Library) {
  if (!s.draft) return undefined
  return nextAnchor(s.draft, new Set(s.films.filter((f) => f.removed).map((f) => f.id)))
}
export function draftVote(s: Library, outcome: Outcome | null): Library {
  const d = s.draft
  if (!d) throw Error('No active estimate.')
  const anchor = availableAnchor(s)
  if (!anchor) throw Error('No eligible reference films.')
  const left = d.seen.length % 2 === 0
  return {
    ...s,
    draft: {
      ...d,
      seen: [...d.seen, anchor.id],
      evidence: outcome
        ? [...d.evidence, { ...outcome, s: left ? outcome.s : 1 - outcome.s, anchor: anchor.id }]
        : d.evidence,
    },
  }
}
export function acceptDraft(s: Library, choice: number): Library {
  const d = s.draft
  if (!d) throw Error('No active estimate.')
  if (!bins.includes(choice)) throw Error('Choose a valid half-star rating.')
  const existing = d.existing ? s.films.find((f) => f.id === d.existing) : undefined
  if (existing?.removed) throw Error('Restore this film in Settings first.')
  if (existing?.locked) throw Error('Unlock before accepting.')
  if (!existing && new IdentityIndex(s.films).find(d.film))
    throw Error('This film already exists. Start a new estimate for it.')
  const { rating, se } = fit(d, s.settings.bounds)
  const r = d.evidence.length && stars(rating) === choice ? rating : elo(choice)
  if (bounded(r, s.settings.bounds) !== r) throw Error('Selected rating is outside enabled bounds.')
  const film = {
    ...(existing ?? newFilm({ ...d.film, stars: null })),
    ...(d.metadata ? { metadata: d.metadata, tmdb: d.film.tmdb || existing?.tmdb || '' } : {}),
    elo: r,
  }
  const films = existing ? s.films.map((f) => (f === existing ? film : f)) : [...s.films, film]
  return checkpoint(
    s,
    {
      ...s,
      films,
      draft: null,
      estimates: [
        ...s.estimates,
        {
          film: film.id,
          at: Date.now(),
          draft: d,
          estimate: rating,
          before: existing?.elo ?? null,
          accepted: r,
          se,
        },
      ],
    },
    [film.id],
    'accepted rating',
    { draft: d },
  )
}

export function applyScores(
  s: Library,
  scores: Map<string, number>,
  label: string,
  options: { bounds?: Library['settings']['bounds'] } = {},
) {
  const changes = s.films
    .filter((f) => scores.has(f.id))
    .map((f) => ({ id: f.id, before: f.elo, after: scores.get(f.id)! }))
  const films = s.films.map((f) => (scores.has(f.id) ? { ...f, elo: scores.get(f.id)! } : f))
  const next = {
    ...s,
    films,
    adjustments: [...s.adjustments, { kind: label, at: Date.now(), changes }],
    settings: { ...s.settings, ...options },
  }
  return checkpoint(
    s,
    next,
    [...scores.keys()],
    label,
    options.bounds !== undefined ? { bounds: s.settings.bounds } : {},
  )
}
export function boundsPreview(s: Library, bounds: Library['settings']['bounds']) {
  if (bounds && bounds[0] > bounds[1]) throw Error('Minimum rating exceeds maximum.')
  const scores = new Map<string, number>()
  for (const f of s.films) {
    if (f.elo === null) continue
    const next = bounded(f.elo, bounds)
    if (next === f.elo) continue
    if (f.locked)
      throw Error(
        'A locked film falls outside these bounds. Widen the range or explicitly unlock it.',
      )
    scores.set(f.id, next)
  }
  return scores
}
