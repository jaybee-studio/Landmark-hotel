import {PGlite} from '@electric-sql/pglite'
import {createServer} from 'node:http'
import {createServer as tls} from 'node:https'
import {readFileSync as read,mkdirSync,writeFileSync,existsSync,renameSync,readdirSync,unlinkSync} from 'node:fs'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {resolve} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
process.umask(0o077)
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const env=process.env, home=resolve(env.DATA_DIR||homedir()+'/.nomadia-desk'), port=Number(env.PORT||8787)
mkdirSync(home,{recursive:true,mode:0o700})
if(env.RESTORE && existsSync(home+'/pg'))throw Error('Restore requires a new DATA_DIR')
const db=new PGlite(home+'/pg',env.RESTORE?{loadDataDir:new Blob([read(env.RESTORE)])}:{})
await db.waitReady
if(env.RESTORE){
 await db.query('select count(*) from hotel.stays')
 await db.close()
 console.log('Сэргээсэн. RESTORE тохиргоог арилгаад серверийг асаана уу.')
 process.exit(0)
}
const token=()=>randomBytes(32).toString('hex'), hash=async(s,salt)=>promisify(scrypt)(s,salt,64,{N:32768,maxmem:67108864})
if(!(await db.query("select to_regclass('hotel.staff') as name")).rows[0].name){
 await db.exec('begin;'+read('init.sql','utf8')+read('schema.sql','utf8').replace('begin;','').replace(/commit;\s*$/,'')+
 'create table hotel.login(name text primary key,uid uuid unique references hotel.staff,salt text,secret bytea);commit;')
}
async function create(name,role,pw){
 if(!/^[a-z0-9._@-]{3,90}$/.test(name)||typeof pw!=='string'||pw.length<12||pw.length>150)throw Error('INVALID')
 const uid=crypto.randomUUID(),salt=token(),digest=await hash(pw,salt)
 await db.transaction(async tx=>{
 await tx.query('insert into hotel.staff values ($1,$2)',[uid,role])
 await tx.query('insert into hotel.login values($1,$2,$3,$4)',[name,uid,salt,digest])
 })
}
if(!(await db.query('select 1 from hotel.login limit 1')).rows.length){
 const pw=env.FIRST_PASSWORD||randomBytes(18).toString('base64url')
 await create('admin','manager',pw)
 if(!env.FIRST_PASSWORD)console.log('Анхны нууц үгээ хадгална уу. admin / '+pw)
}
const sessions=new Map(),limits=new Map()
setInterval(()=>{for(const map of [sessions,limits])for(const [k,v] of map)if(v.end<Date.now())map.delete(k)},60000).unref()
async function api(req,args){
 const {a,p={}}=args
 if(a==='request'&&env.GUEST_BOOKING==='1'){
 const ip='guest:'+req.socket.remoteAddress
 let l=limits.get(ip)
 if(!l||l.end<Date.now())limits.set(ip,l={n:0,end:Date.now()+600000})
 if(++l.n>8)throw Error('LIMIT')
 if(!p.consent||!['hotel','resort'].includes(p.site)||!p.guest?.trim()||!/^\+?[0-9]{6,15}$/.test(p.phone))throw Error('INVALID')
 const result=await db.query(`insert into hotel.requests(id,site,guest,phone,arrival,departure)
 select $1,$2,$3,$4,$5::date,$6::date where $5::date between (now() at time zone 'Asia/Ulaanbaatar')::date and (now() at time zone 'Asia/Ulaanbaatar')::date+1095
 and exists(select 1 from hotel.rooms r where site=$2 and enabled and not exists(select 1 from hotel.stays where room=r.id and state in ('booked','in') and arrival<$6::date and departure>$5::date))
 on conflict(id) do nothing returning id`,[p.request,p.site,p.guest.trim(),p.phone,p.arrival,p.departure])
 if(!result.rows.length)throw Error('DATES')
 return {ok:true}
 }
 if(a==='login'){
 const ip=req.socket.remoteAddress
 let l=limits.get(ip)
 if(!l||l.end<Date.now())limits.set(ip,l={n:0,end:Date.now()+60000})
 if(++l.n>12)throw Error('LIMIT')
 let user=(await db.query('select * from hotel.login where name=$1',[String(p.name).toLowerCase()])).rows[0]
 const digest=await hash(String(p.password),user?.salt||token())
 if(!user||!timingSafeEqual(digest,user.secret))throw Error('LOGIN')
 let key=token();sessions.set(key,{uid:user.uid,end:Date.now()+8*3600000});return {token:key}
 }
 const key=req.headers.authorization?.slice(7),session=sessions.get(key)
 if(!session||session.end<Date.now())throw Error('LOGIN')
 if(a==='logout'){sessions.delete(key);return {}}
 const {uid}=session
 if(a==='password'){
 const user=(await db.query('select * from hotel.login where uid=$1',[uid])).rows[0]
 if(!user||!timingSafeEqual(await hash(String(p.old),user.salt),user.secret))throw Error('WRONG')
 if(typeof p.password!=='string'||p.password.length<12||p.password.length>150)throw Error('INVALID')
 const salt=token()
 await db.query('update hotel.login set salt=$1,secret=$2 where uid=$3',[salt,await hash(p.password,salt),uid])
 for(const [k,v] of sessions)if(v.uid===uid&&k!==key)sessions.delete(k)
 return {}
 }
 if(['users','create','disable'].includes(a)){
 if(!(await db.query("select 1 from hotel.staff where uid=$1 and role='manager'",[uid])).rows.length)throw Error('NO_ACCESS')
 if(a==='create')await create(p.name,p.role,p.password)
 if(a==='disable'&&p.uid===uid)throw Error('NO_ACCESS')
 if(a==='disable'){
 await db.transaction(async tx=>{await tx.query('delete from hotel.login where uid=$1',[p.uid]);await tx.query('delete from hotel.staff where uid=$1',[p.uid])})
 for(let [k,v] of sessions)if(v.uid===p.uid)sessions.delete(k)
 }
 return (await db.query('select uid,name,role from hotel.login join hotel.staff using(uid)')).rows
 }
 return db.transaction(async tx=>{
 await tx.query("select set_config('app.uid',$1,true)",[uid])
 await tx.exec('set local role authenticated')
 return (await tx.query('select public.nomadia($1,$2) as result',[a,p])).rows[0].result
 })
}
const guestFiles=env.GUEST_BOOKING==='1'?{'/book':['live/book.html','text/html'],'/book.js':['live/book.js','text/javascript']}:{}
const files={...guestFiles,'/':['live/index.html','text/html'],'/app.js':['live/app.js','text/javascript'],'/style.css':['live/style.css','text/css']}
const secure=!!env.TLS_CERT,host=secure?(env.HOST||'127.0.0.1'):'127.0.0.1'
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
 const [file,type]=files[req.url];res.setHeader('Content-Type',type+'; charset=utf-8');return res.end(read(file))
 }
 if(req.method!=='POST'||req.url!=='/api'||req.headers['content-type']!=='application/json'||(!secure&&!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type','application/json')
 try{
 let str='';req.setEncoding('utf8')
 for await(const chunk of req){str+=chunk;if(str.length>8192)throw Error('INVALID')}
 res.end(JSON.stringify(await api(req,JSON.parse(str))))
 }catch(e){
 const code=/^(LOGIN|LIMIT|INVALID|NO_ACCESS|DATES|OCCUPIED|STALE|BALANCE|REFUND|DIRTY)$/.test(e.message)?e.message:e.code||'INVALID'
 res.writeHead(code==='LOGIN'?401:400);res.end(JSON.stringify({code}))
 }
}
async function backup(force=false){
 const file=home+'/backup-'+new Date().toISOString().slice(0,10)+'.tgz'
 if(!force&&existsSync(file))return
 const blob=await db.dumpDataDir('gzip')
 writeFileSync(file+'.tmp',Buffer.from(await blob.arrayBuffer()));renameSync(file+'.tmp',file)
 for(const name of readdirSync(home).filter(n=>/^backup-\d{4}-\d\d-\d\d\.tgz$/.test(n)).sort().slice(0,-14))unlinkSync(home+'/'+name)
}
const server=secure?tls({key:read(env.TLS_KEY),cert:read(env.TLS_CERT)},handler):createServer(handler)
await backup()
setInterval(()=>backup(true).catch(()=>console.error('Нөөцлөлт амжилтгүй')),3600000).unref()
server.listen(port,host,()=>console.log((secure?'https':'http')+'://'+host+':'+port))
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close(async()=>{await backup(true);await db.close();process.exit(0)}))
