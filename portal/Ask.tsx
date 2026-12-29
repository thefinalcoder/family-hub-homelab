import {useEffect,useState,useRef} from 'react'
import {Sparkles,ArrowUp,X} from 'lucide-react'
export default function Ask({get,refresh,choose}:any){
 const [visible,show]=useState(false),[log,set]=useState<any[]>([]),[busy,wait]=useState(false)
 const bottom=useRef<HTMLDivElement>(null)
 useEffect(()=>{bottom.current?.scrollIntoView({block:'nearest'})},[log,visible,busy])
 async function ask(message:string,id?:string,cancel=false){
 if(busy||!message.trim())return
 wait(true);set(old=>[...old,{text:message,mine:true}])
 try{
 const data=await get(id?'assistant/confirm':'assistant',id?{id,cancel}:{message})
 set(old=>[...old,data].slice(-40))
 }catch{set(old=>[...old,{text:'Request expired or interrupted. Check the latest items before retrying.'}])}
 finally{if(id)refresh();wait(false)}
 }
 return visible?<section className="ask" aria-label="Ask Mishriki Cloud" onKeyDown={e=>{if(e.key==='Escape')show(false)}}>
 <header><Sparkles/><h2>Ask Mishriki Cloud</h2><button onClick={()=>show(false)} aria-label="Close assistant"><X/></button></header>
 <small>Local AI · Shared changes need your confirmation</small>
 <div className="talk" aria-live="polite">
 {!log.length&&<><h3>How can I help?</h3>{['Where are my photos?','What’s on the shopping list?','Add milk and eggs to the shopping list','Post a note: Dinner at seven'].map(m=><button key={m} onClick={()=>ask(m)}>{m}</button>)}</>}
 {log.map((v,i)=><div key={i} className={v.mine?'mine':'answer'}>{v.text}
 {v.id&&i===log.length-1&&<div className="row"><button className="primary" disabled={busy} onClick={()=>ask('Confirm',v.id)}>Confirm</button><button disabled={busy} onClick={()=>ask('Cancel',v.id,true)}>Cancel</button></div>}
 {v.tab&&!v.id&&<button onClick={()=>{choose(v.tab);show(false)}}>Open {v.tab} ↗</button>}</div>)}
 {busy&&<small>Working on your Mac…</small>}<div ref={bottom}/></div>
 <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;ask(String(new FormData(f).get('message')));f.reset()}}><input autoFocus name="message" maxLength={600} placeholder="Ask about your home…" aria-label="Ask a question" required/><button disabled={busy} aria-label="Send"><ArrowUp/></button></form>
 </section>:<button className="askBtn" aria-label="Ask Mishriki Cloud" onClick={()=>show(true)}><Sparkles size={20}/><span>Ask Mishriki Cloud</span></button>
}
