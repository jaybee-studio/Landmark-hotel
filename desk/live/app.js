'use strict'
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>Number(n).toLocaleString('en-US')+' ₮', nights=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const roles={manager:'Удирдлага',hotel:'Буудлын ресепшн',resort:'Амралтын ресепшн',cleaner:'Цэвэрлэгээ'},sites={hotel:'Landmark Hotel',resort:'Bugat Resort'},states={in:'Байрлаж буй',booked:'Захиалсан',cancelled:'Цуцалсан',out:'Гарсан'}
const titles={rooms:'Өрөөнүүд',stays:'Захиалга',payments:'Төлбөр',requests:'Хүсэлт',events:'Үйлдлийн түүх',users:'Ажилтнууд'}
const verbs={accept:'Өрөө сонгох',decline:'Татгалзах',password:'Нууц үг солих',add:'Өрөө нэмэх',book:'Захиалах',ready:'Цэвэрлэж дууссан',dirty:'Цэвэрлэгээнд өгөх',edit:'Тариф, төлөв',checkin:'Зочин оруулах',checkout:'Зочин гаргах',pay:'Төлбөр бүртгэх',refund:'Буцаалт бүртгэх',change:'Огноо засах',cancel:'Захиалга цуцлах',create:'Ажилтан нэмэх',disable:'Эрх цуцлах'}
const methods={cash:'Бэлэн',card:'Карт',bank:'Шилжүүлэг'}
const errors={WRONG:'Одоогийн нууц үг буруу.',LOGIN:'Дахин нэвтэрнэ үү. Нэр, нууц үгээ шалгана уу.',LIMIT:'Нэг минут хүлээгээд дахин оролдоно уу.',NO_ACCESS:'Энэ үйлдлийг хийх эрхгүй.',STALE:'Мэдээлэл өөрчлөгдсөн. Буцаад шинэчилнэ үү.',DIRTY:'Эхлээд өрөөг цэвэрлэнэ үү.',BALANCE:'Төлбөрийн үлдэгдэл, дүнг шалгана уу.',REFUND:'Эхлээд төлбөрийг буцаана уу.',OCCUPIED:'Идэвхтэй захиалгатай өрөө.',DATES:'Огноо болон төлсөн дүнг шалгана уу.', '23P01':'Энэ хугацаанд өрөө захиалгатай байна.',23505:'Өрөө, хэрэглэгчийн нэр эсвэл байрлалт давхардлаа.',23514:'Мэдээллээ шалгана уу. Хугацаа 1–366 хоног байна.'}
let token='',data=null,tab='rooms',users=[],seq=0,cmd,busy=false
function clear(){token='';data=null;users=[];seq++;dialog.close();$('fields').replaceChildren();$('list').replaceChildren();$('summary').replaceChildren();$('search').value='';$('desk').hidden=$('exit').hidden=true;$('login').hidden=false;$('sync').textContent='';$('info').textContent=''}
async function api(a,p={}){
 const auth=token
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({a,p}),signal:AbortSignal.timeout(15000)})
 const result=await res.json()
 if(auth!==token)throw Error('LOGIN')
 if(!res.ok){if(res.status===401){clear();$('fail').textContent=errors.LOGIN}throw Error(result.code)}
 return result
}
const msg=e=>errors[e.message]||(/^[A-Z0-9_]+$/.test(e.message)?'Талбаруудыг шалгана уу.':'Сервертэй холбогдсонгүй. Давтахаас өмнө мэдээллээ шинэчилнэ үү.')
$('login').onsubmit=async e=>{e.preventDefault();let f=e.target;f.querySelector('button').disabled=true
 try{token=(await api('login',{name:f.user.value.trim(),password:f.password.value})).token;f.reset();tab='rooms';$('fail').textContent='';await refresh()}catch(e){$('fail').textContent=msg(e)}finally{f.querySelector('button').disabled=false}}
