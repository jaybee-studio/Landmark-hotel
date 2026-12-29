/* Authenticated guest-document feature. Call only after verified Access JWT + active staff lookup. */
const te=new TextEncoder(),td=new TextDecoder(), MAX_IMAGE_BYTES=450000, MAX_REQUEST=625000, MAX_PER_BOOKING=12, MAX_ARCHIVE_DOCS=400;
const kinds=new Set(['mn-id','passport']),keys=['surname','givenName','patronymic','nationality','address','location'];
const get=(db,sql,...args)=>db.prepare(sql).bind(...args).first(),list=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results;
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s);
class DocError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new DocError(status,message)};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'}});
const encode=b=>{let s='';for(let i=0;i<b.length;i+=16384)s+=String.fromCharCode(...b.subarray(i,i+16384));return btoa(s)};
function decode(s,limit){
 if(typeof s!=='string'||s.length>Math.ceil(limit/3)*4||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))fail(400,'Invalid encoding');
 const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(b.length>limit||encode(b)!==s)fail(400,'Invalid encoding');return b;
}
function config(env){
 const ret=Number(env.GUEST_DOC_RETENTION_DAYS),version=env.GUEST_DOC_KEY_VERSION;
 if(env.GUEST_DOCS_ENABLED!=='1'||env.GUEST_DOC_PURGE_ENABLED!=='1'||!env.DB||!Number.isInteger(ret)||ret<1||ret>3650||!safeId(version)||typeof env.GUEST_DOC_AES_KEY!=='string'||env.GUEST_DOC_AES_KEY.length!==44)fail(503,'Guest document archive is not configured');
 let material;try{material=decode(env.GUEST_DOC_AES_KEY,32)}catch{fail(503,'Guest document archive is not configured')}
 if(material.length!==32)fail(503,'Guest document archive is not configured');
 return {ret,version,material};
}
function auth(p,branch){
 if(!p||!['manager','reception','resort'].includes(p.role)||!['hotel','resort'].includes(branch)||(p.role!=='manager'&&p.branch_id!==branch))fail(403,'Guest document access denied');
}
const aad=(doc)=>te.encode(JSON.stringify(['guest-doc-v1',doc.id,doc.booking_id,doc.branch_id,doc.kind,doc.key_version,doc.created_at,doc.expires_at]));
const audit=(db,p,branch,booking,id,op,now)=>stmt(db,'INSERT INTO erp_guest_doc_events(id,actor_id,branch_id,booking_id,document_id,operation,created_at) VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),p.id,branch,booking,id,op,now);
export async function encryptGuestPayload(config,doc,payload){
 const key=await crypto.subtle.importKey('raw',config.material,'AES-GCM',false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(doc)},key,te.encode(JSON.stringify(payload)));
 return {nonce:encode(iv),encrypted_payload:encode(new Uint8Array(data))};
}
export async function decryptGuestPayload(config,doc){
 if(doc.key_version!==config.version)fail(503,'Archive key unavailable');
 try{
  const key=await crypto.subtle.importKey('raw',config.material,'AES-GCM',false,['decrypt']);
  const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(doc.nonce,12),additionalData:aad(doc)},key,decode(doc.encrypted_payload,1100000));
  return JSON.parse(td.decode(payload));
 }catch{fail(409,'Archive integrity check failed')}
}
async function body(request){
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required');
 const contentLen=request.headers.get('Content-Length');if(contentLen&&Number(contentLen)>MAX_REQUEST)fail(413,'Document is too large');
 if(!request.body)fail(400,'Document is required');
 const reader=request.body.getReader();let length=0,chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_REQUEST){await reader.cancel();fail(413,'Document is too large')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(length);let offset=0;for(const v of chunks){bytes.set(v,offset);offset+=v.byteLength}
 try{const val=JSON.parse(td.decode(bytes));if(!val||typeof val!=='object'||Array.isArray(val))fail(400,'Invalid document request');return val}catch(e){if(e instanceof DocError)throw e;fail(400,'Invalid document request')}
}
export function validArchiveJpeg(bytes){
 if(bytes.length<100||bytes[0]!==255||bytes[1]!==216)return false;
 let i=2,scan=false,frame=false,scans=0;
 while(i<bytes.length){
  if(scan){
   let found=false;
   while(i<bytes.length){if(bytes[i]!==255){i++;continue}
    let j=i+1;while(bytes[j]===255)j++;
    const c=bytes[j];if(c===0||c>=0xd0&&c<=0xd7){i=j+1;continue}
    found=true;break;
   }if(!found)return false;scan=false;
  }
  if(bytes[i++]!==255)return false;while(bytes[i]===255)i++;
  const m=bytes[i++];
  if(m===0xd9)return i===bytes.length&&frame&&scans>0;
  if(m===0||m===0xd8||m===1||m>=0xd0&&m<=0xd7||i+1>=bytes.length)return false;
  const length=bytes[i]*256+bytes[i+1];if(length<2||i+length>bytes.length)return false;
  // Reject metadata segments/EXIF/IPTC/comments. JFIF and ICC color management are allowed.
  if((m>=0xe1&&m<=0xef&&m!==0xe2)||m===0xfe)return false;
  if(m===0xc0||m===0xc2){
   if(frame||length<11||bytes[i+2]!==8)return false;
   const h=bytes[i+3]*256+bytes[i+4],w=bytes[i+5]*256+bytes[i+6],n=bytes[i+7];
   if(w<100||h<100||w>2200||h>2200||![1,3].includes(n)||length!==8+3*n)return false;frame=true;
  }else if(m>=0xc0&&m<=0xcf&&![0xc4,0xc8,0xcc].includes(m))return false;
  if(m===0xda){if(!frame||length<6||++scans>20)return false;scan=true}
  i+=length;
 }
 return false;
}
function validatedPayload(d){
 if(!kinds.has(d.kind)||d.reviewed!==true||d.authorized!==true||!d.fields||typeof d.fields!=='object'||Array.isArray(d.fields))fail(400,'Review and authorized collection required');
 const fields={};
 for(const k of keys){
  const v=d.fields[k]??'';if(typeof v!=='string'||v.length>250||/[\u0000-\u001f\u007f]/.test(v))fail(400,'Invalid document field');fields[k]=v.trim();
 }
 if(!fields.surname||!fields.givenName)fail(400,'Reviewed surname and given name required');
 const images=d.imagesBase64;
 if(!Array.isArray(images)||images.length<1||images.length>2)fail(400,'One or two document images required');
 let total=0;
 for(const image of images){
  const bytes=decode(image,MAX_IMAGE_BYTES);total+=bytes.length;
  // Browser re-encodes to JPEG, strips EXIF. Only JPEG bytes accepted; do not serve arbitrary uploads.
  if(!validArchiveJpeg(bytes))fail(415,'Reviewed JPEG image required');
 }
 if(total>MAX_IMAGE_BYTES)fail(413,'Document is too large');
 return {fields,imagesBase64:images};
}
export async function guestDocumentRoute(request,env,p){
 try{
  const url=new URL(request.url);const branch=url.searchParams.get('branch'),booking=url.searchParams.get('booking_id'),id=url.searchParams.get('document_id');const db=env.DB,now=Math.floor(Date.now()/1000);
  auth(p,branch);
  const conf=config(env);
  if(request.method==='GET'&&url.searchParams.get('status')==='1'){
   await get(db,'SELECT id FROM erp_guest_documents LIMIT 1');await get(db,'SELECT id FROM erp_guest_doc_events LIMIT 1');
   return reply({enabled:true,retentionDays:conf.ret,maxImageBytes:MAX_IMAGE_BYTES,archiveCapacity:MAX_ARCHIVE_DOCS});
  }
  if(!safeId(booking))fail(400,'Valid booking required');
  if(!await get(db,'SELECT id FROM erp_bookings WHERE id=? AND branch_id=?',booking,branch))fail(404,'Booking not found');
  if(request.method==='GET'){
   if(id){
    if(!safeId(id))fail(400,'Invalid document ID');
    const doc=await get(db,'SELECT * FROM erp_guest_documents WHERE id=? AND booking_id=? AND branch_id=? AND expires_at>?',id,booking,branch,now);
    if(!doc)fail(404,'Document unavailable or expired');
    const payload=await decryptGuestPayload(conf,doc);
    await audit(db,p,branch,booking,id,'read',now).run();
    return reply({id,kind:doc.kind,expiresAt:doc.expires_at,...payload});
   }
   const result=await list(db,'SELECT id,kind,created_at,expires_at FROM erp_guest_documents WHERE booking_id=? AND branch_id=? AND expires_at>? ORDER BY created_at DESC LIMIT 100',booking,branch,now);
   await audit(db,p,branch,booking,null,'list',now).run();return reply({result});
  }
  if(request.method==='POST'){
   if(request.headers.get('Origin')!==url.origin)fail(403,'Cross-origin mutation denied');
   const d=await body(request),payload=validatedPayload(d),doc={id:crypto.randomUUID(),booking_id:booking,branch_id:branch,kind:d.kind,key_version:conf.version,created_at:now,expires_at:now+conf.ret*86400};
   const c=await encryptGuestPayload(conf,doc,payload);
   const res=await db.batch([stmt(db,'INSERT INTO erp_guest_documents(id,booking_id,branch_id,kind,key_version,created_at,expires_at,created_by,nonce,encrypted_payload) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM erp_guest_documents WHERE booking_id=? AND branch_id=? AND expires_at>?)<? AND (SELECT count(*) FROM erp_guest_documents)<?',doc.id,booking,branch,doc.kind,doc.key_version,doc.created_at,doc.expires_at,p.id,c.nonce,c.encrypted_payload,booking,branch,now,MAX_PER_BOOKING,MAX_ARCHIVE_DOCS),stmt(db,'INSERT INTO erp_guest_doc_events(id,actor_id,branch_id,booking_id,document_id,operation,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,branch,booking,doc.id,'archive',now)]);
   if(res[0].meta.changes!==1)fail(409,'Document archive limit reached');
   return reply({id:doc.id,expiresAt:doc.expires_at},201);
  }
  if(request.method==='DELETE'){
   if(request.headers.get('Origin')!==url.origin||p.role!=='manager')fail(403,'Manager deletion only');
   if(!safeId(id))fail(400,'Invalid document ID');
   const res=await db.batch([stmt(db,'DELETE FROM erp_guest_documents WHERE id=? AND booking_id=? AND branch_id=?',id,booking,branch),stmt(db,'INSERT INTO erp_guest_doc_events(id,actor_id,branch_id,booking_id,document_id,operation,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1',crypto.randomUUID(),p.id,branch,booking,id,'delete',now)]);
   if(res[0].meta.changes!==1)fail(404,'Document not found');
   return reply({ok:true});
  }
  fail(405,'Method not allowed');
 }catch(e){return e instanceof DocError?reply({error:e.message},e.status):reply({error:'Guest document operation unavailable'},503)}
}
// Install a daily cron only after retention policy is approved. Expired rows are unreadable even before purge.
export async function purgeExpiredGuestDocuments(env,now=Math.floor(Date.now()/1000)){
 // Allow physical purge even if intake disabled/key unavailable. Explicit schedule flag required.
 if(!env.DB||env.GUEST_DOC_PURGE_ENABLED!=='1')return;
 await env.DB.batch([stmt(env.DB,"INSERT INTO erp_guest_doc_events(id,actor_id,branch_id,booking_id,document_id,operation,created_at) SELECT lower(hex(randomblob(16))),NULL,branch_id,booking_id,id,'expire',? FROM erp_guest_documents WHERE expires_at<=?",now,now),stmt(env.DB,'DELETE FROM erp_guest_documents WHERE expires_at<=?',now)]);
}
