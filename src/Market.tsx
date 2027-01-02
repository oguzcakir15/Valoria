import {huntNight} from './campaign'
import {bidKey,clearEdits,readEdits,saveEdits} from './ticketDraft'
import {contractHint} from './pocketMenu'
import {FairLink} from './Fair'
import {readRace,recordRace,saveRace,type RaceDay} from './race'
import {ClosingBell,PriceMove,CrownRace} from './ClosingBell'
import {publicRound,morningMove,type Call,type Round} from './priceCalls'
import {PocketNav} from './PocketNav'
import {eventClock,queueReads,watchPage} from './sync'
import {Results} from './Results'
import {FirstTurn,ReceiptLinks,useFirstVisit} from './Welcome'
import {firstClose,limitHint} from './firstTurn'
import {breakEvenSale,limitComparison,fee,minimumQuote} from './trading'
import {ticketCapacity} from './reorder'
import {Discovery,Hunt,HuntResult,type Treasure} from './Hunt'
import {Contracts,ContractNotice,activeContract,type Tender} from './Contracts'
import {guildEstimate} from './finish'
import {Ventures} from './Ventures'
import {deliveryWarning} from './venturePages'
import {StandingOptions} from './Opportunities'
import {bidExample,bidOutlook,deposit,needs,estimate} from './contractPlan'
import {Auction,AuctionHall,AuctionResult,type Receipt} from './Auction'
import {campaignNote,type Intel} from './Intelligence'
import {MarketSignals,News} from './News'
import {Change,opening,headline,type Edition} from './marketInfo'
import {Businesses} from './Businesses'
import {companies,sum,type BusinessBook} from './businessModel'
import {marketNotice,type Snapshot} from './events'
import {useSignal} from './Soundscape'
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {ArrowDownLeft,ArrowUpRight,X,Scale,Trash2,Coins,Feather,BookOpen,Map} from 'lucide-react'
import {supabase} from './client'
import type {Room} from './types'
import './market.css'
import {Ware} from './Catalogue'
import {Holdings,Inventory,StepField} from './Inventory'
import {Kingdom,startsOnMap} from './Kingdom'

import {accounts,History,Report,Connection,Standings,goods,money} from './Ledger'
import {Comparison,Fill} from './Fills'
import type {Side,Order,Trade,Close} from './liquidity'
import './mobileTrade.css'
import './landscape.css'
import './mobileLedger.css'
import './mobileRecords.css'
export type Sheet={
  guild?:{cap:number;bonus:number}|null
  treasure:Treasure|null
  contracts:Tender[];crownDebt:number
  auctions:Receipt[]
  intel:Intel
  news:Edition[]
  business:BusinessBook
  history:Close[];abandoned:boolean
  revision:number; day:number; phase:string; prices:number[]; stock:number[]
  cash:number; ready:boolean; orders:Trade[]
  players:{name:string;away:number;vote:boolean;wealth:number;mine:boolean;ready:boolean;score:number|null}[]
}

const reserve=(o:Order)=>{
  if(o.side==='sell')return 0
  const value=o.qty*o.price_limit
  return value+fee(value)
}
const total=(list:Order[])=>list.reduce((n,o)=>n+reserve(o),0)

