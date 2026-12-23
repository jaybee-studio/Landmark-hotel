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
 const items=LandmarkMenu.tables.map(t=>'<article class="qr-table-card" id="qr-table-'+t.id+'"><div class="qr-table-brand"><b>LANDMARK RESTAURANT</b><small>NOMADIA GROUP</small></div><h3>Ширээ '+String(t.id).padStart(2,'0')+'</h3><canvas data-table-qr="'+t.id+'" aria-label="Ширээ '+t.id+' QR меню"></canvas><p>Камераар уншуулж меню үзнэ үү</p><div class="qr-table-actions"><a class="btn" target="_blank" rel="noopener noreferrer" href="'+LandmarkOrders.guestURL(t.id,guestTableTokens)+'">Меню нээх</a><button class="btn" onclick="printTableQR(&quot;'+t.id+'&quot;)">Хэвлэх</button><button class="btn" onclick="downloadTableQR(&quot;'+t.id+'&quot;)">PNG</button></div></article>').join('');
 return '<section class="panel"><div class="sectionhead"><div><h2>Ширээний QR меню</h2><p class="subtle">Утасны камераар уншуулахад тухайн ширээний меню нээгдэнэ.</p></div><button class="btn primary" onclick="printTableQR()">Бүгдийг хэвлэх</button></div><div class="qr-notice"><b>'+(Object.keys(guestTableTokens).length?'Шууд захиалгын хамгаалалттай QR':'Демо QR · энэ браузер дотор')+'</b><p>'+(Object.keys(guestTableTokens).length?'Зочин ширээний QR-г уншаад хоолоо сонгож захиална. Захиалга кассын мэдэгдэлд ирнэ.':'Кассын хэсэгт серверийн холболтоо асаасны дараа төхөөрөмж хооронд ажиллах QR гарна.')+'</p></div><div class="qr-table-grid" id="qrSheet">'+items+'</div></section>';
}
function renderTableQRCodes(){
 document.querySelectorAll('[data-table-qr]').forEach(c=>{try{LandmarkQR.draw(c,LandmarkOrders.guestURL(c.dataset.tableQr,guestTableTokens),250)}catch(e){c.title='QR үүсгэж чадсангүй'}})
}
function printTableQR(t){
 if(!canBranch(branches[1])||t&&!LandmarkMenu.isTable(t))return;
 const cards=document.querySelectorAll('#qrSheet .qr-table-card');cards.forEach(c=>c.classList.toggle('qr-exclude',!!t&&c.id!=='qr-table-'+t));document.body.classList.add('printing-table-qr');try{window.print()}finally{document.body.classList.remove('printing-table-qr');cards.forEach(c=>c.classList.remove('qr-exclude'))}
}
function downloadTableQR(t){if(!canBranch(branches[1])||!LandmarkMenu.isTable(t))return;let c=document.querySelector('#qr-table-'+t+' canvas');if(!c)return;let a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='landmark-menu-table-'+t+'.png';a.click()}
/* Direct guest-order inbox. Cashier verifies before sending to the kitchen. */
let guestOrderRows=[],guestTableTokens={},guestPollBusy=false,guestStaffAuth=LandmarkOrders.staffToken(),guestSync='',guestKnown=new Set(),guestPollPrimed=false,guestActionBusy=false;
function guestPending(){return guestOrderRows.filter(r=>r.status==='pending')}
function guestImported(id){return db.posOrders.some(o=>(o.directGuestIds||[]).includes(id))}
function guestInboxBar(){return '<div id="guestInboxBanner" class="panel" style="padding:12px 16px;margin:12px 0;border-left:4px solid #b89760" role="status" aria-live="polite">'+guestInboxBannerMarkup()+'</div>'}
function guestInboxBannerMarkup(){let n=guestPending().length;return '<div class="sectionhead" style="margin:0"><div><strong>🔔 QR менюгийн мэдэгдэл '+n+'</strong><small class="subtle" style="display:block">'+(guestStaffAuth?'Серверийн холболт':'Демо · нэг браузер')+(guestSync?' · '+esc(guestSync):'')+'</small></div><button class="btn '+(n?'primary':'')+'" onclick="posTab=&quot;cashier&quot;;render()">Кассын мэдэгдэл</button></div>'}
function guestOrderPanel(){return '<div class="qr-import"><div class="sectionhead"><div><h3>🔔 QR менюгээс ирсэн захиалга</h3><p class="subtle">Ширээний дугаар, хоол, нийт дүн автоматаар ирнэ.</p></div><button class="btn" onclick="refreshGuestOrders(true)">Шинэчлэх</button></div><details '+(!guestStaffAuth?'':'')+'><summary>Төхөөрөмж хооронд холбох · кассын эрх</summary><p class="subtle">Нууц эрхийг зөвхөн кассын төхөөрөмж дээр нэг удаа оруулна. Зочин нэмэлт код оруулахгүй.</p><div class="qr-import-row"><input id="guestStaffToken" type="password" autocomplete="off" placeholder="Кассын серверийн эрх" aria-label="Кассын серверийн эрх"><button class="btn primary" onclick="connectGuestStaff()">Холбох</button>'+(guestStaffAuth?'<button class="btn" onclick="disconnectGuestStaff()">Салгах</button>':'')+'</div><p class="subtle" id="guestConnectStatus">'+esc(guestSync)+'</p></details><div id="guestOrderQueue">'+guestQueueMarkup()+'</div></div>'}
function guestQueueMarkup(){
 let rows=guestOrderRows.filter(r=>r.status==='pending'||r.status==='accepted'&&!guestImported(r.id)&&r.updatedAt>Date.now()-86400000);
 if(!rows.length)return '<p class="subtle" style="margin:12px 0">Шинэ захиалга алга.</p>';
 return rows.map(r=>'<div class="qr-order-review"><div class="sectionhead"><b>Ширээ '+esc(r.table)+' · '+(r.status==='accepted'?'Касст дахин сэргээх':'Шинэ захиалга')+'</b><small>'+new Date(r.createdAt).toLocaleTimeString('mn-MN',{hour:'2-digit',minute:'2-digit'})+'</small></div>'+r.quantities.map((q,i)=>q?'<div class="qr-review-line"><span>'+esc(menu[i][1])+' × '+q+'</span><b>'+money(menu[i][2]*q)+'</b></div>':'').join('')+'<div class="qr-review-total">Нийт <b>'+money(r.total)+'</b></div><div class="actions"><button class="btn primary" onclick="acceptDirectGuest(&quot;'+r.id+'&quot;)">Касст нэмэх</button>'+(r.status==='pending'?'<button class="btn" onclick="declineDirectGuest(&quot;'+r.id+'&quot;)">Татгалзах</button>':'')+'</div></div>').join('');
}
function paintGuestInbox(){let banner=$('guestInboxBanner'),queue=$('guestOrderQueue');if(banner)banner.innerHTML=guestInboxBannerMarkup();if(queue)queue.innerHTML=guestQueueMarkup();let status=$('guestConnectStatus');if(status)status.textContent=guestSync}
async function refreshGuestOrders(force=false){
 if(typeof page==='undefined'||page!=='restaurant'||!canBranch(branches[1])||guestPollBusy||(!force&&document.hidden))return;
 guestPollBusy=true;const auth=guestStaffAuth;
 try{
  const rows=await LandmarkOrders.staffList(auth);if(auth!==guestStaffAuth)return;
  let fresh=rows.filter(r=>r.status==='pending'&&!guestKnown.has(r.id));
  guestOrderRows=rows;guestSync=auth?'Холбогдсон':'Энэ төхөөрөмжийн туршилт';
  if(fresh.length&&guestPollPrimed)toast('🔔 QR меню: '+fresh.length+' шинэ захиалга, ширээ '+fresh.map(r=>r.table).join(', '));
  guestKnown=new Set(rows.map(r=>r.id));guestPollPrimed=true;paintGuestInbox();
 }catch(e){if(auth===guestStaffAuth){guestSync='Сервер холбогдохгүй байна. '+e.message;paintGuestInbox()}}
 finally{guestPollBusy=false}
}
async function connectGuestStaff(){
 if(!canBranch(branches[1]))return;
 let input=$('guestStaffToken'),auth=input?.value.trim();if(!auth||auth.length<32){$('guestConnectStatus').textContent='Кассын хүчинтэй эрхийг оруулна уу.';return}
 try{let tables=await LandmarkOrders.staffTables(auth);const rows=await LandmarkOrders.staffList(auth);guestTableTokens=tables;guestStaffAuth=auth;guestOrderRows=rows;LandmarkOrders.setStaffToken(auth);input.value='';guestSync='Холбогдсон';guestPollPrimed=false;render();toast('Касс сервертэй холбогдлоо. QR меню хэсгээс хамгаалалттай ширээний QR авна уу.');}
 catch(e){$('guestConnectStatus').textContent=e.message}
}
function disconnectGuestStaff(){guestStaffAuth='';guestTableTokens={};guestOrderRows=[];guestKnown.clear();guestPollPrimed=false;LandmarkOrders.setStaffToken('');render();refreshGuestOrders(true)}
async function restoreGuestStaff(){if(!guestStaffAuth)return;try{const auth=guestStaffAuth,tables=await LandmarkOrders.staffTables(auth);if(auth===guestStaffAuth){guestTableTokens=tables;if(typeof page!=='undefined'&&page==='restaurant'&&posTab==='qr')render()}}catch{}}
function importDirectGuest(r){
 const v=LandmarkOrders.validate(r);if(guestImported(v.id))return;
 if(tableState(v.table)==='cleaning')throw Error('Ширээ цэвэрлэгээнд байна. Эхлээд бэлэн төлөвт шилжүүлнэ үү.');
 const prior=db.posOrders.find(o=>o.table===v.table&&o.status==='open'),o=prior?{...prior,lines:prior.lines.map(l=>({...l})),directGuestIds:[...(prior.directGuestIds||[])]}:{id:id(),no:(db.posCounter||0)+1,table:v.table,status:'open',createdAt:new Date().toISOString(),createdBy:roleProfiles[demoRole].user,lines:[],note:'',discount:0,directGuestIds:[]};
 v.quantities.forEach((q,i)=>{if(q)o.lines.push({id:id(),menuIndex:i,name:menu[i][1],price:menu[i][2],qty:q,state:'draft',seat:'shared',note:'QR менюгийн захиалга'})});o.directGuestIds.push(v.id);
 const next={...db,posCounter:prior?db.posCounter:o.no,posOrders:prior?db.posOrders.map(x=>x.id===o.id?o:x):[...db.posOrders,o]};
 localStorage.setItem(key,JSON.stringify(next));db=next;posTable=v.table;posSeat='shared';posTab='cashier';
}
async function acceptDirectGuest(id){
 if(!canBranch(branches[1])||guestActionBusy)return;let r=guestOrderRows.find(x=>x.id===id);if(!r||r.status==='declined')return;
 guestActionBusy=true;try{if(tableState(r.table)==='cleaning')throw Error('Ширээ цэвэрлэгээнд байна. Эхлээд бэлэн төлөвт шилжүүлнэ үү.');
  let accepted=r.status==='pending'?await LandmarkOrders.staffUpdate(id,'accepted',guestStaffAuth):r;
  guestOrderRows=guestOrderRows.map(x=>x.id===id?accepted:x);importDirectGuest(accepted);render();toast('Ширээ '+r.table+' · QR захиалга касст нэмэгдлээ.');
 }catch(e){toast(e.message);paintGuestInbox()}finally{guestActionBusy=false;refreshGuestOrders(true)}
}
async function declineDirectGuest(id){if(!canBranch(branches[1])||guestActionBusy)return;guestActionBusy=true;try{await LandmarkOrders.staffUpdate(id,'declined',guestStaffAuth);toast('Захиалгаас татгалзлаа.');}catch(e){toast(e.message)}finally{guestActionBusy=false;refreshGuestOrders(true)}}
window.addEventListener('storage',e=>{if(e.key===LandmarkOrders.key&&!guestStaffAuth)refreshGuestOrders(true)});
setInterval(()=>refreshGuestOrders(),8000);
window.addEventListener('load',()=>{restoreGuestStaff();refreshGuestOrders(true)});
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
