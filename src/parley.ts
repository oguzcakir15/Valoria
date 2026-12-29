import {goods,money} from './goods.ts'
import {callText,directions,movement,type Call,type Direction,type Round,type Topic} from './priceCalls.ts'
import {validNickname,type ChatMessage} from './types.ts'

export type Proposal=Topic & {side:'buy'|'sell';replyTo?:string}
export type Debate={index:number;result?:Direction;voices:Map<string,Direction>}

export function proposalText(p:Proposal){
  const address=p.replyTo?'@'+p.replyTo+', ':''
  return 'Day '+p.day+' · '+address+"I'd "+p.side+' '+goods[p.index].toLowerCase()+' at '+money(p.price)+' each.'
}

// Chat is free text. Only offer a shortcut on the exact public wording.
// Address replies to the actual sender, never to a name extracted from a message.
function counter(body:string,day:number,sender:string):Proposal|undefined{
  const match=/^Day (\d+) · (?:@([^,]+), )?I'd (buy|sell) ([a-z]+) at £([0-9,]+) each\.$/.exec(body)
  if(!match||Number(match[1])!==day||!validNickname(sender))return
  const [, ,replyTo,side,good,amount]=match
  const index=goods.findIndex(g=>g.toLowerCase()===good)
  const price=Number(amount.replaceAll(',',''))
  if(index<0||price<5||price>100000||price%5!==0||(replyTo&&!validNickname(replyTo)))return
  if(body!==proposalText({day,index,price,side:side==='buy'?'buy':'sell',replyTo}))return
  return {day,index,price,side:side==='buy'?'sell':'buy',replyTo:sender}
}

// Work only with the loaded room log, oldest first. No saved predictions or scores.
export function conversation(round:Round|null,messages:ChatMessage[],names:Map<string,string>,me:string,settled:Map<string,Call>){
  const replies=new Map<number,Proposal>()
  const debates=new Map<number,Debate>()
  if(!round)return {replies,debates}
  const latest=new Map<string,number>()
  const byDay=new Map<number,Debate & {last:number}>()
  const t=round.topic
  const live=new Map(t?directions.map(d=>[callText(t,d),{...t,direction:d}] as const):[])
  for(const m of messages){
    const sender=names.get(m.sender_id)
    if(!sender||m.room_id!==round.room)continue
    if(t&&m.sender_id!==me){
      const reply=counter(m.body,t.day,sender)
      if(reply){
        const old=latest.get(m.sender_id)
        if(old!=null)replies.delete(old)
        latest.set(m.sender_id,m.id)
        replies.set(m.id,reply)
      }
    }
    const closed=settled.get(m.body)
    const call=closed??live.get(m.body)
    if(!call)continue
    const group=byDay.get(call.day)??{last:m.id,index:call.index,
      result:closed?movement(closed):undefined,voices:new Map<string,Direction>()}
    group.last=m.id
    group.voices.set(m.sender_id,call.direction)
    byDay.set(call.day,group)
  }
  for(const group of byDay.values())if(group.voices.size>1)debates.set(group.last,group)
  return {replies,debates}
}
