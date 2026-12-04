import { expected } from './elo'
import type { Film, MatchMode, Vote } from './types'
export const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort())
export interface Track {
  count: number
  opponents: Set<string>
  info: number
}
export function tracks(votes: Vote[]) {
  const table = new Map<string, Track>()
  for (const v of votes) {
    const p = expected(...v.before)
    for (const [id, other] of [
      [v.left, v.right],
      [v.right, v.left],
    ]) {
      const t = table.get(id) ?? { count: 0, opponents: new Set<string>(), info: 0 }
      t.count++
      t.opponents.add(other)
      t.info += v.w * 4 * p * (1 - p)
      table.set(id, t)
    }
  }
  return table
}
export const uncertainty = (t?: Track) => 1 / Math.sqrt(1 + (t?.info ?? 0))
function weighted<T>(items: T[], weight: (item: T) => number, rng: () => number) {
  const weights = items.map(weight)
  let r = rng() * weights.reduce((s, n) => s + n, 0)
  return items[weights.findIndex((n) => (r -= n) < 0)] ?? items[items.length - 1]
}
export function contradictions(films: Film[], votes: Vote[]) {
  const filmsById = new Map(films.map((f) => [f.id, f])),
    directions = new Map<string, number>(),
    pairs = new Map<string, [Film, Film]>()
  for (const v of votes) {
    if (v.s === 0.5) continue
    const a = filmsById.get(v.left),
      b = filmsById.get(v.right)
    if (!a || !b || (a.locked && b.locked) || a.elo === null || b.elo === null) continue
    const key = pairKey(a.id, b.id),
      wins = v.s > 0.5,
      sign = wins === a.id < b.id ? 1 : 2
    const seen = (directions.get(key) ?? 0) | sign
    directions.set(key, seen)
    if (seen === 3 || (wins ? b.elo - a.elo : a.elo - b.elo) > 50) pairs.set(key, [a, b])
  }
  return pairs
}
export const hasContent = (f: Film) =>
  !!f.metadata &&
  !!(f.metadata.genres.length + f.metadata.cast.length + f.metadata.directors.length)
export function contentAvailable(pool: Film[]) {
  const usable = pool.filter(hasContent)
  return usable.length >= 2 && usable.some((f) => !f.locked)
}
function sharedContent(a: Film, b: Film) {
  if (!a.metadata || !b.metadata) return 0
  const overlap = (k: 'genres' | 'cast' | 'directors') =>
    a.metadata![k].filter((x) => b.metadata![k].some((y) => y.id === x.id)).length
  return overlap('genres') * 2 + overlap('directors') * 4 + overlap('cast')
}
export function match(
  films: Film[],
  votes: Vote[],
  recent: string[],
  mode: MatchMode,
  rng = Math.random,
): [string, string] | null {
  const pool = films.filter((f) => f.elo !== null && !f.excluded)
  const free = pool.filter((f) => !f.locked)
  if (pool.length < 2 || !free.length) return null
  if (mode === 'Contradiction review') {
    const pairs = [...contradictions(pool, votes)].filter(([key]) => !recent.includes(key))
    if (pairs.length) {
      const [, p] = pairs[Math.floor(rng() * pairs.length)]
      return rng() < 0.5 ? [p[0].id, p[1].id] : [p[1].id, p[0].id]
    }
    mode = 'Adaptive'
  }
  if (mode === 'Similar content' && !contentAvailable(pool)) mode = 'Adaptive'
  const t = tracks(votes)
  const coverage = (f: Film) => 1 / (1 + (t.get(f.id)?.opponents.size ?? 0))
  const u = (f: Film) => uncertainty(t.get(f.id))
  const random = mode === 'Random' || (mode === 'Adaptive' && rng() < 0.15)
  const byId = new Map(pool.map((f) => [f.id, f]))
  const blocked = new Map<string, Set<string>>()
  const latest = [...new Set([...recent].reverse())].reverse()
  let oldest: [Film, Film] | null = null
  for (const key of latest) {
    const [left, right] = JSON.parse(key) as string[],
      a = byId.get(left),
      b = byId.get(right)
    if (!a || !b || (a.locked && b.locked)) continue
    oldest ??= [a, b]
    for (const [id, other] of [
      [left, right],
      [right, left],
    ]) {
      const seen = blocked.get(id) ?? new Set<string>()
      seen.add(other)
      blocked.set(id, seen)
    }
  }
  const degree = (f: Film) =>
    (f.locked ? free.length : pool.length - 1) - (blocked.get(f.id)?.size ?? 0)
  let firstPool = pool.filter((f) => degree(f) > 0)
  if (!firstPool.length && oldest) {
    const [a, b] = oldest
    return rng() < 0.5 ? [a.id, b.id] : [b.id, a.id]
  }
  const distinct = (f: Film) => t.get(f.id)?.opponents.size ?? 0
  const appearances = (f: Film) => t.get(f.id)?.count ?? 0
  if (mode === 'Least compared') {
    const least = firstPool.reduce((best, f) =>
      distinct(f) < distinct(best) ||
      (distinct(f) === distinct(best) && appearances(f) < appearances(best))
        ? f
        : best,
    )
    firstPool = firstPool.filter(
      (f) => distinct(f) === distinct(least) && appearances(f) === appearances(least),
    )
  }
  if (mode === 'Similar content') {
    const withContent = firstPool.filter(hasContent)
    if (withContent.length) firstPool = withContent
  }
  // Sampling by available degree gives every legal fresh unordered pair equal probability.
  const a = weighted(
    firstPool,
    (f) =>
      random
        ? degree(f)
        : mode === 'Adaptive'
          ? coverage(f) + u(f)
          : mode === 'High uncertainty'
            ? u(f)
            : 1,
    rng,
  )
  let candidates = pool.filter(
    (b) => b !== a && !(a.locked && b.locked) && !blocked.get(a.id)?.has(b.id),
  )
  if (candidates.length > 64 && !random) {
    for (let i = 0; i < 64; i++) {
      const j = i + Math.floor(rng() * (candidates.length - i))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }
    const near = [...candidates]
      .sort((x, y) => Math.abs(x.elo! - a.elo!) - Math.abs(y.elo! - a.elo!))
      .slice(0, 3)
    const least = [...candidates]
      .sort((x, y) => distinct(x) - distinct(y) || appearances(x) - appearances(y))
      .slice(0, 3)
    candidates = [...new Set([...candidates.slice(0, 64), ...near, ...least])]
  }
  const score = (b: Film) => {
    const p = expected(a.elo!, b.elo!),
      info = 4 * p * (1 - p),
      novel = t.get(a.id)?.opponents.has(b.id) ? 0 : 1
    if (mode === 'Similar content') {
      const shared = sharedContent(a, b)
      if (shared) return 2 + shared + 0.1 * novel + 0.1 * coverage(b)
    }
    if (mode === 'Similar ratings') return -Math.abs(a.elo! - b.elo!) + novel * 0.01
    if (mode === 'Least compared') return coverage(b) + novel + 1 / (1 + (t.get(b.id)?.count ?? 0))
    if (mode === 'High uncertainty') return info * u(b) + 0.1 * novel
    return 0.4 * info + 0.3 * coverage(b) + 0.2 * u(b) + 0.1 * novel
  }
  let b = candidates[Math.floor(rng() * candidates.length)]
  if (!random) {
    let best = -Infinity
    for (const f of candidates) {
      const n = score(f) + rng() * 0.000001
      if (n > best) {
        best = n
        b = f
      }
    }
  }
  return rng() < 0.5 ? [a.id, b.id] : [b.id, a.id]
}
