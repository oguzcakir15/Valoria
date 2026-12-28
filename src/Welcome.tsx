import {useState} from 'react'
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
    <div className="copy-status" role="status">{reply||'Share privately before the host starts.'}</div>
  </>
}

export function showFirstDay(){
  try{return localStorage.getItem('valoria:first-turn')!=='seen'}catch{return true}
}

export function FirstTurn({practice,news,dismiss}:{practice:()=>void;news:()=>void;dismiss:()=>void}){
  return <aside className="first-turn">
    <div><b>Your first day</b> · Finish with the most wealth to win.
      <p>Choose a good, set your price and add an order. Open Orders to confirm End Day, even if you skip trading.</p>
      <button onClick={news}>Read news</button>
      <button onClick={practice}>Practice a trade</button>
    </div>
    <button aria-label="Dismiss first day tips" onClick={dismiss}><X size={18}/></button>
  </aside>
}
