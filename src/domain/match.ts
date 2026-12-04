import {expected} from './elo'
import type {Film,MatchMode,Vote} from './types'
export const pairKey=(a:string,b:string)=>JSON.stringify([a,b].sort())
export interface Track {count:number; opponents:Set<string>; info:number}
export function tracks(votes:Vote[]){
  const table=new Map<string,Track>()
  for(const v of votes){
    const p=expected(...v.before)
    for(const [id,other] of [[v.left,v.right],[v.right,v.left]]){
      const t=table.get(id)??{count:0,opponents:new Set<string>(),info:0}
      t.count++;t.opponents.add(other);t.info+=v.w*4*p*(1-p);table.set(id,t)
    }
  }
  return table
}
export const uncertainty=(t?:Track)=>1/Math.sqrt(1+(t?.info??0))
function weighted<T>(items:T[],weight:(item:T)=>number,rng:()=>number){
  const weights=items.map(weight)
  let r=rng()*weights.reduce((s,n)=>s+n,0)
  return items[weights.findIndex(n=>(r-=n)<0)]??items[items.length-1]
}
export function match(films:Film[],votes:Vote[],recent:string[],mode:MatchMode,rng=Math.random):[string,string]|null{
  const pool=films.filter(f=>f.elo!==null&&!f.excluded)
  const free=pool.filter(f=>!f.locked)
  if(pool.length<2||!free.length)return null
  const t=tracks(votes)
  const coverage=(f:Film)=>1/(1+(t.get(f.id)?.opponents.size??0))
  const u=(f:Film)=>uncertainty(t.get(f.id))
  const adaptive=mode==='Adaptive'||!['Random','Similar ratings','Least compared','High uncertainty'].includes(mode)
  const random=mode==='Random'||(adaptive&&rng()<.15)
  // Weight the first draw by its legal degree to sample uniform unordered random pairs.
  const first=weighted(pool,f=>random?(f.locked?free.length:pool.length-1):
    mode==='Least compared'?coverage(f)**3/(1+(t.get(f.id)?.count??0)):
    mode==='High uncertainty'?u(f):adaptive?coverage(f)+u(f):1,rng)
  const partners=(f:Film)=>pool.filter(b=>b!==f&&!(b.locked&&f.locked))
  let a=first, options=partners(a)
  const fresh=(f:Film,opts:Film[])=>opts.filter(b=>!recent.includes(pairKey(f.id,b.id)))
  let candidates=fresh(a,options)
  if(!candidates.length){
    // Only endpoints of the bounded recent window can have all their pairs blocked.
    for(const alternate of pool){if(alternate===a)continue
      const opts=partners(alternate),available=fresh(alternate,opts)
      if(available.length){a=alternate;options=opts;candidates=available;break}
    }
  }
  if(!candidates.length)candidates=options
  if(candidates.length>64&&!random){
    for(let i=0;i<64;i++){const j=i+Math.floor(rng()*(candidates.length-i));[candidates[i],candidates[j]]=[candidates[j],candidates[i]]}
    const near=options.filter(b=>!recent.includes(pairKey(a.id,b.id))).sort((x,y)=>Math.abs(x.elo!-a.elo!)-Math.abs(y.elo!-a.elo!)).slice(0,3)
    candidates=[...new Set([...candidates.slice(0,64),...near])]
  }
  const score=(b:Film)=>{
    const p=expected(a.elo!,b.elo!), info=4*p*(1-p),novel=t.get(a.id)?.opponents.has(b.id)?0:1
    if(mode==='Similar ratings')return -Math.abs(a.elo!-b.elo!)+novel*.01
    if(mode==='Least compared')return coverage(b)+novel+1/(1+(t.get(b.id)?.count??0))
    if(mode==='High uncertainty')return info*u(b)+.1*novel
    return .4*info+.3*coverage(b)+.2*u(b)+.1*novel
  }
  let b=candidates[Math.floor(rng()*candidates.length)]
  if(!random){let best=-Infinity;for(const f of candidates){const n=score(f)+rng()*.000001;if(n>best){best=n;b=f}}}
  return rng()<.5?[a.id,b.id]:[b.id,a.id]
}
