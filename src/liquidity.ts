export type Supply='tight'|'normal'|'ample'
export type Close={day:number;prices:number[];volume?:number[];supply?:Supply[]}

// Count only consecutive recorded closes. Missing records break the run.
export function supplyRun(history:Close[],good:number){
  const last=history.at(-1)
  const level=last?.supply?.[good-1]
  if(!last||!level)return null
  let days=1
  for(let i=history.length-2;i>=0;i--){
    if(history[i].day!==last.day-days||history[i].supply?.[good-1]!==level)break
    days++
  }
  return {day:last.day,level,days}
}
export type Side='buy'|'sell'
export type Order={good:number;side:Side;qty:number;price_limit:number}
export type Trade=Order & {day:number;filled:number|null;price:number|null;fee:number|null}

function accepts(order:Order,price:number){
  return order.side==='buy'?price<=order.price_limit:price>=order.price_limit
}

export function outcome(order:Trade){
  if(order.filled===null||order.price===null)return 'pending'
  if(!accepts(order,order.price))return 'limit'
  if(order.filled===order.qty)return 'full'
  return order.filled?'partial':'miss'
}

// The price comparison is historical. Changing the order could itself
// move the clearing price, and eligible merchants share finite volume.
export function recentMarket(history:Close[],orders:Trade[],order:Order){
  const closes=history.slice(-5)
  const i=order.good-1
  const volumes=closes.flatMap(c=>c.volume?.[i]??[])
  const days=new Set(closes.map(c=>c.day))
  let requested=0,filled=0
  for(const t of orders){
    if(t.good!==order.good||t.side!==order.side||t.filled===null||!days.has(t.day))continue
    requested+=t.qty
    filled+=t.filled
  }
  return {
    days:closes.length,
    within:closes.filter(c=>accepts(order,c.prices[i])).length,
    recorded:volumes.length,
    average:volumes.length?volumes.reduce((a,b)=>a+b,0)/volumes.length:null,
    abovePeak:volumes.length>0&&order.qty>Math.max(...volumes),
    requested,filled
  }
}
