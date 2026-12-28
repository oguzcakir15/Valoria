import {useEffect,useState} from 'react'
import {goods,money} from './goods'
import {callText,directions,movement,type Round,type Call} from './priceCalls'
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

export function RoundLine({round,expanded,back}:{round:Round;expanded:boolean;back:()=>void}){
  const timed=round.endsAt!=null
  return <div className={'round-line'+(timed?' live':'')}>
    <span>{timed?round.phase==='hunt'?'Treasure Hunt':'Auction':round.phase==='results'?'Match ended':'Day '+round.day}</span>
    {round.endsAt!=null?<Clock endsAt={round.endsAt}/>:round.topic&&<span>{round.ready} / {round.count} ready</span>}
    {expanded&&<button onClick={back}>{timed?'Return now':'Back to game'} ›</button>}
  </div>
}

type Props={round:Round;posted:boolean;draft:string;sending:boolean;edit:(body:string)=>void;expired:boolean}
export function CallChoices({round,posted,draft,sending,edit,expired}:Props){
  const t=round.topic
  if(expired)return <div className="call-preview"><span>Trading has closed for this call.</span>
    <button type="button" onClick={()=>edit('')}>Clear</button></div>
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
