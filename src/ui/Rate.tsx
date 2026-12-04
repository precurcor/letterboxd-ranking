import {useState} from 'react'
import {IdentityIndex,checkIdentity} from '../domain/identity'
import {fit,nextAnchor,startDraft} from '../domain/estimator'
import {stars,slider} from '../domain/elo'
import {titleOf,acceptDraft,draftVote,newFilm} from '../application/library'
import {Decisions,Heading,StarSelect,FilmCard,fmt,type PageProps} from './shared'
import type {Identity} from '../domain/types'
const blank:Identity={title:'',year:null,uri:'',tmdb:'',imdb:''}
export default function Rate({s,change,busy,report}:PageProps){
  const [entry,setEntry]=useState(blank),[id,setId]=useState(''),[override,setOverride]=useState<number|null>(null)
  const d=s.draft
  function begin(){void change(st=>{
    const picked=st.films.find(f=>f.id===id), f=picked??entry;checkIdentity(f)
    const existing=picked??new IdentityIndex(st.films).find(f)
    if(existing?.elo!=null&&!window.confirm('Re-estimate this rated film? Its score stays intact until you accept.'))return st
    return {...st,draft:startDraft(existing??f,existing,st.films)}
  })}
  const heading=<Heading title="Rate a movie">Find a rating for a new watch using your own films as references.</Heading>
  if(!d)return <>{heading}<section className="panel form"><h2>Choose your film</h2><label>From your library<select value={id} onChange={e=>setId(e.target.value)}><option value="">Enter a film manually</option>{s.films.map(f=><option key={f.id} value={f.id}>{titleOf(f)} {f.year} · {f.elo===null?'Unrated':'Rated'}</option>)}</select></label>
    {!id&&<><label>Film title<input value={entry.title} onChange={e=>setEntry({...entry,title:e.target.value})}/></label><label>Release year<input type="number" value={entry.year??''} onChange={e=>setEntry({...entry,year:e.target.value?Number(e.target.value):null})}/></label><details><summary>Film identifiers</summary>{(['uri','tmdb','imdb'] as const).map(k=><label key={k}>{({uri:'Letterboxd film URI',tmdb:'TMDB ID',imdb:'IMDb ID'})[k]}<input value={entry[k]} onChange={e=>setEntry({...entry,[k]:e.target.value.trim()})}/></label>)}</details></>}
    <button className="primary" disabled={busy||(!id&&!entry.title&&!entry.uri&&!entry.tmdb&&!entry.imdb)} onClick={begin}>Start estimate</button></section></>
  const anchor=nextAnchor(d),reference=s.films.find(f=>f.id===anchor?.id),est=fit(d,s.settings.bounds),left=d.seen.length%2===0
  const candidate={...newFilm({...d.film,stars:null},'draft'),elo:est.rating}
  const cards=reference?[candidate,{...reference,elo:anchor.elo}]:[]
  if(!left)cards.reverse()
  const submit=(o:ReturnType<typeof slider>|null)=>{setOverride(null);void change(st=>draftVote(st,o))}
  return <>{heading}{reference&&<><div className="matchup">{cards.map((f,i)=><FilmCard film={f} side={f.id==='draft'?'New watch':'Reference'} key={f.id} settings={s.settings} choose={s.settings.mode==='Three buttons'?()=>submit(slider(i===0?-.5:.5)):undefined}/>)}</div><Decisions key={d.seen.length} busy={busy} settings={s.settings} act={submit} skip={()=>submit(null)}/></>}
    <section className="panel"><h2>{titleOf(d.film)}</h2><p>{d.evidence.length?'Suggested rating':'Prior only'} · {fmt(stars(est.rating))} ★ · {d.evidence.length} comparisons · {est.distinct} distinct references</p>
    {d.anchors.length?<p>Approximate evidence range (±1 SE): {fmt(stars(est.rating-est.se))}–{fmt(stars(est.rating+est.se))} ★. {new Set(d.anchors.map(a=>stars(a.elo))).size<2?'Limited reference spread. ':''}Reference scores stay fixed.</p>:<p>No rated anchors yet. Choose a manual rating.</p>}
    <div className="toolbar"><StarSelect label="Accepted rating" value={override??stars(est.rating)} onChange={setOverride}/><button className="primary" disabled={busy} onClick={async()=>{if(await change(st=>acceptDraft(st,override??stars(est.rating)))){setOverride(null);setEntry(blank);setId('');report('Rating accepted. Review it in Import / Export.')}}}>Accept rating</button><button onClick={()=>{setOverride(null);void change(st=>({...st,draft:null}))}}>Cancel estimate</button></div></section></>
}
