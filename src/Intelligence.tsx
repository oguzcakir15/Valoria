import {useState} from 'react'
import {Coins, Swords, Crown, Map, LockKeyhole, ScrollText} from 'lucide-react'
import {Ware} from './Catalogue'
import './intelligence.css'
import {goods,money,fairSupply} from './marketInfo'
import type {Sheet} from './Market'

type Survey={day:number;good:number;supply:'tight'|'ample'|'uncertain';flagged:boolean}
type Campaign={story?:number|null;day:number;good:number;outcome:'published'|'disputed'|'exposed'|null;fine:number}
export type Intel={
  surveys:Survey[]; campaigns:Campaign[]; reputation:number
  tips:{day:number;stories:{story?:number;good:number;wide:boolean}[]}[]
}
export type Desk={
  days:number;available:number;story:number|null;target:number|null;busy:boolean;error:string
  investigate:(id:number)=>void;queue:(id:number|null,story:number|null)=>void;review:()=>void
}

const claims=[
  'Millers say the grain stores are running low.',
  'Shipwrights say timber deliveries are falling short.',
  'Smiths report a shortage of iron at the forges.',
  'Tailors say the caravan brought too little silk.',
  'Dock traders say spice stocks are running low.',
  'Jewellers say cut stones are in short supply.'
]

export function campaignNote(c:Campaign){
  const good=goods[c.good-1]+(c.story?' · '+tales[c.story-1].title+' ·':'')
  switch(c.outcome){
    case 'published':return good+' rumour published in the Day '+(c.day+1)+' edition.'
    case 'disputed':return good+' rumour disputed. The press declined to print it.'
    case 'exposed':return good+' rumour exposed. Fine '+money(c.fine)+'. Reputation penalty applied.'
    default:return good+' rumour locked for tonight.'
  }
}
export function surveyNote(r:Survey){
  return goods[r.good-1]+' supply looks '+r.supply+'. '+(r.flagged?
    'Evidence of a planted shortage story.':'No planted story detected. This check can miss one.')
}
export function Tips({intel,day}:{intel:Intel;day:number}){
  const stories=intel.tips.find(t=>t.day===day)?.stories
  if(!stories?.length)return null
  return <aside className="tavern"><b>Tavern talk · Unverified</b>
    {stories.map(t=><p key={t.good}><strong>{goods[t.good-1]} · {t.wide?'Widespread':'Local'}</strong> {whisper(t.good,t.story)}</p>)}
    <span>Merchants can plant stories. Even widespread stories can be false.</span>
  </aside>
}

// IDs are persisted in campaigns and public editions. Keep their order stable.
const tales=[
  {title:'Price Manipulation',text:'Guild brokers are withholding @ to force up the price.'},
  {title:'Supply Disruption',text:'A washed-out bridge has stranded the latest shipment of @.'},
  {title:'Hidden Stockpiles',text:'Warehouse keepers are hiding @ from the morning market.'},
  {title:'Major Investment',text:'A wealthy trading house is buying up @ for a new venture.'},
  {title:'Large Purchase',text:'A foreign buyer has swept the docks clean of @.'},
  {title:'Royal Interest',text:'The Crown wants first pick of every shipment of @.'},
  {title:'New Regulations',text:'Customs officers are holding back @ under a new royal decree.'},
  {title:'Regional Unrest',text:'Unrest along the border has cut off the supply of @.'}
]
const groups=[
  {label:'Markets & Trade',icon:Coins,ids:[1,2,3]},
  {label:'Rival merchants',icon:Swords,ids:[4,5]},
  {label:'Royal Court',icon:Crown,ids:[6]},
  {label:'Kingdom news',icon:Map,ids:[7,8]}
]
function whisper(good:number,story?:number){
  return story?tales[story-1].text.replace('@',goods[good-1].toLowerCase()):claims[good-1]
}

