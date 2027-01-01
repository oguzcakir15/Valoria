import {bidExample,bidOutlook} from '../../src/contractPlan.ts'
import {compareRecovery} from './recovery.mjs'
import {pairedClose} from './fairs.mjs'
import {settlement,guildEstimate} from '../../src/finish.ts'
import {checkRematch,replayChecks} from './multiplayer.mjs'
// Run with Node 22.6+ and --experimental-strip-types. No production credentials.
import {compareEconomies} from './economy.mjs'
import {lineups,policies,pairWorlds,contractPrice,auditContracts,compare} from './competition.mjs'
import {timings,deadlines,waits,exposure,compareTiming,installBudgetTest,checkBudgets} from './sourcing.mjs'
import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fee,minimumQuote} from '../../src/trading.ts'
import {sum,purchaseGain,closingValue} from '../../src/businessModel.ts'

const db=new PGlite()
const q=async(sql,args=[])=> (await db.query(sql,args)).rows[0]?.v
const tick=n=>5*Math.round(n/5)
const strategies=['Business','News','Crown','Mixed']
// All six pairs, all four triples and two four-seat games. Eight seats per policy.
const games=['01','23','02','13','03','12','012','123','230','301','0123','3210']
const mode=process.argv[2]??'wide'
assert.ok(['wide','tight','competition','sourcing','payouts','deadlines','economy','race','replay','fairs','recovery','seats'].includes(mode))
const rotate=mode==='seats'
const compareBids=rotate&&process.argv[6]==='bids'
const recovery=mode==='recovery'
const race=mode==='race'
const economy=mode==='economy'||race
const commissions='202612260007_commissions.sql'
const duration=Number(process.argv[4]??30)
const limits=process.argv[5]??'tight'
if(rotate||economy||recovery)assert.ok([10,15,30].includes(duration)&&['tight','wide'].includes(limits))

const sourcing=['sourcing','payouts','deadlines'].includes(mode)
const contest=(economy||recovery)&&process.argv[6]==='contest'
const paired=mode==='competition'||sourcing||contest
const rounds=Number(process.argv[3]??1)
assert.ok(Number.isSafeInteger(rounds)&&rounds>=1)
async function setup(){
  await db.exec(`create role authenticated; create role anon;
    create schema auth;create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
    create schema realtime;create table realtime.messages(id int);
    create function realtime.topic() returns text language sql as $$ select 'test' $$;
    create publication supabase_realtime;`)
  const dir=new URL('../../supabase/migrations/',import.meta.url)
  for(const f of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort()){
    // Both historical comparisons begin at the pre-commission schedule.
    if(economy&&f===commissions)continue
    await db.exec(fs.readFileSync(new URL(f,dir),'utf8'))
  }
}

