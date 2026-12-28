import {useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {BookOpen,ChartNoAxesCombined,ChevronDown,Coins,Crown,Map,MessageCircle,ScrollText,Trophy,X} from 'lucide-react'
import type {Sheet} from './Market'
import {goods,money} from './marketInfo'
import kingdom from './kingdom.webp'
import './kingdom.css'

const preference='valoria:start-on-map'
export function startsOnMap(){
  try{return localStorage.getItem(preference)!=='no'}catch{return true}
}

const locations=[
  ['castle','Royal Castle','Contracts','Contracts'],
  ['mills','Business District','Businesses','Businesses'],
  ['tower','Herald’s Office','News','News'],
  ['square','Marketplace','Exchange','Exchange'],
  ['port','Auction Hall','Auction Hall','Auctions']
] as const

type Props={
  s:Sheet;days:number;available:number;actions:string;blocked:boolean
  visit:(panel:string)=>void;close:()=>void;chat:React.MouseEventHandler<HTMLButtonElement>
}
export function Kingdom({s,days,available,actions,blocked,visit,close,chat}:Props){
  const ref=useRef<HTMLDialogElement>(null)
  const [expanded,expand]=useState(()=>matchMedia('(orientation:portrait)').matches)
  const [start,setStart]=useState(startsOnMap)
  const [failed,setFailed]=useState(false)
  const [storageError,setStorageError]=useState(false)
  useLayoutEffect(()=>{
    const dialog=ref.current!
    const portrait=matchMedia('(orientation:portrait)')
    const rotate=()=>expand(portrait.matches)
    portrait.addEventListener('change',rotate)
    dialog.showModal()
    return ()=>{portrait.removeEventListener('change',rotate);dialog.close()}
  },[])
  function remember(value:boolean){
    try{
      localStorage.setItem(preference,value?'yes':'no')
      setStart(value)
      setStorageError(false)
    }catch{setStorageError(true)}
  }
  return createPortal(<dialog ref={ref} className="kingdom" aria-label="Kingdom map"
    onCancel={e=>{e.preventDefault();if(expanded)expand(false);else close()}}>
    <header>
      <span className="royal-name"><Crown aria-hidden size={22}/> Valoria</span>
      <strong>Day {s.day} of {days}</strong>
      <span className="map-ready" role="status">{blocked?'Sync pending':s.players.filter(p=>p.ready).length+' / '+s.players.length+' ready'}</span>
      <button className="map-coins" aria-expanded={expanded} aria-controls="map-ledger"
        onClick={()=>expand(!expanded)} aria-label={'Ledger, cash '+money(s.cash)}>
        <Coins size={18}/>{money(s.cash)}<ChevronDown size={16}/>
      </button>
      <button className="map-exit" aria-label="Close map" onClick={close}><X size={21}/></button>
    </header>
    <div className="map-land">
      <div className={'map-region'+(failed?' no-art':'')}>
        {!failed&&<img src={kingdom} alt="" draggable={false} onError={()=>setFailed(true)}/>}
        {locations.map(([position,name,panel,brief])=>
          <button key={position} className={'map-site '+position} aria-label={name+' · '+brief}
            onClick={()=>visit(panel)}>
            <span><b>{name}</b><i>{brief}</i></span>
          </button>)}
      </div>
      <div className="map-ledger" id="map-ledger" role="region" aria-label="Merchant’s ledger" tabIndex={0} hidden={!expanded}>
        <h2><BookOpen size={19}/> Merchant’s ledger</h2>
        <div className="map-amounts"><span>Cash <b>{money(s.cash)}</b></span><span>Available <b>{money(available)}</b></span></div>
        <p>{s.ready?'Locked':'Planned'} · {actions||'No orders or commitments'}</p>
        <dl>{goods.map((name,i)=><div key={name}><dt>{name}</dt><dd>{s.stock[i]}</dd></div>)}</dl>
        <div className="ledger-visits">
          <button onClick={()=>visit('Exchange')}>Review orders</button>
          <button onClick={()=>visit('Inventory')}>Inventory</button>
        </div>
        <div className="ledger-visits">
          <button onClick={()=>visit('Spy Report')}>Spy Report</button>
          <button onClick={()=>visit('Tavern')}>Tavern</button>
        </div>
      </div>
    </div>
    <div className="map-settings">
      <span><Map size={16}/> Select a landmark to visit</span>
      <label><input type="checkbox" checked={start} onChange={e=>remember(e.target.checked)}/> <span>Start <i>each day </i>on <i>the </i>map</span></label>
      {storageError&&<span role="alert">Couldn’t save this setting.</span>}
    </div>
    <nav aria-label="Kingdom shortcuts">
      <button onClick={()=>visit('History')}><ChartNoAxesCombined/> History</button>
      <button onClick={()=>visit('Report')}><ScrollText/> Report</button>
      <button onClick={()=>visit('Standings')}><Trophy/> Standings</button>
      <button onClick={chat} aria-haspopup="dialog"><MessageCircle/> Chat</button>
    </nav>
  </dialog>,document.body)
}
