// Read the JSON lines from campaigns.mjs seats ... bids. Each seed must
// include a complete rotation. Repeated seats are not independent markets.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const pairs=readFileSync(0,'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line))
const rotations=new Map()
const group=(m,key)=>String(key==='all'?'All':key==='size'?m.seats.length:m[key])
for(const {before:a,after:b} of pairs){
  assert.ok(!a.compareBid&&b.compareBid)
  for(const field of ['seed','limits','days','shift','issued','events','lots'])assert.equal(a[field],b[field])
  assert.deepEqual(a.seats.map(p=>p.style),b.seats.map(p=>p.style))
  for(const m of [a,b]){
    assert.equal(m.seats.reduce((total,p)=>total+p.win,0),1)
    assert.equal(m.seats.reduce((total,p)=>total+p.awards,0),m.delivered+m.failed)
  }
  if(!rotations.has(a.seed))rotations.set(a.seed,[])
  rotations.get(a.seed).push(a)
}
for(const matches of rotations.values()){
  matches.sort((a,b)=>a.shift-b.shift)
  const original=matches[0].seats.map(p=>p.style)
  assert.equal(matches.length,original.length)
  matches.forEach((m,i)=>{
    assert.equal(m.shift,i)
    assert.deepEqual(m.seats.map(p=>p.style),original.slice(i).concat(original.slice(0,i)))
  })
}
function summarize(matches){
  const sum=fn=>matches.reduce((total,m)=>total+fn(m),0)
  const gaps=matches.map(m=>{
    const [first,second]=m.seats.map(p=>p.score).sort((a,b)=>b-a)
    return first-second
  })
  const comeback=key=>sum(m=>m.seats.every((p,i)=>!p.win||m[key][i]<Math.max(...m[key])))
  const players=matches.flatMap(m=>m.seats)
  const wins=seats=>seats.reduce((total,p)=>total+p.win,0)
  const styles={}
  for(const style of new Set(players.map(p=>p.style))){
    const sample=players.filter(p=>p.style===style)
    styles[style]={entries:sample.length,wins:wins(sample),belowOpening:sample.filter(s=>s.score<2000).length}
  }
  return {
    games:matches.length,gap:Math.round(gaps.reduce((a,b)=>a+b,0)/matches.length),
    large:gaps.filter(g=>g>=500).length,half:comeback('half'),late:comeback('late'),
    auctions:sum(m=>m.lots),solo:sum(m=>m.solo),awards:sum(m=>m.delivered+m.failed),
    losses:sum(m=>m.losses),defaults:sum(m=>m.failed),styles,
    seatWins:matches.every(m=>m.seats.length===matches[0].seats.length)?
      matches[0].seats.map((_,i)=>wins(matches.map(m=>m.seats[i]))):undefined
  }
}
for(const key of ['all','limits','days','size']){
  for(const value of new Set(pairs.map(p=>group(p.before,key)))){
    const sample=pairs.filter(p=>group(p.before,key)===value)
    console.log(JSON.stringify({key,value,before:summarize(sample.map(p=>p.before)),after:summarize(sample.map(p=>p.after))}))
  }
}
