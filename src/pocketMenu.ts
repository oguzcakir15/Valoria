import {money} from './goods.ts'

type ContractState={day:number;ready:boolean;due?:number;bidding?:boolean;quoted?:boolean}

export function contractHint({day,ready,due,bidding,quoted}:ContractState){
  if(due!=null)return due===day?'Due today':'Due Day '+due
  if(!bidding)return
  if(quoted)return ready?'Bid sealed':'Bid saved'
  if(!ready)return 'Bids open'
}

export type MenuState=ContractState&{
  done:boolean;available:number;unfinished?:string
}

export function pocketMenu(state:MenuState){
  const {day,done,ready,available,unfinished}=state
  const delivery=contractHint(state)??'Royal orders'
  const auction={name:'Auction Hall',hint:'Past lots'} as const
  const history={name:'History',hint:'Market prices'} as const
  // At the finish, Report and Standings move onto the main bar and the
  // Herald becomes an archive. There is no live inventory or ticket.
  return {
    featured:done?{name:'News',hint:'Herald archive'} as const:
      {name:'Inventory',hint:'Stock & finances',amount:money(available)} as const,
    ventures:[
      {name:'Businesses',hint:done?'Income ledger':'Costs & income'},
      {name:'Contracts',hint:done?'Royal orders':delivery},
      ...(done?[]:[auction])
    ] as const,
    records:done?[history,auction] as const:[
      {name:'Report',hint:day===1?'Today’s plans':'Your trades'},
      history,
      {name:'Standings',hint:'Player ranks'}
    ] as const,
    ticket:done||ready?undefined:unfinished
  }
}
