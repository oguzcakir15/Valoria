export const minimumQuote=(cap:number)=>5*Math.ceil(cap/10)
export const fee=(value:number)=>5*Math.floor((value+500)/1000)

// More units can replace supply cover up to the outstanding amount. Cash
// required never decreases, even where matching purchases offset that cover.
export function maxUnits(limit:number,fits:(qty:number)=>boolean){
  let low=0,high=Math.min(1000,Math.max(0,limit))
  while(low<high){
    const mid=Math.ceil((low+high)/2)
    if(fits(mid))low=mid
    else high=mid-1
  }
  return low
}

// Lowest £5 limit covering the cost of this whole lot after one sale fee.
// A £5 tick adds at least as much gross value as any increase in fees.
export function breakEvenSale(qty:number,cost:number){
  if(!Number.isInteger(qty)||qty<1||qty>1000||!Number.isFinite(cost)||cost<0)return null
  const covers=(tick:number)=>{
    const gross=tick*5*qty
    // Weighted inventory costs can have floating-point residue.
    return gross-fee(gross)>=cost-1e-8
  }
  let lo=1,hi=20000
  if(!covers(hi))return null
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2)
    if(covers(mid))hi=mid
    else lo=mid+1
  }
  return lo*5
}

// Full-fill cash difference relative to the displayed quote, including the
// change in rounded fee. A stricter limit requires a move before it can fill.
export function limitComparison(side:'buy'|'sell',qty:number,limit:number,quote:number){
  const perUnit=side==='buy'?limit-quote:quote-limit
  if(!perUnit)return null
  if(perUnit<0)return {move:-perUnit}
  return {cost:qty*perUnit+fee(qty*limit)-fee(qty*quote)}
}
