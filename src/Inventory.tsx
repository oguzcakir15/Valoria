import {useId,useState} from 'react'
import {BookOpen,Minus,Plus} from 'lucide-react'
import {companies,sum} from './businessModel'
import type {Sheet} from './Market'
import {goods,money} from './marketInfo'
import type {Order} from './liquidity'
import {inventoryRows} from './stockLedger'
import {activeContract} from './Contracts'
import './tradingDesk.css'

export function Ware({id}:{id:number}){
  return <span aria-hidden className="ware" style={{backgroundPosition:((id-1)%3)*50+'% '+(id>3?100:0)+'%'}}/>
}

export function StepField({label,value,change,step,max}:{
  label:string;value:string;change:(text:string)=>void;step:number;max:number
}){
  const id=useId()
  const n=Number(value)
  const down=Math.min(max,(Math.ceil(n/step)-1)*step)
  const up=(Math.floor(n/step)+1)*step
  return <div className="step-field">
    <label htmlFor={id}>{label}</label>
    <div>
      <button type="button" aria-label={'Decrease '+label+' by '+step} disabled={down<step}
        onClick={()=>change(String(down))}><Minus size={15}/></button>
      <input id={id} inputMode="numeric" value={value} onChange={e=>{
        const next=e.target.value
        if(/^\d*$/.test(next)&&next.length<=String(max).length)change(next)
      }}/>
      <button type="button" aria-label={'Increase '+label+' by '+step} disabled={up>max}
        onClick={()=>change(String(up))}><Plus size={15}/></button>
    </div>
  </div>
}

type Props={
  s:Sheet;orders:Order[];chosen:number|null;available:number;reservations:number[]
  select:(good:number)=>void;businesses:()=>void;ticket:()=>void
}
const tabs=['Goods','Businesses','Finances']
const reasons=['Buy orders & fees','Business purchase','Rumour','Contract cover']

export function Inventory({s,orders,chosen,available,reservations,select,businesses,ticket}:Props){
  const [index,setIndex]=useState(0)
  const prefix=useId()
  const book=s.business
  const income=book.log.find(row=>row.day===s.day)?.income??[]
  const active=activeContract(s)
  const rows=inventoryRows(s.stock,s.prices,orders,active)
  const value=sum(rows.map(r=>r.value))
  const wealth=s.players.find(p=>p.mine)?.wealth
  return <section className="merchant-book desk-paper" aria-label="Inventory">
    <h2 className="desk-heading"><BookOpen size={17} aria-hidden/>Inventory</h2>
    <div role="tablist" aria-label="Inventory sections">
      {tabs.map((name,i)=><button key={name} id={prefix+i} role="tab" aria-selected={index===i}
        aria-controls={prefix+'page'+i} tabIndex={index===i?0:-1} onClick={()=>setIndex(i)}
        onKeyDown={e=>{
          const next=e.key==='ArrowRight'?(i+1)%3:e.key==='ArrowLeft'?(i+2)%3:e.key==='Home'?0:e.key==='End'?2:null
          if(next===null)return
          e.preventDefault();setIndex(next);document.getElementById(prefix+next)?.focus()
        }}>{name}</button>)}
    </div>
    {tabs.map((name,i)=><div key={name} id={prefix+'page'+i} role="tabpanel" aria-labelledby={prefix+i}
      hidden={index!==i} tabIndex={0}>
      {i===0?<div className="owned-stock">
        <div><span>Goods</span><span>Owned</span><span>Free</span></div>
        {rows.map(r=><button key={r.good} onClick={()=>select(r.good)}>
          <span><Ware id={r.good}/>{goods[r.good-1]}</span><b>{r.owned}</b><b>{r.free}</b>
          {r.reserved>0&&<small>Royal delivery · {r.reserved} held</small>}
          {r.order&&<small>{s.ready?'Locked':'Draft'} · {r.order.side} {r.order.qty} at {money(r.order.price_limit)}</small>}
        </button>)}
        <p className="book-total">At current quotes <strong>{money(value)}</strong></p>
        <p className="market-note">Free stock excludes royal deliveries and saved sales. Buys count once filled.</p>
      </div>:i===1?<>
        <dl>
          <div><dt>Owned</dt><dd>{book.holdings.length} / 3</dd></div>
          {companies.map((name,j)=>{
            const count=book.holdings.filter(id=>id===j+1).length
            return count>0&&<div key={name}><dt>{name} × {count}</dt><dd>{money(income[j]??0)} today</dd></div>
          })}
          <div><dt>Income today</dt><dd>{money(sum(income))}</dd></div>
          <div><dt>Closing value</dt><dd>{money(book.value)}</dd></div>
          {chosen&&<div><dt>{s.ready?'Locked':'Planned'} · {companies[chosen-1]}</dt><dd>{money(book.costs[chosen-1])}</dd></div>}
        </dl>
        <button className="book-action" onClick={businesses}>View businesses</button>
      </>:<>
        <dl>
          <div><dt>Cash</dt><dd>{money(s.cash)}</dd></div>
          {reservations.map((cost,j)=>cost>0&&<div key={j}><dt>{reasons[j]}</dt><dd>−{money(cost)}</dd></div>)}
          <div className="book-total"><dt>Available</dt><dd>{money(available)}</dd></div>
          <div><dt>Goods at quote</dt><dd>{money(value)}</dd></div>
          <div><dt>Business value</dt><dd>{money(book.value)}</dd></div>
          {!!active?.bond&&<div><dt>Deposit held</dt><dd>{money(active.bond)}</dd></div>}
          <div><dt>Unpaid debts</dt><dd>{money(book.debt+s.crownDebt)}</dd></div>
          {wealth!=null&&<div className="book-total"><dt>Est. wealth</dt><dd>{money(wealth)}</dd></div>}
        </dl>
        <p className="market-note">Reservations reduce spending cash. Wealth changes when orders settle.</p>
      </>}
    </div>)}
    <button className="book-action jump-ticket" onClick={ticket}>Back to orders</button>
  </section>
}
