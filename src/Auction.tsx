import {useEffect,useRef,useState} from 'react'
import {Clock3, Gavel, Wheat, Trees, Pickaxe, Scroll, Flower2, Gem, Minus, Plus} from 'lucide-react'
import {goods,money} from './marketInfo'
import {supabase} from './client'
import './auction.css'

type Lot={
  day:number;kind:'caravan'|'contract_supply';good:number;quantity:number
  reserve:number;quote:number;price:number;bids:number
}
export type Receipt=Lot & {winner:string|null;mine:boolean}
export type AuctionSheet={
  phase:'auction';revision:number;day:number
  auction:Lot & {
    remaining:number;budget:number;endsAt:number
    players:{name:string;mine:boolean;passed:boolean;leading:boolean}[]
    offers:{name:string;amount:number}[]
  }
}
const icons=[Wheat,Trees,Pickaxe,Scroll,Flower2,Gem]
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

export function Auction({lot,room,refresh,blocked}:{blocked:boolean;lot:AuctionSheet['auction'];room:string;refresh:()=>void}){
  const minimum=Math.max(lot.reserve,lot.price+5)
  const [amount,setAmount]=useState(String(minimum))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [now,setNow]=useState(()=>performance.now())
  const box=useRef<HTMLElement>(null)
  const mine=lot.players.find(p=>p.mine)!
  const leader=lot.players.find(p=>p.leading)
  const Icon=icons[lot.good-1]
  const seconds=Math.max(0,Math.ceil((lot.endsAt-now)/1000))
  const value=Number(amount)
  const problem=value<minimum?'Minimum '+money(minimum):value%5!==0?'Use £5 increments':
    value>lot.budget?'Above your bid limit':''
  useEffect(()=>{
    box.current?.scrollIntoView({block:'start'})
    const id=window.setInterval(()=>setNow(performance.now()),200)
    return ()=>clearInterval(id)
  },[])
  useEffect(()=>{
    if(mine.leading||mine.passed)setError('')
  },[mine.leading,mine.passed])
  // Keep the entered amount fixed when another merchant raises. Never silently
  // increase a monetary offer between a pointer press and its click.
  async function act(action:'bid'|'pass'){
    if(blocked||busy||!seconds||performance.now()>=lot.endsAt||mine.passed||mine.leading||(action==='bid'&&problem))return
    setBusy(true);setError('')
    try{
      const {error,status}=await supabase!.rpc('valoria_auction',{
        p_room:room,p_day:lot.day,p_action:action,p_amount:action==='bid'?value:null
      })
      if(error)setError(status===0?'Reply interrupted. Check the latest bid or pass status.':error.message)
    }catch{setError('Connection lost. Check the latest offer before trying again.')}
    finally{setBusy(false);refresh()}
  }
  return <section className="auction parchment" ref={box} aria-label="Special auction">
    <div className="auction-head">
      <div><span>Day {lot.day} · After market close</span><h1><Gavel size={22}/> Special auction</h1></div>
      <div role="timer" className={seconds<=8?'clock urgent':'clock'}><Clock3 size={18}/> {seconds}s</div>
    </div>
    <div className="auction-clock"><div style={{width:Math.min(100,seconds/30*100)+'%'}}/></div>
    <div className="lot-hero">
      <div className="lot-seal"><Icon aria-hidden size={32}/></div>
      <div><span>{lot.kind==='caravan'?'Caravan consignment':'Supply consignment'}</span>
        <h2>{title(lot)}</h2></div>
      <div className="lot-value"><span>Market value</span><strong>{money(lot.quote*lot.quantity)}</strong></div>
    </div>
    <div className="auction-grid">
      <div>
        <div className="auction-pair" role="status">
          <div><span>{leader?'Leading offer':'Reserve'}</span><strong>{money(lot.price||lot.reserve)}</strong></div>
          <div><span>Your bid limit</span><strong>{money(lot.budget)}</strong></div>
        </div>
        {!seconds?<p role="status">Checking the final bid…</p>:mine.leading?
          <p role="status" className="auction-state">You lead at {money(lot.price)}. Your offer stands unless someone raises.</p>:
          mine.passed?<p className="auction-state">You passed on this lot. Waiting for bidding to end.</p>:
          <>
            {lot.budget<minimum?<p>The minimum bid of {money(minimum)} exceeds your limit.</p>:<>
              <div className="bid-input">
                <button aria-label="Decrease bid by £5" disabled={busy||value<=minimum} onClick={()=>setAmount(String(Math.max(minimum,value-5)))}><Minus size={17}/></button>
                <label>£<input aria-label="Total bid in pounds" inputMode="numeric" value={amount} disabled={busy}
                  onChange={e=>{if(/^\d{0,9}$/.test(e.target.value))setAmount(e.target.value)}}/></label>
                <button aria-label="Increase bid by £5" disabled={busy||value+5>lot.budget} onClick={()=>setAmount(String(Math.max(minimum,value+5)))}><Plus size={17}/></button>
              </div>
              <button disabled={busy} className="use-min" onClick={()=>{setAmount(String(minimum));setError('')}}>Use minimum · {money(minimum)}</button>
              <button className="primary-action full" disabled={blocked||busy||!!problem} onClick={()=>act('bid')}>
                {problem||'Bid '+money(value)+' for the lot'}</button>
            </>}
            <button className="pass" disabled={blocked||busy} onClick={()=>act('pass')}>Pass for this lot</button>
          </>}
        {error&&!mine.leading&&!mine.passed&&<p role="alert">{error}</p>}
        <p className="market-note">Bids are public and binding. The winner pays their offer. Passing is final. Your limit protects £75, committed purchases, debts and cash for missing contract goods.</p>
      </div>
      <div>
        <h3>Merchants</h3>
        {lot.players.map(p=><div className="auction-line" key={p.name}>
          <b>{p.name}{p.mine?' (you)':''}</b><span>{p.leading?'Leading':p.passed?'Passed':'In'}</span></div>)}
        <h3>Recent offers · {lot.bids} total</h3>
        {lot.offers.length===0?<p>No offers yet.</p>:lot.offers.map(b=><div key={b.amount} className="auction-line">
          <span>{b.name}</span><strong>{money(b.amount)}</strong></div>)}
      </div>
    </div>
    <p className="market-note">Raise by £5 or more. Each late bid leaves at least 8 seconds to respond. If all challengers pass, bidding ends immediately.</p>
  </section>
}
