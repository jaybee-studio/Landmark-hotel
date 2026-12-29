import {parseGuestDocument,parseTd3} from './guest-document-parser.mjs';
const fields={surname:'Ургийн овог / Surname',patronymic:'Эцэг (эх)-ийн нэр',givenName:'Өөрийн нэр / Given name',nationality:'Иргэншил / Улс',address:'Оршин суугаа хаяг',location:'Аймаг / Хот / Байршил'};
const docTypes={'mn-id':'Монгол Улсын иргэний үнэмлэх',passport:'Гадаад паспорт'};
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const button=(t)=>{const x=el('button',t);x.type='button';return x};
const urlFor=(branch,id,doc,status=false)=>{const p=new URLSearchParams({branch});if(status)p.set('status','1');if(id)p.set('booking_id',id);if(doc)p.set('document_id',doc);return '/api/erp/guest-documents?'+p};
async function api(url,options={}){
 const r=await fetch(url,{credentials:'same-origin',redirect:'error',cache:'no-store',...options});
 if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('Хамгаалалттай архив идэвхгүй байна.');
 const d=await r.json();if(!r.ok)throw Error('Архивын үйлдэл зөвшөөрөгдөөгүй эсвэл сервер бэлэн биш байна.');
 return d;
}
let loadingScript;
async function loadEngine(){
  if(!loadingScript)loadingScript=new Promise((resolve,reject)=>{
  const script=el('script');script.src='/ocr/tesseract.min.js';script.async=true;
  script.onload=()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(Error('OCR хөдөлгүүр бэлэн биш'));
  script.onerror=()=>{loadingScript=null;reject(Error('OCR хөдөлгүүр бэлэн биш'))};document.head.append(script)
 });
 return loadingScript;
}
async function canvasImage(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('JPG, PNG эсвэл WebP зураг (12MB хүртэл) сонгоно уу.');
 const b=await createImageBitmap(file);try{
 if(b.width<100||b.height<100||b.width*b.height>60e6)throw Error('Зургийн хэмжээ тохирохгүй байна.');
 const scale=Math.min(1,2200/Math.max(b.width,b.height));const c=el('canvas');
 c.width=Math.round(b.width*scale);c.height=Math.round(b.height*scale);
 const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(b,0,0,c.width,c.height);return c;
 }finally{b.close()}
}
async function smallJpeg(c,limit){
 let copy=c;
 for(let i=0;i<5;i++){
  for(const quality of [.92,.83,.72,.6,.48]){
   const blob=await new Promise(resolve=>copy.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=limit){
    const data=await blob.arrayBuffer();let bin='';const bytes=new Uint8Array(data);for(let n=0;n<bytes.length;n+=16384)bin+=String.fromCharCode(...bytes.subarray(n,n+16384));return btoa(bin);
   }
  }
  const d=el('canvas');d.width=Math.floor(copy.width*.82);d.height=Math.floor(copy.height*.82);d.getContext('2d',{alpha:false}).drawImage(copy,0,0,d.width,d.height);copy=d;
 }
 throw Error('Зураг архивын хэмжээнээс их байна.');
}
const add=(p,t,n)=>{const e=el(t,n);p.append(e);return e};
/** Protected staff only. Create with bookingId=null pre-booking; call archive(confirmedBookingId) after server booking create.
 * Destroy on branch/view/session change. No localStorage, IDB, download, external OCR or auto-save.
 * onReviewed receives only staff-confirmed fields and must not persist them outside the protected booking system. */
