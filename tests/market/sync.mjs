import assert from 'node:assert/strict'
import {readChatDraft,saveChatDraft} from '../../src/chatDraft.ts'
import {eventClock,queueReads,watchPage} from '../../src/sync.ts'

let available=true,calls=0,active=0
const releases=[]
const read=queueReads(async()=>{
  calls++
  assert.equal(++active,1)
  await new Promise(resolve=>releases.push(resolve))
  active--
},()=>available)
const first=read()
for(let i=0;i<1000;i++)void read()
assert.equal(calls,1)
releases.shift()()
await new Promise(resolve=>setImmediate(resolve))
assert.equal(calls,2)
// Hide the page while waiting. Leave queued reads for a new wake on return.
void read()
available=false
releases.shift()()
await first
await read()
assert.equal(calls,2)
available=true
const next=read()
assert.equal(calls,3)
releases.shift()()
await next
assert.equal(calls,3)
assert.equal(active,0)
let failed=true
const reconnect=queueReads(async()=>{
  if(failed){failed=false;throw Error('offline')}
  calls++
},()=>true)
await assert.rejects(reconnect(),/offline/)
await reconnect()
assert.equal(calls,4)
console.log('Read coalescing, background suspension, resume and error recovery passed.')

assert.deepEqual(eventClock(30000,0,100,false),{endsAt:30050,pause:1300})
assert.deepEqual(eventClock(180000,200,500,true),{endsAt:180350,pause:3000})
assert.deepEqual(eventClock(150,200,600,true),{endsAt:600,pause:150})
assert.deepEqual(eventClock(900,200,800,false),{endsAt:1400,pause:650})
console.log('Auction and hunt deadlines, near-expiry refreshes and late snapshots passed.')

// A frozen request may settle after the new one starts. Its finally block
// must not release the replacement queue or start the old trailing refresh.
const held=[]
const frozen=queueReads(signal=>new Promise(resolve=>held.push({signal,resolve})),()=>true)
const stale=frozen()
void frozen()
frozen.cancel()
assert.ok(held[0].signal.aborted)
const fresh=frozen()
assert.equal(held.length,2)
held[0].resolve()
await stale
void frozen()
assert.equal(held.length,2)
held[1].resolve()
await new Promise(resolve=>setImmediate(resolve))
assert.equal(held.length,3)
held[2].resolve()
await fresh
assert.equal(held.length,3)

const timers=new Map()
let sequence=0,wakes=0,pauses=0
globalThis.window=Object.assign(new EventTarget(),{
  setTimeout(fn){timers.set(++sequence,fn);return sequence},
  clearTimeout(id){timers.delete(id)}
})
globalThis.document=Object.assign(new EventTarget(),{hidden:false})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
const flush=()=>{for(const fn of timers.values())fn();timers.clear()}
const emit=(name,persisted=false)=>window.dispatchEvent(Object.assign(new Event(name),{persisted}))
const visibility=hidden=>{document.hidden=hidden;document.dispatchEvent(new Event('visibilitychange'))}
const stop=watchPage(()=>wakes++,()=>pauses++)
emit('pageshow')
flush()
assert.equal(wakes,0)
emit('focus')
visibility(true)
emit('pagehide',true)
visibility(false)
flush()
assert.deepEqual([wakes,pauses],[0,1])
emit('pageshow',true)
emit('online')
for(let i=0;i<20;i++)emit('focus')
assert.equal(timers.size,1)
flush()
assert.deepEqual([wakes,pauses],[1,1])
navigator.onLine=false
emit('offline')
emit('focus')
flush()
assert.deepEqual([wakes,pauses],[1,2])
navigator.onLine=true
emit('online')
flush()
assert.equal(wakes,2)
emit('focus')
stop()
emit('focus')
visibility(true)
flush()
assert.deepEqual([wakes,pauses],[2,2])
console.log('Suspended requests, page cache, offline recovery, focus bursts and cleanup passed.')

const items=new Map()
globalThis.sessionStorage={
  getItem:key=>items.get(key)??null,
  setItem:(key,value)=>items.set(key,value),
  removeItem:key=>items.delete(key)
}
const nonce='00000000-0000-4000-8000-000000000001'
const pending={body:'hello',nonce}
const empty={text:'',pending:null}
saveChatDraft('room','guest',' hello ',pending)
assert.deepEqual(readChatDraft('room','guest'),{text:' hello ',pending})
assert.deepEqual(readChatDraft('room','visitor'),empty)
assert.deepEqual(readChatDraft('elsewhere','guest'),empty)
saveChatDraft('room','guest','edited',pending)
assert.deepEqual(readChatDraft('room','guest'),{text:'edited',pending:null})
saveChatDraft('room','guest','',null)
assert.equal(items.size,0)
globalThis.sessionStorage=null
saveChatDraft('room','guest','hello',pending)
assert.deepEqual(readChatDraft('room','guest'),empty)
console.log('Draft isolation, matching send IDs, clearing and unavailable storage passed.')
