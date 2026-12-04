import type { Outcome, Settings } from './types'
export const bins = Array.from({ length: 10 }, (_, i) => (i + 1) / 2)
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const elo = (stars: number) => 800 + 200 * stars
export const stars = (rating: number) => clamp(Math.round((rating - 800) / 100) / 2, 0.5, 5)
export const bounded = (r: number, b: Settings['bounds']) =>
  b ? clamp(r, elo(b[0]), elo(b[1])) : r
export function expected(a: number, b: number) {
  const d = ((b - a) * Math.LN10) / 400
  const t = Math.exp(-Math.abs(d))
  return d > 0 ? t / (1 + t) : 1 / (1 + t)
}
export function slider(x: number): Outcome {
  if (!Number.isFinite(x) || Math.abs(x) > 1) throw Error('Preference must be between −1 and 1.')
  return Math.abs(x) <= 0.5 ? { s: 0.5 - x, w: 1 } : { s: x < 0 ? 1 : 0, w: 2 * Math.abs(x) }
}
export function project(
  a: number,
  b: number,
  outcome: Outcome,
  k: number,
  locks: [boolean, boolean],
  bounds: Settings['bounds'],
): [number, number] {
  const delta = k * outcome.w * (outcome.s - expected(a, b))
  return [locks[0] ? a : bounded(a + delta, bounds), locks[1] ? b : bounded(b - delta, bounds)]
}
export function median(values: number[]) {
  if (!values.length) return 0
  const v = [...values].sort((a, b) => a - b),
    i = Math.floor(v.length / 2)
  return v.length % 2 ? v[i] : v[i - 1] / 2 + v[i] / 2
}
