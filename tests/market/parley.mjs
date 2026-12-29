import assert from 'node:assert/strict'
import {conversation,proposalText} from '../../src/parley.ts'
import {callText,publicRound,settledCalls} from '../../src/priceCalls.ts'
import {opening,goods} from '../../src/goods.ts'

const names=new Map([['a','Alice'],['b',"O'Brien"],['c','Çağrı'],['d','D'.repeat(24)]])
const msg=(id,sender_id,body,room_id='inn')=>({id,sender_id,body,room_id})
const sheet={phase:'in_game',day:1,prices:opening.prices,history:[],players:[]}
const round=publicRound('inn',sheet)
const view=(log,state=round,me='a')=>conversation(state,log,names,me,settledCalls(state?.history??[]))
const offer={day:1,index:3,price:105,side:'sell'}
const body=proposalText(offer)
assert.equal(body,"Day 1 · I'd sell silk at £105 each.")
const post=msg(1,'b',body)
const reply=view([post]).replies.get(1)
assert.deepEqual(reply,{...offer,side:'buy',replyTo:"O'Brien"})
const answer=msg(2,'a',proposalText({...reply,price:95}))
assert.equal(answer.body,"Day 1 · @O'Brien, I'd buy silk at £95 each.")
assert.deepEqual([...view([post,answer],round,'b').replies],[[2,{...offer,price:95,replyTo:'Alice'}]])
for(const [index] of goods.entries()){
  for(const side of ['buy','sell'])for(const price of [5,95,1000,100000]){
    const proposal={day:1,side,price,index,replyTo:names.get('d')}
    const text=proposalText(proposal)
    assert.ok(text.length<=500)
    const reply=view([msg(4,'c',text)]).replies.get(4)
    assert.deepEqual(reply,{day:1,index,price,side:side==='buy'?'sell':'buy',replyTo:'Çağrı'})
  }
}
// Only active members' latest matching message can carry a counter button.
// A pasted address never chooses who a reply is addressed to.
const next=msg(3,'b',proposalText({...offer,index:5,replyTo:'Çağrı'}))
const log=[post,answer,next,msg(4,'c',body),msg(5,'b','Thanks!')]
assert.deepEqual([...view(log).replies.keys()],[3,4])
assert.equal(view(log).replies.get(3).replyTo,"O'Brien")
for(const bad of [body+'!',body+'\n',body.replace('silk','gold'),body.replace('sell','send'),
  body.replace('Day 1','Day 01'),body.replace('Day 1','Day 2'),body.replace("I'd","@<img>, I'd"),
  ...['0','-5','1.05','0105','1,05','1000','100,005','104','∞'].map(p=>body.replace('105',p))]){
  assert.equal(view([msg(1,'b',bad)]).replies.size,0,bad)
}
assert.equal(view([msg(1,'b',body,'elsewhere'),msg(2,'a',body),msg(3,'gone',body)]).replies.size,0)
for(const state of [null,{...round,topic:undefined,phase:'auction'},{...round,topic:undefined,phase:'hunt'},
  publicRound('inn',{...sheet,phase:'results'}),publicRound('inn',{...sheet,day:2})]){
  assert.equal(view(log,state).replies.size,0)
}

const predict=(id,user,d)=>msg(id,user,callText(round.topic,d))
const calls=[predict(1,'a','Flat'),predict(2,'a','Rise'),predict(3,'b','Fall'),
  predict(4,'c','Flat'),predict(5,'d','Rise'),msg(6,'a',body),msg(7,'b',callText(round.topic,'Fall')+'!')]
assert.equal(view(calls.slice(0,2)).debates.size,0)
assert.equal(view([calls[0],{...calls[2],room_id:'other'}]).debates.size,0)
const groups=view(calls).debates
assert.equal(groups.size,1)
assert.equal(groups.get(5).result,undefined)
assert.deepEqual([...groups.get(5).voices],[['a','Rise'],['b','Fall'],['c','Flat'],['d','Rise']])
for(const [close,direction] of [[15,'Fall'],[20,'Flat'],[25,'Rise']]){
  const prices=[close,...opening.prices.slice(1)]
  const morning=publicRound('inn',{...sheet,day:2,prices,history:[{day:1,prices}]})
  const both=view([...calls,msg(8,'a',callText(morning.topic,'Rise')),msg(9,'b',callText(morning.topic,'Flat'))],morning)
  assert.equal(both.debates.size,2)
  assert.equal(both.debates.get(5).result,direction)
  assert.equal(both.debates.get(9).result,undefined)
  assert.equal(both.replies.size,0)
}
console.log('Haggling, reply identity, price limits, room and day isolation, rival calls and closes passed')
