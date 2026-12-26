import {fee} from './trading.ts'

export type Draft={good:number;side:string;qty:number;price_limit:number}
type Lot={good:number;qty:number}
type Market={prices:number[];stock:number[]}
type Ledger={stock:number[];basis:number[]}

export const deposit=(price:number)=>5*Math.round(price/25)
export const fine=(price:number)=>5*Math.round(price*8/500)

// Reservation mirrors reserve_quote. A pending buy backs the cash requirement
// but only settled stock can be delivered.
export function needs(s:Market,t:Lot,orders:Draft[]){
  const order=orders.find(o=>o.good===t.good)
  const owned=s.stock[t.good-1]-(order?.side==='sell'?order.qty:0)
  const missing=Math.max(0,t.qty-owned)
  const buying=order?.side==='buy'?order.qty*order.price_limit:0
  const cover=Math.max(0,missing*5*Math.round(s.prices[t.good-1]*6/25)-buying)
  return {owned,missing,cover,order}
}

export function estimate(s:Market,t:Lot,orders:Draft[],ledger:Ledger,payment:number){
  const i=t.good-1,price=s.prices[i]
  const {owned,missing,order}=needs(s,t,orders)
  const buy=order?.side==='buy'?order:null
  const pending=buy?.qty??0
  const short=Math.max(0,missing-pending)
  const fallback=owned>0&&ledger.stock[i]!==s.stock[i]
  const average=owned>0&&!fallback?ledger.basis[i]/s.stock[i]:price
  const orderValue=pending*(buy?.price_limit??0)
  const gapValue=short*price
  const fees=fee(orderValue)+fee(gapValue)
  // If the order buys extra units, only the delivered share of the blended
  // basis is an expense for this contract. Remaining units stay in stock.
  const units=owned+pending+short
  const cost=Math.round(100*t.qty*(owned*average+orderValue+gapValue+fees)/units)/100
  const profit=Math.round(100*(payment-cost))/100
  return {cost,profit,short,pending,fees,fallback,average,orderValue,gapValue,
    belowMarket:!!buy&&buy.price_limit<price,breakEven:5*Math.ceil(cost/5)}
}
