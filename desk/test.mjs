import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
const db=new PGlite()
for(const f of ['init.sql','schema.sql'])await db.exec(readFileSync(f,'utf8'))
const id=crypto.randomUUID()
await db.exec("insert into hotel.staff values ('"+id+"','manager');set app.uid='"+id+"'; set role authenticated")
async function run(a,p={}){return (await db.query('select public.nomadia($1,$2) as data',[a,{request:crypto.randomUUID(),...p}])).rows[0].data}
await run('add',{site:'hotel',label:'201',rate:200000})

import assert from 'node:assert/strict'
const day=(await run('read')).day, plus=n=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const book={room:1,guest:"QA",phone:"99999999",arrival:day,departure:plus(2),rate:200000}
const results=await Promise.allSettled([run('book',book),run('book',book)])
assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
assert.equal(results.find(x=>x.status==='rejected').reason.code,'23P01')
const stay=(await run('read')).stays[0], data={id:stay.id,version:1}
await run('book',{...book,arrival:plus(2),departure:plus(3)})
await assert.rejects(run('change',{...data,arrival:day,departure:plus(3)}),{code:'23P01'})
await assert.rejects(run('checkin',data),/DIRTY/)
await run('ready',{room:1})
await run('checkin',data)
await assert.rejects(run('cancel',data),/STALE/)
data.version++
await assert.rejects(run('checkout',data),/BALANCE/)
await run('edit',{room:1,rate:400000,enabled:true})
let payment={...data,amount:400000,method:'bank',request:crypto.randomUUID()}
await run('pay',payment);await run('pay',payment)
assert.equal((await run('read')).payments.length,1)
await run('checkout',{...data,version:3})
assert.ok((await run('read')).rooms[0].dirty)
for(let role of ['cleaner','resort']){
 await db.exec("reset role;update hotel.staff set role='"+role+"'; set role authenticated")
 let snapshot=await run('read');assert.ok(!snapshot.stays.length&&!snapshot.payments.length)
 await assert.rejects(run('book',book),/NO_ACCESS/)
 await assert.rejects(run('add',{site:'hotel',label:'202',rate:1}),/NO_ACCESS/)
}
await db.exec('reset role;set role anon')
await assert.rejects(run('read'),{code:'42501'})
console.log('PASS');await db.close()
