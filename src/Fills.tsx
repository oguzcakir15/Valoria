import {recentMarket,outcome,type Order,type Trade,type Close} from './liquidity'
import {goods,money} from './marketInfo'

// Use the settlement, never today's quote or a local draft, for the morning note.
export function tradeSummary(trades:Trade[]){
  if(!trades.length)return 'You placed no market orders. Open News for today’s forecasts.'
  if(trades.length>1){
    const units=trades.reduce((n,t)=>n+(t.filled??0),0)
    const requested=trades.reduce((n,t)=>n+t.qty,0)
    return units+' of '+requested+' units traded across '+trades.length+' orders. Open Report for each result.'
  }
  const t=trades[0],status=outcome(t)
  const good=goods[t.good-1].toLowerCase()
  const buy=t.side==='buy'
  if(status==='pending')return 'Waiting for the closing price.'
  if(status==='limit')return goods[t.good-1]+' closed at '+money(t.price!)+', '+(buy?'above your maximum':'below your minimum')+' of '+money(t.price_limit)+'. No trade.'
  if(status==='miss')return 'Your '+good+' price qualified, but no units were allocated to you.'
  const quantity=status==='partial'?t.filled+' of '+t.qty+' units':t.filled+(t.filled===1?' unit':' units')
  return 'You '+(buy?'bought ':'sold ')+quantity+' of '+good+' at '+money(t.price!)+' per unit.'
}

export function Comparison({history,orders,order}:{history:Close[];orders:Trade[];order:Order}){
  const m=recentMarket(history,orders,order)
  if(!m.days)return null
  return <div className="comparison" aria-live="polite">
    <div><b>Last {m.days===1?'close':m.days+' closes'}</b>
      <strong className={m.within?'':'caution'}>{m.within}/{m.days} within limit</strong></div>
    <div>Market volume {m.recorded!==m.days&&m.recorded>0?'('+m.recorded+' of '+m.days+' days)':''}
      <b>{m.average===null?'Unavailable':Number(m.average.toFixed(1))+' units/day'}</b></div>
    {m.requested>0&&<div>Your {order.side} orders<b>{m.filled}/{m.requested} units filled</b></div>}
    {m.abovePeak&&<strong className="caution">Your order exceeds the highest daily volume shown.</strong>}
    <small>Market volume includes background merchants. A qualifying price doesn’t guarantee a fill.</small>
  </div>
}

export function Fill({trade}:{trade:Trade}){
  const status=outcome(trade)
  if(status==='pending')return null
  const label={full:'Filled',partial:'Partial',limit:'Outside limit',miss:'Unfilled'}[status]
  const buy=trade.side==='buy'
  const limit=(buy?'max ':'min ')+money(trade.price_limit)
  const gap=money(Math.abs(trade.price!-trade.price_limit))
  const left=trade.qty-trade.filled!
  return <div className="fill">
    <div><strong className={status==='full'?'':'caution'}>{label} · {trade.filled}/{trade.qty}</strong>
      <span>Close {money(trade.price!)} · {limit}</span></div>
    {status==='partial'&&<small>{buy?'Buyers shared limited stock.':'Too few buyers for the whole order.'} {left} {left===1?'unit':'units'} unfilled.</small>}
    {status==='limit'&&<small>The close was {gap} {buy?'above your maximum':'below your minimum'} per unit.</small>}
    {status==='miss'&&<small>Your limit qualified, but {buy?'you received no stock':'none of your units sold'}.</small>}
  </div>
}
