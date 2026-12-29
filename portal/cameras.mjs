import {randomUUID} from 'node:crypto'
async function connect(){
 const ws=new WebSocket((process.env.HA_BASE_URL||'http://homeassistant:8123').replace(/^http/,'ws')+'/api/websocket')
 const pending=new Map(),events=[]
 let seq=0
 const send=x=>ws.send(JSON.stringify(x))
 const close=()=>{ws.close();for(const p of pending.values())p.reject(Error('closed'));pending.clear()}
 function call(type,data={}){
 const id=++seq
 return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},9000)
 pending.set(id,{resolve,reject,timer})
 send({id,type,...data})
 })
 }
 await new Promise((resolve,reject)=>{
 const t=setTimeout(()=>{ws.close();reject(Error('timeout'))},7000)
 ws.onerror=()=>reject(Error('connection'))
 ws.onmessage=e=>{
 const m=JSON.parse(e.data)
 if(m.type==='auth_required')send({type:'auth',access_token:process.env.PORTAL_CAMERA_TOKEN})
 if(m.type==='auth_ok'){clearTimeout(t);resolve()}
 if(m.type==='auth_invalid'){clearTimeout(t);close();reject(Error('authentication'))}
 if(m.type==='event'&&events.length<100)events.push(m.event)
 if(m.type==='result'){
 const p=pending.get(m.id)
 if(!p)return
 pending.delete(m.id);clearTimeout(p.timer)
 if(m.success)p.resolve(m.result);else p.reject(Error(m.error.code))
 }
 }
 })
 return {call,events,close,alive:()=>ws.readyState===1}
}
export async function cameras(){
 const ha=await connect()
 try{
 const registry=(await ha.call('config/entity_registry/list')).filter(x=>x.platform===(process.env.HA_CAMERA_PLATFORM||'shared_ring')&&!x.disabled_by)
 if(!registry.length)return []
 const states=new Map((await ha.call('get_states')).map(x=>[x.entity_id,x]))
 return registry.filter(x=>x.entity_id.startsWith('camera.')&&(x.unique_id?.endsWith('-live_view')||x.translation_key==='live_view')).map(x=>{
 const v=states.get(x.entity_id)
 const chime=registry.find(s=>s.entity_id===process.env.HA_CHIME_ENTITY)
 const sensors=registry.filter(s=>x.device_id&&s.device_id===x.device_id).map(s=>states.get(s.entity_id)).filter(Boolean)
 const battery=sensors.find(s=>s.attributes.device_class==='battery'&&s.attributes.unit_of_measurement==='%')
 const motion=sensors.find(s=>s.attributes.device_class==='motion')
 return {chime:chime?states.get(chime.entity_id)?.state:undefined,id:x.entity_id,name:v?.attributes.friendly_name||x.name||'Ring camera',online:!!v&&!['unavailable','unknown'].includes(v.state),battery:battery?.state,motion:motion?.state==='on',lastMotion:sensors.find(s=>/last_motion$/.test(s.entity_id))?.state}
 })
 }finally{ha.close()}
}
export function installCameras(app){
 app.get('/api/cameras/status',async(q,r)=>{
 const result=await fetch((process.env.HA_BASE_URL||'http://homeassistant:8123')+'/api/config/config_entries/entry',{headers:{Authorization:'Bearer '+process.env.PORTAL_CAMERA_TOKEN},signal:AbortSignal.timeout(5000)})
 if(!result.ok)return r.sendStatus(503)
 const entries=(await result.json()).filter(e=>e.domain==='ring')
 r.json({state:entries.some(e=>e.state==='loaded')?'connected':entries.length?'attention':'unconfigured'})
 })
 app.get('/api/cameras',async(q,r)=>r.json(await cameras()))
 app.post('/api/cameras/signal',async(q,r)=>{
 const p=q.person,{action,id,camera,offer,candidate}=q.body
 if(action==='open'){
 if(p.opening)return r.sendStatus(409)
 p.opening=true
 let ha
 try{
 if(!(await cameras()).some(v=>v.id===camera&&v.online))return r.sendStatus(403)
 p.stream?.stop()
 ha=await connect()
 const config=await ha.call('camera/webrtc/get_client_config',{entity_id:camera})
 const stream={id:randomUUID(),camera,ha,last:Date.now(),start:Date.now(),stop(){clearInterval(timer);ha.close();if(p.stream===stream)delete p.stream}}
 const timer=setInterval(()=>{if(Date.now()>Math.min(p.until,stream.last+18000,stream.start+300000))stream.stop()},2000)
 p.stream=stream
 return r.json({id:stream.id,config})
 }catch(e){ha?.close();throw e}finally{p.opening=false}
 }
 const s=p.stream
 if(!s||s.id!==id)return r.sendStatus(410)
 if(action==='stop'){s.stop();return r.json({})}
 if(!s.ha.alive()){s.stop();return r.sendStatus(410)}
 const cmd=(k,data)=>s.ha.call('camera/webrtc/'+k,{...data,entity_id:s.camera})
 if(action==='offer'&&!s.sent&&typeof offer==='string'&&offer.startsWith('v=0')&&!/a=send(?:only|recv)/.test(offer)){
 s.sent=true;await cmd('offer',{offer})
 }else if(action==='candidate'&&s.session&&typeof candidate?.candidate==='string'){
 await cmd('candidate',{session_id:s.session,candidate})
 }else if(action!=='poll')return r.sendStatus(400)
 s.last=Date.now()
 const events=action==='poll'?s.ha.events.splice(0):[]
 for(const e of events)if(e.type==='session')s.session=e.session_id
 return r.json({events})
 })
}
