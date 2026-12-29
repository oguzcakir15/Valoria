import assert from 'node:assert/strict'
import {mapDay} from '../../src/mapDay.ts'

const fair={day:7,ample:4,tight:2}
const yesterday={day:6,event:null,outlook:'mixed',fair}
const today={day:7,event:null,outlook:'good',fair}
const closes=[{day:6,prices:[20,40,80,100,60,150]}]
const issues=[yesterday,today]
const scene=mapDay(7,issues,closes)
assert.deepEqual(scene,{outlook:'good',fair,notice:{day:7,title:'Fair today',detail:'Silk in · Wood out'}})
assert.equal(mapDay(6,issues,[]).notice.title,'Fair tomorrow')
assert.equal(mapDay(8,issues,closes).fair,undefined)
assert.equal(mapDay(7,[{...today,fair:{...fair,day:9}}],closes).fair,undefined)
for(const wrong of [{tight:4},{ample:7},{tight:0},{ample:2.5}]){
  assert.equal(mapDay(7,[{...today,fair:{...fair,...wrong}}],closes).fair,undefined)
}
for(const [outlook,label] of [['poor','Poor'],['good','Favourable'],['mixed','Mixed']]){
  const plain={...today,fair:undefined,outlook}
  const visible=mapDay(7,[plain],[])
  assert.equal(visible.outlook,outlook)
  assert.equal(visible.notice.detail,label)
  assert.deepEqual(mapDay(7,[{...plain,event:4,reports:[{direction:1}],weather:0.05,intel:{},orders:[{}]}],[]),visible)
}
assert.deepEqual(mapDay(7,[],[]),{outlook:null,fair:undefined,notice:undefined})
assert.equal(mapDay(7,[{day:7}],[]).notice.title,'The Herald')
const titles=['Wheat frost','Logging halted','Flooded mines','Silk delayed','Spice raid','Royal order',
  'Wheat harvest','Timber arrives','New iron seam','Silk supply','Spice fleet','Jewel sale']
for(let i=0;i<12;i++){
  const good=1+i%6
  const event=i<6?good:-good
  const last={...yesterday,event}
  const archive=mapDay(7,[today,last],closes)
  assert.equal(archive.notice.good,good)
  assert.equal(archive.notice.title,titles[i])
  assert.equal(archive.notice.day,6)
  assert.deepEqual(archive.fair,fair)
  assert.equal(archive.outlook,'good')
  assert.deepEqual(mapDay(7,[today,last],[]),scene)
  assert.deepEqual(mapDay(7,[{...today,event},yesterday],closes),scene)
  assert.deepEqual(mapDay(7,[today,{...last,day:5}],[{day:5},...closes]),scene)
}
for(const event of [0,7,-7,1.3,null])assert.deepEqual(mapDay(7,[today,{...yesterday,event}],closes),scene)
console.log('Map forecasts, fair arrivals, 12 closed events, archive dates and unpublished information passed')
