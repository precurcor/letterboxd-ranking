import { ArrowRight, GitCompareArrows, Upload } from 'lucide-react'
import { changed } from '../application/library'
import { coverage } from '../domain/statistics'
import { Heading, type PageProps } from './shared'
import { session } from './Compare'
import Collection from './Collection'

export default function Dashboard(props: PageProps) {
  const { s } = props
  const films = s.films.filter((f) => !f.removed)
  const progress = coverage(s)
  const has = films.length > 0
  return (
    <>
      <Heading title="Screening room" />
      <section className={'hero' + (has ? ' has-films' : '')}>
        <div className="hero-body">
          <h2>{has ? 'Your film collection' : 'Bring your films into focus.'}</h2>
          <p>
            {has
              ? films.length +
                ' films · ' +
                s.votes.length +
                ' comparisons · ' +
                progress.percent +
                '% compared'
              : 'Import your Letterboxd collection to compare films, refine your ratings and place your next watch.'}
          </p>
          <a className="primary" href={has ? '#compare' : '#files'}>
            {has ? <GitCompareArrows size={16} /> : <Upload size={16} />}
            {has ? 'Start comparing' : 'Import collection'}
            <ArrowRight size={15} />
          </a>
          {has && (
            <a className="review-link" href="#files">
              Review changes ({films.filter(changed).length})
            </a>
          )}
        </div>
      </section>
      {has && (
        <>
          <Collection {...props} />
          <section className="session">
            <div>
              <h3>Session activity</h3>
              <p>
                {s.votes.filter((v) => v.session === session).length} comparisons this session ·{' '}
                {progress.target} of {progress.total} eligible films at your target
              </p>
            </div>
            <a href="#rate">Rate a new watch →</a>
            <a href="#statistics">Statistics →</a>
          </section>
        </>
      )}
    </>
  )
}