type Social={unread:number;onMap:(visible:boolean)=>void;previousCall?:Call;posted:boolean}
type MarketProps=Social&{pocket:boolean;seats:string[];chat:React.MouseEventHandler<HTMLButtonElement>;online:boolean;enter:(id:string)=>Promise<void>;room:Room;userId:string;home:()=>void;practice:()=>void;onTimed:()=>void;onRound:(round:Round)=>void}
export default function Market({pocket,seats,chat,online,room,userId,home,practice,onTimed,onRound,enter,...social}:MarketProps){
  const [sheet,setSheet]=useState<Snapshot|null>(null)
  const [race,setRace]=useState(()=>readRace(userId,room.id,room.game_days))
  useEffect(()=>{
    if(!sheet||!('players' in sheet)||!('ready' in sheet))return
    const next=recordRace(race,sheet,room.game_days)
    if(next===race)return
    saveRace(userId,room.id,room.game_days,next)
    setRace(next)
  },[race,sheet,userId,room.id,room.game_days])
  const storage='valoria:draft:'+room.id+':'+userId
  useEffect(()=>{
    if(!sheet)return
    const closed=!('ready' in sheet)||sheet.ready||sheet.phase==='results'
    if(closed)clearEdits()
    try{
      const day=JSON.parse(localStorage.getItem(storage)??'null')?.day
      if(day<sheet.day||(day===sheet.day&&closed))localStorage.removeItem(storage)
    }catch{/* A stale or unreadable draft cannot override a confirmed turn. */}
  },[storage,sheet])
  const signal=useSignal()
  const previous=useRef<Snapshot|null>(null)
  useEffect(()=>{
    if(!sheet)return
    const event=marketNotice(previous.current,sheet)
    previous.current=sheet
    if(event){
      // Avoid covering the winning portrait or the chat button with a second announcement.
      const hall=sheet.phase==='results'&&document.querySelector('.finish-ranks')&&!document.querySelector('dialog[open]')
      const waiting='ready' in sheet&&sheet.ready&&sheet.phase==='in_game'&&
        document.querySelector('.exchange.pocket[data-page=orders] .closing-bell')
      const reward='treasure' in sheet&&sheet.treasure?.day===sheet.day-1&&document.querySelector('.discovery')
      if(hall||waiting||reward)signal({sound:event.sound,text:null})
      else signal(event)
    }
  },[sheet,signal])
  const [error,setError]=useState('')
  const wakeMarket=useRef<()=>void>(()=>{})
  const [presenceFailed,setPresenceFailed]=useState(false)
  const [checking,setChecking]=useState(false)
  const submitted=useRef(0)
  const revision=useRef(room.market_revision)
  useLayoutEffect(()=>{revision.current=room.market_revision},[room.market_revision])
  const [returning,setReturning]=useState(!online)
  useEffect(()=>{
    if(!online||room.phase!=='in_game')return
    let live=true,active=false,paused=false
    async function pulse(){
      if(paused||document.hidden||!navigator.onLine||active)return
      active=true
      try{
        const {error}=await supabase!.rpc('valoria_presence',{p_room:room.id})
        if(live)setPresenceFailed(!!error)
      }catch{if(live)setPresenceFailed(true)}finally{active=false}
    }
    void pulse()
    const interval=window.setInterval(pulse,15000)
    const stop=watchPage(()=>{
      if(paused){paused=false;void pulse()}
    },()=>{paused=true})
    return()=>{live=false;clearInterval(interval);stop()}
  },[room.id,room.phase,online])
  const bidding=sheet!=null&&'auction' in sheet
  const hunting=sheet!=null&&'hunt' in sheet
  useLayoutEffect(()=>{
    if(sheet)onRound(publicRound(room.id,sheet))
  },[room.id,sheet,onRound])
  // Close an obscuring dialog once when a timed event starts. Reopening
  // chat during that event keeps both the draft and a visible countdown.
  useLayoutEffect(()=>{if(bidding||hunting)onTimed()},[bidding,hunting,onTimed])
  useEffect(()=>{
    if(!online){setReturning(true);return}
    let live=true,paused=false,timer=0
    const visible=()=>live&&!paused&&!document.hidden&&navigator.onLine
    const load=queueReads(async signal=>{
      window.clearTimeout(timer)
      let pause=3000
      const turn=submitted.current
      try{
        const start=performance.now()
        const {data,error}=await supabase!.rpc('valoria_market',{p_room:room.id}).abortSignal(signal)
        if(signal.aborted||!visible()||turn!==submitted.current)return
        if(error){
          setError(error.code==='PGRST202'?'The market is awaiting its database update. Room chat is available.':error.message)
          return
        }
        if(data.auction||data.hunt){
          const event=data.auction??data.hunt
          const clock=eventClock(event.remaining,start,performance.now(),!!data.hunt)
          event.endsAt=clock.endsAt
          pause=clock.pause
        }else if(!data.history||!data.business||!data.news||!data.intel||!data.auctions||!data.contracts){
          setError('Updating market records…');return
        }else{
          pause=data.phase==='results'?0:data.ready?3000:15000
        }
        if(data.revision<Math.max(revision.current,previous.current?.revision??0)){pause=1500;return}
        setError('')
        // Live snapshots contain just the current lot. Keep this room’s
        // completed receipts available while bids and timer updates arrive.
        setSheet(last=>data.auction?{...data,auctions:last&&'auctions' in last?last.auctions:[]}:data)
        setReturning(false)
        setChecking(false)
      }catch{if(!signal.aborted&&visible()&&turn===submitted.current)setError('Market connection interrupted.')}
      finally{
        if(!signal.aborted&&visible()&&pause)timer=window.setTimeout(load,pause)
      }
    },visible)
    const wake=()=>{void load()}
    const stop=watchPage(()=>{paused=false;wake()},()=>{
      paused=true
      submitted.current++
      setReturning(true)
      window.clearTimeout(timer)
      load.cancel()
    })
    wakeMarket.current=wake
    return ()=>{
      live=false;window.clearTimeout(timer)
      wakeMarket.current=()=>{}
      stop();load.cancel()
    }
  },[room.id,online])
  // Room revisions trigger market reads. Unrelated chat or member changes do not.
  useEffect(()=>{wakeMarket.current()},[room.id,room.phase,room.market_revision,online])
  const blocked=!online||returning||!!error||checking
  const reload=()=>wakeMarket.current()
  // Only a read started after the action can release its controls.
  const verify=()=>{submitted.current++;setChecking(true);reload()}
  return <div className="market-scroll" data-guide={hunting?'Hunt':bidding?'Auction Hall':undefined}>
    {online&&presenceFailed&&!error&&room.phase==='in_game'&&<p role="status">Checking your connection to the room…</p>}
    {online&&error&&<p role="alert">{error} <button onClick={reload}>Retry</button></p>}
    {online&&!sheet&&!error&&<p>Opening the exchange…</p>}
    {sheet&&('hunt' in sheet?<Hunt blocked={blocked} h={sheet.hunt} room={room.id} refresh={verify}/>:
      'auction' in sheet?<Auction blocked={blocked} key={'lot-'+sheet.day} lot={sheet.auction} receipts={sheet.auctions??[]} room={room.id}
      refresh={verify}/>:<Exchange {...social} race={race} pocket={pocket} seats={seats} chat={chat} storage={storage} blocked={blocked} checking={checking} verify={verify} enter={enter} practice={practice} key={sheet.day+'-'+sheet.phase} s={sheet} room={room} userId={userId}
      refresh={reload} home={home}/>)}
  </div>
}

function Guild({s,cap}:{s:Sheet;cap:number}){
  const sales=sum(s.orders.filter(o=>o.side==='sell'&&o.filled).map(o=>o.filled!*o.price!-(o.fee??0)))
  return <details className="guild">
    <summary>Merchant Guild · up to {money(cap)}</summary>
    <p>Finish without buying a business or winning a royal contract. The Guild adds £1 to your final score for every £1 of trading profit, up to {money(cap)}.</p>
    <p>Add Exchange sales and final stock liquidation, then subtract purchases, auction spending and fees. The bonus cannot exceed your Exchange sales after fees.</p>
    <b>Limit from sales so far · {money(Math.min(cap,sales))}</b>
  </details>
}

// A single breakpoint for the open books. Keep the exchange and its
// drafts mounted while moving between a single page and a spread.
const widePhone=matchMedia('(orientation:landscape) and (min-width:510px) and (max-height:600px)')
function watchLayout(update:()=>void){
  widePhone.addEventListener('change',update)
  return ()=>widePhone.removeEventListener('change',update)
}

