// Use the monotonic deadline derived from the last server snapshot. A tab
// waking up late must skip missed seconds rather than count down in arrears.
export function clockTick(endsAt:number,now:number){
  const ms=Math.max(0,endsAt-now)
  const seconds=Math.ceil(ms/1000)
  return {seconds,delay:seconds?Math.ceil(ms-(seconds-1)*1000):0}
}
export function clockText(seconds:number){
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
export function clockFace(seconds:number,hunt:boolean){
  const duration=hunt?180:30
  const urgent=seconds<=(hunt?20:8)
  return {urgent,width:Math.min(100,100*seconds/duration)+'%',
    text:hunt?clockText(seconds):seconds+'s'}
}
