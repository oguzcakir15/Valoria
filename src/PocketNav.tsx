import {useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {BookOpen,Building2,ChartNoAxesCombined,Check,ClipboardList,Crown,Gavel,Map,Menu,Newspaper,ScrollText,Store,Trophy,X} from 'lucide-react'
import './pocket.css'

type Props={
  panel:string;done:boolean;reviewing:boolean;ready:boolean;count:number
  visit:(place:string)=>void
}
const places=[
  ['Inventory',BookOpen],['Businesses',Building2],['Contracts',Crown],
  ['Auction Hall',Gavel],['History',ChartNoAxesCombined],['Report',ScrollText],['Standings',Trophy]
] as const

// Keep navigation outside the animated pages. Transforms on the parent would
// otherwise anchor fixed buttons to the page instead of the viewport.
export function PocketNav({panel,done,reviewing,ready,count,visit}:Props){
  const [open,setOpen]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const sheet=dialog.current!
    if(open)sheet.showModal()
    return ()=>sheet.close()
  },[open])
  const current=reviewing?'Orders':panel
  const main=done?
    [['Exchange','Results',Trophy],['Report','Report',ScrollText],['Standings','Standings',ChartNoAxesCombined]] as const:
    [['Map','Map',Map],['Exchange','Trade',Store],['News','News',Newspaper]] as const
  const others=places.filter(([name])=>!done||name!=='Inventory'&&name!=='Report'&&name!=='Standings')
  function go(name:string){
    setOpen(false)
    visit(name)
  }
  return createPortal(<>
    <nav className="pocket-nav" aria-label="Game navigation">
      {main.map(([name,label,Icon])=>
        <button key={name} aria-pressed={name===current} onClick={()=>go(name)}><Icon aria-hidden/>{label}</button>)}
      <button aria-haspopup="dialog" aria-expanded={open} aria-pressed={open||others.some(([n])=>n===current)||done&&current==='News'}
        onClick={()=>setOpen(true)}><Menu aria-hidden/>More</button>
      {!done&&<button aria-pressed={reviewing} onClick={()=>go('Orders')} className="order-key">
        {ready?<Check aria-hidden/>:<ClipboardList aria-hidden/>}{ready?'Locked':'Orders'}
        {!ready&&count>0&&<b aria-label={count+' trades'}>{count}</b>}
      </button>}
    </nav>
    <dialog className="pocket-menu" ref={dialog} aria-labelledby="pocket-title"
      onCancel={e=>{e.preventDefault();setOpen(false)}}
      onClick={e=>{if(e.target===dialog.current)setOpen(false)}}>
      <div>
        <header><h2 id="pocket-title">{done?'Campaign records':'Around the kingdom'}</h2>
          <button onClick={()=>setOpen(false)} aria-label="Close menu"><X/></button></header>
        <div className="pocket-places">
          {others.map(([name,Icon])=><button key={name} aria-pressed={current===name} onClick={()=>go(name)}>
            <Icon aria-hidden/>{name}</button>)}
          {done&&<button aria-pressed={current==='News'} onClick={()=>go('News')}><Newspaper aria-hidden/>News</button>}
        </div>
      </div>
    </dialog>
  </>,document.body)
}
