import assert from 'node:assert/strict'

// Apply the upgrade with one player locked, then finish the old and a new game.
// Only this disposable database receives fixtures for previous fills.
export async function checkGuild(db,migration){
  const q=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.v
  const admin=()=>db.exec('reset role')
  const play=()=>db.exec('set role authenticated')
  for(const legacy of [true,false]){
    await admin()
    const ids=[]
    for(let i=0;i<4;i++)ids.push(await q('insert into auth.users values(gen_random_uuid()) returning id v'))
    const seat=i=>q("select set_config('app.uid',$1,false)",[ids[i]])
    await play()
    await seat(0)
    const id=await q("select valoria_create_room('Aster',10) v")
    const code=await q('select code v from valoria_rooms where id=$1',[id])
    for(const i of [1,2,3]){
      await seat(i)
      assert.equal(await q('select valoria_join_room($1,$2) v',[code,'Buyer'+i]),id)
    }
    await seat(0)
    await q('select valoria_start_room($1)',[id])
    const view=()=>q('select valoria_market($1) v',[id])
    for(let day=1;day<=10;day++){
      if(day===10){
        await admin()
        // Each merchant has £290 profit after fees on partially filled orders.
        await q(`insert into valoria_private.orders(room,merchant,day,good,side,qty,price_limit,filled,price,fee)
           select room,merchant,d,1,side,40,p,30,p,5 from valoria_private.traders
           cross join (values(1,'buy',20),(2,'sell',30)) f(d,side,p) where room=$1`,[id])
        await q('update valoria_private.traders set cash=cash+290 where room=$1',[id])
        // An earlier default still counts as winning a contract.
        await q(`insert into valoria_private.tenders(room,day,good,qty,due,cap,status,winner,payment,bond)
          values ($1,1,1,3,2,100,'defaulted',$2,80,15)
          on conflict(room,day) do update set status='defaulted',winner=$2,payment=5,bond=5`,[id,ids[2]])
        const amount=(days,stock=0)=>q('select valoria_private.guild_bonus($1,$2,$3,$4) v',[id,ids[0],days,stock])
        assert.equal(await amount(15),290)
        assert.equal(await amount(30,500),600)
        await q(`insert into valoria_private.auctions(room,day,good,quantity,kind,reserve,quote,before_benchmark,
          deadline,leader,price,bids,closed) values($1,1,1,3,'caravan',50,20,'{}',now(),$2,350,1,true)
          on conflict(room,day) do update set reserve=50,leader=$2,price=350,bids=1`,[id,ids[0]])
        assert.equal(await amount(10),0)
        assert.equal(await amount(10,100),40)
        await q("update valoria_private.orders set filled=1 where room=$1 and merchant=$2 and side='sell'",[id,ids[0]])
        assert.equal(await amount(10,1500),25)
        await q("update valoria_private.orders set filled=0 where room=$1 and merchant=$2 and side='sell'",[id,ids[0]])
        assert.equal(await amount(10,1500),0)
        await q("update valoria_private.orders set filled=30 where room=$1 and merchant=$2 and side='sell'",[id,ids[0]])
        await q('delete from valoria_private.auctions where room=$1 and day=1',[id])
        await play()
      }
      for(const i of ids.keys()){
        await seat(i)
        await q("select valoria_lock_day($1,$2,'[]',$3,null,null)",[id,day,(i===1&&day===10)||(i===3&&day===1)?1:null])
        if(legacy&&day===1&&i===0){
          const before=await view()
          await admin()
          await db.exec(migration)
          await play()
          assert.deepEqual(await view(),{...before,guild:null})
          await assert.rejects(q('select valoria_private.guild_bonus($1,$2,10,0)',[id,ids[0]]))
        }
      }
      if((await view()).auction)for(const i of ids.keys()){
        await seat(i)
        await q("select valoria_auction($1,$2,'pass',null)",[id,day])
      }
      if((await view()).hunt)for(const i of ids.keys()){
        await seat(i)
        await q("select valoria_hunt($1,0,'leave',null)",[id])
      }
      if(day<10)assert.deepEqual((await view()).guild,legacy?null:{cap:200,bonus:0})
    }
    for(const i of ids.keys()){
      await seat(i)
      const s=await view()
      assert.equal(s.phase,'results')
      assert.deepEqual(s.guild,legacy?null:{cap:200,bonus:i===0?200:0})
      assert.ok(s.players.every(p=>!('guild' in p)&&!('bonus' in p)))
      if(i===0){
        assert.equal(s.cash,2290)
        assert.equal(s.players.find(p=>p.mine).score,legacy?2290:2490)
      }
      assert.deepEqual((await view()).guild,s.guild)
    }
  }
  await admin()
  console.log('Guild upgrade, fees, caps, losses, purchases, defaults and private final scores OK')
}
