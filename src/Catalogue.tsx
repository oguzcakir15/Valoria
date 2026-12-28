import './catalogue.css'

export function Ware({id}:{id:number}){
  return <span aria-hidden className="ware" style={{backgroundPosition:((id-1)%3)*50+'% '+(id>3?100:0)+'%'}}/>
}

type Entry={day:number;good:number;title:string;status:string}
type Props={label:string;entries:Entry[];selected:number;choose:(day:number)=>void}

export function Catalogue({label,entries,selected,choose}:Props){
  return <nav className={'register'+(entries.length===1?' only-entry':'')} aria-label={label}>
    <h3>{label}</h3>
    <div className="register-list">
      {entries.map(item=><button key={item.day} aria-pressed={item.day===selected} onClick={()=>choose(item.day)}>
        <span className="register-icon"><Ware id={item.good}/></span>
        <span><small>Day {item.day} · {item.status}</small><b>{item.title}</b></span>
      </button>)}
    </div>
    <select aria-label={label} value={selected} onChange={e=>choose(Number(e.target.value))}>
      {entries.map(item=><option key={item.day} value={item.day}>
        Day {item.day} · {item.title} · {item.status}
      </option>)}
    </select>
  </nav>
}
