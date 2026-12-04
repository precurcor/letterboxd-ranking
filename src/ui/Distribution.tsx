import { bins } from '../domain/elo'
export function Distribution({ series }: { series: { name: string; counts: number[] }[] }) {
  const max = Math.max(1, ...series.flatMap((s) => s.counts))
  return (
    <figure className="distribution">
      <figcaption>
        {series.map((s, i) => (
          <span key={s.name}>
            <i className={'series color' + i} />
            {s.name}
          </span>
        ))}
      </figcaption>
      <div className="bins">
        {bins.map((v, i) => (
          <div className="bin" key={v}>
            <div
              className="bars"
              tabIndex={0}
              aria-label={v + ' stars: ' + series.map((s) => s.name + ' ' + s.counts[i]).join(', ')}
              title={series.map((s) => s.name + ' ' + s.counts[i]).join(' · ')}
            >
              {series.map((s, j) => (
                <i
                  className={'series color' + j}
                  style={{ height: (s.counts[i] / max) * 100 + '%' }}
                  key={s.name}
                />
              ))}
            </div>
            <small>{v}</small>
          </div>
        ))}
      </div>
    </figure>
  )
}
