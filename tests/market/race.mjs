import assert from 'node:assert/strict'
import {podium} from '../../src/finish.ts'
import {recordGain,racePosition,readRace,recordRace,replayDays,saveRace,winningMargin} from '../../src/race.ts'

const players=(amounts,seat=0)=>amounts.map((wealth,i)=>({
  name:'ABCD'[i],mine:i===seat,score:null,wealth,away:10,ready:true,secret:'private'
}))
const sheet=(day,values=[1910,2000,1920,2000])=>({
  day,players:players(values),phase:'in_game',abandoned:false,orders:[{good:1}],stock:[1],cash:1000
})
const end=amounts=>podium({phase:'results',players:players(amounts).map(p=>({...p,score:p.wealth}))})
assert.deepEqual(racePosition(players([2050,2025,2000])),{line:'You lead B by £25',rank:1})
assert.equal(racePosition(players([2050,2000,2000])).line,'You lead by £50')
assert.deepEqual(racePosition(players([2020,2020])),{line:'You share the lead',rank:1})
assert.equal(racePosition(players([1920,1990,1930])).line,'£70 behind B')
assert.deepEqual(racePosition(sheet(10).players),{line:'£90 behind the leaders',rank:4})
assert.equal(racePosition(players([2000])),null)
assert.equal(racePosition(players([2000,2010],-1)),null)
assert.equal(winningMargin(end([2000,0,2010,2000])),'Won by £10')
assert.equal(winningMargin(end([2000,2000,1950])),'2 share first place')
assert.equal(winningMargin(end([0,0,0])),'All merchants tied')
assert.equal(winningMargin([]),'')

for(const days of [10,15,30]){
  let rows=[]
  for(let i=1;i<=days;i++)rows=recordRace(rows,sheet(i),days)
  assert.deepEqual(rows.map(r=>r.day),[days-2,days-1,days])
  assert.deepEqual(rows[0].board[0],{name:'A',wealth:1910})
  assert.equal(recordRace(rows,sheet(days),days),rows)
  for(const change of [{day:days-1},{day:days+1},{phase:'results'},{phase:'hunt'},{phase:'auction'},{abandoned:true}]){
    assert.equal(recordRace(rows,{...sheet(days,[0,5]),...change},days),rows)
  }
  const updated=recordRace(rows,sheet(days,[2000,1910,1990,2000]),days)
  assert.equal(updated.length,3)
  assert.equal(updated[2].board[0].wealth,2000)
  assert.equal(rows[2].board[0].wealth,1910)
  const final=end([2030,1910,1980,2000])
  const replay=replayDays(updated,final)
  assert.deepEqual(replay.map(r=>r.players.find(p=>p.mine).rank),[4,4,1])
  assert.deepEqual(replay[2].players.map(p=>p.rank),[1,1,3,4])
  assert.equal(replay[0].players.find(p=>p.mine).score,1910)
  assert.equal(final[0].score,2030)
  assert.deepEqual(replayDays(updated,[]),[])
  assert.deepEqual(replayDays(updated,final.slice(1)),[])
  assert.deepEqual(replayDays(updated,final.map(p=>({...p,name:p.name+'x'}))),[])
}

const storage=new Map()
Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
  setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)
}})
const rows=recordRace([],sheet(10),10)
saveRace('player','room',10,rows)
assert.deepEqual(readRace('player','room',10),rows)
assert.deepEqual(readRace('guest','room',10),[])
assert.deepEqual(readRace('player','rematch',10),[])
assert.deepEqual(readRace('player','room',30),[])
const [key]=storage.keys()
assert.doesNotMatch(storage.get(key),/secret|mine|away|ready|score|orders|stock|cash/)
for(const bad of [[rows[0],rows[0]],null,[{day:7,board:players([10,20])}],[{day:10,board:players([0,null])}],
  [{day:10,board:players([1,2]).map(x=>({...x,name:'same'}))}],[{}]]){
  storage.set(key,JSON.stringify({rows:bad,days:10,room:'room'}))
  assert.deepEqual(readRace('player','room',10),[])
}
storage.set(key,'{broken')
assert.deepEqual(readRace('player','room',10),[])
delete globalThis.sessionStorage
assert.doesNotThrow(()=>saveRace('player','room',10,rows))
assert.deepEqual(readRace('player','room',10),[])
const records=[{id:'a',days:30,score:3000},{id:'b',days:10,score:2200},{id:'c',days:10,score:2100},{id:'d',days:10,score:2190}]
assert.equal(recordGain(records,'b',10),10)
assert.equal(recordGain(records,'a',30),null)
assert.equal(recordGain(records,'c',10),null)
assert.equal(recordGain([...records,{id:'e',days:10,score:2200}],'b',10),null)
assert.equal(recordGain([...records,{id:'e',days:10,score:2510}],'b',10),null)
assert.equal(recordGain([],'b',10),null)
console.log('Personal records, last three days, margins, ties, replay, public fields and room isolation passed.')
