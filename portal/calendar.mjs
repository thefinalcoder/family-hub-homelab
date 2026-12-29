import {randomUUID} from 'node:crypto'
import {XMLParser} from 'fast-xml-parser'
import ICAL from 'ical.js'
const root=process.env.BASE+':10446/remote.php/dav/calendars/familycalendar/family/'
const headers={Authorization:'Basic '+Buffer.from('familycalendar:'+process.env.CAL_PASS).toString('base64')}
async function dav(method,path,body,extra={}){
 const r=await fetch(root+path,{method,body,redirect:'error',signal:AbortSignal.timeout(12000),headers:{...headers,'Content-Type':method==='PUT'?'text/calendar':'application/xml',Depth:'1',...extra}})
 if(!r.ok)throw Error(r.status===412?'conflict':'calendar')
 return r
}
const fmt=d=>d.toISOString().slice(0,10).replaceAll('-','')
const pacific=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
function instant(day,time){
 const match=[7,8].map(h=>new Date(day+'T'+time+':00-0'+h+':00')).filter(d=>Number.isFinite(+d)&&pacific.format(d)===day+' '+time)
 if(match.length!==1)throw Error('invalid time')
 return ICAL.Time.fromJSDate(match[0],true)
}
const text=(v,k,s)=>s?v.updatePropertyWithValue(k,s):v.removeAllProperties(k)
export async function saveEvent({id,version,title,day,start,end,location='',detail=''}){
 let c,v,path,condition
 if(id){
  path=Buffer.from(id,'base64url').toString()
  if(!/^[a-zA-Z0-9_.@-]+\.ics$/.test(path)||!version)throw Error('invalid event')
  const r=await dav('GET',path)
  if(r.headers.get('etag')!==version)throw Error('conflict')
  c=new ICAL.Component(ICAL.parse(await r.text()))
  v=c.getFirstSubcomponent('vevent')
  if(!simple(v)||c.getAllSubcomponents('vevent').length!==1)throw Error('advanced event')
  condition={'If-Match':version}
 }else{
  const uid=randomUUID()
  path=uid+'.ics';condition={'If-None-Match':'*'}
  c=new ICAL.Component('vcalendar');c.updatePropertyWithValue('version','2.0');c.updatePropertyWithValue('prodid','-//Mishriki Cloud//Family//EN')
  v=new ICAL.Component('vevent');c.addSubcomponent(v);v.updatePropertyWithValue('uid',uid)
 }
 if((start||end)&&(!start||!end||end<=start))throw Error('invalid time')
 const a=start?instant(day,start):ICAL.Time.fromDateString(day)
 const b=end?instant(day,end):a.clone()
 if(!end)b.adjust(1,0,0,0)
 for(const k of ['dtstart','dtend','duration'])v.removeAllProperties(k)
 v.addPropertyWithValue('dtstart',a);v.addPropertyWithValue('dtend',b)
 text(v,'summary',title);text(v,'location',location);text(v,'description',detail)
 v.updatePropertyWithValue('dtstamp',ICAL.Time.fromJSDate(new Date(),true))
 v.updatePropertyWithValue('sequence',(v.getFirstPropertyValue('sequence')||0)+1)
 await dav('PUT',path,c.toString()+'\r\n',condition)
 return path
}
function simple(v){
 if(!v||['rrule','rdate','recurrence-id','attendee','organizer','exdate'].some(k=>v.hasProperty(k)))return false
 const e=new ICAL.Event(v)
 return e.startDate.isDate?e.duration.toSeconds()===86400:
 [e.startDate,e.endDate].every(t=>t.zone.tzid==='UTC'&&!t.second)&&pacific.format(e.startDate.toJSDate()).slice(0,10)===pacific.format(e.endDate.toJSDate()).slice(0,10)
}
export async function calendar(){
 const start=fmt(new Date(Date.now()-366*86400000))+'T000000Z',end=fmt(new Date(Date.now()+730*86400000))+'T000000Z'
 const xml='<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:getetag/><c:calendar-data><c:expand start="'+start+'" end="'+end+'"/></c:calendar-data></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="'+start+'" end="'+end+'"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>'
 const data=new XMLParser({removeNSPrefix:true}).parse((await (await dav('REPORT','',xml)).text()).replaceAll('&#13;', '\r'))
 return [data.multistatus?.response||[]].flat().flatMap(x=>{
 const prop=x.propstat?.prop,raw=prop?.['calendar-data'];if(!raw)return []
 const file=x.href.split('/').pop()
 return new ICAL.Component(ICAL.parse(raw)).getAllSubcomponents('vevent').map(v=>{
 const ev=new ICAL.Event(v),all=ev.startDate.isDate
 const local=t=>all?t.toString():pacific.format(t.toJSDate())
 return {kind:'event',id:Buffer.from(file).toString('base64url'),version:prop.getetag,editable:!!prop.getetag&&simple(v)&&/^[a-zA-Z0-9_.@-]+\.ics$/.test(file),title:ev.summary||'Event',day:local(ev.startDate).slice(0,10),start:local(ev.startDate).slice(11),end:local(ev.endDate).slice(11),location:ev.location||'',detail:ev.description||''}
 })
 }).sort((a,b)=>(a.day+a.start).localeCompare(b.day+b.start))
}
