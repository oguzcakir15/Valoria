import {liveMargin,podium} from './finish'
import {winningMargin} from './race'
import {Fill} from './Fills'
import {Ware} from './Catalogue'
import './records.css'
import type {Close,Order} from './liquidity'
import {replacement,type OrderDesk} from './reorder'
import {ChevronRight,Feather} from 'lucide-react'
import {HuntResult} from './Hunt'
import {result} from './Contracts'
import {AuctionResult} from './Auction'
import {campaignNote,surveyNote} from './Intelligence'
import {companies,sum,closingValue} from './businessModel'
import {useState} from 'react'
import type {Sheet} from './Market'
import {supabase} from './client'
import {SupplyLabel,Change,goods,headline,money,opening} from './marketInfo'
export {money,goods} from './marketInfo'

function LedgerTitle({title,art,children}:{title:string;art:string;children?:React.ReactNode}){
  return <div className="record-heading">
    <span className={'engraving '+art} aria-hidden/>
    <h2>{title}</h2>
    {children}
  </div>
}

export function History({s,initial,initialDay,open,inventory,wide}:{
  s:Sheet;initial:number;initialDay?:number;open:(id:number)=>void;inventory:(index:number)=>void;wide:boolean
}){
  const [i,select]=useState(initial)
  const points:Close[]=[opening,...s.history]
  const [cursor,setCursor]=useState(()=>{
    const target=points.findIndex(point=>point.day===initialDay)
    return target<0?points.length-1:target
  })
  const events=new Map(s.news.filter(n=>Math.abs(n.event??0)===i+1).map(n=>[n.day,n]))
  const selected=events.get(points[cursor].day)
  const values=points.map(p=>p.prices[i])
  const volume=points[cursor].volume?.[i]
  const level=points[cursor].supply?.[i]
  const peak=Math.max(1,...points.map(p=>p.volume?.[i]??0))
  const bars=points.some(p=>p.volume!=null)
  const trade=s.orders.find(t=>t.day===points[cursor].day&&t.good===i+1&&t.filled!==null)
  const low=Math.max(0,Math.min(...values)-5),high=Math.max(...values)+5
  const end=points.at(-1)!.day
  const left=wide?72:50
  const x=(day:number)=>left+day*(474-left)/Math.max(1,end)
  const y=(price:number)=>145-125*(price-low)/(high-low)
  const line=points.map((p,j)=>(j&&p.day===points[j-1].day+1?'L':'M')+x(p.day)+' '+y(values[j])).join(' ')
  const prev=points[cursor-1]
  // The plot is letterboxed on short phones. Use its actual SVG coordinates
  // and only select recorded closes, including in games with missing days.
  function inspect(event:React.MouseEvent<SVGSVGElement>){
    const matrix=event.currentTarget.getScreenCTM()
    if(!matrix)return
    const tap=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()).x
    const distance=(j:number)=>Math.abs(x(points[j].day)-tap)
    setCursor(points.reduce((closest,_,j)=>distance(j)<distance(closest)?j:closest,0))
  }
  if(end===0)return <section className="records price-history">
    <LedgerTitle title="Price history" art="herald-port"/>
    <p className="record-subtitle">Opening prices</p>
    <div className="opening-list">
      {goods.map((name,k)=>{
        const row=<><Ware id={k+1}/>{name}<b>{money(opening.prices[k])}</b></>
        return s.phase==='in_game'&&s.day===1?
          <button key={name} aria-label={'View '+name+' quote'} onClick={()=>open(k+1)}>{row}<span aria-hidden>›</span></button>:
          <div key={name}>{row}</div>
      })}
    </div>
    <p className="market-note">{s.phase==='results'?'No closing prices were recorded.':
      s.day===1?'Tap a good to see its quote. The first chart appears when everyone ends Day 1.':'No closing prices recorded yet.'}</p>
  </section>
  return <section className="records price-history">
    <LedgerTitle title="Price history" art="herald-port"/>
    <div className="goods-picker">{goods.map((name,j)=><button key={name} aria-pressed={i===j} onClick={()=>select(j)}>{wide&&<Ware id={j+1}/>}{name}</button>)}</div>
    {wide&&s.phase==='in_game'&&<div className="ledger-links">
      <button onClick={()=>inventory(i)}>Inventory</button>
      <button onClick={()=>open(i+1)}>Today’s quote</button>
    </div>}
    <div className="line-summary" aria-live="polite" aria-atomic="true"><b>{goods[i]} · {cursor?'Day '+points[cursor].day:'Opening'}</b>
      <strong>{money(values[cursor])}</strong>
      {prev&&points[cursor].day===prev.day+1&&<Change value={values[cursor]-values[cursor-1]}/>}</div>
    <div className="chart-box">
      <svg onClick={inspect} viewBox={bars?'0 0 500 232':'0 0 500 176'} role="img" aria-label={goods[i]+' closing prices in pounds, '+points.map((p,j)=>'day '+p.day+' '+values[j]).join(', ')}>
        {[low,wide?Math.round((low+high)/2):(low+high)/2,high].map(v=><g key={v}>
          <text x={left-5} y={y(v)+5} fontSize={wide?(v>=1000?18:22):v>=100&&v%1?13:15} textAnchor="end">£{v}</text>
          <path d={'M'+left+' '+y(v)+'H474'} stroke="#47606a" strokeDasharray="3 4"/>
        </g>)}
        <path d={line} stroke="#ffdb90" strokeWidth="2.6" fill="none"/>
        {bars&&<g aria-hidden="true">
          <path d={'M'+left+' 207H474'} stroke="#769393"/>
          <text x={left-5} y="183" textAnchor="end">{peak}</text>
          {points.map((p,j)=>{
            const n=p.volume?.[i]
            if(n==null)return null
            const h=n*37/peak,w=Math.min(30,330/end)
            return <rect key={p.day} x={x(p.day)-w/2} y={207-h} width={w} height={h}
              rx="2" fill={j===cursor?'#ffdb90':'#83c9c2'}/>
          })}
        </g>}
        {points.map((p,j)=><g key={p.day}>
          {events.has(p.day)&&<circle cx={x(p.day)} cy={y(values[j])} r={9} fill="none" stroke="#ffad63" strokeWidth={2}/>}
          <circle cx={x(p.day)} cy={y(values[j])} fill="#ffdb90" r={3}/>
          {(end<=5||j===0||j===points.length-1||(end-p.day>1&&p.day%Math.max(2,Math.ceil(end/(wide?5:7)))===0))&&
            <text x={x(p.day)} y={bars?225:166} textAnchor="middle">{p.day?'D'+p.day:'Open'}</text>}
        </g>)}
        <path d={'M'+x(points[cursor].day)+' 13V'+(bars?207:146)} stroke="#ffdb90" strokeDasharray="4 4" opacity=".6"/>
        <circle r={6} stroke="#ffdb90" fill="#172f3a" strokeWidth="3" cx={x(points[cursor].day)} cy={y(values[cursor])}/>
      </svg>
      <div className="volume-caption" aria-live="polite">
        <span>Units traded</span><b>{cursor===0?'Opening': 'Day '+points[cursor].day+' · '+(volume??'Unavailable')}</b>
      </div>
      <div className="close-picker">
        {wide&&<button aria-label="Previous recorded price" disabled={!cursor} onClick={()=>setCursor(cursor-1)}>‹</button>}
        <input type="range" aria-label="Inspect closing day" min={0} max={points.length-1} aria-valuetext={cursor?"Day "+points[cursor].day:"Opening"} value={cursor} onChange={e=>setCursor(Number(e.target.value))}/>
        {wide&&<button aria-label="Next recorded price" disabled={cursor===points.length-1} onClick={()=>setCursor(cursor+1)}>›</button>}
      </div>
    </div>
    {level&&<p className="supply-history">
      <SupplyLabel level={level}/>
      <span>Day {points[cursor].day} · Background merchants offered {level==='normal'?'about the usual quantity':level==='tight'?'fewer units than usual':'more units than usual'}.</span>
    </p>}
    {trade&&<div className="trade-receipt"><b>Your {trade.side} order</b><Fill trade={trade}/></div>}
    {selected&&<p className="bulletin">{headline(selected)}</p>}
    {events.size>0&&<div className="event-links"><span>Surprise events</span>
      {points.map((point,j)=>events.has(point.day)&&<button key={point.day}
        aria-pressed={cursor===j} onClick={e=>{
          setCursor(j)
          e.currentTarget.closest('.price-history')?.scrollIntoView({block:'start'})
        }}>Day {point.day}</button>)}</div>}
    <p className="market-note">Tap the chart or drag to inspect a close. Prices in pounds. {bars?'Bars count each unit once, including trades by background merchants.':''} {points.length!==end+1?'Missing days predate record keeping.':''}</p>
    <div className="metrics"><div>Low<b>{money(Math.min(...values))}</b></div><div>High<b>{money(Math.max(...values))}</b></div>
      <div>Since opening<Change value={values.at(-1)!-values[0]}/></div></div>
  </section>
}

