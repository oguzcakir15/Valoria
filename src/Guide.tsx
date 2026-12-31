import {lazy,Suspense,useLayoutEffect,useRef,useState} from 'react'
import {BookOpen,Compass,Scale,X} from 'lucide-react'

// Keep the rules usable even if a stale tab cannot fetch the practice desk.
const Practice=lazy(()=>import('./Practice').catch(()=>({default:PracticeUnavailable})))
function PracticeUnavailable(){
  return <p role="alert">Practice couldn’t load. Game rules are still available. Reload when you’re online to try again.</p>
}

const chapters=[
  ['Starting a match','Create a room and share the four digits privately, including any initial zero. Two to four players can play. Wait for everyone before the host starts. The code stops working once play begins. Return in the same browser to resume your guest session. On a phone, open chat from the top of the inn. Your conversation carries into the match.'],
  ['Room chat and price calls','Open chat while trading or after locking your orders. Everyone sees the same good. Choose Rise, Flat or Fall to draft a prediction about its closing price. Tap Send to share it. Price calls are optional and earn no points.\nKeep the wording to see how your call compares with other merchants. A tick marks the right direction at the close. Tap the next morning’s price change to open History. If a timed event starts, chat steps aside and keeps your draft.'],
  ['Haggling in chat','Tap Haggle with an empty message box. Choose a good, Buy or Sell and a price per unit. Tap Draft offer to review it. Only Send shares it with the room.\nUse Counter offer to answer a merchant at a different price. A message is a suggestion. It moves no stock or money. Each merchant must place their own orders in the Exchange before locking the day.'],
  ['Playing on a phone','Tap a landmark on the map, or close the map to see the navigation bar. Open Trade and tap a good. Turn your phone sideways to keep all six prices beside the ticket. All prices shows stock and daily changes. Rotate back at any time to keep editing.\nCheck the fee and total before adding your order. Orders shows your saved decisions and End Day. Tap a good in News to compare sources. The book opens help for the current screen.\nOpen More for Inventory and available cash. Ventures covers businesses, royal deliveries and auctions. Under Records, Report shows your trades, History shows prices and Standings shows the race.\nIf you leave an edited ticket, More lets you resume it. Save your order before switching goods or reloading.'],
  ['Your first three days','Day 1 · Read the Herald, compare two sources and try a small order or skip. Confirm End Day either way.\nDay 2 · Open Report to see what traded. A missed order expires. Decide whether to try again at today’s price.\nDay 3 · Check History for price changes. If you own goods, compare your average cost with the price you could sell at. You can also hold them.'],
  ['Your daily report','Choose a day to see what actually traded. On a landscape phone, switch between Orders, Accounts and Prices. Tap a good under Prices to see its history for that day. A buy can miss if the closing price exceeds your maximum. A sale can miss if it falls below your minimum. Eligible orders may share limited stock.\nOn yesterday’s report, tap Prepare ticket to try again with the unfilled units at today’s quote. Check the new price and quantity before adding the order. Only available stock or cash can be used.\nCash is what you can spend before reservations. Wealth also counts stock and businesses. On other screens, expand All prices & supply for the day’s closing quotes.'],
  ['Inventory and finances','Owned is your total stock. Free is what remains after saved sales and royal deliveries. A buy adds goods only after it fills. Turn your phone sideways to inspect a good, check its history or open a trade. Businesses lists your holdings. Finances shows how much cash is reserved and what you have left.'],
  ['How to win','Start with £2,000 each. Finish with the highest wealth. Standings estimate wealth during play. At the finish, stock is sold at liquidation prices, businesses count for 85% of their combined cost rounded to £5, and unpaid debts reduce your score. Check Report for your transactions and History for closing prices.'],
  ['Orders and End Day','Select a good, choose Buy or Sell and enter units and a price in £5 steps. A buy sets your maximum, a sale sets your minimum. Add or update the order on your sheet. You can trade up to four different goods each day. Confirm End Day to lock the sheet, even when skipping a day. When everyone locks, each good clears at one price. Orders may fill partly or miss. Each trade costs 0.5% rounded to £5.'],
  ['Reading the market','Select a good to compare today’s two reports. A verified quote only describes the opening price. Check earlier News editions to see how forecasts turned out. A wider limit can help an order fill at a worse price. Check the cash difference before saving. Break-even estimates assume full orders and include fees. Compare your limit with up to five recent closing prices. In History, tap the chart or drag the slider to inspect a day. Today’s quote opens the current ticket. The bars show units traded across the whole market, including background merchants. Even at a price you accept, you share available units with other eligible orders. Report shows whether you missed on price or received fewer units.'],
  ['Supply and scarcity','Background merchants can bring more or fewer goods to market. Shortages and surpluses can last several days. A surprise event can also affect tomorrow’s supply. After the close, check Report for all six goods or History for one good. The Exchange shows the latest run of settled days. On fair days the Herald announces supply for two goods. Other supply levels stay hidden until the close.'],
  ['Reading the kingdom map','Sun, mist and rain illustrate the Herald’s wheat outlook. Prices can still go either way. After you lock your orders, the lamps light up until the market closes.\nOne string of pennants means a fair is coming tomorrow. On fair day, tap the striped pavilion to see the goods. The parchment headline opens the relevant edition, including yesterday’s market surprises.\nPause beside the headline stops map motion only. Trading and event timers continue.'],
  ['Travelling fairs','Look for the red News sign on the map. The Herald names two goods a day before the fair. For one day the caravan brings extra supplies of one good and carries some of the other away. You could wait for more stock or buy ahead of a shortage. Prices can still move either way. Tap either good to view its ticket. An agent’s survey estimates ordinary supply before the fair.'],
  ['News and rumours','On a landscape phone, tap a good beside the headlines to compare sources. Tap Headlines to return to the front page.\nCompare merchants with regional suppliers. A verified ledger confirms the opening quote only. The crop forecast hints at wheat supplies. Surprise events appear after settlement. Under News, open Spy Report to investigate a good for £15 immediately. In Tavern, select a story and target to reserve £15 for End Day. Even widespread stories may be false. A survey may expose a planted story. Rumours influence prices through player decisions.'],
  ['Closing a gap','Turn your phone sideways to see the merchants beside your rank and the gap to first. Check Standings for a private Guild estimate and a link to compare a royal bid when there is room in your budget. The example leaves room for a rise in supply costs. Other players may bid lower. Try a quote to edit the field, then save it separately. A quote does not buy the goods. Winning ends your Guild eligibility.'],
  ['Merchant Guild','In matches with the Guild, stay independent by buying no businesses and winning no royal contracts. A losing bid is fine. The Guild matches trading profit at the finish. Add Exchange sales and final stock liquidation, then subtract purchases, auction spending and trading fees. The bonus cannot exceed Exchange sales after fees or £20 per campaign day. No sales or no profit means no bonus.'],
  ['Businesses','Turn your phone sideways to see all four businesses beside the selected charter. Tap an illustration to inspect it. Reserve or Switch changes your order sheet.\nBuy up to one business each day, three in total. Income starts the next morning and changes with the market. Estimated gain uses base income, closing value and extra maintenance. In 30-day games maintenance is charged every fifth morning. A last-day purchase earns no income.'],
  ['Royal contracts','On a landscape phone the decree and the bid sit side by side. Check the deadline and missed delivery cost before adding your quote.\nQuote between half and all of the Crown budget in £5 steps. The lowest sealed quote wins. Ties are random. The winner puts down 20%. Compare affordable quotes to see how a lower bid changes profit and deposit. Selecting a row edits the amount. Save it separately. For a one-day deadline, consider buying early. With more time, waiting avoids buying for a losing bid. The supply reserve sets cash aside. Prepare an order, then add it on the exchange. Delivery happens after deadline-day trading, before the auction. Deliver to recover the deposit and collect payment. Miss and lose the deposit plus an 8% fine. Unpaid fines carry forward.'],
  ['Auctions','After trading, a timed auction may open. Bids cover the whole lot and cannot be withdrawn. Use minimum updates your amount without bidding. Raise by at least £5 or pass for the rest of the auction. Late bids leave at least eight seconds to respond. The winner receives the goods for the next day. There is no final-day auction.'],
  ['Treasure Hunt','Stay online after Day 5, 8 or 15 in a 10-, 15- or 30-day game respectively. You have three minutes for three private puzzles and up to three different searches. Three mistakes on one puzzle switch you to practice. Among successful finders, fewest puzzle mistakes wins, then fewest wrong searches. Ties split the prize.'],
  ['The last three days','Look for the red banner on the map ledger or your order sheet. Tap it to see the standings. The lead is an estimate. Your final stock sale, any Guild bonus and the last trades can change the order.\nIn the Hall of Fame, choose a day to compare the last public estimates you saw in this tab. Finish returns to the official scores. A crown marks every winner.'],
  ['Results and rematches','First place can be shared. Only you see your detailed breakdown. Turn your phone sideways to switch between Winners, My score, Ledger and Rematch. In My score, tap the graph or drag the slider to review each day, then open the matching report. Your browser remembers scores and ranks for up to 30 completed campaigns viewed by this guest. The inn links back to your most recent finish. Anyone at the results screen can host a fresh lobby. Join before the host starts. Each player begins again with £2,000 and the new room has its own chat.'],
  ['If a player disconnects','Return using the original browser and profile. Avoid clearing site data. After ten minutes away, all remaining players may vote to abandon the game without a winner. A returning player cancels the vote.']
] as const

