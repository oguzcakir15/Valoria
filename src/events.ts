import type {Sheet} from './Market'
import type {AuctionSheet} from './Auction'
import type {HuntSheet} from './Hunt'

export type Cue='wood'|'coins'|'bell'|'gavel'
// Null dismisses a superseded notice. A sound on its own leaves it in place.
export type Notice={sound:Cue;text?:string|null;timed?:boolean}
export type Snapshot=Sheet|AuctionSheet|HuntSheet

// Compare confirmed snapshots, never polling times, estimated deadlines or bids in progress.
export function marketNotice(old:Snapshot|null,next:Snapshot):Notice|null{
  if(!old||next.revision<old.revision)return null
  if('auction' in next){
    if(!('auction' in old)||old.day!==next.day)return {text:'Auction open · Bid or pass',sound:'gavel',timed:true}
    const me=next.auction.players.find(p=>p.mine)
    const led=old.auction.players.some(p=>p.mine&&p.leading)
    if(led&&me&&!me.leading&&!me.passed)return {text:'Outbid · The offer is now £'+next.auction.price,sound:'bell',timed:true}
    if(!led&&me?.leading)return {text:'You lead the auction',sound:'coins'}
    return null
  }
  if('hunt' in next){
    if(!('hunt' in old))return {text:'Treasure Hunt · The clock is running',sound:'bell',timed:true}
    if(next.hunt.turn===old.hunt.turn)return null
    if(next.hunt.status==='found')return {text:'Treasure found',sound:'coins'}
    if(next.hunt.stage>old.hunt.stage)return {text:'Clue unlocked',sound:'wood'}
    return null
  }
  if(next.phase==='results'){
    if(old.phase==='results')return null
    if(next.abandoned)return {text:'Match ended without a winner',sound:'wood'}
    const me=next.players.find(p=>p.mine)
    const won=me?.score!=null&&next.players.every(p=>p.score!=null&&p.score<=me.score!)
    return {text:'Final standings are ready',sound:won?'coins':'bell'}
  }
  if('auction' in old||'hunt' in old||next.day>old.day){
    const prize=next.treasure?.day===next.day-1&&next.treasure.award
    const lot=next.auctions.find(a=>a.day===next.day-1&&a.mine)
    const due=next.contracts.find(t=>t.mine&&t.status==='active'&&t.due===next.day)
    const fills=next.orders.filter(o=>o.day===next.day-1&&o.filled)
    const detail=due?'Royal delivery due today':prize?'Hunt award £'+prize:lot?'Auction won':
      fills.length?fills.length+(fills.length===1?' order filled or partly filled':' orders filled or partly filled'):'Market open'
    return {text:'Day '+next.day+' · '+detail,sound:prize||lot||fills.length?'coins':'bell'}
  }
  if(!old.ready&&next.ready)return {text:'Day '+next.day+' locked · Waiting for the others',sound:'gavel'}
  return null
}