function Exchange({race,onMap,unread,previousCall,posted,pocket,seats,chat,s,room,userId,refresh,home,practice,enter,storage,blocked,checking,verify}:Social&{race:RaceDay[];pocket:boolean;seats:string[];chat:MarketProps['chat'];storage:string;blocked:boolean;checking:boolean;verify:()=>void;enter:MarketProps['enter'];s:Sheet;practice:()=>void;room:Room;userId:string;refresh:()=>void;home:()=>void}){
  const signal=useSignal()
  const horizontal=useSyncExternalStore(watchLayout,()=>widePhone.matches)
  const wide=pocket&&horizontal
  const [{orders:draft,business:planned,campaign:queued,story:draftStory,quote:offered},setDraft]=useState<{orders:Order[];business:number|null;campaign:number|null;story:number|null;quote:number|null}>(()=>{

    try{
      const saved=JSON.parse(localStorage.getItem(storage)??'null')
      if(saved?.day===s.day&&Array.isArray(saved.orders)){
        const id=saved.business
        const tip=saved.campaign
        const story=Number.isInteger(saved.story)&&saved.story>=1&&saved.story<=8?saved.story:null
        return {orders:saved.orders,story,quote:Number.isInteger(saved.quote)&&saved.quote>0?saved.quote:null,campaign:Number.isInteger(tip)&&tip>=1&&tip<=6?tip:null,business:Number.isInteger(id)&&id>=1&&id<=4?id:null}
      }
    }catch{/* Discard unreadable drafts. */}
    return {orders:[],business:null,campaign:null,story:null,quote:null}
  })
  const tender=s.contracts.find(t=>t.status==='open')
  const active=activeContract(s)
  const offer=bidKey(active?undefined:tender,offered)
  const scope=storage+':'+room.code
  const editable=s.phase==='in_game'&&!s.ready
  // Only the first confirmed snapshot can restore fields. Ordinary polls
  // must never replace a player's input or add it to the saved plan.
  const [resume]=useState(()=>editable?readEdits(scope,s.day,draft,offer):null)
  const [good,setGood]=useState(resume?.ticket?.good??draft[0]?.good??1)
  const [side,setSide]=useState<Side>(resume?.ticket?.side??draft[0]?.side??'buy')
  const [quantity,setQuantity]=useState(resume?.ticket?.quantity??String(draft[0]?.qty??1))
  const [limit,setLimit]=useState(resume?.ticket?.limit??String(draft[0]?.price_limit??s.prices[0]))
  const [reportDay,setReportDay]=useState<number|null>(resume?.ticket?.reportDay??null)
  const [saving,setBusy]=useState(false)
  const busy=saving||checking
  const [error,setError]=useState('')
  const done=s.phase==='results'
  const [panel,setPanel]=useState(resume?.contracts?'Contracts':'Exchange')
  const [charter,setCharter]=useState<number>()
  useEffect(()=>{if(panel!=='Businesses')setCharter(undefined)},[panel])
  const [inventoryTarget,setInventoryTarget]=useState<number|null>(null)
  const [reportStart,setReportStart]=useState<number>()
  const [historyTarget,setHistoryTarget]=useState<{index:number;visit:number;day?:number}>({index:0,visit:0})
  const move=morningMove(s.day,s.history,previousCall)
  function seeHistory(index:number,day?:number){
    setHistoryTarget(t=>({index,visit:t.visit+1,day}))
    if(mapOpen)leaveMap('History')
    else visit('History')
  }
  useEffect(()=>{
    if(panel!=='Inventory')setInventoryTarget(null)
    if(panel!=='History'&&historyTarget.visit)setHistoryTarget({index:0,visit:0})
  },[panel,historyTarget.visit])
  const [page,setPage]=useState<'prices'|'ticket'|'orders'>(s.ready?'orders':resume?.ticket?'ticket':'prices')
  const reviewing=panel==='Exchange'&&page==='orders'&&!done
  const screen=pocket&&panel==='Exchange'?page:panel
  useLayoutEffect(topOfDesk,[done,screen])
  useEffect(()=>{if(s.ready)setError('')},[s.ready])
  useLayoutEffect(()=>{
    if(s.ready&&reviewing&&pocket)topOfDesk()
  },[s.ready,reviewing,pocket])
  const locked=s.orders.filter(o=>o.filled===null)
  const [newsPage,setNewsPage]=useState('Herald')
  const [edition,choose]=useState<number>()
  function showNews(page:string,day?:number){
    setNewsPage(page)
    choose(day)
  }
  // The previous day's map and More menu unmount with its exchange.
  // Persistent dialogs (chat, guide, settings) must stay on top.
  const rewardKey=storage+':hunt:'+s.treasure?.day
  const [showReward,setShowReward]=useState(()=>{
    if(done||s.treasure?.day!==s.day-1)return false
    try{return sessionStorage.getItem(rewardKey)!=='seen'}catch{return true}
  })
  const [mapOpen,setMapOpen]=useState(()=>!done&&!resume?.ticket&&!resume?.contracts&&startsOnMap()&&!document.querySelector('dialog[open]:not(.kingdom,.pocket-menu)'))
  const {show,dismiss:dismissTips}=useFirstVisit(userId,s.day)
  const tips=show&&s.day===1&&!done
  const huntTonight=s.day===huntNight[room.game_days]
  // After turning the phone, a selected item can be several rows down the
  // portrait page. Keep it clear of the fixed header and navigation bar.
  const lastWide=useRef(wide)
  useLayoutEffect(()=>{
    if(wide===lastWide.current)return
    lastWide.current=wide
    if(!pocket||mapOpen||document.querySelector('dialog[open]'))return
    const book=document.querySelector('.exchange.pocket :is(.companies,.contracts,.gazette,.merchant-book,.price-history,.daily-report,.standings-book,.finish)')
    if(!book)return
    const expanded=book.querySelector('details[open]:is(.quote-options,.compare-charters,.charter-rules,.reserve-help),.contract-estimate details[open]')
    if(wide&&!expanded){topOfDesk();return}
    const selected=book.querySelector('[data-current-page=true]')
    const target=expanded?.querySelector('summary')??selected?.firstElementChild??book.querySelector('.herald-list details[open],.charter-list details[open],.quote-fields,.supply-advice,.goods-picker [aria-pressed=true],.merchant-book [aria-selected=true]')
    if(!target)return
    const rect=target.getBoundingClientRect()
    if(rect.top<64||rect.bottom>window.innerHeight-75)target.scrollIntoView({block:'center'})
  },[wide,pocket,mapOpen])
  const mapButton=useRef<HTMLButtonElement>(null)
  function visit(place:string,day?:number){
    setConfirm(false)
    if(place==='Map'){setMapOpen(true);return}
    if(place==='Orders'){
      setPanel('Exchange')
      setPage('orders')
      if(!pocket)jumpTo('#order-list')
      else if(reviewing)topOfDesk()
      return
    }
    if(place==='Exchange')setPage('prices')
    if(place==='Report')setReportStart(day)
    const shortcut=place==='Tavern'||place==='Spy Report'
    showNews(shortcut?place:'Herald',day)
    setPanel(shortcut?'News':place)
    topOfDesk()
  }
  function topOfDesk(){
    document.querySelector('.market-scroll')?.scrollTo(0,0)
    window.scrollTo(0,0)
  }
  function leaveMap(destination?:string,day?:number){
    setMapOpen(false)
    if(destination)visit(destination,day)
    if(!pocket&&destination!=='Orders')requestAnimationFrame(()=>{
      mapButton.current?.focus({preventScroll:true})
      mapButton.current?.scrollIntoView({block:'nearest'})
    })
  }
  const [confirm,setConfirm]=useState(false)
  useEffect(()=>{if(blocked||s.ready)setConfirm(false)},[blocked,s.ready])
  // On a short screen the two buttons can occupy the same spot. A second
  // tap on End Day must not also commit a player's decisions.
  const [canConfirm,setCanConfirm]=useState(false)
  useEffect(()=>{
    if(!confirm||!pocket){setCanConfirm(false);return}
    const timer=window.setTimeout(()=>setCanConfirm(true),400)
    return ()=>window.clearTimeout(timer)
  },[confirm,pocket])
  const last=s.orders.filter(o=>o.filled!==null&&o.day===s.day-1)
  const orders=s.ready?locked:draft
  const chosen=done?null:s.ready?s.business.pending:planned
  const estimateGuild=guildEstimate(s)
  const guild=estimateGuild?s.guild:null
  // A reserved purchase already gives up the bonus. Don't charge it again
  // when assessing a contract on the same order sheet.
  const bidGuild=chosen?null:estimateGuild
  const price=chosen?s.business.costs[chosen-1]:0
  const campaign=s.intel.campaigns[0]
  const target=done?null:s.ready?(campaign?.outcome===null?campaign.good:null):queued
  const story=target?(s.ready?campaign?.story??null:draftStory):null
  const rumourFee=target?15:0
  const [quoteText,setQuoteText]=useState<string|null>(resume?.bid??null)
  const [quoteEdited,setQuoteEdited]=useState(resume?.bid!==undefined)
  const quote=tender?(s.ready?tender.quote:offered):null
  const contractState={day:s.day,due:active?.due,bidding:!!tender,quoted:quote!=null,ready:s.ready}
  const invalidQuote=!s.ready&&tender&&quote!=null&&(quote<minimumQuote(tender.cap)||quote>tender.cap||quote%5!==0)
  const hold=(list:Order[])=>quote&&tender?deposit(quote)+needs(s,tender,list).cover:0
  const commitment=hold(orders)
  const reservations=[total(orders),price,rumourFee,commitment]
  const reserved=sum(reservations)
  const available=s.cash-reserved
  const example=tender&&!done&&!active&&!s.ready&&!quote&&!blocked?
    bidExample(s,tender,orders,available):null
  function reviewContract(){
    visit('Contracts')
    requestAnimationFrame(()=>{
      const el=document.querySelector<HTMLDetailsElement>('.contracts .quote-options')
      if(el&&example){
        el.open=true
        jumpTo('.quote-options summary')
      }else jumpTo('.supply-advice')
    })
  }
  const morning=s.business.log.find(row=>row.day===s.day)
  const actions=[orders.length?orders.length+(orders.length===1?' order':' orders'):'',
    chosen?companies[chosen-1]+' ('+money(price)+')':'',target?goods[target-1]+' rumour (£15)':'',quote?'sealed quote ('+money(quote)+')':''].filter(Boolean).join(' + ')
  const sale=s.auctions.find(x=>x.day===s.day-1)
  const fair=s.news.find(n=>n.day===s.day)?.fair
  const latest=s.news.find(n=>n.day===(done&&!s.abandoned?s.day:s.day-1))
  const ready=s.players.filter(p=>p.ready).length
  const candidate={good,side,qty:Number(quantity),price_limit:Number(limit)}
  const others=draft.filter(o=>o.good!==good)
  const previous=s.day===2?opening.prices:s.history.find(h=>h.day===s.day-2)?.prices
  const ledger=accounts(s,s.day-1)
  const unsavedQuote=editable&&offer!==null&&quoteEdited&&quoteText!=null&&Number(quoteText)!==quote
  const warning=confirm?deliveryWarning(s,active,orders):undefined
  const reviewLot=active??(quote?tender:null)
  const delivery=reviewLot?estimate(s,reviewLot,orders,ledger,active?.payment??quote??0):null
  const outlook=quote&&tender&&!active?bidOutlook(s,tender,orders,quote,bidGuild?.bonus??0):null
  const owned=s.stock[good-1]
  const average=owned&&owned===ledger.stock[good-1]?ledger.basis[good-1]/owned:null
  const gross=candidate.qty*candidate.price_limit
  const existing=orders.find(o=>o.good===good)
  // A prepared one-unit buy can look exactly like an untouched ticket.
  const changed=editable&&(reportDay!==null||side!==(existing?.side??'buy')||candidate.qty!==(existing?.qty??1)||
    candidate.price_limit!==(existing?.price_limit??s.prices[good-1]))
  useLayoutEffect(()=>{
    if(!editable)return
    saveEdits(scope,s.day,draft,offer,{
      ticket:changed?{good,side,quantity,limit,reportDay}:undefined,
      bid:unsavedQuote?quoteText:undefined,contracts:panel==='Contracts'
    })
  },[editable,scope,s.day,draft,offer,changed,good,side,quantity,limit,reportDay,unsavedQuote,quoteText,panel])
  const receipt=show&&s.day===2&&!done&&!actions&&!s.ready&&s.history.some(c=>c.day===1)?
    firstClose(s.orders):undefined
  function inspect(item:number){
    setInventoryTarget(item)
    if(mapOpen)leaveMap('Inventory')
    else openInventory()
  }
  function fits(order:Order){
    const list=[...draft.filter(o=>o.good!==order.good),order]
    return total(list)+price+rumourFee+hold(list)<=s.cash
  }
  const capacity=(order:Order)=>ticketCapacity(order,s.stock,active,fits)
  const validLimit=Number.isInteger(candidate.price_limit)&&candidate.price_limit>=5&&candidate.price_limit<=100000&&candidate.price_limit%5===0
  const maximum=validLimit&&others.length<4?capacity(candidate).max:0
  const problem=others.length>=4?'Remove an order to trade another good.':
    !Number.isInteger(candidate.qty)||candidate.qty<1||candidate.qty>1000?'Enter 1–1,000 whole units.':
    !validLimit?'Use a £5 step, from £5 to £100,000.':
    side==='sell'&&candidate.qty>s.stock[good-1]?'You do not own enough units.':
    side==='sell'&&active?.good===good&&candidate.qty>s.stock[good-1]-active.qty?'Stock reserved for royal delivery.':
    !fits(candidate)?'Insufficient cash after fees and reservations.':''
  const comparison=problem?null:limitComparison(side,candidate.qty,candidate.price_limit,s.prices[good-1])
  const lotCost=side==='buy'?reserve(candidate):average===null?null:average*candidate.qty
  const floor=problem||lotCost===null||(side==='buy'&&s.day===room.game_days)?null:
    breakEvenSale(candidate.qty,lotCost)
  function save(list:Order[],business=planned,campaign=queued,bid=quote,template=draftStory){
    const story=campaign?template:null
    signal({sound:'wood'})
    setConfirm(false);setDraft({orders:list,business,campaign,story,quote:bid})
    try{localStorage.setItem(storage,JSON.stringify({day:s.day,orders:list,business,campaign,story,quote:bid}))}
    catch{setError('Draft kept in this tab only. Reloading may lose your changes.')}
  }
  function removeOrder(g:number){
    const remaining=draft.filter(o=>o.good!==g)
    save(remaining)
    if(g===good)pick(g,remaining)
  }
  function pick(g:number,list:Order[]=orders){
    setReportDay(null)
    const order=list.find(o=>o.good===g)
    setConfirm(false);setGood(g);setLimit(String(order?.price_limit??s.prices[g-1]))
    setQuantity(String(order?.qty??1));setSide(order?.side??'buy')
  }
  function jumpTo(selector:string){
    requestAnimationFrame(()=>{
      const el=document.querySelector<HTMLElement>(selector)
      el?.focus({preventScroll:true})
      el?.scrollIntoView({block:'start'})
    })
  }
  function openInventory(){
    setConfirm(false)
    setPanel('Inventory')
    if(!pocket)requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.merchant-book [aria-selected=true]')?.focus({preventScroll:true}))
  }
  function backToTicket(){
    setConfirm(false)
    setPanel('Exchange')
    setPage('ticket')
    if(pocket)requestAnimationFrame(()=>document.querySelector<HTMLElement>('.order-ticket')?.focus({preventScroll:true}))
    else jumpTo('.order-ticket')
  }
  function prepare(order:Order){
    if(done||s.ready||busy||blocked||changed||draft.length>=4||draft.some(o=>o.good===order.good))return
    setReportDay(s.day-1)
    setGood(order.good)
    setSide(order.side)
    setQuantity(String(order.qty))
    setLimit(String(order.price_limit))
    backToTicket()
  }
  function canReplaceTicket(id:number,units?:number){
    if(!pocket||s.ready||!changed||(good===id&&units==null))return true
    return window.confirm('Discard your unsaved '+goods[good-1]+' changes and open the '+goods[id-1]+' ticket?')
  }
  function tradeGood(id:number){
    if(!canReplaceTicket(id))return
    if(id!==good)pick(id)
    setConfirm(false)
    if(pocket&&page==='ticket')topOfDesk()
    setPage('ticket')
    if(!pocket&&document.querySelector('.return-prices')?.getClientRects().length)jumpTo('.order-ticket')
  }
  function openQuote(id:number,units?:number){
    if(!canReplaceTicket(id,units))return
    if(id!==good||units!=null)pick(id)
    if(units!=null)setQuantity(String(units))
    setPanel('Exchange')
    setPage('ticket')
    if(pocket)return
    requestAnimationFrame(()=>{
      const quote=units!=null?document.querySelector<HTMLInputElement>('.market-fields input'):document.getElementById('quote-'+id)
      quote?.focus({preventScroll:true})
      quote?.scrollIntoView({block:'center'})
    })
  }
  async function returnToLobby(){
    if(!window.confirm('Return everyone to the lobby? This ends the match and gives the room a new code.'))return
    setBusy(true)
    try{
      const {error}=await supabase!.rpc('valoria_end_test_match',{p_room:room.id})
      if(error)setError(error.message)
      else save([],null,null,null)
    }finally{setBusy(false)}
  }
  const surveyInterrupted='Survey reply interrupted. Check your reports before trying again.'
  useEffect(()=>{
    if(s.intel.surveys[0]?.day===s.day&&error===surveyInterrupted)setError('')
  },[s.day,s.intel.surveys,error])
  async function investigate(id:number){
    if(blocked||busy||s.ready||available<15)return
    setBusy(true);setError('')
    try{
      const {error,status}=await supabase!.rpc('valoria_investigate',{p_room:room.id,p_day:s.day,p_good:id})
      if(error)setError(status===0?surveyInterrupted:error.message)
    }catch{setError(surveyInterrupted)}finally{verify();setBusy(false)}
  }
  async function submit(){
    if(busy||blocked||s.ready)return
    setBusy(true);setError('')
    const uncertain='The server still shows this day as open. Review your draft and confirm again.'
    try{
      const {error,status}=await supabase!.rpc('valoria_lock_day',{
        p_room:room.id,p_day:s.day,p_orders:draft,p_business:chosen,p_campaign:target,p_quote:quote,...(story?{p_story:story}:{})
      })
      if(error)setError(status===0?uncertain:error.message)
    }catch{setError(uncertain)}
    finally{setConfirm(false);verify();setBusy(false)}
  }
  if(showReward&&s.treasure&&!done)return <Discovery t={s.treasure} sale={sale} proceed={()=>{
    try{sessionStorage.setItem(rewardKey,'seen')}catch{/* Still dismiss in this tab. */}
    setMapOpen(startsOnMap())
    setShowReward(false)
  }}/>
  const atMarket=panel==='Exchange'&&!done
  const resultsOpen=panel==='Exchange'&&done
  const inHall=resultsOpen&&!s.abandoned
  const inBook=panel==='Inventory'&&!done
  const scene=atMarket?' trading':inBook?' treasury':inHall?' hall':''
  const firstTrade=atMarket&&tips&&!s.ready
  const cue=panel==='Contracts'&&unsavedQuote?'Unsaved quote':
    atMarket&&changed&&(!pocket||page==='ticket')&&(!firstTrade||resume?.ticket)?'Unsaved ticket':
    firstTrade&&pocket&&page!=='prices'?
    page==='ticket'?limitHint(side,candidate.price_limit):confirm?'Confirm your day':actions?'Review your plan':'Trade or skip':null
  const deliveryAlert=warning&&<div className="delivery-warning">
    <p role="alert">{warning}</p>
    <button type="button" className="book-action" disabled={busy} onClick={reviewContract}>Check delivery</button>
  </div>
  const addOrder=<button className="add-order" disabled={busy||!!problem}>{others.length<draft.length?'Update':'Add'} {side} order</button>
  const tradeTools=<div className="trade-tools">
    <button type="button" disabled={busy||!maximum} onClick={()=>{setQuantity(String(maximum));setConfirm(false)}}>Max units · {maximum}</button>
    {candidate.price_limit!==s.prices[good-1]&&<button type="button" disabled={busy}
      onClick={()=>{setLimit(String(s.prices[good-1]));setConfirm(false)}}>Use quote · {money(s.prices[good-1])}</button>}
    {average!==null&&<span>Avg cost {money(average)} / unit</span>}
  </div>
  return <>
    {pocket&&!mapOpen&&<PocketNav panel={panel} done={done} reviewing={reviewing} count={orders.length}
      {...contractState} available={available} visit={visit} resume={backToTicket}
      unfinished={changed&&screen!=='ticket'?goods[good-1]:undefined}/>}
    {!(wide&&inHall)&&<div className="section-strap"><span>{s.abandoned?'Match abandoned':done?'Final standings':'Day '+s.day+' of '+room.game_days}</span>
      {cue?<span className="first-cue">{cue}</span>:
        <span className="journey" aria-hidden>{Array.from({length:room.game_days},(_,i)=><i key={i} className={i<s.day?'lit':''}/>)}</span>}
      {atMarket&&(!pocket||page==='prices')&&<button className="notices-link" onClick={()=>jumpTo('.desk-notices')}>{receipt?'Day 1 result':'Day notices'}</button>}
      <span>{done?'Market closed':ready+' / '+s.players.length+' ready'}</span></div>}
    <section className={'parchment exchange'+scene+(pocket?' pocket':'')+(wide?' wide-phone':'')} data-page={atMarket?page:undefined}>
      {!inHall&&(!pocket||inBook&&!wide||atMarket&&page==='prices')&&<div className="market-title">
        {!done&&!pocket&&(panel==='Businesses'||panel==='Contracts')&&<button className="sheet-link" onClick={()=>visit('Orders')}>Back to orders</button>}
        {atMarket&&<button className="sheet-link" onClick={()=>pocket?openInventory():jumpTo('#order-list')}>{pocket?'Inventory':'Orders · '+orders.length+'/4'}</button>}
        <h1>{!scene&&<Scale size={22}/>} {inBook?'Inventory & Finances':atMarket?(firstTrade&&pocket&&!actions?'Pick a good':'Marketplace'):s.abandoned?'Match ended':done?'The final reckoning':'Merchant Exchange'}</h1>
        {!inBook&&<div className="cash"><Coins aria-hidden size={19}/>Cash <strong>{money(s.cash)}</strong></div>}
      </div>}
      <Connection s={s} room={room.id} refresh={refresh}/>
      {!pocket&&<nav aria-label="Market views" className="views">
        {['Exchange','News','Businesses','Contracts','History','Report','Standings'].map(tab=>
          <button key={tab} aria-pressed={panel===tab} onClick={()=>{setConfirm(false);showNews('Herald');setPanel(tab)}}>
            {tab==='Exchange'&&done?'Results':tab}</button>)}
        {!done&&<button className="find-book" aria-pressed={inBook} onClick={openInventory}><BookOpen aria-hidden size={15}/> Inventory</button>}
        {!done&&<button className="open-map" ref={mapButton} aria-haspopup="dialog"
          onClick={()=>{setConfirm(false);setMapOpen(true)}}><Map size={16} aria-hidden/> Map</button>}
      </nav>}
      {mapOpen&&!done&&<Kingdom castle={blocked?undefined:contractHint(contractState)} s={s} days={room.game_days} actions={actions} available={available}
        unread={unread} onMap={onMap} move={move} call={previousCall} history={seeHistory}
        receipt={receipt} inspect={inspect} resume={changed&&!s.ready?()=>{setMapOpen(false);backToTicket()}:undefined}
        tips={tips} practice={practice} dismiss={dismissTips} last={last} huntTonight={huntTonight}
        blocked={blocked} visit={leaveMap} close={()=>leaveMap()} chat={chat}/>}
      {!resultsOpen&&<div key={panel} className="panel-change" data-guide={panel!=='Exchange'?panel:
        tips&&page==='prices'&&!actions&&!s.ready?'Welcome':'Exchange'}>
      {inBook?<Inventory wide={wide} initial={inventoryTarget??good-1} history={seeHistory} s={s} orders={orders} chosen={chosen} available={available} reservations={reservations}
        select={id=>{if(!canReplaceTicket(id))return;if(id!==good)pick(id);backToTicket()}} ticket={pocket?()=>visit('Orders'):backToTicket}
        businesses={()=>visit('Businesses')}/>:
        panel==='Auction Hall'?<AuctionHall s={s}/>:panel==='News'?<News wide={wide} pocket={pocket} s={s} page={newsPage} day={edition??s.news[0]?.day} choose={choose} show={showNews} open={openQuote} desk={{days:room.game_days,available,target,story,busy:busy||blocked,error,
        investigate,queue:(id,template)=>save(draft,planned,id,quote,template),review:()=>visit('Orders')}}/>:
        panel==='Businesses'?<Businesses initial={charter} wide={wide} pocket={pocket} book={s.business} bonus={estimateGuild?.bonus??0} day={s.day} days={room.game_days}
        funds={s.cash-total(orders)-rumourFee-commitment} selected={chosen} choose={id=>save(draft,id)}
        locked={s.ready||busy} done={done} review={()=>visit('Orders')}/>:
        panel==='Contracts'?<Contracts wide={wide} s={s} example={example} guild={bidGuild} orders={orders} quote={quote} funds={available+commitment}
          ledger={ledger} text={quoteText} edit={v=>{setQuoteText(v);setQuoteEdited(true)}}
          locked={s.ready||busy} save={v=>{save(draft,planned,queued,v);setQuoteEdited(false)}} review={()=>visit('Orders')} trade={openQuote}/>:
        panel==='History'?<History key={historyTarget.visit} wide={wide} inventory={index=>{setInventoryTarget(index);openInventory()}}
          s={s} initial={historyTarget.visit?historyTarget.index:good-1} initialDay={historyTarget.day} open={openQuote}/>:
        panel==='Report'?<Report wide={wide} initialDay={reportStart} history={seeHistory} s={s} actions={actions} review={()=>visit('Orders')}
          desk={blocked||busy||done||s.ready?undefined:{orders:draft,capacity,editing:changed?good:undefined,prepare,resume:backToTicket}}/>:
        panel==='Standings'?<Standings s={s} days={room.game_days} seats={seats} wide={wide}>
          <StandingOptions s={s} example={example} guild={estimateGuild} buying={!!chosen} review={reviewContract}/>
        </Standings>:done?null:<>
      <div className="exchange-grid">
        <section className="price-board desk-paper" aria-label="Market prices">
          <h2 className="desk-heading">{firstTrade&&!pocket&&page==='prices'&&!actions?'Pick a good':'Today’s prices'}</h2>
          <div className="quotes"><span>Goods</span><span>Quote</span>{pocket&&<span>Owned</span>}<span>Change</span></div>
          {goods.map((name,i)=><button key={name} id={'quote-'+(i+1)} className="quotes" aria-pressed={good===i+1}
            onClick={()=>tradeGood(i+1)}><strong><Ware id={i+1}/>{name}{orders.some(o=>o.good===i+1)&&<span aria-label="Order saved">•</span>}</strong>
            <span className="quote-value">{money(s.prices[i])}</span>{pocket&&<span className="quote-stock"><span>Owned </span>{s.stock[i]}</span>}
            <span className="quote-move">{previous?<Change value={s.prices[i]-previous[i]}/>:<><span className="no-change">—</span>{pocket&&<span className="opening-price">Opening</span>}</>}</span></button>)}
          {fair&&<FairLink fair={fair} day={s.day} read={()=>visit('News')}/>}
          <p className="market-note">{pocket?'Tap a good to trade. Orders can fill in part.':'Change since the previous quote. Orders may fill in part.'}</p>
        </section>
        <section className="order-ticket desk-paper" tabIndex={-1} aria-label="Order ticket">
          <div className="ticket-editor">
          <h2 className="desk-heading">{firstTrade?'Set your limit':'Order ticket'}<span aria-hidden><Feather size={17}/></span></h2>
          <div className="ticket-good" aria-live="polite"><Ware id={good}/>
            <div><strong>{goods[good-1]}</strong><span>{money(s.prices[good-1])} per unit · {owned} owned</span></div>
          </div>
          <button className="return-prices book-action" onClick={()=>pocket?visit('Exchange'):jumpTo('#quote-'+good)}>
            <span>Change goods</span><span className="full-prices">All prices</span>
          </button>
          {!s.ready&&reportDay!==null&&<div className="report-origin">
            <span>From Day {reportDay} · Unsaved</span>
            <button type="button" onClick={()=>{pick(good);visit('Report')}}>Discard ticket</button>
          </div>}
          {!s.ready&&<form onChange={()=>setConfirm(false)} onSubmit={e=>{e.preventDefault();if(!problem&&!busy){setReportDay(null);save([...others,candidate]);if(pocket)visit('Orders')}}}>
            <div className="side-picker">{(['buy','sell'] as const).map(x=><button key={x}
              type="button" aria-pressed={side===x} onClick={()=>{setSide(x);setConfirm(false)}}>
              {x==='buy'?<ArrowDownLeft size={16}/>:<ArrowUpRight size={16}/>}{x} {goods[good-1]}</button>)}</div>
            <div className="market-fields">
              <StepField label="Units" value={quantity} change={v=>{setQuantity(v);setConfirm(false)}} step={1} max={1000}/>
              <StepField label={(side==='buy'?'Max':'Min')+' £ / unit'} value={limit}
                change={v=>{setLimit(v);setConfirm(false)}} step={5} max={100000}/>
            </div>
            {!pocket&&tradeTools}
            <div className="trade-preview">
              {problem?<p role="alert">{problem}</p>:<>
                <div className="trade-total"><span>{side==='buy'?(reportDay!==null?'Would reserve':'Cash reserved'):'Net at minimum'}</span><b>{money(side==='buy'?reserve(candidate):gross-fee(gross))}</b></div>
                <div className="trade-fee"><span>Fee at limit{!pocket&&' · 0.5% rounded to £5'}</span><b>{money(fee(gross))}</b></div>
                {side==='sell'&&average!==null&&<div><span>Profit if all sell at minimum</span><Change value={Math.round((gross-fee(gross)-average*candidate.qty)*100)/100}/></div>}
                {side==='buy'&&s.day===room.game_days&&<div className="caution">Final day · No later sale. Remaining stock is liquidated at the end of the match.</div>}
              </>}
              {pocket&&addOrder}
              {pocket&&tradeTools}
              {!problem&&<>
                {tips&&!pocket&&!comparison&&<div className="limit-impact">You’ll only {side} at {money(candidate.price_limit)} or {side==='buy'?'less':'more'} per unit when the market closes.</div>}
                {comparison&&<div className="limit-impact" aria-live="polite">
                  {comparison.move!==undefined?
                    <>Price must {side==='buy'?'fall':'rise'} by at least {money(comparison.move)} per unit for this order to qualify.</>:
                    comparison.cost===0?'At this limit, the lower fee offsets the price difference for a full sale.':
                    <>If all units trade at your limit, you {side==='buy'?'pay':'receive'} {money(comparison.cost)} {side==='buy'?'more':'less'} than at the quote, including fees.</>}
                </div>}
                {pocket?<details className="cost-notes">
                  <summary>{floor!==null?'Break-even · '+money(floor)+' / unit':'How fees work'}</summary>
                  <p>Each trade costs 0.5%, rounded to the nearest £5. {floor!==null&&(side==='buy'?
                    'If you buy the full order at your limit, resell it in one lot at this price to cover both fees and your purchase.':
                    'This minimum covers the average cost of your stock and the fee if you sell all requested units.')}</p>
                </details>:floor!==null&&<div className="sale-floor">
                  <span>{side==='buy'?'Resale to break even':'Break-even minimum'}</span>
                  <b>{money(floor)} / unit</b>
                  <small>{side==='buy'?'If bought at the limit and resold in one lot, including both fees.':'Based on average cost and the sale fee for a full fill.'}</small>
                </div>}
              </>}
            </div>
            {!pocket&&addOrder}
            {validLimit&&<Comparison history={s.history} orders={s.orders} order={candidate}/>}
          </form>}
          {pocket&&s.ready&&<p>Today’s trading is locked.</p>}
          </div>
          <div className="daily-sheet">
          {s.ready&&<ClosingBell seats={seats} s={s} days={room.game_days} huntTonight={huntTonight}
            posted={posted} blocked={blocked} unread={unread} chat={chat}/>}
          {!s.ready&&!confirm&&<CrownRace s={s} days={room.game_days} open={()=>visit('Standings')}/>}
          <div className="saved-decisions">
            <h3 id="order-list" tabIndex={-1}>Private orders · {orders.length}/4</h3>
            {wide&&deliveryAlert}
            {pocket&&!s.ready&&changed&&(!confirm||wide)&&<button className="resume-edit" onClick={backToTicket}>
              {!confirm&&<>Unsaved {goods[good-1]} changes · </>}Return to ticket</button>}
            {pocket&&!orders.length&&!s.ready&&!(wide&&warning)&&<p className="market-note">No trades saved. You can still end the day.</p>}
            {orders.map(o=><div key={o.good} className="ledger-row"><span>{o.side} {o.qty} {goods[o.good-1]} @ {money(o.price_limit)}</span>
              {pocket&&!s.ready&&<button aria-label={'Edit '+goods[o.good-1]} onClick={()=>tradeGood(o.good)}>Edit</button>}
              {!s.ready&&<button aria-label={'Remove '+goods[o.good-1]} disabled={busy} onClick={()=>removeOrder(o.good)}><Trash2 size={15}/></button>}</div>)}
            {!s.ready&&<div className="order-options">
              {pocket&&orders.length<4&&!(confirm&&changed)&&!(wide&&warning)&&<button className="book-action" onClick={()=>visit('Exchange')}
                aria-label={orders.length?'Add another trade':'Choose goods'}>
                {orders.length?<span>Add <span className="another">another </span>trade</span>:'Choose goods'}
              </button>}
              {!confirm&&!blocked&&(actions||s.day>1||unsavedQuote)&&<Ventures s={s} days={room.game_days}
                orders={orders} chosen={chosen} available={available} lot={active??tender}
                quote={quote} bonus={estimateGuild?.bonus} editingBid={!!unsavedQuote}
                business={id=>{setCharter(id);visit('Businesses')}} contracts={()=>visit('Contracts')}/>}
            </div>}
            {morning&&<p className="market-note">Morning income {money(sum(morning.income))} · Maintenance paid {money(morning.paid)}</p>}
            {chosen&&<div className="ledger-row"><b>{companies[chosen-1]} · {money(price)}</b>
              <button onClick={()=>{setConfirm(false);setPanel('Businesses')}}>{s.ready?'View':'Edit'}</button></div>}
            {target&&<div className="ledger-row"><b>{goods[target-1]} rumour · £15</b>
              {!s.ready&&<button disabled={busy} onClick={()=>save(draft,planned,null)}>Remove rumour</button>}</div>}
            {quote&&<div className="ledger-row"><b>Quote {money(quote)} · {money(commitment)} reserved</b>
              <button onClick={()=>{setConfirm(false);setPanel('Contracts')}}>{s.ready?'View':'Edit'}</button></div>}
          </div>
          <div className="order-close">
            <p className="order-balance">
              <span>Available <strong>{money(available)}</strong></span> <i>·</i> <span>Reserved <b>{money(reserved)}</b></span>
            </p>
            {tips&&!s.ready&&actions&&!confirm&&<p className="market-note">Saved for review. Confirm End Day to lock your choices.</p>}
            {invalidQuote&&<p role="alert">Edit or remove the saved quote to match today’s Crown budget.</p>}
            {available<0&&<p role="alert">Reduce a reservation before ending the day.</p>}
            {!s.ready&&(blocked||checking)?<p role="status">{checking?'Checking your latest decisions…':'Waiting for current prices. You can still edit your draft.'}</p>:
              !s.ready&&error&&<p role="alert">{error}</p>}
            {s.ready?null:confirm?
              <div className="confirm-orders" tabIndex={-1}>
                {changed&&<div>
                  <p role="alert">Unsaved {goods[good-1]} edits won’t be sent.{existing?' The saved order still counts.':''}</p>
                  {!wide&&<button type="button" className="book-action" onClick={backToTicket}>Return to ticket</button>}
                </div>}
                <strong>Day {s.day} · {orders.length?'Orders to lock':'No trades queued'}</strong>
                {orders.map(o=><div className="review-trade" key={o.good}><span>{o.side==='buy'?'Buy':'Sell'} {o.qty} {goods[o.good-1]}</span>
                  <b>{o.side==='buy'?'Max':'Min'} {money(o.price_limit)} each</b></div>)}
                <div className="review-trade"><span>Reserved {money(reserved)}</span><b>Free {money(available)}</b></div>
                {s.day===room.game_days&&(s.stock.some(n=>n>0)||orders.length>0)&&<p>Final close · Any stock left sells at independent prices. Large lots may sell at a discount.</p>}
                {unsavedQuote&&<p role="alert">Your latest quote edit is unsaved. {quote?'The saved '+money(quote)+' quote will be submitted.':'No quote will be submitted.'}</p>}
                {guild&&!!(chosen||quote)&&<p role="alert">{chosen?'Buying this business':'Winning this contract'} ends Guild eligibility. {estimateGuild?.bonus?'Current bonus estimate · '+money(estimateGuild.bonus):'Potential bonus up to '+money(guild.cap)}.</p>}
                {reviewLot&&delivery&&<>
                  {outlook&&outlook.gain<=0&&delivery.profit>=0?<p role="alert">{outlook.gain===0?'Break-even':money(-outlook.gain)+' worse off'} at today’s prices versus skipping this bid.</p>:
                    outlook&&outlook.gain>0&&outlook.cushion<=0&&!delivery.atRisk&&<p role="alert">At {money(outlook.higher)} per missing unit, skipping the bid could be worth as much or more.</p>}
                  {!active&&delivery.atRisk&&<p role="alert">Thin margin · A £5 rise per missing unit would leave no profit on this bid.</p>}
                  {delivery.profit<0&&<p role="alert">Estimated loss on delivery · {money(-delivery.profit)}. Check the costs in Contracts.</p>}
                  {!wide&&deliveryAlert}
                  {!active&&reviewLot.due===s.day+1&&delivery.short>0&&<p role="alert">If you win, you’ll have one trading day to source {delivery.short} more {goods[reviewLot.good-1]} even if all saved orders fill.</p>}
                </>}
                <p>{actions?'Lock '+actions+' for Day '+s.day:'Skip trading on Day '+s.day}? You can’t undo this.{quote&&tender?' Winning locks a '+money(deposit(quote))+' deposit. Deliver '+tender.qty+' '+goods[tender.good-1]+' by Day '+tender.due+' or lose it and pay an 8% fine.':''}{target?' If exposed, you could pay up to £25 extra and lose reputation.':''}{chosen&&s.day===room.game_days?' This purchase earns no income before the match ends.':''}</p>
                <button className="primary-action full" disabled={(pocket&&!canConfirm)||blocked||busy||available<0||!!invalidQuote} onClick={submit}>{busy?'Saving…':'Confirm End Day'}</button>
                <button className="text-action" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
              </div>:
              <button disabled={blocked||busy||available<0||!!invalidQuote} className="primary-action full" onClick={()=>{setConfirm(true);if(pocket)jumpTo('.confirm-orders')}}>
                {actions?(pocket?'End Day':'End Day · '+actions):'End Day without trading'}</button>}
          </div>
          </div>
        </section>
        {!pocket&&<Holdings s={s} orders={orders} available={available} select={tradeGood} open={openInventory}/>}
        <div className="desk-notices" tabIndex={-1}>
          {receipt&&<aside className="first-turn">
            <div><b>{receipt.title}</b><p>{receipt.note}</p>
              <ReceiptLinks receipt={receipt} report={()=>visit('Report',1)} inspect={inspect}/>
            </div>
            <button aria-label="Dismiss first close" onClick={dismissTips}><X size={18}/></button>
          </aside>}
          {move&&<PriceMove move={move} call={previousCall} open={seeHistory}/>}
          {tips&&!s.ready&&!actions&&<FirstTurn practice={practice} news={()=>visit('News')} dismiss={dismissTips}/>}
          {s.treasure&&s.treasure.day===s.day-1&&<HuntResult t={s.treasure}/>}
          <ContractNotice s={s} guild={bidGuild} orders={orders} ledger={ledger} funds={available+commitment} quote={quote} open={()=>{setConfirm(false);setPanel('Contracts')}}/>
          {sale&&<AuctionResult lot={sale}/>}
          {huntTonight&&
            <p className="bulletin">Treasure Hunt tonight · Stay online after the close and any auction. You’ll have three minutes to solve the clues.</p>}
          {latest?.event&&<p className="bulletin">{headline(latest)}</p>}
          {campaign?.outcome&&campaign.day===s.day-1&&<p className="bulletin">{campaignNote(campaign)}</p>}
        </div>
        <aside className="price-notes">
          <MarketSignals s={s} good={good} previous={previous?.[good-1]}/>
          {guild&&<Guild s={s} cap={guild.cap}/>}
        </aside>
      </div>
      {s.revision===0&&userId===room.host_id&&
        <button className="text-action" disabled={blocked||busy} onClick={returnToLobby}>Return everyone to the lobby with a new code</button>}
      {last.length>0&&<section className="receipts"><h3>Day {last[0].day} · Your trades</h3>
        {last.map(o=><div key={o.good} className="trade-receipt">
          <div><b>{o.side==='buy'?'Buy':'Sell'} {goods[o.good-1]}</b><span>Fee {money(o.fee!)}</span></div>
          <Fill trade={o}/></div>)}</section>}
    </>}
      </div>}
      {/* Keep the selected score, replay day and rematch length while browsing
          reports. Pause invitation checks until Results is visible again. */}
      {done&&<div hidden={!resultsOpen} className={resultsOpen?'panel-change':undefined}
        data-guide={resultsOpen?'Results':undefined}>
        <Results wide={wide} report={day=>visit('Report',day)} race={race} seats={seats} s={s}
          blocked={blocked||!resultsOpen} room={room} guest={userId} enter={enter} home={home}/>
      </div>}
    </section>
  </>
}
