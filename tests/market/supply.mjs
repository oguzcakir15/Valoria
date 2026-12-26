import assert from 'node:assert/strict'

// Isolated PostgreSQL only. First apply the migration midway through a lock.
// Then hold every input except supplier capacity fixed across three settlements.
export async function checkSupply(db,migration){
  const q=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.v
  const admin=()=>db.exec('reset role')
  const play=()=>db.exec('set role authenticated')
  async function start(){
    await admin()
    const ids=[]
    for(let i=0;i<2;i++)ids.push(await q('insert into auth.users values(gen_random_uuid()) returning id v'))
    const seat=i=>q("select set_config('app.uid',$1,false)",[ids[i]])
    await play()
    await seat(0)
    const id=await q("select valoria_create_room('Aster',10) v")
    const code=await q('select code v from valoria_rooms where id=$1',[id])
    await seat(1)
    await q("select valoria_join_room($1,'Bryn')",[code])
    await seat(0)
    await q('select setseed(0.22)')
    await q('select valoria_start_room($1)',[id])
    const view=()=>q('select valoria_market($1) v',[id])
    const lock=orders=>q('select valoria_lock_day($1,1,$2,null,null,null)',[id,JSON.stringify(orders)])
    const close=async()=>{
      await seat(1)
      assert.deepEqual((await view()).history,[])
      assert.deepEqual((await view()).orders,[])
      await q('select setseed(0.31)')
      await lock([])
      if((await view()).auction){
        for(const i of [1,0]){
          await seat(i)
          await q("select valoria_auction($1,1,'pass',null)",[id])
        }
      }
      await seat(1)
      const rival=await view()
      await seat(0)
      const own=await view()
      assert.deepEqual(own.history,rival.history)
      assert.deepEqual(rival.orders,[])
      assert.equal(own.day,2)
      for(const n of own.news)assert.deepEqual(Object.keys(n).sort(),['day','event','outlook','reports'])
      return own
    }
    return {id,lock,close,view}
  }
  const old=await start()
  await old.lock([])
  const original=await old.view()
  await admin()
  await db.exec(migration)
  await play()
  assert.deepEqual(await old.view(),original)
  assert.equal((await old.close()).history[0].supply,undefined)
  await admin()
  assert.equal(await q('select count(supplier_index)::int v from valoria_private.news where room=$1',[old.id]),0)

  const fills=[],benchmarks=[]
  for(const capacity of [70,100,130]){
    const game=await start()
    const before=await game.view()
    await assert.rejects(q('select supplier_index from valoria_private.news'))
    await admin()
    await q('update valoria_private.news set supplier_index=array[$2::int,90,91,109,110,100] where room=$1',[game.id,capacity])
    await play()
    assert.deepEqual(await game.view(),before)
    await game.lock([{side:'buy',good:1,qty:50,price_limit:35}])
    const sheet=await game.close()
    const c=sheet.history[0]
    assert.deepEqual(Object.keys(c).sort(),['day','prices','supply','volume'])
    assert.deepEqual(c.supply,[capacity===70?'tight':capacity===130?'ample':'normal','tight','normal','normal','ample','normal'])
    fills.push(sheet.orders[0].filled)
    await admin()
    benchmarks.push(await q('select benchmark v from valoria_rooms where id=$1',[game.id]))
  }
  assert.ok(fills[0]<fills[1]&&fills[1]<fills[2],JSON.stringify(fills))
  assert.deepEqual(benchmarks[0],benchmarks[1])
  assert.deepEqual(benchmarks[1],benchmarks[2])
  console.log('Legacy lock preserved, supply private until close, independent benchmark unchanged. Wheat fills:',fills)
}
