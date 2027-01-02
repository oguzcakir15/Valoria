import {useEffect,useRef,useState} from 'react'
import {Award,ChevronRight,Crown,Flag,RotateCcw} from 'lucide-react'
import type {Sheet} from './Market'
import type {Room} from './types'
import {companies,sum} from './businessModel'
import {accounts,BookSections} from './Ledger'
import {Change,money} from './marketInfo'
import {performanceOf,podium,remember,settlement,type RecordEntry} from './finish'
import {recordGain,replayDays,winningMargin,type RaceDay} from './race'
import {playTime} from './campaign'
import {supabase} from './client'
import './results.css'

type Invitation={target:string|null;days:number|null;phase:Room['phase']|null;count:number;seated:boolean;liquidation:number|null}
type Enter=(id:string)=>Promise<void>
type Props={wide:boolean;report:(day:number)=>void;race:RaceDay[];seats:string[];blocked:boolean;s:Sheet;room:Room;guest:string;enter:Enter;home:()=>void}

function Rematch({room,enter,home,offer,update,blocked}:{blocked:boolean;room:Room;enter:Enter;home:()=>void;offer:Invitation|null;update:(info:Invitation)=>void}){
  const [days,setDays]=useState(room.game_days)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const pending=useRef(false)
  const alive=useRef(false)
  const viewing=useRef<AbortController|null>(null)
  const [retry,recheck]=useState(0)
  const [uncertain,setUncertain]=useState(false)

  async function request(action:'preview'|'open'|'join'|'reopen'){
    const preview=action==='preview'
    if(blocked||pending.current||(preview?viewing.current:uncertain))return
    const target=offer?.target
    if((action==='join'||action==='reopen')&&!target)return
    // Only previews may be cancelled. A host or join request keeps its
    // single pending seat even if the player switches to the report.
    const read=preview?new AbortController():null
    viewing.current?.abort()
    viewing.current=read
    if(!preview){pending.current=true;setBusy(true)}
    const valid=()=>alive.current&&!read?.signal.aborted
    let checkSeat=false
    try{
      const query=supabase!.rpc('valoria_rematch',{
        p_room:room.id,p_days:action==='open'?days:null,p_join:action==='join'?target:null
      })
      const {data,error,status}=await (read?query.abortSignal(read.signal):query)
      if(!valid())return
      if(error){
        checkSeat=!preview&&(status===0||status>=500)
        setError(checkSeat?'Checking whether your seat was saved…':error.message)
        return
      }
      const info=data as Invitation
      update(info)
      setError('')
      setUncertain(false)
      if(preview)return
      if(action==='reopen'&&(info.target!==target||!info.seated)){
        setError('Your seat changed. Check the current invitation.')
        return
      }
      if(info.target&&info.seated)await enter(info.target)
      else if(action==='open')setError('Someone opened a rematch first. Check the length before joining.')
    }catch{
      if(valid()){
        checkSeat=!preview
        setError(preview?'Unable to check the lobby. Please retry.':'Checking whether your seat was saved…')
      }
    }finally{
      if(read){if(viewing.current===read)viewing.current=null}
      else{
        pending.current=false
        if(valid()){
          setBusy(false)
          if(checkSeat){
            // Only read back the seat. Never repeat a host or join request.
            setUncertain(true)
            recheck(n=>n+1)
          }
        }
      }
    }
  }
  useEffect(()=>{
    alive.current=true
    return ()=>{alive.current=false}
  },[])
  useEffect(()=>{
    if(blocked){setUncertain(true);return}
    const check=()=>{if(!document.hidden&&navigator.onLine)void request('preview')}
    check()
    const timer=window.setInterval(check,12000)
    window.addEventListener('focus',check)
    document.addEventListener('visibilitychange',check)
    return ()=>{
      viewing.current?.abort()
      viewing.current=null
      window.clearInterval(timer)
      window.removeEventListener('focus',check)
      document.removeEventListener('visibilitychange',check)
    }
  },[room.id,blocked,retry])

  const disabled=busy||blocked||uncertain
  const status=busy?'Opening…':uncertain&&!blocked&&!error?'Checking…':null
  const available=offer?.phase==='lobby'&&offer.count<4
  return <section className="replay">
    <div className="replay-title"><RotateCcw size={18}/><b>Rematch</b>
      <button className="return-link" disabled={busy} onClick={home}>Return to the inn</button></div>
    {!offer&&!error&&<p role="status">Checking for a new lobby…</p>}
    {offer&&(offer.target?<div className="replay-choice">
      <b>{offer.days} days · {offer.phase==='lobby'?offer.count+' / 4 joined':offer.phase==='results'?'Finished':'Under way'}</b>
      {offer.seated||available?<button disabled={disabled} className="primary-action" onClick={()=>void request(offer.seated?'reopen':'join')}>
        {status??(offer.seated?'Reopen rematch':'Join rematch')}<ChevronRight size={16}/></button>:
        <span>{offer.phase==='lobby'?'Lobby full':'Lobby closed'}</span>}
    </div>:<>
      <div className="replay-choice">
        <select aria-label="Rematch length" disabled={disabled} value={days} onChange={e=>setDays(Number(e.target.value) as Room['game_days'])}>
          {[10,15,30].map(d=><option value={d} key={d}>{d} days</option>)}
        </select>
        <button className="primary-action" disabled={disabled} onClick={()=>void request('open')}>
          {status??'Host rematch'}<ChevronRight size={16}/></button>
      </div>
      <p aria-live="polite">{playTime(days)} at 1–2 min/day. Everyone starts with £2,000. Wait for others to join.</p>
    </>)}
    {error&&<p role="alert">{error} <button disabled={busy||blocked} onClick={()=>void request('preview')}>Refresh</button></p>}
  </section>
}

