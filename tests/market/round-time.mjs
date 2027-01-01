import assert from 'node:assert/strict'
import {clockTick,clockFace} from '../../src/roundTime.ts'
import {eventClock} from '../../src/sync.ts'

// Poll delay, a late bid, a background tab waking up and an expired clock.
const first=eventClock(30000,0,200,false)
assert.deepEqual(clockTick(first.endsAt,200),{seconds:30,delay:900})
assert.deepEqual(clockTick(first.endsAt,1100),{seconds:29,delay:1000})
assert.deepEqual(clockTick(first.endsAt,30099.7),{seconds:1,delay:1})
assert.deepEqual(clockTick(first.endsAt,30100),{seconds:0,delay:0})
assert.deepEqual(clockTick(first.endsAt,95000),{seconds:0,delay:0})
const late=eventClock(8000,29000,29200,false)
assert.equal(clockTick(late.endsAt,30100).seconds,7)
assert.equal(clockFace(8,false).urgent,true)
assert.equal(clockFace(9,false).urgent,false)
assert.equal(clockFace(20,true).urgent,true)
assert.equal(clockFace(21,true).urgent,false)
assert.equal(clockFace(180,true).text,'3:00')
assert.equal(clockFace(65,true).text,'1:05')
assert.equal(clockFace(0,true).text,'0:00')
assert.equal(clockFace(7,false).text,'7s')
assert.equal(clockFace(15,false).width,'50%')
assert.equal(clockFace(90,true).width,'50%')
assert.equal(clockFace(33,false).width,'100%')
for(const duration of [30000,180000]){
  for(let now=0;now<duration;now+=37.75){
    const tick=clockTick(duration,now)
    assert.ok(tick.delay>=1&&tick.delay<=1000)
    assert.equal(clockTick(duration,now+tick.delay).seconds,tick.seconds-1)
  }
}
console.log('PASS auction and hunt clocks, urgency, latency, extensions, wake and expiry')
