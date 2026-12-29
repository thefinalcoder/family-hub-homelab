import {useEffect,useState} from 'react'
import {ArrowUpRight,Check,ChevronRight,Plus,Sun,X,History,Heart} from 'lucide-react'
function useData(get:any,path:string,version:any){
 const [data,set]=useState<any>()
 useEffect(()=>{let alive=true;get(path).then((d:any)=>{if(alive)set(d)}).catch(()=>{if(alive)set(null)});return()=>{alive=false}},[version,path])
 return data
}
export function Brief({get,choose,version,stage}:any){
 const b=useData(get,'briefing',version)
 if(!b)return <section>{b===null?'Briefing unavailable':'Gathering your day…'}</section>
 return <section className="brief"><header><Sun/><h2>Today at a glance</h2>{b.weather&&<a href="https://open-meteo.com/" rel="noreferrer"><small>{b.weather} · Open-Meteo</small></a>}</header>
 <div className="glance">{[['Calendar',b.events?.length,'Events'],['Kitchen',b.shopping,'To buy'],...(stage>=6?[['Chores',b.tasks.length,'Due']]:[])].map(([tab,n,label])=><button key={tab} onClick={()=>choose(tab)}><b>{n??'–'}</b>{label}<ChevronRight size={16}/></button>)}</div>
 {b.events?.slice(0,3).map((x:string,i:number)=><p key={i}>{x}</p>)}{stage>=6&&b.tasks.slice(0,3).map((x:string,i:number)=><p key={i}>□ {x}</p>)}
 {b.birthdays.map((x:string,i:number)=><p key={i}>Birthday this week · {x}</p>)}</section>
}
export function Feed({get,version}:any){
 const [v,bump]=useState(0),[filter,pick]=useState('all'),[more,expand]=useState(false)
 const data=useData(get,'activity',String(version)+':'+v)
 const rows=data?.filter((x:any)=>filter==='all'||x.kind===filter)||[]
 return <section><header><History/><h2>Family activity</h2></header>
 <select aria-label="Filter activity" value={filter} onChange={e=>pick(e.target.value)}><option value="all">All updates</option>{Array.from(new Set<string>(data?.map((a:any)=>a.kind))).map(k=><option key={k}>{k}</option>)}</select>
 {rows.slice(0,more?100:5).map((x:any)=><div className="row" key={x.id}><span className="avatar">{x.author[0]}</span><div className="grow">{x.unread&&'• '}{x.label}<small>{x.author} · {new Date(x.at).toLocaleString()}</small></div></div>)}
 {!rows.length&&<p>{data===null?'Activity unavailable':'No updates yet.'}</p>}
 {rows.length>5&&<button onClick={()=>expand(!more)}>{more?'Show less':'View all'}</button>}
 {data?.some((a:any)=>a.unread)&&<button onClick={async()=>{await get('activity',{id:data[0].id});bump(v+1)}}>Mark all read</button>}</section>
}
export function Memories({get,base,version,home=false}:any){
 const data=useData(get,'memories',version),[view,show]=useState<any>()
 const md=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'}).slice(5)
 const today=data?.photos.filter((x:any)=>x.day.slice(5)===md&&Number(x.day.slice(0,4))<new Date().getFullYear())||[]
 if(!data||!data.photos.length)return home?null:<section><h2>Family Memories</h2>{data?<a href={base+':10444/albums/'+data.album}>Add photos to the shared album ↗</a>:<p>{data===null?'Album unavailable':'Opening album…'}</p>}</section>
 const list=home?(today.length?today:data.photos.slice(0,5)):data.photos
 return <section><header><Heart/><h2>{home&&today.length?'On this day':'Family Memories'}</h2><a href={base+':10444/albums/'+data.album} aria-label="Open album"><ArrowUpRight/></a></header>
 <div className="reel">{list.map((x:any)=><button key={x.id} onClick={()=>show(x)}><img loading="lazy" src={'/api/memories/'+x.id} alt={x.caption}/><small>{x.day} · {x.caption}</small></button>)}</div>
 {view&&data.photos.some((a:any)=>a.id===view.id)&&<button className="photoFull" onClick={()=>show(null)}><X/><img src={'/api/memories/'+view.id} alt={view.caption}/>{view.caption}</button>}</section>
}
export function PhotoChoice({get,draft}:any){
 const data=useData(get,'memories',0)
 return <label>Shared portrait<select name="photo" key={data?.photos.length} defaultValue={draft.photo}><option value="">No photo</option>{data?.photos.map((x:any)=><option key={x.id} value={x.id}>{x.day} · {x.caption}</option>)}</select></label>
}
const fields=['category','room','manufacturer','model','serial','purchased','price','warranty','maintenance','receipt','manual']
export function Records({get,kind,admin,version}:any){
 const tasks=kind==='chores'
 const [draft,edit]=useState<any>(),[filter,search]=useState(''),[v,bump]=useState(0),[mine,personal]=useState(false),[err,error]=useState(''),[busy,wait]=useState(false)
 const data=useData(get,kind,String(version)+':'+v)
 const rows=data?.rows.filter((x:any)=>(!mine||x.body.assignee===data.me||x.body.assignee==='Everyone')&&Object.values(x.body).join(' ').toLowerCase().includes(filter.toLowerCase()))||[]
 async function save(b:any){
 wait(true);error('')
 try{await get(kind,b);edit(null);bump(v+1)}catch{error('Check your details or reload the latest version.')}finally{wait(false)}
 }
 const select=(k:string,opts:string[])=><label>{k}<select name={k} defaultValue={draft[k]}>{opts.map(s=><option key={s}>{s}</option>)}</select></label>
 return <section className="records"><header><h2>{tasks?'Household tasks':'Home inventory'}</h2><button className="primary" disabled={!data} onClick={()=>{error('');edit({})}}><Plus size={16}/>Add</button></header>
 <input aria-label="Search" type="search" placeholder={tasks?'Find a chore':'Search items, rooms or serial numbers'} value={filter} onChange={e=>search(e.target.value)}/>
 {tasks&&<button onClick={()=>personal(!mine)}>{mine?'Show all tasks':'My tasks & shared tasks'}</button>}
 {!rows.length&&<p>{data===null?'Unavailable right now':data?'No matching items yet.':'Opening…'}</p>}
 {rows.map(({id,rev,author,mine:own,body:b}:any)=><details key={id}><summary>{b.done?'✓ ':b.priority==='High'?'! ':''}{b.title}<small>{tasks?b.assignee+' · '+b.due+' · '+b.repeat:[b.room,b.warranty&&'Warranty '+b.warranty].filter(Boolean).join(' · ')}</small></summary>
 <p>{b.notes}</p>{!tasks&&fields.map(k=>b[k]&&<p key={k}>{k} · {['receipt','manual'].includes(k)?<a href={b[k]}>Open document ↗</a>:b[k]}</p>)}
 <small>Added by {author}</small>
 {tasks&&data.history.filter((x:any)=>x.id===id).map((x:any)=><p key={x.rev}>{x.author} completed · {new Date(x.at).toLocaleDateString()}</p>)}
 {tasks&&!b.done&&(own||admin||b.assignee===data.me||b.assignee==='Everyone')&&<button disabled={busy} onClick={()=>save({id,rev,action:'complete'})}><Check size={16}/>Complete</button>}
 {(own||admin)&&<div className="row"><button onClick={()=>edit({...b,id,rev})}>Edit</button><button disabled={busy} onClick={()=>confirm('Delete '+b.title+'?')&&save({id,rev,action:'delete'})}>Delete</button></div>}</details>)}
 {!draft&&err&&<p role="alert">{err}</p>}
 {draft&&<div className="shade"><section role="dialog" aria-label="Edit item"><header><h2>{draft.id?'Edit':'Add'} {tasks?'chore':'item'}</h2><button aria-label="Close" onClick={()=>edit(null)}><X/></button></header>
 <form onSubmit={e=>{e.preventDefault();save({id:draft.id,rev:draft.rev,...Object.fromEntries(new FormData(e.currentTarget))})}}>
 <label>Name<input required maxLength={120} name="title" defaultValue={draft.title}/></label>
 {tasks?<>{select('assignee',['Everyone',...data.names])}<label>Due date<input name="due" type="date" required defaultValue={draft.due}/></label>{select('repeat',['once','daily','weekly','monthly'])}{select('priority',['Normal','High'])}</>:fields.map(k=><label key={k}>{k}<input name={k} defaultValue={draft[k]} placeholder={['receipt','manual'].includes(k)?'Private Files or Documents URL':''} type={['warranty','purchased'].includes(k)?'date':['receipt','manual'].includes(k)?'url':'text'}/></label>)}
 <label>Notes<textarea name="notes" maxLength={1200} defaultValue={draft.notes}/></label><p>Visible to the family.</p>{err&&<p role="alert">{err}</p>}<button disabled={busy} className="primary">Save</button>
 </form></section></div>}</section>
}
