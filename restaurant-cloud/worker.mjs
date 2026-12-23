// Only this dedicated service DB is bound; never an existing application DB.
// Guest food orders and service requests only; no payments or personal data.
const ORIGIN='https://jaybee-studio.github.io';
const validTable=t=>Number.isInteger(t)&&t>=1&&t<=12;
const validKind=k=>k==='waiter'||k==='bill';
const actionStatuses=['acknowledged','completed'];
const menuPrices=Object.freeze([8500,9500,25000,58000,32000,18000,19000,16000]);
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
const validQuantities=q=>Array.isArray(q)&&q.length===menuPrices.length&&q.every(x=>Number.isInteger(x)&&x>=0&&x<=20)&&q.reduce((a,b)=>a+b,0)>=1&&q.reduce((a,b)=>a+b,0)<=60;
const orderRow=r=>({id:r.id,table:String(r.table_no),quantities:JSON.parse(r.quantities),total:r.total,status:r.status,createdAt:r.created_at,updatedAt:r.updated_at});
async function orderAction(p,db,env,isStaff,now,allowed){
 if(p.action==='staff-orders'||p.action==='staff-order-update'){
  if(!isStaff)return reply({error:'UNAUTHORIZED'},401,allowed);
  if(p.action==='staff-order-update'){
   if(!validId(p.id)||!['accepted','declined'].includes(p.status))return reply({error:'INVALID'},400,allowed);
   await db.prepare("UPDATE guest_orders SET status=?,updated_at=? WHERE id=? AND status='pending'").bind(p.status,now,p.id).run();
   const order=await db.prepare('SELECT * FROM guest_orders WHERE id=?').bind(p.id).first();
   if(!order)return reply({error:'NOT_FOUND'},404,allowed);
   if(order.status!==p.status)return reply({error:'CONFLICT'},409,allowed);
   return reply({order:orderRow(order)},200,allowed);
  }
  const q=await db.prepare("SELECT * FROM guest_orders WHERE status='pending' OR updated_at>=? ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END,created_at ASC LIMIT 150").bind(now-86400000).all();
  return reply({orders:q.results.map(orderRow)},200,allowed);
 }
 if(!['guest-order','guest-order-status'].includes(p.action))return null;
 if(!validTable(p.table)||!equal(p.tableToken,await tableKey(env.TABLE_MASTER,p.table)))return reply({error:'UNAUTHORIZED'},401,allowed);
 if(!validId(p.id))return reply({error:'INVALID'},400,allowed);
 let order=await db.prepare('SELECT * FROM guest_orders WHERE id=? AND table_no=?').bind(p.id,p.table).first();
 if(p.action==='guest-order'){
  if(!validQuantities(p.quantities))return reply({error:'INVALID'},400,allowed);
  const q=JSON.stringify(p.quantities), total=p.quantities.reduce((n,x,i)=>n+x*menuPrices[i],0);
  if(!order){
   // Stable client ID for retries; cap simultaneous and recent requests per table.
   await db.prepare(`INSERT OR IGNORE INTO guest_orders(id,table_no,quantities,total,status,created_at,updated_at)
    SELECT ?,?,?,?,'pending',?,? WHERE
    (SELECT COUNT(*) FROM guest_orders WHERE table_no=? AND status='pending')<10 AND
    (SELECT COUNT(*) FROM guest_orders WHERE table_no=? AND created_at>=?)<20`).bind(p.id,p.table,q,total,now,now,p.table,p.table,now-3600000).run();
   order=await db.prepare('SELECT * FROM guest_orders WHERE id=? AND table_no=?').bind(p.id,p.table).first();
  }
  if(!order)return reply({error:'ORDER_LIMIT'},429,allowed);
  if(order.quantities!==q)return reply({error:'CONFLICT'},409,allowed);
 }
 if(!order)return reply({error:'NOT_FOUND'},404,allowed);
 return reply({order:orderRow(order)},200,allowed);
}
const encoder=new TextEncoder();
const MAX_BODY=2048;
const HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
const reply=(value,status=200,origin=ORIGIN)=>new Response(JSON.stringify(value),{status,headers:{...HEADERS,'Access-Control-Allow-Origin':origin}});
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0}
async function tableKey(master,t){
 const key=await crypto.subtle.importKey('raw',encoder.encode(master),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const hash=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('landmark-table-v1:'+t)));
 return Array.from(hash.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('')
}
const publicRow=r=>({id:r.id,table:String(r.table_no),kind:r.kind,status:r.status,createdAt:r.created_at,updatedAt:r.updated_at});
async function rows(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results.map(publicRow)}
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw new Error('BAD_REQUEST');
 if(Number(req.headers.get('Content-Length'))>MAX_BODY)throw new Error('BAD_REQUEST');
 const reader=req.body?.getReader();if(!reader)throw new Error('BAD_REQUEST');let bytes=0,parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BODY){await reader.cancel();throw new Error('BAD_REQUEST')}parts.push(value)}}finally{reader.releaseLock()}
 const data=new Uint8Array(bytes);let offset=0;for(const x of parts){data.set(x,offset);offset+=x.length}
 const p=JSON.parse(new TextDecoder().decode(data));if(!p||typeof p!=='object'||Array.isArray(p))throw new Error('BAD_REQUEST');return p
}
async function handler(req,env){
 const origin=req.headers.get('Origin'),url=new URL(req.url);
 const allowed=env.ALLOWED_ORIGIN||ORIGIN;
 if(origin&&origin!==allowed)return reply({error:'ORIGIN'},403,allowed);
 if(url.pathname!=='/api/service')return reply({error:'NOT_FOUND'},404,allowed);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'3600','Vary':'Origin'}});
 if(req.method!=='POST')return reply({error:'METHOD'},405,allowed);
 if(!env.DB||typeof env.POS_TOKEN!=='string'||env.POS_TOKEN.length<32||typeof env.TABLE_MASTER!=='string'||env.TABLE_MASTER.length<32)return reply({error:'NOT_CONFIGURED'},503,allowed);
 let p;try{p=await body(req)}catch{return reply({error:'INVALID'},400,allowed)}
 const db=env.DB,now=Date.now(),isStaff=equal(req.headers.get('Authorization'),'Bearer '+env.POS_TOKEN);
 try{
  const handled=await orderAction(p,db,env,isStaff,now,allowed);if(handled)return handled;
  if(p.action==='staff-list'||p.action==='staff-tables'||p.action==='staff-update'){
   if(!isStaff)return reply({error:'UNAUTHORIZED'},401,allowed);
   if(p.action==='staff-tables')return reply({tables:await Promise.all(Array.from({length:12},async(_,i)=>({table:String(i+1),token:await tableKey(env.TABLE_MASTER,i+1)})))},200,allowed);
   if(p.action==='staff-update'){
    if(typeof p.id!=='string'||!/^[a-f0-9-]{36}$/.test(p.id)||!actionStatuses.includes(p.status))return reply({error:'INVALID'},400,allowed);
    const q=await db.prepare("UPDATE service_requests SET status=?,updated_at=? WHERE id=? AND status<>'completed' AND (?='completed' OR status='pending')").bind(p.status,now,p.id,p.status).run();
    if(!q.meta.changes){const result=await db.prepare('SELECT id FROM service_requests WHERE id=?').bind(p.id).first();if(!result)return reply({error:'NOT_FOUND'},404,allowed)}
   }
   // Retention is capped in the response, not destructive; the admin can export separately.
   const queue=await rows(db,"SELECT * FROM service_requests WHERE status IN ('pending','acknowledged') OR (status='completed' AND updated_at>=?) ORDER BY updated_at DESC LIMIT 100",now-86400000);
   return reply({requests:queue},200,allowed)
  }
  if(!['guest-list','guest-request'].includes(p.action))return reply({error:'INVALID'},400,allowed);
  if(!validTable(p.table)||!equal(p.tableToken,await tableKey(env.TABLE_MASTER,p.table)))return reply({error:'UNAUTHORIZED'},401,allowed);
  if(p.action==='guest-request'){
   if(!validKind(p.kind))return reply({error:'INVALID'},400,allowed);
   // One active request per table/type, and a 30-second cooldown after completion.
   // Atomic constraint blocks duplicate active requests even during simultaneous taps.
   await db.prepare(`INSERT OR IGNORE INTO service_requests(id,table_no,kind,status,created_at,updated_at)
    SELECT ?,?,?,'pending',?,? WHERE NOT EXISTS
    (SELECT 1 FROM service_requests WHERE table_no=? AND kind=? AND (status<>'completed' OR updated_at>?))`).bind(crypto.randomUUID(),p.table,p.kind,now,now,p.table,p.kind,now-30000).run();
  }
  const queue=await rows(db,"SELECT * FROM service_requests WHERE table_no=? AND (status<>'completed' OR updated_at>=?) ORDER BY updated_at DESC LIMIT 12",p.table,now-30000);
  return reply({requests:queue},200,allowed);
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503,allowed)}
}
export default {fetch:handler};