// Each auction purchase joins the cost basis AFTER that day's market fills.
export function accounts(s:Sheet,day:number){
  const stock=goods.map(()=>0),basis=goods.map(()=>0)
  let cash=2000,realised=0,fees=0,crownDebt=0,held=0
  const fills=s.orders.filter(o=>o.day<=day&&o.filled&&o.price!==null).reverse()
  let cursor=0
  for(let d=1;d<=day;d++){
    while(cursor<fills.length&&fills[cursor].day===d){
      const o=fills[cursor++],units=o.filled!
      const k=o.good-1,fee=o.fee??0,value=units*o.price!
      if(d===day)fees+=fee
      if(o.side==='buy'){
        cash-=value+fee;basis[k]+=value+fee;stock[k]+=units
      }else{
        const cost=basis[k]*units/stock[k]
        if(d===day)realised+=value-fee-cost
        cash+=value-fee;basis[k]-=cost;stock[k]-=units
      }
    }
    for(const t of s.contracts){
      if(!t.mine)continue
      if(t.day===d){cash-=t.bond!;held+=t.bond!}
      if(t.due!==d)continue
      held-=t.bond!
      if(t.status==='delivered'){
        const k=t.good-1,cost=basis[k]*t.qty/stock[k]
        stock[k]-=t.qty;basis[k]-=cost
        cash+=t.payment!+t.bond!
        if(d===day)realised+=t.payment!-cost
      }else if(t.status==='defaulted'){
        cash-=t.paid!;crownDebt+=t.fine-t.paid!
        if(d===day)realised-=t.bond!+t.fine
      }
    }
    const purchase=s.auctions.find(x=>x.mine&&x.day===d)
    if(purchase){
      cash-=purchase.price
      basis[purchase.good-1]+=purchase.price
      stock[purchase.good-1]+=purchase.quantity
    }
  }
  if(s.treasure&&s.treasure.day<=day)cash+=s.treasure.award
  for(const r of s.intel.surveys)if(r.day<=day)cash-=15
  for(const c of s.intel.campaigns)if(c.day<=day&&c.outcome)cash-=15+c.fine
  let invested=0,debt=0
  for(const row of s.business.log){
    if(row.day>day)break
    invested+=row.cost
    cash+=sum(row.income)-row.paid-row.cost-row.crown_paid
    crownDebt-=row.crown_paid
    debt=row.debt
  }
  const prices=day===0?opening.prices:s.history.find(h=>h.day===day)?.prices
  const final=s.phase==='results'&&!s.abandoned&&s.day===day
  const wealth=final?s.players.find(p=>p.mine)?.score:
    prices?stock.reduce((sum,n,i)=>sum+n*prices[i],cash+closingValue(invested)-debt-crownDebt+held):null
  return {stock,basis,wealth,cash,realised:Math.round(realised*100)/100,fees,prices}
}

