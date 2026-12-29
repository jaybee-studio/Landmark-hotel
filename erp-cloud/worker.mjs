import {guestDocumentRoute,purgeExpiredGuestDocuments} from './guest-documents.mjs';
/* Standalone Landmark ERP staff API (staged; not bound to public demo or restaurant Worker).
 * Authentication: signed Cloudflare Access JWT, + an explicitly provisioned active user.
 * No default accounts/passwords/role headers. No cross-origin credentials. */
const enc=new TextEncoder(), dec=new TextDecoder();
const roles={
 manager:['dashboard','rooms','bookings','payments','housekeeping','inventory','staff','attendance','pos','finance','channels','accounts','ai'],
 reception:['dashboard','rooms','bookings','payments','attendance','channels'],
 housekeeping:['rooms','housekeeping','attendance'],
 restaurant:['dashboard','pos','attendance'],
 resort:['dashboard','rooms','bookings','payments','housekeeping','attendance','channels']
};
const branches=new Set(['hotel','restaurant','resort']);
class ApiError extends Error{constructor(code,message){super(message);this.code=code}}
const fail=(code,msg)=>{throw new ApiError(code,msg)};
const isText=(v,min=1,max=100)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const money=(v,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=1e12;
const uuid=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ulaanbaatar',year:'numeric',month:'2-digit',day:'2-digit'}).format();
const nights=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
const parseBase=s=>{if(!/^[a-zA-Z0-9_-]+$/.test(s))throw Error('bad encoding');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))};
let jwksCache=null;
async function fetchKeys(issuer,force=false){
 if(!force&&jwksCache?.issuer===issuer&&jwksCache.exp>Date.now())return jwksCache.keys;
 const r=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'error',headers:{Accept:'application/json'}});
 if(!r.ok)throw Error('keys unavailable');
 const result=await r.json();if(!Array.isArray(result.keys))throw Error('invalid keys');
 jwksCache={issuer,keys:result.keys,exp:Date.now()+300000};return result.keys;
}
export async function verifyAccess(request,env){
 const issuer=env.ACCESS_ISSUER,aud=env.ACCESS_AUD;
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')||!isText(aud,1,200))fail(503,'Access configuration required');
 const token=request.headers.get('Cf-Access-Jwt-Assertion');if(!token||token.length>16000)fail(401,'Access session required');
 try{
  const pieces=token.split('.');if(pieces.length!==3)throw Error();
  const hdr=JSON.parse(dec.decode(parseBase(pieces[0]))),payload=JSON.parse(dec.decode(parseBase(pieces[1])));const now=Math.floor(Date.now()/1000);
  if(hdr.alg!=='RS256'||!isText(hdr.kid,1,200)||payload.iss!==issuer||!Array.isArray(payload.aud)||!payload.aud.includes(aud)||!Number.isInteger(payload.exp)||payload.exp<=now||(payload.nbf!==undefined&&(!Number.isInteger(payload.nbf)||payload.nbf>now))||!isText(payload.sub,1,200)||!isText(payload.email,3,254))throw Error();
  let keys=await fetchKeys(issuer);let jwk=keys.find(x=>x.kid===hdr.kid&&x.kty==='RSA'&&x.alg==='RS256'&&x.use==='sig');if(!jwk){keys=await fetchKeys(issuer,true);jwk=keys.find(x=>x.kid===hdr.kid&&x.kty==='RSA'&&x.alg==='RS256'&&x.use==='sig')}
  if(!jwk)throw Error();
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,parseBase(pieces[2]),enc.encode(pieces[0]+'.'+pieces[1])))throw Error();
  return {sub:payload.sub,email:payload.email.toLowerCase()};
 }catch(e){fail(401,'Invalid Access session')}
}
const all=async(db,sql,...a)=>(await db.prepare(sql).bind(...a).all()).results;
const one=(db,sql,...a)=>db.prepare(sql).bind(...a).first();
const run=(db,sql,...a)=>db.prepare(sql).bind(...a).run();
const statement=(db,sql,...a)=>db.prepare(sql).bind(...a);
const actor=async(request,env)=>{
 const ident=await verifyAccess(request,env);
 const p=await one(env.DB,'SELECT id,role,branch_id,email FROM erp_users WHERE access_subject=? AND email=? COLLATE NOCASE AND active=1',ident.sub,ident.email);
 if(!p||!roles[p.role])fail(403,'Staff account not authorized');return p;
};
export function scope(p,module,branch){
 if(!roles[p.role]?.includes(module))fail(403,'Module denied');
 if(!branches.has(branch))fail(400,'Valid branch required');
 if(p.role!=='manager'&&p.branch_id!==branch)fail(403,'Branch denied');
 if(['rooms','bookings','payments','housekeeping','channels'].includes(module)&&branch==='restaurant')fail(400,'Hotel/resort branch only');
 if(module==='pos'&&branch!=='restaurant')fail(400,'Restaurant branch only');
 return branch;
}
const ids=(d,...keys)=>{for(const k of keys)if(!uuid(d[k]))fail(400,'Invalid identifier')};
const name=(d,k,min=1,max=100)=>{if(!isText(d[k],min,max))fail(400,'Invalid text field');return d[k].trim()};
const amount=(d,k,min=0)=>{if(!money(d[k],min))fail(400,'Invalid amount');return d[k]};
const dates=d=>{if(!validDate(d.arrival)||!validDate(d.departure)||nights(d.arrival,d.departure)<1||nights(d.arrival,d.departure)>365)fail(400,'Invalid dates')};
const changed=r=>{if(r.meta?.changes!==1)fail(409,'Record absent or changed')};
const audit=(db,p,b,operation,id)=>statement(db,'INSERT INTO erp_audit(id,actor_id,branch_id,operation,entity_id) VALUES(?,?,?,?,?)',crypto.randomUUID(),p.id,b,operation,id);
const getOne=async(db,table,id,b)=>{ // table only from fixed server-side callers
 const x=await one(db,'SELECT * FROM '+table+' WHERE id=? AND branch_id=?',id,b);if(!x)fail(404,'Record not found');return x;
};
const posRead={
 menu:'SELECT id,name,category,price,active FROM erp_pos_menu WHERE branch_id=? ORDER BY category,name LIMIT 500',
 tables:'SELECT id,number,seats FROM erp_pos_tables WHERE branch_id=? ORDER BY number LIMIT 500',
 shifts:'SELECT id,cashier_id,opening,counted,opened_at,closed_at FROM erp_pos_shifts WHERE branch_id=? ORDER BY opened_at DESC LIMIT 500',
 lines:'SELECT id,order_id,menu_id,name_snapshot,quantity,unit_price,status FROM erp_pos_lines WHERE branch_id=? LIMIT 500',
 settlements:'SELECT id,order_id,shift_id,method,amount,tender,created_at FROM erp_pos_payments WHERE branch_id=? ORDER BY created_at DESC LIMIT 500'
};
const listSql={
 rooms:'SELECT id,number,unit_type,floor,daily_rate,active FROM erp_units WHERE branch_id=? ORDER BY number LIMIT 500',
 bookings:'SELECT id,unit_id,guest_name,guest_phone,arrival,departure,status,total,nightly_rate,version FROM erp_bookings WHERE branch_id=? ORDER BY arrival DESC LIMIT 500',
 payments:'SELECT id,booking_id,amount,method,created_at,created_by FROM erp_payments WHERE branch_id=? ORDER BY created_at DESC LIMIT 500',
 housekeeping:'SELECT id,unit_id,status,created_at,verified_at FROM erp_housekeeping WHERE branch_id=? ORDER BY created_at DESC LIMIT 500',
 inventory:'SELECT id,sku,name,unit,quantity,min_quantity FROM erp_stock WHERE branch_id=? ORDER BY sku LIMIT 500',
 staff:'SELECT id,display_name,job_title,base_salary,active FROM erp_staff WHERE branch_id=? ORDER BY display_name LIMIT 500',
 accounts:'SELECT id,email,role,branch_id,active FROM erp_users WHERE branch_id=? ORDER BY role LIMIT 500',
 channels:'SELECT id,unit_id,source,reference,arrival,departure FROM erp_calendar_blocks WHERE branch_id=? ORDER BY arrival LIMIT 500',
 pos:'SELECT id,table_id,status,created_at FROM erp_pos_orders WHERE branch_id=? ORDER BY created_at DESC LIMIT 500',
 finance:'SELECT id,description,kind,amount,created_at FROM erp_finance WHERE branch_id=? ORDER BY created_at DESC LIMIT 500'
};
async function read(db,p,branch,module){
 if(typeof module!=='string')fail(400,'Module required');
 if(module.startsWith('pos:')){scope(p,'pos',branch);const view=module.slice(4);if(!posRead[view])fail(400,'Unknown POS view');return all(db,posRead[view],branch)}
 scope(p,module,branch);
 if(module==='attendance'){
  return p.role==='manager'?all(db,'SELECT id,staff_id,kind,created_at,distance_m,accuracy_m FROM erp_attendance WHERE branch_id=? ORDER BY created_at DESC LIMIT 500',branch):all(db,'SELECT id,kind,created_at,distance_m,accuracy_m FROM erp_attendance WHERE branch_id=? AND actor_id=? ORDER BY created_at DESC LIMIT 100',branch,p.id);
 }
 if(module==='dashboard'||module==='ai'){
  const data={};
  if(p.role==='manager'||p.role==='reception'||p.role==='resort'){
   data.rooms=branch==='restaurant'?0:(await one(db,'SELECT COUNT(*) n FROM erp_units WHERE branch_id=? AND active=1',branch)).n;
   data.occupied=branch==='restaurant'?0:(await one(db,"SELECT COUNT(*) n FROM erp_bookings WHERE branch_id=? AND status='occupied'",branch)).n;
  }
  if(p.role==='manager'||p.role==='restaurant'){
   data.open_orders=branch==='restaurant'?(await one(db,"SELECT COUNT(*) n FROM erp_pos_orders WHERE branch_id=? AND status='open'",branch)).n:0;
  }
  if(p.role==='manager'){
   data.income=(await one(db,"SELECT coalesce(sum(amount),0) n FROM (SELECT amount FROM erp_payments WHERE branch_id=? UNION ALL SELECT amount FROM erp_pos_payments WHERE branch_id=? UNION ALL SELECT amount FROM erp_finance WHERE branch_id=? AND kind='income')",branch,branch,branch)).n;
   data.expense=(await one(db,"SELECT coalesce(sum(amount),0) n FROM erp_finance WHERE branch_id=? AND kind='expense'",branch)).n;
  }
  return data;
 }
 return all(db,listSql[module],branch);
}
async function write(db,p,b,d){
 const a=d.action; const act=(module)=>scope(p,module,b);
 let id=d.id;if(!id)id=crypto.randomUUID();if(!uuid(id))fail(400,'Invalid identifier');
 if(a==='booking-create'){
  act('bookings');ids(d,'unit_id');dates(d);
  if(d.arrival<day())fail(400,'Past arrival not permitted');
  const u=await getOne(db,'erp_units',d.unit_id,b);if(!u.active)fail(409,'Room not active');
  const rate=u.daily_rate, total=rate*nights(d.arrival,d.departure);
  if(!money(total))fail(400,'Invalid total');
  const state=d.walkin===true?'occupied':'reserved';if(state==='occupied'&&d.arrival!==day())fail(400,'Walk-in must arrive today');
  const phone=d.phone===undefined||d.phone===''?null:name(d,'phone',1,40);
  await db.batch([statement(db,'INSERT INTO erp_bookings(id,branch_id,unit_id,guest_name,guest_phone,arrival,departure,status,total,nightly_rate,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,b,u.id,name(d,'guest_name'),phone,d.arrival,d.departure,state,total,rate,p.id),audit(db,p,b,a,id)]);
 }else if(['booking-checkin','booking-checkout','booking-cancel','booking-extend','booking-move'].includes(a)){
  act('bookings');ids(d,'id');if(!Number.isSafeInteger(d.version)||d.version<1)fail(400,'Version required');
  const o=await getOne(db,'erp_bookings',id,b);if(o.version!==d.version)fail(409,'Record changed');
  let sql,params;
  if(a==='booking-checkin'){if(o.status!=='reserved'||o.arrival>day()||o.departure<=day())fail(409,'Cannot check in');sql="UPDATE erp_bookings SET status='occupied',version=version+1 WHERE id=? AND branch_id=? AND version=?";params=[id,b,o.version]}
  if(a==='booking-checkout'){if(o.status!=='occupied')fail(409,'Cannot check out');sql="UPDATE erp_bookings SET status='completed',version=version+1 WHERE id=? AND branch_id=? AND version=?";params=[id,b,o.version]}
  if(a==='booking-cancel'){if(o.status!=='reserved')fail(409,'Cannot cancel');sql="UPDATE erp_bookings SET status='cancelled',version=version+1 WHERE id=? AND branch_id=? AND version=?";params=[id,b,o.version]}
  if(a==='booking-extend'){dates({arrival:o.arrival,departure:d.departure});if(!['reserved','occupied'].includes(o.status)||d.departure<=day())fail(409,'Invalid extension');const total=o.total+nights(o.departure,d.departure)*o.nightly_rate;if(!money(total))fail(400,'Invalid total');sql='UPDATE erp_bookings SET departure=?,total=?,version=version+1 WHERE id=? AND branch_id=? AND version=?';params=[d.departure,total,id,b,o.version]}
  if(a==='booking-move'){ids(d,'unit_id');const u=await getOne(db,'erp_units',d.unit_id,b);if(!u.active||u.id===o.unit_id||!['reserved','occupied'].includes(o.status))fail(409,'Cannot move room');sql='UPDATE erp_bookings SET unit_id=?,version=version+1 WHERE id=? AND branch_id=? AND version=?';params=[u.id,id,b,o.version]}
  const result=await db.batch([statement(db,sql,...params),statement(db,'INSERT INTO erp_audit(id,actor_id,branch_id,operation,entity_id) SELECT ?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,b,a,id)]);changed(result[0]);
 }else if(a==='booking-payment'){
  act('payments');ids(d,'booking_id');const method=d.method;if(!['cash','card','bank'].includes(method))fail(400,'Invalid method');
  await db.batch([statement(db,'INSERT INTO erp_payments(id,booking_id,branch_id,amount,method,created_by) VALUES(?,?,?,?,?,?)',id,d.booking_id,b,amount(d,'amount',1),method,p.id),audit(db,p,b,a,id)]);
 }else if(a==='stock-create'){
  act('inventory');await db.batch([statement(db,'INSERT INTO erp_stock(id,branch_id,sku,name,unit,quantity,min_quantity) VALUES(?,?,?,?,?,?,?)',id,b,name(d,'sku'),name(d,'name'),name(d,'unit',1,15),amount(d,'quantity'),amount(d,'min_quantity')),audit(db,p,b,a,id)]);
 }else if(a==='stock-move'){
  act('inventory');ids(d,'stock_id');if(!Number.isSafeInteger(d.delta)||d.delta===0||Math.abs(d.delta)>1e9)fail(400,'Invalid movement');await db.batch([statement(db,'INSERT INTO erp_stock_moves(id,stock_id,branch_id,delta,reason,created_by) VALUES(?,?,?,?,?,?)',id,d.stock_id,b,d.delta,name(d,'reason'),p.id),audit(db,p,b,a,id)]);
 }else if(a==='finance-record'){
  act('finance');if(!['income','expense'].includes(d.kind))fail(400,'Invalid kind');await db.batch([statement(db,'INSERT INTO erp_finance(id,branch_id,description,kind,amount,created_by) VALUES(?,?,?,?,?,?)',id,b,name(d,'description',1,250),d.kind,amount(d,'amount',1),p.id),audit(db,p,b,a,id)]);
 }else if(a==='staff-create'){
  act('staff');await db.batch([statement(db,'INSERT INTO erp_staff(id,branch_id,display_name,job_title,base_salary) VALUES(?,?,?,?,?)',id,b,name(d,'display_name'),name(d,'job_title'),amount(d,'base_salary')),audit(db,p,b,a,id)]);
 }else if(a==='room-create'){
  if(p.role!=='manager')fail(403,'Manager only');act('rooms');if(d.floor!==null&&(!Number.isInteger(d.floor)||d.floor<0||d.floor>100))fail(400,'Invalid floor');await db.batch([statement(db,'INSERT INTO erp_units(id,branch_id,number,unit_type,floor,daily_rate) VALUES(?,?,?,?,?,?)',id,b,name(d,'number',1,20),name(d,'unit_type'),d.floor,amount(d,'daily_rate')),audit(db,p,b,a,id)]);
 }else if(a==='housekeeping-start'){
  act('housekeeping');ids(d,'id');const r=await db.batch([statement(db,"UPDATE erp_housekeeping SET status='working' WHERE id=? AND branch_id=? AND status='waiting'",id,b),statement(db,'INSERT INTO erp_audit(id,actor_id,branch_id,operation,entity_id) SELECT ?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,b,a,id)]);changed(r[0]);
 }else if(a==='housekeeping-verify'){
  act('housekeeping'); // File upload service must validate bytes/deduplicate and store privately before verification.
  fail(503,'Private photo upload service is not configured');
 }else if(a==='calendar-block'){
  act('channels');ids(d,'unit_id');dates(d);if(!['maintenance','booking','agoda','expedia','other'].includes(d.source))fail(400,'Invalid source');await db.batch([statement(db,'INSERT INTO erp_calendar_blocks(id,branch_id,unit_id,source,reference,arrival,departure,created_by) VALUES(?,?,?,?,?,?,?,?)',id,b,d.unit_id,d.source,name(d,'reference'),d.arrival,d.departure,p.id),audit(db,p,b,a,id)]);
 }else if(a==='pos-menu-create'){
  if(p.role!=='manager')fail(403,'Manager only');act('pos');await db.batch([statement(db,'INSERT INTO erp_pos_menu(id,branch_id,name,category,price) VALUES(?,?,?,?,?)',id,b,name(d,'name'),name(d,'category',1,50),amount(d,'price')),audit(db,p,b,a,id)]);
 }else if(a==='pos-table-create'){
  if(p.role!=='manager')fail(403,'Manager only');act('pos');if(!Number.isInteger(d.seats)||d.seats<1||d.seats>50)fail(400,'Invalid seats');await db.batch([statement(db,'INSERT INTO erp_pos_tables(id,branch_id,number,seats) VALUES(?,?,?,?)',id,b,name(d,'number',1,20),d.seats),audit(db,p,b,a,id)]);
 }else if(a==='pos-shift-open'){
  act('pos');await db.batch([statement(db,'INSERT INTO erp_pos_shifts(id,branch_id,cashier_id,opening) VALUES(?,?,?,?)',id,b,p.id,amount(d,'opening')),audit(db,p,b,a,id)]);
 }else if(a==='pos-order-create'){
  act('pos');if(d.table_id!==null&&!uuid(d.table_id))fail(400,'Invalid table');await db.batch([statement(db,'INSERT INTO erp_pos_orders(id,branch_id,table_id,created_by) VALUES(?,?,?,?)',id,b,d.table_id,p.id),audit(db,p,b,a,id)]);
 }else if(a==='pos-line-add'){
  act('pos');ids(d,'order_id','menu_id');if(!Number.isInteger(d.quantity)||d.quantity<1||d.quantity>100)fail(400,'Invalid quantity');const m=await getOne(db,'erp_pos_menu',d.menu_id,b);if(!m.active)fail(409,'Menu unavailable');await db.batch([statement(db,'INSERT INTO erp_pos_lines(id,order_id,branch_id,menu_id,name_snapshot,quantity,unit_price) VALUES(?,?,?,?,?,?,?)',id,d.order_id,b,m.id,m.name,d.quantity,m.price),audit(db,p,b,a,id)]);
 }else if(a==='pos-line-next'){
  act('pos');ids(d,'id');const next={draft:'sent',sent:'preparing',preparing:'ready',ready:'served'}[d.from];if(!next)fail(400,'Invalid state');let r=await db.batch([statement(db,'UPDATE erp_pos_lines SET status=? WHERE id=? AND branch_id=? AND status=?',next,id,b,d.from),statement(db,'INSERT INTO erp_audit(id,actor_id,branch_id,operation,entity_id) SELECT ?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,b,a,id)]);changed(r[0]);
 }else if(a==='pos-payment'){
  act('pos');ids(d,'order_id','shift_id');if(!['cash','card','bank'].includes(d.method))fail(400,'Invalid method');let sum=await one(db,'SELECT coalesce(sum(quantity*unit_price),0) n FROM erp_pos_lines WHERE order_id=? AND branch_id=?',d.order_id,b);const due=sum.n;if(!money(due,1))fail(409,'Empty order');const tender=d.method==='cash'?amount(d,'tender',due):due;
  await db.batch([statement(db,'INSERT INTO erp_pos_payments(id,order_id,branch_id,shift_id,method,amount,tender,created_by) VALUES(?,?,?,?,?,?,?,?)',id,d.order_id,b,d.shift_id,d.method,due,tender,p.id),audit(db,p,b,a,id)]);
 }else if(a==='pos-shift-close'){
  act('pos');ids(d,'id');const r=await db.batch([statement(db,'UPDATE erp_pos_shifts SET counted=?,closed_at=CURRENT_TIMESTAMP WHERE id=? AND branch_id=? AND cashier_id=? AND closed_at IS NULL',amount(d,'counted'),id,b,p.id),statement(db,'INSERT INTO erp_audit(id,actor_id,branch_id,operation,entity_id) SELECT ?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,b,a,id)]);changed(r[0]);
 }else if(a==='attendance-record'){
  act('attendance');fail(503,'Verified QR challenge and physical-site enrollment required');
 }else fail(404,'Action not supported');
 return {ok:true,id};
}
const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export default {async scheduled(_event,env){await purgeExpiredGuestDocuments(env)},async fetch(request,env){
 try{
  const url=new URL(request.url);
  if(!['/api/erp','/api/erp/guest-documents'].includes(url.pathname))return respond({error:'not found'},404);
  if(!env.DB)fail(503,'Database configuration required');
  // Same-origin only. Public demo never has access to this service.
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)fail(403,'Cross-origin mutation denied');
  const p=await actor(request,env);
  if(url.pathname==='/api/erp/guest-documents')return guestDocumentRoute(request,env,p);
  if(request.method==='GET'){
   if(url.searchParams.get('module')==='session')return respond({role:p.role,branch:p.branch_id,modules:roles[p.role]});
   return respond({result:await read(env.DB,p,url.searchParams.get('branch'),url.searchParams.get('module'))});
  }
  if(request.method!=='POST')return respond({error:'method not allowed'},405);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required');
  const raw=await request.text();if(raw.length>32000)fail(413,'Request too large');
  let d;try{d=JSON.parse(raw)}catch{fail(400,'Invalid JSON')}
  if(!d||typeof d!=='object'||Array.isArray(d))fail(400,'Invalid payload');
  return respond(await write(env.DB,p,d.branch,d),201);
 }catch(e){
  if(e instanceof ApiError)return respond({error:e.message},e.code);
  // Do not return SQL, guest details, credentials, or stack traces.
  return respond({error:'Operation rejected or temporarily unavailable'},409);
 }
}};
