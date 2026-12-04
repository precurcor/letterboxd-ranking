import {bounded,elo,project,stars} from '../domain/elo'
import {fit,nextAnchor} from '../domain/estimator'
import {IdentityIndex,uriKey} from '../domain/identity'
import {match,pairKey} from '../domain/match'
import {empty,type Film,type Library,type Outcome,type RatingRow,type Undo} from '../domain/types'
import type {ImportPreview} from './providers'

export const titleOf=(f:{title:string;uri:string;imdb:string;tmdb:string})=>f.title||f.uri||f.imdb||('TMDB '+f.tmdb)
export const changed=(f:Film)=>f.elo!==null&&stars(f.elo)!==f.baseline
export const newFilm=(r:RatingRow,id=crypto.randomUUID() as string):Film=>({id,title:r.title,year:r.year,uri:r.uri,tmdb:r.tmdb,imdb:r.imdb,baseline:r.stars,elo:r.stars===null?null:elo(r.stars),locked:false,excluded:false,metadata:null})
export function importLibrary(state:Library,p:ImportPreview){
  if(p.conflicts||!p.rows.length)throw Error('Resolve conflicts and supply at least one valid film.')
  if(p.watchedOnly){
    const index=new IdentityIndex(state.films),films=[...state.films]
    for(const r of p.rows){if(!index.find(r)){const f=newFilm({...r,stars:null});films.push(f);index.add(f)}}
    return {...state,films}
  }
  const cache=new Map<string,Film>()
  for(const f of state.films.filter(f=>f.metadata))for(const k of [uriKey(f.uri),f.tmdb&&'t'+f.tmdb,f.imdb&&'i'+f.imdb])if(k)cache.set(k,f)
  const films=p.rows.map(r=>{
    const f=newFilm(r)
    const prior=[uriKey(f.uri),f.tmdb&&'t'+f.tmdb,f.imdb&&'i'+f.imdb].map(k=>cache.get(k)).find(Boolean)
    f.metadata=prior?.metadata??null
    if(f.elo!==null)f.elo=bounded(f.elo,state.settings.bounds)
    return f
  })
  return {...empty(),films,settings:state.settings}
}
export function checkpoint(state:Library,next:Library,ids:string[],label:string,extra:Partial<Undo>={}):Library{
  const byId=new Map(state.films.map(f=>[f.id,f]))
  const undo:Undo={label,films:ids.map(id=>({id,before:byId.get(id)??null})),votes:state.votes.length,adjustments:state.adjustments.length,estimates:state.estimates.length,recent:state.recent,pair:state.pair,...extra}
  return {...next,undo:[...state.undo.slice(-19),undo]}
}
export function undo(s:Library):Library{
  const u=s.undo.at(-1)
  if(!u)return s
  const saved=new Map(u.films.map(f=>[f.id,f.before]))
  return {...s,films:s.films.flatMap(f=>saved.has(f.id)?saved.get(f.id)??[]:f),votes:s.votes.slice(0,u.votes),adjustments:s.adjustments.slice(0,u.adjustments),estimates:s.estimates.slice(0,u.estimates),recent:u.recent,pair:u.pair,draft:u.draft??s.draft,settings:u.bounds!==undefined?{...s.settings,bounds:u.bounds}:s.settings,undo:s.undo.slice(0,-1)}
}
export function advance(s:Library,pool=s.films):Library{
  const recent=s.pair?[...s.recent,pairKey(...s.pair)].slice(-10):s.recent
  return {...s,recent,pair:match(pool,s.votes,recent,s.settings.match)}
}
export function vote(s:Library,pair:[string,string],outcome:Outcome,session:string,eligible=(f:Film)=>!f.excluded):Library{
  if(!s.pair||pair.some((id,i)=>s.pair![i]!==id))throw Error('Pair changed. Review the new pair.')
  const [a,b]=pair.map(id=>s.films.find(f=>f.id===id))
  if(!a||!b||a===b||a.excluded||b.excluded||!eligible(a)||!eligible(b)||a.elo===null||b.elo===null||(a.locked&&b.locked))throw Error('This pair is no longer eligible.')
  const before:[number,number]=[a.elo,b.elo]
  const after=project(...before,outcome,s.settings.k,[a.locked,b.locked],s.settings.bounds)
  const event={left:a.id,right:b.id,before,after,...outcome,k:s.settings.k,at:Date.now(),session}
  const next={...s,films:s.films.map(f=>f===a?{...a,elo:after[0]}:f===b?{...b,elo:after[1]}:f),votes:[...s.votes,event]}
  return checkpoint(s,advance(next,next.films.filter(eligible)),pair,'comparison')
}
export function editFilm(s:Library,id:string,patch:Partial<Pick<Film,'elo'|'locked'|'excluded'>>,label:string){
  const film=s.films.find(f=>f.id===id)
  if(!film)throw Error('Film unavailable.')
  if(patch.elo!==undefined&&film.locked)throw Error('Unlock before editing.')
  if(patch.elo!=null&&bounded(patch.elo,s.settings.bounds)!==patch.elo)throw Error('Rating is outside enabled bounds.')
  const updated={...film,...patch}
  const event={kind:label,at:Date.now(),changes:[{id,before:film.elo,after:updated.elo}]}
  return checkpoint(s,{...s,pair:null,films:s.films.map(f=>f===film?updated:f),adjustments:[...s.adjustments,event]},[id],label)
}
export function draftVote(s:Library,outcome:Outcome|null):Library{
  const d=s.draft
  if(!d)throw Error('No active estimate.')
  const anchor=nextAnchor(d)
  if(!anchor)throw Error('No eligible reference films.')
  const left=d.seen.length%2===0
  return {...s,draft:{...d,seen:[...d.seen,anchor.id],evidence:outcome?[...d.evidence,{...outcome,s:left?outcome.s:1-outcome.s,anchor:anchor.id}]:d.evidence}}
}
export function acceptDraft(s:Library,choice:number):Library{
  const d=s.draft
  if(!d)throw Error('No active estimate.')
  const existing=d.existing?s.films.find(f=>f.id===d.existing):undefined
  if(existing?.locked)throw Error('Unlock before accepting.')
  if(!existing&&new IdentityIndex(s.films).find(d.film))throw Error('This film already exists. Start a new estimate for it.')
  const {rating,se}=fit(d,s.settings.bounds)
  const r=d.evidence.length&&stars(rating)===choice?rating:elo(choice)
  if(bounded(r,s.settings.bounds)!==r)throw Error('Selected rating is outside enabled bounds.')
  const film={...(existing??newFilm({...d.film,stars:null})),elo:r}
  const films=existing?s.films.map(f=>f===existing?film:f):[...s.films,film]
  return checkpoint(s,{...s,films,draft:null,estimates:[...s.estimates,{film:film.id,at:Date.now(),draft:d,estimate:rating,se}]},[film.id],'accepted rating',{draft:d})
}
