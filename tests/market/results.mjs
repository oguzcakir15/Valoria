// Run with node --experimental-strip-types tests/market/results.mjs
import assert from 'node:assert/strict'
import {settlement,liveMargin,podium,performanceOf,recent,remember} from '../../src/finish.ts'

const match={phase:'results',abandoned:false,players:[
  {name:'A',score:1500},{name:'B',score:2200},{name:'C',score:2200},{name:'D',score:2000}
]}
assert.deepEqual(podium(match).map(p=>[p.name,p.rank]),[['B',1],['C',1],['D',3],['A',4]])
assert.equal(match.players[0].name,'A')
assert.deepEqual(podium({...match,abandoned:true}),[])
assert.deepEqual(podium({...match,phase:'in_game'}),[])
assert.deepEqual(podium({...match,players:[{score:null}]}),[])
const totals=performanceOf({
  orders:[
    {qty:8,filled:5,price:120,fee:5,side:'buy'},
    {qty:4,filled:1,price:140,fee:0,side:'sell'},
    {qty:3,filled:0,price:85,fee:0,side:'buy'},
    {qty:4,filled:null,side:'sell'}
  ],
  auctions:[{mine:true,price:65},{mine:false,price:150}],
  contracts:[{mine:true,status:'delivered',payment:220},{mine:true,status:'defaulted',bond:100,fine:40},
    {mine:false,status:'delivered',payment:600}],
  business:{log:[{income:[10,0,0,30],paid:15,cost:560},{income:[10,0,0,25],paid:0,cost:0}]},
  intel:{surveys:[{}],campaigns:[{outcome:'exposed',fine:25},{outcome:'published',fine:0}]},
  treasure:{award:30}
})
assert.deepEqual(totals,{requested:15,filled:6,buys:600,sales:140,fees:5,lots:1,spent:65,income:75,invested:560,maintenance:15,
  won:2,delivered:1,payment:220,penalties:140,intelligence:70,prize:30})
const storage=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}})
const finish={id:'0',days:10,score:2000,rank:1,shared:true}
for(let i=0;i<32;i++)remember('player',{...finish,id:String(i)})
remember('player',{...finish,id:'20'})
assert.equal(recent('player').length,30)
assert.equal(recent('player')[0].id,'31')
assert.equal(recent('player').at(-1).id,'2')
assert.deepEqual(recent('other'),[])
delete globalThis.localStorage
assert.deepEqual(remember('player',finish),[])
console.log('Ranks, ties, abandoned games, partial fills, private receipts, record isolation and deduplication passed.')

const standings=(own,...others)=>({phase:'in_game',abandoned:false,
  players:[...others.map(wealth=>({wealth,mine:false})),{wealth:own,mine:true}]})
assert.deepEqual(liveMargin(standings(2300,2100,2250)),{margin:50,next:null})
assert.deepEqual(liveMargin(standings(2300,2300,2100)),{margin:0,next:null})
assert.deepEqual(liveMargin(standings(2000,2300,2300)),{margin:-300,next:null})
assert.deepEqual(liveMargin(standings(2000,2300,2010,2000)),{margin:-300,next:10})
assert.equal(liveMargin(standings(2000)),null)
assert.equal(liveMargin({...standings(2000,2300),phase:'results'}),null)
assert.equal(liveMargin({...standings(2000,2300),abandoned:true}),null)
console.log('Live margins, ties, next positions and ended games passed.')

const ledger={cash:1100,business:{value:425,debt:45},guild:{bonus:0},crownDebt:10,stock:[1,0,3]}
assert.deepEqual(settlement(ledger,1620,null),{stock:150,adjustment:0})
assert.deepEqual(settlement({...ledger,stock:[0,0,0]},1470,null),{stock:0,adjustment:0})
assert.deepEqual(settlement({...ledger,guild:{bonus:80},business:{value:0,debt:0},crownDebt:0},1330,null),{stock:150,adjustment:0})
const debt={...ledger,business:{value:0,debt:1200}}
assert.deepEqual(settlement(debt,0,null),{stock:null,adjustment:0})
assert.deepEqual(settlement(debt,0,90),{stock:90,adjustment:20})
console.log('Private settlement totals, delayed receipts and zero floor passed.')
