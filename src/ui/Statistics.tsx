import { useMemo, useState } from 'react'
import { coverage, statistics } from '../domain/statistics'
import { uncertainty } from '../domain/match'
import { titleOf } from '../application/library'
import { Distribution } from './Distribution'
import { fmt, signed, Heading, type PageProps } from './shared'
export default function Statistics({ s }: PageProps) {
  const st = useMemo(() => statistics(s), [s]),
    p = coverage(s),
    [film, setFilm] = useState(''),
    [limit, setLimit] = useState(50)
  const selected = film || st.ranked[0]?.id
  const history = [
    ...s.votes
      .filter((v) => v.left === selected || v.right === selected)
      .map((v) => ({
        at: v.at,
        label: 'Comparison',
        before: v.before[Number(v.right === selected)],
        after: v.after[Number(v.right === selected)],
      })),
    ...s.adjustments.flatMap((a) =>
      a.changes.filter((c) => c.id === selected).map((c) => ({ at: a.at, label: a.kind, ...c })),
    ),
    ...s.estimates
      .filter((e) => e.film === selected)
      .map((e) => ({
        at: e.at,
        label: 'Accepted estimate',
        before: e.before ?? null,
        after: e.accepted ?? e.estimate,
      })),
  ].sort((a, b) => b.at - a.at)
  return (
    <>
      <Heading title="Statistics">
        Explore your collection and the evidence behind its current order.
      </Heading>
      <section className="panel">
        <h2>Rating distribution</h2>
        <Distribution
          series={[
            { name: 'Imported', counts: st.original },
            { name: 'Current', counts: st.current },
          ]}
        />
      </section>
      <div className="split">
        <section className="panel">
          <h2>Comparison coverage</h2>
          <p>
            {s.votes.length} completed · {p.covered}/{p.total} eligible films compared · {p.target}{' '}
            at target
          </p>
          <progress value={p.covered} max={p.total || 1} aria-label="Library coverage" />
          <p>
            Mean / median appearances {fmt(st.meanCount)} / {fmt(st.medianCount)}. Distinct
            opponents {fmt(st.meanDistinct)} / {fmt(st.medianDistinct)}.
          </p>
          <p>Under-compared films: {st.under.map(titleOf).join(', ') || 'No rated films yet.'}</p>
          <p>
            {s.estimates.length} accepted new-film sessions ·{' '}
            {s.estimates.reduce((n, e) => n + e.draft.evidence.length, 0)} anchored comparisons.
          </p>
        </section>
        <section className="panel">
          <h2>Rating movement</h2>
          <p>
            From imported Elo · mean signed {signed(st.mean)} · mean absolute {fmt(st.absolute)}
          </p>
          <p>
            Recent empirical stability ·{' '}
            {st.stability === null
              ? 'Not enough comparisons'
              : fmt(st.stability) + ' Elo median absolute change (latest 20 votes)'}
          </p>
          <p>
            Largest increases ·{' '}
            {st.changes
              .filter((c) => c.delta > 0)
              .slice(0, 3)
              .map((c) => titleOf(c.film) + ' ' + signed(c.delta))
              .join(', ') || 'None'}
          </p>
          <p>
            Largest decreases ·{' '}
            {st.changes
              .filter((c) => c.delta < 0)
              .slice(-3)
              .reverse()
              .map((c) => titleOf(c.film) + ' ' + signed(c.delta))
              .join(', ') || 'None'}
          </p>
        </section>
      </div>
      <section className="panel scroll">
        <h2>Collection ranking</h2>
        <small>
          Uncertainty is an information heuristic. Repeated opponents provide less variety.{' '}
          {s.adjustments.some((a) => a.kind === 'normalisation')
            ? 'Evidence includes comparisons from before rescaling.'
            : ''}
        </small>
        <table>
          <thead>
            <tr>
              {['Rank', 'Film', 'Elo', 'Appearances', 'Opponents', 'Uncertainty'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {st.ranked.slice(0, limit).map((f, i) => (
              <tr key={f.id}>
                <td>{i + 1}</td>
                <td>{titleOf(f)}</td>
                <td>{fmt(f.elo)}</td>
                <td>{st.stats.get(f.id)?.count ?? 0}</td>
                <td>{st.stats.get(f.id)?.opponents.size ?? 0}</td>
                <td>{uncertainty(st.stats.get(f.id)).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {st.ranked.length > limit && (
          <button onClick={() => setLimit(limit + 50)}>Show more</button>
        )}
      </section>
      <section className="panel">
        <h2>Film score history</h2>
        <select
          aria-label="Film history"
          value={selected ?? ''}
          onChange={(e) => setFilm(e.target.value)}
        >
          {st.ranked.map((f) => (
            <option key={f.id} value={f.id}>
              {titleOf(f)}
            </option>
          ))}
        </select>
        <ol>
          {history.map((h, i) => (
            <li key={i}>
              {new Date(h.at).toLocaleString()} · {h.label} · {fmt(h.before)} → {fmt(h.after)}
            </li>
          ))}
        </ol>
        {!history.length && <p>No recorded score changes.</p>}
      </section>
      <section className="panel">
        <h2>Comparison sessions</h2>
        {[...st.sessions].reverse().map(([id, v]) => (
          <p key={id}>
            {new Date(v.first).toLocaleString()} – {new Date(v.last).toLocaleTimeString()} ·{' '}
            {v.count} comparisons
          </p>
        ))}
        {!st.sessions.size && <p>No completed sessions yet.</p>}
      </section>
    </>
  )
}
