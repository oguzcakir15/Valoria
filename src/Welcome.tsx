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

export function FirstTurn({practice,news}:{practice:()=>void;news:()=>void}){
  const [hidden,setHidden]=useState(()=>{
    try{return localStorage.getItem('valoria:first-turn')==='seen'}catch{return false}
  })
  if(hidden)return null
  return <aside className="first-turn">
    <div><b>Your first day</b> · Finish with the most wealth to win.
      <p>Check the news, add an order and confirm End Day. You can also skip trading.</p>
      <button onClick={news}>Read news</button>
      <button onClick={practice}>Practice a trade</button>
    </div>
    <button aria-label="Dismiss first day tips" onClick={()=>{
      setHidden(true)
      try{localStorage.setItem('valoria:first-turn','seen')}catch{/* The hint can still be dismissed for this visit. */}
    }}><X size={18}/></button>
  </aside>
}
