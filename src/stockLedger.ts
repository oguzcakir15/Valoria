import type {Order} from './liquidity'

// Orders settle together. A pending buy cannot supply a sale or a delivery yet.
export function inventoryRows(stock:number[],prices:number[],orders:Order[],
  contract?:{good:number;qty:number}){
  return stock.map((owned,i)=>{
    const good=i+1
    const due=contract?.good===good?contract.qty:0
    const reserved=Math.min(owned,due)
    const order=orders.find(o=>o.good===good)
    const forSale=order?.side==='sell'?order.qty:0
    return {good,owned,reserved,forSale,free:Math.max(0,owned-reserved-forSale),
      value:owned*prices[i],order}
  })
}
