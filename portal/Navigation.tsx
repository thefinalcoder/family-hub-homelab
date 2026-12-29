import {ChevronRight} from 'lucide-react'
const tabs=['Home','Calendar','Smart Home','Apps']
const extras:Record<string,string>={
 Kitchen:'Shopping list and recipes',
 Family:'Board, birthdays, tree and memories',
 Chores:'Assignments and reminders',
 Inventory:'Household items and warranties',
 Admin:'Mac and service status'
}
export function Navigation({pages,tab,admin,choose}:any){
 const selected=tabs.includes(tab)?tab:'Apps'
 return <aside><strong><img width="42" src="/mark.svg" alt=""/>Mishriki Cloud</strong>
 <nav className="desktopNav" aria-label="Main">
 {Object.keys(pages).filter(k=>admin||k!=='Admin').map(k=>{
 const Icon=pages[k]
 return <button key={k} aria-current={tab===k?'page':undefined} className={tab===k?'active':''} onClick={()=>choose(k)}><Icon size={20}/>{k}</button>
 })}
 </nav>
 <nav className="phoneNav" aria-label="Main">
 {tabs.map(k=>{
 const Icon=pages[k]
 return <button key={k} aria-current={selected===k?'page':undefined} onClick={()=>choose(k)}><Icon size={22} strokeWidth={selected===k?2.4:1.8}/>{k==='Smart Home'?'Cameras':k}</button>
 })}
 </nav></aside>
}
export function Shortcuts({pages,admin,choose}:any){
 return <div className="phoneLinks">
 {Object.entries(extras).filter(([k])=>pages[k]&&(admin||k!=='Admin')).map(([k,detail])=>{
 const Icon=pages[k]
 return <button key={k} onClick={()=>choose(k)}><Icon size={22}/><span>{k}<small>{detail}</small></span><ChevronRight size={18}/></button>
 })}
 </div>
}
export function BackToApps({tab,choose}:any){
 return extras[tab]?<button className="backApps" onClick={()=>choose('Apps')}><ChevronRight size={18}/>Apps</button>:null
}
