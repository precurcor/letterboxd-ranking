import { bins, bounded, clamp, elo, median, stars } from './elo'
import type { Film, Settings } from './types'
export const average = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
export function histogram(values: number[]) {
  const buckets = bins.map(() => 0)
  for (const v of values) buckets[v * 2 - 1]++
  return buckets
}
export function autoSpread(values: number[]) {
  const mean = average(values),
    sd = Math.sqrt(average(values.map((v) => (v - mean) ** 2)))
  return sd ? clamp(sd, 0.35, 1.8) : 0.85
}
// Hamilton apportionment, with ascending bin number breaking equal remainders.
export function allocate(weights: number[], total: number) {
  const sum = weights.reduce((s, w) => s + w, 0)
  if (!sum) return weights.map(() => 0)
  const raw = weights.map((w) => (total * w) / sum),
    counts = raw.map(Math.floor)
  const order = raw
    .map((v, i) => ({ i, fraction: v - counts[i] }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i)
  const remaining = total - counts.reduce((s, n) => s + n, 0)
  for (const { i } of order.slice(0, remaining)) counts[i]++
  return counts
}
export function normalise(
  films: Film[],
  centre: number,
  spread: number,
  bounds: Settings['bounds'],
  omitExcluded: boolean,
) {
  const pool = films.filter((f) => f.elo !== null && !(omitExcluded && f.excluded))
  const weights = bins.map((b) =>
    bounds && (b < bounds[0] || b > bounds[1]) ? 0 : Math.exp(-0.5 * ((b - centre) / spread) ** 2),
  )
  const requested = allocate(weights, pool.length)
  const locks = pool.filter((f) => f.locked),
    locked = histogram(locks.map((f) => stars(f.elo!)))
  const sorted = pool
    .filter((f) => !f.locked)
    .sort((a, b) => a.elo! - b.elo! || a.id.localeCompare(b.id))
  const slots = allocate(
    requested.map((c, i) => Math.max(0, c - locked[i])),
    sorted.length,
  ).flatMap((count, i) => Array<number>(count).fill(bins[i]))
  const result = new Map<string, number>(),
    split = new Set<number>()
  let shift = 0
  sorted.forEach((f, i) => {
    const before = f.elo!,
      slot = slots[i]
    if (i && before === sorted[i - 1].elo && slot !== slots[i - 1]) split.add(before)
    const lower = slot === 0.5 ? elo(0.5) : elo(slot) - 50,
      upper = slot === 5 ? elo(5) : elo(slot) + 50 - 1e-7
    const after = bounded(stars(before) === slot ? before : clamp(before, lower, upper), bounds)
    if (after !== before) {
      result.set(f.id, after)
      shift += Math.abs(after - before)
    }
  })
  const values = pool.map((f) => stars(result.get(f.id) ?? f.elo!))
  let highest = -Infinity,
    crossed = false
  for (const f of [...pool].sort(
    (a, b) => a.elo! - b.elo! || (result.get(a.id) ?? a.elo!) - (result.get(b.id) ?? b.elo!),
  )) {
    const next = result.get(f.id) ?? f.elo!
    if (next < highest) crossed = true
    highest = Math.max(highest, next)
  }
  return {
    result,
    requested,
    achieved: histogram(values),
    current: histogram(pool.map((f) => stars(f.elo!))),
    original: histogram(pool.flatMap((f) => (f.baseline === null ? [] : [f.baseline]))),
    mean: average(values),
    median: median(values),
    locked: locks.length,
    split: split.size,
    crossed,
    overflow: locked.some((v, i) => v > requested[i]),
    shift: pool.length ? shift / pool.length : 0,
    total: pool.length,
  }
}
