import {useEffect,useRef,useState} from 'react'
import {BookOpen,ChevronRight,Compass,Newspaper,Scale,Wheat,X} from 'lucide-react'
import {money} from './marketInfo'
import {fee} from './trading'

const chapters=[
  ['Starting a match','Create a room and share the four digits privately, including any initial zero. Two to four players can play. Wait for everyone before the host starts. The code stops working once play begins. Return in the same browser to resume your guest session. Chat stays with the room.'],
  ['Room chat and price calls','Open chat while trading or after locking your orders. Everyone sees the same good. Choose Rise, Flat or Fall to draft a prediction about its closing price. Tap Send to share it. Price calls are optional and earn no points.\nKeep the wording to see how your call compares with other merchants. A tick marks the right direction at the close. Tap the next morning’s price change to open History. If a timed event starts, chat steps aside and keeps your draft.'],
  ['Haggling in chat','Tap Haggle with an empty message box. Choose a good, Buy or Sell and a price per unit. Tap Draft offer to review it. Only Send shares it with the room.\nUse Counter offer to answer a merchant at a different price. A message is a suggestion. It moves no stock or money. Each merchant must place their own orders in the Exchange before locking the day.'],
  ['Playing on a phone','Tap a landmark on the map, or close the map to see the navigation bar. Trade opens the price list. Tap a good for its order ticket. Orders shows your saved decisions and End Day. More opens the ledger, businesses, contracts, auction records and reports. Tap a good in News to compare sources. The book opens help for the current screen.'],
  ['Your first three days','Day 1 · Read the Herald, compare two sources and try a small order or skip. Confirm End Day either way.\nDay 2 · Open Report to see what traded. A missed order expires. Decide whether to try again at today’s price.\nDay 3 · Check History for price changes. If you own goods, compare your average cost with the price you could sell at. You can also hold them.'],
  ['Your daily report','Choose a day to see what actually traded. A buy can miss if the closing price exceeds your maximum. A sale can miss if it falls below your minimum. Eligible orders may share limited stock.\nCash is what you can spend before reservations. Wealth also counts stock and businesses. Open All prices & supply to check the rest of the market.'],
  ['Inventory and finances','Owned is your total stock. Free is what remains after saved sales and royal deliveries. A buy adds goods only after it fills. Select a good to see its quote. Businesses lists your holdings. Finances shows how much cash is reserved and what you have left.'],
  ['How to win','Start with £2,000 each. Finish with the highest wealth. Standings estimate wealth during play. At the finish, stock is sold at liquidation prices, businesses count for 85% of their combined cost rounded to £5, and unpaid debts reduce your score. Check Report for your transactions and History for closing prices.'],
  ['Orders and End Day','Select a good, choose Buy or Sell and enter units and a price in £5 steps. A buy sets your maximum, a sale sets your minimum. Add or update the order on your sheet. You can trade up to four different goods each day. Confirm End Day to lock the sheet, even when skipping a day. When everyone locks, each good clears at one price. Orders may fill partly or miss. Each trade costs 0.5% rounded to £5.'],
  ['Reading the market','Select a good to compare today’s two reports. A verified quote only describes the opening price. Check earlier News editions to see how forecasts turned out. A wider limit can help an order fill at a worse price. Check the cash difference before saving. Break-even estimates assume full orders and include fees. Compare your limit with up to five recent closing prices. The bars in History show units traded across the whole market, including background merchants. Even at a price you accept, you share available units with other eligible orders. Report shows whether you missed on price or received fewer units.'],
  ['Supply and scarcity','Background merchants can bring more or fewer goods to market. Shortages and surpluses can last several days. A surprise event can also affect tomorrow’s supply. After the close, check Report for all six goods or History for one good. The Exchange shows the latest run of settled days. On fair days the Herald announces supply for two goods. Other supply levels stay hidden until the close.'],
  ['Reading the kingdom map','Sun, mist and rain illustrate the Herald’s wheat outlook. Prices can still go either way. After you lock your orders, the lamps light up until the market closes.\nOne string of pennants means a fair is coming tomorrow. On fair day, tap the striped pavilion to see the goods. The parchment headline opens the relevant edition, including yesterday’s market surprises.\nPause beside the headline stops map motion only. Trading and event timers continue.'],
  ['Travelling fairs','Look for the red News sign on the map. The Herald names two goods a day before the fair. For one day the caravan brings extra supplies of one good and carries some of the other away. You could wait for more stock or buy ahead of a shortage. Prices can still move either way. Tap either good to view its ticket. An agent’s survey estimates ordinary supply before the fair.'],
  ['News and rumours','Compare merchants with regional suppliers. A verified ledger confirms the opening quote only. The crop forecast hints at wheat supplies. Surprise events appear after settlement. Under News, open Spy Report to investigate a good for £15 immediately. In Tavern, select a story and target to reserve £15 for End Day. Even widespread stories may be false. A survey may expose a planted story. Rumours influence prices through player decisions.'],
  ['Closing a gap','Check Standings for a private Guild estimate and a link to compare a royal bid when there is room in your budget. The example leaves room for a rise in supply costs. Other players may bid lower. Try a quote to edit the field, then save it separately. A quote does not buy the goods. Winning ends your Guild eligibility.'],
  ['Merchant Guild','In matches with the Guild, stay independent by buying no businesses and winning no royal contracts. A losing bid is fine. The Guild matches trading profit at the finish. Add Exchange sales and final stock liquidation, then subtract purchases, auction spending and trading fees. The bonus cannot exceed Exchange sales after fees or £20 per campaign day. No sales or no profit means no bonus.'],
  ['Businesses','Buy up to one business each day, three in total. Income starts the next morning and changes with the market. Estimated gain uses base income, closing value and extra maintenance. In 30-day games maintenance is charged every fifth morning. A last-day purchase earns no income.'],
  ['Royal contracts','Quote between half and all of the Crown budget in £5 steps. The lowest sealed quote wins. Ties are random. The winner puts down 20%. Compare affordable quotes to see how a lower bid changes profit and deposit. Selecting a row edits the amount. Save it separately. For a one-day deadline, consider buying early. With more time, waiting avoids buying for a losing bid. The supply reserve sets cash aside. Prepare an order, then add it on the exchange. Delivery happens after deadline-day trading, before the auction. Deliver to recover the deposit and collect payment. Miss and lose the deposit plus an 8% fine. Unpaid fines carry forward.'],
  ['Auctions','After trading, a timed auction may open. Bids cover the whole lot and cannot be withdrawn. Raise by at least £5 or pass for the rest of the auction. Late bids leave at least eight seconds to respond. The winner receives the goods for the next day. There is no final-day auction.'],
  ['Treasure Hunt','Stay online after Day 5, 8 or 15 in a 10-, 15- or 30-day game respectively. You have three minutes for three private puzzles and up to three different searches. Three mistakes on one puzzle switch you to practice. Among successful finders, fewest puzzle mistakes wins, then fewest wrong searches. Ties split the prize.'],
  ['The last three days','Look for the red banner on the map ledger or your order sheet. Tap it to see the standings. The lead is an estimate. Your final stock sale, any Guild bonus and the last trades can change the order.\nIn the Hall of Fame, choose a day to compare the last public estimates you saw in this tab. Finish returns to the official scores. A crown marks every winner.'],
  ['Results and rematches','First place can be shared. Only you see your detailed breakdown. Use the slider to review each day. Your browser remembers scores and ranks for up to 30 completed campaigns viewed by this guest. The inn links back to your most recent finish. Anyone at the results screen can host a fresh lobby. Join before the host starts. Each player begins again with £2,000 and the new room has its own chat.'],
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

export function Guide({initial,close}:{initial:GuideMode;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const page=useRef<HTMLDivElement>(null)
  const [mode,setMode]=useState(initial)
  const [sections]=useState(guideSections)
  const [step,setStep]=useState(0)
  const [limit,setLimit]=useState(20)
  const filled=limit>=25
  const units=2,paid=units*25,received=units*35
  const profit=received-paid-fee(received)-fee(paid)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  useEffect(()=>{if(page.current)page.current.scrollTop=0},[step,mode])
  return <dialog className="handbook" ref={dialog} aria-labelledby="guide-title" onCancel={close}
    onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="book-inner">
      <div className="book-top">
        <h2 id="guide-title"><Compass aria-hidden/> Merchant’s Guide</h2>
        <button onClick={close} aria-label="Close help"><X/></button>
      </div>
      <div className="book-tabs">
        <button aria-pressed={mode==='practice'} onClick={()=>setMode('practice')}><Scale size={17}/>Practice trade</button>
        <button aria-pressed={mode==='rules'} onClick={()=>setMode('rules')}><BookOpen size={17}/>Game rules</button>
      </div>
      <div ref={page} className="book-page">
        {mode==='rules'?sections.map(([name,body],i)=><details key={name} open={i===0}>
          <summary>{name}</summary>{body.split('\n').map((line,j)=><p key={j}>{line}</p>)}</details>):
        <>
          <div className="lesson-index">Step {step+1} of 3 <span>Example only · Live timers keep running</span></div>
          <div className="lesson" aria-live="polite">
            {step===0?<><h3>Read the morning news</h3>
              <p>You have £2,000. Your goal is to finish the campaign with more wealth than your rivals.</p>
              <div className="sample"><Newspaper/><div><b>Wheat · £20 a unit</b><em>Late frost threatens the harvest.</em></div></div>
              <p>A smaller harvest could push prices up. Reports can be wrong, so try a small order first.</p>
              <button className="primary-action full" onClick={()=>setStep(1)}>Try buying wheat <ChevronRight size={17}/></button>
            </>:step===1?<><h3>Choose your maximum</h3>
              <p>Buy two units of wheat. How much would you pay for each? The market sets the final price after everyone ends the day.</p>
              <div className="lesson-prices">{[20,25,30].map(price=>
                <button key={price} aria-pressed={limit===price} onClick={()=>setLimit(price)}>{money(price)}</button>)}</div>
              <div className="sample"><Wheat/><span>2 × {money(limit)} <b>· {money(limit*units)} reserved</b></span></div>
              <p>In a match, choose Add buy order, check your sheet and confirm End Day. That locks your orders.</p>
              <button className="primary-action full" onClick={()=>setStep(2)}>See practice result <ChevronRight size={17}/></button>
            </>:<><h3>{filled?'You bought two units':'The price passed your limit'}</h3>
              <p>Wheat closed at £25. {filled?'You paid £50 in total, even if you were willing to pay more.':'Your £20 limit protected your cash. You bought nothing and still have £2,000.'}</p>
              {filled?<><div className="sample"><Scale/><div><b>Sell both later at £35 each</b><em>£70 received − £50 paid = {money(profit)} profit</em></div></div>
                <p>That would leave you with £2,020. The fees round to £0 here. Real orders may fill only partly, and prices can fall.</p></>:
                <p>Try £25 or £30 to see a successful trade. A higher maximum gives you more chances to buy, but you might pay more.</p>}
              <button className="primary-action full" onClick={filled?close:()=>setStep(1)}>{filled?'Finish practice':'Try a different limit'}</button>
            </>}
          </div>
          {step>0&&<button className="text-action" onClick={()=>setStep(step-1)}>Back one step</button>}
        </>}
      </div>
    </div>
  </dialog>
}
