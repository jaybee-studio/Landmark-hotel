const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
let src=fs.readFileSync(__dirname+'/assets/front-desk.js','utf8');
const ctx={
  console,window:{},branches:['Landmark Hotel','Landmark Restaurant','Bugat Resort'],today:()=> '2026-12-24',localDay:()=> '2026-12-24',dayadd:()=> '2026-12-25',demoRole:'reception',roleProfiles:{reception:{user:'reception'},restaurant:{user:'rest'},manager:{user:'admin'}},
  db:{bookings:[{id:'a1',unit:'201',name:'Demo',branch:'Landmark Hotel',state:'Байрлаж буй',start:'2026-12-24',end:'2026-12-26',total:300000}],stock:[{id:'i2',name:'Ундны ус',branch:'Landmark Hotel',qty:18}],sales:[],cleaning:[],housekeeping:{},posOrders:[],posTableMeta:{},posShift:{id:'s1'}},
  unitlist:[{name:'201',branch:'Landmark Hotel',type:'Standard Twin',floor:2,price:150000}],roomStates:[],roomStateColors:[],roomStateClass:[],roomLabels:[],roomtypes:[],active:b=>!['Цуцалсан','Гарсан'].includes(b.state),canManageBooking:()=>['reception','manager'].includes(ctx.demoRole),canBranch:b=>ctx.demoRole==='manager'||(ctx.demoRole==='restaurant'&&b==='Landmark Restaurant')||(ctx.demoRole==='reception'&&b==='Landmark Hotel'),
  bookingPage:()=>'',roomAction:()=>{},newBooking:()=>{},checkout:()=>{},getUnitState:()=> 'Бэлэн',otaOverlap:()=>false,cancelBooking:()=>{},modal:(t,f,h)=>{ctx.form={t,f,h}},field:(name,label,type,value,opts)=>({name,label,type,value,opts}),$:()=>({querySelector:()=>({hidden:false,focus:()=>{}}),hidden:false,innerHTML:'',textContent:'',required:true,append:()=>{}}),
  changed:m=>{ctx.message=m},pmsEvent:()=>{},toast:m=>{ctx.message=m},confirm:()=>true,closeModal:()=>{},render:()=>{},money:n=>String(n),esc:s=>String(s),status:s=>s,table:(h,r)=>JSON.stringify({h,r}),button:(x,y)=>x+':'+y,heading:()=>'',pmsHistoryPanel:()=>'',exportRooms:()=>'',otaDownload:(file,data)=>ctx.download={file,data},
  id:(()=>{let n=0;return()=> 'id'+(++n)})(),validOTADate:()=>true,currentOrder:()=>ctx.db.posOrders.find(x=>x.status==='open'),posTotal:o=>o.lines.reduce((n,x)=>n+x.price*x.qty,0),localStorage:{setItem:(k,v)=>ctx.saved=JSON.parse(v)},key:'demo',showReceipt:()=>{},
};
vm.createContext(ctx);vm.runInContext(src,ctx);const F=ctx.window.FrontDesk, b=()=>ctx.db.bookings[0],submit=x=>ctx.form.h(x),qty=()=>ctx.db.stock.find(x=>x.id==='i2').qty;
F.minibar('a1'); const item=ctx.form.f[0].opts[0];submit({item,qty:'2'});assert.equal(b().total,306000);assert.equal(qty(),16);
F.minibar('a1');assert.throws(()=>submit({item:ctx.form.f[0].opts[0],qty:'999'}));assert.equal(qty(),16);
F.laundry('a1');submit({name:'Цамц угаах',qty:'2',price:'7000',reference:''});assert.equal(b().total,320000);
F.service('a1');submit({name:'Нэмэлт ор',qty:'1',price:'20000',reference:''});assert.equal(b().total,340000);
F.discount('a1');submit({amount:'10000',reason:'Демо'});assert.equal(b().total,330000);
F.voidCharge(b().fdCharges[0].id);submit({reason:'Демо буцаалт'});assert.equal(b().total,324000);assert.equal(qty(),18);
F.restaurantCharge('a1');submit({name:'Гадаад ресторан',qty:'1',price:'10000',reference:'ABC'});assert.equal(b().total,334000);
F.restaurantCharge('a1');assert.throws(()=>submit({name:'Гадаад ресторан',qty:'1',price:'10000',reference:'abc'}));assert.equal(b().total,334000);
ctx.demoRole='restaurant';ctx.db.posOrders.push({id:'p1',no:'001',status:'open',table:'1',discount:500,lines:[{price:8500,qty:2,state:'sent'}]});
F.minibar('a1'); assert.equal(b().total,334000);F.chargeRoomPOS();assert.throws(()=>submit({unit:'201',verify:'202'}));submit({unit:'201',verify:'201'});assert.equal(b().total,350500);assert.equal(ctx.db.posOrders[0].status,'paid');assert.equal(ctx.db.sales.length,0);assert.throws(()=>submit({unit:'201',verify:'201'}));
ctx.demoRole='reception';F.checkout('a1');assert.match(ctx.message,/Үлдэгдэл/);assert.equal(b().state,'Байрлаж буй');
F.pay('a1');submit({amount:'350500',method:'Бэлэн'});assert.equal(b().fdPayments[0].restaurantAmount,26500);assert.equal(ctx.db.sales.reduce((n,x)=>n+x.amount,0),350500);assert.equal(ctx.db.sales.find(x=>x.branch==='Landmark Restaurant').amount,26500);
F.checkout('a1');assert.equal(b().state,'Гарсан');assert(ctx.db.cleaning.includes('201'));F.reportSave();assert.equal(ctx.db.fdReports.length,1);const r=ctx.db.fdReports[0];assert.equal(r.paidTotal,350500);assert.equal(r.restaurantPaid,26500);assert.equal(r.byCategory.minibar,0);assert.equal(r.byCategory.laundry,14000);assert.equal(r.byCategory.restaurant,26500);assert.equal(r.byMethod['Бэлэн'],350500);assert.equal(r.balanceTotal,0);
F.savedCSV(r.id);assert.match(ctx.download.file,/2026-12-24/);assert.match(ctx.download.data,/350500/);assert.match(ctx.download.data,/26500/);
ctx.db.bookings[0].fdPayments[0].amount=1;assert.equal(ctx.db.fdReports[0].paidTotal,350500);assert.equal(ctx.db.fdReports[0].payments[0].amount,350500);
ctx.demoRole='restaurant';F.reportSave();assert.equal(ctx.db.fdReports.length,1);
console.log('PASS: report snapshot, category and payment reconciliation, CSV export, immutable history and role restriction.');
console.log('PASS: minibar stock and reversal, quantity limits, laundry/service, discount, duplicate reference, POS transfer, role guards, restaurant allocation, balance and checkout.');
