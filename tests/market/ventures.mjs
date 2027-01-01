import assert from 'node:assert/strict'
import {charterPage,crownPage,deliveryWarning} from '../../src/venturePages.ts'

const s={day:1,prices:[20,40,80,100,60,150],stock:[0,0,0,0,0,0],
  business:{costs:[370,520,850,1000],base:[10,15,25,30],holdings:[]}}
const wood={good:2,side:'buy',qty:2,price_limit:40}
const lot={good:2,qty:5,due:3,cap:325,status:'open'}
const before=structuredClone([s,wood,lot])
for(let good=1;good<=6;good++){
  const linked=charterPage(s,10,[wood,{...wood,good}],null,1400)
  assert.equal(linked.id,Math.min(good,4))
}
assert.equal(charterPage({...s,stock:[0,2,0,0,0,0]},10,[],null,1200).id,2)
assert.equal(charterPage({...s,stock:[0,0,0,3,0,0]},10,[],null,1200).id,4)
assert.equal(charterPage(s,10,[wood],3,50).id,3)
assert.match(charterPage(s,10,[wood],null,500).note,/£20 short/)
assert.match(charterPage(s,10,[wood],2,500).note,/£15/)
assert.match(charterPage({...s,day:10},10,[wood],null,500).note,/no income/)
assert.match(charterPage({...s,business:{...s.business,holdings:[1,1,2]}},10,[],null,550).note,/full/)

const job=(orders,stock=0,available=2000,quote=null,current=lot)=>
  crownPage({...s,stock:[0,stock,0,0,0,0]},current,orders,quote,available)
assert.equal(crownPage(s,undefined,[],null,0).action,undefined)
assert.match(job([wood]).note,/2 ordered.*3 more/)
assert.match(job([wood],3).note,/may not fill/)
assert.match(job([wood],5).note,/Stock ready/)
assert.match(job([{...wood,side:'sell'}],5).note,/2 short/)
assert.match(job([{...wood,good:1}]).note,/5 still needed/)
// Minimum permitted quote £165 has a £35 deposit. Supply reserve is
// 5 × £50 less the existing £80 buy commitment. Available cash is net.
assert.match(job([wood],0,204).note,/£1 short/)
assert.match(job([wood],0,205).note,/Bid up to £325/)
assert.match(job([wood],0,0,300).note,/Saved bid £300/)
const urgent=job([wood],0,0,null,{...lot,status:'active',due:1})
assert.match(urgent.title,/Due today/)
assert.equal(urgent.action,'Check delivery')
assert.doesNotMatch(urgent.note,/reserve|bid|win/)
const due={...lot,status:'active'}
assert.equal(deliveryWarning(s,due,[]),undefined)
assert.equal(deliveryWarning({...s,day:2},lot,[]),undefined)
assert.match(deliveryWarning({...s,day:2},due,[wood]),/Due tomorrow.*3 Wood short even if/)
assert.equal(deliveryWarning({...s,day:2},due,[{...wood,qty:5}]),undefined)
assert.match(deliveryWarning({...s,day:3},due,[{...wood,qty:5}]),/depends on your buy order/)
assert.match(deliveryWarning({...s,day:3},due,[]),/5 Wood short.*auction is too late/)
assert.equal(deliveryWarning({...s,day:3,stock:[0,5,0,0,0,0]},due,[]),undefined)
assert.deepEqual([s,wood,lot],before)
console.log('PASS venture previews, business limits, deposits, pending orders, delivery timing and read-only inputs')
