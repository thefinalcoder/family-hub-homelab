import http from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import {resolve,extname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../portal/out/',import.meta.url))
const today=new Date().toISOString().slice(0,10)
const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10)
const now=new Date().toISOString()
const apps=['Photos','Files','Documents','Movies & TV','Recipes','Library','Private AI','Tools','Home Assistant'].map((name,i)=>({name,port:11000+i,admin:i>=6}))
const items=[
 {id:'fixture-note',kind:'announcement',title:'Welcome to the demonstration',detail:'All records in this preview are fictional. No household data is included.',author:'Demo',created:now,mine:true,version:'1'},
 {id:'fixture-grocery',kind:'grocery',title:'Apples',quantity:2,done:false,mine:true,version:'1'},
 {id:'fixture-grocery-2',kind:'grocery',title:'Tea',quantity:1,done:true,mine:true,version:'1'},
 {id:'fixture-member',kind:'person',title:'Sample member',detail:'Illustrative family record',day:'',mine:true,version:'1'}
]
const calendar=[{id:'fixture-event',kind:'event',title:'Community picnic',day:tomorrow,start:'11:00',end:'12:00',location:'Example park',editable:false}]
const fixtures={
 home:{stage:10,admin:true,items,apps,serviceBase:'https://services.example.invalid',name:'Demo',profiles:[],prefs:{favorites:['Photos','Files','Documents','Recipes']},shopping:true},
 calendar,
 notifications:{alerts:[{label:'Demo briefing ready',tab:'Home',at:now,seen:true}],available:false,ring:false},
 briefing:{day:today,events:[],tasks:['Water the sample plant'],birthdays:[],shopping:1},
 activity:[{id:'fixture-activity',author:'Demo',label:'Example household task created',kind:'chores',at:now,unread:false}],
 memories:{album:'demo-album',photos:[]},
 chores:{rows:[{id:'fixture-chore',rev:1,author:'Demo',mine:true,body:{title:'Water the sample plant',due:today,assignee:'Everyone',priority:'Normal',repeat:'weekly',done:false}}],names:['Demo'],me:'Demo',history:[]},
 inventory:{rows:[{id:'fixture-inventory',rev:1,author:'Demo',mine:true,body:{title:'Example appliance',room:'Demo room',category:'Appliance',manufacturer:'Fictional brand',notes:'Sample data only'}}],names:['Demo'],me:'Demo',history:[]},
 admin:{at:now,values:{'Mode':'Synthetic preview','Portal':'Example healthy','Database':'Example healthy','Local AI':'Not connected','Private services':'Not connected'}},
 cameras:[],
 'cameras/status':{state:'unconfigured'}
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'}
try{await stat(resolve(root,'index.html'))}catch{console.error('Build the portal first: cd portal && npm ci && npm run build');process.exit(1)}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const fail=(code,msg)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(msg)}
 try{
  const u=new URL(req.url,'http://127.0.0.1')
  if(req.method!=='GET'&&req.method!=='HEAD')return fail(403,'The public demonstration is read-only.')
  if(u.pathname.startsWith('/api/')){
   const key=u.pathname.slice(5)
   if(!Object.hasOwn(fixtures,key))return fail(404,'Not available in the demo.')
   res.writeHead(200,{'Content-Type':'application/json'})
   return res.end(JSON.stringify(fixtures[key]))
  }
  const requested=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname).slice(1)
  const file=resolve(root,requested)
  if(!file.startsWith(resolve(root)+sep))return fail(403,'Invalid path')
  const data=await readFile(file)
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'})
  res.end(req.method==='HEAD'?undefined:data)
 }catch{return fail(404,'Not found.')}
}).listen(4173,'127.0.0.1',()=>console.log('Mishriki Cloud synthetic preview: http://127.0.0.1:4173'))

