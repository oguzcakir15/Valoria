import {useCountdown} from './Countdown'
import {clockFace} from './roundTime'
import {useEffect,useRef,useState} from 'react'
import {Catalogue,Ware} from './Catalogue'
import {Clock3, Gavel, Minus, Plus} from 'lucide-react'
import {goods,money} from './marketInfo'
import {supabase} from './client'
import './auction.css'

type Lot={
  day:number;kind:'caravan'|'contract_supply';good:number;quantity:number
  reserve:number;quote:number;price:number;bids:number
}
export type Receipt=Lot & {winner:string|null;mine:boolean}
export type AuctionSheet={
  phase:'auction';revision:number;day:number;auctions?:Receipt[]
  auction:Lot & {
    remaining:number;budget:number;endsAt:number
    players:{name:string;mine:boolean;passed:boolean;leading:boolean}[]
    offers:{name:string;amount:number}[]
  }
}
const title=(lot:Lot)=>lot.quantity+' × '+goods[lot.good-1]

export function AuctionResult({lot}:{lot:Receipt}){
  return <div className="auction-receipt" role="status">
    <Gavel aria-hidden size={21}/>
    <div><strong>Day {lot.day} auction · {title(lot)}</strong>
      <div>{lot.winner?(lot.mine?'You':lot.winner)+' won for '+money(lot.price)+'.':'Unsold. No bids.'}
        {lot.mine?' Added to your stock.':''}</div></div>
    <span>Reserve {money(lot.reserve)} · {lot.bids} {lot.bids===1?'bid':'bids'}</span>
  </div>
}

function LotCard({lot}:{lot:Lot}){
  return <article className="lot-card">
    <span className="lot-origin">{lot.kind==='caravan'?'Caravan consignment':'Supply consignment'}</span>
    <Ware id={lot.good}/>
    <h2>{title(lot)}</h2>
    <dl className="lot-terms">
      <div><dt>Unit quote</dt><dd>{money(lot.quote)}</dd></div>
      <div><dt>Market value</dt><dd>{money(lot.quote*lot.quantity)}</dd></div>
      <div><dt>Reserve</dt><dd>{money(lot.reserve)}</dd></div>
    </dl>
  </article>
}

function lotEntry(lot:Receipt){
  return {day:lot.day,good:lot.good,title:title(lot),status:lot.mine?'Won':lot.winner?'Sold':'Unsold'}
}

export function AuctionHall({s}:{s:{auctions:Receipt[]}}){
  const [chosen,select]=useState<number|null>(null)
  const receipts=[...s.auctions].sort((a,b)=>b.day-a.day)
  const selected=receipts.find(r=>r.day===chosen)??receipts[0]
  return <section className="sale-book" aria-label="Auction Hall">
    <div className="guild-ribbon"><h2><Gavel size={21} aria-hidden/>Auction House</h2><span>{receipts.length} completed</span></div>
    {selected?<div className="catalogue-layout">
      <Catalogue label="Lot catalogue" selected={selected.day} choose={select} entries={receipts.map(lotEntry)}/>
      <LotCard lot={selected}/>
      <section className="register-action">
        <h3>Sale record</h3>
        <AuctionResult lot={selected}/>
        {selected.winner&&<p>Paid per unit · {money(Math.round(selected.price*100/selected.quantity)/100)}</p>}
        <span className="gavel-art" aria-hidden/>
      </section>
    </div>:<div className="empty-sale"><span className="gavel-art" aria-hidden/><h3>Awaiting the first consignment</h3></div>}
    <p className="market-note">Bidding opens automatically when a lot arrives after trading. There is no auction on the final day.</p>
  </section>
}

