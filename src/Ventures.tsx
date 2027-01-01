import {useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {BookOpen,ChevronRight,X} from 'lucide-react'
import {charterPage,crownPage} from './venturePages'
import {money} from './goods'
import type {Draft} from './contractPlan'
import type {Sheet} from './Market'
import './ventures.css'

type Props={
  s:Sheet;days:number;orders:Draft[];chosen:number|null;available:number
  lot?:Sheet['contracts'][number];quote:number|null;bonus?:number;editingBid:boolean
  business:(id:number)=>void;contracts:()=>void
}

// Reading either page only changes the view. All purchases and bids still
// go through the original charter and sealed-quote controls.
export function Ventures(props:Props){
  const [open,setOpen]=useState(false)
  const due=props.lot?.status==='active'&&props.lot.due===props.s.day
  return <>
    <button className="book-action venture-link" aria-haspopup="dialog" data-due={due||undefined}
      aria-description="Inspect businesses and royal contracts" onClick={()=>setOpen(true)}>
      <BookOpen size={17} aria-hidden/>{due?'Due today':'Ventures'}
    </button>
    {open&&createPortal(<Book {...props} close={()=>setOpen(false)}/>,document.body)}
  </>
}

function Book({s,days,orders,chosen,available,lot,quote,bonus,editingBid,business,contracts,close}:Props&{close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const book=ref.current!
    book.showModal()
    return ()=>book.close()
  },[])
  const charter=charterPage(s,days,orders,chosen,available)
  const job=crownPage(s,lot,orders,quote,available)
  const action=editingBid?'Resume unsaved bid':job.action??(s.contracts.length?'Past contracts':null)
  const crown=<>
    <span className="venture-art"><i className="royal-crest"/></span>
    <span className="venture-label">Royal contracts</span>
    <strong>{job.title}</strong>
    <span className="venture-note">{job.note}</span>
    {action&&<span className="venture-action">{action}<ChevronRight size={17} aria-hidden/></span>}
  </>
  return <dialog className="venture-book" aria-label="Ventures" ref={ref}
    onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <header>
      <h2>Ventures</h2><span>{money(available)} available</span>
      <button onClick={close} aria-label="Back to orders"><X size={21} aria-hidden/></button>
    </header>
    <div className="venture-pages">
      <button onClick={()=>{close();business(charter.id)}}>
        <span className="venture-art"><i className={'engraving estate-'+(charter.id-1)}/></span>
        <span className="venture-label">Businesses</span>
        <strong>{charter.title}</strong>
        <span className="venture-note">{charter.note}</span>
        <span className="venture-action">{charter.action}<ChevronRight size={17} aria-hidden/></span>
      </button>
      {action?<button onClick={()=>{close();contracts()}}>{crown}</button>:<div>{crown}</div>}
    </div>
    <p>{bonus==null?'Looking around won’t change your orders.':
      'Buying a business or winning a bid ends '+(bonus?'your estimated '+money(bonus)+' Guild bonus.':'Guild bonus eligibility.')}</p>
  </dialog>
}
