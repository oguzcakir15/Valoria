import {goods,money,opening} from './goods.ts'
import type {Close} from './liquidity'
import type {Snapshot} from './events'

export const directions=['Rise','Flat','Fall'] as const
export type Direction=typeof directions[number]
export type Topic={day:number;index:number;price:number}
export type Move=Topic & {close:number}
export type Call=Move & {direction:Direction}
export type Round={
  room:string;day:number;phase:string;endsAt?:number
  ready?:number;count?:number;topic?:Topic;quotes?:number[];history:Pick<Close,'day'|'prices'>[]
}

// A deterministic rotation gives everyone the same question. Never build
// a chat prompt from a selected ticket, a survey or a private order.
export function topic(day:number,prices:number[]):Topic{
  const index=(day-1)%goods.length
  return {day,index,price:prices[index]}
}

export function publicRound(room:string,s:Snapshot):Round{
  const base={room,day:s.day,phase:s.phase}
  if('auction' in s)return {...base,endsAt:s.auction.endsAt,history:[]}
  if('hunt' in s)return {...base,endsAt:s.hunt.endsAt,history:[]}
  const trading=s.phase==='in_game'
  return {...base,topic:trading?topic(s.day,s.prices):undefined,
    quotes:trading?goods.map((_,i)=>s.prices[i]):undefined,
    ready:s.players.filter(p=>p.ready).length,count:s.players.length,
    history:s.history.map(({day,prices})=>({day,prices}))}
}

export function callText(t:Topic,direction:Direction){
  const phrase={Rise:'rise from',Flat:'stay at',Fall:'fall from'}[direction]
  return 'Day '+t.day+' · I think '+goods[t.index].toLowerCase()+' will '+phrase+' '+money(t.price)+'.'
}

// Only annotate an exact template with the actual result. A message is
// conversation, never proof of when someone made a prediction or a score.
export function settledCalls(history:Round['history']){
  const calls=new Map<string,Call>()
  const prices=new Map([opening,...history].map(row=>[row.day,row.prices]))
  for(const row of history){
    const start=prices.get(row.day-1)
    if(!start)continue
    const t=topic(row.day,start)
    const close=row.prices[t.index]
    if(!Number.isFinite(close)||!Number.isFinite(t.price))continue
    for(const direction of directions)calls.set(callText(t,direction),{...t,direction,close})
  }
  return calls
}

export function movement({close,price}:Move):Direction{
  return close===price?'Flat':close>price?'Rise':'Fall'
}

// Compare consecutive closes only. Outside a player's own latest call,
// feature the largest absolute change per unit, with a stable tie break.
export function morningMove(day:number,history:Round['history'],call?:Call):Move|undefined{
  if(day<=1)return
  if(call?.day===day-1)return call
  const start=day===2?opening.prices:history.find(row=>row.day===day-2)?.prices
  const end=history.find(row=>row.day===day-1)?.prices
  if(!start||!end)return
  let index=-1,largest=0
  for(let i=0;i<goods.length;i++){
    const amount=Math.abs(end[i]-start[i])
    if(amount>largest){largest=amount;index=i}
  }
  if(index>=0)return {day:day-1,index,price:start[index],close:end[index]}
}
