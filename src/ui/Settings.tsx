import { useState } from 'react'
import { applyScores, boundsPreview } from '../application/library'
import { matchModes, type Settings } from '../domain/types'
import { Heading, StarSelect, UndoButton, errorText, type PageProps } from './shared'
export default function SettingsPage(props: PageProps) {
  const { s, change, busy } = props
  const [boundsOn, setBoundsOn] = useState(!!s.settings.bounds),
    [lo, setLo] = useState(s.settings.bounds?.[0] ?? 0.5),
    [hi, setHi] = useState(s.settings.bounds?.[1] ?? 5)
  const proposed: Settings['bounds'] = boundsOn ? [lo, hi] : null
  let count = 0,
    conflict = ''
  try {
    count = boundsPreview(s, proposed).size
  } catch (e) {
    conflict = errorText(e)
  }
  const patch = (value: Partial<Settings>) =>
    void change((st) => ({
      ...st,
      pair: value.match ? null : st.pair,
      settings: { ...st.settings, ...value },
    }))
  return (
    <>
      <Heading title="Settings">Set how comparisons shape your collection.</Heading>
      <section className="panel">
        <h2>Comparison controls</h2>
        <div className="filter-grid">
          <label>
            Input mode
            <select
              value={s.settings.mode}
              onChange={(e) => patch({ mode: e.target.value as Settings['mode'] })}
            >
              {['Three buttons', 'Five buttons', 'Slider'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Matchmaking
            <select
              value={s.settings.match}
              onChange={(e) => patch({ match: e.target.value as Settings['match'] })}
            >
              {matchModes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Distinct opponents target
            <input
              type="number"
              min="1"
              max="50000"
              value={s.settings.target}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (Number.isInteger(n) && n > 0 && n <= 50000) patch({ target: n })
              }}
            />
          </label>
        </div>
        <label className="range-label">
          Adjustment speed · K {s.settings.k}
          <input
            type="range"
            min={8}
            max={256}
            step={8}
            defaultValue={s.settings.k}
            onPointerUp={(e) => patch({ k: Number(e.currentTarget.value) })}
            onKeyUp={(e) => patch({ k: Number(e.currentTarget.value) })}
          />
        </label>
        <small>8 conservative · 64 default · 256 aggressive. Applies to future votes.</small>
        <label className="check">
          <input
            type="checkbox"
            checked={s.settings.showFilmRemoval}
            disabled={busy}
            onChange={(e) => patch({ showFilmRemoval: e.target.checked })}
          />
          Show “Remove from ratings” on comparison cards
        </label>
        <h3 className="subhead">Comparison hints</h3>
        <div className="checks">
          {(['original', 'current', 'scores', 'preview'] as const).map((k) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                checked={s.settings[k]}
                onChange={(e) => patch({ [k]: e.target.checked })}
              />
              {
                {
                  original: 'Original stars',
                  current: 'Current stars',
                  scores: 'Precise Elo',
                  preview: 'Preview score change',
                }[k]
              }
            </label>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Hard Elo bounds</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={boundsOn}
            onChange={(e) => setBoundsOn(e.target.checked)}
          />
          Enable bounds
        </label>
        <div className="toolbar">
          <label>
            Minimum{' '}
            <StarSelect label="Minimum bound" value={lo} onChange={setLo} disabled={!boundsOn} />
          </label>
          <label>
            Maximum{' '}
            <StarSelect label="Maximum bound" value={hi} onChange={setHi} disabled={!boundsOn} />
          </label>
        </div>
        <p>
          {conflict ||
            count + ' unlocked films would move. Clipping and locks can make updates non-zero-sum.'}
        </p>
        <button
          disabled={
            busy || !!conflict || JSON.stringify(proposed) === JSON.stringify(s.settings.bounds)
          }
          onClick={() =>
            void change((st) =>
              applyScores(st, boundsPreview(st, proposed), 'bounds change', { bounds: proposed }),
            )
          }
        >
          Confirm bounds
        </button>{' '}
        <UndoButton {...props} />
      </section>
      <section className="panel">
        <h2>Normalisation defaults</h2>
        <div className="toolbar">
          <label>
            Target peak{' '}
            <StarSelect
              label="Default peak"
              value={s.settings.centre}
              onChange={(centre) => patch({ centre })}
            />
          </label>
          <label>
            Spread{' '}
            <select
              value={s.settings.spread ?? ''}
              onChange={(e) => patch({ spread: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Auto (current distribution)</option>
              {Array.from({ length: 30 }, (_, i) => (i + 7) / 20).map((n) => (
                <option key={n} value={n}>
                  {n.toFixed(2)} ★
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <section className="panel">
        <h2>Privacy & credits</h2>
        <p>
          Independent, unofficial and non-commercial. Private browsing or clearing site data can
          remove your library. Save backups regularly.
        </p>
        <p>
          Posters come from Cinemeta and <a href="https://www.tvmaze.com/">TVmaze</a>. Compare
          preloads the next two pairs.
        </p>
        <a
          href="https://www.themoviedb.org/about/logos-attribution"
          target="_blank"
          rel="noreferrer"
        >
          TMDB attribution for previously cached metadata
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </section>
    </>
  )
}
