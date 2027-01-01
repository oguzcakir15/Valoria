import assert from 'node:assert/strict'
import {bidKey,clearEdits,readEdits,saveEdits} from '../../src/ticketDraft.ts'

const items=new Map()
globalThis.sessionStorage={
  getItem:k=>items.get(k)??null,
  setItem:(k,v)=>items.set(k,v),
  removeItem:k=>items.delete(k)
}
const scope='room:guest:0123'
const orders=[{good:3,side:'buy',qty:2,price_limit:80}]
const ticket={good:3,side:'sell',quantity:'',limit:'100000',reportDay:2}
const tender={day:3,good:1,qty:8,due:5,cap:325}
const offer=bidKey(tender,285)
const both={ticket,bid:'265',contracts:false}
const save=e=>saveEdits(scope,3,orders,offer,e)
const read=()=>readEdits(scope,3,orders,offer)

save(both)
assert.deepEqual(read(),both)
for(const other of ['room:guest:1234','room:other:0123','another:guest:0123']){
  assert.deepEqual(readEdits(other,3,orders,offer),{})
}
assert.deepEqual(readEdits(scope,4,orders,offer),{})
assert.deepEqual(readEdits(scope,3,[...orders,{good:1,side:'buy',qty:1,price_limit:20}],offer),both)
for(const changes of [{qty:3},{side:'sell'},{price_limit:75},null]){
  const latest=changes?[{...orders[0],...changes}]:[]
  assert.deepEqual(readEdits(scope,3,latest,offer),{bid:'265',contracts:true})
}
for(const newer of [null,bidKey(tender,275),bidKey({...tender,qty:5},285),bidKey(tender,null)]){
  assert.deepEqual(readEdits(scope,3,orders,newer),{ticket})
}
assert.equal(bidKey(undefined,285),null)
save({bid:''})
assert.deepEqual(read(),{bid:'',contracts:true})
save({ticket:{...ticket,quantity:'1000',limit:'',reportDay:null}})
assert.equal(read().ticket.limit,'')
console.log('Ticket and bid isolation, interrupted input, report origin and saved line conflicts passed.')

for(const bad of [{quantity:2},{quantity:'10001'},{good:0},{good:7},{good:1.5},
  {side:'skip'},{reportDay:1},{limit:'-5'},{limit:'1000000'},{quantity:'4.1'}]){
  save({...both,ticket:{...ticket,...bad}})
  assert.deepEqual(read(),{bid:'265',contracts:true})
}
for(const bid of [4,'20.5','1234567890','-5',true]){
  save({...both,bid})
  assert.deepEqual(read(),{ticket})
}
const [key]=items.keys()
items.set(key,'not json')
assert.deepEqual(read(),{})
save(both)
save({})
assert.equal(items.size,0)
save(both)
clearEdits()
assert.deepEqual(read(),{})
save(both)
globalThis.sessionStorage.setItem=()=>{throw Error('storage full')}
save({bid:'10'})
assert.deepEqual(read(),{})
globalThis.sessionStorage=null
save(both)
clearEdits()
assert.deepEqual(read(),{})
console.log('Invalid fields, stale records, cleanup and unavailable tab storage passed.')
