import {useEffect,useState} from 'react'
import {recent} from './finish'
import type {Receipt} from './firstTurn'
import {Check,Copy,X} from 'lucide-react'

export function Invitation({code}:{code:string}){
  const [reply,setReply]=useState('')
  async function copy(){
    try{
      await navigator.clipboard.writeText(code)
      setReply('Code copied')
    }catch{setReply('Select the code above to copy it.')}
  }
  return <>
    <div className="code-row"><strong>{code}</strong>
      <button className="small-icon" onClick={copy} title="Copy invite code" aria-label="Copy invite code">
        {reply==='Code copied'?<Check size={19}/>:<Copy size={19}/>}</button>
    </div>
    <div className="copy-status" role="status">{reply||'Share only with your group.'}</div>
  </>
}

const firstTurn='valoria:first-turn'
function rememberVisit(){
  try{localStorage.setItem(firstTurn,'seen')}catch{/* Tips still dismiss for this visit. */}
}

// Keep the first receipt on screen for this day, but don't repeat the
// introduction in every rematch. The book and practice remain available.
export function useFirstVisit(guest:string,day:number){
  const [show,setShow]=useState(()=>{
    if(day>2||recent(guest).length)return false
    try{return localStorage.getItem(firstTurn)!=='seen'}catch{return true}
  })
  useEffect(()=>{if(show&&day===2)rememberVisit()},[day,show])
  return {show,dismiss:()=>{setShow(false);rememberVisit()}}
}

export function ReceiptLinks({receipt,report,inspect}:{receipt:Receipt;report:()=>void;inspect:(item:number)=>void}){
  const item=receipt.item
  return <>
    <button onClick={report}>Day 1 report</button>
    {item!=null&&<button onClick={()=>inspect(item)}>View stock</button>}
  </>
}

export function FirstTurn({practice,news,dismiss}:{practice:()=>void;news:()=>void;dismiss:()=>void}){
  return <aside className="first-turn">
    <div><b>Your first day</b> · Finish with the most wealth to win.
      <p>Pick a good and set the most you’ll pay per unit. Add the order, then confirm End Day. You can also end the day without trading.</p>
      <button onClick={news}>Read news</button>
      <button onClick={practice}>Practice a trade</button>
    </div>
    <button aria-label="Dismiss first day tips" onClick={dismiss}><X size={18}/></button>
  </aside>
}
