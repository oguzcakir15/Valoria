import {useState} from 'react'
import {Search, ScrollText} from 'lucide-react'
import {goods,money} from './marketInfo'
import type {Sheet} from './Market'

type Survey={day:number;good:number;supply:'tight'|'ample'|'uncertain';flagged:boolean}
type Campaign={day:number;good:number;outcome:'published'|'disputed'|'exposed'|null;fine:number}
export type Intel={
  surveys:Survey[]; campaigns:Campaign[]; reputation:number
  tips:{day:number;stories:{good:number;wide:boolean}[]}[]
}
export type Desk={
  days:number;available:number;target:number|null;busy:boolean;error:string
  investigate:(id:number)=>void;queue:(id:number|null)=>void;review:()=>void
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
  const good=goods[c.good-1]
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
    {stories.map(t=><p key={t.good}><strong>{goods[t.good-1]} · {t.wide?'Widespread':'Local'}</strong> {claims[t.good-1]}</p>)}
    <span>Merchants can plant stories. Even widespread stories can be false.</span>
  </aside>
}
export function DeskPanel({s,desk}:{s:Sheet;desk:Desk}){
  const [good,select]=useState(desk.target??s.intel.surveys[0]?.good??1)
  const [confirm,ask]=useState(false)
  const last=s.intel.surveys[0],campaign=s.intel.campaigns[0]
  const surveyDay=last?last.day+4:1
  const rumourDay=campaign?campaign.day+5:1
  const canSurvey=s.day>=surveyDay
  const canPlant=s.day>=rumourDay&&s.day<=desk.days-2
  const name=goods[good-1]
  const queued=desk.target===good
  const costCovered=desk.available>=15
  return <section className="desk" aria-label="Private intelligence">
    <div className="desk-top"><b>Private intelligence</b><span>Reputation {s.intel.reputation}%</span></div>
    {last?.day===s.day&&<p role="status">{surveyNote(last)}</p>}
    {campaign?.outcome&&campaign.day===s.day-1&&<p>{campaignNote(campaign)}</p>}
    {desk.target&&<p><b>{goods[desk.target-1]} rumour · £15 {s.ready?'locked':'reserved'}</b>{!s.ready&&
      <button className="review-tip" onClick={desk.review}>Review on Exchange →</button>}</p>}
    {s.ready?<p>Decisions locked for today.</p>:<details>
      <summary>Investigate or plant a rumour</summary>
      <div className="line-summary"><select aria-label="Intelligence commodity" value={good} disabled={desk.busy}
        onChange={e=>{select(Number(e.target.value));ask(false)}}>
        {goods.map((n,i)=><option key={n} value={i+1}>{n}</option>)}</select>
        <span>{money(desk.available)} available</span></div>
      <div className="desk-actions">
        <div><b><Search size={16}/> Investigate</b>
          {canSurvey?<><p>Get a private supplier estimate and check for planted stories. A survey spots 78% of planted stories. Supply estimates can be wrong. Once every four days.</p>
            {confirm?<><p>Spend £15 on {name} now? This cannot be undone.</p>
              <button disabled={desk.busy||!costCovered} onClick={()=>{ask(false);desk.investigate(good)}}>Confirm £15 survey</button>
              <button onClick={()=>ask(false)}>Cancel</button></>:
              <button disabled={desk.busy||!costCovered} onClick={()=>ask(true)}>{costCovered?'Investigate '+name+' · £15':'Need £15 available'}</button>}</>:
            <p>{surveyDay>desk.days?'No more surveys this match.':'Next survey on Day '+surveyDay+'.'}</p>}
        </div>
        <div><b><ScrollText size={16}/> Plant a rumour</b>
          {canPlant?<><p>Plant a shortage story about {name.toLowerCase()}. 66% printed tomorrow, 18% disputed, 16% exposed. Exposure costs up to £25 extra and cuts reputation by 35% (minimum 25%), limiting circulation. Once every five days.</p>
            <button disabled={desk.busy||(!desk.target&&!costCovered)} onClick={()=>{ask(false);desk.queue(queued?null:good)}}>
              {queued?'Remove rumour':desk.target?'Switch to '+name:costCovered?'Queue rumour · £15':'Need £15 available'}</button></>:
            <p>{s.day>desk.days-2?'No campaigns in the final two days.':rumourDay>desk.days-2?'No more campaigns this match.':'Next campaign on Day '+rumourDay+'.'}</p>}
        </div>
      </div>
      {desk.busy&&<p role="status">Saving…</p>}
      {desk.error&&<p role="alert">{desk.error}</p>}
    </details>}
  </section>
}
