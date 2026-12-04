import { elo, median, stars } from './elo'
import { tracks } from './match'
import { average, histogram } from './normalise'
import type { Library } from './types'
export function coverage(s: Library) {
  const table = tracks(s.votes),
    pool = s.films.filter((f) => f.elo !== null && !f.excluded),
    free = pool.filter((f) => !f.locked).length
  const eligible = pool.length >= 2 && free ? pool : [],
    covered = eligible.filter((f) => (table.get(f.id)?.count ?? 0) > 0).length
  const target = eligible.filter(
    (f) =>
      (table.get(f.id)?.opponents.size ?? 0) >=
      Math.min(s.settings.target, f.locked ? free : eligible.length - 1),
  ).length
  return {
    covered,
    total: eligible.length,
    target,
    percent: eligible.length ? Math.round((covered / eligible.length) * 100) : 0,
  }
}
export function statistics(s: Library) {
  const ranked = s.films
    .filter((f) => f.elo !== null)
    .sort((a, b) => b.elo! - a.elo! || a.id.localeCompare(b.id))
  const changes = ranked
    .flatMap((f) => (f.baseline === null ? [] : [{ film: f, delta: f.elo! - elo(f.baseline) }]))
    .sort((a, b) => b.delta - a.delta)
  const stats = tracks(s.votes),
    counts = ranked.map((f) => stats.get(f.id)?.count ?? 0),
    distinct = ranked.map((f) => stats.get(f.id)?.opponents.size ?? 0)
  const sessions = new Map<string, { first: number; last: number; count: number }>()
  for (const v of s.votes) {
    const entry = sessions.get(v.session) ?? { first: v.at, last: v.at, count: 0 }
    entry.last = v.at
    entry.count++
    sessions.set(v.session, entry)
  }
  const movement = s.votes
    .slice(-20)
    .flatMap((v) => v.after.map((r, i) => Math.abs(r - v.before[i])))
  return {
    ranked,
    changes,
    stats,
    sessions,
    mean: average(changes.map((v) => v.delta)),
    absolute: average(changes.map((v) => Math.abs(v.delta))),
    meanCount: average(counts),
    medianCount: median(counts),
    meanDistinct: average(distinct),
    medianDistinct: median(distinct),
    stability: s.votes.length >= 5 ? median(movement) : null,
    original: histogram(
      s.films.flatMap((f) => (f.removed || f.baseline === null ? [] : [f.baseline])),
    ),
    current: histogram(ranked.map((f) => stars(f.elo!))),
    under: [...ranked]
      .filter((f) => !f.excluded)
      .sort(
        (a, b) => (stats.get(a.id)?.opponents.size ?? 0) - (stats.get(b.id)?.opponents.size ?? 0),
      )
      .slice(0, 5),
  }
}
