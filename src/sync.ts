// While a snapshot is loading, fold any number of wakeups into one trailing
// read. Each caller handles its own errors. Never queue player actions here.
export function queueReads(read:()=>Promise<void>,canRead:()=>boolean){
  let running=false,pending=false
  return async function wake(){
    if(!canRead())return
    if(running){pending=true;return}
    running=true
    try{
      do{
        pending=false
        await read()
      }while(pending&&canRead())
    }finally{running=false}
  }
}

// The device wall clock can jump. Time both the request and the countdown
// with performance.now(). The server makes the final decision on late actions.
export function eventClock(remaining:number,start:number,received:number,hunt:boolean){
  const latency=Math.min(1000,Math.max(0,received-start)/2)
  const left=Math.max(0,remaining-latency)
  return {endsAt:received+left,pause:Math.max(150,Math.min(hunt?3000:1300,left+50))}
}
