import {supplyRun} from './liquidity'
import {DeskPanel,Tips,campaignNote,surveyNote,type Desk} from './Intelligence'
import {comparison,direction,review} from './marketSignals'
import {useState} from 'react'
import {CloudSun, Newspaper, Wheat, Trees, Pickaxe, Scroll, Gem, Flower2} from 'lucide-react'
import {SupplyLabel,Change,goods,headline,money,opening,type Report} from './marketInfo'
import type {Sheet} from './Market'

const symbols=[Wheat,Trees,Pickaxe,Scroll,Flower2,Gem]
const forecasts={
  poor:'Poor growing conditions could tighten wheat supplies.',
  mixed:'Mixed conditions give no clear signal for the wheat harvest.',
  good:'Favourable conditions could bring more wheat to market.'
}

function Source({report:r,label,previous,from,to}:{report:Report;label:string;previous?:number;from?:number;to?:number}){
  const d=direction(r)
  const assessment=review(r,from,to)
  if(r.tier==='verified'){
    const move=previous!=null&&r.quote!=null?r.quote-previous:null
    return <div>Verified ledger<strong>{move==null?'Opening confirmed':
      move===0?'Flat yesterday':(move>0?'Up ':'Down ')+money(Math.abs(move))+' yesterday'}</strong></div>
  }
  if(r.tier==='none')return <div>{label}<span>No report</span></div>
  return <div>{label}
    <strong className={d===1?'gain':d===-1?'loss':''}>
      {d===1?'↑ Upward':d===-1?'↓ Downward':'Unclear'}
    </strong>
    <span>{r.tier==='credible'?'Credible':'Rumour'}</span>
    {assessment&&<span className="assessment">{assessment}</span>}
  </div>
}

export function MarketSignals({s,good,previous}:{s:Sheet;good:number;previous?:number}){
  const edition=s.news.find(e=>e.day===s.day)
  const pair=edition?.reports[good-1]
  const run=supplyRun(s.history,good)
  const survey=s.intel.surveys.find(r=>r.day===s.day&&r.good===good)
  const story=s.intel.tips.find(t=>t.day===s.day)?.stories.find(t=>t.good===good)
  const outlook=good===1&&edition?.outlook
  if(!pair&&!survey&&!story&&!run)return null
  return <section className="market-signals" aria-label={goods[good-1]+' market signals'}>
    <div className="signal-heading">
      <b>{goods[good-1]} · Day {s.day}</b>
      {pair&&<strong className={direction(pair[0])*direction(pair[1])<0?'caution':''}>{comparison(pair)}</strong>}
    </div>
    {pair&&<div className="sources">
      <Source report={pair[0]} label="Merchant press" previous={previous}/>
      <Source report={pair[1]} label="Regional supplier"/>
    </div>}
    {outlook&&<p>{forecasts[outlook]}</p>}
    {story&&<p><b>Unverified</b> · {story.wide?'Widespread':'Local'} shortage rumour.</p>}
    {run&&<p className="supply-history">
      <span>{run.days===1?'Day '+run.day+' close':'Days '+(run.day-run.days+1)+'–'+run.day+' closes'}</span>
      <SupplyLabel level={run.level}/>
    </p>}
    {survey&&<p className="private-signal"><b>Your survey</b> · {surveyNote(survey)}</p>}
  </section>
}

export function News({s,open,desk}:{s:Sheet;desk:Desk;open:(good:number)=>void}){
  const [day,choose]=useState(s.news[0]?.day)
  const issue=s.news.find(n=>n.day===day)
  if(!issue)return <p>{s.phase==='results'?'No editions were recorded for this match.':'The first edition arrives next trading day.'}</p>
  const survey=s.intel.surveys.find(x=>x.day===day)
  const campaign=s.intel.campaigns.find(x=>x.day===day)
  const close=s.history.find(x=>x.day===day)
  const live=!close&&s.phase==='in_game'&&day===s.day
  const start=live?s.prices:day===1?opening.prices:s.history.find(h=>h.day===day-1)?.prices
  const previous=day===2?opening.prices:s.history.find(h=>h.day===day-2)?.prices
  const clashes=issue.reports.filter(([a,b])=>direction(a)*direction(b)<0).length
  return <section className="gazette" aria-label="The Valoria Gazette">
    <div className="line-summary masthead">
      <h2><Newspaper size={22} aria-hidden/>The Valoria Gazette</h2>
      <select value={day} aria-label="News day" onChange={e=>choose(Number(e.target.value))}>
        {s.news.map(n=><option key={n.day} value={n.day}>Day {n.day}{n.event?' · Event':''}</option>)}
      </select>
    </div>
    <div className="dispatch-line">
      <b>{live?'Morning edition':close?'Market closed':'No settlement'}</b>
      <span>{clashes===0?'No opposing forecasts':'Sources disagree on '+clashes+(clashes===1?' good':' goods')}</span>
    </div>
    {issue.outlook&&<div className="weather"><CloudSun size={23} aria-hidden/>
      <span><b>Crop forecast · </b>{forecasts[issue.outlook]}</span></div>}
    <Tips intel={s.intel} day={day}/>
    {live?<DeskPanel s={s} desk={desk}/>:<>
      {survey&&<p className="bulletin">Private survey · {surveyNote(survey)}</p>}
      {campaign?.outcome&&<p className="bulletin">Your campaign · {campaignNote(campaign)}</p>}
    </>}
    {close&&<p className="bulletin">{headline(issue)||'No surprise event at this close.'}</p>}
    <p className="market-note">Arrows show expected price pressure. Rumours are unverified. Credible sources can also be wrong.</p>
    <div className="dispatches">{issue.reports.map(([a,b],i)=>{
      const name=goods[i],Icon=symbols[i]
      const from=start?.[i]??a.quote
      const to=close?.prices[i]
      const conflict=direction(a)*direction(b)<0
      return <article key={name} aria-label={name}>
        <header><Icon aria-hidden size={19}/><b>{name}</b>
          {conflict&&<em>Conflicting reports</em>}
        </header>
        <div className="sources"><Source report={a} label="Merchant press" previous={previous?.[i]} from={from} to={to}/><Source report={b} label="Regional supplier" from={from} to={to}/></div>
        <div className="gazette-price">
          {from!=null&&<span>Open <b>{money(from)}</b></span>}
          {to!=null&&<><span>Close <b>{money(to)}</b></span>
            {from!=null&&(to===from?<b>Unchanged</b>:<Change value={to-from}/>)}</>}
          <SupplyLabel level={close?.supply?.[i]}/>
          {live&&<button aria-label={'View '+name+' quote'} onClick={()=>open(i+1)}>View quote →</button>}
        </div>
      </article>
    })}</div>
  </section>
}