type ReportDesk=OrderDesk&{prepare:(order:Order)=>void;resume:()=>void}
function PrepareTicket({plan,prepare}:{plan:Extract<ReturnType<typeof replacement>,{kind:'prepare'}>;prepare:ReportDesk['prepare']}){
  const {order,remaining}=plan
  const buy=order.side==='buy'
  const limit=money(order.price_limit)+(buy?' max':' min')
  return <div className="report-offer">
    {order.qty<remaining&&<small>{plan.stockBound?'Free stock':'Available cash'} covers {order.qty} of {remaining} units.</small>}
    <button className="prepare-trade" onClick={()=>prepare(order)}
      aria-label={'Prepare ticket to '+order.side+' '+order.qty+' '+goods[order.good-1]+' at '+limit+' per unit'}>
      <Feather size={16} aria-hidden/><b>Prepare ticket</b>
      <span>{order.qty} × {limit}</span><ChevronRight size={17} aria-hidden/>
    </button>
  </div>
}

// On a short screen, only the selected page is visible. The same controls
// stay mounted when the phone rotates or a new lobby invitation arrives.
export function BookSections({label,names,current,choose}:{
  label:string;names:string[];current:number;choose:(value:number)=>void
}){
  return <div className="book-sections" role="group" aria-label={label}>
    {names.map((name,index)=><button key={index} aria-pressed={current===index}
      onClick={e=>{
        choose(index)
        e.currentTarget.closest('.market-scroll')?.scrollTo(0,0)
      }}>{name}</button>)}
  </div>
}

