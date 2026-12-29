import {jwtVerify,createRemoteJWKSet} from 'jose'
import {readFile} from 'node:fs/promises'
let keys,previousIssuer
export async function familyGate(req,res,next){
 res.set('Cache-Control','private,no-store')
 try {
  const issuer=process.env.ACCESS_ISSUER, audience=process.env.ACCESS_AUDIENCE, origin=process.env.FAMILY_PUBLIC_URL
  if(!issuer||!audience||!origin||!issuer.startsWith('https://')||!origin.startsWith('https://'))return res.sendStatus(403)
  if(req.headers.host!==new URL(origin).host||req.headers['x-forwarded-proto']!=='https')return res.sendStatus(403)
  if(!keys||previousIssuer!==issuer){keys=createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs'));previousIssuer=issuer}
  const {payload}=await jwtVerify(req.headers['cf-access-jwt-assertion'],keys,{issuer,audience,algorithms:['RS256'],requiredClaims:['exp','sub','email']})
  const accounts=JSON.parse(await readFile('/config/family.json','utf8'))
  const email=payload.email.trim().toLowerCase()
  if(!Object.hasOwn(accounts,email)||!accounts[email])return res.sendStatus(403)
  req.member={uid:accounts[email],email}
 }catch{return res.sendStatus(403)}
 next()
}
