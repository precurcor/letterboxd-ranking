import { bounded, expected, median } from './elo'
import type { Draft, Film, Identity, Settings } from './types'
const slope = Math.LN10 / 400,
  variance = 400 ** 2
export function startDraft(film: Identity, existing: Film | undefined, films: Film[]): Draft {
  if (existing?.removed) throw Error('Restore this film in Settings first.')
  if (existing?.locked) throw Error('Unlock this film in the library before re-estimating.')
  const anchors = films
    .filter((f) => f.id !== existing?.id && !f.excluded && f.elo !== null)
    .map((f) => ({ id: f.id, elo: f.elo! }))
  const { title, year, uri, tmdb, imdb } = film
  return {
    film: { title, year, uri, tmdb, imdb },
    ...(existing?.metadata ? { metadata: existing.metadata } : {}),
    existing: existing?.id ?? null,
    anchors,
    prior: existing?.elo ?? (anchors.length ? median(anchors.map((a) => a.elo)) : 1300),
    evidence: [],
    seen: [],
  }
}
export function fit(d: Draft, bounds: Settings['bounds'] = null) {
  const byId = new Map(d.anchors.map((a) => [a.id, a.elo]))
  const data = d.evidence.map((e) => ({ ...e, r: byId.get(e.anchor)! }))
  // The derivative's likelihood term is bounded by slope * total weight.
  const reach = variance * slope * data.reduce((n, e) => n + e.w, 0)
  let lo = d.prior - reach,
    hi = d.prior + reach
  for (let i = 0; i < 80 && hi - lo > 1e-9; i++) {
    const mid = lo / 2 + hi / 2
    const derivative =
      slope * data.reduce((v, e) => v + e.w * (e.s - expected(mid, e.r)), 0) -
      (mid - d.prior) / variance
    if (derivative > 0) lo = mid
    else hi = mid
  }
  const rating = bounded(lo / 2 + hi / 2, bounds)
  const info = data.reduce((v, e) => {
    const p = expected(rating, e.r)
    return v + e.w * p * (1 - p)
  }, 0)
  return {
    rating,
    se: 1 / Math.sqrt(slope ** 2 * info + 1 / variance),
    distinct: new Set(data.map((e) => e.anchor)).size,
  }
}
export function nextAnchor(d: Draft, unavailable: ReadonlySet<string> = new Set()) {
  const r = fit(d).rating
  const last = new Map(d.seen.map((id, i) => [id, i]))
  const direction = d.seen.length % 2 ? 1 : -1
  return d.anchors
    .filter((a) => !unavailable.has(a.id))
    .sort((a, b) => {
      const recency = (last.get(a.id) ?? -1) - (last.get(b.id) ?? -1)
      if (recency) return recency
      const preference = (x: number) => (d.seen.length && direction * (x - r) < 0 ? 1 : 0)
      return (
        preference(a.elo) - preference(b.elo) ||
        Math.abs(a.elo - r) - Math.abs(b.elo - r) ||
        a.id.localeCompare(b.id)
      )
    })[0]
}