export function Report({s,actions,review,desk,wide,initialDay,history}:{
  s:Sheet;actions:string;review:()=>void;desk?:ReportDesk;wide:boolean
  initialDay?:number;history:(index:number,day:number)=>void
}){
  const [day,setDay]=useState(()=>s.history.find(h=>h.day===initialDay)?.day??s.history.at(-1)?.day??0)
  const [page,choose]=useState(0)
  if(!day)return <section className="records daily-report report-awaiting">
    <LedgerTitle title="Your daily report" art="herald-rider"/>
    {s.phase==='results'?<p>No trading days were completed.</p>:<>
      <p className="record-subtitle">Day {s.day} · {s.ready?'Orders locked':'Trading open'}</p>
      <p>{actions||'No market orders or commitments.'}</p>
      <p>{s.ready?'Waiting for the market to close.':'Review your choices and confirm End Day, even if you skip trading.'}</p>
      <button className="book-action" onClick={review}>{s.ready?'View locked orders':'Review orders'}</button>
      <p className="market-note">When everyone is ready, this private report shows what you bought or sold, fees and profit.</p>
    </>}
  </section>
  const today=accounts(s,day),before=accounts(s,day-1)
  const sale=s.auctions.find(x=>x.day===day)
  const issue=s.news.find(n=>n.day===day)
  const survey=s.intel.surveys.find(x=>x.day===day)
  const campaign=s.intel.campaigns.find(x=>x.day===day&&x.outcome)
  const receipt=s.business.log.find(row=>row.day===day)
  const trades=s.orders.filter(o=>o.day===day&&o.filled!==null)
  const rows=trades.map(trade=>({trade,plan:desk?replacement(trade,s,desk):null}))
  const editing=rows.some(r=>r.plan?.kind==='editing')
  const full=rows.some(r=>r.plan?.kind==='full')
  const saved=rows.some(r=>r.plan?.kind==='saved')
  const entry=s.history.findIndex(c=>c.day===day)
  const supply=s.history[entry]?.supply
  // An open tender has no awarded payment to put on a closing receipt.
  const contracts=s.contracts.filter(t=>t.status!=='open'&&(t.day===day||t.due===day&&t.winner))
  const hunt=s.treasure?.day===day?s.treasure:null
  const bonus=s.phase==='results'&&day===s.day?s.guild?.bonus:0
  const businessActivity=!!receipt&&!!(receipt.bought||receipt.due||receipt.paid||receipt.debt||sum(receipt.income))
  const activity=!!(contracts.length||hunt||sale||survey||campaign||bonus||receipt?.crown_paid||businessActivity)
  const picker=<select aria-label="Report day" value={day} onChange={e=>setDay(Number(e.target.value))}>
    {s.history.map(h=><option key={h.day} value={h.day}>Day {h.day}</option>)}
  </select>
  const totals=<details className="ledger-notes"><summary>How the totals work</summary>
    <p>Cash changes when money enters or leaves your purse. Buying goods can reduce cash without reducing wealth.</p>
    <p>Wealth includes stock at closing quotes and 85% of business costs plus refundable deposits and less unpaid debts. Final stock values reflect liquidation. Trade profit counts completed sales and royal deliveries, including lost deposits and fines. The average cost of stock sold includes auction purchases.</p>
  </details>
  return <section className="records daily-report">
    <div className="report-totals">
      <LedgerTitle title={wide?'Daily report':'Your daily report'} art="herald-rider">{!wide&&picker}</LedgerTitle>
      {wide&&<div className="report-picker">
        <button aria-label="Previous report" disabled={entry<=0} onClick={()=>setDay(s.history[entry-1].day)}>‹</button>
        {picker}
        <button aria-label="Next report" disabled={entry>=s.history.length-1} onClick={()=>setDay(s.history[entry+1].day)}>›</button>
      </div>}
      <div className="metrics" aria-live="polite">
        <div>Wealth change{today.wealth!=null&&before.wealth!=null?<Change value={today.wealth-before.wealth}/>:<b>Unavailable</b>}</div>
        <div>Trade profit<Change value={today.realised}/></div>
        <div>Cash change<Change value={today.cash-before.cash}/></div>
        {wide&&<div>Trading fees<b>{money(today.fees)}</b></div>}
      </div>
      {wide&&totals}
    </div>
    <div className="report-pages">
      {wide&&<BookSections label="Daily report sections" names={['Orders','Accounts','Prices']} current={page} choose={choose}/>}
      <div hidden={wide&&page!==0}>
        {!wide&&<div className="line-summary"><b>Your orders</b><span>Fees {money(today.fees)}</span></div>}
        {trades.length===0&&<p>No orders placed.</p>}
        {rows.some(r=>r.plan?.kind==='prepare')&&<div className="offer-note">New tickets use today’s quote.</div>}
        {editing&&desk?.editing&&<button className="book-action report-resume" onClick={desk.resume}>
          Resume unsaved {goods[desk.editing-1]} ticket</button>}
        {rows.map(({trade:o,plan})=><div key={o.good} className="trade-receipt">
          <div className="receipt-heading"><b><Ware id={o.good}/>{o.side==='buy'?'Buy':'Sell'} {goods[o.good-1]}</b>
            <Change value={(o.side==='buy'?-1:1)*o.filled!*o.price!-o.fee!}/></div>
          <Fill trade={o}/>
          {plan?.kind==='prepare'&&desk&&<PrepareTicket plan={plan} prepare={desk.prepare}/>}
          {plan?.kind==='saved'&&<small className="report-reason">Already on today’s order sheet.</small>}
          {plan?.kind==='unavailable'&&<small className="report-reason">{plan.stockBound?
            'No free stock to sell today.':'Not enough cash after fees and reservations.'}</small>}
        </div>)}
        {(full||saved)&&<button className="book-action report-resume" onClick={review}>
          {full?'Four goods saved · ':''}Review today’s orders</button>}
        {wide&&activity&&<button className="account-link" onClick={()=>choose(1)}>Other activity in Accounts <ChevronRight size={16} aria-hidden/></button>}
        {!wide&&totals}
      </div>
      <div hidden={wide&&page!==1} data-current-page={page===1}>
        {wide&&!activity&&<p>No other transactions on Day {day}.</p>}
        {!!bonus&&<p><b>Merchant Guild · +{money(bonus)}</b> Included in final wealth only.</p>}
        {contracts.map(t=>
          <div className="royal-record" key={t.day}>
            <b>Royal contract · {t.qty} × {goods[t.good-1]}</b>
            <span>{result(t,day)}</span>
            {t.mine&&t.day===day&&<span>Deposit held · {money(t.bond!)}</span>}
            {t.day===day&&t.quote&&!t.mine&&<span>Your quote · {money(t.quote)}</span>}
            {t.mine&&t.due===day&&<span>{t.status==='delivered'?'Deposit returned · '+money(t.bond!):
              'Deposit lost · '+money(t.bond!)+' · Fine paid '+money(t.paid!)+' · Carried forward '+money(t.fine-t.paid!)}</span>}
          </div>)}
        {!!receipt?.crown_paid&&<p>Unpaid Crown fine collected · −{money(receipt.crown_paid)}</p>}
        {hunt&&<HuntResult t={hunt}/>}
        {sale&&<AuctionResult lot={sale}/>}
        {survey&&<p><b>Private survey · −£15</b> {surveyNote(survey)}</p>}
        {campaign&&<p><b>Campaign fee · −£15</b> {campaignNote(campaign)}</p>}
        {receipt&&<details key={day} className="ledger-notes" open={businessActivity}>
          <summary>Business accounts</summary>
          <div className="line-summary"><b>Net change</b><Change value={sum(receipt.income)-receipt.paid-receipt.cost}/></div>
          {receipt.bought&&<div className="ledger-row"><span>Bought {companies[receipt.bought-1]}</span><Change value={-receipt.cost}/></div>}
          {receipt.income.map((amount,i)=>amount>0&&<div key={i} className="ledger-row"><span>{companies[i]} income</span><Change value={amount}/></div>)}
          <p className="market-note">Morning income {money(sum(receipt.income))} · Maintenance due {money(receipt.due)} · Paid {money(receipt.paid)} · Outstanding {money(receipt.debt)}</p>
        </details>}
      </div>
      <div hidden={wide&&page!==2} data-current-page={page===2}>
        {wide?<p className="price-instruction">Price, supply and change · Tap for history</p>:<h3>Market close</h3>}
        {issue?.event&&<p className="bulletin">{headline(issue)}</p>}
        {wide?<div className="closing-prices">{goods.map((name,i)=>
          <button key={name} onClick={()=>history(i,day)}>
            <b>{name}</b><strong>{money(today.prices![i])}</strong>
            {supply?.[i]&&<span className={'supply-label '+supply[i]}>{supply[i]}<span> supply</span></span>}
            {before.prices?<Change value={today.prices![i]-before.prices[i]}/>:<span>—</span>}
          </button>)}</div>:<details className="ledger-notes" open={page===2}><summary>All prices &amp; supply</summary>
          {goods.map((name,i)=><div key={name} className="report-line"><div><b>{name}</b><SupplyLabel level={supply?.[i]}/></div>
            <span>{money(today.prices![i])}</span>{before.prices?<Change value={today.prices![i]-before.prices[i]}/>:<span>—</span>}</div>)}
        </details>}
        {!before.prices&&<p>Previous close unavailable for this older match.</p>}
      </div>
    </div>
  </section>
}

