import {QuoteExample} from './Opportunities'
import type {bidExample} from './contractPlan'
import type {guildEstimate} from './finish'
import {useRef,useState} from 'react'
import {Catalogue,Ware} from './Catalogue'
import {minimumQuote} from './trading'
import {bidOptions,bidOutlook,deposit,estimate,fine,needs,type Draft} from './contractPlan'
import {Crown,ArrowRight,LockKeyhole,TriangleAlert,PackageCheck,Clock3} from 'lucide-react'
import type {Sheet} from './Market'
import {Change,fairSupply,goods,money} from './marketInfo'
import './contracts.css'

export type Tender={
  day:number;good:number;qty:number;due:number;cap:number;quote:number|null
  status:'open'|'unawarded'|'active'|'delivered'|'defaulted'|'cancelled'
  mine:boolean;winner:string|null;payment:number|null;bond:number|null;fine:number;paid:number|null
}
const lot=(t:Tender)=>t.qty+' × '+goods[t.good-1]
export const activeContract=(s:Sheet)=>s.contracts.find(t=>t.mine&&t.status==='active')
export function result(t:Tender,day:number){
  const who=t.mine?'You':t.winner
  if(t.status==='unawarded')return 'No quotes received.'
  if(t.status==='cancelled')return 'Cancelled when the match ended.'
  if(t.due>day)return who+' won for '+money(t.payment!)+'. Due Day '+t.due+'.'
  if(t.status==='delivered')return who+' delivered for '+money(t.payment!)+'.'
  return who+' missed delivery. Deposit lost and '+money(t.fine)+' fine.'
}

export function ContractNotice({s,open,orders,ledger,funds,quote,guild}:Pick<Details,'s'|'guild'|'orders'|'ledger'|'funds'|'quote'>&{open:()=>void}){
  const active=activeContract(s)
  const tender=s.contracts.find(t=>t.status==='open')
  const previous=s.contracts.find(t=>t.mine&&t.due===s.day-1)
  const lost=s.contracts.find(t=>!t.mine&&t.quote&&t.day===s.day-1)
  const missing=active?Math.max(0,active.qty-s.stock[active.good-1]):0
  if(!active&&!previous&&!lost&&!tender&&!s.crownDebt)return null
  const preview=tender&&!active&&!s.ready&&!quote?
    bidOptions(tender.cap,estimate(s,tender,orders,ledger,0).cost,funds-needs(s,tender,orders).cover)[0]:null
  const outlook=preview&&tender&&guild?.bonus?bidOutlook(s,tender,orders,preview.price,guild.bonus):null
  return <button className="contract-notice" onClick={open}><Crown size={22}/>
    <span>
      {previous&&<span>{result(previous,s.day)}</span>}
      {lost&&<span>{result(lost,lost.day)} No deposit charged. Any filled orders still count.</span>}
      {s.crownDebt>0&&<span>Unpaid Crown fine · {money(s.crownDebt)}</span>}
      {active?<b>{lot(active)} due {active.due===s.day?'today':'Day '+active.due} · {missing?missing+' still needed':'Ready to deliver'}</b>:
        tender&&<b>Royal contract · {lot(tender)} · Up to {money(tender.cap)}</b>}
      {preview&&outlook?<span>At {money(preview.price)} · {outlook.gain===0?'Even':money(Math.abs(outlook.gain))+(outlook.gain>0?' ahead':' behind')} vs your Guild estimate if delivered</span>:
        preview&&<span>At {money(preview.price)} · Est. {preview.profit<0?'loss':'profit'} {money(Math.abs(preview.profit))} if delivered</span>}
    </span><ArrowRight size={18}/></button>
}

type Details={
  example:ReturnType<typeof bidExample>;guild:ReturnType<typeof guildEstimate>
  s:Sheet;orders:Draft[];quote:number|null;funds:number;locked:boolean
  ledger:{basis:number[];stock:number[]};text:string|null;edit:(text:string)=>void
  save:(amount:number|null)=>void;review:()=>void;trade:(good:number,units?:number)=>void
}

