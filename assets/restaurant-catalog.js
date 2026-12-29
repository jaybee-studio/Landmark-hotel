/* Shared menu and portable order-code protocol. No credentials or private data. */
(function(root){
  'use strict';
  const items=[
    ['☕','Американо',8500,'Уух зүйл'],
    ['🥤','Жүүс',9500,'Уух зүйл'],
    ['🍳','Өглөөний цай',25000,'Хоол'],
    ['🥩','Үхрийн стейк',58000,'Хоол'],
    ['🍝','Паста',32000,'Хоол'],
    ['🥗','Салат',18000,'Хоол'],
    ['🍲','Шөл',19000,'Хоол'],
    ['🍰','Амттан',16000,'Амттан']
  ].map(Object.freeze);
  const tables=[4,4,2,6,4,4,2,6,4,2,4,8].map((seats,i)=>Object.freeze({id:String(i+1),seats,area:i<8?'Үндсэн танхим':'Цонхны хэсэг'}));
  let base='https://jaybee-studio.github.io/Landmark-hotel/restaurant-menu.html';try{if(root.location?.href)base=new URL('restaurant-menu.html',root.location.href).toString()}catch{base='restaurant-menu.html'}
  const pad=(v,n)=>String(v).padStart(n,'0');
  function isTable(v){return tables.some(t=>t.id===String(v))}
  function normalizeQuantities(values){
    if(!Array.isArray(values)||values.length!==items.length||values.some(n=>!Number.isInteger(n)||n<0||n>20))throw Error('Бүтээгдэхүүний тоо буруу байна.');
    const total=values.reduce((a,b)=>a+b,0);
    if(total<1||total>60)throw Error('1–60 хүртэл бүтээгдэхүүн сонгоно уу.');
    return values.slice();
  }
  function check(s){let h=17;for(let c of s)h=(h*31+c.charCodeAt(0))%1296;return pad(h.toString(36).toUpperCase(),2)}
  function makeCode(table,quantities,nonce){
    if(!isTable(table))throw Error('Ширээний дугаар буруу байна.');
    const q=normalizeQuantities(quantities);
    if(nonce===undefined){const r=new Uint8Array(6);root.crypto.getRandomValues(r);nonce=Array.from(r,x=>pad(x.toString(16),2)).join('').toUpperCase()}
    if(!/^[0-9A-F]{12}$/.test(nonce))throw Error('Захиалгын дугаар буруу.');
    const body='LM1-'+pad(table,2)+'-'+nonce+'-'+q.map(x=>pad(x.toString(36).toUpperCase(),2)).join('');
    return body+'-'+check(body);
  }
  function parseCode(raw){
    const code=String(raw||'').trim().toUpperCase();
    const m=/^LM1-(\d{2})-([0-9A-F]{12})-([0-9A-Z]{16})-([0-9A-Z]{2})$/.exec(code);
    if(!m||check(code.slice(0,-3))!==m[4])throw Error('Захиалгын код буруу эсвэл дутуу байна.');
    const table=String(Number(m[1]));if(!isTable(table))throw Error('Ширээний дугаар буруу байна.');
    const quantities=normalizeQuantities(m[3].match(/../g).map(v=>parseInt(v,36)));
    return {code,table,nonce:m[2],quantities,total:quantities.reduce((n,q,i)=>n+q*items[i][2],0)};
  }
  const url=table=>{if(!isTable(table))throw Error('Ширээний дугаар буруу байна.');return base+'?table='+encodeURIComponent(table)};
  root.LandmarkMenu=Object.freeze({items:Object.freeze(items),tables:Object.freeze(tables),isTable,url,makeCode,parseCode,normalizeQuantities});
})(globalThis);
