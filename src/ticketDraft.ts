import type {Order,Side} from './liquidity'
import type {Tender} from './Contracts'

type Ticket={good:number;side:Side;quantity:string;limit:string;reportDay:number|null}
type Edits={ticket?:Ticket;bid?:string;contracts?:boolean}
const key='valoria:edits:v1'

// The order sheet may have changed in another tab. Only recover an editor
// against the same saved line or the same royal tender and saved quote.
function line(orders:Order[],good:number){
  const order=orders.find(o=>o.good===good)
  return order?[order.side,order.qty,order.price_limit].join(':'):''
}
export function bidKey(t:Tender|undefined,quote:number|null){
  return t?[t.day,t.good,t.qty,t.cap,t.due,quote].join(':'):null
}

export function readEdits(scope:string,day:number,orders:Order[],offer:string|null):Edits{
  try{
    const r=JSON.parse(sessionStorage.getItem(key)??'null')
    if(r?.scope!==scope||r.day!==day)return {}
    const edits:Edits={}
    const t=r.ticket
    if(t&&Number.isInteger(t.good)&&t.good>=1&&t.good<=6&&
      (t.side==='buy'||t.side==='sell')&&typeof t.quantity==='string'&&/^\d{0,4}$/.test(t.quantity)&&
      typeof t.limit==='string'&&/^\d{0,6}$/.test(t.limit)&&
      (t.reportDay===null||(day>1&&t.reportDay===day-1))&&r.line===line(orders,t.good)){
      edits.ticket={good:t.good,side:t.side,quantity:t.quantity,limit:t.limit,reportDay:t.reportDay}
    }
    if(offer!==null&&r.offer===offer&&typeof r.bid==='string'&&/^\d{0,9}$/.test(r.bid)){
      edits.bid=r.bid
      edits.contracts=!edits.ticket||r.contracts===true
    }
    return edits
  }catch{return {}}
}

export function clearEdits(){
  try{sessionStorage.removeItem(key)}catch{/* Private browsing may disable storage. */}
}

// This tab owns just one active match. Never store a pending action or a
// confirmation here. Blank fields are valid intermediate typing states.
export function saveEdits(scope:string,day:number,orders:Order[],offer:string|null,edits:Edits){
  if(!edits.ticket&&edits.bid===undefined){clearEdits();return}
  try{
    sessionStorage.setItem(key,JSON.stringify({scope,day,...edits,
      line:edits.ticket?line(orders,edits.ticket.good):undefined,offer:edits.bid!==undefined?offer:undefined}))
  }catch{clearEdits()}
}
