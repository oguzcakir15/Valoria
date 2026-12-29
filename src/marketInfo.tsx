import type {Supply} from './liquidity'
import {ArrowUpRight,ArrowDownRight,Minus} from 'lucide-react'

import {goods,money} from './goods'
export {goods,money,opening} from './goods'
export function SupplyLabel({level}:{level?:Supply}){
  const labels={tight:'Tight supply',normal:'Normal supply',ample:'Ample supply'}
  return level?<span className={'supply-label '+level}>{labels[level]}</span>:null
}

export function Change({value}:{value:number}){
  const Icon=value>0?ArrowUpRight:value<0?ArrowDownRight:Minus
  return <span className={'delta '+(value>0?'gain':value<0?'loss':'')}>
    <Icon aria-hidden size={15}/>{value>0?'+':value<0?'−':''}{money(Math.abs(value))}</span>
}

export type Report={tier:'verified'|'credible'|'unverified'|'none';direction?:number;quote?:number}
export type Fair={day:number;ample:number;tight:number}
export function fairSupply(fair:Fair|undefined,good:number){
  return fair?.ample===good?'ample':fair?.tight===good?'tight':undefined
}
export type Edition={day:number;fair?:Fair;outlook:'poor'|'mixed'|'good'|null;event:number|null;reports:[Report,Report][]}
const tight=['Frost damages the wheat fields','A gale blocks the logging road','Floodwater closes the northern pits','The silk caravan is delayed','Pirates intercept a spice ship','The court orders a new collection of jewels']
const ample=['A bumper harvest fills the granaries','Timber rafts arrive ahead of schedule','A new iron seam opens','Weavers release their winter stock','A spice fleet reaches port','A royal estate sells its collection']
export function headline(e:Edition){
  if(!e.event)return ''
  const i=Math.abs(e.event)-1
  return 'Day '+e.day+' · '+goods[i]+' — '+(e.event>0?tight:ample)[i]+'. '+(e.event>0?'Upward':'Downward')+' pressure.'
}