// Keep the appropriate rule first while a player switches between rules and practice.
const topics:Record<string,typeof chapters[number][0]>={
  Exchange:'Orders and End Day',News:'News and rumours',Inventory:'Inventory and finances',
  Standings:'Closing a gap',Report:'Your daily report',History:'Reading the market',Contracts:'Royal contracts',
  Businesses:'Businesses','Auction Hall':'Auctions',Hunt:'Treasure Hunt',Results:'Results and rematches',
  Welcome:'Your first three days',Lobby:'Starting a match'
}
function guideSections(){
  const scene=document.querySelector<HTMLElement>('[data-guide]')?.dataset.guide
  const topic=topics[scene??'']??'How to win'
  return [...chapters.filter(([name])=>name===topic),...chapters.filter(([name])=>name!==topic)]
}
export type GuideMode='practice'|'rules'

export function Guide({initial,close,live}:{initial:GuideMode;close:()=>void;live:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const page=useRef<HTMLDivElement>(null)
  const [mode,setMode]=useState(initial)
  const [sections]=useState(guideSections)
  const [started,start]=useState(initial==='practice')
  useLayoutEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useLayoutEffect(()=>{if(page.current)page.current.scrollTop=0},[mode])
  return <dialog className="handbook" ref={dialog} aria-labelledby="guide-title" onCancel={event=>{event.preventDefault();close()}}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="book-inner">
      <div className="book-top">
        <h2 id="guide-title"><Compass aria-hidden/> Merchant’s Guide</h2>
        <button onClick={close} aria-label="Close help"><X/></button>
      </div>
      <div className="book-tabs">
        <button aria-pressed={mode==='practice'} onClick={()=>{start(true);setMode('practice')}}><Scale size={17}/>Practice trade</button>
        <button aria-pressed={mode==='rules'} onClick={()=>setMode('rules')}><BookOpen size={17}/>Game rules</button>
      </div>
      <div ref={page} className="book-page" data-mode={mode}>
        {mode==='rules'&&sections.map(([name,body],i)=><details key={name} open={i===0}>
          <summary>{name}</summary>{body.split('\n').map((line,j)=><p key={j}>{line}</p>)}</details>)}
        {started&&<div hidden={mode!=='practice'}>
          <Suspense fallback={<p role="status">Opening the practice map…</p>}>
            <Practice close={close} live={live} active={mode==='practice'}/>
          </Suspense>
        </div>}
      </div>
    </div>
  </dialog>
}
