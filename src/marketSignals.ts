import type {Report} from './marketInfo'

// A verified entry describes the opening quote. It makes no prediction.
export function direction(r:Report){
  if(r.tier!=='credible'&&r.tier!=='unverified')return 0
  return r.direction===1||r.direction===-1?r.direction:0
}

export function comparison([press,supplier]:[Report,Report]){
  const a=direction(press),b=direction(supplier)
  if(a*b<0)return 'Conflicting reports'
  if(!a&&!b)return 'No clear direction'
  if(!a||!b)return 'One forecast'
  return a===1?'Both point up':'Both point down'
}

// Only assess a direction if that day's actual open and close are known.
export function review(r:Report,open?:number,close?:number){
  const d=direction(r)
  if(!d||open==null||close==null)return null
  if(close===open)return 'Price stayed flat'
  return Math.sign(close-open)===d?'Price moved as reported':'Price moved the other way'
}
