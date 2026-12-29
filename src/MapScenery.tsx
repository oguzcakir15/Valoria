import {memo} from 'react'
import {ChevronRight,CloudRain,CloudSun,Sun,ScrollText} from 'lucide-react'
import {Ware} from './Catalogue'
import type {mapDay} from './mapDay'
import './mapScenery.css'

type Day=ReturnType<typeof mapDay>
type Dispatch={notice:NonNullable<Day['notice']>;outlook:Day['outlook'];read:()=>void}
export function MapDispatch({notice,outlook,read}:Dispatch){
  const Icon=outlook==='good'?Sun:outlook==='mixed'?CloudSun:outlook==='poor'?CloudRain:ScrollText
  const {title,detail,good,day}=notice
  return <button className="map-dispatch" onClick={read} aria-label={'Read Day '+day+' Herald · '+title+' · '+detail}>
    {good?<Ware id={good}/>:<Icon aria-hidden size={22}/>}
    <span><b>{title}</b><small>{detail}</small></span><ChevronRight size={16} aria-hidden/>
  </button>
}

// Coordinates follow the illustrated 1280 × 720 map, including when the map
// shares the screen with the ledger. Nothing in this layer receives input.
const lamps=[[674,164],[613,131],[638,110],[696,101],[176,272],[272,291],[313,263],
  [1063,217],[1065,306],[1114,296],[278,458],[355,433],[457,442],[491,474],
  [847,467],[893,471],[975,465],[1030,461],[1094,533],[940,550],[1189,627]]
const colours=['#a7251f','#f9ba3f','#194277']
function Pennants({right=false}:{right?:boolean}){
  return <g transform={right?'translate(1280 0) scale(-1 1)':undefined} stroke="#4e290d" strokeLinejoin="round">
    <path d="M-8 4 Q192 129 392 -8" strokeWidth="5" fill="none"/>
    <path d="M-8 3 Q192 128 392 -9" stroke="#fac16c" strokeWidth="2" fill="none"/>
    {Array.from({length:11},(_,i)=>{
      const t=(i+.6)/11
      return <g key={i} transform={'translate('+(-8+400*t)+' '+(4+250*t-262*t*t)+') rotate('+Math.atan((250-524*t)/400)*180/Math.PI+')'}>
        <path d="M-14 0H14L3 41Z" fill={colours[i%3]} strokeWidth="2"/>
        <path d="M-10 4H10L3 32Z" fill="none" stroke="#ffe199" strokeWidth="1.5"/>
        <path d="M-12 1L2 35L0 1Z" fill="#fff2b2" opacity=".25" stroke="none"/>
      </g>
    })}
  </g>
}

