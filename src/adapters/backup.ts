import { z } from 'zod'
import { noFilters } from '../domain/filters'
import { checkIdentity } from '../domain/identity'
import { bins, bounded } from '../domain/elo'
import { dashboardMetrics, matchModes, type Library } from '../domain/types'
const n = z.number().finite(),
  integer = n.int().nonnegative(),
  id = z.string().min(1),
  bool = z.boolean(),
  star = n.refine((v) => bins.includes(v))
const identity = z
  .object({
    title: z.string(),
    year: n.nullable(),
    uri: z.string(),
    tmdb: z.string(),
    imdb: z.string(),
  })
  .superRefine((v, ctx) => {
    try {
      checkIdentity(v)
    } catch (e) {
      ctx.addIssue({ code: 'custom', message: String(e) })
    }
  })
const credit = z.object({ id: integer, name: z.string() })
const meta = z.object({
  id: integer,
  poster: z.string().regex(/^(|https:\/\/image\.tmdb\.org\/t\/p\/[\w/-]+\.(jpg|png|webp))$/),
  synopsis: z.string(),
  runtime: integer,
  genres: z.array(credit),
  directors: z.array(credit),
  cast: z.array(credit),
})
const film = identity.safeExtend({
  id,
  baseline: star.nullable(),
  elo: n.nullable(),
  locked: bool,
  excluded: bool,
  metadata: meta.nullable(),
  posterOverride: z
    .object({ tmdb: z.string().regex(/^[1-9]\d*$/), poster: meta.shape.poster.min(1) })
    .optional(),
  removed: z.object({ previousElo: n.nullable(), reviewed: bool.optional() }).optional(),
})
const bounds = z
  .tuple([star, star])
  .refine((v) => v[0] <= v[1])
  .nullable()
const settings = z.object({
  showFilmRemoval: bool.default(false),
  dashboardView: z.enum(['List', 'Grid']).default('List'),
  dashboardMetric: z.enum(dashboardMetrics).default('Rating change'),
  k: n.int().min(8).max(256).multipleOf(8),
  mode: z.enum(['Three buttons', 'Five buttons', 'Slider']),
  match: z.enum(matchModes),
  bounds,
  target: integer.min(1),
  original: bool,
  current: bool,
  scores: bool,
  preview: bool,
  centre: star,
  spread: n.min(0.35).max(1.8).nullable(),
})
const outcome = { s: n.min(0).max(1), w: n.min(1).max(2) }
const pair = z.tuple([id, id]).nullable(),
  points = z.tuple([n, n])
const vote = z.object({
  ...outcome,
  left: id,
  right: id,
  before: points,
  after: points,
  at: integer,
  k: settings.shape.k,
  session: id,
})
const draft = z.object({
  film: identity,
  metadata: meta.optional(),
  existing: id.nullable(),
  prior: n,
  anchors: z.array(z.object({ id, elo: n })),
  evidence: z.array(z.object({ ...outcome, anchor: id })),
  seen: z.array(id),
})
const adjustment = z.object({
  kind: id,
  at: integer,
  changes: z.array(z.object({ id, before: n.nullable(), after: n.nullable() })),
})
const estimate = z.object({
  film: id,
  at: integer,
  draft,
  estimate: n,
  before: n.nullable().optional(),
  accepted: n.optional(),
  se: n.positive(),
})
const undo = z.object({
  label: id,
  films: z.array(z.object({ id, before: film.nullable() })),
  votes: integer,
  estimates: integer,
  adjustments: integer,
  recent: z.array(id).max(10),
  pair,
  bounds: bounds.optional(),
  draft: draft.optional(),
})
const filters = z
  .object({
    originalMin: star.nullable(),
    originalMax: star.nullable(),
    currentMin: star.nullable(),
    currentMax: star.nullable(),
    yearMin: integer.nullable(),
    yearMax: integer.nullable(),
    genre: z.string(),
    director: z.string(),
    actor: z.string(),
    subset: z.array(id),
  })
  .default(noFilters)
const schema = z.object({
  filters,
  version: z.literal(1),
  films: z.array(film),
  settings,
  votes: z.array(vote),
  adjustments: z.array(adjustment),
  estimates: z.array(estimate),
  undo: z.array(undo).max(20),
  recent: z.array(id).max(10),
  pair,
  draft: draft.nullable(),
})
export const restore = (raw: string) => validateLibrary(JSON.parse(raw))
export function validateLibrary(value: unknown): Library {
  const result = schema.safeParse(value)
  if (!result.success)
    throw Error('Invalid or unsupported backup at ' + result.error.issues[0].path.join('.'))
  const s = result.data,
    ids = new Set(s.films.map((f) => f.id))
  const valid = (ok: boolean) => {
    if (!ok) throw Error('Backup contains inconsistent film or history references.')
  }
  valid(ids.size === s.films.length)
  for (const f of s.films) {
    valid(f.elo === null || f.elo === bounded(f.elo, s.settings.bounds))
    valid(
      f.removed
        ? f.elo === null && !f.locked && (f.baseline === null || f.removed.previousElo !== null)
        : f.baseline === null || f.elo !== null,
    )
    valid(!f.metadata || !f.tmdb || f.tmdb === String(f.metadata.id))
  }
  const ref = (i: string) => valid(ids.has(i))
  function checkPair(p: string[] | null) {
    if (p) {
      valid(p.length === 2 && p[0] !== p[1])
      p.forEach(ref)
    }
  }
  const checkDraft = (d: Library['draft']) => {
    if (!d) return
    if (d.existing) ref(d.existing)
    const anchors = new Set(d.anchors.map((a) => a.id))
    valid(anchors.size === d.anchors.length && !anchors.has(d.existing ?? ''))
    anchors.forEach(ref)
    valid(d.evidence.every((e) => anchors.has(e.anchor)) && d.seen.every((i) => anchors.has(i)))
  }
  const recent = (r: string[]) =>
    r.forEach((k) => {
      const p: unknown = JSON.parse(k)
      valid(Array.isArray(p))
      checkPair(p as string[])
    })
  s.filters.subset.forEach(ref)
  checkPair(s.pair)
  recent(s.recent)
  checkDraft(s.draft)
  s.votes.forEach((v) => checkPair([v.left, v.right]))
  s.adjustments.forEach((a) => a.changes.forEach((c) => ref(c.id)))
  s.estimates.forEach((e) => {
    ref(e.film)
    checkDraft(e.draft)
  })
  let votes = s.votes.length,
    estimates = s.estimates.length,
    adjustments = s.adjustments.length
  for (const u of [...s.undo].reverse()) {
    valid(u.votes <= votes && u.estimates <= estimates && u.adjustments <= adjustments)
    votes = u.votes
    estimates = u.estimates
    adjustments = u.adjustments
    valid(new Set(u.films.map((f) => f.id)).size === u.films.length)
    u.films.forEach((f) => {
      ref(f.id)
      valid(!f.before || f.before.id === f.id)
      if (!f.before) ids.delete(f.id)
    })
    checkPair(u.pair)
    recent(u.recent)
    checkDraft(u.draft ?? null)
  }
  return s
}
export const backup = (s: Library) => JSON.stringify(s)