function Journey({s,wide,report}:Pick<Props,'s'|'wide'|'report'>){
  const [day,setDay]=useState(s.day)
  const series=Array.from({length:s.day+1},(_,d)=>accounts(s,d).wealth)
  if(series.some(n=>n==null||!Number.isFinite(n)))return <p className="market-note">Some daily values are missing from this campaign. Open Report to review recorded days.</p>
  const values=series as number[]
  const high=Math.max(...values),low=Math.min(...values)
  const x=(d:number)=>8+344*d/s.day
  const y=(n:number)=>high===low?47:83-72*(n-low)/(high-low)
  const points=values.map((n,d)=>x(d)+','+y(n)).join(' ')
  const changes=values.slice(1).map((v,i)=>v-values[i])
  const best=Math.max(...changes)
  function inspect(event:React.MouseEvent<SVGSVGElement>){
    const matrix=event.currentTarget.getScreenCTM()
    if(!matrix)return
    const tap=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()).x
    setDay(Math.max(0,Math.min(s.day,Math.round((tap-8)*s.day/344))))
  }
  return <div className="campaign-graph">
    <div><label htmlFor="score-day">{day===0?'Opening':day===s.day?'Finish':'Day '+day}</label>
      <span aria-live="polite">{money(values[day])} {day>0&&<Change value={changes[day-1]}/>}</span></div>
    <svg onClick={inspect} viewBox="0 0 360 94" role="img" aria-label={'Wealth from £2,000 to '+money(values[s.day])+'. Peak '+money(high)}>
      <defs><linearGradient id="fortune" x2="0" y2="1"><stop stopColor="#f7d27d" stopOpacity=".42"/><stop offset="1" stopColor="#f7d27d" stopOpacity="0"/></linearGradient></defs>
      <polygon fill="url(#fortune)" points={'8,94 '+points+' 352,94'}/>
      <path d={'M8 '+y(2000)+'H352'} stroke="#ffebbc88" strokeDasharray="3 4"/>
      <polyline points={points} fill="none" stroke="#f8d482" strokeWidth="2.4" strokeLinejoin="round"/>
      <path d={'M'+x(day)+' 4V91'} stroke="#ffe7ad99"/>
      <circle cx={x(day)} cy={y(values[day])} r="4.5" fill="#fff5c8" stroke="#8d5826" strokeWidth="2"/>
    </svg>
    <div className="close-picker">
      {wide&&<button aria-label="Previous campaign day" disabled={day===0} onClick={()=>setDay(day-1)}>‹</button>}
      <input id="score-day" type="range" min={0} max={s.day} value={day} aria-label="Review campaign day"
        aria-valuetext={day===0?'Opening':day===s.day?'Finish':'Day '+day} onChange={e=>setDay(Number(e.target.value))}/>
      {wide&&<button aria-label="Next campaign day" disabled={day===s.day} onClick={()=>setDay(day+1)}>›</button>}
    </div>
    {wide&&day&&s.history.some(h=>h.day===day)?
      <button className="day-receipt" onClick={()=>report(day)}>Open Day {day} report <ChevronRight size={16} aria-hidden/></button>:
      <div><small>Opening</small><small>Day {s.day}</small></div>}
    <p>{best>0?'Best gain · Day '+(changes.indexOf(best)+1)+' · +'+money(best):'Peak wealth · '+money(high)}</p>
    <small>Earlier days use closing quotes. The final point uses the settled score.</small>
  </div>
}

function Stat({label,value}:{label:string;value:string}){
  return <div className="finish-stat"><span>{label}</span><b>{value}</b></div>
}

