import type {Edition,Fair} from './marketInfo'
import {goods} from './goods.ts'

type Notice={day:number;title:string;detail:string;good?:number}
type Issue=Pick<Edition,'day'|'outlook'|'fair'|'event'>
const shocks=['Wheat frost','Logging halted','Flooded mines','Silk delayed','Spice raid','Royal order']
const arrivals=['Wheat harvest','Timber arrives','New iron seam','Silk supply','Spice fleet','Jewel sale']

// Use only the public wheat forecast and announced itinerary. A surprise
// belongs to yesterday's edition and needs an actual settlement.
export function mapDay(day:number,news:Issue[],history:{day:number}[]){
  const today=news.find(n=>n.day===day)
  const outlook=today?.outlook??null
  const preview=today?.fair
  const valid=(n:number)=>Number.isInteger(n)&&n>0&&n<=goods.length
  const fair:Fair|undefined=preview&&(preview.day===day||preview.day===day+1)&&
    valid(preview.ample)&&valid(preview.tight)&&preview.ample!==preview.tight?
      {day:preview.day,ample:preview.ample,tight:preview.tight}:undefined
  const yesterday=day-1
  const event=yesterday>0&&history.some(row=>row.day===yesterday)?news.find(n=>n.day===yesterday)?.event:null
  let notice:Notice|undefined
  if(event&&valid(Math.abs(event))){
    const good=Math.abs(event)
    const story=(event>0?shocks:arrivals)[good-1]
    notice={day:yesterday,title:story,detail:'Day '+yesterday+' close',good}
  }else if(fair){
    notice={day,title:fair.day===day?'Fair today':'Fair tomorrow',
      detail:goods[fair.ample-1]+' in · '+goods[fair.tight-1]+' out'}
  }else if(outlook){
    notice={day,title:'Wheat outlook',detail:{good:'Favourable',mixed:'Mixed',poor:'Poor'}[outlook]}
  }else if(today)notice={day,title:'The Herald',detail:'Day '+day}
  return {outlook,fair,notice}
}
