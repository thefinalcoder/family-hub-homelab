import {randomUUID} from 'node:crypto'
export function validateGraph(tree){
 const done=new Set(),path=new Set()
 function visit(id){
 if(done.has(id))return
 if(path.has(id))throw Error('invalid')
 path.add(id)
 for(const p of tree.get(id)||[])if(p)visit(p)
 path.delete(id);done.add(id)
 }
 for(const id of tree.keys())visit(id)
}
export async function profile(db,p,d,album){
 const id=d.id||randomUUID()
 const body={second:d.second||'',partner:d.partner||'',birthday:d.birthday||'',photo:d.photo||''}
 if(body.birthday&&(!/^\d{4}-\d\d-\d\d$/.test(body.birthday)||!isFinite(Date.parse(body.birthday))||!new Date(body.birthday).toISOString().startsWith(body.birthday)))throw Error('invalid')
 if(body.photo&&!(await album()).some(a=>a.id===body.photo))throw Error('invalid')
 const client=await db.connect()
 try{
 await client.query('BEGIN')
 await client.query('lock table items in share row exclusive mode')
 const people=(await client.query("select i.id,day,body from items i left join profiles using(id) where kind='person'")).rows
 const graph=new Map(people.map(x=>[x.id,[x.day,x.body?.second]]))
 const refs=[d.day,body.second,body.partner].filter(Boolean)
 if(refs.some(x=>!graph.has(x)||x===id)||new Set(refs).size!==refs.length)throw Error('invalid')
 graph.set(id,[d.day,body.second])
 validateGraph(graph)
 if(d.id){
 const res=await client.query("update items set title=$1,detail=$2,day=$3 where kind='person' and id=$4 and (owner=$5 or $6) and xmin::text=$7",[d.title,d.detail||'',d.day||'',id,p.uid,p.admin,d.version])
 if(!res.rowCount)throw Error('conflict')
 }else await client.query("insert into items(id,owner,author,kind,title,detail,day) values($1,$2,$3,'person',$4,$5,$6)",[id,p.uid,p.name,d.title,d.detail||'',d.day||''])
 await client.query('insert into profiles values($1,$2) on conflict(id) do update set body=excluded.body',[id,body])
 await client.query('COMMIT')
 }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
}
