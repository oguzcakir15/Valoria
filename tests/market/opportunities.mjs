// Run with node --experimental-strip-types tests/market/opportunities.mjs
import assert from 'node:assert/strict'
import {bidExample,bidOutlook,deposit,needs} from '../../src/contractPlan.ts'
import {fee,minimumQuote} from '../../src/trading.ts'
import {guildEstimate} from '../../src/finish.ts'
import {recoveryStats} from './recovery.mjs'

const game={phase:'in_game',guild:{cap:200},business:{holdings:[]},contracts:[],
  prices:[80],stock:[0],orders:[],auctions:[]}
const iron={good:1,qty:4,cap:520}
assert.deepEqual(bidExample(game,iron,[],495),{quote:465,missing:4,higher:100,gain:145,cushion:65})
assert.equal(bidExample(game,iron,[],494),null)
assert.equal(bidExample(game,{...iron,cap:400},[],2000),null)
for(const side of ['buy','sell'])assert.equal(bidExample(game,iron,[{good:1,side,qty:1,price_limit:75}],2000),null)
const full=[2,3,4,5].map(good=>({good,side:'buy',qty:1,price_limit:55}))
assert.equal(bidExample(game,iron,full,2000),null)
assert.equal(bidExample({...game,stock:[4]},iron,full,95).missing,0)

// Owned stock is already worth today's quote. A pending buy uses its
// limit and fee. Only missing units face the higher-price scenario.
const review=(held,orders=[],bonus=100)=>bidOutlook({...game,stock:[held]},iron,orders,465,bonus)
assert.deepEqual(review(0),{gain:45,cushion:-35,higher:100,short:4})
assert.deepEqual(review(4),{gain:45,cushion:45,higher:100,short:0})
assert.deepEqual(review(5,[{good:1,side:'sell',qty:3,price_limit:85}]),
  {gain:45,cushion:5,higher:100,short:2})
assert.deepEqual(review(1,[{good:1,side:'buy',qty:2,price_limit:95}]),
  {gain:15,cushion:-5,higher:100,short:1})
assert.deepEqual(review(2,[{good:1,side:'buy',qty:6,price_limit:100}]),
  {gain:-17.5,cushion:-17.5,higher:100,short:0})
assert.equal(review(4,[],145).gain,0)
assert.equal(review(2,[],150).gain,-5)

let count=0
for(const price of [5,10,20,35,45,75,90,100,155,250,435,525]){
  for(let qty=2;qty<=9;qty++)for(let owned=0;owned<=qty+1;owned++){
    const s={prices:[price],stock:[owned]}
    for(let cap=5;cap<=qty*price*2;cap+=5){
      const t={good:1,qty,cap}
      const quote=5*(Math.ceil(cap*0.9/5)-1)
      const need=Math.max(qty-owned,0)
      const higher=price+Math.max(5,Math.round(price/20)*5)
      const gap=need*higher
      const cost=price*qty+fee(price*need)
      const extra=gap+fee(gap)+Math.min(owned,qty)*price
      const threshold=deposit(quote)+Math.max(gap+fee(gap),needs(s,t,[]).cover)
      const example=bidExample(s,t,[],threshold)
      if(quote<minimumQuote(cap)||quote*100<cost*115||quote<=extra)assert.equal(example,null)
      else{
        assert.deepEqual(example,{missing:need,higher,quote,gain:quote-cost,cushion:quote-extra})
        assert.equal(bidExample(s,t,[],threshold-1),null)
        const bonus=Math.min(200,5*qty)
        assert.deepEqual(bidOutlook(s,t,[],quote,bonus),
          {gain:quote-cost-bonus,cushion:quote-extra-bonus,higher,short:need})
        count++
      }
    }
  }
}
const sale={side:'sell',filled:3,price:120,fee:5}
const purchase={side:'buy',filled:5,price:65,fee:5}
const ledger={...game,stock:[4],orders:[sale,purchase,{...sale,filled:null},{...sale,filled:0}],
  auctions:[{mine:true,price:210},{mine:false,price:900}]}
assert.deepEqual(guildEstimate(ledger),{sales:355,spent:540,stock:320,profit:135,bonus:135})
assert.equal(guildEstimate({...ledger,prices:[110]}).bonus,200)
assert.equal(guildEstimate({...ledger,prices:[20]}).bonus,0)
assert.equal(guildEstimate({...ledger,orders:[]}).bonus,0)
assert.equal(guildEstimate({...ledger,orders:[{...sale,filled:1}],prices:[300]}).bonus,115)
for(const fields of [{guild:null},{phase:'results'},{business:{holdings:[1]}},{contracts:[{mine:true}]}]){
  assert.equal(guildEstimate({...ledger,...fields}),null)
}
const match={days:10,path:Array(10).fill([1500,1600,2200]),tenders:[],scores:[
  {score:2450,win:1},{score:2400,win:0},{score:2000,win:0}]}
assert.equal(recoveryStats(match).behind,700)
match.scores[2]={score:2450,win:0.5}
match.scores[0].win=0.5
assert.equal(recoveryStats(match).behind,0)
assert.equal(recoveryStats(match).gap,0)
console.log(count,'eligible example bids, cash cutoffs, fees, Guild estimates and tied leaders passed')
