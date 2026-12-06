import { useState } from 'react'
import { applyScores, boundsPreview } from '../application/library'
import { setCredential, tmdb } from '../adapters/tmdb'
import { matchModes, type Settings } from '../domain/types'
import { Heading, StarSelect, UndoButton, errorText, type PageProps } from './shared'
export default function SettingsPage(props: PageProps) {
  const { s, change, busy, report } = props
  const [token, setToken] = useState(''),
    [connected, setConnected] = useState(!!tmdb()),
    [boundsOn, setBoundsOn] = useState(!!s.settings.bounds),
    [lo, setLo] = useState(s.settings.bounds?.[0] ?? 0.5),
    [hi, setHi] = useState(s.settings.bounds?.[1] ?? 5)
  const [checking, setChecking] = useState(false)
  const [diagnostic, setDiagnostic] = useState('')
  async function testPosters() {
    const provider = tmdb()
    if (!provider) return
    setChecking(true)
    setDiagnostic('Checking TMDB with a public film…')
    try {
      const m = await provider.details('11')
      if (provider !== tmdb()) return
      let message = 'TMDB accepted the credential. This film has no poster.'
      if (m.poster) {
        const image = new Image()
        image.referrerPolicy = 'no-referrer'
        image.src = m.poster
        try {
          await image.decode()
          message = 'TMDB accepted the credential and the poster loaded.'
        } catch {
          message = 'TMDB returned film details, but the poster could not load from image.tmdb.org.'
        }
      }
      if (provider === tmdb()) setDiagnostic(message)
    } catch (e) {
      if (provider === tmdb()) setDiagnostic(errorText(e))
    } finally {
      setChecking(false)
    }
  }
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
      <section className="panel form">
        <h2>Optional TMDB metadata</h2>
        <p>
          Visible films automatically look up artwork through Cinemeta and{' '}
          <a href="https://www.tvmaze.com/">TVmaze</a>. TV episodes can use their series poster. A
          TMDB credential adds credits and alternative artwork. TMDB searches send film titles,
          years or IDs to TMDB. Ratings and comparison history stay local.
        </p>
        <label>
          API read access token or v3 key
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <div className="toolbar">
          <button
            disabled={!token.trim()}
            onClick={() => {
              setCredential(token)
              setDiagnostic('')
              setToken('')
              setConnected(true)
              report('Credential enabled in memory for this tab.')
            }}
          >
            Use credential
          </button>
          <button
            disabled={!connected}
            onClick={() => {
              setCredential('')
              setDiagnostic('')
              setToken('')
              setConnected(false)
              report('Credential removed.')
            }}
          >
            Remove credential
          </button>
          <button disabled={!connected || checking} onClick={() => void testPosters()}>
            Test poster connection
          </button>
        </div>
        <small>
          {diagnostic && (
            <span className="block" role="status">
              {diagnostic}
            </span>
          )}
          {connected ? 'Credential in session memory' : 'No credential configured'} · Cleared on
          reload · Excluded from backups
        </small>
      </section>
      <section className="panel">
        <h2>Privacy & credits</h2>
        <p>
          Independent, unofficial and non-commercial. Private browsing or clearing site data can
          remove your library. Save backups regularly.
        </p>
        <a
          href="https://www.themoviedb.org/about/logos-attribution"
          target="_blank"
          rel="noreferrer"
        >
          {connected ? (
            <img
              width="85"
              alt="TMDB"
              src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
            />
          ) : (
            'TMDB attribution'
          )}
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </section>
    </>
  )
}
