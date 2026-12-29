import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'

// The browser holds the decryption key. Database-only copies cannot be used
// as session cookies or to recover Keycloak refresh tokens.
export async function sessionStore(query,origin,refresh){
 const local=new Map(),pending=new Map()
 const digest=id=>createHash('sha256').update(origin+'\0'+id).digest('hex')
 const key=id=>Buffer.from(id,'base64url')
 const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{43}$/.test(id)
 const seal=(id,record)=>{
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(id),iv)
  cipher.setAAD(Buffer.from(origin))
  return Buffer.concat([iv,cipher.update(JSON.stringify(record)),cipher.final(),cipher.getAuthTag()])
 }
 function open(id,data){
  const cipher=createDecipheriv('aes-256-gcm',key(id),data.subarray(0,12))
  cipher.setAAD(Buffer.from(origin))
  cipher.setAuthTag(data.subarray(-16))
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(12,-16)),cipher.final()]).toString())
 }
 await query('CREATE TABLE IF NOT EXISTS portal_sessions (digest text primary key, data bytea not null, expires bigint not null)')
 async function drop(id){
  if(!valid(id))return
  const hash=digest(id)
  local.get(hash)?.stream?.stop()
  local.delete(hash)
  const [row]=await query('DELETE FROM portal_sessions WHERE digest=$1 RETURNING data',[hash])
  if(row)try{return open(id,row.data)}catch{return}
 }
 async function create(id,user,token,maxAge){
  if(!valid(id)||!token)throw Error('Invalid session')
  const until=Date.now()+maxAge
  await query('INSERT INTO portal_sessions VALUES($1,$2,$3)',[digest(id),seal(id,{...user,until,token,checked:Date.now()}),until])
 }
 async function restore(id,hash){
  const [row]=await query('SELECT data FROM portal_sessions WHERE digest=$1 AND expires>$2',[hash,Date.now()])
  if(!row)return
  let record
  try{record=open(id,row.data)}catch{await drop(id);return}
  if(record.until<=Date.now()){await drop(id);return}
  if(Date.now()-record.checked>=240000){
   const replacement=await refresh(record.token)
   if(!replacement){await drop(id);return}
   record.token=replacement
   record.checked=Date.now()
   const saved=await query('UPDATE portal_sessions SET data=$2 WHERE digest=$1 AND expires>$3 RETURNING digest',[hash,seal(id,record),Date.now()])
   if(!saved.length)return
  }
  if(!local.has(hash)){
   const {uid,name,until}=record
   local.set(hash,{uid,name,until})
  }
  return local.get(hash)
 }
 async function read(id){
  if(!valid(id))return
  const hash=digest(id)
  if(!pending.has(hash))pending.set(hash,restore(id,hash).finally(()=>pending.delete(hash)))
  return pending.get(hash)
 }
 async function cleanup(){
  const now=Date.now()
  for(const [hash,user] of local)if(user.until<=now){user.stream?.stop();local.delete(hash)}
  await query('DELETE FROM portal_sessions WHERE expires<=$1',[now])
 }
 return {create,read,drop,cleanup}
}
