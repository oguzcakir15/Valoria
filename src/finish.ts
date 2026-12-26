import type {Sheet} from './Market'

export type RecordEntry={id:string;days:number;score:number;rank:number;shared:boolean}
const key=(guest:string)=>'valoria:finishes:'+guest

export function recent(guest:string):RecordEntry[]{
  try{
    const rows=JSON.parse(localStorage.getItem(key(guest))??'[]')
    return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&Number.isInteger(r.score)&&
      [10,15,30].includes(r.days)&&Number.isInteger(r.rank)&&r.rank>=1&&r.rank<=4).slice(0,30):[]
  }catch{return []}
}

export function remember(guest:string,record:RecordEntry){
  const list=recent(guest)
  if(list.some(r=>r.id===record.id))return list
  const next=[record,...list].slice(0,30)
  try{localStorage.setItem(key(guest),JSON.stringify(next));return next}catch{return []}
}

export function podium(s:Sheet){
  if(s.abandoned||s.phase!=='results'||s.players.some(p=>p.score==null))return []
  const players=[...s.players].sort((a,b)=>b.score!-a.score!)
  return players.map(p=>({...p,score:p.score!,rank:1+players.findIndex(x=>x.score===p.score)}))
}

export function performanceOf(s:Sheet){
  const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
  const trades=s.orders.filter(o=>o.filled!==null)
  const lots=s.auctions.filter(a=>a.mine)
  const contracts=s.contracts.filter(t=>t.mine)
  const delivered=contracts.filter(t=>t.status==='delivered')
  const defaults=contracts.filter(t=>t.status==='defaulted')
  return {
    requested:sum(trades.map(o=>o.qty)),filled:sum(trades.map(o=>o.filled!)),
    buys:sum(trades.filter(o=>o.side==='buy').map(o=>o.filled!*o.price!)),
    sales:sum(trades.filter(o=>o.side==='sell').map(o=>o.filled!*o.price!)),
    fees:sum(trades.map(o=>o.fee??0)),lots:lots.length,spent:sum(lots.map(a=>a.price)),
    income:sum(s.business.log.map(day=>sum(day.income))),invested:sum(s.business.log.map(day=>day.cost)),
    maintenance:sum(s.business.log.map(day=>day.paid)),
    won:contracts.length,delivered:delivered.length,payment:sum(delivered.map(t=>t.payment!)),
    penalties:sum(defaults.map(t=>(t.bond??0)+t.fine)),
    intelligence:s.intel.surveys.length*15+sum(s.intel.campaigns.filter(c=>c.outcome).map(c=>15+c.fine)),
    prize:s.treasure?.award??0
  }
}

// Compare with the strongest other seat, using only public wealth estimates.
export function liveMargin(s:Pick<Sheet,'phase'|'abandoned'|'players'>){
  if(s.phase!=='in_game'||s.abandoned)return null
  const self=s.players.find(p=>p.mine)
  const rivals=s.players.filter(p=>!p.mine).map(p=>p.wealth)
  if(!self||!rivals.length)return null
  const margin=self.wealth-Math.max(...rivals)
  const above=rivals.filter(value=>value>self.wealth)
  const next=above.length?Math.min(...above)-self.wealth:null
  return {margin,next:next===-margin?null:next}
}

// Scores include the final stock sale. Until the independent receipt arrives,
// recover it from the settled totals only when the zero floor is unambiguous.
export function settlement(s:Sheet,score:number,receipt:number|null){
  const base=s.cash+s.business.value+(s.guild?.bonus??0)-s.business.debt-s.crownDebt
  const inferred=score-base
  const stock=receipt??(s.stock.every(n=>n===0)?0:score>0&&inferred>=0?inferred:null)
  return {stock,adjustment:stock===null?0:score-base-stock}
}
