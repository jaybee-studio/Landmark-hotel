/* Demonstration-only service handoff. No network, PII, or payment activity. */
(function(root){
'use strict';
const key='landmark-service-v1', labels=Object.freeze({waiter:'Зөөгч дуудах',bill:'Тооцоо хүсэх'}), states=Object.freeze({pending:'Хүлээгдэж буй',acknowledged:'Хүлээн авсан',completed:'Шийдвэрлэсэн'});
function check(s){let h=29;for(const c of s)h=(h*31+c.charCodeAt(0))%1296;return h.toString(36).toUpperCase().padStart(2,'0')}
function code(table,kind,nonce){
 if(!LandmarkMenu.isTable(table)||!Object.hasOwn(labels,kind))throw Error('Хүсэлтийн төрөл эсвэл ширээ буруу.');
 if(nonce===undefined){const random=new Uint8Array(5);root.crypto.getRandomValues(random);nonce=Array.from(random,n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}
 if(!/^[0-9A-F]{10}$/.test(nonce))throw Error('Хүсэлтийн дугаар буруу.');
 const raw='LS1-'+String(table).padStart(2,'0')+'-'+(kind==='waiter'?'W':'B')+'-'+nonce;return raw+'-'+check(raw)
}
function parse(raw){const value=String(raw||'').trim().toUpperCase(),m=/^LS1-(\d{2})-([WB])-([0-9A-F]{10})-([0-9A-Z]{2})$/.exec(value);if(!m||check(value.slice(0,-3))!==m[4]||!LandmarkMenu.isTable(String(Number(m[1]))))throw Error('Хүсэлтийн код буруу эсвэл дутуу байна.');return {code:value,table:String(Number(m[1])),kind:m[2]==='W'?'waiter':'bill'}}
function list(){let raw;try{raw=JSON.parse(root.localStorage.getItem(key)||'[]')}catch{return []}if(!Array.isArray(raw))return [];return raw.filter(r=>{try{const p=parse(r.code);return p.table===r.table&&p.kind===r.kind&&Object.hasOwn(states,r.status)&&Number.isFinite(r.createdAt)&&Number.isFinite(r.updatedAt)}catch{return false}})}
function save(rows){try{root.localStorage.setItem(key,JSON.stringify(rows))}catch{throw Error('Хүсэлт хадгалагдсангүй. Браузерын хадгалалтыг шалгана уу.')}}
function put(raw){const p=parse(raw),rows=list(),prior=rows.find(r=>r.code===p.code);if(prior)return prior;const active=rows.find(r=>r.table===p.table&&r.kind===p.kind&&r.status!=='completed');if(active)return active;const now=Date.now(),r={...p,status:'pending',createdAt:now,updatedAt:now};if(rows.filter(x=>x.status!=='completed').length>=100)throw Error('Хүсэлтийн дараалал дүүрсэн байна.');save([r,...rows].slice(0,200));return r}
function request(table,kind){return put(code(table,kind))}
function update(raw,status){if(!['acknowledged','completed'].includes(status))throw Error('Хүсэлтийн төлөв буруу.');const p=parse(raw),rows=list(),r=rows.find(x=>x.code===p.code);if(!r)throw Error('Хүсэлт олдсонгүй.');if(r.status==='completed'||status==='acknowledged'&&r.status!=='pending')return r;r.status=status;r.updatedAt=Date.now();save(rows);return r}
function pending(table){return list().filter(r=>r.status!=='completed'&&(!table||r.table===String(table)))}
root.LandmarkService=Object.freeze({key,labels,states,code,parse,list,request,put,update,pending});
})(globalThis);
