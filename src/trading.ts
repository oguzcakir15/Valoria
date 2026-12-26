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
