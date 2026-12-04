import {
  ArrowRight,
  ArrowUpRight,
  Clapperboard,
  Film,
  GitCompareArrows,
  Layers3,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Upload,
  History,
} from 'lucide-react'
import { changed } from '../application/library'
import { coverage } from '../domain/statistics'
import type { Library } from '../domain/types'
import { session } from './Compare'
export default function Dashboard({ s }: { s: Library }) {
  const p = coverage(s),
    changes = s.films.filter(changed).length,
    has = s.films.length > 0
  const metrics = [
    { name: 'Films in library', value: s.films.length, icon: Film, color: 'amber' },
    { name: 'Comparisons', value: s.votes.length, icon: GitCompareArrows, color: 'blue' },
    { name: 'Library coverage', value: p.percent + '%', icon: ScanLine, color: 'green' },
    { name: 'Changed ratings', value: changes, icon: SlidersHorizontal, color: 'purple' },
  ]
  const actions = [
    {
      title: 'Compare films',
      copy: 'Choose between two films to refine your ratings.',
      href: 'compare',
      icon: GitCompareArrows,
      color: 'amber',
    },
    {
      title: 'Rate a movie',
      copy: 'Place a new watch among films you know.',
      href: 'rate',
      icon: Sparkles,
      color: 'green',
    },
    {
      title: 'Review changes',
      copy: 'Check your new ratings before exporting.',
      href: 'files',
      icon: Layers3,
      color: 'blue',
    },
  ]
  return (
    <>
      <header className="heading">
        <div>
          <h1>Screening room</h1>
          <p>Your personal film ratings workspace.</p>
        </div>
      </header>
      <section className="hero">
        <div className="hero-body">
          <div className="eyebrow">
            <Clapperboard size={15} />
            {has ? 'YOUR COLLECTION' : 'GET STARTED'}
          </div>
          <h2>{has ? 'Back to your collection.' : 'Bring your films into focus.'}</h2>
          <p>
            {has
              ? 'Compare familiar films head to head and see how your ratings evolve.'
              : 'Import your Letterboxd collection to compare films, refine your ratings and place your next watch.'}
          </p>
          <a className="primary" href={has ? '#compare' : '#files'}>
            {has ? <GitCompareArrows size={16} /> : <Upload size={16} />}
            {has ? 'Start comparing' : 'Import collection'}
            <ArrowRight size={15} />
          </a>
        </div>
      </section>
      <h2 className="section-title">Collection overview</h2>
      <div className="metrics">
        {metrics.map((m) => (
          <div className="metric" key={m.name}>
            <span className={'icon-box ' + m.color}>
              <m.icon size={18} />
            </span>
            <strong>{m.value}</strong>
            <span>{m.name}</span>
          </div>
        ))}
      </div>
      <h2 className="section-title">Quick actions</h2>
      <div className="actions">
        {actions.map((a) => (
          <a className="action" href={'#' + a.href} key={a.href}>
            <div>
              <span className={'icon-box ' + a.color}>
                <a.icon size={21} />
              </span>
              <ArrowUpRight size={16} />
            </div>
            <h3>{a.title}</h3>
            <p>{a.copy}</p>
          </a>
        ))}
      </div>
      <section className="session">
        <History size={19} />
        <div>
          <h3>Session activity</h3>
          <p>
            {s.votes.length
              ? s.votes.filter((v) => v.session === session).length +
                ' comparisons this session · ' +
                p.target +
                ' of ' +
                p.total +
                ' eligible films at your coverage target.'
              : 'Your comparison activity will appear here after your first matchup.'}
          </p>
        </div>
        <a href="#statistics">
          Statistics <ArrowRight size={13} />
        </a>
      </section>
    </>
  )
}
