import {randomUUID} from 'node:crypto'
import {cameras} from './cameras.mjs'
import {clock} from './notify.mjs'
export async function extra(h,p,m,r){
 const stage=await h.level()
 if(stage<7)return false
 const say=(text,tab)=>{r.json({text,tab});return true}
 const match=m.match(/^remind (me|everyone|[a-z][a-z0-9_-]*) (?:to |about )?(.+?) (today|tomorrow|\d{4}-\d\d-\d\d)[.!]?$/i)
 if(match){
 const who=match[1].toLowerCase(),name=who==='me'?h.members[p.uid]:who==='everyone'?'Everyone':Object.values(h.members).find(n=>n.toLowerCase()===who)
 if(!name)return say('Choose a configured member or Everyone.','Chores')
 const day=clock().slice(0,10),when=match[3].toLowerCase()
 const due=when==='today'?day:when==='tomorrow'?new Date(Date.parse(day)+86400000).toISOString().slice(0,10):when
 const task={kind:'chores',assignee:name,title:match[2],due,priority:'Normal',repeat:'once'}
 const id=randomUUID()
 p.preview={id,plans:[task],expires:Date.now()+180000}
 r.json({id,text:'Create reminder · '+name+' · '+task.title+' · '+due+' · once',tab:'Chores'})
 return true
 }
 if(/^remind /i.test(m))return say('Include a name and a date. Try “Remind me to buy milk tomorrow”.','Chores')
 if(/^(add|create|edit|change|post|update|schedule|move|put)\b/i.test(m))return false
 if(/battery/i.test(m)&&/door|ring|camera/i.test(m)){
 const c=(await cameras())[0]
 return say(c?.battery!=null&&Number.isFinite(Number(c.battery))?'Doorbell battery · '+c.battery+'%'+(Number(c.battery)<=20?' · Low':''):'Battery unavailable.','Smart Home')
 }
 if(/chores?|reminders?|tasks?/i.test(m))return say((await h.list('chores',p)).filter(x=>!x.body.done).slice(0,10).map(({body:b})=>b.title+' · '+b.assignee+' · '+b.due).join('\n')||'No open chores.','Chores')
 if(stage>=8&&/warrant|inventory|serial number/i.test(m)){
 const rows=(await h.list('inventory',p)).filter(({body:b})=>b.title.toLowerCase().split(/\s+/).some(w=>m.toLowerCase().includes(w))||/all|inventory/i.test(m))
 return say(rows.slice(0,10).map(({body:b})=>b.title+' · '+b.room+' · Warranty '+(b.warranty||'unknown')).join('\n')||'No matching inventory items.','Inventory')
 }
 if(/photos?|pictures?|memories/i.test(m)){
 const terms=m.toLowerCase().split(/\W+/).filter(w=>w.length>2&&!/^(photos?|pictures?|show|find|family|shared|memories|from|the|our|all|please)$/.test(w))
 const a=(await h.photos()).filter(x=>terms.every(w=>(x.caption+x.day).toLowerCase().includes(w)))
 return say(a.slice(0,8).map(x=>x.day+' · '+x.caption).join('\n')||'No matching photos in Family Memories.','Family')
 }
 if(/cook|dinner|meal ideas|what.*recipe/i.test(m)){
 const res=await fetch((process.env.RECIPES_API_BASE||'http://recipes:9000')+'/api/recipes?perPage=50',{headers:{Authorization:'Bearer '+process.env.SHOP_TOKEN},signal:AbortSignal.timeout(5000)})
 if(!res.ok)throw Error('recipes')
 const {items}=await res.json()
 const foods=m.toLowerCase().split(/\bwith\b/)[1]?.split(/,| and /).map(x=>x.replace(/[?.!]/g,'').trim())||[]
 return say(items.filter(i=>foods.every(f=>(i.name+' '+i.description).toLowerCase().includes(f))).slice(0,6).map(i=>i.name).join('\n')||'No matching recipes in the family collection.','Kitchen')
 }
 return false
}
