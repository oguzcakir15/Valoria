import assert from 'node:assert/strict'
import {dispatches} from '../../src/editions.ts'
import {comparison,direction,review} from '../../src/marketSignals.ts'
import {breakEvenSale} from '../../src/trading.ts'

const reports=[
  {tier:'none'},{tier:'verified',quote:20},
  ...['credible','unverified'].flatMap(tier=>[-1,0,1].map(direction=>({tier,direction})))
]
for(const a of reports){
  for(const b of reports){
    const {credible,rumours}=dispatches({reports:[[a,b]]})
    for(const [group,tier] of [[credible,'credible'],[rumours,'unverified']]){
      assert.deepEqual(group.map(x=>x.report),[a,b].filter(x=>x.tier===tier))
      assert.deepEqual(group.map(x=>x.source),['Merchant press','Regional supplier'].filter((_,i)=>[a,b][i].tier===tier))
    }
    const signs=[a.direction,b.direction].filter(Boolean)
    const expected=signs.length===0?'No clear direction':signs.length===1?'One forecast':
      signs[0]!==signs[1]?'Conflicting reports':signs[0]>0?'Both point up':'Both point down'
    assert.equal(comparison([a,b]),expected)
  }
  assert.equal(review(a,undefined,25),null)
  assert.equal(review(a,20,undefined),null)
  for(const close of [15,20,25]){
    const expected=!a.direction?null:close===20?'Price stayed flat':
      close===20+5*a.direction?'Price moved as reported':'Price moved the other way'
    assert.equal(review(a,20,close),expected)
  }
}
assert.equal(direction({tier:'verified',quote:20,direction:1}),0)
assert.equal(direction({tier:'none',direction:-1}),0)

const issue=dispatches({reports:[[reports[0],reports[1]],[reports[2],reports[6]]]})
assert.equal(issue.credible[0].index,1)
assert.equal(issue.rumours[0].index,1)
console.log('Herald source attribution, tiers and commodity indexes passed.')

// Independent exhaustive tick search using the server's rounded £5 fee.
const fee=value=>5*Math.round(value/1000)
let checks=0
for(const units of [1,2,3,4,5,6,9,10,11,19,20,21,25,99,100,101,500,1000]){
  for(let price=5;price<=550;price+=5){
    const value=units*price
    for(const cost of [value,value+fee(value),value-0.1,value+0.1,value*2/3]){
      let limit=5
      while(limit*units-fee(limit*units)<cost)limit+=5
      assert.equal(breakEvenSale(units,cost),limit)
      checks++
    }
  }
}
assert.equal(breakEvenSale(5,495),100)
assert.equal(breakEvenSale(5,500),105)
assert.equal(breakEvenSale(1,99500),100000)
assert.equal(breakEvenSale(1,99501),null)
assert.equal(breakEvenSale(2,50.00000000000001),25)
for(const qty of [0,-1,0.5,1001])assert.equal(breakEvenSale(qty,20),null)
for(const cost of [NaN,Infinity,-1])assert.equal(breakEvenSale(1,cost),null)
console.log('64 report pairs, archive directions and '+checks+' fee and cost cases passed.')
