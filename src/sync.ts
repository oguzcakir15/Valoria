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
