import {opening} from './goods.ts'
import {fee} from './trading.ts'

// Fixed, replayable examples. A sell starts after a successful day-one buy.
// No room, storage, live quotes or clock participate in these calculations.
export const lessons={
  buy:{quote:opening.prices[0],close:25,limits:[20,25,30]},
  sell:{quote:25,close:35,limits:[30,35,40]},
  drop:{quote:25,close:20,limits:[15,20,25]}
} as const
export type Lesson=keyof typeof lessons
export const units=2
export const purse=2000
export const paid=units*lessons.buy.close+fee(units*lessons.buy.close)

export function practiceTrade(lesson:Lesson,limit:number){
  const {close}=lessons[lesson]
  const buy=lesson==='buy'
  const filled=buy?limit>=close:limit<=close
  const gross=units*close
  const charge=filled?fee(gross):0
  const net=filled?(buy?-gross:gross)-charge:0
  const start=buy?purse:purse-paid
  const cash=start+net
  const stock=(buy?0:units)+(filled?(buy?units:-units):0)
  const bound=units*limit
  return {start,cash,stock,charge,net,filled,
    atLimit:buy?bound+fee(bound):bound-fee(bound),
    profit:!buy&&filled?cash-purse:null}
}
