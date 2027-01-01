import assert from 'node:assert/strict'
import {pocketMenu} from '../../src/pocketMenu.ts'

const names=items=>items.map(item=>item.name)
const state={day:1,done:false,ready:false,available:1805}
const first=pocketMenu(state)
assert.deepEqual(first.featured,{name:'Inventory',hint:'Stock & finances',amount:'£1,805'})
assert.deepEqual(names(first.ventures),['Businesses','Contracts','Auction Hall'])
assert.deepEqual(names(first.records),['Report','History','Standings'])
assert.equal(first.records[0].hint,'Today’s plans')
assert.equal(first.ticket,undefined)
const editing={...state,day:4,due:5,unfinished:'Spices'}
const away=pocketMenu(editing)
assert.equal(away.ticket,'Spices')
assert.equal(away.featured.amount,first.featured.amount)
assert.equal(away.ventures[1].hint,'Due Day 5')
assert.equal(away.records[0].hint,'Your trades')
const locked=pocketMenu({...editing,day:5,ready:true})
assert.equal(locked.ventures[1].hint,'Due today')
assert.equal(locked.ticket,undefined)
for(const ready of [true,false]){
  const end=pocketMenu({...editing,day:5,done:true,ready})
  assert.deepEqual(end.featured,{name:'News',hint:'Herald archive'})
  assert.deepEqual(names(end.ventures),['Businesses','Contracts'])
  assert.deepEqual(names(end.records),['History','Auction Hall'])
  assert.equal(end.ticket,undefined)
  assert.ok(!JSON.stringify(end).includes('Due today'))
}
console.log('Mobile destinations, cash, ticket, delivery and campaign archive checks passed')

for(const [fields,hint] of [
  [{},'Royal orders'],[{bidding:true},'Bids open'],
  [{bidding:true,quoted:true},'Bid saved'],[{bidding:true,ready:true},'Royal orders'],
  [{bidding:true,quoted:true,ready:true},'Bid sealed'],[{bidding:true,due:4},'Due Day 4'],
  [{bidding:true,quoted:true,due:1},'Due today'],[{bidding:true,done:true},'Royal orders']
])assert.equal(pocketMenu({...state,...fields}).ventures[1].hint,hint)
