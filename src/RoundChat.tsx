import {useEffect,useRef,useState} from 'react'
import {goods,money} from './goods'
import {callText,directions,movement,type Round,type Call} from './priceCalls'
import {proposalText,type Proposal,type Debate} from './parley'
import './roundChat.css'

function Clock({endsAt}:{endsAt:number}){
  const [now,setNow]=useState(()=>performance.now())
  useEffect(()=>{
    const id=window.setInterval(()=>setNow(performance.now()),250)
    return ()=>clearInterval(id)
  },[])
  const left=Math.max(0,Math.ceil((endsAt-now)/1000))
  return <b>{left?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Closing…'}</b>
}

export function RoundLine({round,expanded,back,haggle}:{round:Round;expanded:boolean;back:()=>void;haggle?:()=>void}){
  const timed=round.endsAt!=null
  return <div className={'round-line'+(timed?' live':'')}>
    <span>{timed?round.phase==='hunt'?'Treasure Hunt':'Auction':round.phase==='results'?'Match ended':'Day '+round.day}</span>
    {round.endsAt!=null?<Clock endsAt={round.endsAt}/>:round.topic&&<span>{round.ready}/{round.count} ready</span>}
    {round.topic&&round.quotes&&<button className="haggle" disabled={!haggle} onClick={haggle}>Haggle</button>}
    {expanded&&<button onClick={back}>{timed?'Return now':round.phase==='results'?'View results':'Back to game'} ›</button>}
  </div>
}

type Props={round:Round;posted:boolean;draft:string;sending:boolean;edit:(body:string)=>void;expired:boolean;offer:Proposal|null}
export function CallChoices({round,posted,draft,sending,edit,expired,offer}:Props){
  const t=round.topic
  if(expired)return <div className="call-preview"><span>Trading has closed for this draft.</span>
    <button type="button" onClick={()=>edit('')}>Clear</button></div>
  if(offer)return <div className="call-preview"><span>Draft · {offer.side==='buy'?'Buy':'Sell'} {goods[offer.index]} · {money(offer.price)}</span>
    <button type="button" disabled={sending} onClick={()=>edit('')}>Clear</button></div>
  if(!t||posted)return null
  if(draft){
    const choice=directions.find(d=>draft===callText(t,d))
    if(!choice)return null
    return <div className="call-preview"><span>Draft · {goods[t.index]} · {choice}</span>
      <button type="button" disabled={sending} onClick={()=>edit('')}>Clear</button></div>
  }
  return <div className="call-choices" role="group" aria-label="Predict the closing price in a chat draft">
    <span><small>Price call</small>{goods[t.index]} · {money(t.price)}</span>
    {directions.map(d=><button type="button" key={d} disabled={sending} onClick={()=>edit(callText(t,d))}>{d}</button>)}
  </div>
}

export function CallClose({call}:{call:Call}){
  const result=movement(call)
  return <div className="call-close">Closed at {money(call.close)} · {result==='Flat'?'Unchanged':
    (result==='Rise'?'Up ':'Down ')+money(Math.abs(call.close-call.price))}</div>
}

type OfferProps={offer:Proposal;quotes:number[];change:(p:Proposal|null)=>void;edit:(body:string)=>void}
export function Bargain({offer,quotes,change,edit}:OfferProps){
  const {index,price,replyTo,side}=offer
  const panel=useRef<HTMLDivElement>(null)
  useEffect(()=>panel.current?.focus({preventScroll:true}),[])
  return <div ref={panel} tabIndex={-1} className="bargain" role="group" aria-label="Haggle in room chat">
    {replyTo?<strong>Reply to {replyTo} · {side==='buy'?'Buy':'Sell'} {goods[index]}</strong>:
      <div className="bargain-row">
        <select aria-label="Good to discuss" value={index} onChange={e=>{
          const i=Number(e.target.value)
          change({...offer,index:i,price:quotes[i]})
        }}>
          {goods.map((good,i)=><option key={good} value={i}>{good}</option>)}
        </select>
        {(['buy','sell'] as const).map(s=><button key={s} aria-pressed={side===s}
          onClick={()=>change({...offer,side:s})}>{s==='buy'?'Buy':'Sell'}</button>)}
      </div>}
    <div className="bargain-row">
      <span>Quote {money(quotes[index])}</span>
      <button disabled={price<=5} aria-label="Lower price by £5" onClick={()=>change({...offer,price:price-5})}>−</button>
      <b aria-live="polite">{money(price)}</b>
      <button disabled={price>=100000} aria-label="Raise price by £5" onClick={()=>change({...offer,price:price+5})}>+</button>
    </div>
    <small>Room chat only · Trade in the Exchange</small>
    <div className="bargain-row">
      <button onClick={()=>change(null)}>Cancel</button>
      <button className="prepare" onClick={()=>edit(proposalText(offer))}>Draft {replyTo?'reply':'offer'}</button>
    </div>
  </div>
}

export function RivalCalls({group,names,me}:{group:Debate;names:Map<string,string>;me:string}){
  const trend={Rise:'up',Flat:'flat',Fall:'down'}
  return <div className="rival-calls">
    <strong>{goods[group.index]} · {group.result?'Closed '+trend[group.result]:'Room calls'}</strong>
    {[...group.voices].map(([id,direction])=>
      <div key={id}><span>{me===id?'You':names.get(id)}</span>
        <b>{group.result===direction&&<span aria-label="Correct call" role="img">✓ </span>}{direction}</b>
      </div>)}
  </div>
}
