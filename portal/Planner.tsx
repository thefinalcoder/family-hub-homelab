import {useState} from 'react'
const iso=(d:Date)=>d.toLocaleDateString('sv-SE')
export function Planner({events,edit,add,agenda,base}:any){
 const [view,show]=useState('Month'),[cursor,move]=useState(new Date())
 const first=new Date(cursor)
 if(view==='Month')first.setDate(1)
 first.setDate(first.getDate()-first.getDay())
 function shift(n:number){
  const t=new Date(cursor)
  if(view==='Month'){t.setDate(1);t.setMonth(t.getMonth()+n)}else t.setDate(t.getDate()+7*n)
  move(t)
 }
 return <><section className="planner"><header>{['Month','Week','Agenda'].map(v=><button className={view===v?'active':''} key={v} onClick={()=>show(v)}>{v}</button>)}<button className="active" onClick={()=>add(iso(cursor))}>+ Event</button></header>
 {view!=='Agenda'&&<><header><button onClick={()=>shift(-1)} aria-label="Previous">‹</button><h2>{cursor.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2><button onClick={()=>move(new Date())}>Today</button><button onClick={()=>shift(1)} aria-label="Next">›</button></header>
 <div className="week">{'SMTWTFS'.split('').map((v,i)=><small key={i}>{v}</small>)}
 {Array.from({length:view==='Week'?7:42},(_,i)=>{
 const d=new Date(first);d.setDate(d.getDate()+i);const day=iso(d)
 return <div key={day} className={day===iso(new Date())?'active':''}><button aria-label={'Add event on '+day} onClick={()=>add(day)}>{d.getDate()}</button>
 {events.filter((v:any)=>v.day===day).map((v:any,j:number)=><button className="appt" key={j} onClick={()=>v.editable?edit(v):window.location.assign(base+':10446/apps/calendar/')}>{v.start} {v.title}</button>)}</div>
 })}</div><small>Pacific time · Select a date to add an event</small></>}</section>{view==='Agenda'&&agenda}</>
}
