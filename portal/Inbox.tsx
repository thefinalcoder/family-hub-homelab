import {useEffect,useState} from 'react'
import {Bell,X} from 'lucide-react'
export default function Inbox({get,choose}:any){
 const [data,set]=useState<any>(),[open,show]=useState(false),[msg,note]=useState(''),[prefs,edit]=useState<any>({start:'22:00',end:'07:00',brief:true,reminder:true})
 const refresh=()=>get('notifications').then(set).catch(()=>note('Inbox unavailable'))
 useEffect(()=>{refresh();const t=setInterval(refresh,60000);return()=>clearInterval(t)},[])
 useEffect(()=>{if(open&&navigator.serviceWorker)navigator.serviceWorker.getRegistration().then(r=>r?.pushManager?.getSubscription()).then(sub=>sub&&get('notifications',{action:'settings',sub})).then(p=>{if(p?.start)edit(p)}).catch(()=>{})},[open])
 async function test(){
 try{
 const sub=await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
 if(!sub)throw Error()
 await get('notifications',{action:'test',sub})
 note('Test sent. Check your notifications.')
 }catch{note('Enable alerts first, then wait a minute between tests.')}
 }
 async function toggle(on:boolean){
 try{
 if(!('PushManager' in window)||!navigator.serviceWorker)return note('On iPhone, add this site to your Home Screen and open it there.')
 if(on&&await Notification.requestPermission()!=='granted')return note('Allow notifications in device settings.')
 const reg=await navigator.serviceWorker.register('/sw.js')
 await navigator.serviceWorker.ready
 const sub=await reg.pushManager.getSubscription()||(on?await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:data.key}):null)
 if(sub){await get('notifications',{action:on?'on':'off',sub});if(!on)await sub.unsubscribe()}
 note(on?'Alerts enabled on this device for this session.':'Alerts turned off.')
 }catch{note('Could not update alerts. Check permissions and try again.')}
 }
 return <><button aria-label="Notifications" onClick={()=>show(true)}><Bell size={19}/>{data?.alerts.some((a:any)=>!a.seen)&&'•'}</button>
 {open&&<div className="shade"><section role="dialog" aria-label="Notifications"><header><h2>Inbox</h2><button onClick={()=>show(false)} aria-label="Close"><X/></button></header>
 {data?.alerts.map((a:any)=><button className="row" key={a.at+a.label} onClick={()=>{show(false);choose(a.tab)}}>{!a.seen&&'• '}{a.label}</button>)}
 {data?.alerts.length?<button onClick={async()=>{await get('notifications',{action:'read'});await (navigator as any).clearAppBadge?.();refresh()}}>Mark all read</button>:<p>You’re all caught up.</p>}
 {data?.available&&<><h3>Alerts on this device</h3><p>On iPhone use Share → Add to Home Screen, then open Mishriki Cloud from its icon.</p>
 {['brief','reminder',...(data.ring?['ring','overnight']:[])].map((k,i)=><label key={k}><input style={{width:'auto'}} type="checkbox" checked={!!prefs[k]} onChange={e=>edit({...prefs,[k]:e.target.checked})}/> {['Morning briefing','Reminders','Front door rings','Allow rings during quiet hours'][i]}</label>)}
 <p>Quiet hours · Pacific</p>{['start','end'].map(k=><label key={k}>{k}<input type="time" value={prefs[k]} onChange={e=>edit({...prefs,[k]:e.target.value})}/></label>)}
 <button className="primary" onClick={()=>toggle(true)}>Enable & save</button><button onClick={()=>toggle(false)}>Turn off</button><button onClick={test}>Send test notification</button></>}
 <p role="status">{msg}</p></section></div>}</>
}
