/* Landmark Hotel front desk — browser-only demo; no live financial or key-card integration. */
(() => {
'use strict';
const HOTEL=branches[0], OLD={page:bookingPage, room:roomAction, newBooking, checkout, state:getUnitState, overlap:otaOverlap};
const FD={view:'rooms',floor:'all',type:'all',state:'all',query:'',selected:null,reportStart:today(),reportEnd:today(),reportView:'summary',calendarStart:today(),calendarDays:7};
const states=['Бэлэн','Байрлаж буй','Захиалгатай','Цэвэрлэгээ','Засвартай','Гадаад календарь'];
const codes=['ready','occupied','reserved','dirty','blocked','external'];
const fdescs=['Сул, цэвэр','Зочин байрлаж байна','Өнөөдөр захиалгатай','Цэвэрлэгээ хүлээж буй','Ашиглахгүй','Гадаад захиалгын хаалт'];
const room=n=>unitlist.find(u=>u.branch===HOTEL&&u.name===String(n));
const rooms=()=>unitlist.filter(u=>u.branch===HOTEL);
const bookings=()=>db.bookings.filter(b=>b.branch===HOTEL);
const byId=i=>bookings().find(b=>b.id===i);
const permitted=()=>canManageBooking(HOTEL);
const reportReadable=()=>permitted()||demoRole==='accountant';
const financialPostingOpen=()=> (db.fdBusinessDate||today())===today()&&!(db.fdNightAudits||[]).some(x=>x.date===today());
const postingError=()=>{if(!financialPostingOpen())throw Error('Ажлын огноо нээлттэй биш. Өдрийн хаалт / дараагийн ажлын огноог шалгана уу.')};
const postingAllowed=()=>{if(!financialPostingOpen()){toast('Өдрийн хаалт / ажлын огноо түгжээтэй.');return false}return true};
const quote=s=>'&quot;'+esc(String(s))+'&quot;';
const clickable=(label,action,cls='')=>button(label,action,cls);
const nights=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000);
const block=n=>(db.fdBlocks||[]).find(b=>b.unit===n&&b.end>today());
const overlap=(unit,a,b,ignore)=>bookings().some(x=>active(x)&&x.id!==ignore&&x.unit===unit&&(x.state==='Байрлаж буй'&&a<=today()||x.start<b&&x.end>a))||otaOverlap(HOTEL,unit,a,b);
const current=n=>bookings().find(b=>b.unit===n&&b.state==='Байрлаж буй')||bookings().filter(b=>b.unit===n&&b.state==='Баталгаажсан'&&b.end>today()).sort((a,b)=>a.start.localeCompare(b.start))[0];
const payList=b=>Array.isArray(b.fdPayments)?b.fdPayments:[];
const paid=b=>b.state==='Гарсан'&&!Array.isArray(b.fdPayments)?Number(b.total):payList(b).reduce((sum,p)=>sum+p.amount,0);
const balance=b=>b.state==='Цуцалсан'?0:Math.max(0,Number(b.total)-paid(b));
const charges=b=>Array.isArray(b.fdCharges)?b.fdCharges:[];
const liveCharges=b=>charges(b).filter(x=>!x.voidAt);
const categoryTotal=(b,k)=>liveCharges(b).filter(x=>x.category===k).reduce((sum,x)=>sum+x.amount,0);
const extraTotal=b=>liveCharges(b).reduce((sum,x)=>sum+x.amount,0);
const discountTotal=b=>Number(b.fdDiscount?.amount||0);
const roomTotal=b=>Number(b.total)-extraTotal(b)+discountTotal(b);
const rate=b=>Number(b.fdRate)||Math.round(roomTotal(b)/Math.max(1,nights(b.start,b.end)));
const categoryNames={minibar:'Минибар',laundry:'Угаалга',restaurant:'Ресторан',service:'Нэмэлт үйлчилгээ'};
const minibarCatalog=[{id:'i2',name:'Ундны ус',price:3000,seed:18},{id:'fd-minibar-cola',name:'Хийжүүлсэн ундаа',price:5000,seed:24},{id:'fd-minibar-juice',name:'Жүүс',price:6000,seed:24},{id:'fd-minibar-snack',name:'Хөнгөн зууш',price:4500,seed:24}];
const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
const chargeAllowed=b=>b&&b.state==='Байрлаж буй'&&permitted()&&financialPostingOpen();
const actor=()=>roleProfiles[demoRole].user;
function stockFor(c){return db.stock.find(x=>x.id===c.id&&x.branch===HOTEL)}
function seedMinibar(){
 for(const c of minibarCatalog)if(!stockFor(c))db.stock.push({id:c.id,name:c.name,branch:HOTEL,qty:c.seed,min:5,unit:'ш',demo:true});
}
function addCharge(b,entry){
 b.fdCharges??=[]; b.fdCharges.push({...entry,roomAt:b.unit,guestAt:b.name}); b.total=Number(b.total)+entry.amount;
}
function breakdown(b,actions=false){
 const rows=[['Өрөөний төлбөр',money(roomTotal(b))],...Object.entries(categoryNames).map(([k,label])=>[label,money(categoryTotal(b,k))]),['Хөнгөлөлт','− '+money(discountTotal(b))],['Нийт төлбөр',money(b.total)]];
 const history=charges(b).slice().reverse();
 return '<h3>Тооцооны задаргаа</h3>'+table(['Төрөл','Дүн'],rows)+
 (history.length?'<h3>Нэмэлт үйлчилгээний гүйлгээ</h3>'+table(['Төрөл / нэр','Тоо × үнэ','Дүн','Төлөв'],history.map(x=>[esc(categoryNames[x.category])+'<br>'+esc(x.name)+(x.reference?'<br><small>'+esc(x.reference)+'</small>':''),x.qty+' × '+money(x.price),money(x.amount),x.voidAt?'Цуцалсан · '+esc(x.voidReason):'Бүртгэсэн'+(actions&&chargeAllowed(b)&&!x.posOrderId?' '+fdbtn('Буцаах','voidCharge',x.id,'danger'):'')])):'<p class="subtle">Нэмэлт үйлчилгээ бүртгэгдээгүй.</p>');
}
function charge(i,k){
 const b=byId(i);if(!chargeAllowed(b)||!Object.hasOwn(categoryNames,k))return;
 if(k==='minibar'){
  seedMinibar();let list=minibarCatalog.map(c=>c.name+' · '+money(c.price)+' · '+stockFor(c).qty+' ш');
  modal('Минибар · Өрөө '+b.unit,[field('item','Бараа (демо үнэ, үлдэгдэл)','select',list[0],list),field('qty','Хэрэглэсэн тоо','number',1)],f=>{
   if(!chargeAllowed(b))throw Error('Өрөө идэвхтэй байрлаж байх ёстой.');
   const c=minibarCatalog[list.indexOf(f.item)],q=Number(f.qty),st=c&&stockFor(c),amount=c&&c.price*q;
   if(!st||!Number.isSafeInteger(q)||q<1||q>st.qty||!validMoney(amount)||!validMoney(b.total+amount))throw Error('Бараа, тоо хэмжээ эсвэл агуулахын үлдэгдлийг шалгана уу.');
   st.qty-=q;addCharge(b,{id:id(),category:k,name:c.name,qty:q,price:c.price,amount,stockId:st.id,at:new Date().toISOString(),by:actor()});
   pmsEvent('Минибар '+c.name+' × '+q+' · '+money(amount),HOTEL,b.unit,b.id);commit('Минибар тооцоонд нэмэгдэж, үлдэгдлээс хасагдлаа.');
  });
 }else{
  const label=k==='restaurant'?'Гадаад баримтын дугаар': 'Баримт / тайлбар (заавал биш)';
  modal(categoryNames[k]+' · Өрөө '+b.unit,[field('name','Үйлчилгээний нэр'),field('qty','Тоо хэмжээ','number',1),field('price','Нэгж үнэ (₮)','number',0),field('reference',label)],f=>{
   const q=Number(f.qty),price=Number(f.price),amount=q*price,reference=f.reference.trim().slice(0,120);
   if(!chargeAllowed(b)||!f.name.trim()||!Number.isSafeInteger(q)||q<1||q>10000||!validMoney(price)||price<=0||!validMoney(amount)||!validMoney(b.total+amount))throw Error('Нэр, тоо хэмжээ, нэгж үнэ шалгана уу.');
   if(k==='restaurant'&&(!reference||bookings().some(x=>charges(x).some(c=>c.category==='restaurant'&&String(c.reference).toLowerCase()===reference.toLowerCase()))))throw Error('Рестораны баримтын дугаар шаардлагатай, давхардаж болохгүй.');
   addCharge(b,{id:id(),category:k,name:f.name.trim().slice(0,100),qty:q,price,amount,reference,at:new Date().toISOString(),by:actor()});
   pmsEvent(categoryNames[k]+' · '+money(amount),HOTEL,b.unit,b.id);commit('Үйлчилгээний дүн тооцоонд нэмэгдлээ.');
  });
  if(k!=='restaurant')$('f_reference').required=false;
 }
}
function voidCharge(cid){
 const b=bookings().find(b=>liveCharges(b).some(x=>x.id===cid)),c=b&&liveCharges(b).find(x=>x.id===cid);
 if(!chargeAllowed(b)||!c||c.posOrderId)return;
 modal('Гүйлгээ буцаах · '+c.name,[field('reason','Буцаах шалтгаан')],f=>{
  if(!chargeAllowed(b)||c.voidAt||!f.reason.trim()||b.total-c.amount<paid(b)||b.total-c.amount<0||
      (c.category!=='restaurant'&&roomTotal(b)+extraTotal(b)-categoryTotal(b,'restaurant')-c.amount<discountTotal(b))||
      (c.category==='restaurant'&&categoryTotal(b,'restaurant')-c.amount<payList(b).reduce((n,p)=>n+(p.restaurantAmount||0),0)))throw Error('Төлсөн дүн, хөнгөлөлт эсвэл шалтгааныг шалгана уу.');
  const st=c.stockId&&db.stock.find(x=>x.id===c.stockId&&x.branch===HOTEL);if(c.stockId&&!st)throw Error('Агуулахын бараа олдсонгүй.');
  if(st)st.qty+=c.qty;
  c.voidAt=new Date().toISOString();c.voidBy=actor();c.voidReason=f.reason.trim().slice(0,120);b.total-=c.amount;
  pmsEvent('Гүйлгээ буцаасан '+c.name+' · '+c.voidReason,HOTEL,b.unit,b.id);commit('Гүйлгээг буцаалаа.');
 });
}
function discount(i){
 const b=byId(i);if(!chargeAllowed(b))return;
 modal('Өрөөний хөнгөлөлт · '+b.unit,[field('amount','Хөнгөлөлтийн дүн (₮)','number',discountTotal(b)),field('reason','Шалтгаан')],f=>{
  const n=Number(f.amount),old=discountTotal(b),next=b.total+old-n;
  if(!chargeAllowed(b)||!f.reason.trim()||!validMoney(n)||n>roomTotal(b)+extraTotal(b)-categoryTotal(b,'restaurant')||next<paid(b)||next<0)throw Error('Төлсөн дүн, хөнгөлөлтийн хэмжээг шалгана уу.');
  b.fdDiscount={amount:n,reason:f.reason.trim().slice(0,120),by:actor(),at:new Date().toISOString()};b.total=next;
  pmsEvent('Хөнгөлөлт '+money(old)+' → '+money(n)+' · '+b.fdDiscount.reason,HOTEL,b.unit,b.id);commit('Хөнгөлөлт хадгалагдлаа.');
 });
}
function chargeRoomPOS(){
 const o=currentOrder(),allowed=()=>['manager','restaurant'].includes(demoRole)&&canBranch(branches[1])&&financialPostingOpen();
 if(!allowed()||!o||o.lines.some(l=>l.state==='draft'))return;
 if(!db.posShift){toast('Эхлээд кассын ээлж нээнэ үү.');return;}
 const due=posTotal(o)-(o.discount||0),eligible=()=>bookings().filter(x=>x.state==='Байрлаж буй').map(x=>x.unit);
 const available=eligible();if(!available.length){toast('Байрлаж буй зочин алга.');return;}
 modal('Рестораны тооцоог өрөөнд бичих · '+money(due),[field('unit','Зочны баталгаажуулсан өрөө','select',available[0],available),field('verify','Өрөөний дугаарыг давтан бичих')],f=>{
  const b=bookings().find(x=>x.unit===f.unit&&x.state==='Байрлаж буй');
  if(!allowed()||!b||f.verify.trim()!==f.unit||!db.posShift||o.status!=='open'||!db.posOrders.some(x=>x.id===o.id&&x.status==='open')||o.lines.some(l=>l.state==='draft')||!validMoney(due)||due===0||!validMoney(b.total+due)||bookings().some(x=>charges(x).some(c=>c.posOrderId===o.id)))throw Error('Өрөө, захиалга эсвэл ээлжийг дахин шалгана уу.');
  const next=JSON.parse(JSON.stringify(db)),nb=next.bookings.find(x=>x.id===b.id),no=next.posOrders.find(x=>x.id===o.id);
  addCharge(nb,{id:id(),category:'restaurant',name:'POS #'+o.no,reference:'POS-'+o.id,qty:1,price:due,amount:due,posOrderId:o.id,at:new Date().toISOString(),by:actor()});
  no.status='paid';no.payment={method:'Өрөөнд бичсэн',total:due,tender:0,change:0,at:new Date().toISOString(),shift:next.posShift.id,by:actor(),room:b.unit,bookingId:b.id};
  if(o.table!=='takeaway')next.posTableMeta[o.table]={...(next.posTableMeta[o.table]||{}),state:'cleaning',note:''};
  pmsEvent('Ресторан POS #'+o.no+' · '+money(due),HOTEL,b.unit,b.id,next);
  try{localStorage.setItem(key,JSON.stringify(next))}catch(e){throw Error('Хадгалж чадсангүй. Дахин оролдоно уу.')}
  db=next;render();toast('Өрөө '+b.unit+'-ийн тооцоонд бичигдлээ. Кассаар мөнгө аваагүй.');showReceipt(o.id);
 });
}

const stateBadge=s=>'<span class="fd-tag '+codes[states.indexOf(s)]+'">'+esc(s)+'</span>';
const fdbtn=(text,method,arg,style='')=>clickable(text,'FrontDesk.'+method+'('+quote(arg)+')',style);
const setView=v=>{FD.view=v;render()};
function commit(msg){changed(msg)}
function updateFilters(k,v){FD[k]=v;render()}
const qLabel=()=>FD.query.trim().toLowerCase();
const matches=(u,b)=>!qLabel()||[u?.name,u?.type,b?.name,b?.phone,b?.id].some(x=>String(x||'').toLowerCase().includes(qLabel()));
const results=()=>rooms().filter(u=>(FD.floor==='all'||String(u.floor)===FD.floor)&&(FD.type==='all'||u.type===FD.type)&&(FD.state==='all'||getUnitState(u)===FD.state)&&matches(u,current(u.name)));
function listFilter(){
 const opts=(values,selected)=>values.map(([v,l])=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(l)+'</option>').join('');
 return '<div class="fd-filter"><label>Давхар<select onchange="FrontDesk.filter(\'floor\',this.value)">'+opts([['all','Бүгд'],...['2','3','4'].map(x=>[x,x+'-р давхар'])],FD.floor)+'</select></label><label>Өрөөний төрөл<select onchange="FrontDesk.filter(\'type\',this.value)">'+opts([['all','Бүгд'],...roomtypes.map(x=>[x,x])],FD.type)+'</select></label><label>Төлөв<select onchange="FrontDesk.filter(\'state\',this.value)">'+opts([['all','Бүгд'],...states.map(x=>[x,x])],FD.state)+'</select></label><label>Хайлт<input id="fdSearch" value="'+esc(FD.query)+'" placeholder="Өрөө №, зочны нэр" onchange="FrontDesk.filter(\'query\',this.value)"></label><button type="button" class="btn" onclick="FrontDesk.reset()">Бүгд</button></div>';
}
const roomShort=t=>({ 'Standard Twin Room':'STD Twin','Standard Double Room':'STD Double','Economy Single Room':'ECO Single','Superior King Room':'SUP King','Superior Twin Room':'SUP Twin','Deluxe Twin Room':'DLX Twin','Deluxe King Room':'DLX King','Family Suite':'Family Suite','King Suite':'King Suite' }[t]||t.replace(' Room',''));
function card(u){
 const s=getUnitState(u), b=current(u.name), relevant=b&&(b.state==='Байрлаж буй'||b.start<=today()), detail=relevant?b.name:(s==='Засвартай'?block(u.name)?.reason||'Засвар':money(u.price));
 return '<button type="button" title="'+esc(u.name+' · '+u.type+' · '+s+' · '+detail)+'" aria-label="Өрөө '+esc(u.name)+' · '+esc(s)+'" class="fd-room '+codes[states.indexOf(s)]+'" onclick="FrontDesk.open('+quote(u.name)+')" oncontextmenu="event.preventDefault();FrontDesk.open('+quote(u.name)+')"><div><b>'+esc(u.name)+'</b><span class="fd-room-status" title="'+esc(s)+'" aria-label="'+esc(s)+'"></span></div><small title="'+esc(u.type)+'">'+esc(roomShort(u.type))+'</small><em>'+esc(detail)+'</em></button>';
}
function roomRack(){const u=results();return listFilter()+'<div class="fd-rack-toolbar"><span>'+u.length+' / '+rooms().length+' өрөө</span><span>Өрөөн дээр дарж ажиллана</span></div>'+[2,3,4].map(f=>{const group=u.filter(x=>x.floor===f), ready=group.filter(x=>getUnitState(x)==='Бэлэн').length;return group.length?'<section class="fd-floor"><div class="fd-floor-title"><b>'+f+'<small>-р давхар</small></b><span>'+ready+' бэлэн / '+group.length+'</span></div><div class="fd-room-grid">'+group.map(card).join('')+'</div></section>':''}).join('')+(u.length?'':'<div class="empty">Тохирох өрөө олдсонгүй.</div>')}
function shiftDay(d,n){const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)}
function calendarDays(){return Array.from({length:FD.calendarDays},(_,i)=>shiftDay(FD.calendarStart,i))}
function calendarSet(d){if(validOTADate(d)){FD.calendarStart=d;render()}}
function calendarMove(n){calendarSet(shiftDay(FD.calendarStart,n*FD.calendarDays))}
function calendarCell(u,d){
 const next=shiftDay(d,1);
 const b=bookings().find(x=>x.unit===u.name&&active(x)&&x.start<=d&&x.end>d)||bookings().find(x=>x.unit===u.name&&x.state==='Байрлаж буй'&&d===today());
 if(b)return {kind:b.state==='Байрлаж буй'?'occupied':'reserved',label:b.name,ref:b.id};
 if((db.fdBlocks||[]).some(x=>x.unit===u.name&&x.start<next&&x.end>d))return {kind:'blocked',label:'Засвар'};
 if(otaOverlap(HOTEL,u.name,d,next))return {kind:'external',label:'Гадаад захиалга'};
 if(d===today()&&getUnitState(u)==='Цэвэрлэгээ')return {kind:'dirty',label:'Цэвэрлэгээ'};
 return {kind:'available',label:d<today()?'—':'+'};
}
function calendarPage(){
 const days=calendarDays(),units=results(),occ=d=>rooms().filter(u=>['occupied','reserved','external'].includes(calendarCell(u,d).kind)).length;
 const row=u=>'<div class="fd-cal-row" role="row"><div class="fd-cal-room" role="rowheader"><button onclick="FrontDesk.open('+quote(u.name)+')"><b>'+esc(u.name)+'</b><span>'+esc(roomShort(u.type))+'</span></button></div>'+days.map(d=>{const c=calendarCell(u,d),title=u.name+' · '+d+' · '+(c.kind==='available'?(d<today()?'Өнгөрсөн өдөр':'Шинэ захиалга'):c.label),action=c.ref?'FrontDesk.guest('+quote(c.ref)+')':c.kind==='available'&&d>=today()?'FrontDesk.calendarBook('+quote(u.name+'|'+d)+')':'FrontDesk.open('+quote(u.name)+')';return '<div role="cell" class="fd-cal-cell '+(d===today()?'is-today':'')+'"><button type="button" class="fd-cal-book '+c.kind+'" title="'+esc(title)+'" aria-label="'+esc(title)+'" '+(c.kind==='available'&&d<today()?'disabled':'onclick="'+action+'"')+'>'+esc(c.label)+'</button></div>'}).join('')+'</div>';
 return listFilter()+'<div class="fd-calendar"><div class="fd-cal-tools"><div><b>Захиалгын календарь</b><small>Өрөө тус бүрээр · '+days[0]+' — '+days.at(-1)+'</small></div><div class="fd-cal-actions"><button class="btn" aria-label="Өмнөх хугацаа" onclick="FrontDesk.calendarMove(-1)">‹</button><input type="date" aria-label="Календарын эхлэх огноо" value="'+esc(FD.calendarStart)+'" onchange="FrontDesk.calendarSet(this.value)"><button class="btn" aria-label="Дараагийн хугацаа" onclick="FrontDesk.calendarMove(1)">›</button><button class="btn" onclick="FrontDesk.calendarSet('+quote(today())+')">Өнөөдөр</button><select aria-label="Харах хоног" onchange="FrontDesk.calendarSpan(this.value)"><option value="7" '+(FD.calendarDays===7?'selected':'')+'>7 хоног</option><option value="14" '+(FD.calendarDays===14?'selected':'')+'>14 хоног</option></select></div></div><p class="fd-cal-tip">Нүдэн дээр дарж захиалга харах буюу шинээр үүсгэнэ. Зөвхөн идэвхтэй захиалга ба хаалтыг харуулна. Өнгөрсөн огноонд шинэ захиалга үүсгэхгүй.</p><div class="fd-cal-scroll"><div class="fd-cal-grid" role="table" style="--fd-days:'+days.length+'"><div role="row" class="fd-cal-row fd-cal-head"><div role="columnheader" class="fd-cal-room">Өрөө / төрөл</div>'+days.map(d=>'<div role="columnheader" class="'+(d===today()?'is-today':'')+'"><b>'+esc(d.slice(5).replace('-','/'))+'</b><small>'+occ(d)+' / '+rooms().length+'</small>'+(d===today()?'<em>Өнөөдөр</em>':'')+'</div>').join('')+'</div>'+[2,3,4].map(f=>{const group=units.filter(u=>u.floor===f);return group.length?'<div class="fd-cal-floor">'+f+'-р давхар · '+group.length+' өрөө</div>'+group.map(row).join(''):''}).join('')+'</div></div></div>';
}
function ledgerRows(all){
 const bs=all.filter(b=>matches(room(b.unit),b));
 return table(['Өрөө','Зочин','Ирэх / гарах','Төлөв','Нийт дүн','Төлсөн','Үлдэгдэл','Үйлдэл'],bs.map(b=>[esc(b.unit),esc(b.name),esc(b.start)+'<br>'+esc(b.end),status(b.state),money(b.total),money(paid(b)),money(balance(b)),fdbtn('Зочны бүртгэл','guest',b.id)]));
}
function viewContent(){
 if(FD.view==='calendar')return calendarPage();
 if(FD.view==='list')return ledgerRows(bookings().filter(active).sort((a,b)=>(a.unit.localeCompare(b.unit,undefined,{numeric:true}))));
 if(FD.view==='ledger')return ledgerRows(bookings().slice().reverse());
 if(FD.view==='history')return pmsHistoryPanel(HOTEL);
 if(FD.view==='reports')return reportPage();
 if(FD.view==='night')return nightPage();
 return roomRack();
}
function frontPage(){
 const units=rooms(), bs=bookings(), arrivals=bs.filter(b=>b.state==='Баталгаажсан'&&b.start<=today()&&b.end>today()), departures=bs.filter(b=>b.state==='Байрлаж буй'&&b.end<=today()), used=units.filter(u=>getUnitState(u)==='Байрлаж буй').length, available=units.filter(u=>getUnitState(u)==='Бэлэн').length, proportion=units.length?Math.round(used*100/units.length):0;
 const totals=[['Өрөө ашиглалт',proportion+'%',used+' / '+units.length+' байрлаж буй','occupancy'],['Бэлэн',available,'Борлуулах боломжтой','available'],['Ирэх',arrivals.length,'Өнөөдөр болон хэтэрсэн','arrival'],['Гарах',departures.length,'Өнөөдөр болон хэтэрсэн','departure'],['Авлага',money(bs.filter(active).reduce((n,b)=>n+balance(b),0)),'Идэвхтэй захиалгууд','balance']];
 const nav=[['rooms','Өрөөнүүд'],['calendar','Календарь'],['list','Зочид'],['ledger','Тооцоо'],['reports','Тайлан'],['night','Night audit'],['history','Түүх']];
 return '<div class="front-desk"><div class="fd-workspace-head"><div><span class="fd-eyebrow">LANDMARK HOTEL · FRONT OFFICE</span><h1>Ресепшн</h1><p>'+today()+' · '+units.length+' өрөө · 9 төрөл</p></div><div class="fd-workspace-actions">'+clickable('Шууд зочин оруулах','FrontDesk.walkin()')+clickable('+ Захиалга','FrontDesk.booking()','primary')+'</div></div>'+
 '<div class="fd-kpis">'+totals.map(([l,v,h,k])=>'<div class="fd-kpi-'+k+'"><small>'+l+'</small><strong>'+v+'</strong><span>'+h+'</span>'+(k==='occupancy'?'<div class="fd-occupancy-track"><i style="width:'+proportion+'%"></i></div>':'')+'</div>').join('')+'</div>'+
 '<section class="fd-panel"><nav class="fd-tabs" aria-label="Ресепшний харагдац">'+nav.map(([v,l])=>'<button aria-pressed="'+(FD.view===v)+'" onclick="FrontDesk.view('+quote(v)+')">'+l+'</button>').join('')+'<button class="fd-export" onclick="FrontDesk.export()">↓ CSV</button></nav>'+
 ((['rooms','calendar'].includes(FD.view))?'<div class="fd-legend">'+states.map((s,i)=>'<button type="button" class="fd-tag '+codes[i]+(FD.state===s?' selected':'')+'" title="'+fdescs[i]+'" aria-pressed="'+(FD.state===s)+'" onclick="FrontDesk.filter(\'state\','+quote(FD.state===s?'all':s)+')">'+s+' <b>'+units.filter(u=>getUnitState(u)===s).length+'</b></button>').join('')+'</div>':!['history','reports','night'].includes(FD.view)?'<div class="fd-filter"><label>Зочин эсвэл өрөө хайх<input value="'+esc(FD.query)+'" onchange="FrontDesk.filter(\'query\',this.value)"></label></div>':'')+viewContent()+'</section>'+
 '<section class="fd-quick">'+[['Ирэх зочид',arrivals],['Гарах зочид',departures]].map(([l,x])=>'<div><b>'+l+' · '+x.length+'</b>'+(!x.length?'<small>Хүлээгдэж буй ажилгүй</small>':x.map(b=>'<button class="fd-mini" onclick="FrontDesk.guest('+quote(b.id)+')">'+esc(b.unit)+' · '+esc(b.name)+'</button>').join(''))+'</div>').join('')+'</section>'+
 '<p class="fd-sub">Демо · Бүртгэл энэ браузерт хадгалагдана. Тариф, төлбөр, картын эрхийг бодитоор олгохгүй.</p></div>';
}
function panel(title,body,wide=false){
 $('modal').classList?.toggle('fd-drawer',wide);
 $('modalTitle').textContent=title;$('fields').innerHTML=body;$('formError').textContent='';$('modal').hidden=false;
 const form=$('modalForm');form.onsubmit=e=>e.preventDefault();
 const submit=form.querySelector('button[type=submit]');if(submit)submit.hidden=true;
 if(wide){const d=$('modal').querySelector?.('.dialog');if(d)d.scrollTop=0;d?.querySelector('.dialoghead button')?.focus({preventScroll:true});}else $('fields').querySelector('button')?.focus();
}
const oldModal=modal;modal=function(...args){$('modal').classList?.remove('fd-drawer');const s=$('modalForm').querySelector('button[type=submit]');if(s)s.hidden=false;return oldModal(...args)};
function open(n){
 if(!permitted())return;const u=room(n);if(!u)return;
 const s=getUnitState(u),b=current(n),bl=block(n);
 if(b&&b.state==='Байрлаж буй')return guest(b.id);
 let html='<div class="fd-modal-meta">'+stateBadge(s)+'<h3>'+esc(u.type)+'</h3><p>'+money(u.price)+' / хоног · Демо тариф</p></div>';
 if(bl)html+='<p>Хаалт: '+esc(bl.reason)+' · '+esc(bl.start)+' – '+esc(bl.end)+'</p>'+fdbtn('Хаалт цуцлах','unblock',n,'primary');
 if(b)html+='<div class="fd-modal-summary"><b>'+esc(b.name)+'</b><small>'+esc(b.state)+' · '+esc(b.start)+' → '+esc(b.end)+'</small><strong>'+money(balance(b))+' үлдэгдэл</strong></div>'+fdbtn('Зочны бүртгэл / тооцоо','guest',b.id,'primary')+(chargeAllowed(b)?'<div class="fd-action-grid">'+fdbtn('+ Минибар','minibar',b.id)+fdbtn('+ Угаалга','laundry',b.id)+fdbtn('+ Ресторан','restaurantCharge',b.id)+fdbtn('+ Нэмэлт үйлчилгээ','service',b.id)+'</div>':'');
 if(s==='Бэлэн')html+='<div class="fd-action-grid">'+fdbtn('Шууд оруулах','walkin',n,'primary')+fdbtn('Захиалга үүсгэх','booking',n)+(!bl?fdbtn('Засварт хаах','block',n):'')+'</div>';
 else if(s==='Цэвэрлэгээ')html+='<p>Өрөө үйлчилгээний 9 зурагтай баталгаажуулалт хүлээгдэж байна.</p>';
 if(s==='Гадаад календарь')html+='<p>Гадаад захиалгын хаалттай өрөө. Давхардсан захиалга бүртгэхгүй.</p>';
 panel('Өрөө '+n,html);
}
function guest(i,tab='stay'){
 if(!permitted())return;const b=byId(i);if(!b)return;
 if(!['stay','overview','charges','payment'].includes(tab))tab='stay';
 const p=payList(b),u=room(b.unit),can=active(b),arrived=b.state==='Байрлаж буй';
 const tabBtn=(name,key)=>'<button type="button" class="fd-drawer-tab" aria-pressed="'+(key===tab)+'" onclick="FrontDesk.guestTab('+quote(i+'|'+key)+')">'+name+'</button>';
 const card='<div class="fd-guest-banner"><div class="fd-guest-icon">'+esc(b.unit)+'</div><div><div class="fd-eyebrow">ЗОЧНЫ БҮРТГЭЛ</div><h2>'+esc(b.name)+'</h2><p>'+esc(u?.type||'')+' · '+status(b.state)+'</p></div></div>'+
 '<div class="fd-guest-dates"><div><small>ИРЭХ</small><strong>'+esc(b.start)+'</strong></div><div><small>ГАРАХ</small><strong>'+esc(b.end)+'</strong></div><div><small>ХОНОГ</small><strong>'+nights(b.start,b.end)+'</strong></div></div>'+
 '<div class="fd-money"><div><small>Нийт төлбөр</small><b>'+money(b.total)+'</b></div><div><small>Төлсөн</small><b>'+money(paid(b))+'</b></div><div><small>Үлдэгдэл</small><b>'+money(balance(b))+'</b></div></div>';
 let content='';
 if(tab==='stay'){
  content='<div class="fd-detail-title"><h3>Өрөө ба байрлах хугацаа</h3>'+stateBadge(getUnitState(u))+'</div>'+
  '<dl class="fd-detail-list"><dt>Өрөөний төрөл</dt><dd>'+esc(u?.type||'')+'</dd><dt>Ирэх</dt><dd>'+esc(b.start)+'</dd><dt>Гарах</dt><dd>'+esc(b.end)+'</dd><dt>Хоногийн тариф</dt><dd>'+money(rate(b))+'</dd><dt>Захиалгын эх үүсвэр</dt><dd>'+esc(b.fdSource||'Шууд')+'</dd><dt>Зочдын тоо</dt><dd>'+esc(b.fdAdults||1)+' том хүн · '+esc(b.fdChildren||0)+' хүүхэд</dd></dl>'+
  (can?'<div class="fd-drawer-actions">'+fdbtn('Хугацаа өөрчлөх','duration',i)+fdbtn('Өрөө солих','move',i)+(arrived?fdbtn('Тооцоо харах','guestPayment',i,'primary'):fdbtn('Зочин оруулах','checkin',i,'primary'))+'</div>':'');
 }else if(tab==='overview'){
  content='<div class="fd-detail-title"><h3>Зочны мэдээлэл</h3>'+ (can?fdbtn('Засах','edit',i):'')+'</div>'+
   '<dl class="fd-detail-list"><dt>Зочин</dt><dd>'+esc(b.name)+'</dd><dt>Демо хот / аймаг</dt><dd>'+esc(b.fdCity||'—')+'</dd><dt>Демо хаяг</dt><dd>'+esc(b.fdAddress||'—')+'</dd><dt>Улс</dt><dd>'+esc(b.fdNationality||'—')+'</dd><dt>Баримт</dt><dd>Демо · бодит үнэмлэх/паспорт хавсаргахгүй</dd><dt>Утас</dt><dd>'+esc(b.phone||'—')+'</dd><dt>Өрөө</dt><dd>'+esc(b.unit)+' · '+esc(u?.type||'')+'</dd><dt>Өрөөний төлбөр</dt><dd>'+money(roomTotal(b))+'</dd><dt>Нэмэлт үйлчилгээ</dt><dd>'+money(extraTotal(b))+'</dd></dl>'+
   (can?'<h3>Үйлдэл</h3><div class="fd-drawer-actions">'+fdbtn('Хугацаа өөрчлөх','duration',i)+fdbtn('Өрөө солих','move',i)+(arrived?fdbtn('Тооцоо харах','guestPayment',i,'primary'):fdbtn('Зочин оруулах','checkin',i,'primary')+fdbtn('Захиалга цуцлах','cancel',i,'danger'))+'</div>':'');
 }else if(tab==='charges'){
  content='<div class="fd-detail-title"><h3>Үйлчилгээ бүртгэх</h3><small>Тоо × нэгж үнэ</small></div>'+
   (chargeAllowed(b)?'<div class="fd-service-grid">'+[['Минибар','minibar','▤','Барааны үлдэгдэл'],['Угаалга','laundry','◈','Тоо, нэгж үнэ'],['Ресторан','restaurantCharge','◉','Гадаад баримт'],['Нэмэлт үйлчилгээ','service','＋','Бусад үйлчилгээ'],['Хөнгөлөлт','discount','%','Шалтгаантай']].map(x=>'<button type="button" class="fd-service-card" onclick="FrontDesk.'+x[1]+'('+quote(i)+')"><span>'+x[2]+'</span><b>'+x[0]+'</b><small>'+x[3]+'</small></button>').join('')+'</div>':'<p class="fd-muted">Байрлаж буй зочинд үйлчилгээ бичнэ.</p>')+breakdown(b,true);
 }else{
  content='<div class="fd-detail-title"><h3>Төлбөр ба тооцоо</h3></div>'+
   '<div class="fd-drawer-actions">'+(can&&balance(b)>0?fdbtn('Төлбөр бүртгэх','pay',i,'primary'):'')+fdbtn('Тооцооны хуудас / PDF','folio',i)+(arrived?fdbtn('Зочин гаргах','checkout',i):'')+'</div>'+breakdown(b,false)+
   '<h3>Төлбөрийн түүх</h3>'+(p.length?table(['Огноо','Арга','Дүн'],p.map(x=>[esc(x.date),esc(x.method),money(x.amount)])):'<p class="fd-muted">Төлбөр бүртгэгдээгүй.</p>');
 }
 panel('Өрөө '+b.unit,'<div class="fd-asi-workspace">'+card+'<nav class="fd-drawer-tabs" aria-label="Зочны тооцооны харагдац">'+tabBtn('1. Байрлах мэдээлэл','stay')+tabBtn('2. Зочны мэдээлэл','overview')+tabBtn('3. Нэмэлт үйлчилгээ','charges')+tabBtn('4. Төлбөр','payment')+'</nav><div class="fd-drawer-body">'+content+'</div><div class="fd-steps-footer">'+
 (tab!=='stay'?fdbtn('‹ Өмнөх','guestTab',i+'|'+['stay','overview','charges','payment'][['stay','overview','charges','payment'].indexOf(tab)-1]):'')+
 (tab!=='payment'?fdbtn('Дараах ›','guestTab',i+'|'+['stay','overview','charges','payment'][['stay','overview','charges','payment'].indexOf(tab)+1],'primary'):'')+
 fdbtn('Тооцоо хэвлэх','folio',i)+(can?fdbtn('Өрөө солих','move',i):'')+(arrived?fdbtn('Зочин гаргах','checkout',i):'')+'<button type="button" class="btn" onclick="closeModal()">Хаах</button></div><p class="fd-muted">Демо бүртгэл · Жинхэнэ мөнгө, eBarimt биш.</p></div>',true);
}
function booking(n,walkin=false,initialDate=today()){
 if(!permitted())return;const pre=room(n)||rooms().find(u=>getUnitState(u)==='Бэлэн')||rooms()[0];
 modal(walkin?'Шууд зочин оруулах · Демо':'Шинэ захиалга · Демо',[field('name','Зочны нэр'),field('phone','Утас (заавал биш)'),field('unit','Өрөө','select',pre.name,rooms().map(x=>x.name)),field('start','Ирэх огноо','date',initialDate),field('end','Гарах огноо','date',shiftDay(initialDate,1))],f=>{
  if(!permitted())throw Error('Ресепшний эрх дууссан.');
  let u=room(f.unit),num=nights(f.start,f.end);
  if(!f.name.trim()||!u||!validOTADate(f.start)||!validOTADate(f.end)||f.start<today()||num<1||num>365||walkin&&f.start!==today())throw Error('Нэр, өрөө болон огноог шалгана уу.');
  if(overlap(u.name,f.start,f.end))throw Error('Сонгосон хугацаанд өрөө захиалгатай эсвэл хаалттай.');
  if(walkin&&getUnitState(u)!=='Бэлэн')throw Error('Зөвхөн бэлэн, цэвэр өрөөнд зочин оруулна.');
  const b={id:id(),name:f.name.trim().slice(0,100),phone:f.phone.trim().slice(0,40),branch:HOTEL,unit:u.name,start:f.start,end:f.end,state:walkin?'Байрлаж буй':'Баталгаажсан',total:u.price*num,fdRate:u.price,fdPayments:[]};
  db.bookings.push(b);pmsEvent(walkin?'Зочин шууд оруулсан':'Захиалга үүсгэсэн',HOTEL,u.name,b.id);commit('Демо бүртгэл хадгалагдлаа.');
 });$('f_phone').required=false;
 const preview=document.createElement('p');preview.className='fd-estimate';$('fields').append(preview);const calc=()=>{let u=room($('f_unit').value),n=nights($('f_start').value,$('f_end').value);preview.textContent=u&&n>0?n+' хоног × '+money(u.price)+' = '+money(u.price*n):'Огноог шалгана уу.'};
 ['f_unit','f_start','f_end'].forEach(x=>$(x).addEventListener('change',calc));calc();
}
// ASI PMS-style folio workflow; independently implemented, browser-only demo.
let registration=null;
const stages=['Байрлах мэдээлэл','Зочны мэдээлэл','Нэмэлт үйлчилгээ','Төлбөр'];
const sources=['Шууд','Утас','Вебсайт','Booking.com','Agoda','Expedia','Байгууллага','Бусад'];
const demoMethods=['Бэлэн','Карт','Данс','QPay (демо)'];
function register(n,walkin=false,initialDate=today()){
 if(!permitted())return;
 const pre=room(n)||rooms().find(u=>getUnitState(u)==='Бэлэн')||rooms()[0];
 registration={step:0,walkin,unit:pre.name,start:initialDate,end:shiftDay(initialDate,1),checkin:'14:00',checkout:'12:00',surname:'',name:'',phone:'',nationality:'',city:'',address:'',adults:'1',children:'0',source:'Шууд',amount:'0',method:'Бэлэн',note:'',extras:[],newService:'',newQty:'1',newPrice:'0'};
 renderRegistration();
}
function registerRead(){
 const d=registration;if(!d)return;
 for(const k of ['unit','start','end','checkin','checkout','surname','name','phone','nationality','city','address','adults','children','source','amount','method','note','newService','newQty','newPrice']){const el=$('fd_reg_'+k);if(el&&el.getAttribute?.('data-registration')==='1')d[k]=el.value}
}
const regExtraTotal=d=>d.extras.reduce((sum,x)=>sum+x.amount,0);
function registerValidate(d,step=d.step){
 const u=room(d.unit),num=nights(d.start,d.end),base=u?.price*num,extra=regExtraTotal(d),total=base+extra;
 if(!permitted())throw Error('Ресепшний эрх дууссан.');
 if(step>=0&&(!u||!validOTADate(d.start)||!validOTADate(d.end)||d.start<today()||num<1||num>365||(d.walkin&&d.start!==today())||overlap(u.name,d.start,d.end)||d.walkin&&getUnitState(u)!=='Бэлэн'||!sources.includes(d.source)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(d.checkin)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(d.checkout)))throw Error('Өрөөний боломж, огноо, хугацаа эсвэл эх үүсвэрийг шалгана уу.');
 if(step>=1&&(!d.name.trim()||!Number.isSafeInteger(Number(d.adults))||Number(d.adults)<1||Number(d.adults)>20||!Number.isSafeInteger(Number(d.children))||Number(d.children)<0||Number(d.children)>20))throw Error('Демо зочны нэр, хүний тоог шалгана уу.');
 if(step>=2&&(!validMoney(total)||d.extras.length>30))throw Error('Нэмэлт үйлчилгээний дүнг шалгана уу.');
 if(step>=3&&(!demoMethods.includes(d.method)||!validMoney(Number(d.amount))||Number(d.amount)>total))throw Error('Төлбөрийн дүнг шалгана уу.');
 return {u,num,total};
}
function registerStep(next){
 if(!registration)return;registerRead();const d=registration;
 try{
  if(next>d.step)registerValidate(d,d.step);
  if(!Number.isInteger(next)||next<0||next>3||next>d.step+1)return;
  d.step=next;renderRegistration();
 }catch(e){$('formError').textContent=e.message}
}
function registerAddService(){
 const d=registration;if(!d||d.step!==2)return;registerRead();
 try{const qty=Number(d.newQty),price=Number(d.newPrice),amount=qty*price;
 if(!d.newService.trim()||!Number.isSafeInteger(qty)||qty<1||qty>1000||!validMoney(price)||price<=0||!validMoney(amount)||d.extras.length>=30||!validMoney(room(d.unit).price*nights(d.start,d.end)+regExtraTotal(d)+amount))throw Error('Үйлчилгээний нэр, тоо, үнийг шалгана уу.');
 d.extras.push({name:d.newService.trim().slice(0,100),qty,price,amount});d.newService='';d.newQty='1';d.newPrice='0';renderRegistration();
 }catch(e){$('formError').textContent=e.message}
}
function registerRemoveService(i){const d=registration;if(!d||d.step!==2||!Number.isInteger(i)||!d.extras[i])return;registerRead();d.extras.splice(i,1);renderRegistration()}
function renderRegistration(){
 const d=registration;if(!d)return;
 const fld=(k,l,type='text',extra='')=>'<label class="fd-reg-field"><span>'+l+'</span><input data-registration="1" id="fd_reg_'+k+'" type="'+type+'" value="'+esc(d[k])+'" '+extra+'></label>';
 const sel=(k,l,options)=>'<label class="fd-reg-field"><span>'+l+'</span><select data-registration="1" id="fd_reg_'+k+'">'+options.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(d[k])===String(v)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 const ro=(l,v,id='')=>'<div class="fd-reg-read"><span>'+l+'</span><b '+(id?'id="'+id+'"':'')+'>'+esc(v)+'</b></div>';
 const u=room(d.unit),num=nights(d.start,d.end),rent=u&&num>0?u.price*num:0,extra=regExtraTotal(d),total=rent+extra;
 const title=d.walkin?'Шууд зочин бүртгэх':'Шинэ фолио / захиалга';
 const rateBox='<div class="fd-asi-rate" id="fd_asi_rate">'+ro('Тариф','Үндсэн · демо')+ro('Хоногийн үнэ',money(u?.price||0),'fd_asi_night')+ro('Өрөөний дүн',money(rent),'fd_asi_rent')+ro('Татвар','Тохируулаагүй · демо')+ro('Нэмэлт үйлчилгээ',money(extra))+ro('Нийт төлбөр',money(total),'fd_asi_total')+ro('Хүлээн авсан',money(Number(d.amount)),'fd_asi_paid')+ro('Үлдэгдэл',money(Math.max(0,total-Number(d.amount))),'fd_asi_balance')+'</div>';
 const rentalRows=()=>{const r=room(d.unit),n=nights(d.start,d.end);return !r||n<1||n>365?[]:Array.from({length:Math.min(n,14)},(_,k)=>[esc(shiftDay(d.start,k)),'Үндсэн',money(r.price),'—',money(r.price)]).concat(n>14?[[String(n-14)+' хоног нэмэлт','Үндсэн',money(r.price),'—',money((n-14)*r.price)]]:[])};
 let content='';
 if(d.step===0)content='<div class="fd-asi-section"><h3>Байрлах мэдээлэл</h3><div class="fd-asi-stay-fields">'+sel('unit','Өрөө',rooms().map(u=>[u.name,u.name+' · '+u.type]))+fld('start','Ирэх огноо','date',d.walkin?'readonly':'min="'+today()+'"')+fld('checkin','Ирэх цаг','time')+ro('Хоног',String(Math.max(0,num)||0),'fd_asi_days')+fld('end','Гарах огноо','date','min="'+today()+'"')+fld('checkout','Гарах цаг','time')+sel('source','Захиалгын эх үүсвэр',sources.map(v=>[v,v]))+'</div></div><div class="fd-asi-split"><section class="fd-asi-section"><h3>Тарифын мэдээлэл</h3>'+rateBox+'</section><section class="fd-asi-section"><h3>Өрөөний төлбөрийн задаргаа</h3><div id="fd_asi_rental">'+table(['Огноо','Тариф','Хоногийн үнэ','Татвар','Нийт'],rentalRows())+'</div><div class="fd-estimate" id="fd_reg_estimate"></div></section></div>';
 if(d.step===1)content='<div class="fd-asi-section"><h3>Зочны үндсэн мэдээлэл</h3><div class="fd-asi-guest-fields">'+fld('surname','Демо овог','text','maxlength="60" autocomplete="off"')+fld('name','Демо нэр','text','maxlength="100" autocomplete="off"')+fld('nationality','Иргэншил / улс','text','maxlength="60" autocomplete="off"')+fld('phone','Демо утас','text','maxlength="40" autocomplete="off"')+fld('city','Демо хот / аймаг','text','maxlength="80" autocomplete="off"')+fld('address','Демо хаяг','text','maxlength="120" autocomplete="off"')+fld('adults','Том хүн','number','min="1" max="20"')+fld('children','Хүүхэд','number','min="0" max="20"')+'</div></div><div class="fd-asi-split"><section class="fd-asi-section"><h3>Бичиг баримт</h3>'+table(['Төрөл','Төлөв'],[['Монгол иргэний үнэмлэх','Хамгаалалттай системд танина'],['Гадаад паспорт','Хамгаалалттай системд танина']])+'<p class="fd-note">Жинхэнэ баримт, хувийн мэдээлэл оруулахгүй. OCR болон архив нь зөвхөн баталгаажсан ажилтны системд ашиглагдана.</p></section><section class="fd-asi-section"><h3>Нэмэлт мэдээлэл</h3>'+fld('note','Демо тэмдэглэл','text','maxlength="120" autocomplete="off"')+'<p class="fd-muted">Зохиомол нэр, хаяг ашиглана.</p></section></div>';
 if(d.step===2)content='<div class="fd-asi-section"><h3>Нэмэлт үйлчилгээ бичих</h3><div class="fd-asi-charge-fields">'+fld('newService','Демо үйлчилгээний нэр','text','maxlength="100" autocomplete="off"')+fld('newQty','Тоо','number','min="1" max="1000"')+fld('newPrice','Нэгж үнэ (₮)','number','min="0" step="1"')+'<button type="button" class="btn primary" onclick="FrontDesk.registerAddService()">+ Нэмэх</button></div><p class="fd-muted">Ресторан, минибарын бодит тооцоо дараа нь фолиогоос бичигдэнэ. Энэ хэсэг зөвхөн захиалгын нэмэлт үйлчилгээнд.</p>'+table(['Үйлчилгээ','Тоо','Нэгж үнэ','Дүн','Үйлдэл'],d.extras.map((x,i)=>[esc(x.name),String(x.qty),money(x.price),money(x.amount),'<button type="button" class="btn" onclick="FrontDesk.registerRemoveService('+i+')">Хасах</button>']))+'</div><div class="fd-asi-split"><section class="fd-asi-section"><h3>Нийт дүн</h3>'+rateBox+'</section><section class="fd-asi-section"><h3>Тэмдэглэл</h3><p class="fd-muted">Нэмэлт үйлчилгээ шаардлагагүй бол дараагийн хуудас руу шилжинэ.</p></section></div>';
 if(d.step===3)content='<div class="fd-asi-section"><h3>Төлбөрийн мэдээлэл</h3><div class="fd-asi-payment-fields">'+sel('method','Төлбөрийн төрөл',demoMethods.map(v=>[v,v]))+ro('Захиалгын эх үүсвэр',d.source)+ro('Өрөө / зочин',d.unit+' · '+[d.surname,d.name].filter(Boolean).join(' '))+fld('amount','Хүлээн авсан демо дүн (₮)','number','min="0" max="'+total+'" step="1"')+'</div><p class="fd-note">Демо төлбөрийн бүртгэл. Картын дугаар, CVV, жинхэнэ мөнгө хүлээн авахгүй.</p></div><div class="fd-asi-split"><section class="fd-asi-section"><h3>Тооцооны мэдээлэл</h3>'+rateBox+'</section><section class="fd-asi-section"><h3>Бүртгэлийн хураангуй</h3>'+table(['Өрөө','Зочин','Ирэх','Гарах','Хоног'],[[esc(d.unit),esc([d.surname,d.name].filter(Boolean).join(' ')),esc(d.start)+' '+esc(d.checkin),esc(d.end)+' '+esc(d.checkout),String(num)]])+'<p class="fd-muted">Төлбөрийн дүн 0₮ байж болно. Хадгалах товч дарснаар зөвхөн энэ браузерт бүртгэл үүснэ.</p></section></div>';
 panel(title+' · Демо','<div class="fd-registration fd-asi-folio"><div class="fd-asi-titlebar"><b>LANDMARK HOTEL</b><span>Фолио · '+(d.walkin?'Шууд бүртгэл':'Захиалга')+' · ДЕМО</span><span>Өрөө '+esc(d.unit)+'</span></div><nav class="fd-registration-steps" aria-label="Бүртгэлийн дараалал">'+stages.map((v,k)=>'<button type="button" '+(k>d.step?'disabled':'')+' aria-current="'+(k===d.step?'step':'false')+'" onclick="FrontDesk.registerStep('+k+')"><i>'+(k+1)+'</i>'+v+'</button>').join('')+'</nav><section class="fd-reg-content">'+content+'</section><footer class="fd-steps-footer"><div class="fd-asi-foot-left">'+(d.step>0?'<button type="button" class="btn" onclick="FrontDesk.registerStep('+ (d.step-1)+')">‹ Өмнөх</button>':'<button type="button" class="btn" disabled>‹ Өмнөх</button>')+(d.step<3?'<button type="button" class="btn primary" onclick="FrontDesk.registerStep('+(d.step+1)+')">Дараах ›</button>':'<button type="button" class="btn" disabled>Дараах ›</button>')+'</div><div class="fd-asi-foot-right"><span>Нийт: <b id="fd_asi_footer_total">'+money(total)+'</b></span>'+(d.step===3?'<button type="button" class="btn primary" onclick="FrontDesk.registerConfirm()">'+(d.walkin?'Зочин оруулах':'Захиалга хадгалах')+'</button>':'')+'<button type="button" class="btn" onclick="FrontDesk.registerCancel()">Хаах</button></div></footer></div>',true);
 if(d.step===0){
  const calc=()=>{registerRead();const u=room(d.unit),n=nights(d.start,d.end),r=u&&n>0&&n<=365?u.price*n:0,all=r+regExtraTotal(d);$('fd_reg_estimate').textContent=r?n+' хоног × '+money(u.price)+' = '+money(r):'Огноог шалгана уу.';$('fd_asi_days').textContent=n>=1&&n<=365?n:0;$('fd_asi_night').textContent=money(u?.price||0);$('fd_asi_rent').textContent=money(r);$('fd_asi_total').textContent=money(all);$('fd_asi_balance').textContent=money(Math.max(0,all-Number(d.amount)));$('fd_asi_footer_total').textContent=money(all);$('fd_asi_rental').innerHTML=table(['Огноо','Тариф','Хоногийн үнэ','Татвар','Нийт'],rentalRows())};
  ['unit','start','end'].forEach(k=>$('fd_reg_'+k).addEventListener('change',calc));calc();
 }
 if(d.step===3)$('fd_reg_amount').addEventListener('input',()=>{registerRead();const a=Number(d.amount)||0;$('fd_asi_paid').textContent=money(a);$('fd_asi_balance').textContent=money(Math.max(0,total-a));if(validMoney(a)&&a<=total)$('formError').textContent=''});
}
function registerConfirm(){
 const d=registration;if(!d||d.step!==3)return;registerRead();
 try{
  const {u,num,total}=registerValidate(d,3), amount=Number(d.amount), name=[d.surname.trim(),d.name.trim()].filter(Boolean).join(' ').slice(0,100);
  if(d.walkin||amount||d.extras.length)postingError();
  const b={id:id(),name,phone:d.phone.trim().slice(0,40),branch:HOTEL,unit:u.name,start:d.start,end:d.end,state:d.walkin?'Байрлаж буй':'Баталгаажсан',total,fdRate:u.price,fdSurname:d.surname.trim().slice(0,60),fdGivenName:d.name.trim().slice(0,100),fdNationality:d.nationality.trim().slice(0,60),fdCity:d.city.trim().slice(0,80),fdAddress:d.address.trim().slice(0,120),fdCheckinTime:d.checkin,fdCheckoutTime:d.checkout,fdAdults:Number(d.adults),fdChildren:Number(d.children),fdSource:d.source,fdNote:d.note.trim().slice(0,120),fdPayments:[],fdCharges:d.extras.map(x=>({...x,id:id(),category:'service',at:new Date().toISOString(),by:actor(),roomAt:u.name,guestAt:name}))};
  if(amount){const item={id:id(),amount,restaurantAmount:0,method:d.method,date:today(),at:new Date().toISOString(),by:actor(),roomAt:b.unit,guestAt:b.name};b.fdPayments.push(item);db.sales.push({id:item.id,branch:HOTEL,desc:b.name+' · '+b.unit+' · '+d.method,amount,type:'Орлого',date:today()})}
  db.bookings.push(b);pmsEvent(d.walkin?'Зочин шууд оруулсан':'Захиалга үүсгэсэн',HOTEL,u.name,b.id);if(amount)pmsEvent('Демо төлбөр '+money(amount),HOTEL,u.name,b.id);
  registration=null;commit('Демо бүртгэл хадгалагдлаа.');guest(b.id,'stay');
 }catch(e){$('formError').textContent=e.message}
}
function registerCancel(){registration=null;closeModal()}