function Pavilion(){
  return <g className="pavilion" transform="translate(794 334) scale(.84)" stroke="#482915" strokeLinejoin="round" strokeWidth="1.75">
    <defs>
      <linearGradient id="canvas-folds">
        <stop stopColor="#4d150c" stopOpacity=".35"/><stop offset=".13" stopColor="#ffdb8a" stopOpacity=".3"/>
        <stop offset=".22" stopColor="#502c1a" stopOpacity=".28"/><stop offset=".35" stopColor="#ffdc8d" stopOpacity=".42"/>
        <stop offset=".43" stopColor="#5b260b" stopOpacity=".2"/><stop offset=".5" stopColor="#ffa243" stopOpacity=".08"/>
        <stop offset=".62" stopColor="#461b0b" stopOpacity=".45"/><stop offset=".72" stopColor="#de832b" stopOpacity=".14"/>
        <stop offset="1" stopColor="#260f0a" stopOpacity=".6"/>
      </linearGradient>
      <linearGradient id="awning-shade" x2="0" y2="1">
        <stop stopColor="#371311" stopOpacity=".66"/><stop offset="1" stopColor="#8d370d" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <ellipse rx="63" ry="11" cx="12" cy="3" fill="#43200f" stroke="none" opacity=".45"/>
    <path d="M-65 5L-38-40M66 4L38-40M0-65V-102" fill="none" strokeWidth="2.5"/>
    <path d="M1-99Q12-103 21-97T45-98L34-87L44-83Q30-78 20-84T1-84Z" fill="#9b221a"/>
    <circle cy="-102" r="4" fill="#ffd366"/>
    <path d="M-40-42H40L47 1Q0 12-47 1Z" fill="#ebcb89"/>
    <path d="M-40-36L-47 1L-31 4L-27-34M39-36L47 1L31 4L27-34" fill="#8d231b"/>
    <path d="M0-36Q-4-5-21 6H21Q5-6 0-36Z" fill="#391b13"/>
    <path d="M-47-42Q-27-47 0-78Q27-47 47-42Q0-30-47-42Z" fill="#fff1bd"/>
    <path d="M-47-42Q-27-47 0-78Q-17-50-29-38ZM-11-36L0-78L11-36ZM29-38Q18-50 0-78Q27-47 47-42Z" fill="#bb3020"/>
    <path d="M-47-42Q-22-51 0-78Q25-47 47-42L41-33L47 1Q0 12-47 1L-41-32Z" fill="url(#canvas-folds)" stroke="none"/>
    <path d="M-41-34Q0-22 41-34L43-14Q0-6-43-14Z" fill="url(#awning-shade)" stroke="none"/>
    <path d="M-35-38L-42-3M-21-34L-27 2M-12-34L-15-7M-7-34L-7-21M6-29L7-17M19-32L24-4M35-33L39-5M-36-42L-5-69M-21-40L-3-71M-10-38L-2-59M3-67L22-42M16-51L33-42" opacity=".52" strokeWidth="1" fill="none"/>
    <path d="M-46-42Q0-29 46-42L45-33Q34-25 30-31Q23-22 15-28Q0-20-15-28Q-24-22-30-31Q-38-25-46-33Z" fill="#234365"/>
    <path d="M-44-39Q0-27 44-39" stroke="#fccc63" fill="none" strokeWidth="3"/>
    <path d="M-40 5V-10L-30-13L-18-10V5L-29 9Z" fill="#ac632a"/>
    <path d="M-40-10L-29-6L-18-10M-29-6V9M-39 3L-30-5M-29-5L-18 5M-12 5Q1-4 13 5" fill="none"/>
    <path d="M21-8Q30-25 40-8L39 4Q30 10 22 4Z" fill="#92511c"/>
    <ellipse cx="30.5" cy="-10" rx="9" ry="3" fill="#e2ad56"/>
    <path d="M21-5Q30-1 40-5M21 2Q30 6 40 2" fill="none" strokeWidth="2.5"/>
  </g>
}

