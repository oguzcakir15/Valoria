import {useState} from 'react'
import {goods,money} from './Ledger'
import type {Sheet} from './Market'

type Report={tier:'verified'|'credible'|'unverified'|'none';direction?:number;quote?:number}
export type Edition={day:number;event:number|null;reports:[Report,Report][]}
const tight=['Frost damages the barley and wheat fields','A gale blocks the logging road','Floodwater closes the northern pits','The silk caravan is delayed','Pirates intercept a spice ship','The court orders a new collection of jewels']
const ample=['A bumper harvest fills the granaries','Timber rafts arrive ahead of schedule','A new iron seam opens','Weavers release their winter stock','A spice fleet reaches port','A royal estate sells its collection']
export function headline(e:Edition){
  if(!e.event)return ''
  const i=Math.abs(e.event)-1
  return 'Day '+e.day+' · '+goods[i]+' — '+(e.event>0?tight:ample)[i]+'. '+(e.event>0?'Upward':'Downward')+' pressure.'
}
function Source({report:r,label}:{report:Report;label:string}){
  if(r.tier==='verified')return <div>Verified ledger<strong>Opening quote {money(r.quote!)}</strong></div>
  return <div>{label}<strong>{r.tier==='none'?'No report':
    (r.tier==='credible'?'Credible':'Rumour')+' · '+(r.direction===1?'↑ Rising':r.direction===-1?'↓ Falling':'Unclear')}</strong></div>
}
export function News({s,open}:{s:Sheet;open:(good:number)=>void}){
  const [index,choose]=useState(0)
  const issue=s.news?.[index]
  if(!issue)return <p>No edition for this day. News starts on the next open trading day.</p>
  const close=s.history.find(x=>x.day===issue.day)
  return <section className="gazette">
    <div className="line-summary"><b>The Valoria Gazette</b>
      <select value={index} aria-label="News day" onChange={e=>choose(Number(e.target.value))}>
        {s.news.map((n,i)=><option key={n.day} value={i}>Day {n.day}</option>)}
      </select></div>
    <p className="market-note">Everyone sees the same reports. Arrows show price expectations. Rumours are unverified and even credible sources can be wrong.</p>
    {close&&<p className="bulletin">{headline(issue)||'No surprise event at this close.'}</p>}
    {issue.reports.map(([a,b],i)=><article key={i}>
      <header><b>{goods[i]}</b>
        {a.direction&&b.direction&&a.direction!==b.direction?<em>Conflicting reports</em>:null}
        {close?<span>Closed {money(close.prices[i])}</span>:s.phase==='in_game'&&<button onClick={()=>open(i+1)}>View quote →</button>}
      </header>
      <div className="sources"><Source report={a} label="Merchant press"/><Source report={b} label="Regional supplier"/></div>
    </article>)}
  </section>
}
