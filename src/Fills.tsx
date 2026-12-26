import {recentMarket,outcome,type Order,type Trade,type Close} from './liquidity'
import {money} from './marketInfo'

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
  const limit=(trade.side==='buy'?'max ':'min ')+money(trade.price_limit)
  return <div className="fill">
    <div><strong className={status==='full'?'':'caution'}>{label} · {trade.filled}/{trade.qty}</strong>
      <span>Close {money(trade.price!)} · {limit}</span></div>
    {status==='partial'&&<small>Eligible orders shared the available units.</small>}
    {status==='miss'&&<small>Within limit, but no units were allocated to you.</small>}
  </div>
}
