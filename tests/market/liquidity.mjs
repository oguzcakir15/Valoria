import assert from 'node:assert/strict'
import {recentMarket,outcome} from '../../src/liquidity.ts'

const buy={good:2,side:'buy',price_limit:40,qty:11}
const sell={...buy,side:'sell'}
const order={...buy,price:40,day:5,filled:3,fee:0}
const history=[30,45,35,40,45,50].map((price,i)=>({
  day:i+1,prices:[20,price],volume:i===1?undefined:[15,i===0?99:(i-2)*3]
}))
const orders=[order,{...order,day:6,filled:0},{...order,day:1},{...order,good:1},
  {...order,day:4,filled:null,price:null},{...order,side:'sell',day:3,filled:11}]
assert.deepEqual(recentMarket(history,orders,buy),{
  days:5,within:2,recorded:4,average:4.5,abovePeak:true,requested:22,filled:3
})
assert.deepEqual(recentMarket(history,orders,{...sell,qty:9}),{
  days:5,within:4,recorded:4,average:4.5,abovePeak:false,requested:11,filled:11
})
assert.equal(recentMarket([],orders,buy).days,0)
assert.equal(recentMarket([history[1]],orders,buy).average,null)
assert.equal(recentMarket([history[2]],orders,buy).average,0)
assert.equal(outcome({...order,filled:null,price:null}),'pending')
for(const side of ['buy','sell']){
  assert.equal(outcome({...order,side,filled:11}),'full')
  assert.equal(outcome({...order,side}),'partial')
  assert.equal(outcome({...order,side,filled:0}),'miss')
  assert.equal(outcome({...order,side,filled:0,price:side==='buy'?45:35}),'limit')
}
console.log('Market volume, price limits, partial fills and old history OK')
