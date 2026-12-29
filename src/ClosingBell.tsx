import {racePosition} from './race'
import {BellRing,Check,ChevronRight,MessageCircle,Hourglass} from 'lucide-react'
import type {Sheet} from './Market'
import {Ware} from './Catalogue'
import {goods,money} from './goods'
import {topic,movement,type Move,type Call} from './priceCalls'
import './closingBell.css'

export function PriceMove({move,call,open}:{move:Move;call?:Call;open:(index:number)=>void}){
  const change=move.close-move.price
  const name=goods[move.index]
  return <button className="price-move" onClick={()=>open(move.index)} aria-label={'View '+name+' price history'}>
    <Ware id={move.index+1}/>
    <span><b>{name} · {money(move.price)} → {money(move.close)}</b>
      <small>{call?'Your call · '+call.direction+(movement(move)===call.direction?' ✓':''):'Largest price change'}</small></span>
    <strong className={change>0?'gain':change<0?'loss':''}>{change?(change>0?'+':'−')+money(Math.abs(change)):'Flat'}</strong>
    <ChevronRight size={17} aria-hidden/>
  </button>
}

export function CrownRace({s,days,open}:{s:Sheet;days:number;open:()=>void}){
  const left=days-s.day+1
  if(left>3||left<1||s.phase!=='in_game'||s.abandoned)return null
  const position=racePosition(s.players)
  if(!position)return null
  return <button type="button" className="crown-race" onClick={open}>
    <i className="shield-mark" aria-hidden/>
    <span><small>{left===1?'Final close':left+' closes left'} · Est. rank #{position.rank}</small>
      <b>{position.line}</b></span>
    <ChevronRight size={18} aria-hidden/>
  </button>
}

type Props={seats:string[];s:Sheet;days:number;huntTonight:boolean;unread:number;posted:boolean;blocked:boolean;chat:React.MouseEventHandler<HTMLButtonElement>}

export function ClosingBell({seats,s,days,huntTonight,unread,posted,blocked,chat}:Props){
  const t=topic(s.day,s.prices)
  const waiting=s.players.filter(p=>!p.ready).length
  return <section className="closing-bell" aria-label="Waiting for the market to close">
    <h3><BellRing size={19} aria-hidden/>Orders locked for today.</h3>
    <div className="roll-call" aria-live="polite">
      {s.players.map(p=><div key={p.name}>
        <span><i aria-hidden className={'seat-'+seats.indexOf(p.name)}/>{p.name}{p.mine?' (you)':''}</span>
        <b className={p.ready?'gain':''}>
          {p.ready?<Check size={16} aria-hidden/>:<Hourglass size={14} aria-hidden/>}
          {p.ready?'Ready':p.away>=45?'Away':'Trading'}
        </b>
      </div>)}
    </div>
    <p>{blocked?'Checking the latest room status…':!waiting?'The market is closing.':
      s.day===days?'Final day. Scores appear when everyone is ready.':
      huntTonight?'The hunt starts after trading and any auction. Stay close.':
      'Prices settle when everyone is ready. An auction may follow.'}</p>
    <button className="book-action" onClick={chat} aria-haspopup="dialog">
      <MessageCircle size={17} aria-hidden/> Room chat{unread>0?' ('+Math.min(99,unread)+')':''}
    </button>
    {!posted&&waiting>0&&!blocked&&<small>What will {goods[t.index].toLowerCase()} close at? Predict a rise, fall or flat price from {money(t.price)} in chat.</small>}
  </section>
}
