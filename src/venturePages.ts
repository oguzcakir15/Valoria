import {companies,type BusinessBook} from './businessModel.ts'
import {money,goods} from './goods.ts'
import {deposit,needs,type Draft} from './contractPlan.ts'
import {minimumQuote} from './trading.ts'

type Lot={good:number;qty:number;due:number;cap:number;status:string}
type Plan={
  day:number;stock:number[];prices:number[];business:BusinessBook
}

// A saved reservation takes precedence. Otherwise show an example linked
// to a saved trade or existing stock. The Trading Post follows all markets.
export function charterPage(s:Plan,days:number,orders:Draft[],chosen:number|null,available:number){
  const book=s.business
  const full=book.holdings.length>=3
  const good=orders.at(-1)?.good??(s.stock.findIndex(qty=>qty>0)+1)
  const id=chosen??(full?book.holdings[0]:good?Math.min(good,4):book.holdings[0]??1)
  const name=companies[id-1],cost=book.costs[id-1]
  const market=id===4?'All markets affect income.':goods[id-1]+' prices affect income.'
  const title=name+' · '+money(cost)
  if(full)return {id,title:'3 of 3 businesses',note:'Your portfolio is full. Check income and closing value.',action:'View holdings'}
  const note=s.day===days?'A new purchase earns no income on the last day.':
    !chosen&&cost>available?money(cost-available)+' short. Compare the other businesses or adjust your orders.':
    market+' From tomorrow, base income is '+money(book.base[id-1])+' a day.'
  return {id,title,note,action:chosen?'Review reservation':'Inspect '+name}
}

export function crownPage(s:Plan,lot:Lot|undefined,orders:Draft[],quote:number|null,available:number){
  if(!lot)return {title:'No open bids',note:'Bid for the whole lot when a decree appears. Only the winner must deliver.'}
  const {missing,order,cover}=needs(s,lot,orders)
  const pending=order?.side==='buy'?order.qty:0
  const active=lot.status==='active'
  const deadline=lot.due===s.day?'Due today':'Due Day '+lot.due
  const title=lot.qty+' '+goods[lot.good-1]+' · '+deadline
  const short=cover+deposit(minimumQuote(lot.cap))-available
  const status=active?'':quote!=null?'Saved bid '+money(quote)+'. ':
    short>0?money(short)+' short of the minimum reserve. ':'Bid up to '+money(lot.cap)+' for the lot. '
  const supply=!missing?(active?'Stock ready. The Crown collects automatically.':'Stock ready after planned sales.'):
    pending>=missing?'You need '+missing+' from your order. It may not fill.':
    pending?pending+' ordered. If filled, you need '+(missing-pending)+' more.':
    order?.side==='sell'?'Your sale leaves you '+missing+' short.':
    missing+' still needed'+(active?'.':' if you win.')
  return {title,note:status+supply,action:active?'Check delivery':quote!=null?'Review bid':'View decree'}
}

// A buyer can qualify on price and still receive only part of the order.
// Warn while there is a second trading day left, without blocking End Day.
export function deliveryWarning(s:Plan,lot:Lot|undefined,orders:Draft[]){
  if(!lot||lot.status!=='active'||lot.due<s.day||lot.due>s.day+1)return
  const {missing,order}=needs(s,lot,orders)
  if(!missing)return
  const pending=order?.side==='buy'?order.qty:0
  const short=missing-pending
  const gap=short+' '+goods[lot.good-1]+' short'+(pending?' even if your order fills':'')
  if(lot.due===s.day){
    return (short>0?'Due today · '+gap+'.':'Delivery today depends on your buy order filling.')+
      ' The evening auction is too late.'
  }
  if(short>0)return 'Due tomorrow · '+gap+'. Waiting leaves one chance to buy, and stock may run out.'
}
