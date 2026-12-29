import assert from 'node:assert/strict'
import {topic,directions,callText,publicRound,settledCalls,morningMove,movement} from '../../src/priceCalls.ts'
import {opening} from '../../src/goods.ts'

const first={day:1,prices:[25,40,65,100,55,150],supply:['tight']}
const second={day:2,prices:[20,40,75,115,45,145]}
const third={day:3,prices:[20,40,60,115,45,145]}
const history=[first,second,third]
const snapshot={phase:'in_game',day:4,prices:third.prices,history,
  players:[{name:'One',ready:true},{name:'Two',ready:false}],
  orders:[{good:5,price_limit:255}],cash:900,stock:[1,2,3,4,5,6],intel:{surveys:[{}]}}
const round=publicRound('a',snapshot)
assert.deepEqual(round,{room:'a',phase:'in_game',day:4,ready:1,count:2,
  quotes:third.prices,history:history.map(({day,prices})=>({day,prices})),topic:{day:4,index:3,price:115}})
assert.deepEqual(publicRound('a',{...snapshot,cash:0,orders:[],intel:{},stock:[]}),round)
assert.equal(publicRound('a',{...snapshot,phase:'results'}).topic,undefined)
assert.equal(publicRound('a',{...snapshot,phase:'results'}).quotes,undefined)
assert.deepEqual(publicRound('a',{...snapshot,prices:[...third.prices,12345]}).quotes,third.prices)
for(const phase of ['auction','hunt']){
  assert.deepEqual(publicRound('a',{day:3,phase,[phase]:{endsAt:999,offers:[{}],clues:[{}]}}),
    {room:'a',day:3,phase,endsAt:999,history:[]})
}
const known=settledCalls(history)
assert.equal(known.size,9)
for(const [i,before] of [opening,first,second].entries()){
  for(const direction of directions){
    const t=topic(i+1,before.prices)
    const text=callText(t,direction)
    assert.equal(known.get(text).direction,direction)
    assert.equal(movement(known.get(text)),directions[i])
    assert.equal(known.get(text+'!'),undefined)
  }
}
assert.equal(known.has(callText(round.topic,'Rise')),false)
assert.equal(settledCalls([second]).size,0)
assert.equal(settledCalls([first,third]).size,3)
assert.equal(morningMove(1,[]),undefined)
assert.equal(morningMove(3,[second]),undefined)
assert.equal(morningMove(2,[opening]),undefined)
assert.equal(morningMove(2,[{...opening,day:1}]),undefined)
assert.deepEqual(morningMove(2,history),{day:1,index:2,price:80,close:65})
const mine=known.get(callText(topic(1,opening.prices),'Rise'))
assert.equal(morningMove(2,history,mine),mine)
assert.equal(morningMove(3,history,mine).index,3)
for(let day=1;day<=30;day++)assert.equal(topic(day,opening.prices).index,(day-1)%6)
console.log('Public price calls, private data isolation, daily rotation, old matches and closing moves passed')
