import {useCountdown} from './Countdown'
import {clockFace} from './roundTime'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Castle,Church,Clock3,Compass,Anchor,Mountain,Sun,Moon,Trees,Wind,Anvil,MapPin,Check,LockKeyhole} from 'lucide-react'
import {goods,money} from './marketInfo'
import type {Receipt} from './Auction'
import {supabase} from './client'
import './hunt.css'

type Summary={day:number;prize:number;mistakes:number;eligible:boolean;status:'playing'|'found'|'left'|'missed'|'expired'}
export type Treasure=Summary & {award:number;site:number;winners:string[];misses:number}
type Progress=Summary & {name:string;turn:number;stage:number;wrong:number[];searches:number[];clues:string[]
  puzzle:{prompt:string;options:string[]}|null;remaining:number;endsAt:number}
export type HuntSheet={day:number;revision:number;phase:'hunt';hunt:Progress}

const sites=['Keep','Abbey','Grove','Peak','Forge','Mill','Docks','Cave']
const symbols=[Castle,Church,Trees,Mountain,Anvil,Wind,Anchor,MapPin]
const outcome={playing:'',found:'Treasure found',missed:'All three searches used',left:'You left the hunt',expired:'Time ran out'}
const steps=['The riddle','The merchant’s tally','The jeweller’s test','Search the map']
const verdict=(t:Summary)=>t.eligible?outcome[t.status]:'Practice · '+outcome[t.status]

export function HuntResult({t}:{t:Treasure}){
  return <section className="hunt-result" role="status">
    <Compass size={24} aria-hidden/>
    <div><strong>Treasure Hunt · {sites[t.site-1]}</strong>
      <div>{t.winners.length? t.winners.join(', ')+(t.winners.length>1?' split ':' won ')+money(t.prize)+'.':'No qualifying find. The prize went unclaimed.'}</div>
      <div>{verdict(t)} · Mistakes {t.mistakes} · Wrong searches {t.misses}</div></div>
    {t.award>0&&<strong>+{money(t.award)}</strong>}
  </section>
}

export function Discovery({t,sale,proceed}:{t:Treasure;sale?:Receipt;proceed:()=>void}){
  const title=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    if(!document.querySelector('dialog[open]'))title.current?.focus({preventScroll:true})
    title.current?.closest(".discovery")?.scrollIntoView({block:'start'})
  },[])
  const count=t.winners.length
  return <section className="discovery" aria-label="Treasure Hunt Results">
    <div className="reward-scene">
      <div className="reward-page">
        <h1 ref={title} tabIndex={-1}>Treasure Hunt Results</h1>
        <h2>{count?'The treasure has been found!':'The treasure went unclaimed'}</h2>
        <div className="prize-columns">
          <div className="prize-list">
            <span aria-hidden className="prize-crest"/>
            <b>{count>1?'Joint winners':count?'Winner':'Hidden at'}</b>
            {count?t.winners.map((name,i)=><strong key={i}>{name}</strong>):<strong>{sites[t.site-1]}</strong>}
            {count>0&&<span className="prize-coin">{money(t.prize/count)}{count>1?' each':''}</span>}
          </div>
          <div>
            <h3>Prize distribution</h3>
            <dl className="lot-terms">
              <div><dt>Treasure at the {sites[t.site-1]}</dt><dd>{money(t.prize)}</dd></div>
              <div><dt>Your award</dt><dd>{money(t.award)}</dd></div>
              <div><dt>Puzzle mistakes</dt><dd>{t.mistakes}</dd></div>
              <div><dt>Wrong searches</dt><dd>{t.misses}</dd></div>
            </dl>
            <b>{verdict(t)}</b>
            <p>{t.award>0?'Your share has been added to your cash.':count?'Fewest puzzle mistakes wins. Wrong searches break ties.':'No eligible merchant found the treasure.'}</p>
          </div>
        </div>
        {sale&&<div className="reward-sale">
          <b>Auction</b> · {sale.quantity} {goods[sale.good-1]} · {sale.winner?
            (sale.mine?'You':sale.winner)+' won for '+money(sale.price):'Unsold'}
        </div>}
      </div>
      <button className="reward-next" onClick={proceed}>Continue</button>
    </div>
  </section>
}

