const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../assets/front-desk.js'),'utf8');
const dt='2026-12-29',at=dt+'T05:00:00Z',elt={},events=[];
const b={id:'b1',unit:'201',name:'=Демо Зочин',branch:'Landmark Hotel',state:'Байрлаж буй',start:dt,end:'2026-12-30',total:240000,fdPayments:[{id:'p1',date:dt,at,by:'reception',roomAt:'201',guestAt:'=Демо Зочин',method:'Бэлэн',amount:30000,restaurantAmount:10000}],fdCharges:[{id:'c1',category:'restaurant',name:'POS #101',qty:1,price:40000,amount:40000,posOrderId:'pos-transfer',at,by:'rest',roomAt:'201',guestAt:'=Демо Зочин'}]};
function el(k){return elt[k]??={value:'',checked:false,querySelector:()=>({hidden:false,focus(){}}),hidden:false,innerHTML:'',textContent:'',required:true,append(){}}}
let currentDate=dt;
const ctx={console,window:{},branches:['Landmark Hotel','Landmark Restaurant','Bugat Resort'],today:()=>currentDate,localDay:t=>t.slice(0,10),dayadd:()=> '2026-12-30',demoRole:'reception',roleProfiles:{reception:{user:'reception'},restaurant:{user:'rest'},manager:{user:'admin'},accountant:{user:'accountant'}},db:{bookings:[b],stock:[],sales:[{id:'p1',branch:'Landmark Hotel',type:'Орлого',date:dt,amount:20000},{id:'p1-rest',branch:'Landmark Restaurant',type:'Орлого',date:dt,amount:10000},{id:'p-pos',posOrderId:'pos-direct',branch:'Landmark Restaurant',type:'Орлого',date:dt,amount:25000},{id:'legacy',branch:'Landmark Hotel',type:'Орлого',date:dt,amount:99999}],cleaning:[],housekeeping:{},posOrders:[
{id:'pos-transfer',no:101,table:'1',status:'paid',payment:{method:'Өрөөнд бичсэн',total:40000,at,by:'rest',bookingId:'b1',room:'201'}},
{id:'pos-orphan',no:102,table:'2',status:'paid',payment:{method:'Өрөөнд бичсэн',total:2000,at,by:'rest',bookingId:'missing',room:'202'}},
{id:'pos-direct',no:103,table:'3',status:'paid',payment:{method:'Карт',total:25000,at,by:'rest',tender:25000,change:0}}],
posTableMeta:{},posShift:{id:'s1'}},unitlist:[{name:'201',branch:'Landmark Hotel',type:'Standard Twin',floor:2,price:200000}],roomStates:[],roomStateColors:[],roomStateClass:[],roomLabels:[],roomtypes:[],active:b=>!['Цуцалсан','Гарсан'].includes(b.state),canManageBooking:()=>['reception','manager'].includes(ctx.demoRole),canBranch:b=>ctx.demoRole==='manager'||(ctx.demoRole==='restaurant'&&b==='Landmark Restaurant')||(ctx.demoRole==='reception'&&b==='Landmark Hotel'),bookingPage:()=>'',roomAction:()=>{},newBooking:()=>{},checkout:()=>{},getUnitState:()=> 'Байрлаж буй',otaOverlap:()=>false,cancelBooking:()=>{},modal:(t,f,h)=>{ctx.form={t,f,h}},field:(name,label,type,value,opts)=>({name,label,type,value,opts}),$:el,changed:m=>{ctx.message=m},pmsEvent:()=>{},toast:m=>{ctx.message=m},confirm:()=>true,closeModal:()=>{},render:()=>{},money:n=>String(n),esc:s=>String(s),status:s=>s,table:(h,r)=>JSON.stringify({h,r}),button:(x,y)=>x+':'+y,heading:()=>'',pmsHistoryPanel:()=>'',exportRooms:()=>'',otaDownload:(file,data)=>ctx.download={file,data},id:(()=>{let n=0;return()=> 'id'+(++n)})(),validOTADate:d=>/^\d{4}-\d{2}-\d{2}$/.test(d),currentOrder:()=>ctx.db.posOrders.find(x=>x.status==='open'),posTotal:o=>o.lines.reduce((n,x)=>n+x.price*x.qty,0),localStorage:{setItem:(k,v)=>{ctx.saved=JSON.parse(v);events.push('saved')}},key:'demo',showReceipt:()=>{}};
vm.createContext(ctx);vm.runInContext(src,ctx);const F=ctx.window.FrontDesk;
F.reportSave();let r=ctx.db.fdReports[0];
assert.equal(r.paidTotal,55000,'Receipt-only total, no double-counted mirrors or transfers');
assert.equal(r.hotelPaid,20000);assert.equal(r.restaurantDirect,25000);assert.equal(r.restaurantRoomPaid,10000);assert.equal(r.restaurantPaid,35000);
assert.equal(r.roomTransferTotal,42000);assert.equal(r.roomTransferMatched,40000);assert.equal(r.restaurantOutstanding,30000);
assert.equal(r.byMethod.Бэлэн,30000);assert.equal(r.byMethod.Карт,25000);assert.equal(r.byAccount.reception,30000);assert.equal(r.byAccount.rest,25000);
assert.equal(r.byRoom['201'],30000);assert.equal(r.byGuest.length,1);assert.equal(r.byGuest[0].ref,'b1');
assert(r.exceptions.some(x=>x.ref==='legacy'));assert(r.exceptions.some(x=>x.ref==='pos-orphan'));assert(!r.exceptions.some(x=>x.ref==='p1-rest'));
F.savedCSV(r.id);assert.match(ctx.download.data,/'=Демо Зочин/);assert.match(ctx.download.data,/55000/);assert.match(ctx.download.data,/42000/);
assert.equal(typeof F.paperOpen,'function');assert.equal(typeof F.paperCSV,'function');
ctx.demoRole='accountant';const before=ctx.db.fdReports.length;F.reportSave();assert.equal(ctx.db.fdReports.length,before);F.reportDownload();assert.match(ctx.download.file,/Landmark-report/);
assert.match(F.financePage(),/Борлуулалт ба төлбөрийн тайлан/);assert(!F.financePage().includes('Тайлан хадгалах:'));
const beforeForm=ctx.form;F.pay('b1');assert.equal(ctx.form,beforeForm);F.nightClose();assert.equal(ctx.db.fdNightAudits,undefined);
ctx.demoRole='restaurant';const prev=ctx.download;F.reportDownload();assert.equal(ctx.download,prev);
ctx.demoRole='reception';el('fdNightAck').checked=true;el('fdNightReason').value='Баримтгүй демо болон холбоосын зөрүү';
F.nightClose();assert.match(ctx.message,/бодитоор тулгасан дүн/);
[31000,0,0,0,0,24000,0,0].forEach((v,i)=>el('fdNightCount'+i).value=String(v));
F.nightClose();assert.match(ctx.message,/удирдлага/);assert.equal(ctx.db.fdNightAudits,undefined);
F.pay('b1');const stale=ctx.form.h;
ctx.demoRole='manager';F.nightClose();assert.equal(ctx.db.fdNightAudits.length,1);
const n=ctx.db.fdNightAudits[0];assert.equal(n.variance,0);assert.equal(n.absoluteVariance,2000);assert.equal(n.report.paidTotal,55000);assert.equal(n.email,'disabled');assert.equal(F.financialPostingOpen(),false);
assert.throws(()=>stale({amount:'1000',method:'Бэлэн'}),/Ажлын огноо/);
const count=ctx.db.bookings[0].fdPayments.length;F.pay('b1');assert.equal(ctx.db.bookings[0].fdPayments.length,count);F.nightClose();assert.equal(ctx.db.fdNightAudits.length,1);
ctx.db.bookings[0].fdPayments[0].amount=1;F.reportSave();assert.equal(ctx.db.fdReports.at(-1).paidTotal,55000,'Closed report must read frozen archive');
ctx.demoRole='accountant';F.nightCSV(dt);assert.match(ctx.download.file,/night-audit/);assert.match(ctx.download.data,/2000/);assert.match(ctx.download.data,/55000/);
currentDate='2026-12-30';assert.equal(F.financialPostingOpen(),true,'Next business day opens normally');
console.log('PASS: 55,000 receipt-only incl POS direct, 42,000 transfers non-cash, 30,000 restaurant outstanding; legacy mirrors excluded; scoped report/CSV; offset variance locked; immutable archive; next day.');
