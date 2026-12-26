import assert from 'node:assert/strict'

// The campaign runs inside a transaction. Savepoints isolate expected
// rejections without undoing the original successful actions.
export function replayChecks(db,q,id,view){
  const revision=()=>q('select market_revision v from valoria_rooms where id=$1',[id])
  const counts={locks:0,chat:0,auction:0,hunt:0}
  async function rejectReplay(kind,submit,expected){
    const before=await revision()
    await db.exec('savepoint replay')
    await assert.rejects(submit,expected)
    await db.exec('rollback to replay; release replay')
    assert.equal(await revision(),before)
    counts[kind]++
  }
  async function chat(){
    const nonce=await q('select gen_random_uuid() v')
    const send=()=>q("select valoria_send_message($1,'Ready',$2) v",[id,nonce])
    const first=await send()
    for(let i=0;i<5;i++){
      assert.equal(await send(),first)
      counts.chat++
    }
    assert.equal(await q('select count(*)::int v from valoria_messages where room_id=$1 and client_nonce=$2',[id,nonce]),1)
  }
  async function turn(submit,day,seat,total){
    await rejectReplay('locks',submit,/already locked|day is closed|auction is in progress|hunt is in progress/i)
    // Simulate reconnecting after the write, with no client-side receipt.
    await q('select valoria_presence($1)',[id])
    const s=await view()
    assert.equal(s.revision,await revision())
    if(seat+1<total){
      assert.equal(s.ready,true)
      assert.equal(s.players.filter(p=>p.ready).length,seat+1)
      assert.equal(s.day,day)
    }else if(!s.hunt&&!s.auction){
      assert.equal(s.history.length,day)
      assert.equal(s.day,s.phase==='results'?day:day+1)
    }
  }
  return {counts,chat,turn,
    offer:submit=>rejectReplay('auction',submit,/already leading|already passed|auction is closed/i),
    leave:submit=>rejectReplay('hunt',submit,/hunt has changed|hunt has ended/i)}
}
