// Reads share one in-flight request and at most one trailing refresh. A read
// suspended by the browser must not hold up a fresh snapshot after resume.
// Never put player actions in this queue.
export function queueReads(read:(signal:AbortSignal)=>Promise<void>,canRead:()=>boolean){
  let current:AbortController|undefined,pending=false
  async function wake(){
    if(!canRead())return
    if(current){pending=true;return}
    const controller=current=new AbortController()
    try{
      do{
        pending=false
        await read(controller.signal)
      }while(!controller.signal.aborted&&pending&&canRead())
    }finally{if(current===controller)current=undefined}
  }
  return Object.assign(wake,{cancel(){
    const previous=current
    current=undefined
    pending=false
    previous?.abort()
  }})
}

// A phone can report pageshow, visibility, focus and online together.
// Pause immediately, then fold that burst into a single refresh. A regular
// first pageshow is already covered by the screen's initial read.
export function watchPage(resume:()=>void,suspend:()=>void){
  let parked=false,paused=false,timer=0
  const available=()=>!parked&&!document.hidden&&navigator.onLine
  const pause=()=>{
    window.clearTimeout(timer);timer=0
    if(!paused){paused=true;suspend()}
  }
  const update=()=>{
    if(!available()){pause();return}
    if(timer)return
    timer=window.setTimeout(()=>{
      timer=0
      if(available()){paused=false;resume()}
    },90)
  }
  const hide=()=>{parked=true;pause()}
  const show=(event:PageTransitionEvent)=>{
    parked=false
    if(event.persisted||paused)update()
  }
  window.addEventListener('pagehide',hide)
  window.addEventListener('pageshow',show)
  window.addEventListener('focus',update)
  window.addEventListener('online',update)
  window.addEventListener('offline',pause)
  document.addEventListener('visibilitychange',update)
  if(!available())pause()
  return ()=>{
    window.clearTimeout(timer)
    window.removeEventListener('pagehide',hide)
    window.removeEventListener('pageshow',show)
    window.removeEventListener('focus',update)
    window.removeEventListener('online',update)
    window.removeEventListener('offline',pause)
    document.removeEventListener('visibilitychange',update)
  }
}

// The device wall clock can jump. Time both the request and the countdown
// with performance.now(). The server makes the final decision on late actions.
export function eventClock(remaining:number,start:number,received:number,hunt:boolean){
  const latency=Math.min(1000,Math.max(0,received-start)/2)
  const left=Math.max(0,remaining-latency)
  return {endsAt:received+left,pause:Math.max(150,Math.min(hunt?3000:1300,left+50))}
}
