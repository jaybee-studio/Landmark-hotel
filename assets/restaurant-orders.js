/* Direct QR menu orders. Public links are local demonstration only; protected table links use the dedicated Worker. */
(function(root){
'use strict';
const endpoint='https://landmark-restaurant-service.jaybee-studio.workers.dev/api/service';
const key='landmark-direct-orders-demo-v1', authKey='landmark-pos-session-v1';
const errors={UNAUTHORIZED:'Холболтын эрх буруу байна. Ширээний QR эсвэл кассын эрхээ шалгана уу.',ORDER_LIMIT:'Одоогоор олон захиалга хүлээгдэж байна. Үйлчлэгчтэй холбогдоно уу.',CONFLICT:'Захиалгын төлөв өөрчлөгдсөн байна. Дахин шалгана уу.',INVALID:'Захиалгын мэдээлэл буруу байна.',NOT_FOUND:'Захиалга олдсонгүй.'};
const cleanId=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
function protectedLink(){return root.location.hash.startsWith('#key=')}
function token(){const match=/^#key=([0-9a-f]{32})$/.exec(root.location.hash);return match?.[1]||''}
function guestURL(t,tokens){return LandmarkMenu.url(t)+(tokens&&tokens[String(t)]?'#key='+tokens[String(t)]:'')}
function staffToken(){try{return root.sessionStorage.getItem(authKey)||''}catch{return ''}}
function setStaffToken(v){try{if(v)root.sessionStorage.setItem(authKey,v);else root.sessionStorage.removeItem(authKey)}catch{}}
function total(q){return q.reduce((n,x,i)=>n+x*LandmarkMenu.items[i][2],0)}
function validate(row){if(!row||!cleanId(row.id)||!LandmarkMenu.isTable(row.table)||!['pending','accepted','declined'].includes(row.status)||!Number.isFinite(row.createdAt)||!Number.isFinite(row.updatedAt))throw Error('Захиалгын мэдээлэл буруу.');let quantities=LandmarkMenu.normalizeQuantities(row.quantities);if(row.total!==total(quantities))throw Error('Захиалгын дүн тохирсонгүй.');return {...row,table:String(row.table),quantities}}
async function remote(payload,auth=''){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
 try{
  const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(payload),signal:ctrl.signal});
  let data;try{data=await res.json()}catch{throw Error('Серверийн хариу алдаатай байна. Дахин оролдоно уу.')}
  if(!res.ok)throw Error(errors[data.error]||'Сервер түр холбогдохгүй байна. Дахин оролдоно уу.');
  return data;
 }catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Error('Холболт тасалдлаа. Захиалгаа дахин илгээж шалгана уу.');throw e}finally{clearTimeout(timer)}
}
function localList(){try{let rows=JSON.parse(root.localStorage.getItem(key)||'[]');return Array.isArray(rows)?rows.flatMap(r=>{try{return [validate(r)]}catch{return []}}):[]}catch{return []}}
function localSave(rows){root.localStorage.setItem(key,JSON.stringify(rows));}
async function submit(table,id,quantities){let q=LandmarkMenu.normalizeQuantities(quantities);if(!LandmarkMenu.isTable(table)||!cleanId(id))throw Error('Ширээ эсвэл захиалгын мэдээлэл буруу.');
 const k=token();if(protectedLink()){if(!k)throw Error(errors.UNAUTHORIZED);let data=await remote({action:'guest-order',table:Number(table),tableToken:k,id,quantities:q});return validate(data.order)}
 let all=localList(),prior=all.find(r=>r.id===id);if(prior){if(prior.table!==String(table)||JSON.stringify(prior.quantities)!==JSON.stringify(q))throw Error('Захиалгын мэдээлэл өөрчлөгдсөн байна.');return prior}
 if(all.filter(r=>r.status==='pending').length>=100)throw Error('Демо дараалал дүүрсэн байна.');
 let now=Date.now(),row={id,table:String(table),quantities:q,total:total(q),status:'pending',createdAt:now,updatedAt:now};localSave([row,...all.filter(r=>r.status==='pending'||r.updatedAt>now-86400000)]);return row;
}
async function status(table,id){const k=token();if(protectedLink()){if(!k)throw Error(errors.UNAUTHORIZED);return validate((await remote({action:'guest-order-status',table:Number(table),tableToken:k,id})).order)}let row=localList().find(r=>r.id===id&&r.table===String(table));if(!row)throw Error('Захиалга олдсонгүй.');return row}
async function staffList(auth){if(auth)return (await remote({action:'staff-orders'},auth)).orders.map(validate);return localList()}
async function staffUpdate(id,state,auth){if(!cleanId(id)||!['accepted','declined'].includes(state))throw Error('Захиалгын төлөв буруу.');
 if(auth)return validate((await remote({action:'staff-order-update',id,status:state},auth)).order);
 const rows=localList(),row=rows.find(r=>r.id===id);if(!row)throw Error('Захиалга олдсонгүй.');if(row.status!=='pending'&&row.status!==state)throw Error('Захиалгын төлөв өөрчлөгдсөн байна.');row.status=state;row.updatedAt=Date.now();localSave(rows);return row;
}
async function staffTables(auth){const result=await remote({action:'staff-tables'},auth);if(!Array.isArray(result.tables)||result.tables.length!==12)throw Error('Ширээний мэдээлэл дутуу байна.');return Object.fromEntries(result.tables.map(t=>{if(!LandmarkMenu.isTable(t.table)||!(/^[a-f0-9]{32}$/.test(t.token)))throw Error('Ширээний эрх буруу байна.');return [String(t.table),t.token]}))}
root.LandmarkOrders=Object.freeze({key,token,protectedLink,guestURL,staffToken,setStaffToken,submit,status,staffList,staffUpdate,staffTables,total,validate});
})(globalThis);
