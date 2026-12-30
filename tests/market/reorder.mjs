import assert from 'node:assert/strict'
import {replacement,ticketCapacity} from '../../src/reorder.ts'
import {fee} from '../../src/trading.ts'
import {needs} from '../../src/contractPlan.ts'

const market={day:3,phase:'in_game',ready:false,prices:[25,55],history:[{day:1},{day:2}]}
const buy={day:2,good:1,side:'buy',qty:10,price_limit:30,filled:5,price:20,fee:0}
const sell={...buy,side:'sell',good:2,qty:8,price_limit:35,price:40,filled:2}
const desk={orders:[],capacity:o=>ticketCapacity(o,[5,8],undefined,()=>true)}
const plan=(trade,overrides={})=>replacement(trade,market,{...desk,...overrides})
assert.deepEqual(plan(buy).order,{good:1,side:'buy',qty:5,price_limit:25})
assert.deepEqual(plan(sell).order,{good:2,side:'sell',qty:6,price_limit:55})
for(const t of [buy,sell]){
  const worse=t.side==='buy'?35:30
  for(const price of [worse,t.price_limit]){
    const missed=plan({...t,price,filled:0})
    assert.equal(missed.order.qty,t.qty)
    assert.equal(missed.order.price_limit,market.prices[t.good-1])
    assert.equal(missed.order.side,t.side)
  }
  for(const changed of [{day:0},{day:1},{day:3},{filled:t.qty},{filled:null},{price:null},{filled:1.5},{filled:-1},{qty:1001}]){
    assert.equal(plan({...t,...changed}),null)
  }
  for(const changed of [{history:[]},{history:[{day:1}]},{ready:true},{phase:'results'},{prices:[]},{prices:[0,100005]},{prices:[31,52]}]){
    assert.equal(replacement(t,{...market,...changed},desk),null)
  }
  const noRead=()=>assert.fail('A conflict must not replace the current ticket')
  for(const editing of [1,2])assert.equal(plan(t,{editing,capacity:noRead}).kind,'editing')
  const order={good:t.good,price_limit:70,side:'sell',qty:4}
  assert.equal(plan(t,{orders:[order],capacity:noRead}).kind,'saved')
  assert.equal(plan(t,{orders:[3,4,5,6].map(good=>({...order,good})),capacity:noRead}).kind,'full')
}
const held={good:2,qty:3}
const cap=(stock,canPay)=>o=>ticketCapacity(o,stock,held,canPay)
const limited=plan(sell,{capacity:cap([0,6],()=>true)})
assert.equal(limited.remaining,6)
assert.equal(limited.order.qty,3)
assert.equal(limited.stockBound,true)
assert.deepEqual(plan(sell,{capacity:cap([0,2],()=>true)}),{kind:'unavailable',stockBound:true})
assert.deepEqual(plan(buy,{capacity:cap([0,6],()=>false)}),{kind:'unavailable',stockBound:false})
assert.equal(plan(sell,{capacity:cap([0,6],o=>o.qty<=1)}).stockBound,false)
assert.equal(plan({...buy,qty:1,filled:0}).order.qty,1)

// Compare maximums against all quantities around fee steps and Crown cover.
const quote={good:1,qty:12}
const stock=[1,6]
let cases=0
for(const price_limit of [5,20,25,55,155,1000])for(const side of ['buy','sell']){
  const order={good:1,side,qty:1,price_limit}
  for(const budget of [0,20,250,300,499,500,504,505,999,1000,2000,1_000_000]){
    for(const bid of [true,false]){
      const fits=o=>{
        const purchase=side==='buy'?o.qty*price_limit:0
        const held=bid?needs({...market,stock},quote,[o]).cover:0
        return purchase+fee(purchase)+held<=budget
      }
      let expected=0
      for(let qty=1;qty<=(side==='buy'?1000:stock[0]);qty++)if(fits({...order,qty}))expected=qty
      assert.equal(ticketCapacity(order,stock,undefined,fits).max,expected)
      cases++
    }
  }
}
console.log('Replacements, protected drafts, archives and '+cases+' cash, fee and contract limits passed')
