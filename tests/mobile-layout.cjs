const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert')
;(async()=>{
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true})
try{
for(const width of [375,390,430]){
 const p=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const stage=Number(process.argv[2]||10)
 const fixtures={home:{stage,admin:true,items:[],apps:[],name:'Owner',profiles:[],prefs:{},shopping:true},notifications:{alerts:[],available:true},briefing:{tasks:[],events:[],birthdays:[],shopping:1},calendar:[],activity:[],memories:{photos:[]},chores:{rows:[],names:['Owner']},inventory:{rows:[]},admin:{values:{}}}
 await p.route('**/*',async route=>{
 const u=new URL(route.request().url())
 if(u.host!=='fixture.invalid')return route.abort()
 if(u.pathname.startsWith('/api/'))return route.fulfill({json:fixtures[u.pathname.slice(5)]||{}})
 const file=__dirname+'/out/'+(u.pathname==='/'?'index.html':u.pathname.slice(1))
 return fs.existsSync(file)?route.fulfill({path:file}):route.abort()
 })
 await p.goto('https://fixture.invalid/')
 p.setDefaultTimeout(4000)
 await p.locator('.hero').waitFor()
 async function check(label){
 const w=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth])
 assert(w[0]<=w[1],label+JSON.stringify(w))
 }
 await check('Home')
 assert.equal(await p.locator('.phoneNav button').count(),4)
 await p.getByLabel('Notifications',{exact:true}).first().click()
 await p.getByText('Alerts on this device').waitFor()
 await p.getByLabel('Close',{exact:true}).first().click()
 for(const [k,n] of [['Chores',6],['Inventory',8],['Family',1],['Admin',1]]){
 if(stage<n)continue
 await p.locator('.phoneNav button').last().click()
 await p.locator('.phoneLinks button').filter({hasText:k}).first().click()
 await check(k)
 if(n>1){await p.locator('.records .primary').click();await check(k+' editor');await p.getByLabel('Close',{exact:true}).first().click()}
 }
 assert.deepEqual(errors,[])
 await p.close()
 console.log(width,'passed')
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