// Each policy only acts on its own public RPC response.
function plan(s,days,style,rate,timing,example){
  const orders=[],b=s.business
  let cash=s.cash,business=null,quote=null,slots=4
  function buy(i,wanted,limit){
    let qty=Math.min(wanted,Math.floor(cash/limit))
    while(qty>0&&qty*limit+fee(qty*limit)>cash)qty--
    if(qty<1)return
    orders.push({good:i+1,side:'buy',qty,price_limit:limit})
    cash-=qty*limit+fee(qty*limit)
  }
  const active=s.contracts.find(t=>t.mine&&t.status==='active')
  const tender=s.contracts.find(t=>t.status==='open')
  const lot=active??tender
  if((rate!=null||example||active)&&lot){
    const i=lot.good-1,price=s.prices[i],need=Math.max(0,lot.qty-s.stock[i])
    const target=Math.max(minimumQuote(lot.cap),tick(rate*lot.cap/100))
    const threshold=5*Math.ceil(11*lot.qty*price/50)
    const offer=example?.quote??(paired?Math.max(threshold,target):target)
    const limit=tick(price*1.25),cost=limit*need+fee(limit*need)
    const bond=5*Math.round(offer/25)
    if(!active&&offer<=lot.cap&&offer>=(paired?threshold:1.1*lot.qty*price)&&cost+bond<=cash){
      quote=offer
      cash-=bond
    }
    if(quote&&waits(timing,style,lot)&&need){
      // Keep the same cash and order slot aside. Only the timing changes.
      cash-=cost
      slots--
    }else if(active||quote)buy(i,need,limit)
  }
  if((style==='Business'||style==='Mixed')&&b.holdings.length<3){
    const owned=b.holdings.map(k=>b.costs[k-1])
    let best=0
    b.costs.forEach((cost,i)=>{
      const gain=purchaseGain(owned,cost,b.base[i],s.day,days)
      if(gain>best&&cost<=cash-(style==='Mixed'?450:0)){
        best=gain
        business=i+1
      }
    })
    if(business)cash-=b.costs[business-1]
  }
  if(style==='News'||style==='Mixed'){
    // Change only News's discretionary limits in the comparison run.
    const tight=style==='News'&&(mode==='tight'||((rotate||economy||recovery)&&limits==='tight'))
    const signals=s.news[0].reports.map(pair=>sum(pair.map(r=>(r.direction??0)*(r.tier==='credible'?2:1))))
    for(const [i,n] of s.stock.entries()){
      if(orders.length===slots)break
      if(n&&lot?.good!==i+1&&(signals[i]<0||s.day===days)){
        orders.push({good:i+1,side:'sell',qty:n,price_limit:tight?s.prices[i]:Math.max(5,tick(.85*s.prices[i]))})
      }
    }
    if(s.day<days)for(const [i,p] of s.prices.entries()){
      if(orders.length===slots)break
      if(signals[i]>=2&&lot?.good!==i+1)buy(i,Math.min(10-s.stock[i],Math.floor(400/p)),tight?p:tick(1.1*p))
    }
  }
  return [JSON.stringify(orders),business,quote]
}

// Independent terminal liquidation, with integer weights for half-tick ties.
function liquidate(stock,benchmark){
  return sum(stock.map((qty,i)=>{
    const depth=[18,16,14,12,14,10][i]
    const scale=1000*depth
    let value=0
    for(let unit=0;unit<qty;unit++){
      const weight=Math.max(580*depth,988*depth-90*unit)
      value+=Math.max(5*scale,benchmark[i]*weight)
    }
    return tick(value/scale)
  }))
}

async function campaign(days,index,round,policy,timing,percent=100,shift=0,compareBid=false){
  const styles=Array.from((policy?lineups:games)[index],k=>strategies[Number(k)])
  styles.push(...styles.splice(0,shift))
  const ids=[]
  await db.exec('begin')
  for(const _ of styles)ids.push(await q('insert into auth.users values(gen_random_uuid()) returning id v'))
  await db.exec('set local role authenticated')
  const seat=i=>q("select set_config('app.uid',$1,true)",[ids[i]])
  const start={seats:(limits==='tight'?120000:140000)+days*100,recovery:(contest?94000:93000)+days*100,economy:(contest?70000:60000)+days*100,competition:42000,sourcing:53000,payouts:54000,deadlines:55000}[mode]??days*1000
  const seed=start+round*(policy?lineups:games).length+index
  if(mode==='payouts')await q("select set_config('test.percent',$1,true)",[String(percent)])
  if(rotate||policy||economy||recovery)await q("select set_config('test.world',$1,true)",[String(seed)])
  await q('select setseed($1)',[(seed%1000000)/1000000])
  await seat(0)
  const id=await q('select valoria_create_room($1,$2) v',[styles[0],days])
  const code=await q('select code v from valoria_rooms where id=$1',[id])
  for(let i=1;i<styles.length;i++){
    await seat(i)
    assert.equal(await q('select valoria_join_room($1,$2) v',[code,styles[i]]),id)
  }
  await seat(0)
  await q('select valoria_start_room($1)',[id])
  const view=()=>q('select valoria_market($1) v',[id])
  if(rotate)assert.deepEqual((await view()).players.map(p=>p.name),styles)
  const replay=mode==='replay'?replayChecks(db,q,id,view):null
  const context={compareBid,shift,id,seat,view,days,styles,seed,index,policy,timing,percent,replay}
  const checkpoint={}
  const baseline=await play(context,checkpoint,false)
  let result=baseline
  if(recovery){
    // Start both second halves from the same seats, positions and open jobs.
    await db.exec('rollback to halfway;release halfway')
    const alternative=await play(context,checkpoint,true)
    result=compareRecovery(baseline,alternative)
  }
  await db.exec('rollback')
  return result
}

