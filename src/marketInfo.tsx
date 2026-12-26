import type {Supply} from './liquidity'
import {ArrowUpRight,ArrowDownRight,Minus} from 'lucide-react'

export const goods=['Wheat','Wood','Iron','Silk','Spices','Gems']
export const money=(n:number)=>'£'+n.toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2})
export const opening={day:0,prices:[20,40,80,100,60,150]}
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
export type Edition={day:number;outlook:'poor'|'mixed'|'good'|null;event:number|null;reports:[Report,Report][]}
const tight=['Frost damages the wheat fields','A gale blocks the logging road','Floodwater closes the northern pits','The silk caravan is delayed','Pirates intercept a spice ship','The court orders a new collection of jewels']
const ample=['A bumper harvest fills the granaries','Timber rafts arrive ahead of schedule','A new iron seam opens','Weavers release their winter stock','A spice fleet reaches port','A royal estate sells its collection']
export function headline(e:Edition){
  if(!e.event)return ''
  const i=Math.abs(e.event)-1
  return 'Day '+e.day+' · '+goods[i]+' — '+(e.event>0?tight:ample)[i]+'. '+(e.event>0?'Upward':'Downward')+' pressure.'
}
