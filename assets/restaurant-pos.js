/* Landmark Restaurant floor plan, guest QR menu and reviewed handoff. */
let posSeat='shared', guestIncoming=null;
const floorLabels={vacant:'Чөлөөтэй',occupied:'Үйлчлүүлж буй',reserved:'Захиалсан',cleaning:'Цэвэрлэх'};
const floorPalette={vacant:'green',occupied:'blue',reserved:'amber',cleaning:'gray'};
function tableDefinition(t){let basic=LandmarkMenu.tables.find(x=>x.id===t);if(!basic)return null;let m=db.posTableMeta?.[t]||{};return {...basic,seats:Number.isInteger(m.seats)&&m.seats>=2&&m.seats<=10?m.seats:basic.seats,state:floorLabels[m.state]?m.state:'vacant',note:typeof m.note==='string'?m.note:''}}
function tableState(t){return db.posOrders.some(o=>o.table===t&&o.status==='open')?'occupied':tableDefinition(t)?.state||'vacant'}
function seatLabel(s){return s&&s!=='shared'?'Суудал '+s:'Нийтийн'}
function tableShape(t){
 const n=t.seats,top=Math.ceil(n/2),bottom=Math.floor(n/2),chairs=k=>Array.from({length:k},()=>'<span class="floor-seat"></span>').join('');
 return '<div class="floor-furniture"><div class="chair-row">'+chairs(top)+'</div><div class="floor-desk '+(n===2?'round-desk':'')+'"><b>'+String(t.id).padStart(2,'0')+'</b><span>'+n+' суудал</span></div><div class="chair-row">'+chairs(bottom)+'</div></div>';
}
function restaurantFloor(){
 const tables=LandmarkMenu.tables.map(t=>tableDefinition(t.id)), counts=Object.keys(floorLabels).map(st=>'<span class="floor-legend-item"><i class="floor-dot '+floorPalette[st]+'"></i>'+floorLabels[st]+' <b>'+tables.filter(t=>tableState(t.id)===st).length+'</b></span>').join('');
 const cards=area=>tables.filter(t=>t.area===area).map(t=>{let state=tableState(t.id),o=db.posOrders.find(x=>x.table===t.id&&x.status==='open');return '<button type="button" class="floor-table-card '+floorPalette[state]+(posTable===t.id?' selected':'')+'" aria-label="Ширээ '+t.id+' · '+t.seats+' суудал · '+floorLabels[state]+'" onclick="chooseTable(&quot;'+t.id+'&quot;)">'+tableShape(t)+'<span class="floor-status"><i class="floor-dot '+floorPalette[state]+'"></i>'+floorLabels[state]+'</span><small>'+ (o?money(Math.max(0,posTotal(o)-(o.discount||0))):t.note?esc(t.note):'Захиалга нээх')+'</small>'+serviceBadge(t.id)+'</button>'}).join('');
 return '<section class="panel floor-panel"><div class="sectionhead floor-head"><div><h2>Рестораны танхим</h2><p class="subtle">Ширээ сонгож захиалга бичнэ · Түр зохион байгуулалт</p></div><button class="btn" onclick="posTab=&quot;qr&quot;;render()">QR меню</button></div><div class="floor-legend">'+counts+'</div><div class="floor-plan"><section class="floor-zone"><div class="zone-header"><h3>Үндсэн танхим</h3><small>8 ширээ</small></div><div class="floor-tables">'+cards('Үндсэн танхим')+'</div></section><section class="floor-zone"><div class="zone-header"><h3>Цонхны хэсэг</h3><small>4 ширээ</small></div><div class="floor-tables">'+cards('Цонхны хэсэг')+'</div></section><aside class="floor-takeaway"><div><b>Авч явах захиалга</b><small>Ширээ эзлэхгүй захиалга бүртгэнэ.</small></div><button class="btn primary" onclick="chooseTable(&quot;takeaway&quot;)">Захиалга нээх</button></aside></div></section>';
}
function restaurantSeatPanel(){
 const t=tableDefinition(posTable);if(!t)return '';
 const active=tableState(t.id),chosen=posSeat==='shared'||Number(posSeat)<=t.seats;
 if(!chosen)posSeat='shared';
 const seats=['shared',...Array.from({length:t.seats},(_,i)=>String(i+1))];
 return '<div class="pos-seat-panel"><div class="sectionhead"><div><h3>'+tableLabel(posTable)+' · '+t.seats+' суудал</h3><small>'+floorLabels[active]+'</small></div><div class="actions"><button class="btn" onclick="editTableSettings()">Төлөв / суудал</button><button class="btn" onclick="posTab=&quot;qr&quot;;render()">QR меню</button></div></div><div class="pos-seat-row">'+seats.map(s=>'<button type="button" class="pos-seat-chip '+(s===posSeat?'chosen':'')+'" aria-pressed="'+(posSeat===s)+'" onclick="chooseSeat(&quot;'+s+'&quot;)">'+(s==='shared'?'Нийтийн':seatLabel(s))+'</button>').join('')+'</div><small>Сонгосон суудалд хоол бүртгэгдэнэ.</small></div>';
}
function chooseSeat(s){const t=tableDefinition(posTable);if(!t||!(s==='shared'||/^[1-9][0-9]?$/.test(s)&&Number(s)<=t.seats))return;posSeat=s;render()}
function editTableSettings(){
 const t=tableDefinition(posTable);if(!canBranch(branches[1])||!t)return;
 const isAdmin=demoRole==='manager';
 const fields=[field('state','Төлөв','select',floorLabels[tableState(t.id)],Object.values(floorLabels)),field('note','Тэмдэглэл / захиалгын цаг (заавал биш)','text',t.note||'—')];if(isAdmin)fields.push(field('seats','Суудлын тоо','number',t.seats));
 modal('Ширээ '+t.id+' · Тохиргоо',fields,f=>{let state=Object.keys(floorLabels).find(k=>floorLabels[k]===f.state),seats=isAdmin?Number(f.seats):t.seats,note=f.note.trim()==='—'?'':f.note.trim();if(!state||!Number.isInteger(seats)||seats<2||seats>10||note.length>80)throw Error('Суудал 2–10, тэмдэглэл 80 тэмдэгтээс ихгүй байна.');let open=db.posOrders.find(o=>o.table===t.id&&o.status==='open');if(open&&state!=='occupied')throw Error('Энэ ширээнд нээлттэй захиалга байна.');if(open&&open.lines.some(l=>l.seat&&l.seat!=='shared'&&Number(l.seat)>seats))throw Error('Захиалгатай суудлыг хасаж болохгүй.');db.posTableMeta[t.id]={state,note,seats};posCommit('Ширээний тохиргоо хадгалагдлаа.')});
}
function tableQRPage(){
 const items=LandmarkMenu.tables.map(t=>'<article class="qr-table-card" id="qr-table-'+t.id+'"><div class="qr-table-brand"><b>LANDMARK RESTAURANT</b><small>NOMADIA GROUP</small></div><h3>Ширээ '+String(t.id).padStart(2,'0')+'</h3><canvas data-table-qr="'+t.id+'" aria-label="Ширээ '+t.id+' QR меню"></canvas><p>Камераар уншуулж меню үзнэ үү</p><div class="qr-table-actions"><a class="btn" target="_blank" rel="noopener noreferrer" href="'+LandmarkMenu.url(t.id)+'">Меню нээх</a><button class="btn" onclick="printTableQR(&quot;'+t.id+'&quot;)">Хэвлэх</button><button class="btn" onclick="downloadTableQR(&quot;'+t.id+'&quot;)">PNG</button></div></article>').join('');
 return '<section class="panel"><div class="sectionhead"><div><h2>Ширээний QR меню</h2><p class="subtle">Утасны камераар уншуулахад тухайн ширээний меню нээгдэнэ.</p></div><button class="btn primary" onclick="printTableQR()">Бүгдийг хэвлэх</button></div><div class="qr-notice"><b>Туршилтын меню · үйлчлэгчээр баталгаажуулах</b><p>Зочин сонгосон хоолны кодоо гаргана. POS-д код оруулж баталгаажуулна. Автомат сервер дамжуулалт, бодит QPay холбогдоогүй.</p></div><div class="qr-table-grid" id="qrSheet">'+items+'</div></section>';
}
function renderTableQRCodes(){
 document.querySelectorAll('[data-table-qr]').forEach(c=>{try{LandmarkQR.draw(c,LandmarkMenu.url(c.dataset.tableQr),250)}catch(e){c.title='QR үүсгэж чадсангүй'}})
}
function printTableQR(t){
 if(!canBranch(branches[1])||t&&!LandmarkMenu.isTable(t))return;
 const cards=document.querySelectorAll('#qrSheet .qr-table-card');cards.forEach(c=>c.classList.toggle('qr-exclude',!!t&&c.id!=='qr-table-'+t));document.body.classList.add('printing-table-qr');try{window.print()}finally{document.body.classList.remove('printing-table-qr');cards.forEach(c=>c.classList.remove('qr-exclude'))}
}
function downloadTableQR(t){if(!canBranch(branches[1])||!LandmarkMenu.isTable(t))return;let c=document.querySelector('#qr-table-'+t+' canvas');if(!c)return;let a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='landmark-menu-table-'+t+'.png';a.click()}
function guestOrderPanel(){return '<div class="qr-import"><h3>QR менюгийн захиалга авах</h3><p class="subtle">Зочны утсан дээрх кодыг оруулж шалгана.</p><label for="guestOrderInput">Захиалгын код</label><div class="qr-import-row"><input id="guestOrderInput" type="text" maxlength="50" autocomplete="off" autocapitalize="characters" placeholder="LM1-..." aria-label="Захиалгын код"><button class="btn primary" onclick="previewGuestCode()">Шалгах</button><label class="btn qr-file-label">QR зураг унших<input type="file" accept="image/*" capture="environment" onchange="scanGuestQR(this.files[0]);this.value=&quot;&quot;" aria-label="Захиалгын QR зураг"></label></div><div class="subtle" id="guestOrderError" role="status"></div><div id="guestOrderPreview"></div></div>'}
function guestAlreadyUsed(code){return db.posOrders.some(o=>(o.guestCodes||[]).some(c=>c===code||c.split('-')[2]===code.split('-')[2]))}
function prepareGuest(raw){const v=LandmarkMenu.parseCode(raw);if(guestAlreadyUsed(v.code))throw Error('Энэ код өмнө нь бүртгэгдсэн байна.');if(tableState(v.table)==='cleaning')throw Error('Ширээ цэвэрлэгээнд байна. Эхлээд бэлэн төлөвт шилжүүлнэ үү.');return v}
function previewGuestCode(raw){
 if(!canBranch(branches[1]))return;
 let node=$('guestOrderPreview'),err=$('guestOrderError');node.innerHTML='';err.textContent='';guestIncoming=null;
 try{let v=prepareGuest(raw??$('guestOrderInput').value);guestIncoming=v;node.innerHTML='<div class="qr-order-review"><b>Ширээ '+v.table+'</b><p class="subtle">Үйлчлэгч ширээний дугаар, хоол, үнийг зочинтой тулгаж баталгаажуулна.</p>'+v.quantities.map((q,i)=>q?'<div class="qr-review-line"><span>'+esc(menu[i][1])+' × '+q+'</span><b>'+money(menu[i][2]*q)+'</b></div>':'').join('')+'<div class="qr-review-total">Нийт <b>'+money(v.total)+'</b></div><button class="btn primary" onclick="confirmGuestOrder()">Ширээ '+v.table+' дээр бүртгэх</button></div>'}catch(e){err.textContent=e.message}
}
async function scanGuestQR(file){
 if(!file||!canBranch(branches[1]))return;
 if(!('BarcodeDetector' in window)){$('guestOrderError').textContent='Энэ браузер QR зураг уншихгүй байна. Зочны кодыг гараар оруулна уу.';return}
 try{if(file.size>10000000||!file.type.startsWith('image/'))throw Error();let detector=new BarcodeDetector({formats:['qr_code']}),bitmap=await createImageBitmap(file);let result;try{result=await detector.detect(bitmap)}finally{bitmap.close()}if(!result.length)throw Error();if(page!=='restaurant'||posTab!=='cashier')return;$('guestOrderInput').value=result[0].rawValue;previewGuestCode()}catch(e){if(page==='restaurant'&&posTab==='cashier')$('guestOrderError').textContent='QR код уншигдсангүй. Кодыг гараар оруулна уу.'}
}
function importGuestCode(code){
 if(!canBranch(branches[1]))throw Error('Үйлдэл хийх эрхгүй.');
 const v=prepareGuest(code),prior=db.posOrders.find(o=>o.table===v.table&&o.status==='open'),o=prior?{...prior,lines:prior.lines.map(l=>({...l})),guestCodes:[...(prior.guestCodes||[])]}:{id:id(),no:(db.posCounter||0)+1,table:v.table,status:'open',createdAt:new Date().toISOString(),createdBy:roleProfiles[demoRole].user,lines:[],note:'',discount:0,guestCodes:[]};
 v.quantities.forEach((q,i)=>{if(q)o.lines.push({id:id(),menuIndex:i,name:menu[i][1],price:menu[i][2],qty:q,state:'draft',seat:'shared',note:'QR менюгийн сонголт'})});o.guestCodes.push(v.code);
 const next={...db,posCounter:prior?db.posCounter:o.no,posOrders:prior?db.posOrders.map(x=>x.id===o.id?o:x):[...db.posOrders,o]};
 // Acknowledge only after storage succeeds; same code cannot be re-imported.
 try{localStorage.setItem(key,JSON.stringify(next))}catch(e){throw Error('Захиалга хадгалагдсангүй. Браузерын хадгалах зайг шалгана уу.')}
 db=next;posTable=v.table;posSeat='shared';posTab='cashier';guestIncoming=null;render();toast('QR менюгийн сонголт ширээ '+v.table+' дээр нэмэгдлээ. Гал тогоонд илгээхээс өмнө шалгана уу.');
 return o;
}
function confirmGuestOrder(){if(!guestIncoming)return;try{importGuestCode(guestIncoming.code)}catch(e){$('guestOrderError').textContent=e.message}}

