export const companies=['Farm','Sawmill','Mine','Trading Post']
export type BusinessBook={
  costs:number[]; base:number[]; holdings:number[]; pending:number|null
  value:number; debt:number; levy:number
  log:{day:number;bought:number|null;cost:number;income:number[];due:number;paid:number;debt:number;crown_paid:number}[]
}
export const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
export const closingValue=(cost:number)=>5*Math.round(cost*17/100)
