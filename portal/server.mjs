import {house} from './house.mjs'
import {profile} from './profiles.mjs'
import {notifications} from "./notify.mjs"
import {sessionStore} from './sessions.mjs'
import {familyGate} from './domain.mjs'
import {installCameras} from "./cameras.mjs"
import {installAssistant} from "./assistant.mjs"
import {groceries,grocery,modify} from "./shopping.mjs"
import express from 'express'
import cookie from 'cookie-parser'
import helmet from 'helmet'
import pg from 'pg'
import {randomBytes,createHash,randomUUID} from 'node:crypto'
import {jwtVerify,createRemoteJWKSet} from 'jose'
import {readFile} from 'node:fs/promises'
import {calendar,saveEvent} from './calendar.mjs'
const E=process.env, family=E.FAMILY_DOMAIN==='1',base=family?E.FAMILY_PUBLIC_URL:E.BASE, iss=E.BASE+':10443/realms/family',oid=iss+'/protocol/openid-connect',app=express()
const db=new pg.Pool({host:E.PORTAL_DB_HOST||'portaldb',user:'portal',database:'portal',password:E.PORTAL_DB})
const query=async(sql,args=[])=>(await db.query(sql,args)).rows
await query(`create table if not exists items(id uuid primary key, owner text, author text, kind text, title text, detail text, day text, done boolean default false, created timestamptz default now());
create table if not exists preferences(uid text primary key, data jsonb);`)
const keys=createRemoteJWKSet(new URL(oid+'/certs')),rand=()=>randomBytes(32).toString('base64url')
const maxAge=30*86400000
const sessions=await sessionStore(query,base,async token=>{
 const response=await fetch(oid+'/token',{method:'POST',signal:AbortSignal.timeout(8000),body:new URLSearchParams({grant_type:'refresh_token',client_id:'portal',client_secret:E.PORTAL_OIDC,refresh_token:token})})
 const data=await response.json()
 if(response.status===400&&data.error==='invalid_grant')return null
 if(!response.ok||!data.refresh_token)throw Error('Identity service unavailable')
 return data.refresh_token
})
const flows=new Map(),opts={secure:true,httpOnly:true,sameSite:'lax',path:'/'}
setInterval(()=>{for(const [k,v] of flows)if(v.until<Date.now())flows.delete(k);sessions.cleanup().catch(()=>console.error('Session cleanup failed'))},60000)
if(family)app.use(familyGate)
app.use(helmet({referrerPolicy:{policy:'same-origin'},contentSecurityPolicy:{directives:{'script-src':["'self'","'unsafe-inline'"],'img-src':["'self'","data:"]}}}),cookie(),express.json({limit:'16kb'}))
app.use((q,r,next)=>{r.set('Cache-Control','no-store');if(!["GET","HEAD"].includes(q.method)&&q.headers.origin!==base)return r.sendStatus(403);next()})
app.get('/health',(q,r)=>r.send('ok'))
app.get('/signed-out',(q,r)=>r.send(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Family sign-in · Mishriki Cloud</title>
<style>body{margin:0;display:grid;place-items:center;min-height:100svh;background:#f7f6ef;color:#193b32;font:16px/1.5 system-ui}main{max-width:23rem;padding:2rem}h1{font:2.2rem Georgia}a{display:block;padding:14px;color:inherit;text-align:center}a:first-of-type{background:#193b32;color:white;border-radius:14px;text-decoration:none;font-weight:600}</style>
<main><strong>MISHRIKI CLOUD</strong><h1>Family sign-in</h1>
<a href="/auth/login">Sign in with Family</a>
${family?'<p>Cloudflare still recognizes this device. On a shared device, sign out of Cloudflare too.</p><a href="/cdn-cgi/access/logout">Sign out of Cloudflare</a>':''}</main></html>`))
app.get('/auth/login',(q,r)=>{
 const state=rand(),nonce=rand(),verifier=rand(),key=rand()
 flows.set(key,{member:q.member?.uid,state,nonce,verifier,until:Date.now()+300000})
 r.cookie('__Host-mflow',key,{...opts,maxAge:300000})
 r.redirect(oid+'/auth?'+new URLSearchParams({client_id:'portal',response_type:'code',scope:'openid profile email',redirect_uri:base+'/auth/callback',state,nonce,code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')}))
})
app.get('/auth/callback',async(q,r)=>{
 const key=q.cookies['__Host-mflow'],f=flows.get(key);flows.delete(key)
 if(!f||f.member!==q.member?.uid||f.until<Date.now()||q.query.state!==f.state||!q.query.code)return r.status(400).send('<a href="/">Sign in again</a>')
 const result=await fetch(oid+'/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code:q.query.code,client_id:'portal',client_secret:E.PORTAL_OIDC,redirect_uri:base+'/auth/callback',code_verifier:f.verifier})})
 if(!result.ok)return r.sendStatus(401)
 const {id_token:token,refresh_token:refreshToken}=await result.json()
 const {payload:p}=await jwtVerify(token,keys,{issuer:iss,audience:'portal',algorithms:['RS256']})
 if(!p.sub||p.nonce!==f.nonce||(family&&(p.sub!==q.member.uid||p.email?.toLowerCase()!==q.member.email)))return r.sendStatus(403)
 const id=rand()
 await sessions.create(id,{uid:p.sub,name:p.given_name||p.preferred_username},refreshToken,maxAge)
 await h.log({name:'Account'},'login',p.given_name||'Family member').catch(()=>console.error('Sign-in audit unavailable'))
 await sessions.drop(q.cookies['__Host-mhome'])
 r.clearCookie('__Host-mflow',opts).cookie('__Host-mhome',id,{...opts,maxAge}).redirect('/')
})
app.post('/auth/logout',async(q,r)=>{
 const old=await sessions.drop(q.cookies['__Host-mhome'])
 r.clearCookie('__Host-mhome',opts).clearCookie('__Host-mflow',opts)
 let revoked=false
 if(old){
 await query('delete from devices where uid=$1 and expires=to_timestamp($2)',[old.uid,old.until/1000]).catch(()=>console.error('Device cleanup failed'))
 try{
 const res=await fetch(oid+'/logout',{method:'POST',signal:AbortSignal.timeout(6000),body:new URLSearchParams({client_id:'portal',client_secret:E.PORTAL_OIDC,refresh_token:old.token})})
 revoked=res.ok
 }catch{}
 }
 const next=revoked?'/signed-out':oid+'/logout?client_id=portal&post_logout_redirect_uri='+encodeURIComponent(base+'/signed-out')
 if(q.is('application/json'))return r.json({next})
 r.redirect(303,next)
})
app.use(async(q,r,next)=>{
 const user=await sessions.read(q.cookies['__Host-mhome'])
 if(!user||user.until<=Date.now()||(family&&user.uid!==q.member.uid))return q.path.startsWith('/api/')?r.sendStatus(401):r.redirect('/auth/login')
 user.admin=user.uid===E.PORTAL_ADMIN
 q.person=user
 next()
})
for(const [path,port] of Object.entries({photos:10444,files:10446,watch:10448})){
 app.get(['/'+path,'/'+path+'/*rest'],(q,r)=>r.redirect(302,E.BASE+':'+port+'/'))
}
app.get(['/help','/help/*rest'],(q,r)=>r.redirect(302,'/'))
const sendAlert=await notifications(app,query,family)
const h=await house(app,query,sendAlert,family,db)
app.get('/api/family',async(q,r)=>r.json(await query('select id,body from profiles')))
app.get('/api/home',async(q,r)=>{
 const {uid,name,admin}=q.person
 const items=await query('select id,created,xmin::text as version,author,kind,title,detail,day,done,owner=$1 as mine from items order by done asc,created desc',[uid])
 const prefs=(await query('select data from preferences where uid=$1',[uid]))[0]?.data||{}
 const config=JSON.parse(await readFile('/config/apps.json','utf8'))
 let shopping=true;try{items.push(...await groceries())}catch{shopping=false}
 r.json({stage:await h.level(),profiles:await query("select id,body from profiles"),serviceBase:E.BASE,name,admin,shopping,items,prefs,apps:config.filter(a=>admin||!a.admin)})
})
installCameras(app)
installAssistant(app,query,writeItem,h)
app.get('/api/calendar',async(q,r)=>r.json(await calendar()))
app.post('/api/prefs',async(q,r)=>{await query('insert into preferences values($1,$2) on conflict(uid) do update set data=excluded.data',[q.person.uid,q.body]);r.sendStatus(204)})
async function writeItem(person,data){
 if(data.kind==='chores')return h.write(person,'chores',data)
 await persist(person,data)
 await h.log(person,data.kind,(data.id?'Updated ':'Added ')+data.title).catch(()=>console.error('Feed unavailable'))
}
async function persist(person,data){
 const {kind,id,version,detail='',day='',location='',start='',end=''}=data
 const title=typeof data.title==='string'?data.title.trim():''
 const quantity=Number(data.quantity??1)
 if(!['event','birthday','grocery','announcement','person','memory'].includes(kind)||!title||title.length>120||/[\r\n]/.test(title)||typeof detail!=='string'||detail.length>1600||typeof day!=='string'||day.length>(kind==='person'?36:10)||typeof location!=='string'||location.length>240||![start,end].every(t=>typeof t==='string'&&(!t||/^\d\d:\d\d$/.test(t)))||!(quantity>0&&quantity<=9999))throw Error('invalid')
 if(['event','birthday','memory'].includes(kind)&&(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))throw Error('invalid')
 if(id&&(typeof id!=='string'||!version))throw Error('invalid')
 if(kind==='person')return profile(db,person,data,h.photos)
 if(kind==='event')return saveEvent({...data,title})
 if(kind==='grocery')return id?modify(id,'edit',{title,quantity,done:data.done===true,version}):grocery(title,quantity)
 if(id){
  if(!['birthday','announcement','memory'].includes(kind))throw Error('invalid')
  const rows=await query('update items set title=$1,detail=$2,day=$3 where id=$4 and kind=$5 and (owner=$6 or $7) and xmin::text=$8 returning id',[title,detail,day,id,kind,person.uid,person.admin,version])
  if(!rows.length)throw Error('conflict')
 }else await query('insert into items(id,owner,author,kind,title,detail,day) values($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),person.uid,person.name,kind,title,detail,day])
}
app.post('/api/items',async(q,r)=>{await writeItem(q.person,q.body);r.sendStatus(q.body.id?204:201)})
app.post('/api/items/:id/:action',async(q,r)=>{
 const {action,id}=q.params
 if(!['remove','toggle'].includes(action))return r.sendStatus(400)
 if(q.body.kind==="grocery"){await modify(id,action);await h.log(q.person,"grocery",action==="toggle"?"Updated shopping list":"Removed a shopping item");return r.sendStatus(204)}
 const rows=await query((action==='toggle'?"update items set done=not done where kind='grocery' and ":"delete from items where ")+"id=$1 and (owner=$2 or $3 or kind='grocery') returning id",[id,q.person.uid,q.person.admin]);if(rows.length)await h.log(q.person,"items","Removed a shared item");r.sendStatus(rows.length?204:403)
})
app.get('/api/admin',async(q,r)=>{
 if(!q.person.admin)return r.sendStatus(403)
 const stats=JSON.parse(await readFile('/stats/health.json','utf8'))
 if(await h.level()>=10){
 const [sessions]=await query('select count(*) as n from portal_sessions where expires>$1',[Date.now()])
 const [fails]=await query("select count(*) as n from deliveries where status='failed' and at>now()-interval '24 hours'")
 stats.values['Active portal sessions']=sessions.n
 stats.values['Failed alerts · 24h']=fails.n
 const free=parseFloat(stats.values['Free disk'])
 if(isFinite(free))await query('insert into home_history values(current_date,$1) on conflict(day) do update set free=excluded.free',[free])
 const history=await query("select free,current_date-day as days from home_history where day>=current_date-30 order by day")
 const first=history[0]
 if(first?.days>0){
 stats.values['Free space change']= (free-first.free).toFixed(1)+' GiB over '+first.days+' days'
 if(first.free>free)stats.values['Estimated time to 20 GiB']=Math.max(0,Math.floor((free-20)*first.days/(first.free-free)))+' days'
 }
 try{
 const start=Date.now()
 const res=await fetch((E.OLLAMA_BASE_URL||'http://ollama:11434')+'/api/tags',{signal:AbortSignal.timeout(2500)})
 stats.values['Local AI']=(await res.json()).models.map(v=>v.name).join(', ')+' · '+(Date.now()-start)+' ms status check'
 }catch{stats.values['Local AI']='Offline'}
 const entry=await query("select label,at from activity where kind='login' order by at desc limit 5")
 stats.values['Recent sign-ins']=entry.map(x=>x.label+' · '+x.at.toLocaleString('en-US',{timeZone:'America/Los_Angeles'})).join(' / ')||'None recorded'
 }
 r.json(stats)
})
app.use(express.static('out'))
app.use((e,q,r,n)=>{if(e.message==='conflict')return r.sendStatus(409);if(['invalid','invalid time','advanced event'].includes(e.message))return r.status(400).json({error:e.message});console.error(e.code||e.name);r.status(503).json({error:'Service unavailable'})})
app.listen(3000)
