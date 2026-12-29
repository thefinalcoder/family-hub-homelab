function clock(value){
 if(!value)return ''
 const m=value.trim().match(/^(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/i)
 if(!m)return ''
 let h=Number(m[1])
 if(m[3]){if(!h||h>12)return '';h=h%12+(/pm/i.test(m[3])?12:0)}
 return h>23||Number(m[2])>59?'':String(h).padStart(2,'0')+':'+(m[2]||'00')
}
export function simple(m,today){
 const what=m.toLowerCase()
 if(/^(what|show|list|when|who|read|do we|tell|which)\b/.test(what)){
 const kind=/birthday/.test(what)?'birthday':/shopping|grocer/.test(what)?'grocery':/board|notes?|announcement/.test(what)?'announcement':/calendar|events?|weekend|schedule/.test(what)?'event':null
 if(kind)return {kind,action:'list'}
 }
 const edit=m.match(/^(?:please )?(?:change|move|reschedule) (.+?) to (\d{1,2}(?::\d\d)?\s*(?:am|pm))$/i)
 if(edit&&clock(edit[2]))return {action:'edit',kind:'event',match:edit[1],start:clock(edit[2])}
 const ev=m.match(/^(?:please )?(?:schedule|add|create|plan) (?:an? (?:calendar )?event (?:called )?)?(.+?) (?:on |for )?(today|tomorrow|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d\d-\d\d)(?: (?:at |from )?(\d{1,2}(?::\d\d)?\s*(?:am|pm)?)(?: (?:to|until) (\d{1,2}(?::\d\d)?\s*(?:am|pm)?))?)?[.!]?$/i)
 if(!ev||/birthday|note|shopping/i.test(m))return null
 let day=ev[2].toLowerCase()
 if(!/^\d/.test(day)){
 const d=new Date(today+'T12:00Z')
 const n=['sun','mon','tue','wed','thu','fri','sat'].indexOf(day.replace('next ','').slice(0,3))
 const delta=day==='today'?0:day==='tomorrow'?1:((n+7-d.getUTCDay())%7||7)
 day=new Date(+d+delta*86400000).toISOString().slice(0,10)
 }
 if(ev[3]&&!clock(ev[3])||ev[4]&&!clock(ev[4]))return {action:'clarify'}
 return {action:'add',kind:'event',title:ev[1],day,start:clock(ev[3]),end:clock(ev[4])}
}