type Scene={outlook:Day['outlook'];dusk:boolean;fair:'today'|'tomorrow'|null}
export const MapScenery=memo(function MapScenery({outlook,dusk,fair}:Scene){
  const wet=outlook==='poor'
  return <svg className="map-scenery" aria-hidden="true" focusable="false" viewBox="0 0 1280 720"
    preserveAspectRatio="none">
    <defs>
      <radialGradient id="map-sun">
        <stop stopColor={dusk?'#ffb250':'#fff6b2'} stopOpacity=".8"/>
        <stop offset=".55" stopColor={dusk?'#f18248':'#ffe19b'} stopOpacity=".32"/>
        <stop offset="1" stopColor="#ffcb7a" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id="map-mist">
        <stop stopColor="#f9f3e2" stopOpacity=".62"/><stop offset="1" stopColor="#d4e5ef" stopOpacity="0"/>
      </radialGradient>
      <path id="water-glint" d="M-19 0l9-1 4 .7 8-1.3 5 1.2 12 .4-10 .8-4-.1-8 1-6-1.2Z"/>
      <radialGradient id="map-lamp">
        <stop stopColor="#fff8bc"/><stop offset=".18" stopColor="#ffd251" stopOpacity=".93"/>
        <stop offset=".48" stopColor="#ff9d22" stopOpacity=".5"/><stop offset="1" stopColor="#ff6a16" stopOpacity="0"/>
      </radialGradient>
      <linearGradient id="map-shaft" x2="0" y2="1">
        <stop stopColor="#fff9c4" stopOpacity=".52"/><stop offset="1" stopColor="#fff9c4" stopOpacity="0"/>
      </linearGradient>
      <pattern id="map-rain" width="198" height="174" patternUnits="userSpaceOnUse" patternTransform="matrix(1 0 -.35632 1 0 0)">
        <path d="M20 5v14M75 29v25M156 70v20M90 148v16M36 88v22M166 119v14M119 2v17M8 130v12M113 90v15M185 35v17"
          stroke="#ddf2ff" strokeWidth="1.7" strokeLinecap="round" opacity=".56"/>
      </pattern>
    </defs>
    {fair==='today'&&<Pavilion/>}
    {(dusk||outlook==='good')&&<g>
      <ellipse cx={dusk?1070:225} cy="8" rx="570" ry="390" fill="url(#map-sun)"/>
      {!dusk&&<path className="sun-shaft" d="M70-5L405 535H545L111-5ZM126-5L625 540H690L149-5ZM190-5L880 430H1050L247-5Z" fill="url(#map-shaft)"/>}
    </g>}
    {(wet||outlook==='mixed')&&<g className="map-mist" opacity={dusk ? .42 : wet ? .9 : .68} fill="url(#map-mist)">
      <ellipse cx="242" cy="98" rx="382" ry="64"/><ellipse cx="160" cy="64" rx="260" ry="72"/>
      <ellipse cx="1042" cy="73" rx="384" ry="62"/><ellipse cx="1195" cy="128" rx="276" ry="78"/>
    </g>}
    {!wet&&<g className="map-birds" fill="none" stroke={dusk?'#160e1b':'#342612'} strokeWidth="3" strokeLinecap="round">
      <path d="M0 0Q12-1 18 9Q20-1 33-5M50-8Q58-11 62-4Q66-14 75-14M31 23Q42 22 46 29Q50 19 62 18"/>
    </g>}
    <g fill={dusk?'#ffcf72':'#fff6c5'}>
      <g className="map-swell">
        <use href="#water-glint" x="923" y="632"/><use href="#water-glint" x="1093" y="651"/>
        <use href="#water-glint" x="1192" y="665"/><use href="#water-glint" x="827" y="681"/>
        <use href="#water-glint" transform="translate(667 450) scale(.55)"/>
        <use href="#water-glint" transform="translate(600 349) scale(.45)"/>
      </g>
      <g className="map-swell echo">
        <use href="#water-glint" x="945" y="626"/><use href="#water-glint" x="1120" y="643"/>
        <use href="#water-glint" x="1080" y="671"/><use href="#water-glint" x="993" y="692"/>
        <use href="#water-glint" transform="translate(682 535) scale(.67)"/>
        <use href="#water-glint" transform="translate(421 253) scale(.4)"/>
      </g>
    </g>
    {dusk&&<g className="map-lights">
      {lamps.map(([x,y],i)=><g key={x} transform={'translate('+x+' '+y+') scale('+(i%3===0?1:.72)+')'}>
        <circle r="20" fill="url(#map-lamp)"/><rect x="-2.5" y="-5" width="5" height="10" rx="2" fill="#fff5a4"/>
      </g>)}
      <g fill="#ffcc67" opacity=".8">
        <use href="#water-glint" transform="translate(1099 565) scale(.4)"/>
        <use href="#water-glint" transform="translate(1093 574) scale(.7)"/>
        <use href="#water-glint" transform="translate(1097 581) scale(.28)"/>
        <use href="#water-glint" transform="translate(945 586) scale(.6)"/>
      </g>
    </g>}
    {wet&&<rect className="map-showers" x="-2" y="-180" width="1355" height="904" fill="url(#map-rain)"/>}
    {fair&&<Pennants right/>}
    {fair==='today'&&<Pennants/>}
  </svg>
})
