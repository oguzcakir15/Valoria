import {useState} from 'react'
import {FairStory} from './Fair'
import {supplyRun} from './liquidity'
import {SpyReport,WhisperNetwork,Tips,campaignNote,surveyNote,type Desk} from './Intelligence'
import {comparison,direction,review} from './marketSignals'
import {Wheat, Trees, Pickaxe, Scroll, Gem, Flower2} from 'lucide-react'
import {fairSupply,SupplyLabel,Change,goods,headline,money,opening,type Report} from './marketInfo'
import type {Sheet} from './Market'
import {Ware} from './Catalogue'
import {dispatches} from './editions'

const symbols=[Wheat,Trees,Pickaxe,Scroll,Flower2,Gem]
const forecasts={
  poor:'Poor growing conditions could tighten wheat supplies.',
  mixed:'Mixed conditions give no clear signal for the wheat harvest.',
  good:'Favourable conditions could bring more wheat to market.'
}

function Source({report:r,label,previous}:{report:Report;label:string;previous?:number}){
  const d=direction(r)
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
  </div>
}

export function MarketSignals({s,good,previous}:{s:Sheet;good:number;previous?:number}){
  const edition=s.news.find(e=>e.day===s.day)
  const supply=fairSupply(edition?.fair,good)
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
    {supply&&<p><b>Fair {edition?.fair?.day===s.day?'today':'tomorrow'}</b> · {supply==='ample'?'Ample':'Tight'} supply for one day.</p>}
    {outlook&&<p>{forecasts[outlook]}</p>}
    {story&&<p><b>Unverified</b> · {story.wide?'Widespread':'Local'} shortage rumour.</p>}
    {run&&<p className="supply-history">
      <span>{run.days===1?'Day '+run.day+' close':'Days '+(run.day-run.days+1)+'–'+run.day+' closes'}</span>
      <SupplyLabel level={run.level}/>
    </p>}
    {survey&&<p className="private-signal"><b>Your survey</b> · {surveyNote(survey)}</p>}
  </section>
}

type IssueSelection={wide:boolean;day:number;choose:(day:number)=>void}
export function News({s,wide,pocket,open,desk,page,show,day,choose}:IssueSelection&{s:Sheet;pocket:boolean;desk:Desk;page:string;show:(label:string)=>void;open:(good:number)=>void}){
  return <>
    <nav className="press-nav" aria-label="News and intelligence">
      {['Herald','Spy Report','Tavern'].map(label=><button key={label} aria-pressed={page===label} onClick={()=>show(label)}>{label}</button>)}
    </nav>
    {page==='Herald'?<Herald key={day} wide={wide} s={s} pocket={pocket} open={open} day={day} choose={choose}/>:page==='Spy Report'?<SpyReport s={s} desk={desk}/>:<WhisperNetwork s={s} desk={desk}/>}
  </>
}

