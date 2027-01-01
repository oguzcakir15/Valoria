import assert from 'node:assert/strict'
import {firstClose,limitHint} from '../../src/firstTurn.ts'

assert.equal(limitHint('buy',40),'Buy at £40 or less')
assert.equal(limitHint('sell',100000),'Sell at £100,000 or more')
for(const price of [0,4,25.5,31,100005,NaN])assert.equal(limitHint('buy',price),'Use £5 steps')

const buy={day:1,good:2,side:'buy',qty:6,price_limit:100,filled:6,price:100,fee:5}
const sell={...buy,side:'sell',good:1}
const waiting={...buy,filled:null,price:null,fee:null}
assert.equal(firstClose([waiting]),undefined)
assert.equal(firstClose([sell,{...waiting,filled:0}]),undefined)
assert.match(firstClose([]).note,/skipped trading/)
assert.deepEqual(firstClose([{...waiting,day:2}]),firstClose([]))
const bought=firstClose([buy,{...sell,day:2}])
assert.equal(bought.item,1)
assert.equal(bought.title,'Order filled')
assert.match(bought.note,/Bought 6 Wood for £605 after fees/)
assert.equal(firstClose([{...buy,good:1}]).item,0)
const sold=firstClose([sell])
assert.equal(sold.item,undefined)
assert.match(sold.note,/Sold 6 Wheat for £595 after fees/)
const partial=firstClose([{...buy,filled:2,fee:0}])
assert.equal(partial.title,'Partly filled')
assert.match(partial.note,/2 of 6 Wood for £200.*expired/)
assert.equal(partial.item,1)
const miss=firstClose([{...buy,filled:0,fee:0}])
assert.equal(miss.title,'No units traded')
assert.equal(miss.item,undefined)
for(const order of [buy,sell]){
  const result=firstClose([{...order,filled:0,fee:0,price:order===buy?105:95}])
  assert.equal(result.item,undefined)
  assert.equal(result.title,'Outside your limit')
  assert.match(result.note,order===buy?/£105, above your maximum of £100.*cash/:/£95, below your minimum of £100.*goods/)
}
assert.match(firstClose([buy,sell]).note,/12 of 12 units traded/)
const mixed=firstClose([buy,{...sell,filled:1,fee:0}])
assert.match(mixed.note,/7 of 12 units traded.*expired/)
assert.equal(mixed.item,undefined)
console.log('PASS first trade guidance, private receipts, fees, limits, partial, mixed and pending orders')
