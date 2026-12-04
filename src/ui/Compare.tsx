import {useEffect} from 'react'
import {advance,undo,vote} from '../application/library'
import {project,slider} from '../domain/elo'
import {Decisions,Empty,FilmCard,Heading,signed,UndoButton,type PageProps} from './shared'
export const session=crypto.randomUUID()
export default function Compare(props:PageProps){
  const {s,change,busy}=props
  useEffect(()=>{if(!s.pair&&s.films.filter(f=>f.elo!==null&&!f.excluded).length>=2&&s.films.some(f=>f.elo!==null&&!f.excluded&&!f.locked))void change(advance)},[s.pair,s.films,change])
  const pair=s.pair, [a,b]=pair?pair.map(id=>s.films.find(f=>f.id===id)):[]
  const act=(o:ReturnType<typeof slider>)=>{if(pair)void change(st=>vote(st,pair,o,session))}
  return <><Heading title="Compare films" action={<UndoButton {...props}/>}>Which film would you rather watch again?</Heading>
    <div className="toolbar"><span>{s.settings.match} matchmaking</span><span>·</span>{s.votes.length} completed <a className="push" href="#settings">Comparison settings ↗</a></div>
    {a&&b?<><div className="matchup"><FilmCard key={a.id} film={a} side="Left" settings={s.settings} choose={s.settings.mode==='Three buttons'?()=>act(slider(-.5)):undefined}/><span className="versus">vs</span><FilmCard key={b.id} film={b} side="Right" settings={s.settings} choose={s.settings.mode==='Three buttons'?()=>act(slider(.5)):undefined}/></div>
    <Decisions key={JSON.stringify([pair,s.votes.length,s.recent])} settings={s.settings} busy={busy} act={act} skip={()=>void change(advance)} undo={()=>void change(undo)} renderPreview={o=>{const next=project(a.elo!,b.elo!,o,s.settings.k,[a.locked,b.locked],s.settings.bounds);return 'Left '+signed(next[0]-a.elo!)+' Elo · Right '+signed(next[1]-b.elo!)+' Elo'}}/></>:<Empty title="A pair needs two eligible films"><p>Import at least two rated films. Include both in matchmaking and keep one unlocked.</p><a href="#files">Import a collection →</a></Empty>}</>
}
