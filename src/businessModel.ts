export const companies=['Farm','Sawmill','Mine','Trading Post']
export type BusinessBook={
  costs:number[]; base:number[]; holdings:number[]; pending:number|null
  value:number; debt:number; levy:number
  log:{day:number;bought:number|null;cost:number;income:number[];due:number;paid:number;debt:number;crown_paid:number}[]
}
export const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
export const closingValue=(cost:number)=>5*Math.round(cost*17/100)

// Round per business, including the higher rate on existing holdings.
export function maintenance(costs:number[],days:number){
  return days===30?sum(costs.map(cost=>5*Math.round(cost*3*(costs.length+1)/2000))):0
}
export function purchaseGain(costs:number[],cost:number,base:number,day:number,days:number){
  const mornings=days-day
  const levies=Math.floor(days/5)-Math.floor(day/5)
  const extraCharge=maintenance([...costs,cost],days)-maintenance(costs,days)
  return base*mornings-cost+closingValue(sum(costs)+cost)-closingValue(sum(costs))-levies*extraCharge
}
