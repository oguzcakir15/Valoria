import assert from 'node:assert/strict'

// Count a comeback only if every eventual winner was strictly behind.
// Players tied for first at the checkpoint are already leading.
export function recoveryStats(game){
  const top=game.scores.map(s=>s.score).sort((a,b)=>b-a)
  const deficit=after=>{
    const row=game.path[after]
    return Math.max(...row)-Math.max(...row.filter((_,i)=>game.scores[i].win>0))
  }
  const awards=game.tenders.filter(t=>t.bids>0)
  return {
    behind:deficit(Math.floor(game.days/2)),late:deficit(Math.floor(2*game.days/3)),
    gap:top[0]-top[1],awards:awards.length,solo:awards.filter(t=>t.bids===1).length,
    losses:awards.filter(t=>t.net<0).length,defaults:game.failed,examples:game.examples
  }
}

export function compareRecovery(a,b){
  const throughHalf=Math.floor(a.days/2)+1
  for(const key of ['seed','days','world','benchmark','fairs','lots','events'])assert.deepEqual(a[key],b[key])
  assert.deepEqual(a.scores.map(p=>p.style),b.scores.map(p=>p.style))
  assert.deepEqual(a.path.slice(0,throughHalf),b.path.slice(0,throughHalf))
  const terms=g=>g.tenders.map(({day,due,good,qty,cap})=>[day,due,good,qty,cap])
  assert.deepEqual(terms(a),terms(b))
  return {seed:a.seed,days:a.days,before:recoveryStats(a),after:recoveryStats(b)}
}