function Forecast({s,t,orders,ledger,payment,locked,trade,children,guild}:Pick<Details,'s'|'guild'|'orders'|'ledger'|'locked'|'trade'>&{t:Tender;payment:number|null;children?:React.ReactNode}){
  const {owned,missing,order}=needs(s,t,orders)
  const plan=estimate(s,t,orders,ledger,payment??0)
  const {short,pending,profit}=plan
  const name=goods[t.good-1],price=s.prices[t.good-1]
  const active=t.status==='active',left=t.due-s.day
  const bonus=guild?.bonus??0
  const outlook=!active&&payment!=null?bidOutlook(s,t,orders,payment,bonus):null
  const fair=s.news.find(n=>n.day===s.day)?.fair
  const supply=fair&&fair.day<=t.due&&fairSupply(fair,t.good)
  const urgent=missing>0&&left<=1
  const Icon=!missing?PackageCheck:urgent?TriangleAlert:Clock3
  const title=!missing?'Stock ready':!left?'Due today':left===1?'Due tomorrow':left+' days to delivery'
  const full=!order&&orders.length>=4
  const canPrepare=missing>0&&short>0&&!full&&order?.side!=='sell'
  return <>
    {payment!=null&&!(active&&!left&&short>0&&s.ready)&&<div className="contract-estimate">
      <div className="forecast-line" aria-live="polite">
        <span>Estimated {profit<0?'loss':'profit'}<span className="delivery-label"> on delivery</span></span>
        <strong className={profit<0?'loss':'gain'}>{profit<0?'−':profit>0?'+':''}{money(Math.abs(profit))}</strong>
      </div>
      {outlook&&bonus>0&&<div className="forecast-line">
        <span>Vs keeping the {money(bonus)} Guild bonus</span><Change value={outlook.gain}/>
      </div>}
      {outlook&&outlook.short>0&&outlook.gain>0&&outlook.cushion<=0&&!plan.atRisk&&<p className="caution">
        At {money(outlook.higher)} per missing unit, you could do as well by skipping this bid.
      </p>}
      {plan.atRisk&&<p className="caution">Thin margin · Paying £5 more per unit for the remaining {short} would {profit===0?'turn this into a loss':'wipe out your estimated profit'}.</p>}
      <details>
        <summary>Estimated cost · {money(plan.cost)}</summary>
        <div className="cost-lines">
          {owned>0&&<span>{owned} owned after sales × {money(plan.average)} {plan.fallback?'at today’s price (cost unavailable)':'average cost'}</span>}
          {pending>0&&<span>{pending} ordered × {money(order!.price_limit)} at your limit</span>}
          {short>0&&<span>{short} missing × {money(price)} at today’s price</span>}
          {(pending>0||short>0)&&<span>Estimated buy fees · {money(plan.fees)}</span>}
          {owned+pending>t.qty&&<span>Only {t.qty} of {owned+pending} units count at the blended average cost.</span>}
          <b>{money(payment)} payment − {money(plan.cost)} cost</b>
          {outlook&&bonus>0&&<span>The Guild comparison uses today’s value for owned goods and subtracts the bonus you would give up. Actual prices and the final bonus may change.</span>}
          {!active&&<span>{plan.breakEven>t.cap?'Even the maximum quote is below estimated cost.':'Lowest permitted quote covering costs · '+money(Math.max(minimumQuote(t.cap),plan.breakEven))}</span>}
          <span>Market value today · {money(price*t.qty)}</span>
          <span>{(pending||short)?'Assumes full fills and one extra purchase for any gap. Prices and fees can change. ':''}A returned deposit adds no profit.</span>
        </div>
      </details>
    </div>}
    {children}
    <div tabIndex={-1} className={'supply-advice '+(!missing?'covered':urgent?'urgent':'')}>
      <b><Icon size={17} aria-hidden/>{title}</b>
      {!missing?<span>{active?'The Crown will collect the goods automatically.':'You have enough stock after planned sales.'}</span>:<>
        <span>{missing} {name} needed{pending?' · '+pending+' ordered':''}.{pending>0&&(' '+(short?short+' still needed after a full fill.':'A partial fill could leave you short.'))}</span>
        {fair&&supply&&<span><strong>Fair {fair.day===s.day?'today':'tomorrow'}</strong> · {supply==='ample'?
          'More '+name.toLowerCase()+' on offer. A full order is still not guaranteed.':
          'Less '+name.toLowerCase()+' on offer. Allow for a partial fill.'}</span>}
        {plan.belowMarket&&<span>Your buy limit is below today’s price of {money(price)}.</span>}
        {!left?<span>{short>0?(s.ready?'Orders locked. This delivery will fall short. ':'Your saved orders cannot cover delivery. '):'Delivery depends on today’s fills. '}The evening auction is too late.</span>:
          left===1?<span>{active?'Tomorrow is your last chance to trade.':'If you win, you’ll have just one trading day left.'} {!locked&&short>0&&!(supply==='ample'&&fair?.day===t.due)?'Consider buying today.':''}</span>:
          !active&&!pending&&<span>You can wait for the award to avoid buying for a bid you lose.</span>}
        {!active&&(left===1||pending>0)&&<span>You keep any goods bought even if you lose the bid.</span>}
        {order?.side==='sell'&&<span>A saved sale reduces your stock. Check it before buying.</span>}
        {full&&!locked&&<span>All four order slots are in use. Remove one to buy {name}.</span>}
      </>}
    </div>
    {!locked&&missing>0&&<button className="add-order supply-link" onClick={()=>trade(t.good,canPrepare?missing:undefined)}>
      {canPrepare?(pending?'Edit buy order to ':'Prepare buy order for ')+missing+' '+name:order?'Review '+name+' order':'Review orders'} <ArrowRight size={15}/>
    </button>}
  </>
}

