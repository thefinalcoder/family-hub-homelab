import {useEffect,useRef,useState} from 'react'
import {BatteryMedium,BatteryLow,Bell,Maximize,RefreshCw,Play,Square,Volume2,VolumeX,ArrowUpRight,Wifi,WifiOff} from 'lucide-react'

function Live({camera,get,stop}:any){
 const video=useRef<HTMLVideoElement>(null)
 const [status,set]=useState('Connecting…'),[attempt,retry]=useState(0),[muted,mute]=useState(true)
 useEffect(()=>{
 const player=video.current!
 let closed=false,id='',pc:RTCPeerConnection,ready=false,timer:any,frames=0,callback=0
 let last=0,previous=0
 const local:RTCIceCandidateInit[]=[],remote:RTCIceCandidateInit[]=[]
 const signal=(action:string,data={})=>get('cameras/signal',{id,action,...data})
 const started=Date.now()
 set('Connecting…')
 mute(true)
 function end(){
 if(closed)return
 closed=true
 clearTimeout(timer)
 clearInterval(watch)
 if(callback)player.cancelVideoFrameCallback(callback)
 pc?.close()
 player.srcObject=null
 if(id)signal('stop').catch(()=>{})
 }
 function fail(message='Couldn’t connect'){
 if(closed)return
 end()
 set(message)
 }
 function frame(){
 if(closed)return
 frames++
 callback=player.requestVideoFrameCallback(frame)
 }
 const countFrames=typeof player.requestVideoFrameCallback==='function'
 if(countFrames)callback=player.requestVideoFrameCallback(frame)
 const watch=setInterval(()=>{
 const now=Date.now()
 if(now-started>=295000){end();stop();return}
 const n=countFrames?frames:player.getVideoPlaybackQuality().totalVideoFrames
 if(n>previous&&player.videoWidth&&player.readyState>=2){
 previous=n;last=now
 if(n>1)set('Live')
 }else if(last&&now-last>12000)fail('Video stalled')
 else if(last&&now-last>4000)set('Reconnecting…')
 else if(!last&&now-started>30000)fail('No video received')
 },750)
 async function poll(){
 if(closed)return
 try{
 const {events}=await signal('poll')
 if(closed)return
 for(const e of events){
 if(e.type==='error')throw Error()
 if(e.type==='session')ready=true
 if(e.type==='answer')await pc.setRemoteDescription({type:'answer',sdp:e.answer})
 if(e.type==='candidate')remote.push(e.candidate)
 }
 if(ready)while(local.length&&!closed)await signal('candidate',{candidate:local.shift()})
 if(pc.remoteDescription)while(remote.length&&!closed)await pc.addIceCandidate(remote.shift()!)
 if(!closed)timer=setTimeout(poll,pc.connectionState==='connected'?3500:450)
 }catch{fail()}
 }
 async function start(){
 const session=await signal('open',{camera})
 id=session.id
 if(closed){await signal('stop');return}
 pc=new RTCPeerConnection(session.config.configuration)
 if(session.config.dataChannel)pc.createDataChannel(session.config.dataChannel)
 pc.addTransceiver('audio',{direction:'recvonly'})
 pc.addTransceiver('video',{direction:'recvonly'})
 const stream=new MediaStream()
 player.srcObject=stream
 pc.ontrack=e=>{
 if(closed)return
 stream.addTrack(e.track)
 if(e.track.kind==='video')player.play().catch(()=>fail('Playback blocked'))
 }
 pc.onicecandidate=e=>{if(e.candidate)local.push(e.candidate.toJSON())}
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fail()}
 const offer=await pc.createOffer()
 if(closed)return
 await pc.setLocalDescription(offer)
 await signal('offer',{offer:offer.sdp})
 await poll()
 }
 const hide=()=>{if(document.hidden){end();stop()}}
 document.addEventListener('visibilitychange',hide)
 start().catch(()=>fail())
 return ()=>{document.removeEventListener('visibilitychange',hide);end()}
 },[camera,attempt])
 const lost=!['Live','Connecting…','Reconnecting…'].includes(status)
 const full=async()=>{const v=video.current as any;if(v.requestFullscreen)await v.requestFullscreen();else v.webkitEnterFullscreen?.()}
 return <><div className="screen">
 <video aria-label="Front Door live video" ref={video} muted={muted} autoPlay playsInline/>
 <span role="status" className={'feedStatus '+(status==='Live'?'receiving':'')}>{status}</span>
 {lost&&<button className="watch" onClick={()=>retry(n=>n+1)}><RefreshCw size={18}/>Try again</button>}
 </div>
 <div className="transport">
 <button onClick={stop}><Square size={15} fill="currentColor"/>Stop viewing</button>
 <span className="grow"/>
 <button disabled={lost} aria-label={muted?'Unmute doorbell':'Mute doorbell'} onClick={()=>mute(!muted)}>{muted?<VolumeX/>:<Volume2/>}</button>
 <button disabled={lost} aria-label="Full screen" onClick={full}><Maximize/></button>
 </div></>
}

export default function Cameras({get,base,admin}:any){
 const [ring,status]=useState(''),[list,set]=useState<any[]>(),[failed,fail]=useState(false),[active,select]=useState(''),[busy,pending]=useState(false)
 const loading=useRef(false)
 async function reload(){
 if(loading.current)return
 loading.current=true;pending(true)
 try{
 const cams=await get('cameras')
 set(cams)
 select(old=>cams.some((c:any)=>c.id===old&&c.online)?old:'')
 if(!cams.length)status((await get('cameras/status')).state)
 fail(false)
 }catch{fail(true);select('')}finally{loading.current=false;pending(false)}
 }
 useEffect(()=>{reload();const timer=setInterval(()=>{if(!document.hidden)reload()},45000);return()=>clearInterval(timer)},[])
 const c=!failed&&list?.[0],ha=base+':10450'
 const low=c?.battery!=null&&Number(c.battery)<=20
 return <div className="lounge">
 <header><div className="grow"><small>SAMPLE HOME</small><h1>Front Door</h1></div>
 <button aria-label="Refresh device status" disabled={busy} onClick={reload}><RefreshCw size={18}/></button></header>
 {c?<><div className="station">
 {active===c.id&&c.online?<Live camera={c.id} get={get} stop={()=>select('')}/>:
 <div className="screen porch"><button className="watch" disabled={!c.online} onClick={()=>select(c.id)}><Play size={19} fill="currentColor"/>{c.online?'Watch live':'Camera offline'}</button></div>}
 </div>
 <div className="readings" aria-live="polite">
 <span className={c.online?'':'warning'}>{c.online?<Wifi/>:<WifiOff/>}{c.online?'Online':'Offline'}</span>
 <span className={low?'warning':''}>{low?<BatteryLow/>:<BatteryMedium/>}{low?'Low battery':'Battery'} {c.battery!=null?c.battery+'%':'unknown'}</span>
 {c.chime&&<span className={c.chime==='on'?'':'warning'}><Bell/>Hallway chime · {c.chime==='on'?'Online':c.chime==='off'?'Offline':'Unknown'}</span>}
 {admin&&<a href={ha+'/?more-info='+encodeURIComponent(c.id)}>Home Assistant <ArrowUpRight size={15}/></a>}
 </div></>:<section role="status">{failed?'Camera connection unavailable.':!list?'Checking the doorbell…':ring==='connected'?'Ring connected · No cameras found':'Ring needs attention'}
 {admin&&<a className="more" href={ha+'/config/integrations/integration/ring'}>Manage Ring ↗</a>}</section>}
 </div>
}
