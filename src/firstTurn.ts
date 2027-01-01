import {goods,money} from './goods.ts'
import {outcome,type Trade} from './liquidity.ts'

// These prompts explain a limit. They never promise a fill or change a ticket.
export function limitHint(side:'buy'|'sell',limit:number){
  if(!Number.isInteger(limit)||limit<5||limit>100000||limit%5)return 'Use £5 steps'
  return side==='buy'?'Buy at '+money(limit)+' or less':'Sell at '+money(limit)+' or more'
}

export type Receipt={title:string;note:string;item?:number}

// Day 1 orders only, from the player's own settled sheet. A restored draft,
// auction purchase or business payment must never look like an Exchange fill.
export function firstClose(orders:Trade[]):Receipt|undefined{
  const rows=orders.filter(t=>t.day===1)
  if(rows.some(t=>outcome(t)==='pending'))return undefined
  if(!rows.length)return {title:'Your first close',note:'You skipped trading. You can still buy today. Your report lists any other activity.'}
  if(rows.length>1){
    const units=rows.reduce((n,t)=>n+t.filled!,0)
    const requested=rows.reduce((n,t)=>n+t.qty,0)
    return {title:'Your first close',note:units+' of '+requested+' units traded. '+
      (units<requested?'The rest expired. Check each order in your report.':'Your report shows the price and fee for each order.')}
  }
  const row=rows[0],status=outcome(row),buy=row.side==='buy'
  const item=row.good-1,good=goods[item],price=row.price!,count=row.filled!
  if(status==='limit')return {title:'Outside your limit',
    note:good+' closed at '+money(price)+', '+(buy?'above your maximum':'below your minimum')+' of '+money(row.price_limit)+
      '. You kept your '+(buy?'cash.':'goods.')+' Retry from the report.'}
  if(status==='miss')return {title:'No units traded',
    note:'Your '+good+' price qualified, but there weren’t enough units to fill your order. It has expired.'}
  const total=money(price*count+(buy?1:-1)*(row.fee??0))
  const partial=status==='partial'
  const quantity=count+(partial?' of '+row.qty:'')+' '+good
  return {
    title:partial?'Partly filled':'Order filled',
    note:(buy?'Bought ':'Sold ')+quantity+' for '+total+(row.fee?' after fees.':'.')+
      (partial?' The rest expired.':buy?' Your goods count towards your wealth.':' The proceeds are in your cash balance.'),
    item:buy?item:undefined
  }
}
