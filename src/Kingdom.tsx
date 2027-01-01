import {useLayoutEffect,useRef,useState} from 'react'
import {MapScenery,MapDispatch} from './MapScenery'
import {mapDay} from './mapDay'
import {createPortal} from 'react-dom'
import {ChartNoAxesCombined,ChevronDown,Coins,Crown,Map,MessageCircle,Pause,Play,ScrollText,Trophy,X} from 'lucide-react'
import type {Sheet} from './Market'
import {goods,money} from './marketInfo'
import {CrownRace,PriceMove} from './ClosingBell'
import type {Move,Call} from './priceCalls'
import type {Receipt} from './firstTurn'
import {ReceiptLinks} from './Welcome'
import {tradeSummary} from './Fills'
import type {Trade} from './liquidity'
import {activeContract} from './Contracts'
import kingdom from './kingdom.webp'
import './kingdom.css'

const motionKey='valoria:map-still'
const preference='valoria:start-on-map'
export function startsOnMap(){
  try{return localStorage.getItem(preference)!=='no'}catch{return true}
}

const locations=[
  ['castle','Royal Castle','Contracts','Contracts'],
  ['mills','Business District','Businesses','Businesses'],
  ['tower','Herald’s Office','News','News'],
  ['square','Marketplace','Exchange','Trade'],
  ['port','Auction Hall','Auction Hall','Auctions']
] as const

type Props={
  onMap:(visible:boolean)=>void;unread:number;move?:Move;call?:Call;history:(index:number)=>void
  s:Sheet;days:number;castle?:string;available:number;actions:string;blocked:boolean
  receipt?:Receipt;inspect:(index:number)=>void;resume?:()=>void
  last:Trade[];tips:boolean;dismiss:()=>void;practice:()=>void;huntTonight:boolean
  visit:(panel:string,day?:number)=>void;close:()=>void;chat:React.MouseEventHandler<HTMLButtonElement>
}
function morning({s,days,last,tips,actions,huntTonight}:Props){
  if(s.ready){
    const waiting=s.players.filter(p=>!p.ready).length
    return {title:'Orders locked',note:waiting?'Waiting for '+waiting+' more merchant'+(waiting===1?'':'s')+' to end the day.':'The market is closing.'}
  }
  const contract=activeContract(s)
  if(contract?.due===s.day){
    const missing=contract.qty-s.stock[contract.good-1]
    return {title:'Delivery due today',note:missing>0?'You still need '+missing+' '+goods[contract.good-1]+'. A buy must fill before delivery.':'You have the goods. Delivery is automatic after trading.'}
  }
  if(s.day===days)return {title:'Final trading day',note:'Check your orders. Unsold stock sells automatically.'}
  if(huntTonight)return {title:'Treasure Hunt tonight',note:'Stay online after trading and any auction. You’ll have three minutes to follow the clues.'}
  if(actions)return {title:'Plan saved',note:'Review your choices and confirm End Day when you’re ready.'}
  if(tips)return {title:'Your first day',note:'The richest merchant wins. Pick a good, or review orders to skip trading.'}
  if(s.day===1)return {title:'Merchant’s ledger',note:'Choose a landmark or open your orders to end the day.'}
  return {title:'Yesterday’s trades',note:tradeSummary(last)}
}

