import {money} from './goods.ts'

export type MenuState={
  day:number;done:boolean;ready:boolean;available:number;due?:number;unfinished?:string
}

export function pocketMenu({day,done,ready,available,due,unfinished}:MenuState){
  const delivery=due===day?'Due today':due!=null?'Due Day '+due:'Royal bids'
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