$('exit').onclick=()=>{api('logout').catch(()=>{});clear()}
async function refresh(){
 if(!token)return
 const i=++seq
 try{let snapshot=await api('read'),staff=tab==='users'?await api('users'):[]
 if(i!==seq)return
 data=snapshot;users=staff;$('login').hidden=true;$('desk').hidden=$('exit').hidden=false
 $('sync').textContent=roles[data.role]+' · '+data.day;$('info').textContent='';render()
 }catch(e){if(i===seq){$('sync').textContent='Холболт тасарсан';$(data?'info':'fail').textContent=msg(e)}}
}
$('refresh').onclick=refresh
setInterval(()=>{if(token&&!busy&&!dialog.open&&!document.hidden)refresh()},15000)
const button=(a,id='')=>'<button data-act="'+a+'" data-id="'+esc(id)+'">'+verbs[a]+'</button>'
const metric=(t,v)=>'<div>'+t+'<b>'+v+'</b></div>'
const card=(s,t,b,c='',warn=false)=>'<article><i class="'+(warn?'warn':'')+'">'+esc(s)+'</i><h2>'+esc(t)+'</h2><p>'+esc(b)+'</p>'+c+'</article>'
const room=id=>data.rooms.find(x=>x.id===Number(id)), stay=id=>data.stays.find(x=>x.id===id)
const paid=b=>data.payments.filter(x=>x.stay===b.id).reduce((s,x)=>s+x.amount,0),balance=b=>nights(b.arrival,b.departure)*b.rate-paid(b)
const label=x=>sites[x.site]+' · '+x.label
const time=t=>new Date(t).toLocaleString('mn-MN',{timeZone:'Asia/Ulaanbaatar'})
function render(){
 if(!data)return
 const {rooms,stays,payments,day,role}=data, admin=role==='manager',clean=role==='cleaner',q=$('search').value.toLowerCase().trim()
 const find=s=>String(s).toLowerCase().includes(q)
 const occupied=r=>stays.some(b=>b.room===r.id&&b.state==='in')
 const active=stays.filter(x=>['booked','in'].includes(x.state))
 $('nav').innerHTML=Object.keys(titles).slice(0,admin?6:clean?1:4).map(k=>'<button data-tab="'+k+'" class="'+(tab===k?'primary':'')+'">'+(k==='requests'?titles[k]+' ('+data.requests.length+')':titles[k])+'</button>').join('')
 $('summary').innerHTML=metric('Ашиглаж буй өрөө',rooms.filter(occupied).length+' / '+rooms.filter(x=>x.enabled).length)+metric('Цэвэрлэх',rooms.filter(x=>x.dirty&&x.enabled).length)+(clean?'':metric('Өнөөдөр ирэх',stays.filter(b=>b.state==='booked'&&b.arrival===day).length)+metric('Өнөөдөр гарах',stays.filter(b=>b.state==='in'&&b.departure<=day).length))
 $('title').textContent=titles[tab];$('search').hidden=!['rooms','stays'].includes(tab)
 let out=''
 if(tab==='rooms'){
 if(admin)out+=card('Тохиргоо','Өрөөний бүртгэл','Хоногийн үнийг төгрөгөөр оруулна. Шинэ өрөөг шалгасны дараа бэлэн болгоно.',button('add'))
 for(let r of rooms.filter(x=>find(label(x)))){
 let used=occupied(r),next=active.find(b=>b.room===r.id&&b.state==='booked')
 out+=card(!r.enabled?'Хаалттай':used?'Зочинтой':r.dirty?'Цэвэрлэх':next?.arrival===day?'Өнөөдөр ирнэ':'Бэлэн',label(r),clean?'':money(r.rate)+' / хоног'+(next?' · Дараагийн захиалга '+next.arrival:''),
 (r.enabled&&!clean?button('book',r.id):'')+(!used&&r.enabled?button(r.dirty?'ready':'dirty',r.id):'')+(admin?button('edit',r.id):''),r.dirty)
 }}
 if(tab==='stays'){
 for(let b of [...active,...stays.filter(x=>!active.includes(x))]){
 let r=room(b.room);if(!find([label(r),b.guest,b.phone].join(' ')))continue
 let actions=[],due=balance(b)
 if(active.includes(b)){
 if(b.state==='booked'&&b.arrival<=day&&day<b.departure)actions.push('checkin')
 if(due>0)actions.push('pay')
 if(admin&&paid(b)>0)actions.push('refund')
 actions.push('change')
 if(b.state==='in'&&!due)actions.push('checkout')
 if(b.state==='booked'&&!paid(b))actions.push('cancel')
 }
 out+=card(states[b.state]+' · '+label(r),b.guest+' · '+b.phone,b.arrival+' → '+b.departure+' · '+money(b.rate*nights(b.arrival,b.departure))+' · Төлсөн '+money(paid(b))+(active.includes(b)?' · Үлдэгдэл '+money(due):''),actions.map(a=>button(a,b.id)).join(''),b.state==='in'&&b.departure<=day)
 }}
 if(tab==='requests')out=data.requests.map(x=>card(sites[x.site]+' · '+time(x.at),x.guest+' · '+x.phone,x.arrival+' → '+x.departure,button('accept',x.id)+button('decline',x.id))).join('')
 if(tab==='payments'){
 const today=payments.filter(p=>new Date(Date.parse(p.at)+28800000).toISOString().slice(0,10)===day)
 out+=card(day,'Өнөөдрийн цэвэр орлого',money(today.reduce((s,x)=>s+x.amount,0))+' · Гараар баталгаажуулсан төлбөр')
 for(const p of payments){let b=stay(p.stay);out+=card(time(p.at),money(p.amount)+' · '+methods[p.method],b?label(room(b.room))+' · '+b.guest:p.stay)}
 }
 if(tab==='events')out=data.events.map(x=>card(time(x.at),verbs[x.action],x.item+' · '+x.actor)).join('')
 if(tab==='users')out=card('Хандалт','Хэрэглэгчийн эрх','Нэвтрэх нэр тус бүр давтагдахгүй.',button('create'))+users.map(x=>card(roles[x.role],x.name,x.uid,button('disable',x.uid))).join('')
 $('list').innerHTML=out||'<p>Бүртгэл олдсонгүй.</p>'
}
$('search').oninput=render
$('nav').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;$('search').value='';render();refresh()}}
const field=(n,t,type='text',value='',attrs='')=>'<label>'+t+'<input required name="'+n+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>'
const select=(n,t,list,v)=>'<label>'+t+'<select name="'+n+'">'+Object.entries(list).map(([k,l])=>'<option value="'+k+'" '+(v===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'
$('pw').dataset.act='password'
$('pw').onclick=$('list').onclick=e=>{
 let {act:a,id}=e.target.dataset;if(!a||busy)return
 const b=stay(id),r=room(b?.room||id)
 let p={request:crypto.randomUUID()},html=''
 if(r){html='<b>'+esc(label(r))+'</b>';p.room=r.id}
 if(b){p.id=id;p.version=b.version;html+='<p>'+esc(b.guest)+' · '+b.arrival+' → '+b.departure+'</p>'}
 if(a==='accept'||a==='decline'){
 const x=data.requests.find(x=>x.id===id)
 p.source=id
 html='<p>'+esc(x.guest)+' · '+esc(x.phone)+'<br>'+x.arrival+' → '+x.departure+'</p>'
 if(a==='accept'){
 const available=data.rooms.filter(y=>y.site===x.site&&y.enabled&&!data.stays.some(z=>z.room===y.id&&['booked','in'].includes(z.state)&&z.arrival<x.departure&&z.departure>x.arrival))
 if(!available.length){$('info').textContent='Энэ хугацаанд сул өрөө алга.';return}
 html+=select('room','Зочинтой үнэ, огноогоо тохирсны дараа батална уу.',Object.fromEntries(available.map(y=>[y.id,y.label+' · '+money(y.rate*nights(x.arrival,x.departure))])))
 Object.assign(p,{guest:x.guest,phone:x.phone,arrival:x.arrival,departure:x.departure})
 }else html+='Хүсэлтийг бүртгэлээс хасна.'
 }
 if(a==='password')html=field('old','Одоогийн нууц үг','password')+field('password','Шинэ нууц үг','password','','minlength="12" maxlength="150" autocomplete="new-password"')
 if(a==='add')html=select('site','Салбар',sites)+field('label','Өрөө / байшингийн дугаар','text','','maxlength="36"')
 if(a==='add'||a==='edit')html+=field('rate','Хоногийн үнэ ₮','number',r?.rate||'','min="1" max="1000000000"')
 if(a==='edit')html+=select('enabled','Борлуулалт',{true:'Нээлттэй',false:'Хаалттай'},String(r.enabled))+'Өмнөх захиалгын үнэ хэвээр үлдэнэ.'
 if(a==='book'){p.rate=r.rate;html+=field('guest','Зочны нэр','text','','maxlength="90"')+field('phone','Утас','tel','','pattern="[+]?[0-9]{6,15}"')}
 if(a==='book'||a==='change'){
 let start=b?.arrival||data.day,end=b?.departure||new Date(Date.parse(start)+86400000).toISOString().slice(0,10)
 html+=field('arrival','Ирэх','date',start,b?.state==='in'?'readonly':'min="'+data.day+'"')+field('departure','Гарах','date',end)+'<p id="quote"></p>'
 }
 if(a==='pay'||a==='refund'){
 let n=a==='pay'?balance(b):paid(b)
 html+='<p>Мөнгө шилжүүлэхгүй. Аль хэдийн хийгдсэн гүйлгээг бүртгэнэ.</p>'+select('method','Хэлбэр',methods)+field('amount','Дүн ₮','number',n,'min="1" max="'+n+'"')
 }
 if(a==='create')html=field('name','Нэвтрэх нэр','text','','pattern="[a-z0-9._@\\-]{3,90}" autocomplete="off"')+field('password','Нууц үг · 12-оос дээш тэмдэгт','password','','minlength="12" maxlength="150" autocomplete="new-password"')+select('role','Эрх',roles,'hotel')
 if(a==='disable'){p.uid=id;html=esc(users.find(x=>x.uid===id).name)+' хэрэглэгчийн эрхийг цуцлах уу?'}
 if(a==='checkout')html+='Өрөөг цэвэрлэгээнд шилжүүлнэ.'
 if(a==='cancel')html+='Энэ захиалгыг цуцлах уу?'
 $('heading').textContent=verbs[a];$('fields').innerHTML=html;$('error').textContent='';cmd={a,p}
 $('action').oninput=()=>{
 if(!$('quote'))return
 let f=$('action').elements,n=nights(f.arrival.value,f.departure.value)
 let overlap=data.stays.some(x=>x.room===r.id&&x.id!==id&&['in','booked'].includes(x.state)&&x.arrival<f.departure.value&&x.departure>f.arrival.value)
 $('quote').textContent=overlap?'Энэ хугацаанд захиалгатай.':n>0?n+' хоног · '+money(n*(b?.rate||r.rate)):'Огноог шалгана уу.'
 }
 $('action').oninput();dialog.showModal()
}
$('back').onclick=()=>dialog.close()
dialog.onclose=()=>{$('fields').replaceChildren()}
dialog.oncancel=e=>{if(busy)e.preventDefault()}
$('action').onsubmit=async e=>{
 e.preventDefault();if(busy)return
 const {a,p}=cmd
 busy=true;seq++;$('submit').disabled=$('back').disabled=true
 try{
 let values=Object.fromEntries(new FormData(e.target))
 if(a==='accept')p.rate=room(values.room).rate
 await api(a==='accept'?'book':a,{...values,...p})
 dialog.close()
 if(a==='book'||a==='accept'){tab='stays';$('search').value=''}
 await refresh()
 }catch(e){$('error').textContent=msg(e)}
 finally{busy=false;$('submit').disabled=$('back').disabled=false}
}
