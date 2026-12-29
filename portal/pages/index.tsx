import {Brief,Feed,Memories,Records,PhotoChoice} from '../House'
import Inbox from "../Inbox"
import {Navigation,Shortcuts,BackToApps} from '../Navigation'
import Cameras from "../Cameras"
import Ask from "../Ask"
import {Planner} from '../Planner'
import {Pencil} from 'lucide-react'
import Head from 'next/head'
import {useEffect,useState} from 'react'
import {Home,CalendarDays,ShoppingBasket,Users,LayoutGrid,Activity,Sun,Moon,Plus,X,Check,Camera,Folder,FileText,Film,Star,ArrowUpRight,Cake,Megaphone,BookOpen,ChefHat,LockKeyhole,Wrench,LogOut,Settings,Clock3,Heart,Shield} from 'lucide-react'
const core:any={Home,Calendar:CalendarDays,Kitchen:ShoppingBasket,Family:Users,'Smart Home':Camera,Apps:LayoutGrid,Admin:Activity}
const icons:any={Photos:Camera,Files:Folder,Documents:FileText,'Movies & TV':Film,Calendar:CalendarDays,Recipes:ChefHat,Library:BookOpen,Vault:LockKeyhole,Tools:Wrench}
const labels:any={announcement:'Announcement',event:'Calendar event',birthday:'Birthday',grocery:'Grocery item',person:'Family member',memory:'Memory'}
const today=()=>new Date().toLocaleDateString('sv-SE')
const date=(s:string)=>new Date(s+'T12:00:00')
function days(s:string){let a=date(today()),b=date(today().slice(0,4)+s.slice(4));if(b<a)b.setFullYear(b.getFullYear()+1);return Math.round((+b-+a)/86400000)}
export default function Page(){
const [d,set]=useState<any>(),[tab,go]=useState('Home'),[dialog,setDialog]=useState(''),[err,error]=useState(''),[cal,events]=useState<any[]>([]),[down,offline]=useState(false),[stats,report]=useState<any>(),[busy,saving]=useState(false)
const [draft,setDraft]=useState<any>({})
function open(k:string,v:any={}){setDraft(v);setDialog(k);error('')}
async function get(path:string,body?:any){
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})
 if(r.status===401){if(!document.documentElement.dataset.signingIn){document.documentElement.dataset.signingIn="yes";location.assign('/auth/login')}throw Error()}
 if(!r.ok)throw Error(r.status===409?'This item changed or you lack permission. Close and reopen to refresh.':r.status===400?'Check your fields. Use a valid Pacific time range or edit complex events in Nextcloud.':'')
 return r.status===200?r.json():null
}
function load(){return get('home').then(set).catch(()=>error('Connection interrupted. Refresh to reconnect.'))}
function dates(){get('calendar').then(v=>{events(v);offline(false)}).catch(()=>offline(true))}
useEffect(()=>{
 const dest=location.hash.slice(1).replace(/%20/g," ");if([...Object.keys(core),'Chores','Inventory'].includes(dest))go(dest)
 const restored=(e:PageTransitionEvent)=>{if(e.persisted)location.reload()}
 window.addEventListener("pageshow",restored)
 const refresh=()=>{if(!document.hidden){load();dates()}}
 refresh()
 const timer=setInterval(refresh,45000)
 document.addEventListener('visibilitychange',refresh)
 return ()=>{window.removeEventListener("pageshow",restored);clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
},[])
useEffect(()=>{if(tab!=='Admin')return;const poll=()=>get('admin').then(report).catch(()=>report(null));poll();let t=setInterval(poll,20000);return()=>clearInterval(t)},[tab])
async function save(path:string,value:any){saving(true);error('');try{await get(path,value);open('');await load();if(value.kind==='event')dates()}catch(e:any){error(e.message||'Could not save. Check your connection and try again.')}finally{saving(false)}}
if(!d)return <main className="launch"><img width="72" height="72" alt="" src="/mark.svg"/><strong>Mishriki Cloud</strong><p role="status">{err||'Opening your family home…'}</p>{err&&<button onClick={()=>location.reload()}>Try again</button>}</main>
const stage=d.stage||1
const pages={...core,...(stage>=6?{Chores:Check}:{}),...(stage>=8?{Inventory:Folder}:{})}
const version=Math.floor(Date.now()/45000)+'-'+d.items.map((x:any)=>x.version).join()
const {name,admin,apps,prefs,items}=d,base=d.serviceBase||'https://'+location.hostname
const mode=prefs.mode||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'),favorites:string[]=prefs.favorites||[]
const rows=(k:string)=>items.filter((v:any)=>v.kind===k)
const choose=(k:string)=>{go(k);open('');window.scrollTo(0,0)}
const link=(a:any)=>base+':'+a.port+(a.path||'')
function tiles(all=false){return <div className="tiles">{[...apps].sort((a,b)=>+favorites.includes(b.name)-+favorites.includes(a.name)).slice(0,all?100:5).map((a:any,i:number)=>{const Icon=icons[a.name]||LayoutGrid;const fav=favorites.includes(a.name);return <div className={'tile c'+i%5} key={a.name}><a href={link(a)}><i><Icon/></i>{a.name}<ArrowUpRight size={14}/></a>{all&&<button aria-label={'Favorite '+a.name} onClick={()=>save('prefs',{...prefs,favorites:fav?favorites.filter(x=>x!==a.name):[...favorites,a.name]})}><Star size={16} fill={fav?'currentColor':'none'}/></button>}</div>})}</div>}
function panel(k:string,title:string,Icon:any,empty:string){
 let list=k==='event'?cal.filter(x=>x.day>=today()):rows(k)
 if(k==='birthday')list.sort((a:any,b:any)=>days(a.day)-days(b.day))
 if(k==='memory')list.sort((a:any,b:any)=>b.day.localeCompare(a.day))
 return <section key={k}><header><Icon size={20}/><h2>{title}</h2><button aria-label={'Add '+labels[k]} onClick={()=>open(k)}><Plus size={19}/></button></header>
 {k==='grocery'&&!d.shopping?<p>Shopping list offline. Try again shortly.</p>:k==='event'&&down?<p>Calendar unavailable. Try again shortly.</p>:!list.length?<button className="empty" onClick={()=>open(k)}>{empty} ＋</button>:list.slice(0,tab==='Home'?4:undefined).map((v:any,i:number)=><div className="row" key={k==='event'?v.id+v.day+i:v.id||i}>
 {k==='event'&&<time>{date(v.day).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</time>}
 {k==='grocery'&&<button aria-label={'Check '+v.title} aria-pressed={v.done} className="box" disabled={busy} onClick={()=>save('items/'+v.id+'/toggle',{kind:k})}>{v.done&&<Check size={16}/>}</button>}
 <div className="grow"><b className={v.done?'checked':''}>{k==='grocery'&&v.quantity>1?v.quantity+' × ':''}{v.title}</b>
 {k==='event'&&<small>{v.start?v.start+' – '+v.end+' PT':'All day'} {v.location}</small>}
 {v.detail&&<p>{k==='memory'&&v.detail.startsWith(base+':10444/')?<a href={v.detail}>View in Photos ↗</a>:v.detail}</p>}
 {k==='announcement'&&<small>{v.author} · {new Date(v.created).toLocaleDateString()}</small>}
 {k==='memory'&&<small>{v.day} · {v.author}</small>}</div>
 {k==='birthday'&&<time>{days(v.day)?days(v.day)+' days':'Today!'}</time>}
  {v.id&&(k==='event'?v.editable:k==='grocery'||(['birthday','announcement',...(stage>=9?['memory']:[])].includes(k)&&(v.mine||admin)))&&<button aria-label={'Edit '+v.title} onClick={()=>open(k,v)}><Pencil size={16}/></button>}
 {k!=='event'&&v.id&&(v.mine||admin||k==='grocery')&&<button className="del" aria-label={'Remove '+v.title} onClick={()=>{if(confirm('Remove '+v.title+'?'))save('items/'+v.id+'/remove',{kind:k})}}><X size={15}/></button>}</div>)}
 {k==='event'&&<a className="more" href={base+':10446/apps/calendar/'}>Open calendar ↗</a>}
 {tab==='Home'&&list.length>4&&<button onClick={()=>choose(k==='grocery'?'Kitchen':k==='event'?'Calendar':'Family')}>View all</button>}</section>
}
const people=rows("person").map((v:any)=>({...v,...d.profiles?.find((a:any)=>a.id===v.id)?.body}))
const relatives=(v:any)=>people.filter((x:any)=>x.id!==v.id&&[v.day,v.second,v.partner,x.partner===v.id?x.id:null,x.second===v.id?x.id:null].includes(x.id)).map((x:any)=>x.title+' ('+([v.day,v.second].includes(x.id)?'parent':x.second===v.id?'child':'partner')+')').join(', ')
 const branch=(parent:string,level=0):any=>level>15?null:people.filter((v:any)=>v.day===parent || (!parent && !people.some((o:any)=>o.id===v.day))).map((v:any)=><div className="branch" key={v.id}><div className="row">{v.photo?<img className="avatar" src={'/api/memories/'+v.photo} alt=""/>:<span className="avatar">{v.title[0]}</span>}<div className="grow"><b>{v.title}</b><p>{v.detail}</p><small>{v.birthday} {relatives(v)}</small></div>{stage>=9&&(v.mine||admin)&&<button aria-label={'Edit '+v.title} onClick={()=>open('person',v)}><Pencil size={15}/></button>}{(v.mine||admin)&&<button aria-label={"Remove "+v.title} onClick={()=>{if(confirm("Remove this person? Children will stay on the tree."))save("items/"+v.id+"/remove",{kind:"person"})}}><X size={15}/></button>}</div>{people.some((x:any)=>x.day===v.id)&&<details open><summary>Children</summary>{branch(v.id,level+1)}</details>}</div>);const notes=panel('announcement','Family board',Megaphone,'Post the first announcement'),birth=panel('birthday','Birthdays',Cake,'Add a birthday'),shop=panel('grocery','Shopping list',ShoppingBasket,'Add groceries'),agenda=panel('event','Coming up',CalendarDays,'Plan a family event')
return <div className={mode+(tab==='Smart Home'?' room':'')}>
<Head><meta name="theme-color" key="theme" content={tab==='Smart Home'?(mode==='dark'?'#211a18':'#f7f0e6'):(mode==='dark'?'#101e1b':'#f7f6ef')}/></Head>
<div className="shell"><Navigation pages={pages} tab={tab} admin={admin} choose={choose}/>
<main><header className="top"><strong className="mobile"><img src="/mark.svg" alt="" width="30" height="30"/>Mishriki Cloud</strong><small>{new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}</small><div className="grow"/><Inbox get={get} choose={choose}/><Ask get={get} refresh={()=>{load();dates()}} choose={choose}/><button aria-label="Switch theme" onClick={()=>save('prefs',{...prefs,mode:mode==='dark'?'light':'dark'})}>{mode==='dark'?<Sun/>:<Moon/>}</button><button className="avatar" aria-label="Account" onClick={()=>open('account')}>{name[0]}</button></header>
<BackToApps tab={tab} choose={choose}/>
{err&&!dialog&&<p role="alert">{err}</p>}
{tab==='Home'?<><div className="hero"><small>MISHRIKI CLOUD</small><h1>Welcome home, {name}.</h1><button onClick={()=>open('announcement')}><Plus size={17}/> Post a note</button>{stage>=6&&<details><summary>Quick add</summary>{['event','birthday','grocery','memory'].map(k=><button key={k} onClick={()=>open(k)}>{labels[k]}</button>)}</details>}</div>{stage>=3&&<Brief get={get} choose={choose} version={version} stage={stage}/>}{tiles()}<div className="grid2">{agenda}{notes}{shop}{birth}{stage>=4&&<Feed get={get} version={version}/>}{stage>=5&&<Memories get={get} base={base} version={version} home/>}</div></>:tab!=='Smart Home'&&<h1>{tab}</h1>}
{tab==='Apps'&&<><Shortcuts pages={pages} admin={admin} choose={choose}/><p className="appHelp">Star favorites to pin them on Home. Connect to Tailscale to open your apps.</p>{tiles(true)}</>}
{tab==='Calendar'&&<><Planner base={base} events={cal} edit={(v:any)=>open('event',v)} add={(day:string)=>open('event',{day})} agenda={agenda}/>{down&&<p>Calendar unavailable</p>}<a className="more" href={base+':10446/apps/calendar/'}>Nextcloud calendar ↗</a>{birth}</>}
{stage>=6&&tab==='Chores'&&<Records get={get} admin={admin} kind="chores" version={version}/>}
{stage>=8&&tab==='Inventory'&&<Records get={get} admin={admin} kind="inventory" version={version}/>}
{stage>=6&&tab==='Calendar'&&<button onClick={()=>choose('Chores')}>Chores & reminders →</button>}
{tab==='Family'&&<div className="grid2">{stage>=5&&<Memories get={get} base={base} version={version}/>}{<section><header><Users/><h2>Family tree</h2><button aria-label="Add family member" onClick={()=>open("person")}><Plus/></button></header><div style={{overflowX:"auto"}}>{people.length?branch(""):<button className="empty" onClick={()=>open("person")}>Add the first family member ＋</button>}</div></section>}{panel('memory',stage>=9?'Family timeline':'Our memories',Heart,'Save a shared memory')}{notes}{birth}</div>}
{tab==='Kitchen'&&<div className="grid2">{shop}{apps.filter((a:any)=>a.name==='Recipes').map((a:any)=><section key="meal"><a href={link(a)}>Recipes & meal planning ↗</a></section>)}</div>}
{tab==='Admin'&&admin&&<section><header><Shield/><h2>Host system</h2></header>{stage>=10&&<details><summary>Briefing weather</summary><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save('weather',{lat:Number(f.get('lat')),lon:Number(f.get('lon'))})}}><p>Optional. Use your city center. Coordinates are rounded to one decimal place and sent to Open-Meteo.</p><label>Latitude<input name="lat" required type="number" min="-90" max="90" step="any"/></label><label>Longitude<input name="lon" type="number" required min="-180" max="180" step="any"/></label><button className="primary">Enable weather</button><button type="button" onClick={()=>save('weather',{clear:true})}>Disable weather</button></form></details>}{stats?<><p>Updated {new Date(stats.at).toLocaleString()}</p>{Object.entries(stats.values).map(([k,v])=><div className="row" key={k}><b className="grow">{k}</b>{String(v)}</div>)}</>:<p>Waiting for local health data.</p>}</section>}
{tab==='Smart Home'&&<Cameras get={get} base={base} admin={admin}/> }</main></div>

