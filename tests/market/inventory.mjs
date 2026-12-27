import assert from 'node:assert/strict'
import {inventoryRows} from '../../src/stockLedger.ts'

const stock=[8,2,0,0,3,0], prices=[25,40,80,100,60,150]
const sale={good:1,qty:2,side:'sell',price_limit:35}
const buy={good:3,qty:4,side:'buy',price_limit:80}
const crown={good:1,qty:5}
const rows=inventoryRows(stock,prices,[sale,buy],crown)
assert.deepEqual(rows.map(r=>r.free),[1,2,0,0,3,0])
assert.deepEqual(rows.map(r=>r.value),[200,80,0,0,180,0])
assert.equal(rows[0].reserved,5)
assert.equal(rows[2].owned,0)
assert.equal(rows[2].order,buy)
assert.equal(inventoryRows(stock,prices,[buy],crown)[0].free,3)
assert.equal(inventoryRows(stock,prices,[sale])[0].free,6)
assert.equal(inventoryRows(stock,prices,[])[0].free,8)
const short=inventoryRows(stock,prices,[],{good:2,qty:4})[1]
assert.equal(short.reserved,2)
assert.equal(short.free,0)
assert.deepEqual(stock,[8,2,0,0,3,0])
console.log('Inventory reservations, pending buys, removals, short delivery and quote values passed.')
