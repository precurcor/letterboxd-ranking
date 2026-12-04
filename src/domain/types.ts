import { noFilters, type Filters } from './filters'
export interface Identity {
  title: string
  year: number | null
  uri: string
  tmdb: string
  imdb: string
}
export interface Credit {
  id: number
  name: string
}
export interface Metadata {
  id: number
  poster: string
  synopsis: string
  runtime: number
  genres: Credit[]
  directors: Credit[]
  cast: Credit[]
}
export interface Film extends Identity {
  id: string
  posterOverride?: { tmdb: string; poster: string }
  removed?: { previousElo: number | null; reviewed?: boolean }
  baseline: number | null
  elo: number | null
  locked: boolean
  excluded: boolean
  metadata: Metadata | null
}
export interface RatingRow extends Identity {
  stars: number | null
}
export type Mode = 'Three buttons' | 'Five buttons' | 'Slider'
export const matchModes = [
  'Adaptive',
  'Random',
  'Similar ratings',
  'Least compared',
  'High uncertainty',
  'Contradiction review',
  'Similar content',
] as const
export type MatchMode = (typeof matchModes)[number]
export const dashboardMetrics = ['Rating change', 'Comparisons', 'Current rating'] as const
export interface Settings {
  showFilmRemoval: boolean
  dashboardView: 'List' | 'Grid'
  dashboardMetric: (typeof dashboardMetrics)[number]
  k: number
  mode: Mode
  match: MatchMode
  bounds: [number, number] | null
  target: number
  original: boolean
  current: boolean
  scores: boolean
  preview: boolean
  centre: number
  spread: number | null
}
export interface Outcome {
  s: number
  w: number
}
export interface Vote extends Outcome {
  left: string
  right: string
  before: [number, number]
  after: [number, number]
  at: number
  k: number
  session: string
}
export interface Anchor {
  id: string
  elo: number
}
export interface Evidence extends Outcome {
  anchor: string
}
export interface Draft {
  film: Identity
  metadata?: Metadata
  existing: string | null
  anchors: Anchor[]
  prior: number
  evidence: Evidence[]
  seen: string[]
}
export interface EstimateLog {
  film: string
  at: number
  draft: Draft
  estimate: number
  before?: number | null
  accepted?: number
  se: number
}
export interface Adjustment {
  kind: string
  at: number
  changes: { id: string; before: number | null; after: number | null }[]
}
export interface Undo {
  label: string
  films: { id: string; before: Film | null }[]
  votes: number
  estimates: number
  adjustments: number
  recent: string[]
  pair: [string, string] | null
  bounds?: [number, number] | null
  draft?: Draft
}
export interface Library {
  version: 1
  filters: Filters
  films: Film[]
  settings: Settings
  votes: Vote[]
  adjustments: Adjustment[]
  estimates: EstimateLog[]
  undo: Undo[]
  recent: string[]
  pair: [string, string] | null
  draft: Draft | null
}
export const defaults: Settings = {
  showFilmRemoval: false,
  dashboardView: 'List',
  dashboardMetric: 'Rating change',
  k: 64,
  mode: 'Three buttons',
  match: 'Adaptive',
  bounds: null,
  target: 5,
  original: false,
  current: false,
  scores: false,
  preview: false,
  centre: 2.5,
  spread: null,
}
export const empty = (): Library => ({
  version: 1,
  filters: noFilters(),
  films: [],
  settings: { ...defaults },
  votes: [],
  adjustments: [],
  estimates: [],
  undo: [],
  recent: [],
  pair: null,
  draft: null,
})
