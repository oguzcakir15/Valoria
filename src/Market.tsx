import {Hunt,HuntResult,type HuntSheet,type Treasure} from './Hunt'
import {Contracts,ContractNotice,activeContract,deposit,needs,type Tender} from './Contracts'
import {Auction,AuctionResult,type AuctionSheet,type Receipt} from './Auction'
import {campaignNote,type Intel} from './Intelligence'
import {News} from './News'
import {headline,type Edition} from './marketInfo'
import {Businesses} from './Businesses'
import {companies,sum,type BusinessBook} from './businessModel'
import {useEffect,useState} from 'react'
import {ArrowDownLeft,ArrowUpRight,Scale,Trash2} from 'lucide-react'
import {supabase} from './client'
import type {Room} from './types'
import './market.css'

import {History,Report,Connection,Standings,goods,money} from './Ledger'
type Side='buy'|'sell'
type Order={good:number;side:Side;qty:number;price_limit:number}
type Trade=Order & {day:number;filled:number|null;price:number|null;fee:number|null}
export type Sheet={
  treasure:Treasure|null
  contracts:Tender[];crownDebt:number
  auctions:Receipt[]
  intel:Intel
  news:Edition[]
  business:BusinessBook
  history:{day:number;prices:number[]}[];abandoned:boolean
  revision:number; day:number; phase:string; prices:number[]; stock:number[]
  cash:number; ready:boolean; orders:Trade[]
  players:{name:string;away:number;vote:boolean;wealth:number;mine:boolean;ready:boolean;score:number|null}[]
}

const reserve=(o:Order)=>{
  if(o.side==='sell')return 0
  const value=o.qty*o.price_limit
  return value+5*Math.floor((value+500)/1000)
}
const total=(list:Order[])=>list.reduce((n,o)=>n+reserve(o),0)

export default function Market({room,userId,home}:{room:Room;userId:string;home:()=>void}){
  const [sheet,setSheet]=useState<Sheet|AuctionSheet|HuntSheet|null>(null)
  const [error,setError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [offline,setOffline]=useState(false)
  useEffect(()=>{
    if(room.phase!=='in_game')return
    let live=true,active=false
    async function pulse(){
      if(document.hidden||active)return
      active=true
      try{
        const {error}=await supabase!.rpc('valoria_presence',{p_room:room.id})
        if(live){
          setOffline(!!error)
          if(!error)setRefresh(n=>n+1)
        }
      }finally{active=false}
    }
    void pulse()
    const interval=window.setInterval(pulse,15000)
    document.addEventListener('visibilitychange',pulse)
    return()=>{live=false;clearInterval(interval);document.removeEventListener('visibilitychange',pulse)}
  },[room.id,room.phase])
  const bidding=sheet!=null&&'auction' in sheet
  const hunting=sheet!=null&&'hunt' in sheet
  const waiting=sheet!=null&&'ready' in sheet&&sheet.ready
  useEffect(()=>{
    let live=true,loading=false,timer=0
    async function load(){
      if(!live||loading)return
      window.clearTimeout(timer)
      loading=true
      let pause=bidding?1300:hunting||waiting?3000:0
      try{
        const start=Date.now()
        const {data,error}=await supabase!.rpc('valoria_market',{p_room:room.id})
        if(!live)return
        if(error){
          setError(error.code==='PGRST202'?'The market is awaiting its database update. Room chat is available.':error.message)
          return
        }
        if(data.auction||data.hunt){
          const event=data.auction??data.hunt
          const received=Date.now()
          event.endsAt=received+event.remaining-Math.min(1000,(received-start)/2)
          pause=Math.max(150,Math.min(data.hunt?3000:1300,event.remaining+50))
        }else if(!data.history||!data.business||!data.news||!data.intel||!data.auctions||!data.contracts){
          setError('Updating market records…');return
        }
        setError('')
        setSheet(prev=>prev&&prev.revision>data.revision?prev:data)
      }catch{if(live)setError('Market connection interrupted.')}
      finally{
        loading=false
        if(live&&pause&&!document.hidden)timer=window.setTimeout(load,pause)
      }
    }
    const wake=()=>{if(!document.hidden)void load()}
    void load()
    window.addEventListener('focus',wake)
    document.addEventListener('visibilitychange',wake)
    return ()=>{live=false;window.clearTimeout(timer);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake)}
  },[room,refresh,bidding,hunting,waiting])
  return <div className="market-scroll">
    {offline&&<p role="alert">Connection interrupted. Trying to reconnect…</p>}
    {error&&<p role="alert">{error} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}
    {!sheet&&!error&&<p>Opening the exchange…</p>}
    {sheet&&('hunt' in sheet?<Hunt h={sheet.hunt} room={room.id} refresh={()=>setRefresh(n=>n+1)}/>:
      'auction' in sheet?<Auction key={'lot-'+sheet.day} lot={sheet.auction} room={room.id}
      refresh={()=>setRefresh(n=>n+1)}/>:<Exchange key={sheet.day+'-'+sheet.phase} s={sheet} room={room} userId={userId}
      refresh={()=>setRefresh(n=>n+1)} home={home}/>)}
  </div>
}

