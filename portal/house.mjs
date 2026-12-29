import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {clock,lastPress} from './notify.mjs'
import {calendar} from './calendar.mjs'
import {groceries} from './shopping.mjs'

const cfg=async name=>JSON.parse(await readFile('/config/'+name+'.json','utf8'))
const today=()=>clock().slice(0,10)
const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
export function nextDue(day,repeat,anchor){
 if(repeat==='monthly'){
 const d=new Date(day);d.setUTCMonth(d.getUTCMonth()+2,0);d.setUTCDate(Math.min(d.getUTCDate(),Number(anchor||day.slice(-2))))
 return d.toISOString().slice(0,10)
 }
 return shift(day,repeat==='daily'?1:7)
}
async function photoApi(path,body){
 const {id,key}=await cfg('album')
 if(!/^[a-f0-9-]{36}$/.test(id))throw Error('album')
 const res=await fetch((process.env.PHOTOS_API_BASE||'http://photos:2283')+'/api/'+path,{method:body?'POST':'GET',headers:{'x-api-key':key,'Content-Type':'application/json'},body:body?JSON.stringify({...body,albumIds:[id]}):undefined,redirect:'error',signal:AbortSignal.timeout(7000)})
 if(!res.ok)throw Error('album')
 return res
}
async function photos(){
 const {id}=await cfg('album')
 const album=await (await photoApi('albums/'+id)).json()
 if(album.id!==id||album.albumName!==(process.env.SHARED_ALBUM_NAME||'Mishriki Cloud Memories'))throw Error('album')
 if(album.assetCount===0)return []
 const out=[]
 for(let page=1;page<=50;page++){
 const {assets}=await (await photoApi('search/metadata',{type:'IMAGE',page,size:100,withExif:true})).json()
 for(const a of assets.items)if(!a.isTrashed&&(!a.visibility||a.visibility==='timeline'))out.push({id:a.id,day:a.localDateTime.slice(0,10),caption:a.exifInfo?.description||a.originalFileName})
 if(!assets.nextPage)break
 }
 if(out.length>album.assetCount)throw Error('album')
 return out
}
export async function house(app,query,send,family,db){
 const users=await cfg('family')
 const memberNames=await cfg('member-names').catch(()=>({}))
 const members=Object.fromEntries(Object.values(users).map((id,i)=>[id,memberNames[id]||'Member '+(i+1)]))
 const names=Object.values(members)
 const level=async()=>Number((await cfg('release').catch(()=>({stage:1}))).stage)
 app.use('/api',async(q,r,next)=>{
 const gate={briefing:3,activity:4,memories:5,chores:6,inventory:8,family:9}[q.path.split('/')[1]]
 if(gate&&await level()<gate)return r.sendStatus(404)
 next()
 })
 await query(`create table if not exists household(id uuid primary key,kind text,owner text,author text,body jsonb,rev int default 1);
 create table if not exists activity(id bigserial primary key,at timestamptz default now(),author text,kind text,label text);
 create table if not exists feed_read(uid text primary key,last_id bigint);
 create table if not exists briefings(uid text,day date,body jsonb,primary key(uid,day));
 create table if not exists profiles(id uuid primary key references items(id) on delete cascade,body jsonb);
 create table if not exists home_history(day date primary key,free numeric);
 create table if not exists chore_history(id uuid,rev int,author text,at timestamptz default now(),primary key(id,rev))`)
 const log=async(p,kind,label)=>query('insert into activity(author,kind,label) values($1,$2,$3)',[p.name,kind,label])
 const list=(kind,p)=>query('select id,author,body,rev,owner=$2 as mine from household where kind=$1 order by body->>\'due\',body->>\'title\'',[kind,p.uid])
 const tidy=s=>typeof s==='string'?s.trim().slice(0,1200):''
 async function write(p,kind,input){
 const {id,rev,action}=input
 if(id&&!/^[a-f0-9-]{36}$/.test(id))throw Error('invalid')
 const prior=id&&(await query('select * from household where id=$1 and kind=$2 and rev=$3',[id,kind,rev]))[0]
 if(id&&!prior)throw Error('conflict')
 const mine=prior&&(prior.owner===p.uid||p.admin)
 if(prior&&!mine&&action!=='complete')throw Error('conflict')
 if(action==='delete'&&mine){
 if(!(await query('delete from household where id=$1 and rev=$2 returning id',[id,rev])).length)throw Error('conflict')
 return log(p,kind,'Removed '+prior.body.title)
 }
 if(action==='complete'){
 if(kind!=='chores'||!prior||prior.body.done||(!mine&&prior.body.assignee!=='Everyone'&&prior.body.assignee!==members[p.uid]))throw Error('conflict')
 const b=prior.body
 if(b.repeat==='once')b.done=true
 else b.due=nextDue(b.due,b.repeat,b.anchor)
 const saved=await query('with saved as (update household set body=$1,rev=rev+1 where id=$2 and rev=$3 returning id) insert into chore_history(id,rev,author) select id,$3,$4 from saved returning id',[b,id,rev,p.name])
 if(!saved.length)throw Error('conflict')
 return log(p,kind,'Completed '+b.title)
 }
 const b={title:tidy(input.title),notes:tidy(input.notes)}
 if(!b.title||b.title.length>120)throw Error('invalid')
 if(kind==='chores'){
 const {assignee,due,repeat,priority}=input
 if(!['Everyone',...names].includes(assignee)||!date(due)||!['once','daily','weekly','monthly'].includes(repeat)||!['Normal','High'].includes(priority))throw Error('invalid')
 Object.assign(b,{assignee,due,repeat,priority,done:prior?.body.done||false,anchor:prior?.body.due===due?prior.body.anchor:due.slice(-2)})
 }else{
 for(const k of ['category','room','manufacturer','model','serial','purchased','price','warranty','maintenance','receipt','manual'])b[k]=tidy(input[k])
 if([b.purchased,b.warranty].some(v=>v&&!date(v))||b.price&&!/^\d+(\.\d{1,2})?$/.test(b.price))throw Error('invalid')
 for(const k of ['receipt','manual'])if(b[k]&&![10445,10446].some(port=>b[k].startsWith(process.env.BASE+':'+port+'/')))throw Error('invalid')
 }
 if(prior){
 if(!(await query('update household set body=$1,rev=rev+1 where id=$2 and rev=$3 returning id',[b,id,rev])).length)throw Error('conflict')
 }else await query('insert into household(id,kind,owner,author,body) values($1,$2,$3,$4,$5)',[randomUUID(),kind,p.uid,p.name,b])
 await log(p,kind,(id?'Updated ':'Added ')+b.title)
 }
 for(const kind of ['chores','inventory']){
 app.get('/api/'+kind,async(q,r)=>r.json({rows:await list(kind,q.person),names,me:members[q.person.uid],history:kind==='chores'?await query('select * from chore_history order by at desc limit 100'):[]}))
 app.post('/api/'+kind,async(q,r)=>{await write(q.person,kind,q.body);r.sendStatus(204)})
 }
 app.get('/api/activity',async(q,r)=>r.json(await query(`select *,id>coalesce((select last_id from feed_read where uid=$1),0) as unread from activity where kind<>'login' and at>now()-interval '90 days' order by id desc limit 100`,[q.person.uid])))
 app.post('/api/activity',async(q,r)=>{await query('insert into feed_read values($1,$2) on conflict(uid) do update set last_id=greatest(feed_read.last_id,excluded.last_id)',[q.person.uid,q.body.id]);r.sendStatus(204)})
 app.get('/api/memories',async(q,r)=>r.json({album:(await cfg('album')).id,photos:await photos()}))
 app.get('/api/memories/:id',async(q,r)=>{
 if(!/^[a-f0-9-]{36}$/.test(q.params.id)||!(await photos()).some(a=>a.id===q.params.id))return r.sendStatus(404)
 const albums=await (await photoApi('albums?assetId='+q.params.id)).json()
 const {id}=await cfg('album')
 if(!albums.some(a=>a.id===id))return r.sendStatus(404)
 const res=await photoApi('assets/'+q.params.id+'/thumbnail?size=preview')
 r.type(res.headers.get('content-type')||'image/jpeg').send(Buffer.from(await res.arrayBuffer()))
 })
 async function summary(){
 const day=today()
 const [events,shop,birthdays,chores]=await Promise.all([calendar().catch(()=>null),groceries().catch(()=>null),query("select title,day from items where kind='birthday'"),list('chores',{})])
 const upcoming=Array.from({length:8},(_,i)=>shift(day,i).slice(5))
 const b={day,events:events?.filter(e=>e.day===day).map(e=>[e.start,e.title].filter(Boolean).join(' '))??null,shopping:shop?.filter(i=>!i.done).length??null,birthdays:birthdays.filter(x=>upcoming.includes(x.day.slice(5))).map(x=>x.title+' · '+x.day.slice(5))}
 const location=(await query("select v from home_keys where k='weather'"))[0]?.v
 if(location&&Number.isFinite(location.lat)&&Number.isFinite(location.lon))try{
 const w=await (await fetch('https://api.open-meteo.com/v1/forecast?latitude='+location.lat+'&longitude='+location.lon+'&current=temperature_2m&temperature_unit=fahrenheit',{signal:AbortSignal.timeout(3000)})).json()
 b.weather=Math.round(w.current.temperature_2m)+'°F'
 }catch{}
 return uid=>({...b,tasks:chores.filter(({body:x})=>!x.done&&x.due<=day&&['Everyone',members[uid]].includes(x.assignee)).map(x=>x.title)})
 }
 app.post('/api/weather',async(q,r)=>{
 if(!q.person.admin)return r.sendStatus(403)
 if(q.body.clear){await query("delete from home_keys where k='weather'");return r.sendStatus(204)}
 const {lat,lon}=q.body
 if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180)return r.sendStatus(400)
 await query("insert into home_keys values('weather',$1) on conflict(k) do update set v=excluded.v",[{lat:Math.round(lat*10)/10,lon:Math.round(lon*10)/10}])
 r.sendStatus(204)
 })
 app.get('/api/briefing',async(q,r)=>{
 const uid=q.person.uid
 const saved=(await query('select body from briefings where uid=$1 and day=$2',[uid,today()]))[0]
 try{r.json((await summary())(uid))}catch(e){if(saved)return r.json(saved.body);throw e}
 })
 let running=false
 async function tick(){
 if(running)return
 running=true
 try{
 const stage=await level(),day=today(),time=clock().slice(11,16)
 if(stage<3)return
 const ids=Object.keys(members)
 if(stage>=10){
 try{
 const stats=JSON.parse(await readFile('/stats/health.json','utf8')),values=stats.values,free=parseFloat(values['Free disk'])
 const warnings=[]
 if(isFinite(free)){
 await query('insert into home_history values(current_date,$1) on conflict(day) do update set free=excluded.free',[free])
 if(free<20)warnings.push('Low storage')
 }
 if(Date.now()-Date.parse(stats.at)>600000)warnings.push('Server report delayed')
 if(!(Date.now()-Date.parse(values['Local snapshot'])<36*3600000))warnings.push('Backup verification overdue')
 if(values.Jellyfin!=='Healthy'||Object.values(values).some(v=>/unhealthy|restarting|exited \([1-9]/i.test(v)))warnings.push('Service needs attention')
 for(const label of warnings)await send(process.env.PORTAL_ADMIN,day+label,label,'Admin','reminder')
 }catch{console.error('Health summary unavailable')}
 }
 if(stage>=5)try{
 const ids=(await photos()).map(x=>x.id)
 const last=(await query("select v from home_keys where k='album'"))[0]?.v||[]
 const previous=new Set(last)
 if(ids.some(id=>!previous.has(id)))await log({name:'Family'},'photos','New photos in Family Memories')
 await query("insert into home_keys values('album',$1) on conflict(k) do update set v=excluded.v",[JSON.stringify(ids)])
 }catch{console.error('Album sync unavailable')}
 let make
 for(const uid of ids){
 if(time>='07:00'&&time<'12:00'){
 if(!(await query('select 1 from briefings where uid=$1 and day=$2',[uid,day])).length){
 make??=await summary()
 await query('insert into briefings values($1,$2,$3) on conflict do nothing',[uid,day,make(uid)])
 }
 await send(uid,'brief'+day,'Your morning briefing','Home','brief')
 }
 if(stage>=6)for(const {id,body:b} of await list('chores',{uid})){
 if(!b.done&&b.due<=day&&['Everyone',members[uid]].includes(b.assignee)&&time>='08:00')await send(uid,id+day,(b.due<day?'Overdue · ':'Due today · ')+b.title,'Chores','reminder')
 }
 if(stage>=8)for(const {id,body:b} of await list('inventory',{uid})){
 if([shift(day,7),shift(day,30)].includes(b.warranty))await send(uid,id+day,'Warranty · '+b.title+' · '+b.warranty,'Inventory','reminder')
 }
 }
 await query("delete from activity where at<now()-interval '90 days';delete from alerts where at<now()-interval '90 days';delete from deliveries where at<now()-interval '90 days';delete from devices where expires<now();delete from briefings where day<current_date-7")
 }finally{running=false}
 }
 if(family){
 let last=Date.now()
 const check=async()=>{
 const at=await lastPress()
 if(!at||at<=last)return
 last=at
 await query("insert into home_keys values('verifiedPress','true') on conflict do nothing")
 for(const uid of Object.keys(members))await send(uid,'ring'+at,'Front door · Doorbell rang','Smart Home','ring')
 }
 setInterval(()=>check().catch(()=>console.error('Doorbell signal unavailable')),15000)
 }
 if(family){const run=()=>tick().catch(()=>console.error('Family schedule unavailable'));setInterval(run,300000);run()}
 return {level,log,write,members,list,photos}
}
