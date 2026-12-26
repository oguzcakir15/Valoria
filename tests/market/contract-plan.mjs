import assert from 'node:assert/strict'
import {deposit,fine,needs,estimate} from '../../src/contractPlan.ts'

const s={prices:[25,40],stock:[4,0]}
const book={stock:[4,0],basis:[75,0]}
const wood={good:2,qty:6}
const wheat={good:1,qty:3}
const buy=(qty,price_limit,good=2)=>({good,qty,price_limit,side:'buy'})
const plan=(t,orders,pay=360)=>estimate(s,t,orders,book,pay)

// A reserve is not a purchase. A refundable deposit is not an expense.
assert.equal(deposit(360),70)
assert.equal(fine(360),30)
assert.equal(needs(s,wood,[]).cover,300)
assert.equal(plan(wood,[]).profit,120)
assert.equal(plan(wood,[],195).profit,-45)
assert.equal(plan(wood,[]).short,6)
assert.equal(plan(wood,[buy(6,35)]).belowMarket,true)
assert.equal(needs(s,wood,[buy(6,35)]).cover,90)
assert.equal(plan(wood,[buy(6,35)]).short,0)
assert.equal(needs(s,wood,[buy(6,35)]).missing,6)
assert.equal(plan(wood,[buy(2,50)]).cost,260)
assert.equal(plan(wood,[buy(2,50)]).short,4)
assert.equal(plan(wood,[buy(6,100)]).profit,-245)
assert.equal(plan(wood,[buy(6,100)]).fees,5)
assert.equal(plan(wood,[buy(2,30,1)]).profit,120)

// Charge the delivered share of the average basis, including buy fees.
const stocked=plan(wheat,[],125)
assert.equal(stocked.cost,56.25)
assert.equal(stocked.profit,68.75)
assert.equal(stocked.breakEven,60)
const sale={good:1,side:'sell',qty:3,price_limit:40}
assert.equal(plan(wheat,[sale]).cost,68.75)
assert.equal(plan(wheat,[sale]).short,2)
assert.equal(plan(wheat,[buy(5,100,1)]).cost,193.33)
const fallback=estimate(s,wheat,[],{stock:[0,0],basis:[0,0]},125)
assert.equal(fallback.fallback,true)
assert.equal(fallback.cost,75)
for(let n=0;n<=12;n++)for(let p=5;p<=500;p+=5){
  const order=n?[buy(n,p)]:[]
  const x=plan(wood,order)
  assert.equal(x.short,Math.max(0,6-n))
  assert.equal(needs(s,wood,order).cover,Math.max(0,300-n*p))
  assert.equal(x.profit,Math.round((360-x.cost)*100)/100)
  assert.ok(x.breakEven>=x.cost&&x.breakEven<x.cost+5)
}
console.log('Contract estimates passed including 1,300 buy quantity and limit combinations.')
