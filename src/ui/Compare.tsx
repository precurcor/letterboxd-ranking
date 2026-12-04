import { tmdb } from '../adapters/tmdb'
import MatchFilters from './Filters'
import { predicate } from '../domain/filters'
import { contentAvailable } from '../domain/match'
import { useEffect, useMemo, useState } from 'react'
import { advance, setRemoved, titleOf, undo, vote } from '../application/library'
import { project, slider } from '../domain/elo'
import { Decisions, Empty, FilmCard, Heading, signed, UndoButton, type PageProps } from './shared'
export const session = crypto.randomUUID()
export default function Compare(props: PageProps) {
  const { s, change, busy } = props
  const [skips, setSkips] = useState(0)
  const pool = useMemo(
    () => s.films.filter(predicate(s.filters)).filter((f) => f.elo !== null && !f.excluded),
    [s.films, s.filters],
  )
  useEffect(() => {
    const valid = pool.length >= 2 && pool.some((f) => !f.locked)
    if ((!s.pair && valid) || (s.pair && !s.pair.every((id) => pool.some((f) => f.id === id))))
      void change(advance)
  }, [s.pair, pool, change])
  const pair = s.pair,
    [a, b] = pair ? pair.map((id) => s.films.find((f) => f.id === id)) : []
  const act = (o: ReturnType<typeof slider>) => {
    if (pair) void change((st) => vote(st, pair, o, session))
  }
  async function remove(f: typeof a) {
    if (f && (await change((st) => setRemoved(st, f.id, true), true)))
      props.report(
        titleOf(f) + ' removed locally. Review the Letterboxd checklist in Import / Export.',
      )
  }
  return (
    <>
      <Heading title="Compare films" action={<UndoButton {...props} />}>
        Which film would you rather watch again?
      </Heading>
      <div className="toolbar">
        <span>{s.settings.match} matchmaking</span>
        <span>·</span>
        {s.votes.length} completed{' '}
        <a className="push" href="#settings">
          Comparison settings ↗
        </a>
      </div>
      {!tmdb() && a && b && (!a.metadata?.poster || !b.metadata?.poster) && (
        <p>
          <a href="#settings">Enable TMDB posters</a> for this session.
        </p>
      )}
      <MatchFilters {...props} />
      {s.settings.match === 'Similar content' && !contentAvailable(pool) && (
        <p>Using adaptive matchmaking until two eligible films have metadata.</p>
      )}
      {a && b ? (
        <>
          <div className="matchup">
            <FilmCard
              key={a.id}
              film={a}
              onRemove={() => void remove(a)}
              side="Left"
              settings={s.settings}
              choose={s.settings.mode === 'Three buttons' ? () => act(slider(-0.5)) : undefined}
            />
            <span className="versus">vs</span>
            <FilmCard
              key={b.id}
              film={b}
              onRemove={() => void remove(b)}
              side="Right"
              settings={s.settings}
              choose={s.settings.mode === 'Three buttons' ? () => act(slider(0.5)) : undefined}
            />
          </div>
          <Decisions
            key={JSON.stringify([pair, s.votes.length, s.filters, skips])}
            settings={s.settings}
            busy={busy}
            act={act}
            skip={async () => {
              if (await change(advance)) setSkips((n) => n + 1)
            }}
            undo={() => void change(undo)}
            renderPreview={(o) => {
              const next = project(
                a.elo!,
                b.elo!,
                o,
                s.settings.k,
                [a.locked, b.locked],
                s.settings.bounds,
              )
              return (
                'Left ' +
                signed(next[0] - a.elo!) +
                ' Elo · Right ' +
                signed(next[1] - b.elo!) +
                ' Elo'
              )
            }}
          />
        </>
      ) : busy ? (
        <p>Finding a pair…</p>
      ) : (
        <Empty title="A pair needs two eligible films">
          <p>Import at least two rated films. Include both in matchmaking and keep one unlocked.</p>
          <a href="#files">Import a collection →</a>
        </Empty>
      )}
    </>
  )
}