function Terrain(){
  return <svg className="terrain" aria-hidden viewBox="0 0 400 280" preserveAspectRatio="none">
    <defs>
      <g id="ridge" stroke="#7c562f" fill="#c2a16a" strokeWidth="1.3">
        <path d="M0 25L15 4L22 12L31 0L51 25M10 25L26 6M30 3L35 16L43 21M14 5L16 16L20 18"/>
        <path d="M7 28h31m-12 4h17"/>
      </g>
      <g id="fir" stroke="#404b32" fill="#697347"><path d="M0 19V12M-6 14L-2 7H-4L0 0L4 7H2L6 14Z"/></g>
      <path id="water" d="M-2 132Q35 118 71 137T147 141T219 142T300 139T407 139"/>
      <path id="road" d="M207 -5Q185 49 202 91T198 170T205 285"/>
    </defs>
    <path fill="#879059" opacity=".37" d="M0 45Q88 87 164 49T311 30L400 50V0H0ZM0 191Q106 184 184 235T400 210V280H0Z"/>
    {[[9,22],[127,85],[301,3],[331,12],[40,236],[302,225],[350,239]].map(([x,y])=>
      <use key={x} href="#ridge" x={x} y={y}/>)}
    {[[11,91],[103,18],[242,100],[314,73],[15,162],[144,231],[231,183],[301,246],[365,162]].map(([x,y])=>
      <g key={x} opacity=".76">{[0,1,2,3,4].map(n=><use key={n} href="#fir" x={x+(n%3)*10} y={y+Math.floor(n/3)*12-(n%2)*5}/>)}</g>)}
    <path fill="none" stroke="#88613f" strokeWidth="2" strokeDasharray="4 5" d="M45 65Q110 34 160 70T242 57T354 64M28 210Q72 183 153 208T264 191T370 210"/>
    <g fill="none">
      <use href="#road" stroke="#856038" strokeWidth="9"/>
      <use href="#road" stroke="#f4d999" strokeWidth="6"/>
      <use href="#water" stroke="#36616a" strokeWidth="15"/>
      <use href="#water" stroke="#7fa7a2" strokeWidth="12"/>
      <use href="#water" stroke="#d7e8c9" strokeDasharray="14 5 3 5"/>
    </g>
    <g transform="translate(194 122) rotate(9)" stroke="#694925" strokeWidth="2">
      <path fill="#b98c54" d="M0 0H18V38H0Z"/>
      {[5,12,19,26,33].map(y=><path key={y} d={'M0 '+y+'h18'}/>)}
    </g>
  </svg>
}

