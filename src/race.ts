import type {Sheet} from './Market'
import {money} from './goods.ts'

type PublicSeat={name:string;wealth:number}
export type RaceDay={day:number;board:PublicSeat[]}
type Place={name:string;mine:boolean;rank:number;score:number}

const inRace=(day:number,days:number)=>Number.isInteger(day)&&day>=days-2&&day<=days
const key=(guest:string)=>'valoria:crown-race:'+guest

// Keep just the last trading estimate seen for each of the last three days.
// Only room-visible names and wealth may enter this tab's optional replay.
function readDay(row:RaceDay,days:number):RaceDay|null{
  if(!row||!inRace(row.day,days)||!Array.isArray(row.board)||row.board.length<2||row.board.length>4)return null
  const names=new Set<string>()
  const board:PublicSeat[]=[]
  for(const p of row.board){
    if(!p||typeof p.name!=='string'||!p.name||names.has(p.name)||!Number.isSafeInteger(p.wealth))return null
    names.add(p.name)
    board.push({name:p.name,wealth:p.wealth})
  }
  return {day:row.day,board}
}
export function recordRace(previous:RaceDay[],s:Pick<Sheet,'day'|'players'|'phase'|'abandoned'>,days:number){
  if(s.phase!=='in_game'||s.abandoned||!inRace(s.day,days))return previous
  const row=readDay({day:s.day,board:s.players},days)
  const last=previous.at(-1)
  if(!row||(last&&last.day>row.day))return previous
  if(last?.day===row.day){
    if(last.board.length===row.board.length&&row.board.every((p,i)=>p.name===last.board[i].name&&p.wealth===last.board[i].wealth))return previous
    return [...previous.slice(0,-1),row]
  }
  return [...previous,row]
}
export function saveRace(guest:string,room:string,days:number,rows:RaceDay[]){
  try{sessionStorage.setItem(key(guest),JSON.stringify({room,days,rows}))}catch{/* Still available in memory. */}
}
export function readRace(guest:string,room:string,days:number):RaceDay[]{
  try{
    const stored=JSON.parse(sessionStorage.getItem(key(guest))??'null')
    if(stored?.room!==room||stored.days!==days||!Array.isArray(stored.rows)||stored.rows.length>3)return []
    const rows:RaceDay[]=[]
    for(const value of stored.rows){
      const row=readDay(value,days)
      if(!row||row.day<=(rows.at(-1)?.day??0))return []
      rows.push(row)
    }
    return rows
  }catch{return []}
}

// Match the actual roster again at the finish. A remembered estimate can
// never decide a winner or be used as a substitute for a missing final score.
export function replayDays(rows:RaceDay[],final:Place[]){
  return rows.flatMap(({day,board})=>{
    if(board.length!==final.length||!final.every(p=>board.some(b=>b.name===p.name)))return []
    const players=board.map(p=>({name:p.name,score:p.wealth,mine:final.some(f=>f.mine&&f.name===p.name),
      rank:1+board.filter(other=>other.wealth>p.wealth).length})).sort((a,b)=>b.score-a.score)
    return [{day,players}]
  })
}

export function racePosition(players:Pick<Sheet['players'][number],'name'|'wealth'|'mine'>[]){
  const self=players.find(p=>p.mine)
  const others=players.filter(p=>!p.mine).sort((a,b)=>b.wealth-a.wealth)
  if(!self||!others.length)return null
  const rank=1+others.filter(p=>p.wealth>self.wealth).length
  const gap=self.wealth-others[0].wealth
  const rival=others[0].wealth===others[1]?.wealth?null:others[0].name
  const line=gap===0?'You share the lead':gap<0?money(-gap)+' behind '+(rival??'the leaders'):
    'You lead'+(rival?' '+rival:'')+' by '+money(gap)
  return {rank,line}
}

export function winningMargin(players:Place[]){
  if(players.length<2)return ''
  if(players[0].score===players[1].score){
    const count=players.filter(p=>p.rank===1).length
    return count===players.length?'All merchants tied':count+' share first place'
  }
  return 'Won by '+money(players[0].score-players[1].score)
}

// Only compare a player's most recently recorded finish of this length.
// A first outing has no previous score to beat.
export function recordGain(records:readonly {id:string;days:number;score:number}[],room:string,days:number){
  const [current,...previous]=records.filter(r=>r.days===days)
  if(current?.id!==room||!previous.length)return null
  const gain=current.score-Math.max(...previous.map(r=>r.score))
  return gain>0?gain:null
}
