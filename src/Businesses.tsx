import {useState} from 'react'
import {Landmark} from 'lucide-react'
import {Change,money} from './marketInfo'
import {companies,sum,maintenance,purchaseGain,closingValue,type BusinessBook} from './businessModel'
import './chronicle.css'

const markets=['Wheat','Wood','Iron','All goods']

export function Businesses({wide,pocket,initial,book,bonus,day,days,funds,selected,choose,locked,done,review}:{
  wide:boolean;pocket:boolean;initial?:number;book:BusinessBook;bonus:number;day:number;days:number;funds:number;selected:number|null
  choose:(id:number|null)=>void;locked:boolean;done:boolean;review:()=>void
}){
  const [reading,read]=useState<number|null>(initial?initial-1:null)
  const focus=reading??(selected??1)-1
  const owned=book.holdings
  const current=book.log.find(row=>row.day===day)
  const portfolio=selected?[...owned,selected]:owned
  const nextLevy=5*(Math.floor(day/5)+1)
  const costs=owned.map(id=>book.costs[id-1])
  const proposed=portfolio.map(id=>book.costs[id-1])
  const estimate=maintenance(proposed,days)
  const projected=closingValue(sum(proposed))
  const canBuy=!done&&!locked&&owned.length<3
  const remaining=funds-(selected?book.costs[selected-1]:0)
  function purchase(i:number){
    const active=selected===i+1
    const short=book.costs[i]-funds
    const label=active?'Remove':short>0?money(short)+' short':selected?'Switch':'Reserve'
    return <button aria-pressed={active} disabled={!active&&short>0}
      aria-label={label+(label==='Switch'?' to ':' ')+companies[i]}
      onClick={()=>{read(i);choose(active?null:i+1)}}>{label}</button>
  }
  const gain=(i:number)=>purchaseGain(costs,book.costs[i],book.base[i],day,days)-bonus
  function line(label:string,cell:(i:number)=>React.ReactNode){
    return <tr>
      <th scope="row">{label}</th>
      {companies.map((name,i)=><td key={name} className={selected===i+1?'chosen':undefined}>{cell(i)}</td>)}
    </tr>
  }
  const comparison=(
    <table className="deeds" aria-label="Compare businesses">
      <thead><tr>
        <th scope="col">Charters</th>
        {companies.map((name,i)=><th key={name} scope="col" className={selected===i+1?'chosen':undefined} data-inspected={!selected&&initial===i+1||undefined}>
          <span className={'engraving estate-'+i} aria-hidden/>{name}
        </th>)}
      </tr></thead>
      <tbody>
        {line('Purchase price',i=><b>{money(book.costs[i])}</b>)}
        {line('Base per day',i=>money(book.base[i]))}
        {line('Market',i=>markets[i])}
        {line('Owned',i=>owned.filter(id=>id===i+1).length)}
        {owned.length>0&&line('Earned today',i=>money(current?.income[i]??0))}
        {canBuy&&line(bonus?'Vs Guild':'Est. gain',i=><Change value={gain(i)}/>)}
        {canBuy&&line('Purchase',purchase)}
      </tbody>
    </table>
  )
  const count=(i:number)=>owned.filter(id=>id===i+1).length
  function terms(i:number){
    return <div className="charter-detail" aria-live={wide?"polite":undefined}>
      {wide&&<h3>{companies[i]} <span>{money(book.costs[i])}</span></h3>}
      <div>Market <b>{markets[i]}</b></div>
      <div>Base income <b>{money(book.base[i])} / day</b></div>
      <div>Owned <b>{count(i)}</b></div>
      {count(i)>0&&<div>Earned today <b>{money(current?.income[i]??0)}</b></div>}
      {canBuy&&<div>{bonus?'Vs staying independent':'Est. gain by the end'} <Change value={gain(i)}/></div>}
      {wide&&day===days&&canBuy&&<b className="caution">Final day · No income</b>}
      {canBuy&&<div className="deed-actions">
        {purchase(i)}
        {wide&&selected&&<button className="see-orders" onClick={review}>Review orders</button>}
      </div>}
    </div>
  }
  return <section className="companies" aria-label="Business District">
    <div className="estate-head">
      <h2><Landmark size={21} aria-hidden/> Business District</h2>
      {!done&&<span>Available <b>{money(remaining)}</b></span>}
    </div>
    <div className="metrics">
      <div>Owned<b>{owned.length} / 3</b></div>
      <div>Income today<b>{money(sum(current?.income??[]))}</b></div>
      <div>Closing value<b>{money(book.value)}</b></div>
    </div>
    <p className="market-note">{done?'Your final portfolio.':locked?'Your selection is locked for today.':
      owned.length===3?'You own the maximum of three businesses.':
      'Reserve one purchase per day, separate from trades. Repeat purchases are allowed.'}
      {' '}{!done&&(day===days?'A purchase today earns no income.':'Income starts tomorrow and varies with the market.')}</p>
    {canBuy&&bonus>0&&<p className="market-note">Estimates subtract the {money(bonus)} Guild bonus you could keep by staying independent.</p>}
    {wide?<div className="charter-spread">
      <div className="estate-choices" role="group" aria-label="Choose a business to inspect">
        {companies.map((name,i)=><button key={name} aria-pressed={focus===i} onClick={()=>read(i)}>
          <span className={'engraving estate-'+i} aria-hidden/>
          <b>{name}</b>
          <span>{selected===i+1?(locked?'Locked':'Reserved'):money(book.costs[i])}</span>
        </button>)}
      </div>
      {terms(focus)}
    </div>:pocket?<div className="charter-list">
      {companies.map((name,i)=><details key={name} className={selected===i+1?'chosen':''} open={reading===i}>
        <summary onClick={e=>{e.preventDefault();read(reading===i?null:i)}}>
          <span className={'engraving estate-'+i} aria-hidden/>
          <span><b>{name}{count(i)>0?' × '+count(i):''}</b>
            <small>{selected===i+1?(locked?'Locked':'Reserved'):money(book.base[i])+' base / day'}</small>
          </span>
          <strong>{money(book.costs[i])}</strong>
        </summary>
        {terms(i)}
      </details>)}
    </div>:comparison}
    {selected&&!done&&<div className="reservation">
      <div role="status"><strong>{companies[selected-1]} · {money(book.costs[selected-1])} {locked?'locked':'reserved'}</strong>
        <span>Cash available {money(remaining)} · New closing value {money(projected)}</span></div>
      {!locked&&!wide&&<button className="primary-action" onClick={review}>Review orders →</button>}
    </div>}
    {pocket&&<details className="compare-charters"><summary>Compare all four businesses</summary>{comparison}</details>}
    <details className="charter-rules" open={!pocket}><summary>Income, closing value & maintenance</summary>
    {canBuy&&<p className="market-note">Estimated gain compares buying today with skipping the purchase. It includes {days-day} mornings at base income and the change in closing value, less the price and extra maintenance. Actual income varies.</p>}
    <p className="market-note">Businesses count for 85% of their combined cost at the finish, rounded to £5.
      {' '}{done?'':days!==30?'No maintenance in this campaign.':nextLevy<=days?
        'Day '+nextLevy+' maintenance at this ownership level is '+money(estimate)+'. Every fifth morning each business costs 1.5%, 2.25% or 3% with one, two or three owned.':'No maintenance days remain.'}
      {book.debt>0&&' Outstanding maintenance of '+money(book.debt)+'.'}</p>
    </details>
  </section>
}
