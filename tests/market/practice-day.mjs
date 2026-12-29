import assert from 'node:assert/strict'
import {lessons,practiceTrade} from '../../src/practiceDay.ts'

assert.equal(lessons.buy.quote,20)
assert.equal(lessons.sell.quote,lessons.buy.close)
assert.equal(lessons.drop.quote,lessons.buy.close)
const cases=[
  // lesson, limit, cash at limit for the lot, cash after close, stock, realised profit
  ['buy',20,40,2000,0,null],
  ['buy',25,50,1950,2,null],
  ['buy',30,60,1950,2,null],
  ['sell',30,60,2020,0,20],
  ['sell',35,70,2020,0,20],
  ['sell',40,80,1950,2,null],
  ['drop',15,30,1990,0,-10],
  ['drop',20,40,1990,0,-10],
  ['drop',25,50,1950,2,null]
]
assert.deepEqual(Object.entries(lessons).flatMap(([name,round])=>round.limits.map(limit=>[name,limit])),
  cases.map(([name,limit])=>[name,limit]))
for(const [name,limit,atLimit,cash,stock,profit] of cases){
  const start=name==='buy'?2000:1950
  assert.deepEqual(practiceTrade(name,limit),{
    start,cash,stock,atLimit,profit,charge:0,filled:cash!==start,net:cash-start
  })
}
// Replaying the alternate ending never changes the next attempt.
assert.equal(practiceTrade('buy',20).start,2000)
assert.equal(practiceTrade('sell',35).profit,20)
console.log('Practice limits, reservations, missed orders, profit, loss and replay passed')
