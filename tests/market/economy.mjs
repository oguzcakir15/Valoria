import assert from 'node:assert/strict'

// Same lineup and same underlying market conditions in each pair.
// Compare the actual opportunities even when nobody accepts a tender.
export function compareEconomies(before,after){
  assert.ok(before.length>0&&before.length===after.length)
  const seats=games=>games.flatMap(g=>g.scores)
  const total=(rows,key)=>rows.reduce((n,r)=>n+r[key],0)
  let reduced=0,untouched=0
  for(const [i,a] of before.entries()){
    const b=after[i]
    for(const k of ['days','seed','world','benchmark','lots','events'])assert.deepEqual(b[k],a[k])
    assert.deepEqual(b.scores.map(p=>p.style),a.scores.map(p=>p.style))
    assert.equal(a.tenders.length,b.tenders.length)
    for(const [j,t] of a.tenders.entries()){
      const u=b.tenders[j]
      for(const k of ['day','due','good','qty'])assert.equal(u[k],t[k])
      assert.ok(u.cap>0&&u.cap%5===0&&u.cap<=t.cap)
      if(u.cap<t.cap)reduced++
      else untouched++
    }
  }
  function stats(games){
    const players=seats(games)
    const results={}
    for(const style of new Set(players.map(p=>p.style))){
      const sample=players.filter(p=>p.style===style)
      results[style]={seats:sample.length,wins:total(sample,'win'),mean:Math.round(total(sample,'score')/sample.length)}
    }
    const awards=games.flatMap(g=>g.tenders.filter(t=>t.bids))
    const gaps=games[0].gaps?.map((_,i)=>{
      const sample=games.map(g=>g.gaps[i])
      return {mean:Math.round(sample.reduce((n,v)=>n+v,0)/sample.length),atLeast500:sample.filter(v=>v>=500).length}
    })
    return {results,gaps,awards:awards.length,defaults:total(games,'failed'),losses:awards.filter(t=>t.net<0).length}
  }
  return {games:before.length,days:before[0].days,reduced,untouched,before:stats(before),after:stats(after)}
}

// Run the real invitation trigger on both sides of the rollout. No room
// currently in play should acquire the new premium halfway through a game.
export async function checkPremium(db,revision,trial=false){
  const q=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.v
  await db.exec('reset role')
  async function create(days){
    const user=await q('insert into auth.users values(gen_random_uuid()) returning id v')
    await q("select set_config('app.uid',$1,false)",[user])
    const id=await q("select valoria_create_room('Tester',$1) v",[days])
    // Deliberately separate the market and benchmark, testing both branches
    // of the ceiling and the unchanged low-value lots.
    await q("update public.valoria_rooms set benchmark='{5,25,80,125,175,300}' where id=$1",[id])
    return id
  }
  const edition=(id,d)=>q("insert into valoria_private.news(room,day,trend,reports) values($1,$2,'{0,0,0,0,0,0}','[]')",[id,d])
  const tenders=id=>q('select jsonb_agg(to_jsonb(t) order by day) v from valoria_private.tenders t where room=$1',[id])
  const legacy=await create(30)
  for(let day=1;day<=10;day++)await edition(legacy,day)
  const before=await tenders(legacy)
  await db.exec(revision)
  for(const role of ['anon','authenticated']){
    assert.equal(await q("select has_function_privilege($1,'valoria_private.invite()','EXECUTE') v",[role]),false)
  }
  assert.deepEqual(await tenders(legacy),before)
  let reduced=0,kept=0
  const tiers=new Set()
  for(const [days,id] of [[30,legacy],[10,await create(10)],[15,await create(15)],[30,await create(30)]]){
    await q('select setseed(0.45)')
    for(let day=id===legacy?11:1;day<=days;day++)await edition(id,day)
    const lots=await tenders(id)
    assert.ok(lots?.length)
    for(const t of lots){
      const cost=t.qty*[5,25,80,125,175,300][t.good-1]
      const rate=[142,158,180][t.due-t.day-1]
      const old=5*Math.floor((rate*cost+1250)/500)
      const ceiling=cost+Math.max(300,5*Math.round(2*cost/25))
      const revised=days===30&&id!==legacy
      if(revised)tiers.add(t.due-t.day)
      const updated=5*Math.floor(([142,152,160][t.due-t.day-1]*cost+1250)/500)
      const expected=!revised?old:trial?Math.min(ceiling,old):updated
      assert.equal(t.cap,expected)
      if(t.cap<old)reduced++
      else kept++
    }
  }
  assert.ok(reduced>0&&kept>0)
  if(!trial)assert.equal(tiers.size,3)
  console.log('Existing and new campaign budgets, independent benchmark and £5 steps OK')
}