/* Guest service requests; local demo + reviewed portable code handoff. */
function serviceCount(table){return LandmarkService.pending(table).length}
function serviceBadge(table){const active=LandmarkService.pending(table);return active.length?'<span class="floor-service">'+active.map(r=>r.kind==='waiter'?'🔔 Зөөгч':'▤ Тооцоо').join(' · ')+'</span>':''}
function restaurantService(){
 const rows=LandmarkService.list(),active=rows.filter(r=>r.status!=='completed'),done=rows.filter(r=>r.status==='completed').slice(0,15),card=r=>'<article class="service-ticket '+(r.kind==='bill'?'bill':'waiter')+'"><div><strong>Ширээ '+r.table+' · '+LandmarkService.labels[r.kind]+'</strong><p class="subtle">'+new Date(r.createdAt).toLocaleTimeString('mn-MN',{hour:'2-digit',minute:'2-digit'})+' · '+LandmarkService.states[r.status]+'</p></div><div class="actions">'+(r.status==='pending'?'<button class="btn primary" onclick="handleService(&quot;'+r.code+'&quot;,&quot;acknowledged&quot;)">Хүлээн авах</button>':'')+(r.status!=='completed'?'<button class="btn" onclick="handleService(&quot;'+r.code+'&quot;,&quot;completed&quot;)">Дуусгах</button>':'')+'<button class="btn" onclick="chooseTable(&quot;'+r.table+'&quot;)">Ширээ нээх</button></div></article>';
 return '<section class="panel"><div class="sectionhead"><div><h2>Зочны хүсэлтүүд</h2><p class="subtle">Зөөгч дуудах болон тооцоо хүсэх</p></div><span class="floor-service">'+active.length+' идэвхтэй</span></div><div class="qr-notice"><b>Демо горим</b><p>Нэг браузерийн табуудын хооронд хүсэлт шинэчлэгдэнэ. Өөр төхөөрөмжийн зочны кодыг доор оруулж бүртгэнэ. Төлбөр автоматаар авахгүй.</p></div><div class="qr-import"><label for="serviceInput">Зочны хүсэлтийн код</label><div class="qr-import-row"><input id="serviceInput" maxlength="35" autocomplete="off" placeholder="LS1-..." aria-label="Үйлчилгээний хүсэлтийн код"><button class="btn primary" onclick="importServiceRequest()">Хүсэлт бүртгэх</button></div><div id="serviceError" role="status" class="subtle"></div></div><div class="service-queue">'+(active.map(card).join('')||'<p class="subtle">Хүлээгдэж буй хүсэлт алга.</p>')+'</div>'+(done.length?'<h3>Дууссан хүсэлтүүд</h3><div class="service-queue">'+done.map(card).join('')+'</div>':'')+'</section>';
}
function importServiceRequest(){
 if(!canBranch(branches[1]))return;
 try{const p=LandmarkService.parse($('serviceInput').value);const r=LandmarkService.put(p.code);render();toast(r.status==='completed'?'Энэ хүсэлт өмнө нь дууссан байна.':'Ширээ '+r.table+' · '+LandmarkService.labels[r.kind]+' бүртгэгдлээ.')}catch(e){$('serviceError').textContent=e.message}
}
function handleService(code,status){if(!canBranch(branches[1]))return;try{LandmarkService.update(code,status);render();toast(status==='completed'?'Хүсэлт дууслаа.':'Хүсэлтийг хүлээн авлаа.')}catch(e){toast(e.message)}}
window.addEventListener?.('storage',e=>{if(e.key!==LandmarkService.key||typeof page==='undefined'||page!=='restaurant'||!canBranch(branches[1]))return;if(posTab==='floor'||posTab==='service')render();else {const node=document.getElementById('posServiceTab');if(node)node.textContent='Зочны хүсэлт ('+serviceCount()+')'}});
