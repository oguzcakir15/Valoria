import {useLayoutEffect,useState} from 'react'
import {clockFace,clockTick} from './roundTime'
import type {Round} from './priceCalls'

// Tick on the next visible change. An accepted late bid can move the
// deadline, including while a player is reading the guide or chatting.
export function useCountdown(endsAt:number){
  const [seconds,show]=useState(()=>clockTick(endsAt,performance.now()).seconds)
  useLayoutEffect(()=>{
    let timer=0
    const update=()=>{
      window.clearTimeout(timer)
      const tick=clockTick(endsAt,performance.now())
      show(tick.seconds)
      if(tick.delay)timer=window.setTimeout(update,tick.delay)
    }
    update()
    document.addEventListener('visibilitychange',update)
    return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',update)}
  },[endsAt])
  return seconds
}

export function CompactClock({round,label=false}:{round:Round;label?:boolean}){
  const seconds=useCountdown(round.endsAt!)
  const hunt=round.phase==='hunt'
  const face=clockFace(seconds,hunt)
  return <b className="compact-clock" role="timer" data-urgent={face.urgent||undefined}>
    {label&&(hunt?'Hunt · ':'Auction · ')}{seconds?face.text:'Closing…'}
  </b>
}
