import test from 'node:test'
import assert from 'node:assert/strict'
import {simple} from '../portal/intent.mjs'
import {validateGraph} from '../portal/profiles.mjs'
import {sessionStore} from '../portal/sessions.mjs'
import {randomBytes} from 'node:crypto'

test('recognizes lists, scheduling and edits without model inference', () => {
  assert.deepEqual(simple('Show the calendar', '2030-01-01'), {kind:'event',action:'list'})
  assert.deepEqual(simple('Schedule a picnic tomorrow at 3 pm to 4 pm', '2030-01-01'),
    {action:'add',kind:'event',title:'a picnic',day:'2030-01-02',start:'15:00',end:'16:00'})
  assert.equal(simple('Move picnic to 5 pm', '2030-01-01').start, '17:00')
})

test('accepts directed acyclic relationships and rejects cycles', () => {
  assert.doesNotThrow(() => validateGraph(new Map([['child',['parent']],['parent',[]]])))
  assert.throws(() => validateGraph(new Map([['a',['b']],['b',['a']]])), /invalid/)
})

test('session records are encrypted, restored and invalidated', async () => {
  const rows=new Map()
  const query=async (sql,a=[])=>{
    if(sql.startsWith('CREATE'))return []
    if(sql.startsWith('INSERT')){rows.set(a[0],{data:a[1],expires:a[2]});return []}
    if(sql.startsWith('SELECT')){const r=rows.get(a[0]);return r&&r.expires>a[1]?[r]:[]}
    if(sql.startsWith('DELETE')&&a.length===1){const r=rows.get(a[0]);rows.delete(a[0]);return r?[r]:[]}
    throw Error('Unexpected fixture query')
  }
  const sessions=await sessionStore(query,'https://fixture.invalid',async()=>null)
  const cookie=randomBytes(32).toString('base64url'),token='synthetic-refresh-token'
  await sessions.create(cookie,{uid:'fictional-id',name:'Demo'},token,60000)
  const [[key,record]]=rows
  assert.notEqual(key,cookie)
  assert.ok(!record.data.includes(Buffer.from(token)))
  assert.equal((await sessions.read(cookie)).name,'Demo')
  assert.equal((await sessions.drop(cookie)).token,token)
  assert.equal(await sessions.read(cookie),undefined)
})
