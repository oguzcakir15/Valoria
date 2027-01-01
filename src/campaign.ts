import type {Room} from './types'

export const huntNight={10:5,15:8,30:15}

// Ordinary days finish together, with no countdown. For planning, allow
// the full hunt and one 30-second auction per five eligible nights on average.
// Late bids, early passes and the group's pace can change the actual time.
export function playTime(days:Room['game_days']){
  const nights=3+Math.ceil((days-1)*0.2*0.5)
  return '~'+(days+nights)+'–'+(days*2+nights)+' min'
}