{dialog&&<div className="shade" onClick={()=>open('')}><section role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape')open('')}}><header><h2>{draft.id?'Edit ':''}{labels[dialog]||name}</h2><button aria-label="Close" onClick={()=>open('')}><X/></button></header>
{dialog==='account'?<><a className="row" href={base+':10443/realms/family/account/'}><Settings/> Account, password & passkeys</a><button disabled={busy} onClick={async()=>{
 saving(true)
 try{
 const res=await fetch('/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'same-origin'})
 if(!res.ok)throw Error()
 const {next}=await res.json()
 set(null);location.replace(next)
 }catch{error('Sign-out interrupted. Reopen the family site and try again.');saving(false)}
 }}><LogOut/> Sign out of family home</button></>:<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save('items',{kind:dialog,id:draft.id,version:draft.version,done:f.has('done'),...Object.fromEntries(f)})}}>
<label>{dialog==='birthday'||dialog==='person'?'Name':dialog==='grocery'?'Item':'Title'}<input name="title" defaultValue={draft.title} autoFocus required maxLength={120}/></label>
{['birthday','event','memory'].includes(dialog)&&<label>{dialog==='event'?'Event date':'Date'}<input type="date" name="day" defaultValue={draft.day} required/></label>}
{dialog==='event'&&<><small>Pacific time · Leave both blank for all day</small><div className="row"><label>Start<input type="time" name="start" defaultValue={draft.start}/></label><label>End<input type="time" name="end" defaultValue={draft.end}/></label></div><label>Location<input name="location" maxLength={240} defaultValue={draft.location}/></label></>}
{dialog==='grocery'&&<><label>Quantity<input type="number" name="quantity" min="0.01" max="9999" step="any" required defaultValue={draft.quantity||1}/></label>{draft.id&&<label><input style={{width:'auto'}} type="checkbox" name="done" defaultChecked={draft.done}/> Picked up</label>}</>}
{['announcement','person','memory','event'].includes(dialog)&&<label>{dialog==='person'?'Relationship to family':dialog==='memory'?'Story or shared Immich link':'Message'}<textarea name="detail" defaultValue={draft.detail} maxLength={1600}/></label>}
<>{dialog==="person"&&<label>Parent on the tree<select name="day" defaultValue={draft.day}><option value="">No parent selected</option>{people.map((u:any)=><option value={u.id} key={u.id}>{u.title}</option>)}</select></label>}</> {dialog==='person'&&stage>=9&&<>{['second','partner'].map(k=><label key={k}>{k==='second'?'Second parent':'Partner'}<select name={k} defaultValue={draft[k]}><option value="">None</option>{people.filter((u:any)=>u.id!==draft.id).map((u:any)=><option key={u.id} value={u.id}>{u.title}</option>)}</select></label>)}<label>Birthday<input type="date" name="birthday" defaultValue={draft.birthday}/></label><PhotoChoice get={get} draft={draft}/></>}<p>Visible to the family.</p><button disabled={busy} className="primary">{busy?'Saving…':'Save'}</button></form>}{err&&<p role="alert">{err}</p>}</section></div>}
</div>
}
