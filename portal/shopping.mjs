const {SHOP_ID:id,SHOP_TOKEN:token}=process.env
async function shop(path,method='GET',data){
 const r=await fetch((process.env.RECIPES_API_BASE||'http://recipes:9000')+'/api/households/shopping/'+path,{method,signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(!r.ok)throw Error('shopping '+r.status)
 return r.status===204?null:r.json()
}
import {createHash} from 'node:crypto'
const revision=i=>createHash('sha256').update(JSON.stringify(i)).digest('hex')
export async function groceries(){return (await shop('lists/'+id)).listItems.map(i=>({kind:'grocery',id:i.id,title:i.note||i.display||i.food?.name,done:i.checked,quantity:i.quantity,version:revision(i)}))}
export async function grocery(title,quantity=1){return shop('items','POST',{shoppingListId:id,note:title,quantity})}
export async function modify(key,action,data){
 if(!/^[a-f0-9-]{36}$/.test(key))throw Error()
 const item=(await shop('lists/'+id)).listItems.find(i=>i.id===key)
 if(!item)throw Error('unknown item')
 if(action==='edit'){
  if(revision(item)!==data.version)throw Error('conflict')
  return shop('items/'+key,'PUT',{...item,note:data.title,quantity:data.quantity,checked:data.done})
 }
 return shop('items/'+key,action==='toggle'?'PUT':'DELETE',action==='toggle'?{...item,checked:!item.checked}:undefined)
}