export function Auction({lot,receipts,room,refresh,blocked}:{receipts:Receipt[];blocked:boolean;lot:AuctionSheet['auction'];room:string;refresh:()=>void}){
  const minimum=Math.max(lot.reserve,lot.price+5)
  const [amount,setAmount]=useState(String(minimum))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [passing,setPassing]=useState(false)
  useEffect(()=>{if(blocked)setPassing(false)},[blocked])
  const box=useRef<HTMLElement>(null)
  const mine=lot.players.find(p=>p.mine)!
  const leader=lot.players.find(p=>p.leading)
  const [chosen,select]=useState(lot.day)
  const archived=receipts.find(r=>r.day===chosen)
  const entries=[{day:lot.day,good:lot.good,title:title(lot),status:'Live'},...receipts.map(lotEntry)]
  const seconds=useCountdown(lot.endsAt)
  const face=clockFace(seconds,false)
  const value=Number(amount)
  const lower=Math.max(minimum,(Math.ceil(value/5)-1)*5)
  const higher=Math.max(minimum,(Math.floor(value/5)+1)*5)
  const problem=value<minimum?'Minimum '+money(minimum):value%5!==0?'Use £5 increments':
    value>lot.budget?'Above your bid limit':''
  useEffect(()=>{
    box.current?.scrollIntoView({block:'start'})
  },[])
  useEffect(()=>{
    if(mine.leading||mine.passed){setError('');setPassing(false)}
  },[mine.leading,mine.passed])
  // Keep the entered amount fixed when another merchant raises. Never silently
  // increase a monetary offer between a pointer press and its click.
  async function act(action:'bid'|'pass'){
    if((action==='pass')!==passing||archived||blocked||busy||!seconds||performance.now()>=lot.endsAt||mine.passed||mine.leading||(action==='bid'&&problem))return
    setBusy(true);setError('')
    try{
      const {error,status}=await supabase!.rpc('valoria_auction',{
        p_room:room,p_day:lot.day,p_action:action,p_amount:action==='bid'?value:null
      })
      if(error)setError(status===0?'Reply interrupted. Check the latest bid or pass status.':error.message)
    }catch{setError('Connection lost. Check the latest offer before trying again.')}
    finally{setBusy(false);setPassing(false);refresh()}
  }
  return <section className="auction parchment" ref={box} aria-label="Special auction">
    <div className="auction-head guild-ribbon">
      <h1><Gavel size={21} aria-hidden/> Auction House</h1>
      <span>{!seconds?'Closing…':archived?'Live lot · Day '+lot.day:mine.leading?'You lead':mine.passed?'Passed':'Day '+lot.day+' · Live'}</span>
      <div role="timer" aria-label="Time remaining" className={face.urgent?'clock urgent':'clock'}><Clock3 size={17} aria-hidden/> {face.text}</div>
      <i aria-hidden className="time-rail" data-urgent={face.urgent||undefined} style={{width:face.width}}/>
    </div>
    <div className="catalogue-layout">
      <Catalogue label="Lot catalogue" selected={archived?.day??lot.day} choose={day=>{setPassing(false);select(day)}} entries={entries}/>
      <LotCard lot={archived??lot}/>
      <div className="register-action">
        {archived?<>
          <h3>Completed sale</h3>
          <AuctionResult lot={archived}/>
          <button className="primary-action full" onClick={()=>select(lot.day)}>Return to live lot</button>
        </>:<>
        <div className="auction-pair" role="status">
          <div><span>{leader?'Leading offer':'Reserve'}</span><strong>{money(lot.price||lot.reserve)}</strong></div>
          <div><span>Your bid limit</span><strong>{money(lot.budget)}</strong></div>
        </div>
        {seconds>0&&!mine.leading&&!mine.passed&&<p className="bid-rule" role="status">
          {passing?'Pass for the rest of this auction?':value<minimum&&leader?'Check the new minimum before bidding.':'Bids are binding. Passing is final.'}
        </p>}
        {!seconds?<p role="status">Checking the final bid…</p>:mine.leading?
          <p role="status" className="auction-state">You lead at {money(lot.price)}. Your offer stands unless someone raises.</p>:
          mine.passed?<p className="auction-state">You passed on this lot. Waiting for bidding to end.</p>:
          <div className="bid-controls" onKeyDown={e=>{if(e.key==='Escape'&&!busy)setPassing(false)}}>
            {lot.budget<minimum?<p>The minimum bid of {money(minimum)} exceeds your limit.</p>:<>
              <div className="bid-input">
                <button aria-label="Decrease bid by £5" disabled={busy||passing||value<=minimum} onClick={()=>setAmount(String(lower))}><Minus size={17}/></button>
                <label>£<input aria-label="Total bid in pounds" inputMode="numeric" value={amount} disabled={busy||passing}
                  onChange={e=>{if(/^\d{0,9}$/.test(e.target.value))setAmount(e.target.value)}}/></label>
                <button aria-label="Increase bid by £5" disabled={busy||passing||higher>lot.budget} onClick={()=>setAmount(String(higher))}><Plus size={17}/></button>
              </div>
              <button disabled={busy||passing} className="use-min" onClick={()=>{setAmount(String(minimum));setError('')}}>Use minimum · {money(minimum)}</button>
            </>}
            {passing?<div className="pass-check">
              <button className="confirm-pass" disabled={blocked||busy} onClick={()=>act('pass')}>Confirm pass</button>
              <button className="pass" disabled={busy} onClick={()=>setPassing(false)}>Cancel</button>
            </div>:<>
              {lot.budget>=minimum&&<button className="primary-action full" disabled={blocked||busy||!!problem} onClick={()=>act('bid')}>
                {problem||'Bid '+money(value)+' for the lot'}</button>}
              <button className="pass" disabled={blocked||busy} onClick={()=>setPassing(true)}>Pass for this lot</button>
            </>}
          </div>}
        {error&&!mine.leading&&!mine.passed&&<p role="alert">{error}</p>}

        <h3>Merchants</h3>
        {lot.players.map(p=><div className="auction-line" key={p.name}>
          <b>{p.name}{p.mine?' (you)':''}</b><span>{p.leading?'Leading':p.passed?'Passed':'In'}</span></div>)}
        <h3>Recent offers · {lot.bids} total</h3>
        {lot.offers.length===0?<p>No offers yet.</p>:lot.offers.map(b=><div key={b.amount} className="auction-line">
          <span>{b.name}</span><strong>{money(b.amount)}</strong></div>)}
        </>}
      </div>
    </div>
    <details className="bid-help"><summary>Bid limits & closing rules</summary><p className="market-note">Your public bid covers the entire lot. Your limit protects £75, committed purchases, debts and cash for missing contract goods. Raise by £5 or more. Each late bid leaves at least 8 seconds to respond. If all challengers pass, bidding ends immediately.</p></details>
  </section>
}
