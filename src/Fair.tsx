import {ChevronRight} from 'lucide-react'
import {Ware} from './Catalogue'
import {Change,goods,money,type Fair} from './marketInfo'
import './fair.css'

// Only the announcement in this edition can identify the two goods.
// Forecasts, surveys and private orders are never part of the itinerary.
export function FairLink({fair,day,read}:{fair:Fair;day:number;read:()=>void}){
  return <button className="fair-link" onClick={read}>
    <span><b>Fair {day===fair.day?'today':'tomorrow'}</b>
      <span>{goods[fair.ample-1]} ample · {goods[fair.tight-1]} tight</span>
    </span>
    <ChevronRight size={18} aria-hidden/>
  </button>
}

type Props={fair:Fair;day:number;prices?:number[];close?:number[];open?:(good:number)=>void}
export function FairStory({fair,day,prices,close,open}:Props){
  const preview=day<fair.day
  const title=open?'Travelling fair '+(preview?'tomorrow':'today'):'Day '+fair.day+' fair'+(preview?' · Preview':'')
  const incoming=goods[fair.ample-1].toLowerCase(),outgoing=goods[fair.tight-1].toLowerCase()
  const dispatch=preview?'On Day '+fair.day+', the caravan will bring '+incoming+' and take '+outgoing+' away.':
    close?'The caravan brought '+incoming+' and took '+outgoing+' away.':
    open?'The caravan brings '+incoming+' and takes '+outgoing+' away.':'Trading ended before the fair closed.'
  return <section className="fair-story" aria-label="Travelling fair">
    <h3>{title}</h3>
    <div className="fair-stalls">
      {([fair.ample,fair.tight]).map((g,i)=>{
        const name=goods[g-1],start=prices?.[g-1],end=preview?undefined:close?.[g-1]
        const content=<>
          <Ware id={g}/>
          <span><b>{name}</b><small>{i===0?'Ample':'Tight'} supply</small></span>
          {open?<ChevronRight size={16} aria-hidden/>:
            end!=null&&start!=null&&<span className="fair-close">{money(end)} {end===start?<strong>Flat</strong>:<Change value={end-start}/>}</span>}
        </>
        return open?<button key={g} aria-label={'Open '+name+' ticket · '+(i===0?'ample':'tight')+' supply on Day '+fair.day}
          onClick={()=>open(g)}>{content}</button>:<div key={g}>{content}</div>
      })}
    </div>
    <p>{dispatch}{open&&' Prices can still go either way.'}</p>
  </section>
}