export function Standings({s,days,children,seats,wide}:{
  s:Sheet;days:number;children:React.ReactNode;seats:string[];wide:boolean
}){
  const position=liveMargin(s)
  const left=days-s.day+1
  const final=podium(s)
  const sorted=final.length?final.map(p=>({...p,wealth:p.score})):[...s.players].sort((a,b)=>b.wealth-a.wealth)
  const rank=(wealth:number)=>sorted.findIndex(x=>x.wealth===wealth)+1
  const me=sorted.find(p=>p.mine)
  return <section className="records standings-book">
    <div className="rank-heading">
      <LedgerTitle title={s.phase==='results'?'Final standings':'Standings'} art="estate-3"/>
      {wide&&me&&!s.abandoned&&<div className="standing-self"><span>Rank {rank(me.wealth)} of {sorted.length}</span>
        <strong>{money(me.wealth)}</strong></div>}
      {wide&&me&&final.length>0&&<div className="personal-finish">
        <i aria-hidden className={'shield seat-'+seats.indexOf(me.name)}/>
        <div><strong>{me.name}</strong>
          <span>{me.wealth===final[0].score?winningMargin(final):money(final[0].score-me.wealth)+' behind first'}</span>
        </div>
      </div>}
      {position&&<div className="standing-margin">
        <div><b>{position.margin>0?'You lead by '+money(position.margin):
          position.margin<0?money(-position.margin)+' behind first':'You share first place'}</b>
          {position.next!=null&&<span>{money(position.next)} behind the next rank</span>}</div>
        <span>{left===1?'Final close today':left+' closes left'}</span>
      </div>}
    </div>
    <div className="rank-list">
      <div className="report-line"><b>Merchant</b><span>Wealth</span><span>Since start</span></div>
      {sorted.map(p=><div key={p.name} className={p.mine?'report-line my-place':'report-line'}>
        <b>{wide&&<i aria-hidden className={'shield seat-'+seats.indexOf(p.name)}/>}
          <span>#{rank(p.wealth)} · {p.name}{p.mine?' (you)':''}</span></b>
        <span>{money(p.wealth)}</span><Change value={p.wealth-2000}/></div>)}
    </div>
    <div className="rank-options">
      {position&&children}
      {s.phase==='in_game'&&<p className="market-note">Ranked by estimated wealth. {s.guild?'Guild bonuses count at the finish.':''}</p>}
    </div>
    <details className="ledger-notes" open={!!s.abandoned}><summary>Scoring &amp; privacy</summary>
    <p>{s.abandoned?'Match abandoned. No winner.':s.phase==='results'?'Final values include liquidation.':'Live estimates include cash, inventory at market quotes and 85% of business costs plus refundable deposits and less unpaid debts. Final scoring uses independent liquidation prices.'} Individual orders, businesses, stock and cash balances stay private.</p>
    </details>
  </section>
}