function Herald({s,wide,pocket,open,day,choose}:IssueSelection&{s:Sheet;pocket:boolean;open:(good:number)=>void}){
  const [reading,read]=useState<number|null>(null)
  const issue=s.news.find(n=>n.day===day)
  if(!issue)return <p>{s.phase==='results'?'No editions were recorded for this match.':'The first edition arrives next trading day.'}</p>
  const survey=s.intel.surveys.find(x=>x.day===day)
  const campaign=s.intel.campaigns.find(x=>x.day===day)
  const close=s.history.find(x=>x.day===day)
  const live=!close&&s.phase==='in_game'&&day===s.day
  const start=live?s.prices:day===1?opening.prices:s.history.find(h=>h.day===day-1)?.prices
  const previous=day===2?opening.prices:s.history.find(h=>h.day===day-2)?.prices
  const {reports}=issue
  const {credible,rumours}=dispatches(issue)
  const clashes=reports.filter(([a,b])=>direction(a)*direction(b)<0).length
  // The lead uses published information only. A rumour never becomes a fact.
  const divided=reports.findIndex(([a,b])=>direction(a)*direction(b)<0)
  const agreement=reports.findIndex(([a,b])=>direction(a)*direction(b)>0)
  const lead=close&&issue.event?headline(issue):
    divided>=0?'Merchants divided over '+goods[divided].toLowerCase():
    agreement>=0?'Two sources predict '+(direction(reports[agreement][0])>0?'a rise':'a fall')+' in '+goods[agreement].toLowerCase():
    issue.outlook==='poor'?'Growers fear a lean harvest':issue.outlook==='good'?'A promising season for wheat':'Word from the trading floor'
  // Keep the forecast note in the shorter column.
  const notices=credible.length<=rumours.length?credible:rumours
  const almanac=<div className="almanac">
    <p className="market-note">Forecasts can be wrong. A verified opening quote confirms only the starting price.</p>
  </div>
  function column(title:string,items:typeof credible){
    return <section className="news-column">
      <h3>{title}</h3>
      {items.length===0&&<p>None in this edition.</p>}
      {items.map(({index,source,report})=>{
        const movement=direction(report)
        const from=start?.[index]??reports[index][0].quote
        const assessment=review(report,from,close?.prices[index])
        return <div className="news-item" key={source+index}>
          <div><strong>{goods[index]}</strong>
            <b className={movement===1?'gain':movement===-1?'loss':''}>
              {movement===1?'↑ Upward pressure':movement===-1?'↓ Downward pressure':'Direction unclear'}
            </b>
          </div>
          <small>{source}{assessment&&' · '+assessment}</small>
        </div>
      })}
      {items===rumours&&<Tips intel={s.intel} day={day}/>}
      {items===notices&&almanac}
    </section>
  }
  const masthead=(
    <div className="masthead">
      <span className="engraving herald-rider" aria-hidden/>
      <h2><small>Kingdom of Valoria</small>The Valoria Herald</h2>
      <span className="engraving herald-port" aria-hidden/>
    </div>
  )
  function summary(i:number){
    const [a,b]=reports[i]
    const price=close?.prices[i]??start?.[i]??a.quote
    const moves=[direction(a),direction(b)]
    const d=moves[0]||moves[1]
    const rated=[a,b].some(r=>r.tier==='credible'&&direction(r)!==0)
    const label=moves[0]*moves[1]<0?'Sources disagree':!d?'No clear forecast':
      (rated?'Credible':'Rumour')+(d>0?' · rise':' · fall')
    return <>
      <Ware id={i+1}/><span><b>{goods[i]}</b><small>{label}</small></span>
      <strong>{price!=null?money(price):'—'}</strong>
    </>
  }
  function evidence(i:number){
    const [a,b]=reports[i]
    const name=goods[i],from=start?.[i]??a.quote,to=close?.prices[i]
    return <>
      <div className="dispatch-sources">
        {[a,b].map((report,j)=>{
          const assessment=review(report,from,to)
          return <div key={j}>
            <Source report={report} label={j?'Regional supplier':'Merchant press'} previous={previous?.[i]}/>
            {assessment&&<small>{assessment}</small>}
          </div>
        })}
      </div>
      <div className="gazette-price">
        {from!=null&&<span>Open <b>{money(from)}</b></span>}
        {to!=null&&<><span>Close <b>{money(to)}</b></span>
          {from!=null&&(to===from?<b>Unchanged</b>:<Change value={to-from}/>)}</>}
        <SupplyLabel level={close?.supply?.[i]}/>
        {live&&<button aria-label={'View '+name+' quote'} onClick={()=>open(i+1)}>{s.ready?'View quote':'Trade '+name} →</button>}
      </div>
    </>
  }
  return <section className="gazette" aria-label="The Valoria Herald">
    {!wide&&masthead}
    <div className="dispatch-line">
      <b>{live?'Morning edition':close?'Market closed':'No settlement'}</b>
      {!pocket&&<span>{clashes===0?'No opposing forecasts':'Sources disagree on '+clashes+(clashes===1?' good':' goods')}</span>}
      <select value={day} aria-label="News day" onChange={e=>choose(Number(e.target.value))}>
        {s.news.map(n=><option key={n.day} value={n.day}>Day {n.day}{n.fair?.day===n.day?' · Fair':''}{n.event?' · Event':''}</option>)}
      </select>
    </div>
    {wide&&reading!=null?<section className="dispatch-detail" aria-live="polite" aria-label={goods[reading]+' reports'}>
      <header>
        <h3><Ware id={reading+1}/>{goods[reading]}</h3>
        <button onClick={()=>read(null)}>‹ Headlines</button>
      </header>
      {evidence(reading)}
    </section>:<div className="front-page">
      {wide&&masthead}
      {issue.fair&&<FairStory fair={issue.fair} day={day} prices={start} close={close?.prices} open={live?open:undefined}/>}
      <header className="lead-story">
        <h3>{lead}</h3>
        {issue.outlook&&<p>{forecasts[issue.outlook]}</p>}
        {close&&!issue.event&&<p>No surprise event at this close.</p>}
      </header>
    </div>}
    {!pocket&&<div className="news-columns">
      {column('Credible reports',credible)}
      {column('Unverified rumours',rumours)}
    </div>}
    {pocket&&<Tips intel={s.intel} day={day}/>}
    {!live&&<>
      {survey&&<p className="bulletin">Private survey · {surveyNote(survey)}</p>}
      {campaign?.outcome&&<p className="bulletin">Your campaign · {campaignNote(campaign)}</p>}
    </>}
    {!pocket&&<h3 className="trade-heading">Trade notices</h3>}
    {pocket&&<div className="herald-list">
      <h3 className="trade-heading">Reports &amp; prices</h3>
      {wide?<div className="report-choices" role="group" aria-label="Compare sources by good">
        {reports.map((_,i)=><button key={i} aria-pressed={reading===i} onClick={()=>read(reading===i?null:i)}>
          {summary(i)}
        </button>)}
      </div>:reports.map((_,i)=><details key={i} open={reading===i}>
        <summary onClick={e=>{e.preventDefault();read(reading===i?null:i)}}>{summary(i)}</summary>
        {evidence(i)}
      </details>)}
      <p className="market-note">{wide&&'Tap a good to compare sources. '}{clashes===0?'No opposing forecasts.':'Sources disagree on '+clashes+(clashes===1?' good.':' goods.')}</p>
      {almanac}
    </div>}

    {!pocket&&<div className="dispatches">{reports.map(([a,b],i)=>{
      const name=goods[i],Icon=symbols[i]
      const from=start?.[i]??a.quote
      const to=close?.prices[i]
      const conflict=direction(a)*direction(b)<0
      const change=from!=null&&previous?.[i]!=null?from-previous[i]:null
      return <article key={name} aria-label={name}>
        <header><Icon aria-hidden size={18}/><b>{name}</b>
          {conflict&&<em>Conflicting reports</em>}
          {a.tier==='verified'&&<span>Verified opening{change!=null&&
            (change===0?' · flat yesterday':' · '+(change>0?'up ':'down ')+money(Math.abs(change))+' yesterday')}</span>}
          {a.tier==='none'&&b.tier==='none'&&<span>No reports</span>}
        </header>
        <div className="gazette-price">
          {from!=null&&<span>Open <b>{money(from)}</b></span>}
          {to!=null&&<><span>Close <b>{money(to)}</b></span>
            {from!=null&&(to===from?<b>Unchanged</b>:<Change value={to-from}/>)}</>}
          <SupplyLabel level={close?.supply?.[i]}/>
          {live&&<button aria-label={'View '+name+' quote'} onClick={()=>open(i+1)}>View quote →</button>}
        </div>
      </article>
    })}</div>}
  </section>
}
