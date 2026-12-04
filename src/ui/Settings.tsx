import {Heading,type PageProps} from './shared'
export default function SettingsPage({s,change}:PageProps){
  return <><Heading title="Settings">Set how comparisons shape your collection.</Heading><section className="panel form"><h2>Comparisons</h2>
    <label>Matchmaking<select value={s.settings.match} onChange={e=>void change(st=>({...st,pair:null,settings:{...st.settings,match:e.target.value as typeof st.settings.match}}))}>{['Adaptive','Random'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Adjustment speed · K {s.settings.k}<input type="range" min={8} max={256} step={8} value={s.settings.k} onChange={e=>{const k=Number(e.target.value);void change(st=>({...st,settings:{...st.settings,k}}))}}/></label><small>8 conservative · 64 default · 256 aggressive. Applies to future votes.</small></section>
    <section className="panel"><h2>Privacy & credits</h2><p>Independent, unofficial and non-commercial. Your ratings, history and backups stay in this browser. Private browsing or clearing site data can remove your library. Save backups regularly.</p></section></>
}
