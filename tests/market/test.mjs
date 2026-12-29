import {checkFairs} from './fairs.mjs'
import {checkGuild} from './guild.mjs'
import {checkPremium} from './economy.mjs'
import {checkSupply} from './supply.mjs'
import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const q=async(sql,args=[])=> (await db.query(sql,args)).rows[0]?.v
const as=i=>q("select set_config('app.uid',$1,false)",[users[i]])
const users=Array.from({length:6},(_,i)=>'00000000-0000-4000-8000-00000000000'+i)
try{
await db.exec(`create role authenticated; create role anon;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
create schema realtime;create table realtime.messages(id int);
create function realtime.topic() returns text language sql as $$ select 'test' $$;
create publication supabase_realtime;`)
for(let u of users) await q('insert into auth.users values ($1)',[u])
const dir=new URL('../../supabase/migrations/',import.meta.url)
const [a,b,c,businesses,news,gazette,intel,auctions,contracts,hunt,review,replay,liquidity,supply,guild,commissions,whispers,fairs]=fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort().map(n=>fs.readFileSync(new URL(n,dir),'utf8'))
await db.exec(a)
await as(0)
const create=()=>q("select public.valoria_create_room('Aaa',10) v")
const code=id=>q('select code v from public.valoria_rooms where id=$1',[id])
const join=(c,n)=>q('select valoria_join_room($1,$2) v',[c,n])
let old=await create(), legacy=await code(old)
await db.exec(b);await db.exec(b);await db.exec(c);await db.exec(businesses);await db.exec(news)
await db.exec('set role authenticated')
await as(1);assert.equal(await join(legacy,'Second'),old)
await as(0);const room=await create(),pin=await code(room);assert.match(pin,/^[0-9]{4}$/)
console.log('Migration rerun, legacy and numeric rooms OK')
for(let i=1;i<=3;i++){await as(i);assert.equal(await join(pin,'Player'+i),room)}
await as(4);assert.equal(await join(pin,'Fifth'),null)
await assert.rejects(join('AA99','Bad'))
for(let i=0;i<7;i++) assert.equal(await join('999999AAAA','Bad'),null)
await assert.rejects(join(pin,'Bad'),/Too many/)
const market=()=>q('select valoria_market($1) v',[room])
const end=(d,o=[])=>q('select valoria_end_day($1,$2,$3)',[room,d,o===null?null:JSON.stringify(o)])
await assert.rejects(market(),/Not a member/)
await assert.rejects(end(1),/Not a member/)
await assert.rejects(q('select * from valoria_private.orders'))
await as(0);await q('select valoria_start_room($1)',[room])
const originalEdition=(await market()).news[0]
await db.exec('reset role')
await db.exec(gazette);await db.exec(intel)
await db.exec('set role authenticated')
const reset=()=>q('select valoria_end_test_match($1)',[room])
await as(1);await assert.rejects(reset(),/host/)
await as(0);await reset();assert.match(await code(room),/^[0-9]{4}$/)
await q('select valoria_start_room($1)',[room])
assert.deepEqual((await market()).news,[{...originalEdition,outlook:null}])
assert.equal((await market()).cash,2000)
const buy={good:1,qty:10,price_limit:30,side:'buy'}
await assert.rejects(end(1,[{...buy,qty:100,price_limit:20}]),/Insufficient cash/)
await assert.rejects(end(1,[{...buy,side:'sell'}]),/Insufficient inventory/)
await assert.rejects(end(1,[buy,buy]))
await assert.rejects(end(1,[{...buy,price_limit:19}]))
await assert.rejects(end(1,[buy,buy,buy,buy,buy]),/four/)
await end(1,[buy]);assert.equal((await market()).ready,true)
await assert.rejects(reset(),/Trading/);await assert.rejects(end(1,null),/locked/);await assert.rejects(end(1),/locked/)
await as(1);assert.deepEqual((await market()).orders,[])
console.log('Privacy, capacity, rate limits, validation and confirmation OK')
for(let i=1;i<=3;i++){await as(i);await end(1)}
await as(0);let m=await market()
assert.equal(m.history.length,1);assert.deepEqual(m.history[0].prices,m.prices)
assert.equal(m.players.find(p=>p.mine).wealth,m.cash+m.stock[0]*m.prices[0])
assert.equal(m.players[0].cash,undefined)
assert.equal(m.day,2);assert.ok(m.stock[0]>0)
assert.equal(m.cash,2000-m.stock[0]*m.prices[0]-m.orders[0].fee)
await assert.rejects(end(1),/closed/)
for(let d=2;d<=10;d++){
 for(let i=0;i<4;i++){await as(i);await end(d,d===2&&i===0?[{...buy,qty:1,side:'sell',price_limit:5}]:[])}
 await as(0);if(d===2)assert.equal((await market()).stock[0],m.stock[0]-1)
}
m=await market();assert.equal(m.history.length,10);assert.equal(m.phase,'results');assert.equal(m.players.length,4);assert.ok(m.players.every(x=>x.score>0))
await assert.rejects(end(10),/closed/)
console.log('Day settlement, buy, sell, scoring, stale and final lock checks OK')
const game=await create(),n=await code(game)
const pulse=(vote=null)=>q('select valoria_presence($1,$2,1)',[game,vote])
const sheet=()=>q('select valoria_market($1) v',[game])
const age=async(i,secs)=>{
  await db.exec('reset role')
  await q("update valoria_private.presence set seen=clock_timestamp()-make_interval(secs=>$3) where room=$1 and merchant=$2",[game,users[i],secs])
  await db.exec('set role authenticated')
}
for(let i=1;i<=3;i++){await as(i);await join(n,'Guest'+i)}
await as(0);await q('select valoria_start_room($1)',[game])
await as(5);await assert.rejects(pulse(true),/member/)
await as(0);await age(3,580);await assert.rejects(pulse(true),/grace/)
await age(3,610);await pulse(true);await as(1);await pulse(true)
assert.equal((await sheet()).phase,'in_game')
await as(3);await pulse();assert.ok((await sheet()).players.every(p=>!p.vote))
await age(3,610);await age(2,90);await as(0);await assert.rejects(pulse(true),/grace/)
await as(2);await pulse();await as(0);await pulse(true);await pulse(false)
await as(1);await pulse(true);await as(2);await pulse(true)
assert.equal((await sheet()).abandoned,false)
await as(0);await pulse(true);const result=await sheet()
assert.equal(result.abandoned,true);assert.equal(result.phase,'results')
assert.ok(result.players.every(p=>p.score===null))
assert.equal(result.history.length,0)
console.log('History, standings, grace, rejoin, vote withdrawal and unanimous abandonment OK')
await db.exec('reset role')
assert.equal(await q("select valoria_private.levy(array[1],30) v"),10)
assert.equal(await q("select valoria_private.levy(array[1,2],30) v"),35)
assert.equal(await q("select valoria_private.levy(array[1,2,3],30) v"),80)
await db.exec('set role authenticated')
await assert.rejects(q('select * from valoria_private.business_log'))
await assert.rejects(q('select * from valoria_private.news'))
for(const [days,costs] of [[10,[370,560,835,1115]],[15,[400,600,900,1200]],[30,[560,840,1260,1680]]]){
 await as(5)
 const id=await q("select valoria_create_room('Founder',$1) v",[days])
 const invite=await code(id)
 const read=()=>q('select valoria_market($1) v',[id])
 const submit=(day,kind=null,list=[])=>q('select valoria_submit_day($1,$2,$3,$4)',[id,day,JSON.stringify(list),kind])
 await as(2);await join(invite,'Visitor')
 await as(5);await q('select valoria_start_room($1)',[id])
 assert.deepEqual((await read()).business.costs,costs)
 await as(3);await assert.rejects(submit(1,1),/member/)
 await as(5);await assert.rejects(submit(1,0),/Invalid business/)
 await assert.rejects(submit(1,4,[{...buy,qty:40}]),/Insufficient/)
 let cash=2000
 for(let d=1;d<=days;d++){
   const kind=d<=3?1:null
   await as(5)
   if(d===4)await assert.rejects(submit(d,2),/three/)
   await submit(d,kind)
   let a=await read()
   assert.equal(a.news.length,d)
   const edition=a.news[0]
   assert.equal(edition.day,d)
   assert.deepEqual(Object.keys(edition).sort(),['day','event','outlook','reports'])
   assert.equal(edition.event,null)
   assert.ok(['poor','mixed','good'].includes(edition.outlook))
   assert.deepEqual((await read()).news,a.news)
   assert.equal(edition.reports.length,6)
   for(const [i,pair] of edition.reports.entries()){
     assert.equal(pair.length,2)
     for(const report of pair){
       if(report.tier==='verified')assert.equal(report.quote,a.prices[i])
       else if(report.tier!=='none')assert.ok([-1,0,1].includes(report.direction))
     }
   }
   assert.equal(a.cash,cash);assert.equal(a.business.pending,kind)
   assert.equal(a.business.holdings.length,Math.min(d-1,3))
   await assert.rejects(submit(d,1),/locked/)
   await as(2)
   assert.deepEqual((await read()).news,a.news)
   assert.equal((await read()).business.pending,null)
   assert.deepEqual((await read()).business.log,[])
   if(d===days)await submit(d,4)
   else await q("select valoria_end_day($1,$2,'[]')",[id,d])
   await as(5);a=await read()
   assert.equal(a.news.length,Math.min(d+1,days))
   const settled=a.news.find(x=>x.day===d)
   assert.deepEqual({...settled,event:null},edition)
   if(settled.event!==null)assert.ok(Math.abs(settled.event)>=1&&Math.abs(settled.event)<=6)
   assert.ok(a.prices.every(x=>x>=5&&x%5===0))
   const b=a.business
   assert.equal(b.holdings.length,Math.min(d,3))
   assert.equal(b.pending,null)
   if(kind)cash-=costs[0]
   if(d<days){
     const entry=b.log.find(x=>x.day===d+1)
     assert.equal(entry.due,days===30&&(d+1)%5===0?45:0)
     assert.equal(entry.income[0]%5,0)
     cash+=entry.income[0]-entry.paid
   }
   assert.equal(a.cash,cash)
   assert.equal(a.players.find(x=>x.mine).wealth,cash+b.value-b.debt)
   if(d===days){
     assert.equal(b.log.length,days)
     assert.equal(a.players.find(x=>x.mine).score,cash+b.value-b.debt)
     await as(2);const visitor=await read()
     assert.equal(visitor.cash,2000-costs[3])
     assert.equal(visitor.players.find(x=>x.mine).score,visitor.cash+5*Math.round(.85*costs[3]/5))
     assert.deepEqual(visitor.business.log.at(-1).income,[0,0,0,0])
   }
 }
 console.log(days+' days: price, reservation, visibility, duplicates, levy and final valuation OK')
}
// Use reproducible random draws in the disposable database only. No production overrides.
await db.exec('reset role')
await as(5)
const lab=await q("select valoria_create_room('Lab',10) v")
const labCode=await code(lab)
await as(2);await join(labCode,'Scout')
await as(5);await q('select valoria_start_room($1)',[lab])
const labRead=()=>q('select valoria_market($1) v',[lab])
const first=(await labRead()).news
await q('select valoria_end_test_match($1)',[lab])
await q('select valoria_start_room($1)',[lab])
assert.deepEqual((await labRead()).news,first)
const findSeed=async condition=>q(`with draws as materialized (
 select i/2000.0 seed,setseed(i/2000.0),random() roll,random() noise,random() sign
 from generate_series(0,2000) i
) select seed::float8 v from draws where ${condition} limit 1`)
const quiet=await findSeed('roll>=.11 and noise between .48 and .52')
const surprise=await findSeed('roll<.11 and noise>=5.0/6 and sign>=.5')
assert.ok(quiet!=null&&surprise!=null)
async function controlledDay(day,seed){
 await q('update valoria_private.news set trend=array[.08,0,0,0,0,0] where room=$1 and day=$2',[lab,day])
 await as(5);await q("select valoria_end_day($1,$2,'[]')",[lab,day])
 await as(2);await q('select setseed($1)',[seed])
 await q("select valoria_end_day($1,$2,'[]')",[lab,day])
 return labRead()
}
const d1=await controlledDay(1,quiet)
assert.equal(d1.prices[0],20)
assert.equal(d1.news[1].event,null)
const d2=await controlledDay(2,quiet)
assert.equal(d2.prices[0],25)
assert.equal(d2.news[0].event,null)
const d3=await controlledDay(3,surprise)
assert.equal(d3.news[1].event,6)
assert.equal(d3.news[0].event,null)
assert.deepEqual(d3.news[1].reports,d2.news[0].reports)
console.log('Legacy editions, host restart, wheat rounding and surprise timing OK')
// Test all three outcomes from identical rooms by rolling back the last submission.
const survey=(d,k)=>q('select valoria_investigate($1,$2,$3)',[lab,d,k])
const plan=(d,k,biz=null,orders=[])=>q('select valoria_plan_day($1,$2,$3,$4,$5)',[lab,d,JSON.stringify(orders),biz,k])
await db.exec('set role authenticated')
await assert.rejects(q('select * from valoria_private.surveys'))
await assert.rejects(q('select * from valoria_private.campaigns'))
await as(1);await assert.rejects(survey(4,1),/member/)
await assert.rejects(plan(4,1),/member/)
await as(5)
await assert.rejects(survey(3,1),/closed/)
await assert.rejects(survey(4,null),/commodity/)
await assert.rejects(plan(4,7),/commodity/)
await survey(4,2)
const info=await labRead()
assert.equal(info.cash,1985);assert.equal(info.intel.surveys[0].good,2)
assert.ok(['tight','ample','uncertain'].includes(info.intel.surveys[0].supply))
await survey(4,2)
assert.deepEqual((await labRead()).intel,info.intel)
assert.equal((await labRead()).cash,1985)
await assert.rejects(survey(4,1),/four days/)
await assert.rejects(plan(4,3,null,[{...buy,qty:79,price_limit:25}]),/Insufficient/)
assert.equal((await labRead()).intel.campaigns.length,0)
await plan(4,3,1)
await assert.rejects(survey(4,2),/locked/)
assert.equal((await labRead()).intel.campaigns[0].outcome,null)
await as(2)
const rival=await labRead()
assert.equal(rival.players.find(p=>!p.mine).wealth,2000)
assert.deepEqual(rival.intel.surveys,[])
assert.deepEqual(rival.intel.campaigns,[])
const results=new Set()
await db.exec('begin')
for(let i=0;i<120;i++){
 await db.exec('savepoint sample')
 await as(2);await q('select setseed($1)',[i/120])
 await plan(4,null)
 const other=await labRead()
 assert.deepEqual(other.intel.campaigns,[])
 await as(5)
 const settled=await labRead(),act=settled.intel.campaigns[0]
 const exposed=act.outcome==='exposed'
 assert.equal(act.fine,exposed?25:0)
 assert.equal(settled.intel.reputation,exposed?65:100)
 assert.equal(settled.cash,1600-act.fine+settled.business.log.at(-1).income[0])
 assert.deepEqual(other.intel.tips,settled.intel.tips)
 if(act.outcome==='published'){
   const tip=other.intel.tips.find(t=>t.day===5).stories.find(x=>x.good===3)
   assert.deepEqual(Object.keys(tip).sort(),['good','wide'])
 }
 results.add(act.outcome)
 if(results.size===3&&act.outcome==='published')break
 await db.exec('rollback to sample;release sample')
}
await db.exec('commit')
assert.deepEqual(results,new Set(['published','disputed','exposed']))
await as(2)
await q('select setseed($1)',[await findSeed('roll<.78 and sign<.78')])
await survey(5,3)
const report=(await labRead()).intel.surveys[0]
assert.equal(report.flagged,true)
await as(5)
assert.equal((await labRead()).intel.surveys.length,1)
for(let day=5;day<=10;day++){
 await as(5)
 if(day<8)await assert.rejects(survey(day,3),/four days/)
 if(day===8)await survey(day,3)
 await assert.rejects(plan(day,3),day<=8?/five days/:/last two/)
 await plan(day,null)
 await as(2);await plan(day,null)
}
assert.equal((await labRead()).phase,'results')
await assert.rejects(survey(10,4),/closed/)
console.log('Investigations, paid rumours, fines, visibility, detection, cooldowns and final locks OK')

// Upgrade an existing database, then exercise full games with the live auction rules.
await db.exec('reset role')
await db.exec(auctions)
assert.deepEqual((await labRead()).auctions,[])
await db.exec('set role authenticated')
await assert.rejects(q('select * from valoria_private.auctions'))
await assert.rejects(q('select * from valoria_private.offers'))
for(const days of [10,15,30]){
  const founder=6+days
  for(let i=0;i<3;i++){
    const id='00000000-0000-4000-8000-'+String(founder+i).padStart(12,'0')
    users[founder+i]=id
    await db.exec('reset role')
    await q('insert into auth.users values($1)',[id])
    await db.exec('set role authenticated')
  }
  const seat=i=>as(founder+i)
  await seat(0)
  const rid=await q("select valoria_create_room('Seller',$1) v",[days])
  const invite=await code(rid)
  for(let i=1;i<3;i++){await seat(i);await join(invite,'Buyer'+i)}
  await seat(0);await q('select valoria_start_room($1)',[rid])
  const view=()=>q('select valoria_market($1) v',[rid])
  const offer=(d,amount=null)=>q('select valoria_auction($1,$2,$3,$4)',[rid,d,amount===null?'pass':'bid',amount])
  const submit=(d,biz=null,rumour=null)=>q("select valoria_plan_day($1,$2,'[]',$3,$4)",[rid,d,biz,rumour])
  const shiftClock=async seconds=>{
    await db.exec('reset role')
    await q("update valoria_private.auctions set deadline=clock_timestamp()+make_interval(secs=>$2) where room=$1 and not closed",[rid,seconds])
    await db.exec('set role authenticated')
  }
  let closed=0
  for(let day=1;day<=days;day++){
    await seat(0)
    if(day===1)await q('select valoria_investigate($1,1,2)',[rid])
    await submit(day,day===1?1:null,day===1?2:null)
    await seat(1);await submit(day)
    await seat(2)
    // Replay the last submission with fixed seeds to cover specific scenarios.
    // No production lottery overrides, and no changes to the actual function.
    let state
    if(day<=3){
      await db.exec('begin')
      for(let i=0;i<=150;i++){
        await db.exec('savepoint draw')
        await q('select setseed($1)',[i/150])
        await submit(day)
        state=await view()
        if(state.auction&&state.auction.reserve<600)break
        await db.exec('rollback to draw; release draw')
      }
      await db.exec('commit')
      assert.ok(state.auction)
    }else{await submit(day);state=await view()}
    if(state.auction){
      const lot=state.auction,min=lot.reserve
      assert.ok(day<days&&lot.quantity>=3&&lot.quantity<=8)
      assert.ok(min>0&&min%5===0)
      assert.equal(lot.day,day)
      assert.equal(state.news,undefined)
      assert.ok(lot.remaining>0&&lot.remaining<=30000)
      assert.ok(lot.players.every(p=>p.budget===undefined))
      await db.exec('reset role')
      const benchmark=await q('select benchmark[$2] v from valoria_rooms where id=$1',[rid,lot.good])
      assert.ok(min>=5*Math.round(benchmark*lot.quantity*.8/5))
      await db.exec('set role authenticated')
      if(day===1){
        await as(0);await assert.rejects(offer(day,min),/member/)
        await seat(0)
        const personal=(await view()).auction
        assert.ok([0,25].includes(2000-15-15-75-costsForFarm(days)-personal.budget))
        await assert.rejects(offer(day,personal.budget+5),/cash/)
        await assert.rejects(offer(day+1,min),/closed/)
        await assert.rejects(submit(day+1),/auction/)
        await assert.rejects(q("select valoria_investigate($1,2,3)",[rid]),/auction/)
        await assert.rejects(q("select valoria_presence($1,true,2)",[rid]),/auction/)
        await assert.rejects(offer(day,min-5),/minimum/)
        await assert.rejects(offer(day,min+1),/minimum/)
        await offer(day,min)
        await assert.rejects(offer(day,min+5),/leading/)
        await assert.rejects(offer(day),/leading/)
        await seat(2);await offer(day)
        await assert.rejects(offer(day,min+5),/passed/)
        await seat(1)
        assert.deepEqual((await view()).auction.offers,[{amount:min,name:'Seller'}])
        await assert.rejects(offer(day,min),/minimum/)
        await shiftClock(3)
        await offer(day,min+5)
        const active=(await view()).auction
        assert.ok(active.remaining>5500&&active.remaining<=8000)
        assert.equal(active.bids,2)
        await seat(0);await offer(day)
        await seat(1)
        const win=await view()
        assert.equal(win.stock[lot.good-1],lot.quantity)
        assert.equal(win.cash,2000-min-5)
        assert.equal(win.auctions[0].mine,true)
        assert.equal(win.auctions[0].winner,'Buyer1')
        await assert.rejects(offer(day,min+10),/closed/)
        assert.equal((await view()).cash,win.cash)
        await seat(0)
        const owner=await view()
        assert.equal(owner.cash,personal.budget+75+owner.business.log.at(-1).income[0])
        assert.deepEqual(owner.business.holdings,[1])
      }else if(day===2){
        await seat(2);await offer(day,min)
        await shiftClock(-1)
        await seat(1);await offer(day,min+5) // too late, expires without accepting
        await seat(2)
        assert.equal((await view()).cash,2000-min)
        assert.equal((await view()).auctions[0].winner,'Buyer2')
      }else if(day===3){
        await shiftClock(-1)
        const resumed=await view()
        assert.equal(resumed.auctions[0].winner,null)
        assert.equal(resumed.auctions[0].price,0)
      }else{
        for(let i=0;i<3;i++){await seat(i);await offer(day)}
        assert.equal((await view()).auctions[0].winner,null)
      }
      closed++
    }
    const next=await view()
    assert.equal(next.history.length,day)
    assert.equal(next.auctions.length,closed)
    assert.equal(next.day,Math.min(day+1,days))
    if(day===days)assert.equal(next.phase,'results')
  }
  console.log(days+' days: open offers, reserve floor, budgets, outbids, passes, expiry, late extension and settlement OK')
}
function costsForFarm(days){return {10:370,15:400,30:560}[days]}

await db.exec('reset role')
await db.exec(contracts)
await db.exec(review)
await db.exec('set role authenticated')
await assert.rejects(q('select * from valoria_private.quotes'))
await assert.rejects(q('select * from valoria_private.tenders'))
for(const days of [10,15,30]){
  const seat=i=>as(6+days+i)
  const host=users[6+days]
  await seat(0)
  const rid=await q("select valoria_create_room('Courier',$1) v",[days])
  const key=await code(rid);await seat(1);await join(key,'Rival')
  await seat(0);await q('select valoria_start_room($1)',[rid])
  const view=()=>q('select valoria_market($1) v',[rid])
  const lock=(day,price=null,orders=[],biz=null,rumour=null)=>
    q('select valoria_lock_day($1,$2,$3,$4,$5,$6)',[rid,day,JSON.stringify(orders),biz,rumour,price])
  const admin=async(sql,...args)=>{
    await db.exec('reset role')
    try{return await q(sql,[rid,...args])}finally{await db.exec('set role authenticated')}
  }
  const invite=async(day,g,qty,due,cap)=>{
    await admin('delete from valoria_private.tenders where room=$1 and day=$2',day)
    await admin('insert into valoria_private.tenders(room,day,good,qty,due,cap) values($1,$2,$3,$4,$5,$6)',day,g,qty,due,cap)
  }
  const close=async(day,price=null)=>{
    await seat(1)
    if(day===4&&days===30){
      // Draw a real evening auction, then make the lot match the missed delivery.
      await db.exec('begin')
      for(let i=0;i<=150;i++){
        await db.exec('savepoint draw')
        await q('select setseed($1)',[i/150])
        await lock(day,price)
        if((await view()).auction)break
        await db.exec('rollback to draw; release draw')
      }
      await db.exec('commit')
      await admin('update valoria_private.auctions set good=6,quantity=3,reserve=50 where room=$1 and day=4')
      assert.ok((await view()).auction)
    }else await lock(day,price)
    const state=await view()
    if(state.auction){
      assert.equal(state.contracts,undefined)
      await assert.rejects(lock(day+1),/auction/)
      if(day===4&&days===30){
        await seat(0)
        assert.equal((await view()).auction.budget,0)
        await admin('update valoria_private.traders set cash=200 where room=$1 and merchant=$2',host)
        await q("select valoria_auction($1,4,'bid',50)",[rid])
        await seat(1)
        await q("select valoria_auction($1,4,'pass',null)",[rid])
        await seat(0)
        assert.equal((await view()).contracts.find(t=>t.day===3).status,'defaulted')
      }else for(let i=1;i>=0;i--){
        await seat(i)
        await q("select valoria_auction($1,$2,'pass',null)",[rid,day])
      }
    }
    await seat(0);return view()
  }
  const original=(await view()).contracts
  await q('select valoria_end_test_match($1)',[rid])
  await q('select valoria_start_room($1)',[rid])
  assert.deepEqual((await view()).contracts,original)
  await invite(1,1,2,2,100)
  await as(5);await assert.rejects(lock(1,80),/member/)
  await seat(0)
  // Check rounding up on an odd number of ticks and atomic rejection.
  await invite(1,1,2,2,105)
  await assert.rejects(lock(1,50,[buy],null,2),/Quote/)
  assert.equal((await view()).ready,false)
  assert.deepEqual((await view()).orders,[])
  assert.deepEqual((await view()).intel.campaigns,[])
  await db.exec('begin')
  await lock(1,55)
  assert.equal((await view()).contracts[0].quote,55)
  await db.exec('rollback')
  await invite(1,1,2,2,100)
  for(const key of ['good','side','qty','price_limit'])
    await assert.rejects(lock(1,50,[{...buy,[key]:null}]),/null value/)
  for(const amount of [0,-5,5,10,45,77,105])await assert.rejects(lock(1,amount),/Quote/)
  await assert.rejects(lock(1,80,[{good:3,qty:24,side:'buy',price_limit:80}],null,2),/Insufficient cash/)
  assert.equal((await view()).contracts[0].quote,null)
  await lock(1,80)
  assert.equal((await view()).contracts[0].quote,80)
  await assert.rejects(lock(1,75),/locked/)
  await seat(1)
  const hidden=await view()
  assert.equal(hidden.contracts[0].quote,null)
  assert.equal(hidden.contracts[0].payment,null)
  assert.equal(hidden.players.find(p=>!p.mine).wealth,2000)
  let state=await close(1,85)
  assert.equal(state.cash,1985)
  assert.equal(state.players.find(p=>p.mine).wealth,2000)
  assert.equal(state.contracts.at(-1).winner,'Courier')
  assert.equal(state.contracts.at(-1).bond,15)
  const budget=await admin('select valoria_private.bid_budget(r,$2) v from public.valoria_rooms r where id=$1',host)
  assert.equal(budget,1985-75-2*5*Math.round(state.prices[0]*1.2/5))
  await seat(1);assert.equal((await view()).contracts.at(-1).quote,85)
  assert.equal((await view()).cash,2000)
  await seat(0)
  await assert.rejects(lock(1),/closed/)
  await assert.rejects(lock(2,50),/active contract/)
  await lock(2,null,[{...buy,qty:5,price_limit:100}])
  state=await close(2)
  const fill=state.orders[0]
  assert.equal(state.stock[0],fill.filled-2)
  assert.equal(state.cash,2080-fill.price*fill.filled-fill.fee)
  assert.equal(state.contracts.at(-1).status,'delivered')
  await invite(3,6,4,4,1000)
  await lock(3,1000)
  state=await close(3)
  assert.equal(state.contracts.find(t=>t.day===3).bond,200)
  // Simulate a cash-poor merchant with one unit set aside for delivery.
  await admin('update valoria_private.traders set cash=5,stock[6]=1 where room=$1 and merchant=$2',host)
  await assert.rejects(lock(4,null,[{good:6,qty:1,side:'sell',price_limit:5}]),/reserved/)
  if(days===15){
    await admin('update valoria_private.traders set cash=420 where room=$1 and merchant=$2',host)
    await lock(4,null,[],1,1)
  }else await lock(4)
  state=await close(4)
  const missed=state.contracts.find(t=>t.day===3)
  assert.equal(missed.status,'defaulted')
  assert.equal(missed.fine,80);assert.equal(missed.paid,5)
  assert.equal(state.stock[5],days===30?4:1)
  if(days===15){
    assert.deepEqual(state.business.holdings,[1])
    assert.equal(state.intel.campaigns[0].fine,0)
    assert.equal(state.crownDebt,75-state.business.log.at(-1).crown_paid)
  }else assert.equal(state.crownDebt,days===30?0:75)
  const carried=state.crownDebt
  await admin('update valoria_private.traders set cash=25 where room=$1 and merchant=$2',host)
  await lock(5)
  state=await close(5)
  if(days!==30){
    const row=state.business.log.at(-1)
    assert.equal(row.crown_paid,Math.min(carried,25+row.income[0]))
    assert.equal(state.crownDebt,carried-row.crown_paid)
    assert.equal(state.cash,25+row.income[0]-row.crown_paid)
  }
  await admin('update valoria_private.traders set cash=2000 where room=$1 and merchant=$2',host)
  await invite(6,2,2,7,120)
  await lock(6,100)
  state=await close(6,100)
  assert.equal(state.crownDebt,0)
  assert.equal(state.contracts.find(t=>t.day===6).payment,100)
  assert.ok(['Courier','Rival'].includes(state.contracts.find(t=>t.day===6).winner))
  for(let day=7;day<=days;day++){
    if(day===days-3 && day!==7) {
      await invite(day,6,8,days,1500)
      await admin('update valoria_private.traders set cash=100000 where room=$1 and merchant=$2',host)
      await lock(day,1000)
    }else{
      if(day>days-3)await assert.rejects(lock(day,5),/No royal tender|active contract/)
      if(day===days&&days!==10)await admin('update valoria_private.traders set cash=0,stock=array[0,0,0,0,0,0] where room=$1 and merchant=$2',host)
      await lock(day)
    }
    state=await close(day)
  }
  assert.equal(state.phase,'results')
  assert.ok(state.contracts.every(t=>!['open','active'].includes(t.status)&&t.due<=days&&t.day<=days-3))
  if(days!==10){
    assert.equal(state.crownDebt,80)
    assert.equal(state.players.find(p=>p.mine).score,Math.max(0,state.business.value-80))
  }
  console.log(days+' days: sealed quotes, cash cover, ties, delivery, stock protection, debt and scoring OK')
}

await db.exec('reset role')
await db.exec(hunt)
await db.exec(replay)
await db.exec(liquidity)
assert.equal(await q('select count(*)::int v from valoria_private.closes where matched_units is not null'),0)
await db.exec('set role authenticated')
await assert.rejects(q('select * from valoria_private.closes'))
await assert.rejects(q('select * from valoria_private.hunts'))
await assert.rejects(q('select * from valoria_private.hunters'))
for(const [days,count,mode] of [[10,4,'rank'],[15,3,'split'],[30,4,'split'],[10,2,'expire'],[10,2,'practice']]){
  const when={10:5,15:8,30:15}[days],pot=days===30?120:60
  const ids=[]
  await db.exec('reset role')
  for(let i=0;i<count;i++)ids.push(await q('insert into auth.users values(gen_random_uuid()) returning id v'))
  await db.exec('set role authenticated')
  const seat=i=>q("select set_config('app.uid',$1,false)",[ids[i]])
  await seat(0)
  const rid=await q("select valoria_create_room('Hunter0',$1) v",[days])
  const pin=await code(rid)
  for(let i=1;i<count;i++){await seat(i);await join(pin,'Hunter'+i)}
  await seat(0);await q('select valoria_start_room($1)',[rid])
  const view=()=>q('select valoria_market($1) v',[rid])
  const submit=d=>q("select valoria_lock_day($1,$2,'[]',null,null,null)",[rid,d])
  const move=(turn,act,n=null)=>q('select valoria_hunt($1,$2,$3,$4)',[rid,turn,act,n])
  const admin=async sql=>{
    await db.exec('reset role')
    try{return await q(sql,[rid])}finally{await db.exec('set role authenticated')}
  }
  const awards=Array(count).fill(0)
  for(let d=1;d<=days;d++){
    for(let i=0;i<count-1;i++){await seat(i);await submit(d)}
    await seat(count-1)
    // A partial lock cannot publish today's volume.
    assert.equal((await view()).history.length,d-1)
    if(d===when&&mode==='rank'){
      await db.exec('begin')
      for(let i=0;i<=150;i++){
        await db.exec('savepoint draw')
        await q('select setseed($1)',[i/150])
        await submit(d)
        if((await view()).auction)break
        await db.exec('rollback to draw; release draw')
      }
      await db.exec('commit')
      assert.ok((await view()).auction)
      assert.equal(await admin('select count(*)::int v from valoria_private.hunts where room=$1'),0)
    }else await submit(d)
    if((await view()).auction){
      for(let i=0;i<count;i++){
        await seat(i)
        await q("select valoria_auction($1,$2,'pass',null)",[rid,d])
      }
    }
    if(d!==when){assert.equal((await view()).hunt,undefined); continue}
    const initial=await view()
    assert.deepEqual(Object.keys(initial).sort(),['day','hunt','phase','revision'])
    assert.equal(initial.hunt.prize,pot)
    assert.equal(initial.hunt.site,undefined)
    assert.equal(initial.hunt.puzzle.answer,undefined)
    assert.deepEqual(initial.hunt.clues,[])
    await as(5);await assert.rejects(move(0,'leave'),/member/)
    await seat(0)
    await assert.rejects(submit(d+1),/hunt/)
    await assert.rejects(q('select valoria_presence($1,true,$2)',[rid,d+1]),/hunt/)
    await assert.rejects(q('select valoria_investigate($1,$2,2)',[rid,d+1]),/hunt/)
    for(const bad of [null,0,7])await assert.rejects(move(0,'answer',bad),/Invalid/)
    await assert.rejects(move(0,'search',1),/Invalid/)
    const solutions=await admin('select puzzles v from valoria_private.hunts where room=$1')
    for(let i=0;i<count;i++){
      await seat(i)
      let turn=0
      assert.deepEqual((await view()).hunt.puzzle,initial.hunt.puzzle)
      if(mode==='expire'){
        if(i===0)await move(0,'leave')
        else{
          await admin("update valoria_private.hunts set deadline=clock_timestamp()-interval '1 second' where room=$1")
          await view()
        }
        continue
      }
      for(const [j,p] of solutions.entries()){
        const start=(await view()).hunt
        assert.equal(start.stage,j+1)
        assert.equal(start.clues.length,j)
        assert.equal(start.puzzle.prompt,p.prompt)
        assert.equal(new Set(p.options).size,6)
        if(j===0&&((mode==='rank'&&i===0)||(mode==='practice'&&i===0))){
          const wrong=[1,2,3,4,5,6].filter(n=>n!==p.answer)
          await move(turn++,'answer',wrong[0])
          await assert.rejects(move(0,'answer',p.answer),/changed/)
          await assert.rejects(move(turn,'answer',wrong[0]),/Already/)
          assert.deepEqual((await view()).hunt.wrong,[wrong[0]])
          if(mode==='practice'){
            await move(turn++,'answer',wrong[1])
            await move(turn++,'answer',wrong[2])
            assert.equal((await view()).hunt.eligible,false)
            continue
          }
        }
        await move(turn++,'answer',p.answer)
      }
      const map=(await view()).hunt
      assert.equal(map.puzzle,null)
      assert.equal(map.clues.length,3)
      const site=1+(map.clues[0].includes('south')?4:0)+(map.clues[1].includes('east')?2:0)+(map.clues[2].includes('moon')?1:0)
      const wrong=[1,2,3,4,5,6,7,8].filter(n=>n!==site)
      await assert.rejects(move(turn,'search',9),/Invalid/)
      if(mode==='rank'&&i>0||mode==='practice'&&i===1){
        await move(turn++,'search',wrong[0])
        await assert.rejects(move(turn,'search',wrong[0]),/Already/)
        assert.deepEqual((await view()).hunt.searches,[wrong[0]])
        if(i===2||mode==='practice')await move(turn++,'search',wrong[1])
      }
      await move(turn++,'search',mode==='practice'&&i===1?wrong[2]:site)
      await assert.rejects(move(turn,'search',site),/changed|ended/)
      if(i<count-1)assert.equal((await view()).hunt.status,'found')
    }
    if(mode==='rank'){awards[1]=30;awards[3]=30}
    if(mode==='split')awards.fill(pot/count)
    for(let i=0;i<count;i++){
      await seat(i)
      const state=await view()
      assert.equal(state.day,when+1)
      assert.equal(state.treasure.award,awards[i])
      assert.equal(state.cash,2000+awards[i])
      assert.equal(state.treasure.winners.length,awards.filter(Boolean).length)
      assert.equal((await view()).cash,state.cash)
      if(mode==='practice')assert.equal(state.treasure.status,i?'missed':'found')
      if(mode==='expire')assert.equal(state.treasure.status,i?'expired':'left')
    }
  }
  const final=await view()
  assert.equal(final.phase,'results')
  assert.equal(final.history.length,days)
  for(const close of final.history){
    assert.deepEqual(Object.keys(close).sort(),['day','prices','volume'])
    // No player trades here. Matched background volume cannot exceed
    // round(85% of depth) on the thinner side of the book.
    assert.equal(close.volume.length,6)
    close.volume.forEach((n,i)=>assert.ok(Number.isInteger(n)&&n>=0&&n<=[15,14,12,10,12,9][i]))
  }
  assert.ok(final.history.some(c=>c.volume.some(Boolean)))
  for(const p of final.players)assert.equal(p.score,2000+awards[Number(p.name.slice(-1))])
  const play=(days=null,target=null)=>q('select valoria_rematch($1,$2,$3) v',[rid,days,target])
  await as(0)
  await assert.rejects(play(),/Not a member/)
  await seat(0)
  await assert.rejects(q('select * from valoria_private.rematches'))
  const empty=await play()
  assert.equal(empty.target,null)
  assert.equal(empty.liquidation,0)
  await assert.rejects(play(11),/valid campaign/)
  const first=await play(10)
  assert.ok(first.seated)
  await q('select valoria_leave_room($1)',[first.target])
  assert.equal((await play()).target,null)
  const next=await play(days)
  assert.equal(next.days,days)
  assert.equal(next.phase,'lobby')
  assert.equal((await play(days)).target,next.target)
  assert.match(await code(next.target),/^\d{4}$/)
  await seat(1)
  assert.equal(await code(next.target),undefined)
  await assert.rejects(play(null,first.target),/expired/)
  await assert.rejects(play(10,next.target),/valid campaign/)
  const competing=await play(15)
  assert.equal(competing.target,next.target)
  assert.equal(competing.seated,false)
  assert.equal(competing.count,1)
  assert.equal((await play(null,next.target)).count,2)
  assert.equal((await play(null,next.target)).count,2)
  assert.equal(await q('select nickname v from valoria_members where room_id=$1 and user_id=$2',[next.target,ids[1]]),'Hunter1')
  await seat(0)
  await q('select valoria_start_room($1)',[next.target])
  await assert.rejects(q('select valoria_rematch($1,10,null)',[next.target]),/Finish/)
  if(count>2){
    await seat(2)
    await assert.rejects(play(null,next.target),/already started/)
    await seat(0)
  }
  const fresh=await q('select valoria_market($1) v',[next.target])
  assert.equal(fresh.day,1)
  assert.equal(fresh.cash,2000)
  assert.equal(fresh.orders.length,0)
  assert.equal(fresh.history.length,0)
  assert.deepEqual((await view()).players.map(p=>p.score),final.players.map(p=>p.score))
  console.log(days+' days: opt-in rematch, stale invitations, private seats, fresh economy and original scores OK')
  console.log(days+' days: treasure hunt '+mode+' with '+count+' players, private clues and final scores OK')
}
await checkSupply(db,supply)
await checkGuild(db,guild)
// Roll back the historical trial before installing the production schedule.
const trial=fs.readFileSync(new URL('./premium-experiment.sql',import.meta.url),'utf8')
assert.ok(trial.trimEnd().endsWith('commit;'))
await checkPremium(db,trial.slice(0,trial.lastIndexOf('commit;')),true)
await db.exec('rollback')
await checkPremium(db,commissions)
await db.exec('reset role')
await db.exec(whispers)
await db.exec(whispers)
assert.equal(await q("select has_function_privilege('anon','public.valoria_lock_day(uuid,int,jsonb,int,int,int,int)','execute') v"),false)
await db.exec('set role authenticated')
await as(0)
const inn=await create(),invite=await code(inn)
await as(3);await join(invite,'Guest')
await as(0);await q('select valoria_start_room($1)',[inn])
const gossip=(good,story)=>q("select valoria_lock_day($1,1,'[]',null,$2,null,$3)",[inn,good,story])
const peek=()=>q('select valoria_market($1) v',[inn])
await as(1);await assert.rejects(gossip(2,4),/member/)
await as(0)
for(const [good,story] of [[null,1],[1,0],[1,9]])await assert.rejects(gossip(good,story),/Invalid rumour/)
await db.exec('begin')
for(let story=1;story<=8;story++){
  let seen=false
  for(let i=0;i<40&&!seen;i++){
    await db.exec('savepoint edition')
    await q('select setseed($1)',[i/40])
    await as(0);await gossip(2,story)
    assert.equal((await peek()).intel.campaigns[0].story,story)
    await as(3);assert.deepEqual((await peek()).intel.campaigns,[])
    // An older client still submits the six original parameters.
    await q("select valoria_lock_day($1,1,'[]',null,null,null)",[inn])
    const rival=await peek()
    if(!rival.auction){
      await as(0)
      const mine=await peek()
      assert.equal(mine.cash,1985-mine.intel.campaigns[0].fine)
      assert.deepEqual(rival.intel.campaigns,[])
      assert.deepEqual(mine.intel.tips,rival.intel.tips)
      if(mine.intel.campaigns[0].outcome==='published'){
        const tips=rival.intel.tips[0].stories.filter(t=>t.good===2)
        assert.equal(tips.length,1)
        assert.equal(tips[0].story,story)
        assert.deepEqual(Object.keys(tips[0]).sort(),['good','story','wide'])
        seen=true
      }
    }
    await db.exec('rollback to edition;release edition')
  }
  assert.ok(seen)
}
await db.exec('rollback')
console.log('Eight anonymous stories, private drafts, fees, old clients and rejection of invalid templates OK')
await checkFairs(db,fairs)
}catch(e){console.error(e.stack,e.where,e.hint,e.position);process.exitCode=1}
await db.close()