type Props={s:Sheet;desk:Desk}
export function SpyReport({s,desk}:Props){
  const reports=s.intel.surveys
  const last=reports[0]
  const [good,pick]=useState(last?.good??1)
  const [day,read]=useState<number|null>(null)
  const [confirm,ask]=useState(false)
  const report=reports.find(r=>r.good===good&&(day===null||day===r.day))
  const actual=report&&s.history.find(c=>c.day===report.day)?.supply?.[good-1]
  const fair=s.news.find(n=>n.day===s.day)?.fair
  const publicSupply=fair?.day===s.day&&fairSupply(fair,good)
  const next=last?last.day+4:1
  const open=s.phase==='in_game'&&!s.ready
  const name=goods[good-1]
  const disabled=desk.busy||desk.available<15
  function choose(id:number,issued:number|null=null){
    pick(id);read(issued);ask(false)
  }
  return <section className="intel" aria-label="Royal Spy Report">
    <div className="guild-ribbon"><h2><LockKeyhole size={18} aria-hidden/>Royal Spy Report</h2><span>Private</span></div>
    <div className="intel-grid">
      <div className="intel-menu">
        <h3>Investigation targets</h3>
        <div className="target-list">{goods.map((n,i)=><button key={n} disabled={desk.busy} aria-pressed={good===i+1}
          onClick={()=>choose(i+1)}><Ware id={i+1}/>{n}</button>)}</div>
      </div>
      <div className="dispatch-paper">
        <span className="informant" aria-hidden/>
        <h3>{name}</h3>
        <div role="status">
          {report?<>
            <b>Day {report.day} · {report.day===s.day?'Today’s report':'Archived report'}</b>
            <p>{surveyNote(report)}</p>
            <dl className="lot-terms">
              <div><dt>Supply estimate</dt><dd>{report.supply}</dd></div>
              <div><dt>Price pressure</dt><dd>{report.supply==='tight'?'Possibly up':report.supply==='ample'?'Possibly down':'Unclear'}</dd></div>
              {actual&&<div><dt>Supply at close</dt><dd>{actual}</dd></div>}
              <div><dt>Fee paid</dt><dd>£15</dd></div>
            </dl>
            <p>Estimate for Day {report.day} only. Demand and trades can change the closing price.</p>
          </>:<p>No report on {name} yet. Agents can estimate supply and look for a planted story.</p>}
        </div>
      </div>
      <div className="intel-side">
        <h3>Commission</h3>
        {open&&publicSupply&&<p><b>Fair today</b> · {name} supply is already known to be {publicSupply}. Agents estimate ordinary supply and check for planted stories.</p>}
        {!open?<p>{s.ready?'Decisions locked for today.':'The match has ended.'}</p>:next>s.day?
          <p>{next>desk.days?'No more surveys this match.':'Next survey on Day '+next+'.'}</p>:
          <details key={good} onToggle={e=>{if(!e.currentTarget.open)ask(false)}}>
            <summary>Investigate {name} · £15</summary>
            <p>{money(desk.available)} available. Charged immediately. One survey every four days.</p>
            <p>Agents spot 78% of shortage stories planted by rivals about this good. Supply estimates can be wrong.</p>
            {confirm?<><p>Spend £15 on {name} now? This cannot be undone.</p>
              <button className="intel-action" disabled={disabled} onClick={()=>{choose(good);desk.investigate(good)}}>Confirm £15 survey</button>
              <button disabled={desk.busy} onClick={()=>ask(false)}>Cancel</button></>:
              <button disabled={disabled} onClick={()=>ask(true)}>{desk.available<15?'Need £15 available':'Commission report'}</button>}
          </details>}
        {desk.error&&<p role="alert">{desk.error}</p>}
        <h3>Recent reports</h3>
        {!last&&<p>No reports filed.</p>}
        {reports.map(r=><button className="report-link" key={r.day} disabled={desk.busy} aria-pressed={report===r}
          onClick={()=>choose(r.good,r.day)}>{goods[r.good-1]} · Day {r.day}</button>)}
      </div>
    </div>
  </section>
}