export function Hunt({h,room,refresh,blocked}:{blocked:boolean;h:Progress;room:string;refresh:()=>void}){
  const [pick,setPick]=useState<number|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState<{turn:number;message:string}|null>(null)
  const [leave,setLeave]=useState(false)
  useEffect(()=>{if(blocked)setLeave(false)},[blocked])
  const box=useRef<HTMLElement>(null)
  const seconds=useCountdown(h.endsAt)
  const face=clockFace(seconds,true)
  const playing=h.status==='playing'
  const search=playing&&h.stage===4
  const frozen=blocked||busy||!seconds||!playing
  const left=3-(search?h.searches:h.wrong).length
  const action=search?(left===1?'search':'searches'):(left===1?'attempt':'attempts')
  const answer=pick&&h.puzzle?.options[pick-1]
  useEffect(()=>{box.current?.scrollIntoView({block:'start'})},[h.stage,h.status])
  useLayoutEffect(()=>{setPick(null);setLeave(false);setError(null)},[h.turn])
  async function act(action:'answer'|'search'|'leave'){
    if(frozen||performance.now()>=h.endsAt||(!pick&&action!=='leave'))return
    setBusy(true);setError(null)
    try{
      const {error,status}=await supabase!.rpc('valoria_hunt',{p_room:room,p_turn:h.turn,p_action:action,p_choice:action==='leave'?null:pick})
      if(error)setError({turn:h.turn,message:status===0?'Reply interrupted. Check your progress before trying again.':error.message})
      setPick(null)
    }catch{setError({turn:h.turn,message:'Connection interrupted. Check your progress before trying again.'})}
    finally{setBusy(false);refresh()}
  }
  return <section ref={box} className="hunt parchment" aria-label="Treasure Hunt">
    <header className="hunt-title">
      <div><span>Night {h.day} · {h.eligible?money(h.prize)+' prize':'Practice only'}</span><h1><Compass size={24}/> Treasure Hunt</h1></div>
      <strong role="timer" aria-label="Time remaining" className={face.urgent?'short':''}><Clock3 size={17} aria-hidden/>{face.text}</strong>
      <i aria-hidden className="time-rail" data-urgent={face.urgent||undefined} style={{width:face.width}}/>
    </header>
    <div className="hunter"><span className="crest" aria-hidden>{Array.from(h.name)[0]}</span><b>{h.name}</b><span>Mistakes · {h.mistakes}</span></div>
    {!h.eligible&&<p className="hunt-warn">Practice only. You used all three attempts on a puzzle and can still finish for fun.</p>}
    <div className="hunt-grid">
      <section className="puzzle">
        {!seconds?<h2 role="status">Time’s up. Checking results…</h2>:!playing?<div role="status">
          <h2>{verdict(h)}</h2><p>{h.status==='found'&&h.eligible?'Your result is saved. ':''}The next day opens when everyone finishes or the clock runs out.</p>
        </div>:<>
          <div className="puzzle-heading">
            <div className="hunt-step" data-last={left===1||undefined}>Step {h.stage} of 4 · {left} {action} left</div>
            <h2>{steps[h.stage-1]}</h2>
          </div>
          {h.puzzle&&<>
            <p>{h.puzzle.prompt}</p>
            <div className="answers">{h.puzzle.options.map((item,i)=>
              <button key={item} disabled={frozen||h.wrong.includes(i+1)} aria-pressed={pick===i+1}
                onClick={()=>setPick(i+1)}>{item}</button>)}</div>
            {h.wrong.length>0&&<p role="status" className="hunt-warn">{left===1&&h.eligible?'One more mistake here means practice only.':'That answer was incorrect. Try again.'}</p>}
            <button className="hunt-submit" disabled={frozen||!pick} onClick={()=>act('answer')}
              aria-label="Submit answer" aria-description={answer||undefined}>
              {answer?'Submit answer · '+answer:'Submit answer'}</button>
          </>}
          {search&&<p role="status">{h.searches.length?'No treasure at the '+sites[h.searches.at(-1)!-1]+'. Try another site.':'Choose a location using all three clues, then confirm your search.'}</p>}
        </>}
        <div className="hunt-clues" aria-live="polite">
          {[0,1,2].map(i=><div key={i}>{h.clues[i]?<Check size={16}/>:<LockKeyhole size={14}/>}
            {h.clues[i]||'Clue '+(i+1)+' locked'}</div>)}
        </div>
      </section>
      <section>
        <div className="hunt-map" aria-label="Map of Valoria">
          <Terrain/>
          <span className="map-n">North</span><span className="map-s">South</span>
          <span className="map-w">West</span><span className="map-e">East</span>
          {sites.map((site,i)=>{
            const Icon=symbols[i],Seal=i%2===0?Sun:Moon
            const tried=h.searches.includes(i+1)
            return <button key={site} disabled={!search||frozen||tried} aria-pressed={search&&pick===i+1}
              aria-label={site+', '+(i<4?'north':'south')+', '+(i%4<2?'west':'east')+', '+(i%2?'moon':'sun')}
              className={tried?'tried':''} onClick={()=>setPick(i+1)}>
              <span><Icon size={22}/><Seal size={15}/></span><b>{site}</b>
            </button>
          })}
        </div>
        {search&&<button className="hunt-submit" disabled={frozen||!pick} onClick={()=>act('search')}>{pick?'Search the '+sites[pick-1]:'Choose a location'}</button>}
        <p className="hunt-key">The river runs west to east. The king’s road runs north to south. Each site bears a sun or moon.</p>
      </section>
    </div>
    {error?.turn===h.turn&&<p role="alert">{error.message}</p>}
    <p className="hunt-rules">Solve three puzzles privately, then search up to three sites. Three wrong answers on one puzzle put you in practice mode. Among finders, fewest puzzle mistakes wins, then fewest wrong searches. Ties split the prize. Speed doesn’t count.</p>
    {playing&&seconds>0&&(leave?<div className="hunt-leave">
      <span>Leave this hunt and give up the prize?</span>
      <button disabled={busy} onClick={()=>setLeave(false)}>Keep playing</button>
      <button disabled={blocked||busy} onClick={()=>act('leave')}>Confirm leave</button>
    </div>:<button className="hunt-pass" disabled={blocked||busy} onClick={()=>setLeave(true)}>Leave this hunt</button>)}
  </section>
}
