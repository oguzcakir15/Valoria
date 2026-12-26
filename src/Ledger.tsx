import {liveMargin} from './finish'
import {Fill} from './Fills'
import type {Close} from './liquidity'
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

export function History({s,initial}:{s:Sheet;initial:number}){
  const [i,select]=useState(initial)
  const points:Close[]=[opening,...s.history]
  const [cursor,setCursor]=useState(points.length-1)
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
  const x=(day:number)=>50+day*424/Math.max(1,end)
  const y=(price:number)=>145-125*(price-low)/(high-low)
  const line=points.map((p,j)=>(j&&p.day===points[j-1].day+1?'L':'M')+x(p.day)+' '+y(values[j])).join(' ')
  const prev=points[cursor-1]
  return <>
    <div className="goods-picker">{goods.map((name,j)=><button key={name} aria-pressed={i===j} onClick={()=>select(j)}>{name}</button>)}</div>
    <div className="line-summary"><b>{goods[i]} · {cursor?'Day '+points[cursor].day:'Opening'}</b>
      <strong>{money(values[cursor])}</strong>
      {prev&&points[cursor].day===prev.day+1&&<Change value={values[cursor]-values[cursor-1]}/>}</div>
    <div className="chart-box">
      <svg viewBox={bars?'0 0 500 232':'0 0 500 176'} role="img" aria-label={goods[i]+' closing prices in pounds, '+points.map((p,j)=>'day '+p.day+' '+values[j]).join(', ')}>
        {[low,(low+high)/2,high].map(v=><g key={v}>
          <text x="45" y={y(v)+4} fontSize={v>=100&&v%1?13:15} textAnchor="end">£{v}</text>
          <path d={'M50 '+y(v)+'H474'} stroke="#47606a" strokeDasharray="3 4"/>
        </g>)}
        <path d={line} stroke="#ffdb90" strokeWidth="2.6" fill="none"/>
        {bars&&<g aria-hidden="true">
          <path d="M50 207H474" stroke="#769393"/>
          <text x="45" y="180" textAnchor="end">{peak}</text>
          {points.map((p,j)=>{
            const n=p.volume?.[i]
            if(n==null)return null
            const h=n*37/peak,w=Math.min(30,330/end)
            return <rect key={p.day} x={x(p.day)-w/2} y={207-h} width={w} height={h}
              rx="2" fill={j===cursor?'#ffdb90':'#83c9c2'} onClick={()=>setCursor(j)}/>
          })}
        </g>}
        {points.map((p,j)=><g key={p.day}>
          {events.has(p.day)&&<circle cx={x(p.day)} cy={y(values[j])} r={9} fill="none" stroke="#ffad63" strokeWidth={2}/>}
          <circle cx={x(p.day)} cy={y(values[j])} fill="#ffdb90" r={3}/>
          {(end<=5||j===0||j===points.length-1||(end-p.day>1&&p.day%Math.max(2,Math.ceil(end/7))===0))&&
            <text x={x(p.day)} y={bars?225:166} textAnchor="middle">{p.day?'D'+p.day:'Open'}</text>}
          <circle r={10} fill="transparent" cx={x(p.day)} cy={y(values[j])} onClick={()=>setCursor(j)}/>
        </g>)}
        <circle r={6} stroke="#ffdb90" fill="#172f3a" strokeWidth="3" cx={x(points[cursor].day)} cy={y(values[cursor])}/>
      </svg>
      {end>0&&<div className="volume-caption" aria-live="polite">
        <span>Units traded</span><b>{cursor===0?'Opening': 'Day '+points[cursor].day+' · '+(volume??'Unavailable')}</b>
      </div>}
      {end>0&&<input type="range" aria-label="Inspect closing day" min={0} max={points.length-1} aria-valuetext={cursor?"Day "+points[cursor].day:"Opening"} value={cursor} onChange={e=>setCursor(Number(e.target.value))}/>}
    </div>
    {level&&<p className="supply-history">
      <SupplyLabel level={level}/>
      <span>Day {points[cursor].day} · Background merchants offered {level==='normal'?'about the usual quantity':level==='tight'?'fewer units than usual':'more units than usual'}.</span>
    </p>}
    {trade&&<div className="trade-receipt"><b>Your {trade.side} order</b><Fill trade={trade}/></div>}
    {selected&&<p className="bulletin">{headline(selected)}</p>}
    {events.size>0&&<div className="event-links"><span>Surprise events</span>
      {points.map((point,j)=>events.has(point.day)&&<button key={point.day}
        aria-pressed={cursor===j} onClick={()=>setCursor(j)}>Day {point.day}</button>)}</div>}
    {end===0?<p>Closing prices appear once everyone ends Day 1.</p>:<>
      <p className="market-note">Drag to inspect a close. Prices in pounds. {bars?'Bars count each unit once, including trades by background merchants.':''} {points.length!==end+1?'Missing days predate record keeping.':''}</p>
      <div className="metrics"><div>Low<b>{money(Math.min(...values))}</b></div><div>High<b>{money(Math.max(...values))}</b></div>
        <div>Since opening<Change value={values.at(-1)!-values[0]}/></div></div>
    </>}
  </>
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

export function Report({s}:{s:Sheet}){
  const [day,setDay]=useState(s.history.at(-1)?.day??0)
  if(!day)return <p>No days settled yet. This private report will show your fills, fees and profit after each close.</p>
  const today=accounts(s,day),before=accounts(s,day-1)
  const sale=s.auctions.find(x=>x.day===day)
  const issue=s.news.find(n=>n.day===day)
  const survey=s.intel.surveys.find(x=>x.day===day)
  const campaign=s.intel.campaigns.find(x=>x.day===day&&x.outcome)
  const receipt=s.business.log.find(row=>row.day===day)
  const trades=s.orders.filter(o=>o.day===day&&o.filled!==null)
  const supply=s.history.find(c=>c.day===day)?.supply
  return <>
    <div className="line-summary"><b>Your daily report</b>
      <select aria-label="Report day" value={day} onChange={e=>setDay(Number(e.target.value))}>
        {s.history.map(h=><option key={h.day} value={h.day}>Day {h.day}</option>)}
      </select></div>
    <div className="metrics">
      <div>Wealth change{today.wealth!=null&&before.wealth!=null?<Change value={today.wealth-before.wealth}/>:<b>Unavailable</b>}</div>
      <div>Realised P&amp;L<Change value={today.realised}/></div>
      <div>Cash change<Change value={today.cash-before.cash}/></div>
    </div>
    <p className="market-note">Wealth includes stock at closing quotes and 85% of business costs plus refundable deposits and less unpaid debts. Final stock values reflect liquidation. Realised profit includes auction costs in the average cost of stock sold.</p>
    {s.phase==='results'&&day===s.day&&!!s.guild?.bonus&&<p><b>Merchant Guild · +{money(s.guild.bonus)}</b> Included in final wealth only.</p>}
    {s.contracts.filter(t=>t.day===day||t.due===day&&t.winner).map(t=>
      <div className="royal-record" key={t.day}>
        <b>Royal contract · {t.qty} × {goods[t.good-1]}</b>
        <span>{result(t,day)}</span>
        {t.mine&&t.day===day&&<span>Deposit held · {money(t.bond!)}</span>}
        {t.day===day&&t.quote&&!t.mine&&<span>Your quote · {money(t.quote)}</span>}
        {t.mine&&t.due===day&&<span>{t.status==='delivered'?'Deposit returned · '+money(t.bond!):
          'Deposit lost · '+money(t.bond!)+' · Fine paid '+money(t.paid!)+' · Carried forward '+money(t.fine-t.paid!)}</span>}
      </div>)}
    {!!receipt?.crown_paid&&<p>Unpaid Crown fine collected · −{money(receipt.crown_paid)}</p>}
    {s.treasure?.day===day&&<HuntResult t={s.treasure}/>}
    {sale&&<AuctionResult lot={sale}/>}
    {survey&&<p><b>Private survey · −£15</b> {surveyNote(survey)}</p>}
    {campaign&&<p><b>Campaign fee · −£15</b> {campaignNote(campaign)}</p>}
    {receipt&&<section>
      <div className="line-summary"><b>Businesses</b><Change value={sum(receipt.income)-receipt.paid-receipt.cost}/></div>
      {receipt.bought&&<div className="ledger-row"><span>Bought {companies[receipt.bought-1]}</span><Change value={-receipt.cost}/></div>}
      {receipt.income.map((amount,i)=>amount>0&&<div key={i} className="ledger-row"><span>{companies[i]} income</span><Change value={amount}/></div>)}
      <p className="market-note">Morning income {money(sum(receipt.income))} · Maintenance due {money(receipt.due)} · Paid {money(receipt.paid)} · Outstanding {money(receipt.debt)}</p>
    </section>}
    <div className="line-summary"><b>Your orders</b><span>Fees {money(today.fees)}</span></div>
    {trades.length===0&&<p>No orders placed.</p>}
    {trades.map(o=><div key={o.good} className="trade-receipt">
      <div><b>{o.side==='buy'?'Buy':'Sell'} {goods[o.good-1]}</b>
        <Change value={(o.side==='buy'?-1:1)*o.filled!*o.price!-o.fee!}/></div>
      <Fill trade={o}/>
    </div>)}
    <h3>Market close</h3>
    {issue?.event&&<p className="bulletin">{headline(issue)}</p>}
    {goods.map((name,i)=><div key={name} className="report-line"><div><b>{name}</b><SupplyLabel level={supply?.[i]}/></div>
      <span>{money(today.prices![i])}</span>{before.prices?<Change value={today.prices![i]-before.prices[i]}/>:<span>—</span>}</div>)}
    {!before.prices&&<p>Previous close unavailable for this older match.</p>}
  </>
}

export function Standings({s,days}:{s:Sheet;days:number}){
  const position=liveMargin(s)
  const left=days-s.day+1
  const sorted=[...s.players].sort((a,b)=>b.wealth-a.wealth)
  return <>
    {position&&<div className="standing-margin">
      <div><b>{position.margin>0?'You lead by '+money(position.margin):
        position.margin<0?money(-position.margin)+' behind first':'You share first place'}</b>
        {position.next!=null&&<span>{money(position.next)} behind the next rank</span>}</div>
      <span>{left===1?'Final close today':left+' closes left'}</span>
    </div>}
    <div className="report-line"><b>Merchant</b><span>Wealth</span><span>Since start</span></div>
    {sorted.map(p=><div key={p.name} className="report-line">
      <b>#{sorted.findIndex(x=>x.wealth===p.wealth)+1} · {p.name}{p.mine?' (you)':''}</b>
      <span>{money(p.wealth)}</span><Change value={p.wealth-2000}/></div>)}
    <p className="market-note">{s.abandoned?'Match abandoned. No winner.':s.phase==='results'?'Final values include liquidation.':'Live estimates include cash, inventory at market quotes and 85% of business costs plus refundable deposits and less unpaid debts. Final scoring uses independent liquidation prices.'} {position&&s.guild?'Guild bonuses count only at the finish. ':''}Individual orders, businesses, stock and cash balances stay private.</p>
  </>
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
