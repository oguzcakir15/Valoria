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
const [a,b,c]=fs.readdirSync(dir).sort().slice(0,3).map(n=>fs.readFileSync(new URL(n,dir),'utf8'))
await db.exec(a)
await as(0)
const create=()=>q("select public.valoria_create_room('Aaa',10) v")
const code=id=>q('select code v from public.valoria_rooms where id=$1',[id])
const join=(c,n)=>q('select valoria_join_room($1,$2) v',[c,n])
let old=await create(), legacy=await code(old)
await db.exec(b);await db.exec(b);await db.exec(c)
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
const reset=()=>q('select valoria_end_test_match($1)',[room])
await as(1);await assert.rejects(reset(),/host/)
await as(0);await reset();assert.match(await code(room),/^[0-9]{4}$/)
await q('select valoria_start_room($1)',[room])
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
}catch(e){console.error(e.message,e.where,e.hint,e.position);process.exitCode=1}
await db.close()