export function Connection({s,room,refresh}:{s:Sheet;room:string;refresh:()=>void}){
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState('')
  const missing=s.players.filter(p=>p.away>=45)
  if(!missing.length||s.phase!=='in_game')return null
  const remaining=Math.max(0,...missing.map(p=>600-p.away))
  const present=s.players.filter(p=>p.away<45)
  const mine=present.find(p=>p.mine)
  async function vote(abandon:boolean){
    setBusy(true);setError('')
    try{
      const {error}=await supabase!.rpc('valoria_presence',{p_room:room,p_vote:abandon,p_day:s.day})
      if(error)setError(error.message)
    }finally{setBusy(false);setConfirm(false);refresh()}
  }
  return <section className="vote-panel" aria-label="Connection status">
    <strong>Away · {missing.map(p=>p.name).join(', ')}</strong>
    {remaining>0?<p>Waiting for reconnection. Voting opens in about {Math.ceil(remaining/60)} min.</p>:<>
      <p>{present.filter(p=>p.vote).length}/{present.length} in favour. Everyone still here must agree to end without a winner. A returning player cancels the vote.</p>
      {mine&&(mine.vote?<button disabled={busy} onClick={()=>vote(false)}>Withdraw vote</button>:
        confirm?<><button disabled={busy} onClick={()=>vote(true)}>Confirm abandonment vote</button>
        <button disabled={busy} onClick={()=>setConfirm(false)}>Keep playing</button></>:
        <button disabled={busy} onClick={()=>setConfirm(true)}>Vote to abandon</button>)}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
