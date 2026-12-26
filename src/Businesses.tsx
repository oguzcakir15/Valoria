import { Wheat, Trees, Pickaxe, Store } from 'lucide-react'
import {money} from './Ledger'

import {companies,sum,maintenance,purchaseGain,closingValue,type BusinessBook} from './businessModel'
const markets=['Wheat','Wood','Iron','All six goods']
const icons=[Wheat,Trees,Pickaxe,Store]
import {Change} from './marketInfo'

export function Businesses({book,day,days,funds,selected,choose,locked,done,review}:{
  book:BusinessBook;day:number;days:number;funds:number;selected:number|null
  choose:(id:number|null)=>void;locked:boolean;done:boolean;review:()=>void
}){
  const owned=book.holdings
  const current=book.log.find(row=>row.day===day)
  const portfolio=selected?[...owned,selected]:owned
  const nextLevy=5*(Math.floor(day/5)+1)
  const costs=owned.map(i=>book.costs[i-1])
  const estimate=maintenance(portfolio.map(i=>book.costs[i-1]),days)
  const projected=closingValue(sum(portfolio.map(i=>book.costs[i-1])))
  return <section className="companies">
    <div className="metrics">
      <div>Owned<b>{owned.length} / 3</b></div>
      <div>Income today<b>{money(sum(current?.income??[]))}</b></div>
      <div>Closing value<b>{money(book.value)}</b></div>
    </div>
    <p className="market-note">{done?'Your final portfolio.':locked?'Your selection is locked for today.':
      owned.length===3?'You own the maximum of three businesses.':
      'Reserve one purchase per day, separate from your four trades. You can own multiple copies.'}
      {' '}Daily income changes with the market. {!done&&(day===days?'Purchases today earn no income.':'Income starts the next morning.')}</p>
    {!done&&owned.length<3&&!locked&&<p className="market-note">Estimated gain compares buying today with skipping the purchase. It assumes {days-day} days at base income, includes closing value and deducts the cost and any extra maintenance. Actual income varies.</p>}
    <div className="deeds">
      {companies.map((name,i)=>{
        const Icon=icons[i],active=selected===i+1
        const count=owned.filter(id=>id===i+1).length
        const shortfall=book.costs[i]-funds
        return <article key={name} className={active?'chosen':''}>
          <div className="deed-title"><Icon size={22}/><h3>{name}</h3><b>{money(book.costs[i])}</b></div>
          <div className="deed-line"><span>Base income</span><strong>{money(book.base[i])} / day</strong></div>
          <div className="deed-line"><span>{markets[i]}</span><span>Owned × {count}</span></div>
          {!done&&owned.length<3&&!locked&&<div className="deed-line"><span>Estimated gain</span>
            <Change value={purchaseGain(costs,book.costs[i],book.base[i],day,days)}/></div>}
          {count>0&&<div className="deed-line"><span>Earned today</span><b>{money(current?.income[i]??0)}</b></div>}
          {!done&&owned.length<3&&(!locked||active)&&<button aria-pressed={active}
            aria-label={(active?'Remove ':'Reserve ')+name} disabled={locked||(!active&&shortfall>0)}
            onClick={()=>choose(active?null:i+1)}>
              {active?(locked?'Purchase locked':'Remove reservation'):shortfall>0?money(shortfall)+' short':selected?'Switch to '+name:'Reserve '+name}
          </button>}
        </article>
      })}
    </div>
    {selected&&<div className="reservation"><strong>{companies[selected-1]} · {money(book.costs[selected-1])} reserved</strong>
      <span>Cash available {money(funds-book.costs[selected-1])} · New closing value {money(projected)}</span>
      {!locked&&<button className="primary-action" onClick={review}>Review on Exchange →</button>}</div>}
    <p className="market-note">Businesses count for 85% of their combined cost at the finish, rounded to £5.
      {' '}{done?'':days!==30?'No maintenance in this campaign.':nextLevy<=days?
        'Day '+nextLevy+' maintenance at this ownership level is '+money(estimate)+'. Every fifth morning each business costs 1.5%, 2.25% or 3% with one, two or three owned.':'No maintenance days remain.'}
      {book.debt>0&&' Outstanding maintenance: '+money(book.debt)+'.'}</p>
  </section>
}
