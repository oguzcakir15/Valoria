import assert from 'node:assert/strict'
import {queueReads} from '../../src/sync.ts'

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