export async function mountGuestDocuments(container,{branch,bookingId=null,role,onReviewed=()=>{}}){
 if(!container)throw Error('Container required');
 let active=true,revision=0,currentBooking=bookingId,currentImages=[],worker=null,reviewedFields=null,storedIds=[],objectUrls=[],busy=false,storageLimit=450000;
 const root=el('section');root.className='guest-document-panel';container.replaceChildren(root);
 add(root,'h2','Зочны баримт бичиг · хамгаалалттай бүртгэл');const status=add(root,'p','Архивын эрх шалгаж байна…');status.setAttribute('role','status');
 let controls=null,notice=null,archiveArea=null,localPreview=null,kind=null,files=null,readBtn=null,reviewBtn=null,saveBtn=null,consent=null,inputs={};
 const revoke=()=>{for(const u of objectUrls)URL.revokeObjectURL(u);objectUrls=[]};
 function invalidate(){reviewedFields=null;if(saveBtn)saveBtn.disabled=true}
 function clear(){revision++;currentImages=[];reviewedFields=null;revoke();if(files)files.value='';if(localPreview)localPreview.replaceChildren();for(const input of Object.values(inputs))input.value='';if(consent)consent.checked=false;if(saveBtn)saveBtn.disabled=true}
 async function destroy(){active=false;clear();if(worker){await worker.terminate().catch(()=>{});worker=null}container.replaceChildren()}
 async function archive(id=currentBooking){
  if(!active||!reviewedFields||!currentImages.length||!consent?.checked||busy||!id)throw Error('Зураг, мэдээллээ хянаж, баталгаажуулна уу.');
  const revisionAtSave=revision;busy=true;saveBtn.disabled=true;
  try{
   const result=await api(urlFor(branch,id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:kind.value,reviewed:true,authorized:true,fields:reviewedFields,imagesBase64:currentImages})});
   if(!active||revision!==revisionAtSave)return result;
   currentBooking=id;storedIds.push(result.id);clear();status.textContent='Баримт хамгаалалттай архивт хадгалагдлаа.';await refresh();return result;
  }catch(e){if(active)status.textContent=e.message;throw e}finally{busy=false;if(active)saveBtn.disabled=!reviewedFields||!currentBooking}
 }
 async function refresh(){
  if(!active||!archiveArea||!currentBooking)return;
  revoke();archiveArea.replaceChildren();const revisionAtLoad=revision;
  try{
   const data=await api(urlFor(branch,currentBooking));if(!active||revision!==revisionAtLoad)return;
   add(archiveArea,'h3','Хадгалсан баримт бичиг');
   if(!data.result.length)add(archiveArea,'p','Архивт баримт байхгүй.');
   for(const doc of data.result){
    const line=add(archiveArea,'div');add(line,'span',(docTypes[doc.kind]||'Баримт')+' · устах огноо '+new Date(doc.expires_at*1000).toLocaleDateString('mn-MN'));
    const view=button('Харах');line.append(view);const detail=add(line,'div');
    view.onclick=async()=>{try{detail.replaceChildren();if(!active)return;const d=await api(urlFor(branch,currentBooking,doc.id));if(!active||revision!==revisionAtLoad)return;for(const [k,v] of Object.entries(fields))if(d.fields[k])add(detail,'p',v+': '+d.fields[k]);
     for(const image of d.imagesBase64){const raw=Uint8Array.from(atob(image),x=>x.charCodeAt(0));const u=URL.createObjectURL(new Blob([raw],{type:'image/jpeg'}));objectUrls.push(u);const img=add(detail,'img');img.src=u;img.alt='Хадгалсан баримт бичиг';img.width=320;img.style.maxWidth='100%'}
     }catch(e){status.textContent=e.message}}
    if(role==='manager'){const del=button('Устгах');line.append(del);del.onclick=async()=>{if(!confirm('Энэ баримтын архивын хуулбарыг устгах уу?'))return;try{await api(urlFor(branch,currentBooking,doc.id),{method:'DELETE'});status.textContent='Архивын баримт устлаа.';await refresh()}catch(e){status.textContent=e.message}}}
   }
  }catch(e){if(active)status.textContent=e.message}
 }
 try{
  const conf=await api(urlFor(branch,null,null,true));if(!active)return {destroy,archive,refresh};if(!conf.enabled)throw Error('Архив идэвхгүй.');
  storageLimit=conf.maxImageBytes||storageLimit;
  status.textContent='Зөвшөөрөгдсөн баримтыг зурагнаас таньж, ажилтан хянасны дараа хадгална.';
  controls=add(root,'div');const k=add(controls,'label','Баримтын төрөл');kind=add(k,'select');for(const [v,t] of Object.entries(docTypes)){const o=add(kind,'option',t);o.value=v}
  const f=add(controls,'label','Баримтын урд/арын зураг (1–2 файл)');files=add(f,'input');files.type='file';files.accept='image/jpeg,image/png,image/webp';files.multiple=true;
  localPreview=add(controls,'div');localPreview.setAttribute('aria-label','Шалгах зураг');notice=add(controls,'p','Зураг зөвхөн энэ төхөөрөмж дээр танигдана. Хадгалахаас өмнө зураг, мэдээллээ шалгана. Паспорт дээр хаяг байхгүй бол хоосон үлдээнэ. Архив '+conf.retentionDays+' хоногийн дараа устах бодлоготой.');
  readBtn=button('Зургаас мэдээлэл таних');controls.append(readBtn);
  const form=add(controls,'div');for(const [key,label] of Object.entries(fields)){const l=add(form,'label',label);const i=add(l,'input');i.type='text';i.maxLength=250;inputs[key]=i;i.addEventListener('input',invalidate)}
  const check=add(controls,'label');consent=el('input');consent.type='checkbox';check.append(consent,document.createTextNode(' Зураг болон мэдээллийг бүртгэлтэй тулгаж хянасан, хуулбарыг хадгалах байгууллагын зөвшөөрөл/үндэслэл байгаа.'));
  consent.onchange=invalidate;
  reviewBtn=button('Хянаж баталгаажуулах');saveBtn=button('Хамгаалалттай архивт хадгалах');saveBtn.disabled=true;controls.append(reviewBtn,saveBtn);archiveArea=add(root,'div');
  files.onchange=()=>{revision++;invalidate();currentImages=[];localPreview.replaceChildren();for(const i of Object.values(inputs))i.value='';consent.checked=false;status.textContent='Зураг сонгогдлоо. Мэдээлэл таних товчийг дарна уу.'};
  kind.onchange=()=>{files.value='';files.onchange()};
  readBtn.onclick=async()=>{
   if(busy)return;
   const chosen=Array.from(files.files||[]);if(chosen.length<1||chosen.length>2){status.textContent='1 эсвэл 2 зураг сонгоно уу.';return}
   const my=++revision;invalidate();currentImages=[];consent.checked=false;for(const i of Object.values(inputs))i.value='';busy=true;readBtn.disabled=true;saveBtn.disabled=true;
   try{
    const canvases=[];for(const file of chosen)canvases.push(await canvasImage(file));
    const images=[];for(const c of canvases)images.push(await smallJpeg(c,Math.floor(storageLimit/chosen.length)));
    if(!active||revision!==my)return;currentImages=images;localPreview.replaceChildren();for(const c of canvases){c.style.maxWidth='320px';c.style.width='100%';c.style.height='auto';localPreview.append(c)}
    // Fail closed on absent same-origin OCR dependencies; manual review remains possible, no remote OCR fallback.
    const T=await loadEngine();if(!active||revision!==my)return;
    status.textContent='Зураг таньж байна…';
    worker=await T.createWorker(['mon','eng'],1,{workerPath:location.origin+'/ocr/worker.min.js',corePath:location.origin+'/ocr/core',langPath:location.origin+'/ocr/lang',workerBlobURL:false,cacheMethod:'none',gzip:true});
    if(!active||revision!==my)return;
    await worker.setParameters({tessedit_pageseg_mode:'6'});
    let text='';for(const c of canvases){const result=await worker.recognize(c);text+='\n'+result.data.text;if(!active||revision!==my)return}
    // Passport MRZ commonly sits at the bottom; second local pass uses its restricted alphabet.
    if(kind.value==='passport'&&!parseTd3(text)){
     await worker.setParameters({tessedit_pageseg_mode:'6',tessedit_char_whitelist:'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<'});
     for(const c of canvases){const top=Math.floor(c.height*.60),mrz=await worker.recognize(c,{rectangle:{left:0,top,width:c.width,height:c.height-top}});text+='\n'+mrz.data.text;if(!active||revision!==my)return;if(parseTd3(text))break}
    }
    const suggested=parseGuestDocument(text,kind.value);
    for(const [name,val] of Object.entries(suggested.fields))inputs[name].value=val;
    status.textContent='Танилт дууслаа. Овог, нэр, иргэншил, хаягийг зурган дээрхтэй тулган хянаарай.';
   }catch(e){if(active&&revision===my)status.textContent=currentImages.length?'Автомат танилт ажилласангүй. Зургийг тулган гараар бөглөнө үү.':'Зураг боловсруулах боломжгүй байна.'}
   finally{if(worker){await worker.terminate().catch(()=>{});worker=null}busy=false;if(active){readBtn.disabled=false;saveBtn.disabled=true}}
  };
  reviewBtn.onclick=()=>{
   if(busy||!active||!currentImages.length||!consent.checked){status.textContent='Зургийг таньж, хяналтын зөвшөөрлийг тэмдэглэнэ үү.';return}
   const reviewed=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));
   if(!reviewed.surname||!reviewed.givenName){status.textContent='Овог, өөрийн нэрийг тулгаж бөглөнө үү.';return}
   reviewedFields=reviewed;status.textContent=currentBooking?'Хянасан мэдээллийг архивт хадгалах боломжтой.':'Хянасан мэдээллээр захиалгыг үүсгэнэ. Захиалга батлагдсаны дараа архивт хадгална.';saveBtn.disabled=!currentBooking;onReviewed({...reviewed});
  };
  saveBtn.onclick=()=>archive().catch(()=>{});
  await refresh();
 }catch(e){if(active)status.textContent='Хамгаалалттай архив идэвхгүй. Энэ хэсэгт бодит баримт бичиг оруулах боломжгүй.'}
 return {archive,refresh,destroy,hasReviewed:()=>Boolean(reviewedFields),getReviewed:()=>reviewedFields?{...reviewedFields}:null};
}