async function play(context,checkpoint,useExamples){
  const {compareBid,shift,id,seat,view,days,styles,seed,index,policy,timing,percent,replay}=context
  const halfway=Math.floor(days/2)
  const checkpoints=useExamples?checkpoint.path:[]
  const fairs=useExamples?checkpoint.fairs:[]
  const comparisons=[]
  let hunts=useExamples?checkpoint.hunts:0
  const activity=[]
  let examples=0
  for(let day=useExamples?halfway+1:1;day<=days;day++){
    if(recovery&&!useExamples&&day===halfway+1){
      await db.exec('savepoint halfway')
      Object.assign(checkpoint,{hunts,fairs:fairs.slice(),path:checkpoints.slice()})
    }
    if(rotate||policy||economy||recovery)await q('select setseed($1)',[-(seed*64+day)/10000000])
    for(const [i,style] of styles.entries()){
      await seat(i)
      const s=await view()
      if((rotate||recovery)&&i===0){
        const wealth=styles.map(style=>s.players.find(p=>p.name===style).wealth)
        checkpoints.push(wealth)
      }
      if(race&&i===0&&[11,16,21,26,30].includes(day)){
        const [first,second]=s.players.map(p=>p.wealth).sort((a,b)=>b-a)
        checkpoints.push(first-second)
      }
      assert.equal(s.day,day)
      assert.equal(s.phase,'in_game')
      assert.equal(s.history.length,day-1)
      assert.equal(s.news[0].day,day)
      const edition=s.news[0],fair=edition.fair
      const announced=day%5===1||day%5===2
      assert.deepEqual(Object.keys(edition).sort(),announced?
        ['day','event','fair','outlook','reports']:['day','event','outlook','reports'])
      if(announced){
        assert.deepEqual(Object.keys(fair).sort(),['ample','day','tight'])
        assert.equal(fair.day,day%5===1?day+1:day)
        assert.notEqual(fair.ample,fair.tight)
        for(const g of [fair.ample,fair.tight])assert.ok(Number.isInteger(g)&&g>=1&&g<=6)
        if(i===0&&day%5===1)fairs.push(fair)
        assert.deepEqual(fair,fairs.at(-1))
      }
      assert.ok(!s.ready&&s.cash>=0&&s.stock.every(n=>n>=0))
      const rate=policy?contractPrice(policy,style,index,day,i):({Crown:100,Mixed:90}[style]??null)
      if(replay&&day===1)await replay.chat()
      const self=useExamples&&s.players.find(p=>p.mine)
      const behind=self&&s.players.some(p=>p.wealth>self.wealth)
      const invitation=behind&&!s.contracts.some(t=>t.mine&&t.status==='active')&&s.contracts.find(t=>t.status==='open')
      let example=invitation?bidExample(s,invitation,[],s.cash):null
      // A second strategy for merchants who normally skip the castle.
      // Compare against the player's own Guild estimate before reserving.
      if(compareBid&&rate==null&&!s.contracts.some(t=>t.mine&&t.status==='active')){
        const job=s.contracts.find(t=>t.status==='open')
        const offer=job&&bidExample(s,job,[],s.cash)
        if(offer&&bidOutlook(s,job,[],offer.quote,guildEstimate(s)?.bonus??0).cushion>0)example=offer
      }
      if(example)examples++
      const args=[id,day,...plan(s,days,style,rate,timing,example)]
      if(example)assert.equal(args[4],example.quote)
      const submit=()=>q('select valoria_lock_day($1,$2,$3,$4,null,$5)',args)
      if(mode==='fairs'&&fair?.day===day&&i===styles.length-1){
        comparisons.push(await pairedClose(db,q,id,fair,submit,seed))
      }else await submit()
      if(replay)await replay.turn(submit,day,i,styles.length)
    }
    let state=await view()
    if(state.auction){
      // Each bidder gets one opportunity. A displaced leader then passes.
      const order=styles.map((_,i)=>(i+day+index+styles.length-shift)%styles.length)
      let leader=-1
      for(const i of order){
        await seat(i)
        const {auction:a}=await view()
        const price=Math.max(a.reserve,a.price+5)
        const bid=['News','Mixed'].includes(styles[i])&&price<=a.budget&&price<=.9*a.quantity*a.quote
        const offer=()=>q('select valoria_auction($1,$2,$3,$4)',[id,day,bid?'bid':'pass',bid?price:null])
        await offer()
        if(replay)await replay.offer(offer)
        if(bid){
          if(leader!==-1){
            await seat(leader)
            await q("select valoria_auction($1,$2,'pass',null)",[id,day])
          }
          leader=i
        }
      }
      state=await view()
      assert.ok(!state.auction)
    }
    if(state.hunt){
      // Leave together so the prize cannot bias economic comparisons.
      hunts++
      for(const i of styles.keys()){
        await seat(i)
        const leave=()=>q("select valoria_hunt($1,0,'leave',null)",[id])
        await leave()
        if(replay)await replay.leave(leave)
      }
    }
  }
  assert.equal(hunts,1)
  const final=await view()
  assert.equal(final.phase,'results')
  assert.equal(final.history.length,days)
  assert.ok(final.contracts.every(t=>['unawarded','delivered','defaulted'].includes(t.status)))
  assert.equal(fairs.length,days/5)
  for(const cycle of [fairs.slice(0,3),fairs.slice(3)]){
    assert.equal(new Set(cycle.flatMap(f=>[f.ample,f.tight])).size,cycle.length*2)
  }
  if(days===30){
    for(const side of ['ample','tight'])assert.equal(new Set(fairs.map(f=>f[side])).size,6)
    assert.equal(new Set(fairs.map(f=>[f.ample,f.tight].sort().join('-'))).size,6)
  }
  const top=Math.max(...final.players.map(p=>p.score))
  const winners=final.players.filter(p=>p.score===top).length
  // Only inspect the benchmark after every decision and settlement.
  await db.exec('reset role')
  // Reconstruct every supply path independently, including shock direction
  // and duration. Only inspect hidden inputs after all decisions are final.
  const news=(await db.query('select day,trend,event,supplier_index from valoria_private.news where room=$1 order by day',[id])).rows
  assert.equal(news.length,days)
  let ordinary
  for(const [j,n] of news.entries()){
    const prior=news[j-1]
    const capacity=n.trend.map((t,i)=>{
      const event=prior?.event??0
      const shock=Math.abs(event)===i+1?12*Math.sign(event):0
      const last=ordinary?.[i]??100
      const value=100+(last-100)*.45-120*Number(t)-shock
      return Math.min(130,Math.max(70,Math.round(value+1e-9)))
    })
    ordinary=capacity.slice()
    const fair=fairs.find(f=>f.day===n.day)
    if(fair){
      capacity[fair.ample-1]=130
      capacity[fair.tight-1]=70
    }
    const archived=final.news.find(edition=>edition.day===n.day)
    assert.deepEqual(archived.fair,fair??fairs.find(f=>f.day===n.day+1))
    assert.deepEqual(n.supplier_index,capacity)
    assert.deepEqual(final.history[j].supply,capacity.map(v=>v<=90?'tight':v>=110?'ample':'normal'))
  }
  const benchmark=await q('select benchmark v from public.valoria_rooms where id=$1',[id])
  await db.exec('set local role authenticated')
  // Each matched unit funds one buyer and one seller, including NPCs.
  const capacity=final.history.map(c=>({buy:[...c.volume],sell:[...c.volume]}))
  const scores=[],sheets=[]
  for(const [i,style] of styles.entries()){
    await seat(i)
    const s=await view()
    assert.deepEqual(s.history,final.history)
    if(rotate||policy||economy||recovery)sheets.push(s)
    assert.deepEqual(s.players.map(p=>p.score),final.players.map(p=>p.score))
    const score=s.players.find(p=>p.mine).score
    assert.ok(Number.isInteger(score)&&score>=0&&s.cash>=0&&s.stock.every(n=>n>=0))
    assert.ok(s.orders.every(o=>o.filled!==null&&o.filled>=0&&o.filled<=o.qty))
    const b=s.business
    assert.equal(b.value,closingValue(sum(b.holdings.map(k=>b.costs[k-1]))))
    const trades=sum(s.orders.map(o=>(o.side==='buy'?-1:1)*o.price*o.filled-o.fee))
    const firms=sum(b.log.map(l=>sum(l.income)-l.cost-l.paid-l.crown_paid))
    const contracts=sum(s.contracts.filter(t=>t.mine).map(t=>t.status==='delivered'?t.payment:-t.bond-t.paid))
    const lots=sum(s.auctions.filter(a=>a.mine).map(a=>a.price))
    assert.equal(s.cash,2000+trades+firms+contracts-lots)
    const stock=[0,0,0,0,0,0]
    for(const o of s.orders){
      const remaining=capacity[o.day-1][o.side]
      remaining[o.good-1]-=o.filled
      assert.ok(remaining[o.good-1]>=0)
      assert.equal(o.fee,fee(o.price*o.filled))
      if(o.filled)assert.ok(o.side==='buy'?o.price<=o.price_limit:o.price>=o.price_limit)
      stock[o.good-1]+=o.side==='buy'?o.filled:-o.filled
    }
    for(const a of s.auctions)if(a.mine)stock[a.good-1]+=a.quantity
    for(const t of s.contracts)if(t.mine&&t.status==='delivered')stock[t.good-1]-=t.qty
    assert.deepEqual(stock,s.stock)
    const value=liquidate(stock,benchmark)
    const netSales=sum(s.orders.filter(o=>o.side==='sell').map(o=>o.price*o.filled-o.fee))
    const independent=!b.holdings.length&&!s.contracts.some(t=>t.mine)
    const bonus=independent?Math.max(0,Math.min(20*days,netSales,trades+value-lots)):0
    assert.deepEqual(s.guild,{cap:20*days,bonus})
    const raw=s.cash+value+b.value-b.debt-s.crownDebt+bonus
    assert.equal(score,Math.max(0,raw))
    if(replay){
      const receipt=await q('select valoria_rematch($1,null,null) v',[id])
      assert.equal(receipt.liquidation,value)
      const fallback=settlement(s,score,null)
      if(score>0||!stock.some(Boolean))assert.equal(fallback.stock,value)
      assert.deepEqual(settlement(s,score,receipt.liquidation),{stock:value,adjustment:score-raw})
    }
    if(rotate){
      const quotesMade=s.contracts.filter(t=>t.quote!=null)
      const decisions=[...s.orders,...quotesMade,...b.log.filter(r=>r.bought)]
      activity.push({active:new Set(decisions.map(r=>r.day)).size,bids:quotesMade.length,
        awards:s.contracts.filter(t=>t.mine).length})
    }
    scores.push({style,score,bonus,win:score===top?1/winners:0,requested:sum(s.orders.map(o=>o.qty)),filled:sum(s.orders.map(o=>o.filled))})
  }
  if(timing)for(const [i,s] of sheets.entries()){
    const values=s.stock.map((_,k)=>liquidate(s.stock.map((qty,j)=>j===k?qty:0),benchmark))
    scores[i].exposure=exposure(s,days,t=>waits(timing,styles[i],t),values)
  }
  const result={mode,days,seed,fairs,scores,lots:final.auctions.length,sold:final.auctions.filter(a=>a.bids).length,
    issued:final.contracts.length,delivered:final.contracts.filter(t=>t.status==='delivered').length,
    failed:final.contracts.filter(t=>t.status==='defaulted').length,events:final.news.filter(n=>n.event).length}
  if(rotate){
    const jobs=auditContracts(final,sheets,days)
    const seats=scores.map((p,i)=>({...p,...activity[i]}))
    return {seed,days,shift,limits,compareBid,examples,seats,
      solo:jobs.filter(t=>t.bids===1).length,losses:jobs.filter(t=>t.net<0).length,
      half:checkpoints[halfway],late:checkpoints[Math.floor(2*days/3)],
      events:result.events,lots:result.lots,issued:result.issued,failed:result.failed,delivered:result.delivered,
      world:{benchmark,fairs,news,tenders:final.contracts.map(t=>[t.day,t.due,t.good,t.qty,t.cap]),
        lots:final.auctions.map(a=>[a.day,a.good,a.quantity])}}
  }
  if(mode==='fairs'){
    assert.equal(comparisons.length,fairs.length)
    result.comparisons=comparisons
  }
  if(recovery){
    result.path=checkpoints
    result.examples=examples
  }
  if(economy||recovery){
    if(race)result.gaps=[...checkpoints,top-scores.map(p=>p.score).sort((a,b)=>b-a)[1]]
    result.world=news.map(n=>[n.trend,n.event])
    result.benchmark=benchmark
    result.tenders=auditContracts(final,sheets,days)
  }
  if(policy&&!economy&&!recovery){
    if(timing)Object.assign(result,{timing,percent})
    result.policy=policy
    result.tenders=auditContracts(final,sheets,days)
  }
  if(replay){
    await checkRematch(q,id,seat,final)
    result.replays=replay.counts
  }
  return result
}
try{
  await setup()
  if(rotate){
    // Each test game rolls back one transaction. now() would give every
    // join the same timestamp, unlike the separate client transactions.
    await db.exec('alter table public.valoria_members alter column joined_at set default clock_timestamp()')
    await pairWorlds(db)
    for(let round=0;round<rounds;round++)for(const [index,lineup] of games.entries()){
      // Independent games. Keep auction order attached to strategy, rotate
      // host, join order and normal turn submission through every position.
      let original
      for(let shift=0;shift<lineup.length;shift++){
        const run=compareBid=>campaign(duration,index,round,null,null,100,shift,compareBid)
        const {world,...result}=await run(false)
        if(!shift)original=world
        else assert.deepEqual(world,original)
        if(compareBids){
          const {world:second,...alternative}=await run(true)
          assert.deepEqual(second,original)
          console.log(JSON.stringify({before:result,after:alternative}))
        }else console.log(JSON.stringify(result))
      }
    }
  }else if(recovery){
    await pairWorlds(db)
    for(let round=0;round<rounds;round++)for(const index of (contest?lineups:games).keys()){
      console.log(JSON.stringify(await campaign(duration,index,round,contest?'discount':undefined)))
    }
  }else if(economy){
    const revision=fs.readFileSync(new URL(race?'../../supabase/migrations/'+commissions:'./premium-experiment.sql',import.meta.url),'utf8')
    await pairWorlds(db)
    const run=async()=>{
      const results=[]
      for(let round=0;round<rounds;round++)for(const index of (contest?lineups:games).keys()){
        results.push(await campaign(duration,index,race?round+30:round,contest?'discount':undefined))
      }
      return results
    }
    const before=await run()
    await db.exec(revision)
    const after=await run()
    console.log(JSON.stringify({limits,contest,...compareEconomies(before,after)}))
  }else if(paired){
    await pairWorlds(db)
    const results=[]
    if(mode==='payouts')await installBudgetTest(db)
    const variants=mode==='deadlines'?deadlines:sourcing?timings:policies
    for(let round=0;round<rounds;round++)for(const index of lineups.keys()){
      for(const percent of mode==='payouts'?[100,90]:[100])for(const variant of variants){
        const result=sourcing?await campaign(30,index,round,'discount',variant,percent):await campaign(30,index,round,variant)
        console.log(JSON.stringify(result))
        results.push(result)
      }
    }
    if(mode==='payouts')checkBudgets(results)
    else if(sourcing)compareTiming(results,variants)
    else compare(results)
  }else for(const days of [10,15,30]){
    const results=[]
    for(let round=0;round<rounds;round++)for(const index of games.keys()){
      const result=await campaign(days,index,round)
      results.push(result)
      console.log(JSON.stringify(result))
    }
    const seats=results.flatMap(r=>r.scores)
    const summary=strategies.map(style=>{
      const sample=seats.filter(p=>p.style===style)
      return {style,seats:sample.length,wins:sum(sample.map(p=>p.win)),mean:Math.round(sum(sample.map(p=>p.score))/sample.length)}
    })
    console.log(days,'days',JSON.stringify(summary))
  }
}finally{await db.close()}
