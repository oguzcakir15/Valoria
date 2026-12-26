import assert from 'node:assert/strict'
import {auditContracts,contractPrice,deliveryCosts} from './competition.mjs'

assert.equal(contractPrice('solo','Business',0,1,0),null)
assert.equal(contractPrice('solo','Crown',0,1,0),100)
assert.equal(contractPrice('full','News',0,1,0),100)
for(let seat=0;seat<4;seat++){
  const rates=[1,2,3,4].map(day=>contractPrice('discount','Mixed',3,day,seat))
  assert.deepEqual(rates.sort((a,b)=>a-b),[85,90,95,100])
}

// Four purchases cost £505 with fees. The auction adds one £95 unit, so
// selling one unit leaves four at £120 each. The due-day buy precedes delivery.
const merchant={
  orders:[
    {day:1,good:1,side:'buy',filled:4,price:125,fee:5},
    {day:2,good:1,side:'sell',filled:1,price:155,fee:0},
    {day:3,good:1,side:'buy',filled:2,price:60,fee:0}
  ],
  auctions:[
    {day:1,mine:true,good:1,quantity:1,price:95},
    {day:3,mine:true,good:1,quantity:2,price:250}
  ],
  contracts:[
    {day:1,due:3,good:1,qty:3,status:'delivered',quote:400,payment:400,winner:'Crown',mine:true},
    {day:4,due:5,good:2,qty:3,status:'defaulted',quote:250,payment:250,winner:'Crown',mine:true,bond:50,fine:20,paid:5},
    {day:6,due:7,good:2,qty:4,status:'unawarded',quote:null,payment:null,winner:null,mine:false}
  ],
  stock:[5,0,0,0,0,0]
}
const other={orders:[],auctions:[],stock:[0,0,0,0,0,0],
  contracts:merchant.contracts.map(t=>({...t,mine:false,quote:t.day===1?450:null}))}
assert.equal(deliveryCosts(merchant,7).get(1),300)
const audit=()=>auditContracts(merchant,[merchant,other],7)
assert.deepEqual(audit().map(t=>[t.bids,t.net]),[[2,100],[1,-70],[0,0]])
other.contracts[0].quote=395
assert.throws(audit,assert.AssertionError)
console.log('Bid rotation, stock cost, delivery timing, outstanding fines and award checks passed.')
