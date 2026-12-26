import {minimumQuote} from './trading'
import {useState} from 'react'
import {Crown,ArrowRight,LockKeyhole} from 'lucide-react'
import type {Sheet} from './Market'
import {goods,money} from './marketInfo'
import './contracts.css'

export type Tender={
  day:number;good:number;qty:number;due:number;cap:number;quote:number|null
  status:'open'|'unawarded'|'active'|'delivered'|'defaulted'|'cancelled'
  mine:boolean;winner:string|null;payment:number|null;bond:number|null;fine:number;paid:number|null
}
type Draft={good:number;side:string;qty:number;price_limit:number}
export const deposit=(price:number)=>5*Math.round(price/25)
const fine=(price:number)=>5*Math.round(price*8/500)
const lot=(t:Tender)=>t.qty+' × '+goods[t.good-1]
export const activeContract=(s:Sheet)=>s.contracts.find(t=>t.mine&&t.status==='active')
export function needs(s:Sheet,t:Tender,orders:Draft[]){
  const order=orders.find(o=>o.good===t.good)
  const owned=s.stock[t.good-1]-(order?.side==='sell'?order.qty:0)
  const missing=Math.max(0,t.qty-owned)
  const buying=order?.side==='buy'?order.qty*order.price_limit:0
  const cover=Math.max(0,missing*5*Math.round(s.prices[t.good-1]*6/25)-buying)
  return {owned,missing,cover}
}

export function result(t:Tender,day:number){
  const who=t.mine?'You':t.winner
  if(t.status==='unawarded')return 'No quotes received.'
  if(t.status==='cancelled')return 'Cancelled when the match ended.'
  if(t.due>day)return who+' won for '+money(t.payment!)+'. Due Day '+t.due+'.'
  if(t.status==='delivered')return who+' delivered for '+money(t.payment!)+'.'
  return who+' missed delivery. Deposit lost and '+money(t.fine)+' fine.'
}

export function ContractNotice({s,open}:{s:Sheet;open:()=>void}){
  const active=activeContract(s)
  const tender=s.contracts.find(t=>t.status==='open')
  const previous=s.contracts.find(t=>t.mine&&t.due===s.day-1)
  const lost=s.contracts.find(t=>!t.mine&&t.quote&&t.day===s.day-1)
  const missing=active?Math.max(0,active.qty-s.stock[active.good-1]):0
  if(!active&&!previous&&!lost&&!tender&&!s.crownDebt)return null
  return <button className="contract-notice" onClick={open}><Crown size={22}/>
    <span>
      {previous&&<span>{result(previous,s.day)}</span>}
      {lost&&<span>{result(lost,lost.day)} You paid nothing.</span>}
      {s.crownDebt>0&&<span>Unpaid Crown fine · {money(s.crownDebt)}</span>}
      {active?<b>{lot(active)} due {active.due===s.day?'today':'Day '+active.due} · {missing?missing+' still needed':'Ready to deliver'}</b>:
        tender&&<b>Royal contract · {lot(tender)} · Up to {money(tender.cap)}</b>}
    </span><ArrowRight size={18}/></button>
}

