import {fee,minimumQuote} from './trading.ts'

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
  // With a shortfall every missing unit goes to the Crown. Model a one-tick
  // move on just that purchase, keeping saved orders at their limits.
  const extra=short*5+fee(gapValue+short*5)-fee(gapValue)
  const atRisk=short>0&&profit>=0&&profit<=extra
  return {cost,profit,atRisk,short,pending,fees,fallback,average,orderValue,gapValue,
    belowMarket:!!buy&&buy.price_limit<price,breakEven:5*Math.ceil(cost/5)}
}

// After reserving the missing stock, find the largest permitted quote the
// deposit can support. The £5 deposit steps leave several quotes at each step.
export function bidOptions(cap:number,cost:number,freeForDeposit:number){
  let low=minimumQuote(cap)/5,high=cap/5
  if(deposit(low*5)>freeForDeposit)return []
  while(low<high){
    const mid=Math.ceil((low+high)/2)
    if(deposit(mid*5)<=freeForDeposit)low=mid
    else high=mid-1
  }
  const top=low*5
  const floor=Math.min(top,Math.max(minimumQuote(cap),5*Math.ceil(cost/5)))
  const middle=floor+5*Math.floor((top-floor)/10)
  return [...new Set([top,middle,floor])].map(price=>({
    price,bond:deposit(price),profit:Math.round(100*(price-cost))/100
  }))
}

// Compare delivery with keeping the goods and staying independent. The
// accounting profit in estimate() still uses what the merchant actually paid.
// Use the same blended cost and partial-lot fee allocation for saved buys.
export function bidOutlook(s:Market,t:Lot,orders:Draft[],payment:number,bonus:number){
  const price=s.prices[t.good-1]
  const higher=Math.max(price+5,5*Math.round(price/4))
  const ledger={stock:s.stock,basis:s.stock.map((n,i)=>n*s.prices[i])}
  const {profit,short}=estimate(s,t,orders,ledger,payment)
  const gain=Math.round((profit-bonus)*100)/100
  const increase=short*(higher-price)+fee(short*higher)-fee(short*price)
  return {gain,cushion:Math.round((gain-increase)*100)/100,higher,short}
}

// Evaluate a possible discount using only the current board and this player's
// cash and inventory. Held goods already count in live wealth at today's quote.
// The contract ledger separately reports profit against original purchase cost.
export function bidExample(s:Market,t:Lot&{cap:number},orders:Draft[],funds:number){
  const {missing,cover,order}=needs(s,t,orders)
  if(order||missing>0&&orders.length>=4)return null
  const price=s.prices[t.good-1]
  // Last legal £5 step strictly below 90% of the total Crown budget.
  const quote=5*Math.floor((9*t.cap-1)/50)
  const {gain,cushion,higher}=bidOutlook(s,t,orders,quote,0)
  const cost=t.qty*price+fee(missing*price)
  const purchase=missing*higher+fee(missing*higher)
  if(quote<minimumQuote(t.cap)||quote*100<cost*115||cushion<5)return null
  if(deposit(quote)+Math.max(cover,purchase)>funds)return null
  return {quote,missing,higher,gain,cushion}
}
