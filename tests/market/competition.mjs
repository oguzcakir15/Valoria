// Only used by the isolated campaign test. Each lineup includes a Crown player.
import assert from 'node:assert/strict'
import {sum} from '../../src/businessModel.ts'

export const lineups=['20','12','23','012','123','230','0123','1230','2301','3012','3210','1032']
export const policies=['solo','full','discount']

// Varying quote counts change how many random tie draws the database takes.
// Reset the shared random stream just before publication in this test DB only.
// The real news, tenders, trades, auctions and final scores still use the migrations.
export async function pairWorlds(db){
  await db.exec(`
    create function test_morning() returns trigger language plpgsql as $$
    begin
      perform setseed((current_setting('test.world')::int*64+new.market_day)/10000000.0);
      return new;
    end $$;
    create trigger test_morning before update of phase,market_day on public.valoria_rooms
      for each row execute function test_morning();
  `)
}

export function contractPrice(policy,style,index,day,seat){
  if(policy==='solo'&&style!=='Crown')return null
  // Rotate the target discount rather than reserving the cheapest quote for a style.
  return policy==='discount'?100-5*((index+day+seat)%4):100
}

// Reconstruct delivered stock at weighted average cost, including buy fees.
// Sales take units out at the same basis. Auctions clear after deliveries.
export function deliveryCosts(s,days){
  const stock=s.stock.map(()=>0),cost=s.stock.map(()=>0),delivered=new Map()
  function remove(i,n){
    assert.ok(n>0&&stock[i]>=n)
    const value=cost[i]*n/stock[i]
    stock[i]-=n
    cost[i]=stock[i]?cost[i]-value:0
    return value
  }
  for(let day=1;day<=days;day++){
    for(const o of s.orders){
      if(o.day!==day||!o.filled)continue
      const i=o.good-1
      if(o.side==='buy'){
        stock[i]+=o.filled
        cost[i]+=o.filled*o.price+o.fee
      }else remove(i,o.filled)
    }
    for(const t of s.contracts){
      if(t.mine&&t.due===day&&t.status==='delivered')delivered.set(t.day,remove(t.good-1,t.qty))
    }
    for(const a of s.auctions){
      if(a.day!==day||!a.mine)continue
      stock[a.good-1]+=a.quantity
      cost[a.good-1]+=a.price
    }
  }
  assert.deepEqual(stock,s.stock)
  return delivered
}

export function auditContracts(final,sheets,days){
  const costs=sheets.map(s=>deliveryCosts(s,days))
  return final.contracts.map(t=>{
    const bids=sheets.map(s=>s.contracts.find(c=>c.day===t.day))
    const offers=bids.map(b=>b.quote).filter(n=>n!=null)
    const winner=bids.findIndex(b=>b.mine)
    assert.equal(bids.filter(b=>b.mine).length,offers.length?1:0)
    assert.equal(t.status==='unawarded',offers.length===0)
    if(offers.length){
      assert.equal(t.payment,Math.min(...offers))
      assert.equal(bids[winner].quote,t.payment)
    }
    const cost=t.status==='delivered'?costs[winner].get(t.day):0
    assert.ok(Number.isFinite(cost))
    const net=t.status==='delivered'?t.payment-cost:t.status==='defaulted'?-t.bond-t.fine:0
    return {day:t.day,good:t.good,qty:t.qty,due:t.due,cap:t.cap,bids:offers.length,
      winner:t.winner,status:t.status,payment:t.payment,cost,net}
  })
}

export function compare(results){
  // Check every paired opportunity, including tenders which did not receive a bid.
  const schedule=r=>r.tenders.map(({day,good,qty,due,cap})=>[day,good,qty,due,cap])
  const paired=[]
  const reference=results.filter(r=>r.policy==='solo')
  assert.equal(results.length,reference.length*policies.length)
  for(const ref of reference){
    const matches=results.filter(r=>r.seed===ref.seed)
    assert.deepEqual(matches.map(r=>r.policy),policies)
    for(const r of matches){
      assert.deepEqual(schedule(r),schedule(ref))
      assert.equal(r.events,ref.events)
      assert.equal(r.lots,ref.lots)
    }
    // New bidders can pick up tenders the specialist would have skipped.
    // Compare the same lots as well as the average over all awarded contracts.
    for(const i of ref.tenders.keys()){
      const group=matches.map(r=>r.tenders[i])
      if(group.every(t=>t.bids))paired.push(group)
    }
  }
  assert.ok(paired.length)
  for(const [j,policy] of policies.entries()){
    const games=results.filter(r=>r.policy===policy)
    const all=games.flatMap(r=>r.tenders)
    const awards=all.filter(t=>t.bids)
    const crown=games.map(r=>r.scores.find(s=>s.style==='Crown'))
    const net=sum(awards.map(t=>t.net))
    const delivered=awards.filter(t=>t.status==='delivered')
    const matched=paired.map(group=>group[j])
    const mean=rows=>Math.round(sum(rows.map(t=>t.net))/rows.length)
    assert.ok(awards.length&&all.length)
    if(policy==='solo')assert.ok(awards.every(t=>t.bids===1&&t.winner==='Crown'))
    else assert.ok(awards.some(t=>t.bids>1))
    console.log(policy,JSON.stringify({
      games:games.length,tenders:all.length,bids:sum(all.map(t=>t.bids)),awarded:awards.length,
      contested:awards.filter(t=>t.bids>1).length,delivered:delivered.length,
      defaults:awards.length-delivered.length,losses:awards.filter(t=>t.net<0).length,
      payout:sum(delivered.map(t=>t.payment)),net:Math.round(net),netPerAward:mean(awards),
      matched:matched.length,matchedNetPerAward:mean(matched),
      crownAwards:awards.filter(t=>t.winner==='Crown').length,
      crownWins:sum(crown.map(s=>s.win)),crownMean:Math.round(sum(crown.map(s=>s.score))/games.length)
    }))
  }
}
