import {useState,type CSSProperties} from 'react'
import {useSoundSettings} from './Soundscape'
import night from './court-night.webp'
import day from './court-day.webp'

type Props={
  dark:boolean;toggle:()=>void;enter:(create:boolean)=>void
  guide:()=>void;resume?:()=>void
}

// Coordinates in the two illustrated menu sheets, normalised to 800 × 450.
// Buttons render their own region, including in the stacked phone layout.
type Rect=[number,number,number,number]
function region([x,y,w,h]:Rect):CSSProperties{
  return {
    '--x':x/8+'%','--y':y/4.5+'%','--w':w/8+'%','--h':h/4.5+'%',
    '--ratio':w+'/'+h,'--size':80000/w+'% '+45000/h+'%',
    '--position':100*x/(800-w)+'% '+100*y/(450-h)+'%'
  } as CSSProperties
}
export function TitleScreen({dark,toggle,enter,guide,resume}:Props){
  const settings=useSoundSettings()
  const [loaded,ready]=useState('')
  const art=dark?night:day
  const actions=[
    {label:'Create Room',click:()=>enter(true)},
    {label:'Join Room',click:()=>enter(false)},
    {label:'How to Play',click:guide},
    {label:'Settings',click:settings}
  ]
  return <main className={'title-stage '+(dark?'moonlit':'sunlit')+(loaded===art?' illustrated':'')}
    style={{'--painting':'url("'+art+'")'} as CSSProperties}>
    <div className="title-board">
      <img key={art} src={art} alt="" draggable={false} fetchPriority="high" onLoad={()=>ready(art)} onError={()=>ready('')}/>
      <h1 style={region(dark?[162,0,443,122]:[174,0,420,131])}>Valoria</h1>
      <button className="sky-switch" aria-label="Toggle light or dark theme" aria-pressed={dark} onClick={toggle}
        style={region(dark?[684,40,85,44]:[621,47,97,46])}>{dark?'Light':'Dark'}</button>
      <nav aria-label="Main menu">
        {actions.map(({label,click},i)=><button key={label} onClick={click}
          style={region(dark?[452,126+i*58,273,57]:[402,127+i*60,316,60])}>{label}</button>)}
      </nav>
      {resume&&<button className="last-finish" onClick={resume}>View last results &amp; rematch</button>}
    </div>
  </main>
}
