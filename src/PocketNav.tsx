import {useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Building2,ChartNoAxesCombined,Check,ChevronRight,ClipboardList,Crown,Feather,Gavel,Map,Menu,Newspaper,ScrollText,Store,Trophy,X} from 'lucide-react'
import {pocketMenu,type MenuState} from './pocketMenu'
import './pocket.css'

type Props=MenuState&{
  panel:string;reviewing:boolean;count:number
  visit:(place:string)=>void;resume:()=>void
}
const glyphs={
  Businesses:Building2,Contracts:Crown,'Auction Hall':Gavel,
  History:ChartNoAxesCombined,Report:ScrollText,Standings:Trophy
}

// Keep navigation outside the animated pages. Transforms on the parent would
// otherwise anchor fixed buttons to the page instead of the viewport.
export function PocketNav(props:Props){
  const {panel,done,reviewing,ready,count,visit,resume}=props
  const [open,setOpen]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    if(!open)return
    const sheet=dialog.current!
    sheet.showModal()
    sheet.scrollTop=0
    return ()=>sheet.close()
  },[open])
  const current=reviewing?'Orders':panel
  const main=done?
    [['Exchange','Results',Trophy],['Report','Report',ScrollText],['Standings','Standings',ChartNoAxesCombined]] as const:
    [['Map','Map',Map],['Exchange','Trade',Store],['News','News',Newspaper]] as const
  const inMenu=!reviewing&&!main.some(([name])=>name===current)
  function go(name:string){
    setOpen(false)
    visit(name)
  }
  return createPortal(<>
    <nav className="pocket-nav" aria-label="Game navigation">
      {main.map(([name,label,Icon])=>
        <button key={name} aria-pressed={name===current} onClick={()=>go(name)}><Icon aria-hidden/>{label}</button>)}
      <button aria-haspopup="dialog" aria-expanded={open} aria-pressed={open||inMenu}
        onClick={()=>setOpen(true)}><Menu aria-hidden/>More</button>
      {!done&&<button aria-pressed={reviewing} onClick={()=>go('Orders')} className="order-key"
        aria-description={!ready&&count?count+(count===1?' saved trade':' saved trades'):undefined}>
        {ready?<Check aria-hidden/>:<ClipboardList aria-hidden/>}{ready?'Locked':'Orders'}
        {!ready&&count>0&&<b aria-hidden>{count}</b>}
      </button>}
    </nav>
    <dialog className="pocket-menu" ref={dialog} aria-labelledby="pocket-title"
      onCancel={e=>{e.preventDefault();setOpen(false)}}
      onClick={e=>{if(e.target===dialog.current)setOpen(false)}}>
      {open&&<div>
        <header><h2 id="pocket-title">{done?'Campaign records':'Around the kingdom'}</h2>
          <button onClick={()=>setOpen(false)} aria-label="Close menu"><X aria-hidden/></button></header>
        <Destinations state={props} current={current} go={name=>name===current?setOpen(false):go(name)}
          resume={()=>{setOpen(false);resume()}}/>
      </div>}
    </dialog>
  </>,document.body)
}

function Destinations({state,current,go,resume}:{
  state:MenuState;current:string;go:(name:string)=>void;resume:()=>void
}){
  const {featured,ventures,records,ticket}=pocketMenu(state)
  const groups=[['Ventures',ventures],['Records',records]] as const
  function link({name,hint,amount}:{name:string;hint:string;amount?:string}){
    return {'aria-label':name,'aria-description':amount?hint+', '+amount+' available':hint,'aria-current':name===current?'page' as const:undefined,
      onClick:()=>go(name)}
  }
  return <div className="pocket-places">
    <button {...link(featured)} className="pocket-feature">
      <span aria-hidden className={'engraving '+(state.done?'herald-rider':'herald-port')}/>
      <span><b>{featured.name}</b><small>{featured.hint}</small></span>
      {featured.amount&&<span><strong>{featured.amount}</strong><small>Available</small></span>}
      <ChevronRight aria-hidden/>
    </button>
    {groups.map(([heading,items])=><section key={heading} aria-label={heading}>
      <h3>{heading}</h3>
      {items.map(item=>{
        const Icon=glyphs[item.name]
        return <button key={item.name} {...link(item)} data-due={item.name==='Contracts'&&!state.done&&state.due===state.day||undefined}>
          <Icon aria-hidden/><span><b>{item.name}</b><small>{item.hint}</small></span>
        </button>
      })}
    </section>)}
    {ticket&&<button className="pocket-return" onClick={resume} aria-description="Unsaved edits">
      <Feather aria-hidden/><b>Resume {ticket} ticket</b><small aria-hidden>Unsaved</small><ChevronRight aria-hidden/>
    </button>}
  </div>
}
