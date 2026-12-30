import {outcome,type Order,type Trade} from './liquidity.ts'
import {maxUnits} from './trading.ts'

type Market={
  day:number;phase:string;ready:boolean;prices:number[];history:{day:number}[]
}
export type OrderDesk={
  orders:Order[];editing?:number;capacity:(order:Order)=>ReturnType<typeof ticketCapacity>
}

// Use the ticket's reservation check at every quantity. A buy can replace
// some of a royal bid's supply reserve, so cash / price is not a safe cap.
export function ticketCapacity(order:Order,stock:number[],delivery:{good:number;qty:number}|undefined,
    fits:(o:Order)=>boolean){
  const held=delivery?.good===order.good?delivery.qty:0
  const limit=order.side==='buy'?1000:stock[order.good-1]-held
  const max=maxUnits(limit,qty=>fits({...order,qty}))
  return {max,stockBound:order.side==='sell'&&max===Math.max(0,limit)}
}

// Only the last settled day can suggest an order. Never copy the old limit
// or the number already traded, even if today's quote matches the close.
export function replacement(t:Trade,s:Market,desk:OrderDesk){
  if(s.phase!=='in_game'||s.ready||t.day<1||t.day!==s.day-1||s.history.at(-1)?.day!==t.day)return null
  const status=outcome(t)
  if(status==='pending'||status==='full'||!Number.isInteger(t.qty)||t.qty>1000||
    t.filled===null||!Number.isInteger(t.filled)||t.filled<0||t.filled>=t.qty)return null
  const price=s.prices[t.good-1]
  if(!Number.isInteger(price)||price<5||price>100000||price%5)return null
  if(desk.editing!=null)return {kind:'editing'} as const
  if(desk.orders.some(o=>o.good===t.good))return {kind:'saved'} as const
  if(desk.orders.length>=4)return {kind:'full'} as const
  const remaining=t.qty-t.filled
  const order:Order={good:t.good,side:t.side,qty:remaining,price_limit:price}
  const {max,stockBound}=desk.capacity(order)
  const qty=Math.min(remaining,max)
  if(!qty)return {kind:'unavailable',stockBound} as const
  return {kind:'prepare',order:{...order,qty},remaining,stockBound} as const
}
