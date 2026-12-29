// The event entity emits verified button presses only. Never infer a press from motion.
export async function lastPress(){
 const entity=process.env.HA_DOORBELL_EVENT_ENTITY
 if(!entity)return
 const r=await fetch((process.env.HA_BASE_URL||'http://homeassistant:8123')+'/api/states/'+encodeURIComponent(entity),{headers:{Authorization:'Bearer '+process.env.PORTAL_CAMERA_TOKEN},signal:AbortSignal.timeout(5000)})
 if(!r.ok)return
 const s=await r.json(),at=Date.parse(s.state),age=Date.now()-at
 if(s.attributes?.event_type==='ring'&&age>=0&&age<90000)return at
}
import * as push from 'web-push'
import {createHash} from 'node:crypto'
export const clock=(d=new Date())=>d.toLocaleString('sv-SE',{timeZone:'America/Los_Angeles'})
export const quiet=(time,{start='22:00',end='07:00'})=>start>end?time>=start||time<end:time>=start&&time<end
export function validSub(sub){
 try{
 const u=new URL(sub.endpoint)
 return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].includes(u.hostname)&&Buffer.from(sub.keys.auth,'base64url').length===16&&Buffer.from(sub.keys.p256dh,'base64url').length===65
 }catch{return false}
}
export async function notifications(app,query,family){
 await query(`create table if not exists home_keys(k text primary key,v jsonb);
 create table if not exists alerts(uid text,k text,label text,tab text,at timestamptz default now(),seen boolean default false,primary key(uid,k));
 create table if not exists devices(id text primary key, uid text,sub jsonb,prefs jsonb,expires timestamptz);
 create table if not exists deliveries(id text,k text,status text,at timestamptz default now(),primary key(id,k))`)
 await query("insert into home_keys values('push',$1) on conflict do nothing",[push.generateVAPIDKeys()])
 const [{v}]=await query("select v from home_keys where k='push'")
 push.setVapidDetails(process.env.FAMILY_PUBLIC_URL||'https://family.example.invalid',v.publicKey,v.privateKey)
 const hash=s=>createHash('sha256').update(s).digest('hex')
 app.get('/api/notifications',async(q,r)=>r.json({key:v.publicKey,available:family,ring:!!(await query("select 1 from home_keys where k='verifiedPress'")).length,alerts:await query('select label,tab,at,seen from alerts where uid=$1 order by at desc limit 50',[q.person.uid])}))
 app.post('/api/notifications',async(q,r)=>{
 const {action,sub,prefs={}}=q.body,uid=q.person.uid
 if(action==='read'){await query('update alerts set seen=true where uid=$1',[uid]);return r.sendStatus(204)}
 if(!family||!validSub(sub))return r.sendStatus(400)
 const id=hash(sub.endpoint)
 if(action==='test'){
 const [device]=await query('select id from devices where id=$1 and uid=$2 and expires>now()',[id,uid])
 if(!device)return r.sendStatus(403)
 const k='test-'+Math.floor(Date.now()/60000)
 if(!(await query("insert into deliveries(id,k,status) values($1,$2,'testing') on conflict do nothing returning id",[id,k])).length)return r.sendStatus(429)
 try{await push.sendNotification(sub,JSON.stringify({tab:'Home'}),{TTL:90,timeout:7000});return r.sendStatus(204)}
 catch{await query("update deliveries set status='failed' where id=$1 and k=$2",[id,k]);return r.sendStatus(503)}
 }
 if(action==='off'){await query('delete from devices where id=$1 and uid=$2',[id,uid]);return r.sendStatus(204)}
 if(action==='settings')return r.json((await query('select prefs from devices where id=$1 and uid=$2',[id,uid]))[0]?.prefs||{})
 if(action!=='on'||![prefs.start,prefs.end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))return r.sendStatus(400)
 await query('insert into devices values($1,$2,$3,$4,to_timestamp($5)) on conflict(id) do update set uid=excluded.uid,sub=excluded.sub,prefs=excluded.prefs,expires=excluded.expires',[id,uid,sub,prefs,q.person.until/1000])
 r.sendStatus(204)
 })
 async function send(uid,k,label,tab,category){
 await query('insert into alerts(uid,k,label,tab) values($1,$2,$3,$4) on conflict do nothing',[uid,k,label,tab])
 for(const d of await query('select * from devices where uid=$1 and expires>now()',[uid])){
 if(d.prefs[category]!==true||(quiet(clock().slice(11,16),d.prefs)&&!(category==='ring'&&d.prefs.overnight===true)))continue
 if(!(await query("insert into deliveries(id,k,status) values($1,$2,'sending') on conflict do nothing returning id",[d.id,k])).length)continue
 let status='sent'
 try{await push.sendNotification(d.sub,JSON.stringify({tab}),{TTL:900,timeout:7000})}
 catch(e){status='failed';if([410,404].includes(e.statusCode))await query('delete from devices where id=$1',[d.id])}
 await query('update deliveries set status=$3 where id=$1 and k=$2',[d.id,k,status])
 }
 }
 return send
}
