// node --experimental-strip-types tests/market/balance.mjs (Node 22.6+)
import assert from 'node:assert/strict'
import {fee,maxUnits,minimumQuote,limitComparison} from '../../src/trading.ts'
import {purchaseGain} from '../../src/businessModel.ts'

import {playTime,huntNight} from '../../src/campaign.ts'

for(const [days,night,minutes] of [[10,5,'~14–24 min'],[15,8,'~20–35 min'],[30,15,'~36–66 min']]){
  assert.equal(huntNight[days],night)
  assert.equal(playTime(days),minutes)
}

let cases=0,belowCost=0
for(let price=5;price<=500;price+=5){
  for(const [tier,rate] of [[1,142],[2,158],[3,180],[2,152],[3,160]]){
    for(let qty=tier*2;qty<=tier*2+(tier===3?3:2);qty++){
      const value=price*qty
      const cap=5*Math.floor((value*rate+1250)/500)
      const floor=minimumQuote(cap)
      assert.ok(floor*2>=cap && (floor-5)*2<cap && floor<=cap)
      assert.ok(5*Math.round(floor/25)>0)
      if(floor>value)belowCost++
      cases++
    }
  }
}
console.log(cases,'royal lots with positive minimum deposits.',belowCost,'minimum quotes exceed benchmark value.')

let comparisons=0
for(const [days,prices] of [[10,[370,560,835,1115]],[15,[400,600,900,1200]],[30,[560,840,1260,1680]]]){
  const portfolios=[[],...prices.map(p=>[p]),...prices.flatMap(p=>prices.map(q=>[p,q]))]
  for(let day=1;day<=days;day++)for(const owned of portfolios)for(const [i,cost] of prices.entries()){
    const base=[10,15,25,30][i]
    function finish(assets){
      const total=assets.reduce((s,p)=>s+p,0)
      let cash=-total
      for(let d=day+1;d<=days;d++){
        if(assets.length>owned.length)cash+=base
        if(days===30&&d%5===0)for(const p of assets)
          cash-=5*Math.floor((p*[0,150,225,300][assets.length]+25000)/50000)
      }
      return cash+5*Math.floor((85*total+250)/500)
    }
    const delta=purchaseGain(owned,cost,base,day,days)
    assert.equal(delta,finish([...owned,cost])-finish(owned))
    if(day===days)assert.ok(delta<0)
    comparisons++
  }
}
console.log(comparisons,'purchase estimates match day-by-day cash flows.')
for(const price of [5,25,100,100000])for(const cash of [0,490,500,1980,2000,50000])
for(const cover of [0,100,500])for(const side of ['buy','sell']){
  const fits=n=>side==='buy'?Math.max(price*n,cover)+fee(price*n)<=cash:cover+price*Math.max(0,n-3)<=cash
  const limit=side==='buy'?1000:8
  let expected=0
  for(let n=1;n<=limit;n++)if(fits(n))expected=n
  assert.equal(maxUnits(limit,fits),expected)
}
console.log('Maximum quantities match exhaustive search including fees and supply cover.')

// Use the actual net cash flows on either side of each rounding boundary.
let limitCases=0
for(const side of ['buy','sell'])for(const qty of [1,5,10,19,20,100,1000]){
  const cash=p=>(side==='buy'?-1:1)*qty*p-5*Math.round(qty*p/1000)
  for(const quote of [5,20,25,50,100,150,500,100000])for(const limit of [5,20,25,50,100,150,500,100000]){
    const qualifies=side==='buy'?quote<=limit:quote>=limit
    const expected=quote===limit?null:qualifies?{cost:cash(quote)-cash(limit)}:{move:Math.abs(quote-limit)}
    assert.deepEqual(limitComparison(side,qty,limit,quote),expected)
    limitCases++
  }
}
console.log(limitCases,'limit comparisons match full cash flows and tick changes.')