export function Contracts({s,orders,quote,funds,locked,save,review,trade}:{
  s:Sheet;orders:Draft[];quote:number|null;funds:number;locked:boolean
  save:(amount:number|null)=>void;review:()=>void;trade:(good:number)=>void
}){
  const tender=s.contracts.find(t=>t.status==='open')
  const active=activeContract(s)
  const [amount,setAmount]=useState(String(quote??tender?.cap??''))
  const value=Number(amount)
  const history=s.contracts.filter(t=>t!==tender&&t!==active)
  const current=active??tender
  const {owned,missing,cover}=current?needs(s,current,orders):{owned:0,missing:0,cover:0}
  const difference=value-(tender?tender.qty*s.prices[tender.good-1]:0)
  const problem=value<5||value%5!==0?'Enter a positive multiple of £5.':
    tender&&!locked&&value<minimumQuote(tender.cap)?'Minimum quote is '+money(minimumQuote(tender.cap))+'.':
    tender&&value>tender.cap?'Above the Crown budget.':
    deposit(value)+cover>funds?'Not enough cash for the deposit and supply reserve.':''
  return <section className="contracts">
    <div className="line-summary"><b>Royal contracts</b><span>Day {s.day}</span></div>
    {s.crownDebt>0&&<p role="status">Unpaid Crown fine · {money(s.crownDebt)}. Repayments come from available morning cash. Any remaining debt reduces your final score.</p>}
    {current?<article>
      <div className="warrant">
        <Crown size={30} aria-hidden/>
        <div><span>{active?'Your commission':['Small','Medium','Large'][current.due-current.day-1]+' consignment'}</span>
          <h2>{lot(current)}</h2></div>
        <div><span>{active?'Payment':'Crown budget'}</span><strong>{money(active?.payment??current.cap)}</strong></div>
      </div>
      <div className="royal-terms">
        <span>Deliver by<b>{current.due===s.day?'Today':'Day '+current.due}</b></span>
        <span>Stock after sales<b>{owned} / {current.qty}</b></span>
        <span>Lot at market<b>{money(s.prices[current.good-1]*current.qty)}</b></span>
      </div>
      {active?<div>
        <p><b>{missing?'Find '+missing+' more '+goods[active.good-1]+'.':'Stock reserved.'}</b> Delivery is automatic after trading on Day {active.due}. Orders can fill partially. That evening’s auction is too late.</p>
        <p>Deliver to collect {money(active.payment!)} plus your {money(active.bond!)} deposit. Miss delivery and you lose the deposit and owe {money(fine(active.payment!))}.</p>
        <button className="add-order" onClick={()=>trade(active.good)}>View {goods[active.good-1]} on the exchange</button>
        {tender&&<p className="market-note">Today’s tender for {lot(tender)} is unavailable while your contract is active.</p>}
      </div>:<>
        <p>Quote {money(minimumQuote(current.cap))} to {money(current.cap)} in £5 steps for the whole lot. The lowest sealed quote wins when everyone ends the day. Ties are drawn at random.</p>
        {locked&&!quote?<p>Orders locked without a quote.</p>:<>
          <div className="quote-fields">
            <label><LockKeyhole size={15}/> Your total (£)
              <input inputMode="numeric" value={amount} disabled={locked} onChange={e=>{
                if(/^\d{0,9}$/.test(e.target.value))setAmount(e.target.value)
              }}/>
            </label>
            <div>Deposit<b>{money(deposit(value))}</b></div>
            <div>Supply reserve<b>{money(cover)}</b></div>
          </div>
          {!problem&&<div className="line-summary"><span>Quote less current market value</span>
            <b>{difference<0?'−':difference>0?'+':''}{money(Math.abs(difference))}</b></div>}
          <p className="market-note">Only the winner pays the 20% deposit. Delivery returns it. A missed deadline costs the deposit plus an 8% fine ({money(fine(value))}). Both round to £5.</p>
          <p className="market-note">The reserve protects cash for {missing} missing units at 120% of today’s price, less matching buy orders. It doesn’t buy stock for you.</p>
          {problem&&<p role="alert">{problem}</p>}
          {!locked&&<button className="royal-submit" disabled={!!problem||quote===value} onClick={()=>save(value)}>
            {quote===value?'Quote added':quote?'Update quote':'Add sealed quote'}</button>}
          {quote!=null&&<div className="ledger-row"><b>{locked?'Sealed':'Draft'} · {money(quote)}</b>
            {!locked&&<button onClick={()=>save(null)}>Remove quote</button>}</div>}
          {quote!=null&&<button className="add-order" onClick={review}>{locked?'Back to exchange':'Review on exchange'}</button>}
        </>}
      </>}
    </article>:<p>{s.phase==='results'?'The Crown has closed its books.':'No new tender today. Invitations can appear until the last three days.'}</p>}
    {history.length>0&&<><h3>Contract register</h3>
      {history.map(t=><div className="royal-record" key={t.day}>
        <b>Day {t.day} · {lot(t)}</b>
        <span>{result(t,t.status==='active'?t.day:s.day)}</span>
        {t.quote&&!t.mine&&<span>Your quote · {money(t.quote)}</span>}
      </div>)}</>}
  </section>
}
