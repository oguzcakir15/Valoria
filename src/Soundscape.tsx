import {createPortal} from 'react-dom'
import {CompactClock} from './Countdown'
import type {Round} from './priceCalls'
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react'
import {BellRing,Coins,Gavel,Music,Volume2,VolumeX,X} from 'lucide-react'
import {Mixer,settings,type Options} from './sound'
import type {Notice} from './events'

const Signal=createContext<(notice:Notice)=>void>(()=>{})
const Controls=createContext<{open:()=>void;dismiss:()=>void;silent:boolean;clock?:HTMLElement|null}>({open:()=>{},dismiss:()=>{},silent:false})
export const useSignal=()=>useContext(Signal)

export function useSoundSettings(){return useContext(Controls).open}

export function useDismissSoundSettings(){return useContext(Controls).dismiss}

export function SoundButton({round}:{round:Round|null}){
  const {open,silent,clock}=useContext(Controls)
  const Icon=silent?VolumeX:Volume2
  return <>
    {clock&&round?.endsAt!=null&&createPortal(<CompactClock round={round} label/>,clock)}
    <button className="icon-button" aria-label="Sound and alerts" title="Sound and alerts" onClick={open}>
      <Icon size={18}/>
    </button>
  </>
}

const icons={coins:Coins,bell:BellRing,wood:BellRing,gavel:Gavel}
export function Soundscape({children}:{children:ReactNode}){
  const [prefs,setPrefs]=useState(settings)
  const [error,setError]=useState('')
  const [mixer]=useState(()=>new Mixer(prefs,setError))
  const [toast,setToast]=useState<(Notice&{id:number})|null>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const slot=useRef<HTMLSpanElement>(null)
  const [clock,setClock]=useState<HTMLElement|null>(null)
  function open(){
    dialog.current?.showModal()
    setClock(slot.current)
  }
  const dismiss=useCallback(()=>dialog.current?.close(),[])
  const alerts=useRef(prefs.alerts)
  const number=useRef(0)
  const timer=useRef(0)
  const signal=useCallback((notice:Notice)=>{
    if(notice.timed)dialog.current?.close()
    if(document.hidden)return
    void mixer.play(notice.sound)
    if(notice.text===null){window.clearTimeout(timer.current);setToast(null);return}
    if(!alerts.current||!notice.text)return
    setToast({...notice,id:++number.current})
    window.clearTimeout(timer.current)
    timer.current=window.setTimeout(()=>setToast(null),3200)
  },[mixer])
  useEffect(()=>{
    const visibility=()=>{
      if(document.hidden)setToast(null)
      mixer.visibility()
    }
    window.addEventListener('click',mixer.activate,true)
    window.addEventListener('keydown',mixer.activate,true)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      window.removeEventListener('click',mixer.activate,true)
      window.removeEventListener('keydown',mixer.activate,true)
      document.removeEventListener('visibilitychange',visibility)
      window.clearTimeout(timer.current)
      mixer.dispose()
    }
  },[mixer])
  function change(part:Partial<Options>){
    const next={...prefs,...part}
    setError('')
    setPrefs(next)
    mixer.configure(next)
    alerts.current=next.alerts
    if(!next.alerts)setToast(null)
    if(part.effects)void mixer.play('coins')
  }
  const silent=(!prefs.effects||!prefs.fxLevel)&&(!prefs.music||!prefs.scoreLevel)
  const Icon=toast?icons[toast.sound]:BellRing
  return <Signal.Provider value={signal}>
    <Controls.Provider value={{open,dismiss,silent,clock}}>
      {children}
    </Controls.Provider>
    <div className="guild-alert" aria-live="polite" aria-atomic="true">
      {toast&&<div key={toast.id}><Icon size={19} aria-hidden/>{toast.text}</div>}
    </div>
    <dialog className="sound-options" ref={dialog} onClose={()=>setClock(null)} aria-labelledby="sound-title"
      onClick={e=>{if(e.target===dialog.current)dismiss()}}>
      <div>
        <header><h2 id="sound-title">Sound &amp; alerts</h2><span ref={slot} className="sound-clock"/>
          <button aria-label="Close sound settings" onClick={dismiss}><X size={20}/></button>
        </header>
        <section>
          {(['music','effects','alerts'] as const).map(k=>{
            const Symbol=k==='music'?Music:k==='effects'?Volume2:BellRing
            const label=k==='music'?'Music':k==='effects'?'Sound effects':'In-game alerts'
            const level=k==='music'?'scoreLevel':'fxLevel'
            return <div className="sound-row" key={k}>
              <label><Symbol size={19} aria-hidden/>{label}
                <input type="checkbox" role="switch" checked={prefs[k]} onChange={e=>change({[k]:e.target.checked})}/>
              </label>
              {k==='music'&&<small>Valoria · Moonlit Harbour</small>}
              {k==='alerts'?<small>Show notices for turns, auctions, treasure and chat. Live timers keep running.</small>:
                <div className="level">
                  <input type="range" min="0" max="100" aria-label={label+' volume'} aria-valuetext={prefs[level]+'%'} value={prefs[level]}
                    disabled={!prefs[k]} onChange={e=>change({[level]:Number(e.target.value)})}
                    onPointerUp={()=>{if(k==='effects')void mixer.play('coins')}}/>
                  <span>{prefs[level]}%</span>
                </div>}
            </div>
          })}
          {error&&<p role="alert">{error}</p>}
          <button className="primary-action full" onClick={dismiss}>Done</button>
        </section>
      </div>
    </dialog>
  </Signal.Provider>
}
