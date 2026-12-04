import { stars } from './elo'
import type { Film } from './types'
export interface Filters {
  originalMin: number | null
  originalMax: number | null
  currentMin: number | null
  currentMax: number | null
  yearMin: number | null
  yearMax: number | null
  genre: string
  director: string
  actor: string
  subset: string[]
}
export const noFilters = (): Filters => ({
  originalMin: null,
  originalMax: null,
  currentMin: null,
  currentMax: null,
  yearMin: null,
  yearMax: null,
  genre: '',
  director: '',
  actor: '',
  subset: [],
})
export const activeFilters = (f: Filters) =>
  Object.values(f).filter((v) => (Array.isArray(v) ? v.length : v !== null && v !== '')).length
export function predicate(filter: Filters) {
  const ids = new Set(filter.subset)
  const range = (v: number | null, lo: number | null, hi: number | null) =>
    (lo === null || (v !== null && v >= lo)) && (hi === null || (v !== null && v <= hi))
  return (f: Film) =>
    range(f.baseline, filter.originalMin, filter.originalMax) &&
    range(f.elo === null ? null : stars(f.elo), filter.currentMin, filter.currentMax) &&
    range(f.year, filter.yearMin, filter.yearMax) &&
    (!ids.size || ids.has(f.id)) &&
    (!filter.genre || !!f.metadata?.genres.some((x) => String(x.id) === filter.genre)) &&
    (!filter.director || !!f.metadata?.directors.some((x) => String(x.id) === filter.director)) &&
    (!filter.actor || !!f.metadata?.cast.some((x) => String(x.id) === filter.actor))
}
