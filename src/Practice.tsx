import {useEffect,useRef,useState} from 'react'
import {money} from './goods'
import {lessons,paid,practiceTrade,units,type Lesson} from './practiceDay'
import './practice.css'

type Page='Map'|'News'|'Trade'|'Orders'|'Report'
type Props={active:boolean;live:boolean;close:()=>void}
const firstLimit=(lesson:Lesson)=>lessons[lesson].limits[1]

export default function Practice({active,live,close}:Props){
  const [page,go]=useState<Page>('Map')
  const [lesson,select]=useState<Lesson>('buy')
  const [limit,setLimit]=useState<number>(firstLimit('buy'))
  const heading=useRef<HTMLHeadingElement>(null)
  const buy=lesson==='buy'
  const {quote,limits,close:price}=lessons[lesson]
  const {start,cash,stock,atLimit,filled,charge,net,profit}=practiceTrade(lesson,limit)
  const loss=profit!==null&&profit<0
  const side=buy?'Buy':'Sell'
  const bound=buy?'maximum':'minimum'
  const title={
    Map:'Your first trade',News:'The Valoria Herald',Trade:side+' wheat',Orders:'Review your order',
    Report:!filled?'Order missed':buy?'You bought the wheat':loss?'You sold at a loss':'You made a profit'
  }[page]

  function begin(next:Lesson){
    select(next)
    setLimit(firstLimit(next))
    go(next==='buy'?'Map':'Trade')
  }
  useEffect(()=>{
    if(!active||!heading.current)return
    const book=heading.current.closest('.book-page')
    if(book)book.scrollTop=0
    heading.current.focus({preventScroll:true})
  },[active,page,lesson])

  return <section className="lesson" aria-label="Practice market" data-page={page}>
    <div className="lesson-index">
      <span className="lesson-progress" aria-hidden="true">
        {(buy?['Map','News','Trade','Orders','Report']:['Trade','Orders','Report']).map(step=>
          <i key={step} data-current={step===page||undefined}/>)}
      </span>
      <b>Day {buy?1:2} · {page}</b><span>{live?'Practice · Timers still run':'Practice only'}</span>
    </div>
    <div className="lesson-sheet">
      <h3 ref={heading} tabIndex={-1}>{title}</h3>
      {page==='Map'&&<div className="lesson-map" role="group" aria-label="Practice landmarks">
        <button onClick={()=>go('News')}>News</button>
        <button onClick={()=>go('Trade')}>Trade</button>
      </div>}
      {page==='News'&&<div className="lesson-story">
        <div className="lesson-rider" aria-hidden/>
        <b>Late frost threatens the wheat fields</b>
      </div>}
      {page==='Trade'&&<>
        <div className="lesson-wheat"><b>{units} units of wheat</b><span>Opens at {money(quote)} each</span></div>
        <div className="lesson-prices" role="group" aria-label={buy?'Maximum per unit':'Minimum per unit'}>
          {limits.map(n=><button key={n} aria-pressed={n===limit} onClick={()=>setLimit(n)}>{money(n)}</button>)}
        </div>
        <div className="lesson-amount" role="status">
          {buy?'Cash reserved':'Minimum for both'} <b>{money(atLimit)}</b>
        </div>
      </>}
      {page==='Orders'&&<div className="lesson-ledger">
        <div><span>{side} {units} wheat</span><b>{money(limit)} {buy?'max':'min'} each</b></div>
        <div><span>{buy?'Cash reserved':'Stock reserved'}</span><b>{buy?money(atLimit):units+' wheat'}</b></div>
        <div><span>Cash available</span><b>{money(buy?start-atLimit:start)}</b></div>
      </div>}
      {page==='Report'&&<div className="lesson-ledger">
        <div><span>Wheat closed at</span><b>{money(price)} each</b></div>
        <div><span>{buy?'Paid':'Received'}</span><b>{money(Math.abs(net))}</b></div>
        <div><span>{stock} wheat in stock</span><b>{money(cash)} cash</b></div>
        {profit!==null&&<div className={profit<0?'lesson-loss':'lesson-win'}><span>{profit<0?'Loss':'Profit'}</span><b>{money(Math.abs(profit))}</b></div>}
      </div>}
    </div>
    <div className="lesson-instructions">
      {page==='Map'&&<>
        <p>Start with <b>{money(start)}</b> in practice money. The wealthiest merchant wins.</p>
        <p>Tap <b>News</b> at the tower for a tip, or go straight to <b>Trade</b> at the market.</p>
        <button className="lesson-link" onClick={close}>Skip practice</button>
      </>}
      {page==='News'&&<>
        <p>Wheat opens at <b>{money(quote)}</b>. Farmers fear a poor harvest. Merchants say their stores are full.</p>
        <p>A shortage could raise prices. Try a small order.</p>
        <button className="primary-action full" onClick={()=>go('Trade')}>Trade wheat</button>
        <button className="lesson-link" onClick={()=>go('Map')}>Back to map</button>
      </>}
      {page==='Trade'&&<>
        <p>{buy?'Choose the most you’ll pay per unit.':lesson==='drop'?'Grain ships arrive. Prices may fall. Set your minimum.':'Bakers are bidding for wheat. Set your minimum per unit.'}</p>
        <p className="limit-hint" aria-live="polite">
          If wheat closes {buy?'above':'below'} <b>{money(limit)}</b>, you keep your {buy?'cash':'wheat'}.
        </p>
        <button className="primary-action full" onClick={()=>go('Orders')}>Add {side.toLowerCase()} order</button>
        {buy?<button className="lesson-link" onClick={()=>go('News')}>Read the Herald</button>:
          <button className="lesson-link" onClick={()=>begin('buy')}>Start again</button>}
      </>}
      {page==='Orders'&&<>
        <p>Open <b>Orders</b> and confirm <b>End Day</b> to lock your choices, even if you skip trading.</p>
        <p>Prices settle once everyone is ready.</p>
        <button className="primary-action full" onClick={()=>go('Report')}>Confirm practice day</button>
        <button className="lesson-link" onClick={()=>go('Trade')}>Edit order</button>
      </>}
      {page==='Report'&&<>
        {!filled?<>
          <p>Wheat closed {buy?'above':'below'} your {money(limit)} {bound}. You kept your {buy?'cash':'wheat'}.</p>
          <p>Missed orders expire. Replay this day with a {buy?'higher maximum':'lower minimum'}.</p>
          <button className="primary-action full" onClick={()=>go('Trade')}>Try a different limit</button>
          <button className="lesson-link" onClick={close}>Finish practice</button>
        </>:buy?<>
          <p>Your limit was {money(limit)}. You paid {money(price)} each. A real order can also fill partly.</p>
          <p>Open <b>Report</b> after each close to see what traded.</p>
          <button className="primary-action full" onClick={()=>begin('sell')}>Day 2 · Sell your wheat</button>
          <button className="lesson-link" onClick={()=>begin('buy')}>Start again</button>
        </>:<>
          <p>You paid {money(paid)} and received {money(net)}. {price>limit?'You beat your minimum. ':''}Fees round to {money(charge)} here.</p>
          <p>{loss?'Selling below cost locks in a loss. You can also hold your stock.':'Check History for past prices before your next trade.'}</p>
          <button className="primary-action full" onClick={close}>Finish practice</button>
          <div className="lesson-replay">
            {lesson==='sell'&&<button className="lesson-link" onClick={()=>begin('drop')}>Try a price drop</button>}
            <button className="lesson-link" onClick={()=>begin('buy')}>Start again</button>
          </div>
        </>}
      </>}
    </div>
  </section>
}
