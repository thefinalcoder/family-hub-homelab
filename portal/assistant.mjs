import {extra} from "./home-ai.mjs"
import {simple} from './intent.mjs'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {calendar} from './calendar.mjs'
import {groceries} from './shopping.mjs'
const kinds=['announcement','birthday','event','grocery']
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'})
const fields=['title','day','start','end','detail','location','match']
const schema={type:'object',properties:{
 action:{type:'string',enum:['add','edit','list','help','clarify']},kind:{type:'string',enum:kinds},
 ...Object.fromEntries(fields.map(k=>[k,{type:'string'}])),quantity:{type:'number'},done:{type:'boolean'},items:{type:'array',items:{type:'string'}}
},required:['action','kind'],additionalProperties:false}
let running=false
async function parse(message){
 const buy=message.match(/^(?:please )?add (.+?) to (?:the |my |our )?(?:shopping|grocery) list[.!]?$/i)
 if(buy)return {action:'add',kind:'grocery',items:buy[1].split(/,\s*|\s+and\s+/i)}
 const note=message.match(/^(?:please )?(?:post|add|write) (?:a |an )?(?:board note|note|announcement)(?: (?:to|on) (?:the )?(?:family )?board)?[: ]+(.+)$/i)
 if(note)return {action:'add',kind:'announcement',title:note[1].slice(0,100),detail:note[1].length>100?note[1]:''}
 if(running)return null
 running=true
 try{
 const system='Extract one family portal request. Today is '+today()+' '+new Date().toLocaleDateString('en-US',{weekday:'long',timeZone:'America/Los_Angeles'})+' in the configured timezone. Use YYYY-MM-DD for day and 24 hour HH:MM start and end. No date guesses. Note = announcement. For edits match is existing title, include ONLY changed fields. For groceries use items array of individual names for adds. Use list for questions about upcoming items, help for navigation, clarify if unclear. Do not invent details. /no_think'
 const r=await fetch((process.env.OLLAMA_BASE_URL||'http://ollama:11434')+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({model:'qwen3:4b',think:false,stream:false,format:schema,messages:[{role:'system',content:system},{role:'user',content:message}],options:{temperature:0,num_predict:280,num_ctx:2048},keep_alive:'1m'})})
 if(!r.ok)throw Error('model')
 return JSON.parse((await r.json()).message.content)
 }finally{running=false}
}
const info={
 Photos:'Photos opens the family photo library.',Files:'Files opens Nextcloud for documents and folders.',Documents:'Documents opens Paperless for scanned paperwork.',Recipes:'Recipes opens Mealie for recipes and meal planning.',Library:'Library opens BookStack for family guides.',Tools:'Tools opens IT Tools.', 'Movies & TV':'Movies & TV opens Jellyfin.', 'Private AI':'Private AI opens your local chat models.', 'Home Assistant':'Home Assistant manages devices and connections.'
}
const help='Home has the family board. Open Family for birthdays, Kitchen for groceries, Calendar for events, or Apps for your services. I can add or edit these shared items after you confirm.'
export function installAssistant(app,query,writeItem,h){
 async function list(person,kind){
 if(kind==='event')return (await calendar()).filter(x=>x.day>=today())
 if(kind==='grocery')return groceries()
 const rows=await query('select id,kind,title,detail,day,xmin::text as version,owner=$1 as mine from items where kind=$2 order by created desc',[person.uid,kind])
 if(kind==='birthday'){
 const md=today().slice(5),rank=x=>(x.day.slice(5)<md?'1':'0')+x.day.slice(5)
 rows.sort((a,b)=>rank(a).localeCompare(rank(b)))
 }
 return rows
 }
 app.post('/api/assistant',async(q,r)=>{
 const p=q.person,m=q.body.message?.trim?.()
 const say=(text,tab)=>r.json({text,tab})
 if(!m||m.length>600)return r.sendStatus(400)
 if(p.waiting)return r.sendStatus(429)
 p.waiting=true
 try{
 delete p.preview
 if(h&&await extra(h,p,m,r))return
 if(/\b(camera|cameras|ring|front door|cams?)\b/i.test(m)&&!/^add /i.test(m))return say('Open Smart Home to see available cameras. Video stays outside this chat.','Smart Home')
 if(/^(hello|hi|help|what can you do|how .*site)/i.test(m))return say(help,'Apps')
 if(!/^(add|create|change|edit|post|schedule|move|put|remind|update)\b/i.test(m)){
 const apps=JSON.parse(await readFile('/config/apps.json','utf8'))
 const aliases={Photos:/photos?|pictures?|immich/i,Files:/files?|nextcloud/i,Documents:/paperless|documents/i,Recipes:/recipes?|mealie/i,'Movies & TV':/movies?|jellyfin/i}
 const a=apps.find(a=>(!a.admin||p.admin)&&(aliases[a.name]?.test(m)||m.toLowerCase().includes(a.name.toLowerCase())))
 if(a&&info[a.name])return say(info[a.name]+' Select its tile in Apps. Star it to pin it on Home.','Apps')
 if(/^(where|how)/i.test(m)&&/birthday|board|note|shopping|grocer|calendar/i.test(m))return say(help,/birthday|board|note/i.test(m)?'Family':/calendar/i.test(m)?'Calendar':'Kitchen')
 }
 if(/\b(delete|remove|erase)\b/i.test(m))return say('For removals, open the item directly. I can help add or edit items.')
 const intent=simple(m,today())||await parse(m)
 if(!intent)return say('The local assistant is busy. Try again shortly.')
 const {kind,action}=intent
 if(!kinds.includes(kind)||!['add','edit','list'].includes(action))return say(help)
 const tab={announcement:'Family',birthday:'Family',event:'Calendar',grocery:'Kitchen'}[kind]
 if(action==='list'){
 let entries=await list(p,kind)
 if(kind==='grocery')entries=entries.filter(x=>!x.done)
 if(kind==='event'&&/weekend/i.test(m)){
 const t=new Date(today()+'T12:00Z'),n=t.getUTCDay()
 const sat=+t+(!n?-1:6-n)*86400000
 entries=entries.filter(x=>[sat,sat+86400000].some(d=>new Date(d).toISOString().startsWith(x.day)))
 }
 return say(entries.slice(0,8).map(x=>[x.title,kind==='birthday'?x.day.slice(5):x.day,x.start,x.location,x.detail?.slice(0,150)].filter(Boolean).join(' · ')).join('\n')||'No matching items.',tab)
 }
 let prior={}
 if(action==='edit'){
 const needle=String(intent.match||intent.title||'').toLowerCase()
 const choices=(await list(p,kind)).filter(x=>needle&&x.title.toLowerCase().includes(needle))
 if(choices.length!==1)return say('Please repeat the change with one unique item name.',tab)
 prior=choices[0]
 if(kind==='event'&&!prior.editable)return say('Please edit this event in Nextcloud.',tab)
 if(['birthday','announcement'].includes(kind)&&!prior.mine&&!p.admin)return say('Only the author or Owner can edit this.',tab)
 }
 const proposal={...prior,kind}
 const allowed={event:fields.slice(0,-1),birthday:['title','day'],announcement:['title','detail'],grocery:['title','quantity','done']}[kind]
 for(const k of allowed)if(intent[k]!==undefined&&intent[k]!=='')proposal[k]=intent[k]
 if(kind==='event'&&prior.id&&intent.start&&!intent.end&&prior.end&&prior.start){
 const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
 const finish=mins(intent.start)+mins(prior.end)-mins(prior.start)
 if(finish>=1440)return say('Choose an end time on the same day.')
 proposal.end=String(Math.floor(finish/60)).padStart(2,'0')+':'+String(finish%60).padStart(2,'0')
 }
 if(kind==='event'&&proposal.start&&!proposal.end){
 const hour=Number(proposal.start.slice(0,2))
 if(hour>=23)return say('Please include an end time on the same day.')
 proposal.end=String(hour+1).padStart(2,'0')+proposal.start.slice(2)
 }
 const plans=kind==='grocery'&&action==='add'&&intent.items?.length?intent.items.map(title=>({kind,title,quantity:intent.quantity||1})):[proposal]
 if(plans.length>12||plans.some(x=>!x.title?.trim()||x.title.length>120)||(['birthday','event'].includes(kind)&&!proposal.day))return say('Please repeat the request with a title and any required date. Use up to 12 items.')
 if(kind==='event'&&((proposal.start||proposal.end)&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(proposal.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(proposal.end)||proposal.end<=proposal.start)))return say('Please include a valid start and end time on the same day.')
 const id=randomUUID()
 p.preview={id,plans,expires:Date.now()+180000}
 const desc=x=>[x.title,x.day,x.start&&x.start+'–'+x.end+' PT',x.location,x.detail,kind==='grocery'?'Qty '+(x.quantity||1)+(x.done?' · picked up':' · needed'):''].filter(Boolean).join(' · ')
 return r.json({id,text:(prior.id?'Edit “'+prior.title+'”':'Add to '+tab)+'\n'+plans.map(desc).join('\n'),tab})
 }catch{return say('I couldn’t process that request. Try a shorter request or use the editor.')}
 finally{p.waiting=false}
 })
 app.post('/api/assistant/confirm',async(q,r)=>{
 const p=q.person,d=p.preview
 if(!d||d.id!==q.body.id||Date.now()>Math.min(d.expires,p.until))return r.sendStatus(409)
 delete p.preview
 if(q.body.cancel===true)return r.json({text:'Cancelled.'})
 let saved=0
 try{for(const item of d.plans){await writeItem(p,item);saved++}}
 catch{return r.json({text:'Saved '+saved+' of '+d.plans.length+'. Check the latest items before trying again.'})}
 r.json({text:'Saved '+saved+(saved===1?' change.':' changes.')})
 })
}