export function Contracts({wide,s,orders,quote,funds,locked,save,review,trade,ledger,text,edit,example,guild}:Details&{wide:boolean}){
  const tender=s.contracts.find(t=>t.status==='open')
  const active=activeContract(s)
  const comparison=useRef<HTMLDetailsElement>(null)
  const fields=useRef<HTMLDivElement>(null)
  function tryExample(price:number){
    edit(String(price))
    const details=comparison.current
    if(!details)return
    details.open=false
    details.querySelector('summary')?.focus({preventScroll:true})
    const target=wide?fields.current?.closest('.contracts'):fields.current
    target?.scrollIntoView({block:'start'})
  }
  const amount=s.ready?String(quote??''):text??String(quote??tender?.cap??'')
  const value=Number(amount)
  const [viewDay,select]=useState<number|null>(null)
  const current=active??tender
  const register=[...(current?[current]:[]),...s.contracts.filter(t=>t!==current).sort((a,b)=>b.day-a.day)]
  const selected=register.find(t=>t.day===viewDay)??register[0]
  const bidding=selected===current&&!!tender&&!active
  const {owned,missing,cover}=current?needs(s,current,orders):{owned:0,missing:0,cover:0}
  const problem=value<5||value%5!==0?'Enter a positive multiple of £5.':
    tender&&!s.ready&&value<minimumQuote(tender.cap)?'Minimum quote is '+money(minimumQuote(tender.cap))+'.':
    tender&&value>tender.cap?'Above the Crown budget.':
    deposit(value)+cover>funds?'Not enough cash for the deposit and supply reserve.':''
  const options=tender&&!active&&!s.ready?
    bidOptions(tender.cap,estimate(s,tender,orders,ledger,0).cost,funds-cover):[]
  const payment=active?.payment??(!problem?value:null)
  const bond=active?.bond??deposit(value)
  const risk=selected===current&&payment!=null&&<p className="market-note delivery-risk"><b>{!active&&'At '+money(payment)+' · '}Missed delivery costs {money(bond+fine(payment))}</b> · {money(bond)} deposit + {money(fine(payment))} fine. Deliver to recover the deposit.</p>
  const showRange=bidding&&(!s.ready||quote!=null)
  const actions=<>
    {!active&&!locked&&(!wide||quote!==value)&&<button className="royal-submit" disabled={!!problem||quote===value} onClick={()=>save(value)}>
      {quote===value?'Quote added':quote?'Update quote':'Add sealed quote'}</button>}
    {!active&&quote!=null&&<div className="ledger-row"><b>{s.ready?'Sealed':'Draft'} · {money(quote)}</b>
      {!locked&&<button onClick={()=>save(null)}>Remove quote</button>}</div>}
    {(active||quote!=null)&&<button className="add-order" onClick={review}>
      {wide&&!active&&quote===value&&<span aria-hidden>{s.ready?'Sealed':'Draft'} {money(quote)} · </span>}Review orders
    </button>}
  </>
  return <section className="contracts" aria-label="Royal contracts" data-commission={!!active&&selected===active||undefined}>
    <div className="guild-ribbon"><h2><Crown size={22} aria-hidden/> Royal contracts</h2><span>Day {s.day}</span></div>
    {s.crownDebt>0&&<p role="status">Unpaid Crown fine · {money(s.crownDebt)}. Repayments come from available morning cash. Any remaining debt reduces your final score.</p>}
    {!current&&<p>{s.phase==='results'?'The Crown has closed its books.':'No new tender today. Invitations can appear until the last three days.'}</p>}
    {selected&&<div className="catalogue-layout">
      <Catalogue label="Contract register" selected={selected.day} choose={select}
        entries={register.map(t=>({day:t.day,good:t.good,title:lot(t),status:
          t===active?'Yours':t===tender?(active?'Unavailable':s.ready?'Locked':'Open'):t.status}))}/>
      <article className="decree">
        <span className="royal-crest" aria-hidden/>
        <div className="proclamation">{wide?'Decree · Day '+selected.day:'By Royal Decree'}</div>
        {!wide&&<p>Issued on Day {selected.day}</p>}
        <div className="decree-goods"><Ware id={selected.good}/><h3>{lot(selected)}</h3></div>
        <dl className="lot-terms">
          <div><dt>{selected.payment!=null?'Payment':'Crown budget'}</dt><dd>{money(selected.payment??selected.cap)}</dd></div>
          <div><dt>Deliver by</dt><dd>{selected.due===s.day?'Today':'Day '+selected.due}</dd></div>
          {selected===current&&<>
            <div><dt>Stock after sales</dt><dd>{owned} / {selected.qty}</dd></div>
            <div><dt>Unit price</dt><dd>{money(s.prices[selected.good-1])}</dd></div>
          </>}
        </dl>
        {wide&&risk}
        {bidding&&<p>Lowest quote wins. Ties are drawn by lot.</p>}
        {selected===active&&<p>The Crown collects after trading on the due date. Keep the required goods in stock.</p>}
      </article>
      <div className="register-action">
      {selected!==current?<section className="royal-record">
        <h3>{selected===tender?'Tender unavailable':'Contract record'}</h3>
        <span>{selected===tender?'Finish your current commission before bidding for another.':result(selected,selected.status==='active'?selected.day:s.day)}</span>
        {selected.quote!=null&&<span>Your quote · {money(selected.quote)}</span>}
        {current&&<button className="add-order" onClick={()=>select(current.day)}>Return to {active?'your commission':'open tender'}</button>}
      </section>:<>
        <h3><LockKeyhole size={16} aria-hidden/> {wide&&showRange?
          <span className="bid-range">{money(minimumQuote(selected.cap))}–{money(selected.cap)} · £5 steps</span>:
          active?'Your commission':'Sealed bidding'}</h3>
        {!active&&s.ready&&!quote?<p>Orders locked without a quote.</p>:<>
        {!active&&!wide&&<p className="market-note">Quote {money(minimumQuote(selected.cap))} to {money(selected.cap)} for the lot in £5 steps.</p>}
        {!active&&<div ref={fields} className="quote-fields">
          <label>{wide?'Bid (£)':'Your quote (£)'}
            <input inputMode="numeric" value={amount} disabled={locked} onChange={e=>{
              if(/^\d{0,9}$/.test(e.target.value))edit(e.target.value)
            }}/>
          </label>
          <div>Deposit<b>{money(bond)}</b></div>
          <div>Supply reserve<b>{money(cover)}</b></div>
        </div>}
        {!active&&problem&&<p role="alert">{problem}</p>}
        {options.length>0&&<details ref={comparison} className="quote-options">
          <summary>Compare affordable quotes</summary>
          {example&&<QuoteExample example={example} guild={guild} locked={locked} selected={value===example.quote}
            use={()=>tryExample(example.quote)}/>}
          <p>Lower quotes can win more often. Estimates assume delivery. Select a row to edit your quote, then save it separately.</p>
          <div><span>Quote</span><span>Deposit</span><span>Est. profit</span></div>
          {options.map(o=><button key={o.price} type="button" disabled={locked}
            aria-pressed={value===o.price} onClick={()=>wide?tryExample(o.price):edit(String(o.price))}>
            <b>{money(o.price)}</b><span>{money(o.bond)}</span><Change value={o.profit}/>
          </button>)}
          {options[0].profit<0&&<p className="caution">Even the highest affordable quote leaves an estimated loss.</p>}
        </details>}
        <Forecast {...{s,orders,ledger,payment,locked,trade,guild}} t={selected}>
          {wide&&actions}
        </Forecast>
        {!wide&&risk}
        {!active&&missing>0&&<details className="reserve-help"><summary>How the reserve works</summary>
          <p>The reserve sets cash aside for {missing} missing units at 120% of today’s unit price, rounded to £5, less matching buy commitments. It doesn’t buy goods. Only the winner pays the deposit.</p></details>}
        {!wide&&actions}
        {active&&tender&&<p className="market-note other-tender">Today’s tender for {lot(tender)} is unavailable while your contract is active.</p>}
        </>}
      </>}
      </div>
    </div>}
  </section>
}