const deduction=(n:number)=>(n>0?'−':'')+money(n)

function Breakdown({s,score,stock:receipt,wide,report,page}:Pick<Props,'s'|'wide'|'report'>&{
  score:number;stock:number|null;page:number
}){
  const v=performanceOf(s)
  const {stock,adjustment}=settlement(s,score,receipt)
  return <div className="finish-grid" hidden={wide&&page!==1&&page!==2}>
    <section hidden={wide&&page!==1} data-current-page={page===1}><h3>Your final wealth</h3>
      <Stat label="Cash" value={money(s.cash)}/>
      <Stat label="Stock liquidation" value={stock==null?'—':money(stock)}/>
      <Stat label="Business value" value={money(s.business.value)}/>
      <Stat label="Unpaid maintenance" value={deduction(s.business.debt)}/>
      <Stat label="Unpaid Crown fines" value={deduction(s.crownDebt)}/>
      {s.guild&&<Stat label="Merchant Guild bonus" value={money(s.guild.bonus)}/>}
      {adjustment!==0&&<Stat label="Settlement adjustment" value={money(adjustment)}/>}
      <Stat label="Final score" value={money(score)}/>
      {s.guild&&<p className="market-note">{v.won||s.business.holdings.length?
        'Buying a business or winning a royal contract ends Guild eligibility.':
        !v.sales?'The Guild requires a filled Exchange sale.':
        'The Guild matches positive trading profit up to '+money(s.guild.cap)+' or your net Exchange sales, whichever is lower.'}</p>}
      <p className="market-note">Stock sells at independent prices with a discount on large lots. Businesses retain 85% of their combined cost, rounded to £5.</p>
    </section>
    <section hidden={wide&&page!==1}><h3>Your wealth by day</h3><Journey s={s} wide={wide} report={report}/></section>
    <section hidden={wide&&page!==2} data-current-page={page===2}><h3>Trade ledger</h3>
      <Stat label="Units filled / ordered" value={v.requested?v.filled+' / '+v.requested:'No orders'}/>
      <Stat label="Goods bought" value={money(v.buys)}/>
      <Stat label="Goods sold" value={money(v.sales)}/>
      <Stat label="Trading fees" value={money(v.fees)}/>
      <Stat label="Auctions won" value={String(v.lots)}/>
      <Stat label="Auction spend" value={money(v.spent)}/>
    </section>
    <section hidden={wide&&page!==2}><h3>Other ventures</h3>
      <Stat label="Business investment" value={money(v.invested)}/>
      <Stat label="Business income" value={money(v.income)}/>
      {companies.map((name,index)=>{
        const income=sum(s.business.log.map(day=>day.income[index]??0))
        const count=s.business.holdings.filter(id=>id===index+1).length
        return (count>0||income>0)&&<div className="venture-income" key={name}>
          <span>{name}{count>1?' × '+count:''}</span><span>{money(income)}</span>
        </div>
      })}
      <Stat label="Maintenance paid" value={money(v.maintenance)}/>
      <Stat label="Contracts delivered / won" value={v.delivered+' / '+v.won}/>
      <Stat label="Delivery payments" value={money(v.payment)}/>
      <Stat label="Lost deposits and fines" value={money(v.penalties)}/>
      <Stat label="Intelligence and rumour costs" value={money(v.intelligence)}/>
      <Stat label="Hunt winnings" value={money(v.prize)}/>
    </section>
  </div>
}

