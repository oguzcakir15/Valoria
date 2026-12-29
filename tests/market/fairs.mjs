import assert from 'node:assert/strict'

// Isolated PostgreSQL only. Pair a partially locked game with a fresh one.
// Replay the same ordinary market weather, orders and closing shocks.
export async function checkFairs(db,migration){
  const q=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.v
  const play=()=>db.exec('set role authenticated')
  const admin=()=>db.exec('reset role')
  async function start(){
    await admin()
    const ids=[]
    for(let i=0;i<3;i++)ids.push(await q('insert into auth.users values(gen_random_uuid()) returning id v'))
    const seat=i=>q("select set_config('app.uid',$1,false)",[ids[i]])
    await play()
    await seat(0)
    const room=await q("select valoria_create_room('Elin',10) v")
    const code=await q('select code v from valoria_rooms where id=$1',[room])
    await seat(1)
    await q("select valoria_join_room($1,'Ren')",[code])
    await seat(0)
    const view=()=>q('select valoria_market($1) v',[room])
    const lock=(day,orders=[])=>q('select valoria_lock_day($1,$2,$3,null,null,null)',[room,day,JSON.stringify(orders)])
    await q('select setseed(0.22)')
    await q('select valoria_start_room($1)',[room])
    const edition=(await view()).news[0]
    await q('select valoria_end_test_match($1)',[room])
    await q('select valoria_start_room($1)',[room])
    assert.deepEqual((await view()).news[0],edition)
    await seat(2)
    await assert.rejects(view(),/Not a member/)
    await seat(0)
    await lock(1,[{side:'buy',good:2,qty:1,price_limit:50}])
    async function close(day){
      await seat(1)
      assert.deepEqual((await view()).orders,[])
      await q('select setseed($1)',[day/11])
      await lock(day)
      if((await view()).auction){
        for(const i of [1,0]){
          await seat(i)
          await q("select valoria_auction($1,$2,'pass',null)",[room,day])
        }
      }
      await seat(0)
      return view()
    }
    return {room,edition,lock,close,view}
  }
  const old=await start()
  const before=await old.view()
  assert.equal(before.ready,true)
  await admin()
  await db.exec(migration)
  await db.exec(migration)
  assert.equal(await q("select has_function_privilege('anon','public.valoria_market(uuid)','execute') v"),false)
  assert.equal(await q("select has_function_privilege('authenticated','valoria_private.publish_news(public.valoria_rooms)','execute') v"),false)
  await play()
  await assert.rejects(q('select fair_route from valoria_private.news'))
  const after=await old.view()
  assert.deepEqual(after.orders,before.orders)
  assert.deepEqual(after.news,before.news)
  assert.equal(after.ready,true)
  const fresh=await start()
  const fair=fresh.edition.fair
  assert.equal(fair.day,2)
  assert.equal(Object.keys(fair).length,3)
  assert.notEqual(fair.ample,fair.tight)
  async function playOut(game){
    await play()
    const d2=await game.close(1)
    assert.deepEqual(d2.news[0].fair,game.edition.fair)
    assert.deepEqual(d2.news[1],game.edition)
    await game.lock(2,[fair.ample,fair.tight].map(good=>({good,side:'buy',qty:5,price_limit:195})))
    const d3=await game.close(2)
    assert.equal(d3.news[0].fair,undefined)
    await admin()
    const benchmark=await q('select benchmark v from valoria_rooms where id=$1',[game.room])
    const capacity=await q('select supplier_index v from valoria_private.news where room=$1 and day=3',[game.room])
    return {d3,benchmark,capacity}
  }
  const control=await playOut(old),changed=await playOut(fresh)
  assert.ok(control.d3.news.every(n=>!n.fair))
  assert.deepEqual(control.benchmark,changed.benchmark)
  assert.deepEqual(control.capacity,changed.capacity)
  const ordinary=control.d3.history[1],sale=changed.d3.history[1]
  assert.equal(sale.supply[fair.ample-1],'ample')
  assert.equal(sale.supply[fair.tight-1],'tight')
  assert.notDeepEqual(sale.volume,ordinary.volume)
  for(let i=0;i<6;i++)if(![fair.ample,fair.tight].includes(i+1)){
    for(const field of ['prices','volume','supply'])assert.equal(sale[field][i],ordinary[field][i])
  }
  console.log('Fair preview, lobby restart, privacy, legacy lock, changed volume, independent benchmark and next-day supply OK')
}

// Compare two versions of the same close in a local transaction. Identical
// orders and shocks, replacing only the caravan's two supply adjustments.
// Use aggregate volume since allocation ties use fresh UUIDs in both worlds.
export async function pairedClose(db,q,id,fair,submit,seed){
  const reset=()=>q('select setseed($1)',[-(seed*64+fair.day)/10000000])
  const inspect=async()=>{
    await db.exec('reset role')
    const row=(await db.query(`select c.prices,c.matched_units,r.benchmark
      from valoria_private.closes c join public.valoria_rooms r on r.id=c.room
      where c.room=$1 and c.day=$2`,[id,fair.day])).rows[0]
    await db.exec('set local role authenticated')
    return row
  }
  await db.exec('savepoint ordinary;reset role')
  await q('update valoria_private.news set supplier_index=ordinary_index where room=$1 and day=$2',[id,fair.day])
  await db.exec('set local role authenticated')
  await reset()
  await submit()
  const ordinary=await inspect()
  await db.exec('rollback to ordinary;release ordinary')
  await reset()
  await submit()
  const actual=await inspect()
  assert.deepEqual(ordinary.benchmark,actual.benchmark)
  const changed={prices:0,matched_units:0}
  for(const field of Object.keys(changed)){
    for(let i=0;i<6;i++)if(ordinary[field][i]!==actual[field][i]){
      assert.ok(i+1===fair.ample||i+1===fair.tight)
      changed[field]++
    }
  }
  return changed
}