export function Kingdom(props:Props){
  const {s,days,available,actions,blocked,visit,close,chat,tips,practice,dismiss,onMap,unread,move,call,history,castle}=props
  const {receipt,inspect,resume}=props
  const welcome=tips&&!actions&&!s.ready
  const due=activeContract(s)?.due===s.day
  const guided=(tips&&!s.ready)||!!receipt
  const {title,note}=receipt&&!due?receipt:morning(props)
  const {fair,notice,outlook}=mapDay(s.day,s.news,s.history)
  const [paused,pause]=useState(()=>{
    try{return localStorage.getItem(motionKey)==='yes'}catch{return false}
  })
  function toggleMotion(){
    pause(!paused)
    try{localStorage.setItem(motionKey,paused?'no':'yes')}catch{/* Apply to this view only. */}
  }
  const fairDay=!fair?null:fair.day===s.day?'today':'tomorrow'
  const ref=useRef<HTMLDialogElement>(null)
  const [expanded,expand]=useState(()=>guided||matchMedia('(orientation:portrait)').matches)
  const [start,setStart]=useState(startsOnMap)
  const [failed,setFailed]=useState(false)
  const [storageError,setStorageError]=useState(false)
  useLayoutEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    onMap(true)
    return ()=>{dialog.close();onMap(false)}
  },[onMap])
  useLayoutEffect(()=>{
    const portrait=matchMedia('(orientation:portrait)')
    const rotate=()=>expand(portrait.matches||guided)
    portrait.addEventListener('change',rotate)
    return ()=>portrait.removeEventListener('change',rotate)
  },[guided])
  function remember(value:boolean){
    try{
      localStorage.setItem(preference,value?'yes':'no')
      setStart(value)
      setStorageError(false)
    }catch{setStorageError(true)}
  }
  const priceMove=move&&!s.ready&&!actions&&<PriceMove move={move} call={call} open={history}/>
  return createPortal(<dialog ref={ref} className="kingdom" aria-label="Kingdom map"
    onCancel={e=>{e.preventDefault();if(expanded)expand(false);else close()}}>
    <header>
      {guided?<button className="map-intro" aria-expanded={expanded} aria-controls="map-ledger"
        onClick={()=>expand(!expanded)}>{receipt?'First close':welcome?'Your first day':'Plan saved'} <ChevronDown size={16}/></button>:
        <span className="royal-name"><Crown aria-hidden size={22}/> Valoria</span>}
      <strong>Day {s.day} of {days}</strong>
      <span className="map-ready" role="status">{blocked?'Sync pending':s.players.filter(p=>p.ready).length+' / '+s.players.length+' ready'}</span>
      <button className="map-coins" aria-expanded={expanded} aria-controls="map-ledger"
        onClick={()=>expand(!expanded)} aria-label={'Ledger, cash '+money(s.cash)}>
        <Coins size={18}/>{money(s.cash)}<ChevronDown size={16}/>
      </button>
      <button className="map-exit" aria-label="Close map" onClick={close}><X size={21}/></button>
    </header>
    <div className="map-land">
      <div className={'map-region'+(failed?' no-art':'')+(paused?' still':'')} role="group"
        aria-label={'Kingdom landmarks'+(outlook?' · Wheat outlook '+outlook:'')+(s.ready?' · Orders locked':'')}
        data-outlook={outlook??'unknown'} data-dusk={s.ready} data-fair={failed?null:fairDay}>
        {!failed&&<>
          <img src={kingdom} alt="" draggable={false} onError={()=>setFailed(true)}/>
          <MapScenery outlook={outlook} dusk={s.ready} fair={fairDay}/>
        </>}
        {locations.map(([position,name,panel,brief])=>
          <button key={position} className={'map-site '+position+(fair&&panel==='News'?' has-fair':'')} aria-label={name+' · '+brief}
            aria-description={panel==='Contracts'?castle:fair&&panel==='News'?'Travelling fair '+fairDay+' · Day '+fair.day:undefined}
            onClick={()=>visit(panel)}>
            {panel==='Contracts'&&castle&&<small className="royal-flag" data-urgent={castle==='Due today'} aria-hidden>{castle}</small>}
            <span><b>{name}</b><i>{brief}</i>{fair&&panel==='News'&&<small> · Fair</small>}</span>
          </button>)}
      </div>
      <div className="map-ledger" data-guided={guided||undefined} id="map-ledger" role="region" aria-label="Merchant’s ledger" tabIndex={0} hidden={!expanded}>
        <div className="morning-title">
          <span aria-hidden className={'engraving '+(welcome?'herald-rider':'herald-port')}/>
          <h2>{title}</h2>
          {guided&&<button aria-label={receipt?'Dismiss first close':'Dismiss first day tips'} onClick={()=>{
            dismiss()
            if(!matchMedia('(orientation:portrait)').matches)expand(false)
          }}><X size={18}/></button>}
        </div>
        <p>{welcome&&resume?'Your ticket has unsaved changes. Return to it before ending the day.':note}</p>
        {receipt&&<div className="opening-actions">
          {due?<><button onClick={()=>visit('Contracts')}>Check delivery</button>
            <button onClick={()=>visit('Report',1)}>Day 1 report</button></>:
            <ReceiptLinks receipt={receipt} report={()=>visit('Report',1)} inspect={inspect}/>}
        </div>}
        {welcome&&<div className="opening-actions">
          <button onClick={resume??(()=>visit('Exchange'))}>{resume?'Resume ticket':'Choose goods'}</button>
          <button onClick={()=>visit('Orders')}>Review orders</button>
          <button onClick={()=>visit('News')}>Read news</button>
          <button onClick={practice} aria-haspopup="dialog">Practice a trade</button>
        </div>}
        <CrownRace s={s} days={days} open={()=>visit('Standings')}/>
        {!receipt&&priceMove}
        {actions&&<p className="map-plan">{s.ready?'Locked':'Planned'} · {actions}</p>}
        {!welcome&&<div className="map-amounts">
          <span>Available <b>{money(available)}</b></span>
          <button onClick={()=>visit('Orders')}>{s.ready?'View locked orders':'Review orders'}</button>
        </div>}
        {receipt&&priceMove}
        <details className="map-stock" onToggle={e=>{if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})}}>
          <summary>Stock &amp; shortcuts</summary>
          <dl>{goods.map((name,i)=><div key={name}><dt>{name}</dt><dd>{s.stock[i]}</dd></div>)}</dl>
          <div className="ledger-visits">
            <button onClick={()=>visit('Inventory')}>Inventory</button>
            <button onClick={()=>visit('Spy Report')}>Spy Report</button>
            <button onClick={()=>visit('Tavern')}>Tavern</button>
          </div>
        </details>
      </div>
    </div>
    <div className="map-settings">
      {notice?<MapDispatch notice={notice} outlook={outlook} read={()=>visit('News',notice.day)}/>:
        <span><Map size={16}/> Select a landmark to visit</span>}
      {!failed&&<button className="map-motion" aria-label={paused?'Play map motion':'Pause map motion'}
        title={paused?'Play map motion':'Pause map motion'} onClick={toggleMotion}>
        {paused?<Play size={17} aria-hidden/>:<Pause size={17} aria-hidden/>}
      </button>}
      <label><input type="checkbox" checked={start} onChange={e=>remember(e.target.checked)}/> <span>Start <i>each day </i>on <i>the </i>map</span></label>
      {storageError&&<span role="alert">Couldn’t save this setting.</span>}
    </div>
    <nav aria-label="Kingdom shortcuts">
      <button onClick={()=>visit('History')}><ChartNoAxesCombined/> History</button>
      <button onClick={()=>visit('Report')}><ScrollText/> Report</button>
      <button onClick={()=>visit('Standings')}><Trophy/> Standings</button>
      <button className="map-chat" onClick={chat} aria-haspopup="dialog"><MessageCircle/> Chat
        {unread>0&&<span className="unread-bubble">{Math.min(99,unread)}</span>}</button>
    </nav>
  </dialog>,document.body)
}