function Rankings({race,players,seats,days}:{race:RaceDay[];players:ReturnType<typeof podium>;seats:string[];days:number}){
  const [day,select]=useState<number|null>(null)
  const replay=replayDays(race,players)
  const frame=replay.find(f=>f.day===day)
  const shown=frame?.players??players
  const me=shown.find(p=>p.mine)!
  const earlier=replay.at(-1)
  const before=earlier?.players.find(p=>p.mine)
  const changed=!frame&&earlier&&before&&before.rank!==me.rank
  const total=sum(shown.map(p=>p.score))
  const showShare=total>0&&shown.every(p=>p.score>=0)
  const shared=shown.some(p=>!p.mine&&p.rank===me.rank)
  const gap=shown[0].score-me.score
  return <div className="ranking">
    <h2>Merchant Hall of Fame</h2>
    {replay.length>0&&<div className="race-days" role="group" aria-label="Review the race for the crown">
      {replay.map(f=><button key={f.day} aria-pressed={day===f.day} onClick={()=>select(f.day)}>Day {f.day}</button>)}
      <button aria-pressed={!frame} onClick={()=>select(null)}>Finish</button>
    </div>}
    <p aria-live="polite">{frame?'Day '+frame.day+' · Estimated standings':'Final standings · '+days+' days'}</p>
    <div className="rank-labels" aria-hidden><span>Rank</span><span>Merchant</span><span>Wealth</span><span>Share</span></div>
    <ol className="finish-ranks" aria-label={frame?'Estimated standings on Day '+frame.day:'Final standings'}>
      {shown.map(p=><li key={p.name} className={p.mine?'self':''}>
        <b>{!frame&&p.rank===1?<Crown size={19} aria-label="First"/>:'#'+p.rank}</b>
        <span><i aria-hidden className={'shield seat-'+seats.indexOf(p.name)}/><span>{p.name}{p.mine?' (you)':''}</span></span>
        <strong>{money(p.score)}</strong>
        <small aria-label="Share of total wealth">{showShare?(100*p.score/total).toFixed(1)+'%':'—'}</small>
      </li>)}
    </ol>
    <div className="my-finish" aria-live="polite">
      <span>{shared?'Joint rank':'Rank'} {me.rank} of {shown.length}{gap>0?' · '+money(gap)+' behind first':''}</span>
      {changed&&<span className="rank-shift">{before.rank>me.rank?'Up':'Down'} from #{before.rank} on Day {earlier.day}</span>}
      <span><Change value={me.score-2000}/> since opening</span>
    </div>
  </div>
}

export function Results({race,s,seats,room,guest,enter,home,blocked,wide,report}:Props){
  const [page,choose]=useState(0)
  const [offer,setOffer]=useState<Invitation|null>(null)
  const [records,setRecords]=useState<RecordEntry[]>([])
  const players=podium(s),me=players.find(p=>p.mine)
  const winners=players.filter(p=>p.rank===1)
  const shared=winners.length>1
  const score=me?.score,rank=me?.rank
  useEffect(()=>{
    if(score==null||!rank)return
    setRecords(remember(guest,{id:room.id,days:room.game_days,score,rank,shared}))
  },[room.id,room.game_days,guest,score,rank,shared])
  const sameLength=records.filter(r=>r.days===room.game_days)
  const gain=recordGain(records,room.id,room.game_days)
  const winner=me?.rank===1
  const title=shared?(winner?'You share the crown':'Joint victors'):(winner?'The crown is yours':'Champion of Valoria')
  const margin=winningMargin(players)
  const rematch=offer?.target&&offer.phase==='lobby'?'Rematch · '+offer.count+'/4':'Rematch'
  return <div className="finish">
    {me&&wide&&<BookSections label="Results sections" names={['Winners','My score','Ledger',rematch]} current={page} choose={choose}/>}
    {me?<section className="roll" aria-label="Merchant Hall of Fame" hidden={wide&&page!==0}>
      <div className={'champion'+(winner?' triumph':'')+(shared?' joint':' solo')}>
        <div className="proclamation" role="status">
          <div className="royal-mark" aria-hidden><i/></div>
          <h2>{title}</h2>
        </div>
        <div className={'champions'+(shared&&winners.some(p=>p.name.length>10)?' long-names':'')}>
          {winners.map(p=><div key={p.name}>
            <span className={'portrait seat-'+seats.indexOf(p.name)} aria-hidden/>
            <b>{p.name}</b>
          </div>)}
        </div>
        <div className="winning-score">
          <strong>{money(winners[0].score)}{shared?' each':''}</strong>
          <span>{margin}</span>
        </div>
      </div>
      <Rankings race={race} players={players} seats={seats} days={room.game_days}/>
    </section>:<section className="victory">
      <Flag aria-hidden size={32}/>
      <h2>{s.abandoned?'Campaign abandoned':'Campaign complete'}</h2>
      {s.abandoned&&<p>No winner. Unsettled orders, purchases, royal contracts and rumours were cancelled.</p>}
    </section>}
    <div className="after-match" hidden={wide&&!!me&&page!==3} data-current-page={page===3}>
      <Rematch blocked={blocked} room={room} home={home} enter={enter} offer={offer} update={setOffer}/>
      {me&&sameLength.length>0&&<div className="honours"><Award size={20}/>
        <span>{gain!==null?<strong className="new-record">New {room.game_days}-day best · {money(gain)} above your previous best</strong>:null}
        {room.game_days}-day record · Best {money(Math.max(...sameLength.map(r=>r.score)))} · Solo wins {sameLength.filter(r=>r.rank===1&&!r.shared).length} · Shared wins {sameLength.filter(r=>r.rank===1&&r.shared).length}
        <small>From {sameLength.length} matching {sameLength.length===1?'game':'games'} in the last 30 finishes viewed in this browser.</small></span>
      </div>}
    </div>
    {me&&<Breakdown s={s} wide={wide} report={report} page={page} score={me.score} stock={offer?.liquidation??null}/>}
  </div>
}
