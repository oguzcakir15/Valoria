import harbour from './audio/harbour.mp3'
import bell from './audio/bell.mp3'
import coins from './audio/coins.mp3'
import wood from './audio/wood.mp3'
import gavel from './audio/gavel.mp3'
import type {Cue} from './events'
const files={harbour,bell,coins,wood,gavel}
export const defaults={music:false,effects:true,alerts:true,scoreLevel:35,fxLevel:52}
export type Options=typeof defaults
const key='valoria:sound:v1'
export function settings():Options{
  const prefs={...defaults}
  try{
    const raw=JSON.parse(localStorage.getItem(key)??'{}')
    for(const k of ['music','effects','alerts'] as const)if(typeof raw[k]==='boolean')prefs[k]=raw[k]
    for(const k of ['scoreLevel','fxLevel'] as const)if(Number.isInteger(raw[k])&&raw[k]>=0&&raw[k]<=100)prefs[k]=raw[k]
  }catch{/* Use defaults if storage is unavailable. */}
  return prefs
}

// One user-activated mixer per tab. Music is never requested while disabled.
export class Mixer{
  private ctx?:AudioContext
  private score?:GainNode
  private effects?:GainNode
  private loop?:AudioBufferSourceNode
  private starting=false
  private musicFailed=false
  private buffers=new Map<keyof typeof files,Promise<AudioBuffer>>()
  private closed=false
  private serial=0
  private options:Options
  private report:(message:string)=>void

  constructor(options:Options,report:(message:string)=>void){
    this.options=options
    this.report=report
  }
  private load(name:keyof typeof files){
    const cached=this.buffers.get(name)
    if(cached)return cached
    const context=this.ctx!
    const data=fetch(files[name]).then(r=>{
      if(!r.ok)throw Error('Audio unavailable')
      return r.arrayBuffer()
    }).then(bytes=>context.decodeAudioData(bytes))
    this.buffers.set(name,data)
    data.catch(()=>this.buffers.delete(name))
    return data
  }
  private volumes(){
    if(!this.ctx||!this.effects||!this.score)return
    const o=this.options,t=this.ctx.currentTime
    this.effects.gain.setTargetAtTime(o.effects?o.fxLevel/100:0,t,.01)
    this.score.gain.setTargetAtTime(o.music?o.scoreLevel/100:0,t,.08)
  }
  private async startLoop(){
    if(this.musicFailed||this.starting||this.loop||!this.options.music||!this.ctx||!this.score)return
    this.starting=true
    try{
      const clip=await this.load('harbour')
      if(this.closed||!this.options.music||document.hidden)return
      const source=this.ctx.createBufferSource()
      source.buffer=clip
      source.loop=true
      source.connect(this.score)
      source.start()
      this.loop=source
    }catch{
      if(!this.closed&&this.options.music){
        this.musicFailed=true
        this.report('Music unavailable. Toggle music to retry.')
      }
    }
    finally{this.starting=false}
  }
  activate=()=>{
    if(document.hidden||this.closed||(!this.options.music&&!this.options.effects))return
    try{
      if(!this.ctx){
        this.ctx=new AudioContext()
        this.score=this.ctx.createGain()
        this.effects=this.ctx.createGain()
        this.score.gain.value=this.effects.gain.value=0
        this.score.connect(this.ctx.destination)
        this.effects.connect(this.ctx.destination)
        this.volumes()
      }
      if(this.ctx.state!=='running')void this.ctx.resume().catch(()=>this.report('Tap to resume sound.'))
      void this.startLoop()
    }catch{this.report('Audio is unavailable in this browser.')}
  }
  visibility=()=>{
    if(!this.ctx)return
    if(document.hidden){
      this.serial++
      void this.ctx.suspend().catch(()=>{})
    }else this.activate()
  }
  configure(options:Options){
    this.options=options
    try{localStorage.setItem(key,JSON.stringify(options))}catch{/* Session-only settings. */}
    if(!options.music)this.musicFailed=false
    if(!options.music&&this.loop){
      this.loop.stop()
      this.loop=undefined
    }
    if(!options.effects)this.serial++
    this.activate()
    this.volumes()
  }
  async play(name:Cue){
    if(!this.ctx||!this.effects||!this.options.effects||!this.options.fxLevel||document.hidden)return
    const id=++this.serial
    const time=performance.now()
    try{
      const data=await this.load(name)
      if(this.closed||this.serial!==id||document.hidden||performance.now()-time>1400)return
      const source=this.ctx.createBufferSource()
      source.buffer=data
      source.connect(this.effects)
      source.start()
    }catch{if(!this.closed)this.report('Sound effects are unavailable.')}
  }
  dispose(){
    this.closed=true
    void this.ctx?.close().catch(()=>{})
  }
}
