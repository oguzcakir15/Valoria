import assert from 'node:assert/strict'
import {timings,waits,exposure,summarize} from './sourcing.mjs'

assert.deepEqual(timings.map(t=>waits(t,'Crown')),[false,true,false,true])
for(const style of ['News','Business','Mixed']){
  assert.deepEqual(timings.map(t=>waits(t,style)),[false,false,true,true])
}
assert.deepEqual([1,2,3].map(n=>waits('selective','Crown',{day:8,due:8+n})),[false,true,true])
assert.equal(waits(undefined,'Crown'),false)

// Losing stock joins the general inventory. Of eight units, four came from
// a lost bid. One sale and one later delivery each remove two mixed units.
const sheet={
  orders:[
    {day:1,side:'buy',good:1,filled:4,price:125,fee:5},
    {day:2,side:'sell',good:1,filled:2,price:110,fee:0},
    {day:3,side:'buy',good:2,filled:2,price:50,fee:0}
  ],
  auctions:[{day:1,good:1,quantity:4,mine:true}],
  contracts:[
    {day:1,good:1,quote:600,mine:false,status:'delivered',due:2,qty:4},
    {day:2,good:2,quote:125,mine:true,status:'delivered',due:3,qty:2},
    {day:4,good:1,quote:300,mine:true,status:'delivered',due:5,qty:2}
  ],stock:[4,0]
}
assert.deepEqual(exposure(sheet,5,()=>false,[500,0]),{losing:1,bought:4,spent:505,held:252.5,recovered:250})
assert.throws(()=>exposure(sheet,5,()=>true,[500,0]),/Deferred merchant/)
// Delayed sourcing, a losing bid with no purchase, and no residual stock.
const late={...sheet,orders:sheet.orders.slice(1),stock:[0,0]}
assert.deepEqual(exposure(late,5,()=>true,[0,0]),{losing:1,bought:0,spent:0,held:0,recovered:0})
assert.throws(()=>exposure({...late,stock:[1,0]},5,()=>true,[0,0]),assert.AssertionError)
console.log('Sourcing schedules, fees, resale, delivery, liquidation and inventory checks passed.')

const trial={days:30,scores:[{style:'Crown',win:1,score:2200,exposure:exposure(sheet,5,()=>false,[500,0])}],
  tenders:[{bids:2,day:1,due:2,status:'defaulted',net:-20},
           {bids:1,day:4,due:6,status:'delivered',net:100},
           {bids:0,day:7,due:10,status:'unawarded',net:0}]}
const stats=summarize([trial])
assert.equal(stats.awards,2)
assert.equal(stats.defaults,1)
assert.equal(stats.meanNet,40)
assert.deepEqual(stats.deadlines.map(x=>[x.awards,x.defaults]),[[1,1],[1,0],[0,0]])
assert.equal(stats.held,253)
assert.equal(stats.recovered,250)
assert.equal(summarize([{...trial,tenders:[]}]).meanNet,null)
console.log('Award counts, deadlines and net profits passed.')