function Exchange({s,room,userId,refresh,home}:{s:Sheet;room:Room;userId:string;refresh:()=>void;home:()=>void}){
  const storage='valoria:draft:'+room.id+':'+userId
  const [{orders:draft,business:planned,campaign:queued,quote:offered},setDraft]=useState<{orders:Order[];business:number|null;campaign:number|null;quote:number|null}>(()=>{

    try{
      const saved=JSON.parse(localStorage.getItem(storage)??'null')
      if(saved?.day===s.day&&Array.isArray(saved.orders)){
        const id=saved.business
        const tip=saved.campaign
        return {orders:saved.orders,quote:Number.isInteger(saved.quote)&&saved.quote>0?saved.quote:null,campaign:Number.isInteger(tip)&&tip>=1&&tip<=6?tip:null,business:Number.isInteger(id)&&id>=1&&id<=4?id:null}
      }
    }catch{/* Discard unreadable drafts. */}
    return {orders:[],business:null,campaign:null,quote:null}
  })
  const [good,setGood]=useState(1)
  const [side,setSide]=useState<Side>('buy')
  const [quantity,setQuantity]=useState('1')
  const [limit,setLimit]=useState(String(s.prices[0]))
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const done=s.phase==='results'
  const locked=s.orders.filter(o=>o.filled===null)
  const [panel,setPanel]=useState('Exchange')
  const [confirm,setConfirm]=useState(false)
  const last=s.orders.filter(o=>o.filled!==null&&o.day===s.day-1)
  const orders=s.ready?locked:draft
  const chosen=done?null:s.ready?s.business.pending:planned
  const price=chosen?s.business.costs[chosen-1]:0
  const campaign=s.intel.campaigns[0]
  const target=done?null:s.ready?(campaign?.outcome===null?campaign.good:null):queued
  const rumourFee=target?15:0
  const tender=s.contracts.find(t=>t.status==='open')
  const active=activeContract(s)
  const quote=tender?(s.ready?tender.quote:offered):null
  const hold=(list:Order[])=>quote&&tender?deposit(quote)+needs(s,tender,list).cover:0
  const commitment=hold(orders)
  const reserved=total(orders)+price+rumourFee+commitment
  const available=s.cash-reserved
  const morning=s.business.log.find(row=>row.day===s.day)
  const actions=[orders.length?orders.length+(orders.length===1?' order':' orders'):'',
    chosen?companies[chosen-1]+' ('+money(price)+')':'',target?goods[target-1]+' rumour (£15)':'',quote?'sealed quote ('+money(quote)+')':''].filter(Boolean).join(' + ')
  const sale=s.auctions.find(x=>x.day===s.day-1)
  const latest=s.news.find(n=>n.day===(done&&!s.abandoned?s.day:s.day-1))
  const ready=s.players.filter(p=>p.ready).length
  const candidate={good,side,qty:Number(quantity),price_limit:Number(limit)}
  const others=draft.filter(o=>o.good!==good)
  const problem=others.length>=4?'Remove an order to trade another good.':
    !Number.isInteger(candidate.qty)||candidate.qty<1||candidate.qty>1000?'Enter 1–1,000 whole units.':
    candidate.price_limit<5||candidate.price_limit>100000||candidate.price_limit%5?'Use a £5 step, from £5 to £100,000.':
    side==='sell'&&candidate.qty>s.stock[good-1]?'You do not own enough units.':
    side==='sell'&&active?.good===good&&candidate.qty>s.stock[good-1]-active.qty?'Stock reserved for royal delivery.':
    total(others)+reserve(candidate)+price+rumourFee+hold([...others,candidate])>s.cash?'Insufficient cash after fees and reservations.':''
  function save(list:Order[],business=planned,campaign=queued,bid=quote){
    setConfirm(false);setDraft({orders:list,business,campaign,quote:bid})
    localStorage.setItem(storage,JSON.stringify({day:s.day,orders:list,business,campaign,quote:bid}))
  }
  function pick(g:number){
    const order=orders.find(o=>o.good===g)
    setGood(g);setLimit(String(order?.price_limit??s.prices[g-1]))
    setQuantity(String(order?.qty??1));setSide(order?.side??'buy')
  }
  function openQuote(id:number){
    pick(id)
    setPanel('Exchange')
    requestAnimationFrame(()=>{
      const quote=document.getElementById('quote-'+id)
      quote?.focus({preventScroll:true})
      quote?.scrollIntoView({block:'center'})
    })
  }
  async function returnToLobby(){
    setBusy(true)
    try{
      const {error}=await supabase!.rpc('valoria_end_test_match',{p_room:room.id})
      if(error)setError(error.message)
      else save([],null,null,null)
    }finally{setBusy(false)}
  }
  async function investigate(id:number){
    if(busy||s.ready||available<15)return
    setBusy(true);setError('')
    try{
      const {error}=await supabase!.rpc('valoria_investigate',{p_room:room.id,p_day:s.day,p_good:id})
      if(error)setError(error.message)
    }finally{refresh();setBusy(false)}
  }
  async function submit(){
    setBusy(true);setError('')
    try{
      const {error}=await supabase!.rpc('valoria_lock_day',{
        p_room:room.id,p_day:s.day,p_orders:draft,p_business:chosen,p_campaign:target,p_quote:quote
      })
      if(error)setError(error.message)
      else localStorage.removeItem(storage)
    }finally{setConfirm(false);refresh();setBusy(false)}
  }
  return <>
    <div className="section-strap"><span>{s.abandoned?'Match abandoned':done?'Final standings':'Day '+s.day+' of '+room.game_days}</span>
      <span>{done?'Market closed':ready+' / '+s.players.length+' ready'}</span></div>
    <section className="parchment exchange">
      <div className="market-title"><h1><Scale size={22}/> {s.abandoned?'Match ended':done?'The final reckoning':'Merchant Exchange'}</h1>
        <div>Cash <strong>{money(s.cash)}</strong></div></div>
      <Connection s={s} room={room.id} refresh={refresh}/>
      <nav aria-label="Market views" className="views">
        {['Exchange','News','Businesses','Contracts','History','Report','Standings'].map(tab=>
          <button key={tab} aria-pressed={panel===tab} onClick={()=>{setConfirm(false);setPanel(tab)}}>
            {tab==='Exchange'&&done?'Results':tab}</button>)}
      </nav>
      {panel==='Exchange'&&s.treasure&&s.treasure.day===s.day-1&&<HuntResult t={s.treasure}/>}
      {panel==='Exchange'&&!done&&<ContractNotice s={s} open={()=>{setConfirm(false);setPanel('Contracts')}}/>}
      {panel==='Exchange'&&sale&&!done&&<AuctionResult lot={sale}/>}
      {panel==='Exchange'&&!done&&s.day===({10:5,15:8,30:15})[room.game_days]&&
        <p className="bulletin">Treasure Hunt tonight · Stay online after the close and any auction. You’ll have three minutes to solve the clues.</p>}
      {panel==='Exchange'&&latest?.event&&<p className="bulletin">{headline(latest)}</p>}
      {panel==='Exchange'&&campaign?.outcome&&campaign.day===s.day-1&&<p className="bulletin">{campaignNote(campaign)}</p>}
      {panel==='News'?<News s={s} open={openQuote} desk={{days:room.game_days,available,target,busy,error,
        investigate,queue:id=>save(draft,planned,id),review:()=>setPanel('Exchange')}}/>:
        panel==='Businesses'?<Businesses book={s.business} day={s.day} days={room.game_days}
        funds={s.cash-total(orders)-rumourFee-commitment} selected={chosen} choose={id=>save(draft,id)}
        locked={s.ready||busy} done={done} review={()=>setPanel('Exchange')}/>:
        panel==='Contracts'?<Contracts s={s} orders={orders} quote={quote} funds={available+commitment}
          locked={s.ready||busy} save={v=>save(draft,planned,queued,v)} review={()=>setPanel('Exchange')} trade={openQuote}/>:
        panel==='History'?<History s={s} initial={good-1}/>:panel==='Report'?<Report s={s}/>:
        panel==='Standings'?<Standings s={s}/>:<>
      {s.abandoned?<><p>The remaining merchants voted to abandon the match. No winner was declared. Unsettled trades, purchases, royal contracts and rumour campaigns were cancelled.</p>
        <button className="primary-action" onClick={home}>Return to the inn</button></>:
      done?<><p>Scores include cash, stock sold at independent closing values and 85% of business costs, less unpaid maintenance and Crown fines. Large lots earn less per unit.</p>
        <p>Your businesses contributed {money(s.business.value)} before {money(s.business.debt)} in unpaid maintenance. Outstanding Crown fines · {money(s.crownDebt)}.</p>
        {s.players.map(p=><div className="ledger-row" key={p.name}><strong>{p.score===s.players[0].score?'♛ ':''}{p.name}</strong><b>{money(p.score!)}</b></div>)}
        <button className="primary-action" onClick={home}>Return to the inn</button></>:
      <div className="exchange-grid">
        <div>
          <div className="quotes"><span>Commodity</span><span>Quote</span><span>Owned</span></div>
          {goods.map((name,i)=><button key={name} id={'quote-'+(i+1)} className="quotes" aria-pressed={good===i+1}
            onClick={()=>pick(i+1)}><strong>{name}{orders.some(o=>o.good===i+1)?' •':''}</strong>
            <span>{money(s.prices[i])}</span><span>{s.stock[i]}</span></button>)}
          <p className="market-note">Quotes can change. All trades in a good clear at one price when everyone ends the day. Orders may fill partially.</p>
        </div>
        <div>
          {!s.ready&&<form onSubmit={e=>{e.preventDefault();if(!problem&&!busy)save([...others,candidate])}}>
            <div className="side-picker">{(['buy','sell'] as const).map(x=><button key={x}
              type="button" aria-pressed={side===x} onClick={()=>setSide(x)}>
              {x==='buy'?<ArrowDownLeft size={16}/>:<ArrowUpRight size={16}/>}{x} {goods[good-1]}</button>)}</div>
            <div className="market-fields">
              <label>Units<input inputMode="numeric" value={quantity} onChange={e=>{if(/^\d{0,4}$/.test(e.target.value))setQuantity(e.target.value)}}/></label>
              <label>{side==='buy'?'Max':'Min'} £ / unit<input inputMode="numeric" value={limit} onChange={e=>{if(/^\d{0,6}$/.test(e.target.value))setLimit(e.target.value)}}/></label>
            </div>
            <p className="market-note">{problem||(side==='buy'?'Reserve '+money(reserve(candidate))+' including fees.':'Sell from existing stock.')} Fee 0.5%, rounded to £5 per trade.</p>
            <button className="add-order" disabled={busy||!!problem}>{others.length<draft.length?'Update':'Add'} {side} order</button>
          </form>}
          <h3>Private orders · {orders.length}/4</h3>
          {orders.map(o=><div key={o.good} className="ledger-row"><span>{o.side} {o.qty} {goods[o.good-1]} @ {money(o.price_limit)}</span>
            {!s.ready&&<button aria-label={'Remove '+goods[o.good-1]} disabled={busy} onClick={()=>save(draft.filter(d=>d.good!==o.good))}><Trash2 size={15}/></button>}</div>)}
          {morning&&<p className="market-note">Morning income {money(sum(morning.income))} · Maintenance paid {money(morning.paid)}</p>}
          {chosen&&<div className="ledger-row"><b>{companies[chosen-1]} · {money(price)}</b>
            <button onClick={()=>{setConfirm(false);setPanel('Businesses')}}>{s.ready?'View':'Edit'}</button></div>}
          {target&&<div className="ledger-row"><b>{goods[target-1]} rumour · £15</b>
            {!s.ready&&<button disabled={busy} onClick={()=>save(draft,planned,null)}>Remove rumour</button>}</div>}
          {quote&&<div className="ledger-row"><b>Quote {money(quote)} · {money(commitment)} reserved</b>
            <button onClick={()=>{setConfirm(false);setPanel('Contracts')}}>{s.ready?'View':'Edit'}</button></div>}
          <p>Available <strong>{money(available)}</strong> · Reserved {money(reserved)}</p>
          {available<0&&<p role="alert">Reduce a reservation before ending the day.</p>}
          {s.ready&&<p>Waiting for {s.players.filter(p=>!p.ready).map(p=>p.name).join(', ')}.</p>}
          {error&&<p role="alert">{error}</p>}
          {s.ready?<strong>Orders locked for today.</strong>:confirm?
            <div className="confirm-orders">
              <p>Lock {actions||'an empty order sheet'} for Day {s.day}? You cannot edit after confirming.{quote&&tender?' Winning locks a '+money(deposit(quote))+' deposit. Deliver '+tender.qty+' '+goods[tender.good-1]+' by Day '+tender.due+' or lose it and pay an 8% fine.':''}{active?.due===s.day?' Delivery is due today after trading. Check stock and remember orders can fill partially.':''}{target?' If exposed, you could pay up to £25 extra and lose reputation.':''}{chosen&&s.day===room.game_days?' This purchase earns no income before the match ends.':''}</p>
              <button className="primary-action full" disabled={busy||available<0} onClick={submit}>{busy?'Saving…':'Confirm End Day'}</button>
              <button className="text-action" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
            </div>:
            <button disabled={busy||available<0} className="primary-action full" onClick={()=>setConfirm(true)}>
              {actions?'End Day · '+actions:'End Day without trading'}</button>}
        </div>
      </div>}
      {!done&&s.revision===0&&userId===room.host_id&&
        <button className="text-action" disabled={busy} onClick={returnToLobby}>Return everyone to the lobby with a new code</button>}
      {!done&&last.length>0&&<section className="receipts"><h3>Day {last[0].day} · Your trades</h3>
        {last.map(o=><div key={o.good} className="ledger-row"><span>{o.side} {goods[o.good-1]} · {o.filled}/{o.qty} filled</span>
          <span>{money(o.price!)} each · Fee {money(o.fee!)}</span></div>)}</section>}
    </>}
    </section>
  </>
}
