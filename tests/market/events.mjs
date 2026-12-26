import assert from 'node:assert/strict'
import {marketNotice as notice} from '../../src/events.ts'

const day={phase:'in_game',day:3,revision:1,ready:false,contracts:[],auctions:[],orders:[]}
const locked={...day,ready:true,revision:2}
const sale={phase:'auction',day:3,revision:3,auction:{price:50,players:[{mine:true,leading:false}]}}
const leading={...sale,revision:4,auction:{price:55,players:[{mine:true,leading:true}]}}
const outbid={...sale,revision:5,auction:{...sale.auction,price:60}}
const hunt={phase:'hunt',day:3,revision:6,hunt:{turn:0,stage:1,status:'playing'}}
const clue={...hunt,revision:7,hunt:{turn:1,stage:2,status:'playing'}}
const found={...hunt,revision:8,hunt:{turn:2,stage:2,status:'found'}}
const tomorrow={...day,day:4,revision:9,orders:[{day:3,filled:2},{day:3,filled:0}]}
const end={...tomorrow,revision:10,phase:'results',players:[{mine:true,score:500},{score:500}]}

for(const state of [day,locked,sale,leading,outbid,hunt,clue,found,tomorrow,end]){
  assert.equal(notice(null,state),null)
  assert.equal(notice(state,structuredClone(state)),null)
}
assert.equal(notice(locked,day),null)
assert.equal(notice(day,locked).sound,'gavel')
assert.ok(notice(locked,sale).timed)
assert.equal(notice(sale,leading).sound,'coins')
assert.match(notice(leading,outbid).text,/Outbid.*£60/)
assert.equal(notice(leading,{...outbid,auction:{players:[{mine:true,passed:true}]}}),null)
assert.ok(notice(outbid,hunt).timed)
assert.equal(notice(hunt,clue).text,'Clue unlocked')
assert.equal(notice(clue,found).sound,'coins')
assert.match(notice(found,tomorrow).text,/Day 4 · 1 order/)
assert.match(notice(locked,{...tomorrow,contracts:[{status:'active',mine:true,due:4}]}).text,/due today/)
assert.match(notice(sale,{...tomorrow,auctions:[{day:3,mine:true}]}).text,/Auction won/)
assert.match(notice(found,{...tomorrow,treasure:{day:3,award:75}}).text,/£75/)
assert.equal(notice(tomorrow,end).sound,'coins')
assert.equal(notice(tomorrow,{...end,players:[{mine:true,score:400},{score:500}]}).sound,'bell')
assert.match(notice(tomorrow,{...end,abandoned:true}).text,/without a winner/)
console.log('Market and timer notification checks passed')
