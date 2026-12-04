import { useMemo, useState } from 'react'
import { autoSpread, normalise } from '../domain/normalise'
import { stars } from '../domain/elo'
import { applyScores } from '../application/library'
import { Distribution } from './Distribution'
import { fmt, Heading, StarSelect, UndoButton, type PageProps } from './shared'
export default function Normalise(props: PageProps) {
  const { s, busy, change } = props,
    [centre, setCentre] = useState(s.settings.centre),
    [mode, setMode] = useState(s.settings.spread === null ? 'Auto' : 'Fixed'),
    [fixed, setFixed] = useState(s.settings.spread ?? 0.85),
    [omit, setOmit] = useState(true)
  const [frozen, setFrozen] = useState<number | null>(null)
  const spread =
    frozen ??
    (mode === 'Fixed'
      ? fixed
      : autoSpread(
          s.films.flatMap((f) => (f.elo !== null && (!omit || !f.excluded) ? [stars(f.elo)] : [])),
        ))
  const plan = useMemo(
    () => normalise(s.films, centre, spread, s.settings.bounds, omit),
    [s.films, centre, spread, s.settings.bounds, omit],
  )
  return (
    <>
      <Heading title="Normalisation" action={<UndoButton {...props} />}>
        Preview a one-time bell curve for your current ratings.
      </Heading>
      <section className="panel">
        <div className="filter-grid">
          <label>
            Target peak
            <StarSelect
              label="Target peak"
              value={centre}
              onChange={(n) => {
                setCentre(n)
                setFrozen(null)
              }}
            />
          </label>
          <label>
            Spread
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value)
                setFrozen(null)
              }}
            >
              <option>Auto</option>
              <option>Fixed</option>
            </select>
          </label>
          <label>
            Spread in stars
            {mode === 'Auto' ? (
              <output>{spread.toFixed(3)}</output>
            ) : (
              <select
                value={fixed}
                onChange={(e) => {
                  setFixed(Number(e.target.value))
                  setFrozen(null)
                }}
              >
                {Array.from({ length: 30 }, (_, i) => (i + 7) / 20).map((n) => (
                  <option key={n} value={n}>
                    {n.toFixed(2)}
                  </option>
                ))}
              </select>
            )}
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={omit}
            onChange={(e) => {
              setOmit(e.target.checked)
              setFrozen(null)
            }}
          />
          Leave excluded films unchanged
        </label>
        <h2>Distribution preview</h2>
        <Distribution
          series={[
            { name: 'Imported', counts: plan.original },
            { name: 'Current', counts: plan.current },
            { name: 'Requested', counts: plan.requested },
            { name: 'Achieved', counts: plan.achieved },
          ]}
        />
        <p>
          {plan.result.size} of {plan.total} films would move · {plan.locked} locked · {plan.split}{' '}
          split ties · {plan.shift.toFixed(2)} Elo mean absolute shift.
        </p>
        <p>
          Achieved mean {plan.mean.toFixed(2)} ★ · median {fmt(plan.median)} ★. The target peak can
          differ from the achieved mean.
        </p>
        {plan.overflow && (
          <p>Locked films exceed a bin quota. Remaining slots follow the available deficits.</p>
        )}
        {plan.crossed && (
          <p>Fixed locks cause some films to cross a locked film in the global order.</p>
        )}
        {s.settings.bounds && <p>Target restricted to {s.settings.bounds.join('–')} ★.</p>}
        <p>
          Applying changes precise scores. Earlier comparisons remain historical. Undo restores the
          full operation.
        </p>
        <button
          className="primary"
          disabled={busy || !plan.result.size}
          onClick={async () => {
            if (
              window.confirm(
                'Apply the previewed distribution to ' + plan.result.size + ' films?',
              ) &&
              (await change((st) => applyScores(st, plan.result, 'normalisation')))
            )
              setFrozen(spread)
          }}
        >
          Apply normalisation
        </button>
      </section>
    </>
  )
}
