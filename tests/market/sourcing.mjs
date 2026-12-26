import assert from 'node:assert/strict'
import {sum} from '../../src/businessModel.ts'

export const timings=['early','specialistWaits','rivalsWait','wait']
export const deadlines=['early','selective','wait']
export function waits(timing,style,lot){
  if(timing==='selective')return !!lot&&lot.due-lot.day>1
  return timing==='wait'||timing===(style==='Crown'?'specialistWaits':'rivalsWait')
}

// Split each good into ordinary and losing-bid inventory. Reduce them in
// proportion on sale or delivery, consistent with the ledger's average cost.
export function exposure(s,days,shouldWait,liquidation){
  const stock=s.stock.map(()=>0),tagged=s.stock.map(()=>0),basis=s.stock.map(()=>0)
  let spent=0,bought=0,losing=0
  function remove(i,n){
    assert.ok(n>0&&stock[i]>=n)
    const fraction=(stock[i]-n)/stock[i]
    tagged[i]*=fraction
    basis[i]*=fraction
    stock[i]-=n
  }
  for(let d=1;d<=days;d++){
    const bid=s.contracts.find(t=>t.day===d&&t.quote!=null)
    if(bid&&!bid.mine)losing++
    for(const o of s.orders){
      if(o.day!==d)continue
      const i=o.good-1
      if(o.side==='buy'&&bid?.good===o.good){
        assert.ok(!shouldWait(bid),'Deferred merchant bought the tender good on bid day')
        if(!bid.mine){
          const cost=o.price*o.filled+o.fee
          spent+=cost
          bought+=o.filled
          tagged[i]+=o.filled
          basis[i]+=cost
        }
      }
      if(o.side==='buy')stock[i]+=o.filled
      else if(o.filled)remove(i,o.filled)
    }
    for(const t of s.contracts){
      if(t.due===d&&t.mine&&t.status==='delivered')remove(t.good-1,t.qty)
    }
    for(const a of s.auctions)if(a.mine&&a.day===d)stock[a.good-1]+=a.quantity
  }
  assert.deepEqual(stock,s.stock)
  const recovered=sum(stock.map((n,i)=>n?liquidation[i]*tagged[i]/n:0))
  assert.ok(sum(basis)<=spent+1e-6&&sum(tagged)<=bought+1e-6)
  return {losing,bought,spent,held:sum(basis),recovered}
}

export function summarize(games){
  const players=games.flatMap(r=>r.scores)
  const awards=games.flatMap(r=>r.tenders).filter(t=>t.bids)
  const total=key=>Math.round(sum(players.map(p=>p.exposure[key])))
  const outcomes=lots=>({awards:lots.length,defaults:lots.filter(t=>t.status==='defaulted').length})
  const roles=[...new Set(players.map(p=>p.style))].sort()
  const standings=Object.fromEntries(roles.map(style=>{
    const seats=players.filter(p=>p.style===style)
    return [style,{seats:seats.length,wins:sum(seats.map(p=>p.win)),
      mean:Math.round(sum(seats.map(p=>p.score))/seats.length)}]
  }))
  return {
    games:games.length,turns:sum(games.map(r=>r.days*r.scores.length)),...outcomes(awards),
    meanNet:awards.length?Math.round(sum(awards.map(t=>t.net))/awards.length):null,
    losingPurchases:total('spent'),held:total('held'),recovered:total('recovered'),
    deadlines:[1,2,3].map(d=>outcomes(awards.filter(t=>t.due-t.day===d))),
    standings
  }
}

export function compareTiming(results,variants=timings){
  const rows=results.filter(r=>r.timing===variants[0])
  assert.ok(rows.length>0&&results.length===variants.length*rows.length)
  const schedule=r=>r.tenders.map(t=>[t.day,t.due,t.good,t.qty,t.cap])
  for(const row of rows){
    const group=results.filter(r=>r.seed===row.seed)
    assert.deepEqual(group.map(r=>r.timing),variants)
    for(const r of group){
      assert.deepEqual(schedule(r),schedule(row))
      assert.deepEqual(r.scores.map(s=>s.style),row.scores.map(s=>s.style))
      assert.equal(r.lots,row.lots)
      assert.equal(r.events,row.events)
    }
  }
  for(const timing of variants){
    const games=results.filter(r=>r.timing===timing)
    console.log(timing,JSON.stringify(summarize(games)))
  }
  console.log('Combined',JSON.stringify(summarize(results)))
}

// Optional sensitivity test in the disposable PGlite instance. Only change
// the budget before a tender opens, so reservation, bidding and settlement
// all see the same number. No production migration is involved.
export async function installBudgetTest(db){
  await db.exec(`
    create function test_budget() returns trigger language plpgsql as $$
    begin
      new.cap:=greatest(5,5*round(new.cap::numeric*current_setting('test.percent')::int/500));
      return new;
    end $$;
    create trigger test_budget before insert on valoria_private.tenders
      for each row execute function test_budget();
  `)
}

export function checkBudgets(results){
  const controls=results.filter(r=>r.percent===100)
  const cuts=results.filter(r=>r.percent===90)
  assert.ok(controls.length&&controls.length===cuts.length)
  for(const r of controls){
    const alt=cuts.find(c=>c.seed===r.seed&&c.timing===r.timing)
    assert.ok(alt)
    const reduced=r.tenders.map(t=>[t.day,t.due,t.good,t.qty,Math.max(5,5*Math.round(t.cap*9/50))])
    assert.deepEqual(alt.tenders.map(t=>[t.day,t.due,t.good,t.qty,t.cap]),reduced)
    assert.equal(alt.lots,r.lots)
    assert.equal(alt.events,r.events)
  }
  for(const group of [controls,cuts]){
    console.log('Budget %',group[0].percent)
    compareTiming(group)
  }
}
