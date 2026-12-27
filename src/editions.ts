import type {Edition, Report} from './marketInfo'

// Keep the two sources distinct even if they give the same forecast.
type Dispatch={index:number;source:string;report:Report}
export function dispatches(issue:Edition){
  const credible:Dispatch[]=[],rumours:Dispatch[]=[]
  issue.reports.forEach((pair,index)=>pair.forEach((report,j)=>{
    const target=report.tier==='credible'?credible:report.tier==='unverified'?rumours:null
    target?.push({index,source:j===0?'Merchant press':'Regional supplier',report})
  }))
  return {credible,rumours}
}