export function WhisperNetwork({s,desk}:Props){
  const [good,pick]=useState(desk.target??1)
  const [id,select]=useState(desk.story??1)
  const last=s.intel.campaigns[0]
  const next=last?last.day+5:1
  const name=goods[good-1]
  const recent=s.intel.tips.flatMap(t=>t.stories.map(story=>({...story,day:t.day}))).slice(0,4)
  const queued=desk.target===good&&desk.story===id
  const closed=s.phase!=='in_game'?'The match has ended.':s.ready?'Decisions locked for today.':
    s.day>desk.days-2?'No campaigns in the final two days.':next>desk.days-2?'No more campaigns this match.':
    next>s.day?'Next campaign on Day '+next+'.':''
  const short=!desk.target&&desk.available<15
  return <section className="intel whispers" aria-label="Tavern Whisper Network">
    <div className="guild-ribbon"><h2><ScrollText size={20} aria-hidden/>Tavern Whisper Network</h2><span>Reputation {s.intel.reputation}%</span></div>
    <div className="intel-grid">
      <div className="intel-menu">
        <h3>Choose a rumour</h3>
        <div className="story-list">{groups.map(({label,icon:Icon,ids})=><div key={label}>
          <b><Icon size={16} aria-hidden/>{label}</b>
          {ids.map(n=><button key={n} aria-pressed={id===n} onClick={()=>select(n)}>{tales[n-1].title}</button>)}
        </div>)}</div>
        <select aria-label="Choose a rumour" value={id} onChange={e=>select(Number(e.target.value))}>
          {groups.map(g=><optgroup key={g.label} label={g.label}>{g.ids.map(n=>
            <option key={n} value={n}>{tales[n-1].title}</option>)}</optgroup>)}
        </select>
      </div>
      <div className="dispatch-paper">
        <div className="tale-heading">
          <span className="informant" aria-hidden/>
          <h3>{tales[id-1].title}</h3>
        </div>
        <p className="claim">“{whisper(good,id)}”</p>
        <label className="story-target"><Ware id={good}/>Target
          <select aria-label="Target commodity" value={good} onChange={e=>pick(Number(e.target.value))}>
            {goods.map((n,i)=><option key={n} value={i+1}>{n}</option>)}
          </select>
        </label>
        <p>Unverified · Buyers may bid higher if they believe it.</p>
        <dl className="lot-terms">
          <div><dt>Your stock</dt><dd>{s.stock[good-1]} × {name}</dd></div>
          <div><dt>Publication</dt><dd>66% next morning</dd></div>
          <div><dt>Disputed / exposed</dt><dd>18% / 16%</dd></div>
        </dl>
        <p>Exposure costs up to £25 extra and cuts reputation by 35% (floor 25%).</p>
        {closed?<p><b>{closed}</b></p>:<>
          <p>Reserve £15 until End Day. One attempt every five days.</p>
          <div className="story-actions">
            <button className="intel-action" disabled={desk.busy||short||queued} onClick={()=>desk.queue(good,id)}>
              {short?'Need £15 available':queued?'Rumour queued':desk.target?'Replace rumour':'Spread rumour · £15'}</button>
            <button disabled={desk.busy} onClick={()=>{if(desk.target)desk.queue(null,null);else desk.review()}}>
              {desk.target?'Remove rumour':'Pass'}</button>
          </div>
        </>}
        <div role="status">{desk.target&&<p><b>{desk.story?tales[desk.story-1].title:'Shortage'} · {goods[desk.target-1]} · £15 {s.ready?'locked':'reserved'}</b>
          {!s.ready&&<button onClick={desk.review}>Review orders →</button>}</p>}</div>
        {desk.error&&<p role="alert">{desk.error}</p>}
      </div>
      <aside className="intel-side">
        <h3>How stories spread</h3>
        <p>Rivals can investigate a printed claim. Lower reputation limits its reach. Prices change only through trading and market conditions.</p>
        <h3>Recent whispers</h3>
        {!recent.length&&<p>The tavern is quiet.</p>}
        {recent.map(t=><div className="tip-record" key={t.day+'-'+t.good}>
          <b>{goods[t.good-1]} · Day {t.day}</b>
          <small>{t.wide?'Widespread':'Local'} · Unverified</small>
          <p>{whisper(t.good,t.story)}</p>
        </div>)}
        <h3>Your campaigns</h3>
        {s.intel.campaigns.length===0&&<p>No campaigns filed.</p>}
        {s.intel.campaigns.map(c=><p key={c.day}>Day {c.day} · {campaignNote(c)}</p>)}
      </aside>
    </div>
  </section>
}