function edit(i){const b=byId(i);if(!b||!active(b)||!permitted())return;
 modal('Зочны мэдээлэл',[field('name','Зочны нэр','text',b.name),field('phone','Утас (заавал биш)','text',b.phone||'')],f=>{if(!active(b)||!permitted()||!f.name.trim())throw Error('Зочны нэр шаардлагатай.');b.name=f.name.trim().slice(0,100);b.phone=f.phone.trim().slice(0,40);pmsEvent('Зочны мэдээлэл зассан',HOTEL,b.unit,b.id);commit('Мэдээллийг хадгаллаа.')});$('f_phone').required=false;
}
function duration(i){const b=byId(i);if(!b||!active(b)||!permitted()||!postingAllowed())return;
 modal('Байрлах хугацаа өөрчлөх',[field('end','Гарах шинэ огноо','date',b.end)],f=>{postingError();let n=nights(b.start,f.end),delta=nights(b.end,f.end),total=b.total+delta*rate(b);
 if(!active(b)||!permitted()||!validOTADate(f.end)||n<1||n>365||f.end<=today()||overlap(b.unit,b.start,f.end,b.id))throw Error('Хугацаа боломжгүй, эсвэл өөр захиалгатай давхцсан.');
 if(total<paid(b)||total<categoryTotal(b,'restaurant')||roomTotal(b)+delta*rate(b)<0)throw Error('Төлсөн дүн эсвэл бусад үйлчилгээний дүнгээс бага болох тул тооцоог эхлээд шийдвэрлэнэ үү.');
 b.fdRate=rate(b);b.end=f.end;b.total=total;pmsEvent('Байрлах хугацаа өөрчилсөн',HOTEL,b.unit,b.id);commit('Хугацаа болон төлбөр шинэчлэгдлээ.');
 });
}
function move(i){const b=byId(i);if(!b||!active(b)||!permitted()||!postingAllowed())return;let start=b.state==='Байрлаж буй'?today():b.start;
 const choices=rooms().filter(u=>u.name!==b.unit&&!overlap(u.name,start,b.end,b.id)&&!db.cleaning.includes(u.name));if(!choices.length)return toast('Солих боломжтой өрөө алга.');
 modal('Өрөө солих · '+b.unit,[field('unit','Шинэ өрөө','select',choices[0].name,choices.map(u=>u.name)),field('mode','Тариф','select','Хуучин тарифаар',['Хуучин тарифаар','Шинэ тарифаар'])],f=>{
 postingError();const u=room(f.unit),old=b.unit;if(!permitted()||!active(b)||!u||u.name===old||db.cleaning.includes(u.name)||overlap(u.name,start,b.end,b.id))throw Error('Өрөө боломжгүй.');
 const prev=rate(b),next=f.mode==='Шинэ тарифаар'?u.price:prev,remaining=Math.max(0,nights(start,b.end)),total=b.total+remaining*(next-prev);
 if(total<paid(b)||total<categoryTotal(b,'restaurant')||roomTotal(b)+remaining*(next-prev)<0)throw Error('Төлсөн дүн эсвэл бусад үйлчилгээний дүнгээс бага болох тул тооцоог шийдвэрлэнэ үү.');
 b.fdRate=next;b.total=total;b.unit=u.name;
 if(b.state==='Байрлаж буй'){if(!db.cleaning.includes(old))db.cleaning.push(old);db.housekeeping[old]={state:'waiting'};}
 pmsEvent('Өрөө шилжүүлсэн '+old+' → '+u.name,HOTEL,u.name,b.id);commit('Өрөө солигдлоо.');
 });
}
function payment(i){const b=byId(i);if(!b||!active(b)||!permitted()||!balance(b)||!postingAllowed())return;
 modal('Демо төлбөр · '+b.unit,[field('amount','Төлөх дүн ₮','number',balance(b)),field('method','Төлбөрийн арга','select','Бэлэн',['Бэлэн','Карт','Данс','QPay (демо)'])],f=>{
 postingError();const amount=Number(f.amount);if(!demoMethods.includes(f.method)||!permitted()||!active(b)||!Number.isSafeInteger(amount)||amount<=0||amount>balance(b))throw Error('Төлбөр үлдэгдлээс их эсвэл буруу байна.');
 b.fdPayments??=[];const restPaid=b.fdPayments.reduce((n,p)=>n+(p.restaurantAmount||0),0),restaurantAmount=Math.min(amount,Math.max(0,categoryTotal(b,'restaurant')-restPaid)),hotelAmount=amount-restaurantAmount;
 const entry={id:id(),amount,restaurantAmount,method:f.method,date:today(),at:new Date().toISOString(),by:actor(),roomAt:b.unit,guestAt:b.name};b.fdPayments.push(entry);
 if(hotelAmount)db.sales.push({id:entry.id,branch:HOTEL,desc:b.name+' · '+b.unit+' · '+f.method,amount:hotelAmount,type:'Орлого',date:today()});
 if(restaurantAmount)db.sales.push({id:entry.id+'-rest',branch:branches[1],desc:'Өрөөнд бичсэн рестораны төлбөр · '+b.unit+' · '+f.method,amount:restaurantAmount,type:'Орлого',date:today()});pmsEvent('Демо төлбөр '+money(amount),HOTEL,b.unit,b.id);commit('Төлбөрийн бүртгэл хадгалагдлаа. Бодит гүйлгээ хийгдээгүй.');
 });
}
function checkoutHotel(i){const b=byId(i);if(!b||!permitted()||b.state!=='Байрлаж буй'||!postingAllowed())return;if(balance(b)>0){toast('Үлдэгдэл '+money(balance(b))+' төлбөрийг эхлээд бүртгэнэ үү.');return;}
 if(!confirm('Зочныг гаргаж, өрөөг цэвэрлэгээнд шилжүүлэх үү?'))return;
 b.state='Гарсан';if(!db.cleaning.includes(b.unit))db.cleaning.push(b.unit);db.housekeeping[b.unit]={state:'waiting'};pmsEvent('Зочин гаргасан · Цэвэрлэгээнд шилжсэн',HOTEL,b.unit,b.id);closeModal();commit('Зочин гарлаа. Өрөө цэвэрлэгээнд шилжлээ.');
}
function cancel(i){const b=byId(i);if(!b||!active(b)||!permitted()||b.state!=='Баталгаажсан')return;if(paid(b)>0)return toast('Урьдчилгаа төлбөрийг шийдвэрлэсний дараа цуцална.');if(confirm('Демо захиалгыг цуцлах уу?')){b.state='Цуцалсан';pmsEvent('Захиалга цуцалсан',HOTEL,b.unit,b.id);closeModal();commit('Захиалга цуцлагдлаа.')}}
function blockRoom(n){const u=room(n);if(!u||!permitted()||getUnitState(u)!=='Бэлэн')return;
 modal('Өрөө засварт хаах · '+n,[field('reason','Шалтгаан'),field('end','Хаалт дуусах огноо','date',dayadd(today(),1))],f=>{if(!permitted()||!f.reason.trim()||!validOTADate(f.end)||f.end<=today()||overlap(n,today(),f.end)||getUnitState(u)!=='Бэлэн')throw Error('Өрөө хаах боломжгүй. Захиалга, огноог шалгана уу.');db.fdBlocks??=[];db.fdBlocks.push({unit:n,start:today(),end:f.end,reason:f.reason.trim().slice(0,120)});pmsEvent('Өрөө засварт хаасан',HOTEL,n);commit('Өрөө засварт хаагдлаа.')});
}
function unblock(n){if(!permitted()||!block(n))return;if(confirm('Засварын хаалтыг цуцлах уу?')){db.fdBlocks=db.fdBlocks.filter(x=>x.unit!==n);pmsEvent('Засварын хаалт цуцалсан',HOTEL,n);closeModal();commit('Хаалт цуцлагдлаа.')}}
function folio(i){const b=byId(i);if(!b||!permitted())return;panel('Тооцооны хуудас · Демо','<div class="fd-folio"><h2>LANDMARK HOTEL</h2><p>ДЕМО · eBarimt биш</p><p>Өрөө '+esc(b.unit)+' · '+esc(b.name)+'</p><p>'+esc(b.start)+' — '+esc(b.end)+'</p><hr>'+breakdown(b)+'<p>Нийт: <b>'+money(b.total)+'</b></p><p>Төлсөн: <b>'+money(paid(b))+'</b></p><p>Үлдэгдэл: <b>'+money(balance(b))+'</b></p></div>'+clickable('Хэвлэх','FrontDesk.printFolio()','primary'))}
// V8 receipt-only reconciliation: POS transfers are folio postings, not cash.
function reportSnapshot(start=FD.reportStart,end=FD.reportEnd){
 if(!validOTADate(start)||!validOTADate(end)||start>end||nights(start,end)>366)throw Error('Тайлангийн огноо 366 хоногоос хэтрэхгүй.');
 const bs=bookings(),inside=d=>typeof d==='string'&&d>=start&&d<=end,p=[],movements=[],transfers=[],exceptions=[],mirrors=new Set(),seen=new Set(),links=new Map();
 const closed=new Map(nightList().filter(x=>inside(x.date)&&x.report).map(x=>[x.date,x]));
 const opened=d=>inside(d)&&!closed.has(d);
 const day=t=>{try{return t&&Number.isFinite(Date.parse(t))?localDay(t):''}catch{return ''}};
 const note=(kind,ref,d,amount=0)=>{if(opened(d))exceptions.push({kind,ref:String(ref||'—'),date:d,amount:validMoney(amount)?amount:0})};
 const sum=(a,k)=>a.reduce((n,x)=>n+Number(x[k]||0),0);
 const group=(a,k)=>{const m=new Map();for(const x of a){const v=String(x[k]||'—');m.set(v,(m.get(v)||0)+Number(x.amount||0))}return Object.fromEntries(m)};
 for(const b of bs){
  for(const x of payList(b)){
   const d=x.date||day(x.at),amount=Number(x.amount),restaurant=Number(x.restaurantAmount||0);
   if(x.id){mirrors.add(x.id);mirrors.add(x.id+'-rest')}
   if(!d){note('Өрөөний төлбөр · огноо тодорхойгүй',x.id||b.id,today(),amount);continue}
   if(!opened(d))continue;
   if(!x.id||seen.has('pay:'+x.id)||!validMoney(amount)||amount===0||!validMoney(restaurant)||restaurant>amount||!demoMethods.includes(x.method)){note('Өрөөний төлбөрийн баримт / арга / дүн зөрүүтэй',x.id||b.id,d,amount);continue}
   seen.add('pay:'+x.id);p.push({id:String(x.id),date:d,room:x.roomAt||b.unit,guest:x.guestAt||b.name||'Демо зочин',ref:b.id,account:x.by||'Тодорхойгүй',source:'frontdesk',method:x.method,amount,restaurant,legacyLabel:!x.roomAt||!x.guestAt});
  }
  if(b.state==='Гарсан'&&!Array.isArray(b.fdPayments)&&inside(b.end))note('Хуучин гарсан зочин · баримтгүй',b.id,b.end,Number(b.total));
  for(const c of charges(b)){
   const d=day(c.at),amount=Number(c.amount);
   if(c.posOrderId){const a=links.get(c.posOrderId)||[];a.push({c,b,d});links.set(c.posOrderId,a)}
   if(!c.id||seen.has('charge:'+c.id)||!validMoney(amount)||!Object.hasOwn(categoryNames,c.category)||!d){note('Үйлчилгээний бичилтийн өгөгдөл дутуу',c.id||b.id,d||b.start,amount);continue}
   seen.add('charge:'+c.id);const row={id:String(c.id),date:d,room:c.roomAt||b.unit,guest:c.guestAt||b.name||'—',account:c.by||'Тодорхойгүй',ref:b.id,category:c.category,name:c.name||'Үйлчилгээ',amount,posOrderId:c.posOrderId||''};
   if(opened(d))movements.push(row);
   const v=day(c.voidAt);if(c.voidAt&&opened(v))movements.push({...row,date:v,account:c.voidBy||'Тодорхойгүй',name:row.name+' · буцаалт',amount:-amount});
  }
 }
 for(const o of db.posOrders||[]){
  const x=o.payment;if(o.status!=='paid')continue;if(o.id)mirrors.add(o.id);if(!x){note('POS · төлсөн төлөвтэй, баримт дутуу',o.id,day(o.createdAt)||today());continue}
  const d=day(x.at),amount=Number(x.total);if(!d){note('POS төлбөр · огноо тодорхойгүй',o.id,today(),amount);continue}
  if(!opened(d))continue;
  if(!o.id||seen.has('pos:'+o.id)||!validMoney(amount)||amount===0){note('POS баримтын дүн / дугаар дутуу',o.id,d,amount);continue}
  seen.add('pos:'+o.id);
  if(x.method==='Өрөөнд бичсэн'){
   const a=links.get(o.id)||[],matched=a.length===1&&a[0].c.category==='restaurant'&&a[0].b.id===x.bookingId&&Number(a[0].c.amount)===amount&&(!a[0].c.roomAt||!x.room||a[0].c.roomAt===x.room)&&!a[0].c.voidAt;
   transfers.push({date:d,id:String(o.id),room:x.room||a[0]?.b.unit||'—',guest:a[0]?.c.guestAt||a[0]?.b.name||'—',account:x.by||'Тодорхойгүй',ref:x.bookingId||'—',amount,matched:!!matched});
   if(!matched)note('POS ба фолиогийн холбоос зөрүүтэй · мөнгөн бус бичилт',o.id,d,amount)
  }else if(demoMethods.includes(x.method))p.push({id:String(o.id),date:d,room:'—',guest:'Ресторан · '+String(o.table||'—'),ref:'POS #'+String(o.no||o.id),account:x.by||'Тодорхойгүй',source:'restaurant',method:x.method,amount,restaurant:amount});
  else note('POS төлбөрийн арга тодорхойгүй',o.id,d,amount);
 }
 for(const [i,a] of links)if(!(db.posOrders||[]).some(o=>o.id===i&&o.status==='paid'&&o.payment?.method==='Өрөөнд бичсэн'))for(const x of a)note('Фолио POS холбоосгүй · мөнгөн бус',i,x.d,Number(x.c.amount));
 for(const s of db.sales||[]){
  if(s.type==='Орлого'&&[HOTEL,branches[1]].includes(s.branch)&&opened(s.date)&&!mirrors.has(s.id)&&!mirrors.has(s.posOrderId))note('Ерөнхий / хуучин орлого · төлбөрийн баримтгүй',s.id,s.date,Number(s.amount));
 }
 // Freeze closed-date event rows; V7 historical closures lack direct POS/guest account data.
 for(const [d,n] of closed){const r=n.report;
  p.push(...(r.payments||[]).map(y=>({...y,date:d,account:y.account||'Тодорхойгүй',guest:y.guest||'Түүхэн нэр хадгалагдаагүй',source:y.source||'frontdesk'})));
  movements.push(...(r.movements||[]));transfers.push(...(r.transfers||[]));exceptions.push(...(r.exceptions||[]));
  if(r.snapshotVersion!==8)exceptions.push({kind:'V7 архив · POS / данс / зочны дэлгэрэнгүй бүрэн архивлагдаагүй',ref:d,date:d,amount:0});
 }
 p.sort((a,b)=>a.date.localeCompare(b.date)||String(a.ref).localeCompare(String(b.ref)));
 const byCategory={};for(const k of Object.keys(categoryNames))byCategory[k]=sum(movements.filter(x=>x.category===k),'amount');
 const balances=bs.filter(active).map(b=>({ref:b.id,room:b.unit,guest:b.name||'Демо зочин',state:b.state,roomTotal:roomTotal(b),extra:extraTotal(b),discount:discountTotal(b),total:b.total,paid:paid(b),balance:balance(b),restaurantOutstanding:Math.min(balance(b),Math.max(0,categoryTotal(b,'restaurant')-sum(payList(b),'restaurantAmount')))}));
 const unitStates=Object.fromEntries(states.map(x=>[x,rooms().filter(u=>getUnitState(u)===x).length])),guestTotals=new Map();
 for(const x of p.filter(x=>x.source==='frontdesk')){const row=guestTotals.get(x.ref)||{ref:x.ref,guest:x.guest||'—',room:x.room,amount:0};row.amount+=x.amount;if(!String(row.room).split(' / ').includes(x.room))row.room+=' / '+x.room;guestTotals.set(x.ref,row)}
 const paidTotal=sum(p,'amount'),restaurantPaid=sum(p,'restaurant'),restaurantDirect=sum(p.filter(x=>x.source==='restaurant'),'amount');
 return {snapshotVersion:8,start,end,createdAt:new Date().toISOString(),payments:p,byMethod:group(p,'method'),byAccount:group(p,'account'),byRoom:group(p.filter(x=>x.source==='frontdesk'),'room'),byGuest:[...guestTotals.values()],movements,byCategory,transfers,exceptions,paidTotal,restaurantPaid,restaurantDirect,restaurantRoomPaid:restaurantPaid-restaurantDirect,hotelPaid:paidTotal-restaurantPaid,roomTransferTotal:sum(transfers,'amount'),roomTransferMatched:sum(transfers.filter(t=>t.matched),'amount'),restaurantOutstanding:sum(balances,'restaurantOutstanding'),serviceNet:sum(movements,'amount'),balanceTotal:sum(balances,'balance'),unitStates,balances,closedDays:[...closed.keys()]};
}
function reportPreset(k){
 if(!reportReadable())return;const d=today(),m=d.slice(0,7),year=d.slice(0,4);
 if(k==='today')FD.reportStart=FD.reportEnd=d;
 else if(k==='week'){FD.reportEnd=d;FD.reportStart=shiftDay(d,-6)}
 else if(k==='month'){FD.reportStart=m+'-01';FD.reportEnd=d}
 else if(k==='year'){FD.reportStart=year+'-01-01';FD.reportEnd=d}
 else return;
 render();
}
function reportBars(values){
 const max=Math.max(1,...Object.values(values).map(v=>Math.abs(v)));
 if(!Object.keys(values).length)return '<p class="fd-muted">Бүртгэл байхгүй.</p>';
 return '<div class="fd-bars">'+Object.entries(values).map(([name,v])=>'<div><span>'+esc(name)+'</span><strong>'+money(v)+'</strong><div class="fd-bar-track"><i class="'+(v<0?'negative':'')+'" style="width:'+Math.round(Math.abs(v)*100/max)+'%"></i></div></div>').join('')+'</div>';
}
function reportDayRows(r){
 const grouped={};
 for(const p of r.payments){grouped[p.date]??={hotel:0,restaurant:0,total:0};grouped[p.date].hotel+=p.amount-p.restaurant;grouped[p.date].restaurant+=p.restaurant;grouped[p.date].total+=p.amount}
 const rows=Object.entries(grouped).sort(([a],[b])=>a.localeCompare(b));
 return rows.length?table(['Огноо','Буудал','Ресторан','Нийт орлого'],rows.map(([d,v])=>[esc(d),money(v.hotel),money(v.restaurant),money(v.total)])):'<p class="fd-muted">Төлбөр бүртгэгдээгүй.</p>';
}
const receivedSource=x=>x.source==='restaurant'?'Ресторан POS':'Ресепшн';
function reportContent(r,showBalances=true){
 const rows=values=>table(['Төрөл','Дүн'],Object.entries(values||{}).map(([k,v])=>[esc(k),money(v)]));
 const stateText=Object.entries(r.unitStates||{}).map(([k,v])=>'<span>'+esc(k)+' <b>'+v+'</b></span>').join('');
 const kpis=[['Хүлээн авсан төлбөр',r.paidTotal,'Сонгосон хугацаа'],['Буудал',r.hotelPaid??r.paidTotal-r.restaurantPaid,'Хүлээн авсан дүнгээс'],['Ресторан · POS шууд',r.restaurantDirect??0,'Мөнгөн төлбөр'],['Ресторан · өрөөнөөс төлсөн',r.restaurantRoomPaid??r.restaurantPaid,'Мөнгөн төлбөр'],['Өрөөнд бичсэн POS',r.roomTransferTotal??0,'Мөнгөн бус'],['Нэмэлт үйлчилгээ',r.serviceNet,'Бичилт − буцаалт']];
 return (r.snapshotVersion===8?'':'<p class="fd-note">Хуучин V7 хадгалсан тайлан · Шууд POS болон данс/зочны шинэ дэлгэрэнгүй байхгүй. 0 гэж харагдах шинэ ангилал нь баталгаатай 0 орлого гэсэн үг биш.</p>')+'<div class="fd-report-kpis fd-v8-kpis">'+kpis.map(([l,v,n])=>'<article><small>'+l+'</small><strong>'+money(v)+'</strong><span>'+n+'</span></article>').join('')+'</div>'+
 '<div class="fd-report-two"><section><h3>Төлбөрийн хэлбэр</h3>'+reportBars(r.byMethod||{})+'</section><section><h3>Үйлчилгээний бичилт</h3>'+reportBars(Object.fromEntries(Object.entries(r.byCategory||{}).map(([k,v])=>[categoryNames[k],v])))+'</section></div>'+
 '<section class="fd-report-section fd-report-daily"><h3>Өдөр тутмын төлбөрийн орлого</h3>'+reportDayRows(r)+'</section>'+
 '<section class="fd-report-section fd-report-accounts"><h3>Касс / ажилтны демо аккаунтаар</h3>'+rows(r.byAccount)+'<p class="fd-muted">Тодорхойгүй ажилтан нь хуучин бүртгэл; бодит банкны данс биш.</p><h3>Төлбөрийн хэлбэр</h3>'+rows(r.byMethod)+'</section>'+
 '<section class="fd-report-section fd-report-rooms"><h3>Өрөөгөөр хүлээн авсан төлбөр</h3>'+rows(r.byRoom)+'<p class="fd-muted">POS-ийн шууд төлбөр өрөөтэй холбоогүй.</p></section>'+
 '<section class="fd-report-section fd-report-guests"><h3>Зочин / захиалгаар хүлээн авсан төлбөр</h3>'+table(['Зочин','Захиалгын №','Өрөө','Дүн'],(r.byGuest||[]).map(x=>[esc(x.guest),esc(x.ref),esc(x.room),money(x.amount)]))+'<p class="fd-muted">Ижил нэртэй зочдыг захиалгын дугаараар салгав.</p></section>'+
 '<section class="fd-report-section fd-report-transactions"><h3>Хүлээн авсан төлбөрийн гүйлгээ</h3>'+table(['Огноо','Касс','Өрөө / зочин','Ажилтан','Арга','Нийт','Үүнээс ресторан'],(r.payments||[]).map(x=>[esc(x.date),esc(receivedSource(x)),esc(x.room)+' · '+esc(x.guest||'—')+(x.legacyLabel?'<small> * Одоогийн нэр / өрөө</small>':''),esc(x.account||'—'),esc(x.method),money(x.amount),money(x.restaurant)]))+'</section>'+
 '<section class="fd-report-section fd-report-transactions"><h3>Нэмэлт үйлчилгээний гүйлгээ · мөнгөн бус</h3>'+table(['Огноо','Өрөө','Төрөл','Үйлчилгээ','Дүн'],(r.movements||[]).map(x=>[esc(x.date),esc(x.room),esc(categoryNames[x.category]),esc(x.name),money(x.amount)]))+'</section>'+
 '<section class="fd-report-section fd-report-transactions"><h3>POS → өрөөний тооцоо · мөнгө хүлээн аваагүй</h3>'+table(['Огноо','Өрөө','Захиалга','Дүн','Холбоос'],(r.transfers||[]).map(x=>[esc(x.date),esc(x.room),esc(x.id),money(x.amount),x.matched?'Тулгасан':'Зөрүүтэй']))+'<p>Бүртгэл: '+money(r.roomTransferTotal??0)+' · Тулгасан: '+money(r.roomTransferMatched??0)+'</p></section>'+
 '<section class="fd-report-section fd-report-exceptions"><h3>Дүнд оруулаагүй / тулгах мэдээлэл · '+(r.exceptions||[]).length+'</h3>'+table(['Огноо','Шалтгаан','Дугаар','Дүн'],(r.exceptions||[]).map(x=>[esc(x.date),esc(x.kind),esc(x.ref),money(x.amount)]))+'<p class="fd-muted">Эдгээр дүн давхардаж болзошгүй, баримтгүй тул мөнгөн орлогод нэмж тооцоогүй.</p></section>'+
 (showBalances?'<section class="fd-report-section fd-report-balances"><div class="fd-detail-title"><h3>Өрөөний одоогийн үлдэгдэл</h3><strong>'+money(r.balanceTotal)+'</strong></div><p class="fd-muted">Хадгалсан үеийн төлөв (ирээдүйн захиалгыг багтаана); тухайн хугацааны орлого эсвэл хугацаа хэтэрсэн авлага биш. Үүнээс рестораны үлдэгдэл '+money(r.restaurantOutstanding??0)+'</p><div class="fd-report-states">'+stateText+'</div>'+table(['Өрөө','Зочин','Төлөв','Нийт','Төлсөн','Үлдэгдэл','Үүнээс ресторан'],(r.balances||[]).map(x=>[esc(x.room),esc(x.guest||'—'),esc(x.state),money(x.total),money(x.paid),money(x.balance),money(x.restaurantOutstanding??0)]))+'</section>':'');
}
// Reception shift paper report. Temporary template; no server, payment or digital signature.
let paperDraft=null,paperReady=null;
const paperTime=t=>new Date(t+8*3600000).toISOString().slice(0,16);
const paperStamp=s=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)?Date.parse(s+':00+08:00'):NaN;
const paperWorkers=()=>demoRole==='manager'?[roleProfiles.reception.user,roleProfiles.manager.user]:[actor()];
function paperOpen(){
 if(!permitted())return;
 paperDraft=paperReady=null;
 const end=paperTime(Math.floor(Date.now()/60000)*60000+60000),start=paperTime(Date.now()).slice(0,10)+'T00:00';
 panel('Ээлжийн цаасан тайлан · Татах цонх','<div class="fd-paper-work"><div class="fd-eyebrow">LANDMARK HOTEL / RECEPTION SHIFT REPORT</div><h3>1. Ээлжийн хугацаа сонгох</h3><p class="fd-muted">Түр A4 загвар. Албан ёсны тэмплэйт ирсний дараа зөвхөн хэвлэгдэх загварыг солино.</p><div class="fd-reg-grid"><label class="fd-reg-field">Ээлж эхэлсэн<input id="fdPaperStart" type="datetime-local" value="'+start+'"></label><label class="fd-reg-field">Ээлж дууссан<input id="fdPaperEnd" type="datetime-local" value="'+end+'"></label><label class="fd-reg-field">Ресепшний демо эрх<select id="fdPaperWorker">'+paperWorkers().map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'</select></label></div><p class="fd-muted">Улаанбаатарын цаг · Ээлж 24 цагаас хэтрэхгүй. Сонгосон ажилтны бүртгэсэн төлбөрийг тусад нь тооцно.</p><div class="fd-paper-controls">'+clickable('Тайлан харах','FrontDesk.paperPrepare()','primary')+'</div></div>',true);
}
function paperSnapshot(start,end,worker){
 const a=paperStamp(start),b=paperStamp(end);
 if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b||b-a>86400000||b>Math.floor(Date.now()/60000)*60000+60000||paperTime(a)!==start||paperTime(b)!==end||!paperWorkers().includes(worker))throw Error('Огноо, ээлжийн хугацаа эсвэл ажилтны эрхийг шалгана уу.');
 const payments=[],movements=[];let unassigned=0;
 const inRange=raw=>{const t=Date.parse(raw);return Number.isFinite(t)&&t>=a&&t<b};
 const relevant=x=>x.by===worker&&inRange(x.at);
 for(const booking of bookings()){
  for(const p of payList(booking)){
   if((!p.by||!Number.isFinite(Date.parse(p.at)))&&p.date>=start.slice(0,10)&&p.date<=end.slice(0,10)){unassigned++;continue;}
   if(relevant(p)){
    const amount=Number(p.amount),restaurant=Number(p.restaurantAmount||0);
    if(!demoMethods.includes(p.method)||!validMoney(amount)||!validMoney(restaurant)||restaurant>amount){unassigned++;continue;}
    payments.push({id:String(p.id),at:p.at,room:booking.unit,method:p.method,amount,restaurant});
   }
  }
  for(const c of charges(booking)){
   if(c.by===worker&&inRange(c.at))movements.push({at:c.at,room:booking.unit,category:c.category,amount:c.amount});
   if(c.voidBy===worker&&inRange(c.voidAt))movements.push({at:c.voidAt,room:booking.unit,category:c.category,amount:-c.amount});
  }
 }
 const sum=(arr,k)=>arr.reduce((n,x)=>n+Number(x[k]||0),0),total=sum(payments,'amount'),restaurant=sum(payments,'restaurant');
 return {start,end,worker,createdAt:new Date().toISOString(),payments:payments.sort((x,y)=>x.at.localeCompare(y.at)),movements,unassigned,total,restaurant,hotel:total-restaurant,recorded:demoMethods.map(method=>({method,recorded:sum(payments.filter(p=>p.method===method),'amount')})),serviceNet:sum(movements,'amount')};
}
function paperPrepare(){
 if(!permitted())return;
 try{paperDraft=paperSnapshot($('fdPaperStart').value,$('fdPaperEnd').value,$('fdPaperWorker').value);paperReady=null;}catch(e){toast(e.message);return;}
 const r=paperDraft;
 panel('Ээлжийн цаасан тайлан · Тулгах','<div class="fd-paper-work"><div class="fd-eyebrow">2 / 3 · SHIFT RECONCILIATION</div><h3>Тоолсон дүнг оруулна уу</h3><p>'+esc(r.worker)+' · '+esc(r.start.replace('T',' '))+' – '+esc(r.end.replace('T',' '))+'</p><div class="fd-paper-summary"><article><small>Системд бүртгэсэн</small><b>'+money(r.total)+'</b></article><article><small>Үүнээс ресторан</small><b>'+money(r.restaurant)+'</b></article><article><small>Гүйлгээ</small><b>'+r.payments.length+'</b></article></div><div class="fd-paper-table"><table><thead><tr><th>Төлбөрийн арга</th><th>Системийн дүн</th><th>Тоолсон / хуулгын дүн (₮)</th></tr></thead><tbody>'+r.recorded.map((p,i)=>'<tr><td>'+esc(p.method)+'</td><td>'+money(p.recorded)+'</td><td><input inputmode="numeric" type="number" min="0" step="1" id="fdPaperActual'+i+'" aria-label="'+esc(p.method)+' тулгасан дүн" placeholder="Дүн оруулах"></td></tr>').join('')+'</tbody></table></div><label class="fd-reg-field">Зөрүүний тайлбар (зөрүүтэй бол заавал)<textarea id="fdPaperNote" maxlength="240" rows="2" placeholder="Демо тэмдэглэл"></textarea></label>'+(r.unassigned?'<p class="fd-note">'+r.unassigned+' бүртгэлийн цаг/ажилтан/дүн дутуу. Тайланд тооцоогүй, нягтлах шаардлагатай.</p>':'')+'<p class="fd-muted">Бэлэн мөнгийг тоолж, карт/данс/QPay-г баримттай тулгана. Энэ нь ээлжийн хүлээн авсан төлбөр; эхний кассын хөвөгч мөнгө, зарлага болон рестораны тусдаа кассын дүн биш.</p><div class="fd-paper-controls">'+clickable('Буцах','FrontDesk.paperOpen()')+clickable('Урьдчилж харах','FrontDesk.paperReview()','primary')+'</div></div>',true);
}
function paperReview(){
 if(!permitted()||!paperDraft||!paperWorkers().includes(paperDraft.worker))return;
 try{
  const fields=paperDraft.recorded.map((p,i)=>{const raw=$('fdPaperActual'+i).value.trim(),actual=Number(raw);if(!raw||!validMoney(actual))throw Error('Төлбөрийн арга бүрийн бодитоор тулгасан дүнг оруулна уу (байхгүй бол 0).');return{...p,actual,variance:actual-p.recorded};});
  const note=$('fdPaperNote').value.trim().slice(0,240);
  if((fields.some(p=>p.variance!==0)||paperDraft.unassigned)&&!note)throw Error('Зөрүү эсвэл дутуу бүртгэлийн тайлбар заавал оруулна.');
  paperReady={...paperDraft,fields,note,actualTotal:fields.reduce((s,x)=>s+x.actual,0),variance:fields.reduce((s,x)=>s+x.variance,0),reviewedAt:null};
 }catch(e){toast(e.message);return;}
 panel('Ээлжийн цаасан тайлан · Урьдчилсан харагдац','<div class="fd-paper-work"><div class="fd-eyebrow">3 / 3 · REVIEW & DOWNLOAD</div><div class="fd-paper-preview">'+paperDocument(paperReady)+'</div><label class="fd-night-ack"><input id="fdPaperAck" type="checkbox"> Гүйлгээ, төлбөрийн хэлбэр, зөрүү болон тайлбарыг тулган шалгасан.</label><p class="fd-muted">Цаасан дээр гарын үсэг зурна. Энд чеклэх нь цахим гарын үсэг эсвэл Night Audit хаалт болохгүй.</p><div class="fd-paper-controls">'+clickable('Шинээр бэлтгэх','FrontDesk.paperOpen()')+clickable('Шалгасан · Татах цонх','FrontDesk.paperConfirm()','primary')+'</div></div>',true);
}
function paperDocument(r){
 const fmt=s=>esc(s.replace('T',' ')),signed=x=>(x>0?'+':'')+money(x);
 const paymentRows=r.payments.map(p=>'<tr><td>'+esc(paperTime(Date.parse(p.at)).replace('T',' '))+'</td><td>'+esc(p.room)+'</td><td>'+esc(p.method)+'</td><td>'+money(p.amount)+'</td><td>'+money(p.restaurant)+'</td></tr>').join('');
 const cats=Object.entries(categoryNames).map(([k,n])=>[n,r.movements.filter(m=>m.category===k).reduce((s,m)=>s+m.amount,0)]);
 return '<article class="fd-paper-doc"><header><div class="fd-paper-kicker">NOMADIA HOTELS AND RESORTS GROUP</div><h1>LANDMARK HOTEL</h1><h2>Ресепшний ээлжийн тайлан</h2><p class="fd-paper-demo">ДЕМО · ТҮР A4 ЗАГВАР · АЛБАН БАРИМТ БИШ</p></header><div class="fd-paper-meta"><p><b>Ажилтан:</b> '+esc(r.worker)+'</p><p><b>Ээлж:</b> '+fmt(r.start)+' – '+fmt(r.end)+'</p><p><b>Үүсгэсэн:</b> '+esc(paperTime(Date.parse(r.createdAt)).replace('T',' '))+' (ULAT)</p><p><b>Шалгалт:</b> '+(r.reviewedAt?'Демо · '+esc(paperTime(Date.parse(r.reviewedAt)).replace('T',' ')):'Урьдчилсан')+'</p></div><h3>1. Төлбөрийн тулгалт</h3><table><thead><tr><th>Төлбөрийн арга</th><th>Систем</th><th>Тулгасан</th><th>Зөрүү</th></tr></thead><tbody>'+r.fields.map(p=>'<tr><td>'+esc(p.method)+'</td><td>'+money(p.recorded)+'</td><td>'+money(p.actual)+'</td><td>'+signed(p.variance)+'</td></tr>').join('')+'<tr class="fd-paper-total"><th>Нийт</th><th>'+money(r.total)+'</th><th>'+money(r.actualTotal)+'</th><th>'+signed(r.variance)+'</th></tr></tbody></table><p><b>Төлбөрийн задаргаа:</b> Буудал '+money(r.hotel)+' + рестораны өрөөнд шилжсэн төлбөр '+money(r.restaurant)+' = '+money(r.total)+'. Рестораны дүнг дахин нэмж тооцоогүй.</p><h3>2. Үйлчилгээний бичилт</h3><table><tbody>'+cats.map(([n,v])=>'<tr><td>'+esc(n)+'</td><td>'+money(v)+'</td></tr>').join('')+'<tr class="fd-paper-total"><th>Цэвэр бичилт (орсон мөнгө биш)</th><th>'+money(r.serviceNet)+'</th></tr></tbody></table><h3>3. Төлбөрийн гүйлгээ · '+r.payments.length+'</h3><table><thead><tr><th>Цаг</th><th>Өрөө</th><th>Арга</th><th>Нийт</th><th>Үүнээс ресторан</th></tr></thead><tbody>'+(paymentRows||'<tr><td colspan="5">Төлбөр бүртгэгдээгүй.</td></tr>')+'</tbody></table>'+ (r.unassigned?'<p class="fd-paper-demo">Дутуу мэдээлэлтэй '+r.unassigned+' бүртгэл дүнд ороогүй.</p>':'')+'<h3>4. Зөрүүний тэмдэглэл</h3><p class="fd-paper-note">'+esc(r.note||'Зөрүүний тайлбар байхгүй.')+'</p><div class="fd-paper-signatures"><div>Тайлан гаргасан ресепшн<br><br>Нэр: ____________________<br>Гарын үсэг: ______________</div><div>Хүлээн авсан / шалгасан ажилтан<br><br>Нэр: ____________________<br>Гарын үсэг: ______________</div></div><footer>Ээлжийн төлбөрийн тайлан · Нэгдсэн орлогын тайлан, кассын эцсийн үлдэгдэл, Night Audit эсвэл албан цахим гарын үсэг биш. · DRAFT v1</footer></article>';
}
function paperConfirm(){
 if(!permitted()||!paperReady||!paperWorkers().includes(paperReady.worker)||!$('fdPaperAck')?.checked)return toast('Тайланг шалгаснаа тэмдэглэнэ үү.');
 // The review is attached to the previewed numbers, never silently regenerated.
 paperReady={...paperReady,reviewedAt:new Date().toISOString()};
 panel('Ээлжийн цаасан тайлан · Татах / хэвлэх','<div class="fd-paper-work"><div class="fd-paper-status">✓ Демо тайланг тулган шалгасан · Цаасан гарын үсэг хүлээгдэж байна</div><div class="fd-paper-controls">'+clickable('Хэвлэх / PDF','FrontDesk.paperPrint()','primary')+clickable('A4 тайлан татах (HTML)','FrontDesk.paperDownload()')+clickable('CSV татах','FrontDesk.paperCSV()')+clickable('Шинэ тайлан','FrontDesk.paperOpen()')+'</div><div class="fd-paper-preview">'+paperDocument(paperReady)+'</div></div>',true);
}
function paperValid(){return permitted()&&paperReady?.reviewedAt&&paperWorkers().includes(paperReady.worker)&&$('modal')?.hidden===false&&!!document.querySelector('.fd-paper-status')}
function paperPrint(){if(!paperValid())return;document.body.classList.add('printing-fd-paper');try{window.print()}finally{document.body.classList.remove('printing-fd-paper')}}
const paperCSS=`@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;font:12px Arial,'DejaVu Sans',sans-serif;color:#202d38}.fd-paper-doc{max-width:190mm;margin:auto;background:white;padding:4mm}.fd-paper-doc header{text-align:center;border-bottom:2px solid #19344c;padding:8px 0}.fd-paper-doc h1{margin:5px 0;color:#19344c;letter-spacing:2px;font-size:23px}.fd-paper-doc h2{margin:2px 0;font-size:17px}.fd-paper-doc h3{font-size:13px;margin:12px 0 5px;color:#19344c}.fd-paper-kicker,.fd-paper-demo,.fd-paper-doc footer{font-size:10px;color:#626b78}.fd-paper-demo{font-weight:bold}.fd-paper-meta{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}.fd-paper-meta p{margin:6px 0}.fd-paper-doc table{width:100%;border-collapse:collapse;font-size:11px}.fd-paper-doc td,.fd-paper-doc th{border:1px solid #b6c1cb;padding:5px;text-align:left;overflow-wrap:anywhere}.fd-paper-doc th{background:#e9eff4;color:#19344c}.fd-paper-total{font-weight:bold}.fd-paper-doc p{line-height:1.45}.fd-paper-note{min-height:22px;border:1px solid #bcc4cc;padding:7px;white-space:pre-wrap;overflow-wrap:anywhere}.fd-paper-signatures{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0;font-size:11px;break-inside:avoid}.fd-paper-doc footer{border-top:1px solid #c9d2dc;padding-top:8px;line-height:1.4}thead{display:table-header-group}tr{break-inside:avoid}@media screen and (max-width:550px){.fd-paper-meta,.fd-paper-signatures{grid-template-columns:1fr}.fd-paper-doc td,.fd-paper-doc th{padding:3px;font-size:10px}}`;
function paperDownload(){if(!paperValid())return;otaDownload('Landmark-shift-DEMO-'+paperReady.start.slice(0,10)+'.html','<!doctype html><html lang="mn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Landmark · Ээлжийн тайлан</title><style>'+paperCSS+'</style><body>'+paperDocument(paperReady)+'</body></html>','text/html;charset=utf-8')}
function paperCSV(){if(!paperValid())return;const r=paperReady,safe=x=>{let v=String(x??'');if(typeof x!=='number'&&/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};const rows=[['ДЕМО · LANDMARK · Ээлжийн тайлан'],['Ажилтан',r.worker],['Эхлэх',r.start,'Дуусах',r.end],['Төлбөрийн арга','Систем','Тулгасан','Зөрүү'],...r.fields.map(x=>[x.method,x.recorded,x.actual,x.variance]),['Нийт',r.total,r.actualTotal,r.variance],['Буудал',r.hotel,'Ресторан',r.restaurant],['Дутуу бүртгэл',r.unassigned],['Тайлбар',r.note],[],['Цаг','Өрөө','Арга','Нийт','Үүнээс ресторан'],...r.payments.map(p=>[paperTime(Date.parse(p.at)),p.room,p.method,p.amount,p.restaurant])];otaDownload('Landmark-shift-DEMO-'+r.start.slice(0,10)+'.csv','\uFEFF'+rows.map(x=>x.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8')}

function reportPage(){
 if(!reportReadable())return '<p>Тайлан харах эрхгүй.</p>';const readOnly=demoRole==='accountant';let r;try{r=reportSnapshot()}catch(e){return '<p class="fd-muted">'+esc(e.message)+'</p>'}
 const history=(db.fdReports||[]).slice().reverse();
 return '<div class="fd-report" data-report-view="'+esc(FD.reportView)+'"><div class="fd-report-header"><div><div class="fd-eyebrow">FRONT OFFICE / FINANCIAL CONTROL</div><h2>Борлуулалт ба төлбөрийн тайлан</h2><p>Ресепшн · Ресторан POS · Үйлчилгээ · Авлагын төлөв</p></div><div class="fd-report-actions">'+(readOnly?'':clickable('Ээлжийн цаасан тайлан','FrontDesk.paperOpen()','primary'))+clickable('CSV татах','FrontDesk.reportDownload()')+clickable('Хэвлэх / PDF','FrontDesk.reportPrint()')+(readOnly?'':clickable('Тайлан хадгалах','FrontDesk.reportSave()','primary'))+'</div></div>'+
 '<div class="fd-report-presets">'+[['today','Өнөөдөр'],['week','7 хоног'],['month','Энэ сар'],['year','Энэ жил']].map(([k,v])=>'<button type="button" class="btn" onclick="FrontDesk.reportPreset('+quote(k)+')">'+v+'</button>').join('')+'</div>'+
 '<div class="fd-filter fd-report-filter"><label>Эхлэх огноо<input type="date" id="fdReportFrom" value="'+esc(r.start)+'" aria-label="Тайлан эхлэх огноо"></label><label>Дуусах огноо<input type="date" id="fdReportTo" value="'+esc(r.end)+'" aria-label="Тайлан дуусах огноо"></label><button class="btn primary" onclick="FrontDesk.reportApply()">Харах</button><button class="btn" onclick="FrontDesk.reportToday()">Өнөөдөр</button></div>'+
 '<div class="fd-report-note">Демо · Хүлээн авсан мөнгөн төлбөрийг л орлого гэж тооцов. POS → өрөө, үйлчилгээ, авлага тусдаа. Хаасан өдрийг архиваас уншина.</div><nav class="fd-report-nav" aria-label="Тайлангийн харагдац">'+[['summary','Хураангуй'],['transactions','Гүйлгээ'],['accounts','Данс / ажилтан'],['rooms','Өрөөгөөр'],['guests','Зочноор'],['balances','Өрөөний үлдэгдэл'],['exceptions','Тулгах мэдээлэл ('+r.exceptions.length+')'],['saved','Хадгалсан ('+history.length+')']].map(([k,label])=>'<button type="button" aria-pressed="'+(k===FD.reportView)+'" onclick="FrontDesk.reportView('+quote(k)+')">'+label+'</button>').join('')+'</nav>'+reportContent(r)+
 '<section class="fd-report-section fd-report-saved"><div class="fd-detail-title"><h3>Хадгалсан тайлангууд</h3><small>'+history.length+' тайлан</small></div>'+(history.length?table(['Хугацаа','Хадгалсан','Хүлээн авсан төлбөр','Үлдэгдэл','Үйлдэл'],history.map(x=>[esc(x.start)+' → '+esc(x.end),esc(new Date(x.createdAt).toLocaleString('mn-MN',{timeZone:'Asia/Ulaanbaatar'})),money(x.paidTotal),money(x.balanceTotal),fdbtn('Нээх','savedReport',x.id)+fdbtn('CSV','savedCSV',x.id)])):'<p class="fd-muted">Тайлан хадгалах товчоор одоогийн үр дүнг хадгална.</p>')+'</section></div>';
}
function financePage(){return reportReadable()?'<div class="front-desk fd-panel fd-finance">'+reportPage()+nightArchive()+'</div>':'<div class="empty">Санхүүгийн тайлан харах эрхгүй.</div>'}
function reportApply(){
 if(!reportReadable())return;const a=$('fdReportFrom').value,b=$('fdReportTo').value;
 try{reportSnapshot(a,b);FD.reportStart=a;FD.reportEnd=b;render()}catch(e){toast(e.message)}
}
function reportToday(){if(!reportReadable())return;FD.reportStart=FD.reportEnd=today();render()}
function reportSave(){
 if(!permitted()||demoRole==='accountant')return;
 try{
  const r=reportSnapshot(),saved={...r,id:id(),savedBy:actor()};const next={...db,fdReports:[...(db.fdReports||[]),saved]};
  if(next.fdReports.length>100)throw Error('100 тайлан хадгалсан. CSV-ээр татаж авна уу.');
  localStorage.setItem(key,JSON.stringify(next));db=next;FD.reportView='saved';render();toast('Тайлангийн дүн хадгалагдлаа.');
 }catch(e){toast('Тайлан хадгалагдсангүй: '+e.message)}
}
const savedReportById=i=>(db.fdReports||[]).find(r=>r.id===i);
function downloadRows(name,rows){
 const safe=x=>{let v=String(x??'');if(/^[\s]*[=+@-]/.test(v)&&typeof x!=='number')v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 otaDownload(name,'\uFEFF'+rows.map(row=>row.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
function salesReportRows(r){
 return [['LANDMARK HOTEL · Демо борлуулалт ба төлбөрийн тайлан'],['Эхлэх',r.start,'Дуусах',r.end],['Хадгалсан үе',r.createdAt],['Хүлээн авсан төлбөр',r.paidTotal],['Буудлын төлбөр',r.hotelPaid??r.paidTotal-r.restaurantPaid],['Ресторан POS шууд',r.restaurantDirect??0],['Ресторан өрөөнөөс төлсөн',r.restaurantRoomPaid??r.restaurantPaid],['POS өрөөнд бичсэн · мөнгөн бус',r.roomTransferTotal??0],['Нэмэлт үйлчилгээний цэвэр бичилт',r.serviceNet],[],['Төлбөрийн арга','Дүн'],...Object.entries(r.byMethod||{}),[],['Данс/ажилтан','Дүн'],...Object.entries(r.byAccount||{}),[],['Өрөө','Дүн'],...Object.entries(r.byRoom||{}),[],['Зочин','Захиалга','Өрөө','Дүн'],...(r.byGuest||[]).map(x=>[x.guest,x.ref,x.room,x.amount]),[],['Үйлчилгээний төрөл','Дүн'],...Object.entries(r.byCategory||{}).map(([k,v])=>[categoryNames[k],v]),[],['Огноо','Касс','Өрөө','Зочин','Данс/ажилтан','Арга','Дүн','Үүнээс ресторан','Захиалга','Түүхэн тэмдэглэл'],...(r.payments||[]).map(x=>[x.date,receivedSource(x),x.room,x.guest,x.account,x.method,x.amount,x.restaurant,x.ref,x.legacyLabel?'Одоогийн нэр/өрөө; анхны утга хадгалагдаагүй':'']),[],['Огноо','Өрөө','Төрөл','Үйлчилгээ','Дүн'],...(r.movements||[]).map(x=>[x.date,x.room,categoryNames[x.category],x.name,x.amount]),[],['POS → Өрөө · мөнгөн бус'],['Огноо','Өрөө','POS №','Дүн','Холбоос'],...(r.transfers||[]).map(x=>[x.date,x.room,x.id,x.amount,x.matched?'Тулгасан':'Зөрүүтэй']),[],['Хадгалсан үеийн өрөөний үлдэгдэл',r.balanceTotal,'Үүнээс ресторан',r.restaurantOutstanding??0],['Өрөө','Зочин','Төлөв','Өрөөний төлбөр','Нэмэлт','Хөнгөлөлт','Нийт','Төлсөн','Үлдэгдэл','Рестораны үлдэгдэл'],...(r.balances||[]).map(x=>[x.room,x.guest,x.state,x.roomTotal,x.extra,x.discount,x.total,x.paid,x.balance,x.restaurantOutstanding??0]),[],['Дүнд оруулаагүй / тулгах мэдээлэл'],['Огноо','Шалтгаан','Дугаар','Дүн'],...(r.exceptions||[]).map(x=>[x.date,x.kind,x.ref,x.amount])];
}
function reportCSV(r){if(reportReadable()&&r)downloadRows('Landmark-report-'+r.start+'-to-'+r.end+'.csv',salesReportRows(r))}
function reportPrint(r){
 if(!reportReadable())return;if(!r)r=reportSnapshot();
 panel('Борлуулалт ба төлбөрийн тайлан','<div class="fd-report-print"><header><h2>LANDMARK HOTEL / RESTAURANT</h2><p>Борлуулалт ба төлбөрийн тайлан · Демо</p><strong>'+esc(r.start)+' — '+esc(r.end)+'</strong></header>'+reportContent(r)+'</div>'+clickable('Хэвлэх / PDF','FrontDesk.printReport()','primary'),true);
}
function savedReport(i){const r=savedReportById(i);if(reportReadable()&&r)reportPrint(r)}
// Safe business-day close; browser-only snapshots. Email is never sent.
const nightDate=()=>db.fdBusinessDate||today();
const nightList=()=>db.fdNightAudits||[];
function nightPreview(){
 const d=nightDate(),r=reportSnapshot(d,d),bs=bookings(),arrivals=bs.filter(b=>b.start===d),departures=bs.filter(b=>b.end===d);
 return {date:d,report:r,arrivals:arrivals.length,departures:departures.length,inHouse:bs.filter(b=>b.state==='Байрлаж буй').length,pendingArrivals:arrivals.filter(b=>b.state==='Баталгаажсан').length,pendingDepartures:departures.filter(b=>b.state==='Байрлаж буй').length,methods:['frontdesk','restaurant'].flatMap(source=>demoMethods.map(method=>({source,method,recorded:r.payments.filter(x=>x.source===source&&x.method===method).reduce((v,x)=>v+x.amount,0)})))};
}
const auditAbs=n=>n.absoluteVariance??(n.reconciled||[]).reduce((v,x)=>v+Math.abs(x.counted-x.recorded),0);
const auditSource=x=>x.source==='restaurant'?'Ресторан POS':x.source==='frontdesk'?'Ресепшн':'Хуучин нэгтгэл';
function nightArchive(){
 if(!reportReadable())return '';
 return '<section class="fd-report-section fd-night-archive"><h3>Өдөр хаалтын архив · Өөрчлөгдөхгүй</h3>'+(nightList().length?table(['Огноо','Хүлээн авсан төлбөр','Цэвэр зөрүү','Абсолют зөрүү','Төлөв','Тайлан'],nightList().slice().reverse().map(x=>[esc(x.date),money(x.report.paidTotal),money(x.variance),money(auditAbs(x)),'Хаасан · Демо',fdbtn('Тайлан','nightOpen',x.date)+fdbtn('CSV','nightCSV',x.date)])):'<p class="fd-muted">Хаалт хийгдээгүй.</p>')+'</section>';
}
function nightPage(){
 if(!permitted())return '<p class="fd-muted">Өдөр хаалтын эрхгүй.</p>';
 const n=nightPreview(),last=nightList().at(-1),future=n.date>today(),r=n.report,unmatched=(r.transfers||[]).filter(x=>!x.matched).length;
 return '<div class="fd-report"><div class="fd-report-header"><div><div class="fd-eyebrow">FRONT DESK / BUSINESS DATE</div><h2>Night audit · Өдрийн хаалт</h2><p>Ажлын огноо: <b>'+esc(n.date)+'</b> · Демо горим</p></div><span class="fd-day-lock '+(financialPostingOpen()?'open':'locked')+'">'+(financialPostingOpen()?'Нээлттэй':'Мөнгөн бичилт түгжээтэй')+'</span></div><div class="fd-note">Бодит төлбөр, системийн огноо, мэйл өөрчлөгдөхгүй. Хүлээн авсан цэвэр төлбөрийг тус бүрээр тулгана; кассын эхний мөнгө, зарлага биш. Хаасан өдрийн шинэ мөнгөн бичилт түгжигдэнэ.</div>'+
 '<div class="fd-report-kpis fd-v8-kpis">'+[['Хүлээн авсан төлбөр',money(r.paidTotal)],['Ресторан POS шууд',money(r.restaurantDirect)],['Өрөөнд бичсэн · мөнгөн бус',money(r.roomTransferTotal)],['Өрөөний үлдэгдэл',money(r.balanceTotal)],['Ирэх / гарах',n.arrivals+' / '+n.departures],['Байрлаж буй',n.inHouse]].map(([k,v])=>'<article><small>'+k+'</small><strong>'+v+'</strong></article>').join('')+'</div>'+
 (future?'<section class="fd-report-section"><h3>Өнөөдрийн хаалт дууссан</h3><p>Дараагийн ажлын өдөр '+esc(n.date)+' хүртэл төлбөр, POS шилжүүлэлт, шинэ мөнгөн бичилт хийхгүй.</p></section>':
 '<section class="fd-report-section"><h3>1. Хүлээгдэж буй бүртгэл ба мөнгөн бус тулгалт</h3><p>Ирээгүй: '+n.pendingArrivals+' · Гараагүй: '+n.pendingDepartures+' · Үлдэгдэл: '+money(r.balanceTotal)+' · Үүнээс ресторан: '+money(r.restaurantOutstanding)+'</p><p>POS өрөөний бичилт: '+r.transfers.length+' · Тулгасан '+money(r.roomTransferMatched)+' · Зөрүүтэй '+unmatched+' · Дүнд оруулаагүй мэдээлэл '+r.exceptions.length+'</p>'+
 table(['POS дугаар','Өрөө','Дүн','Холбоос'],r.transfers.map(x=>[esc(x.id),esc(x.room),money(x.amount),x.matched?'Тулгасан':'Зөрүүтэй']))+
 '<label class="fd-night-ack"><input type="checkbox" id="fdNightAck"> Ирэх/гарах хүлээлт, авлага, өрөөнд бичилт ба баримтгүй мэдээллийг шалгасан.</label><p class="fd-muted">Үлдэгдэл = энэ мөчийн идэвхтэй төлбөрийн үлдэгдэл; ирээдүйн захиалга багтана.</p></section>'+
 '<section class="fd-report-section"><h3>2. Касс / төлбөрийн арга тус бүрийн тулгалт</h3><p class="fd-muted">Кассын төлбөр, банкны хуулгын бодитоор тулгасан цэвэр дүнг оруулна уу; байхгүй бол 0.</p><div class="fd-reg-grid">'+n.methods.map((v,i)=>'<label class="fd-reg-field">'+esc(auditSource(v))+' · '+esc(v.method)+' · бүртгэсэн '+money(v.recorded)+'<input type="number" step="1" min="0" id="fdNightCount'+i+'" placeholder="Дүн оруулах" aria-label="'+esc(auditSource(v)+' '+v.method)+' тулгасан дүн"></label>').join('')+'</div><label class="fd-reg-field">Зөрүү / баримтгүй мэдээллийн тэмдэглэл<input id="fdNightReason" placeholder="Шалтгаан, тайлбар" maxlength="240"></label><p class="fd-muted">Аль нэг аргын зөрүү гарвал нийлбэр 0 байсан ч удирдлагын тайлбар шаардлагатай.</p>'+clickable('Өдрийг тулгаж хаах','FrontDesk.nightClose()','primary')+'</section>')+
 nightArchive()+'<section class="fd-report-section"><h3>Мэйл тайлан</h3><p>Автомат мэйл хараахан идэвхгүй. Бодит ажилтны системд тайлангийн хүлээн авагч, илгээх цаг тохируулна.</p>'+(last?'<p><b>Гарчиг:</b> Landmark Hotel · Night audit · '+esc(last.date)+'</p>'+fdbtn('Мэйл тайлангийн жишээ','nightOpen',last.date):'')+'</section></div>';
}
function nightClose(){
 if(!permitted()||demoRole==='accountant')return;
 try{
  const n=nightPreview();if(n.date>today())throw Error('Ирээдүйн өдрийг хаах боломжгүй.');if(nightList().some(x=>x.date===n.date))throw Error('Энэ өдрийг аль хэдийн хаасан.');if(!$('fdNightAck').checked)throw Error('Ирэх/гарах, авлага, мөнгөн бус тулгалтыг шалгаснаа тэмдэглэнэ үү.');
  const reconciled=n.methods.map((x,i)=>{const raw=String($('fdNightCount'+i).value??'').trim(),counted=Number(raw);if(!raw||!validMoney(counted))throw Error('Арга бүрийн бодитоор тулгасан дүнг оруулна уу (байхгүй бол 0).');return {...x,counted,variance:counted-x.recorded};});
  const variance=reconciled.reduce((v,x)=>v+x.variance,0),absoluteVariance=reconciled.reduce((v,x)=>v+Math.abs(x.variance),0),unmatched=n.report.transfers.some(x=>!x.matched),reason=$('fdNightReason').value.trim().slice(0,240);
  if((absoluteVariance||unmatched)&&(demoRole!=='manager'||!reason))throw Error('Арга / POS холбоосын зөрүү гарсан бол удирдлага шалтгаан баталгаажуулна.');
  if(n.report.exceptions.length&&!reason)throw Error('Дүнд оруулаагүй бүртгэлийг тайлбарлана уу.');
  if(!confirm(n.date+' өдрийн демо хаалт хийж өрөө, төлбөрийн тайланг хадгалах уу?'))return;
  const closed=JSON.parse(JSON.stringify({...n,reconciled,variance,absoluteVariance,reason,closedAt:new Date().toISOString(),closedBy:actor(),email:'disabled'}));
  const next={...db,fdBusinessDate:shiftDay(n.date,1),fdNightAudits:[...nightList(),closed]};
  if(next.fdNightAudits.length>100)throw Error('100 демо хаалт хадгалсан. Тайлангаа экспортлоно уу.');
  localStorage.setItem(key,JSON.stringify(next));db=next;render();toast('Өдрийн демо хаалт хадгалагдлаа. Мэйл илгээгээгүй.');
 }catch(e){toast(e.message)}
}
function nightOpen(date){
 const n=nightList().find(x=>x.date===date);if(!n||!reportReadable())return;
 const content='<div class="fd-folio fd-report-print"><h2>LANDMARK HOTEL · NIGHT AUDIT</h2><p>ДЕМО · '+esc(date)+' · '+esc(n.closedBy||'—')+' · '+esc(n.closedAt||'—')+'</p>'+table(['Касс','Төлбөрийн арга','Бүртгэсэн','Тоолсон','Зөрүү'],n.reconciled.map(x=>[esc(auditSource(x)),esc(x.method),money(x.recorded),money(x.counted),money(x.counted-x.recorded)]))+
 '<p>Ирэх '+n.arrivals+' · Гарах '+n.departures+' · Байрлаж буй '+n.inHouse+'</p><p>Ирээгүй '+n.pendingArrivals+' · Гараагүй '+n.pendingDepartures+'</p><p>Хүлээн авсан төлбөр: <b>'+money(n.report.paidTotal)+'</b> · Үлдэгдэл '+money(n.report.balanceTotal)+'</p><p>Цэвэр зөрүү: '+money(n.variance)+' · Абсолют зөрүү: '+money(auditAbs(n))+'</p><p>Тайлбар: '+esc(n.reason||'Зөрүүгүй')+'</p><p>Мэйл: илгээгээгүй · зөвхөн жишээ.</p>'+reportContent(n.report)+'</div>';
 panel('Өдрийн хаалтын тайлан',content+clickable('Хэвлэх / PDF','FrontDesk.printReport()','primary')+fdbtn('CSV татах','nightCSV',n.date),true);
}
function nightCSV(date){
 const n=nightList().find(x=>x.date===date);if(!n||!reportReadable())return;
 downloadRows('Landmark-night-audit-DEMO-'+n.date+'.csv',[['LANDMARK · NIGHT AUDIT · ДЕМО',n.date],['Хаасан',n.closedAt,n.closedBy],['Касс','Төлбөрийн арга','Бүртгэсэн','Тулгасан','Зөрүү'],...n.reconciled.map(x=>[auditSource(x),x.method,x.recorded,x.counted,x.counted-x.recorded]),['Цэвэр зөрүү',n.variance,'Абсолют зөрүү',auditAbs(n)],['Тайлбар',n.reason],[],...salesReportRows(n.report)]);
}
function exportLedger(){if(!permitted())return;if(FD.view==='reports')return reportCSV(reportSnapshot());if(FD.view==='rooms')return exportRooms(HOTEL);if(FD.view==='night')return toast('Night audit-ийн архивлах тайланг нээж хэвлэнэ.');const safe=v=>{let s=String(v??'');if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};let rows=[['Өрөө','Зочин','Ирэх','Гарах','Төлөв','Өрөөний төлбөр','Минибар','Угаалга','Ресторан','Нэмэлт үйлчилгээ','Хөнгөлөлт','Нийт','Төлсөн','Үлдэгдэл'],...bookings().map(b=>[b.unit,b.name,b.start,b.end,b.state,roomTotal(b),categoryTotal(b,'minibar'),categoryTotal(b,'laundry'),categoryTotal(b,'restaurant'),categoryTotal(b,'service'),discountTotal(b),b.total,paid(b),balance(b)])];if(FD.view==='history')rows=[['Огноо','Ажилтан','Өрөө','Үйлдэл'],...(db.pmsHistory||[]).filter(x=>x.branch===HOTEL).map(x=>[x.at,x.actor,x.unit,x.action])];otaDownload('landmark-frontdesk-DEMO.csv','\uFEFF'+rows.map(r=>r.map(safe).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
otaOverlap=function(branch,unit,start,end){return OLD.overlap(branch,unit,start,end)||branch===HOTEL&&(db.fdBlocks||[]).some(x=>x.unit===unit&&x.start<end&&x.end>start)};
getUnitState=function(u){return u?.branch===HOTEL&&block(u.name)?'Засвартай':OLD.state(u)};
if(!roomStates.includes('Засвартай')){roomStates.push('Засвартай');roomStateColors.push('#8c5960');roomStateClass.push('external');roomLabels.push('Засвартай')}
bookingPage=function(branch){return branch===HOTEL?frontPage():OLD.page(branch)};
roomAction=function(branch,n){return branch===HOTEL?open(n):OLD.room(branch,n)};
newBooking=function(branch,n){return branch===HOTEL?register(n):OLD.newBooking(branch,n)};
checkout=function(i){return byId(i)?checkoutHotel(i):OLD.checkout(i)};
const prevCancel=cancelBooking;cancelBooking=function(i){return byId(i)?cancel(i):prevCancel(i)};
window.FrontDesk={financePage,financialPostingOpen,nightCSV,paperOpen,paperPrepare,paperReview,paperConfirm,paperDownload,paperCSV,paperPrint,reportPreset,calendarSet,calendarMove,calendarSpan:n=>{if(['7','14'].includes(String(n))){FD.calendarDays=Number(n);render()}},calendarBook:s=>{const [n,d]=s.split('|');if(room(n)&&validOTADate(d)&&d>=today())register(n,false,d)},reportView:v=>{if(reportReadable()&&['summary','transactions','accounts','rooms','guests','balances','exceptions','saved'].includes(v)){FD.reportView=v;render()}},guestTab:s=>{const [i,t]=s.split('|');guest(i,t)},guestPayment:i=>guest(i,'payment'),reportApply,reportToday,reportSave,reportPrint:()=>reportPrint(),savedReport,savedCSV:i=>reportCSV(savedReportById(i)),reportDownload:()=>{if(reportReadable())reportCSV(reportSnapshot())},printReport:()=>{if(!reportReadable())return;document.body.classList.add('printing-fd-report');try{window.print()}finally{document.body.classList.remove('printing-fd-report')}},printFolio:()=>{if(!permitted())return;document.body.classList.add('printing-folio');try{window.print()}finally{document.body.classList.remove('printing-folio')}},minibar:i=>charge(i,'minibar'),laundry:i=>charge(i,'laundry'),restaurantCharge:i=>charge(i,'restaurant'),service:i=>charge(i,'service'),voidCharge,discount,chargeRoomPOS,open,guest,booking:n=>register(n),walkin:n=>register(n,true),registerStep,registerAddService,registerRemoveService,registerConfirm,registerCancel,nightClose,nightOpen,edit,duration,move,pay:payment,checkout:checkoutHotel,cancel,block:blockRoom,unblock,folio,view:setView,filter:updateFilters,reset:()=>{Object.assign(FD,{floor:'all',type:'all',state:'all',query:''});render()},checkin:i=>{checkin(i);closeModal()},export:exportLedger};
})();

