const fs=require('node:fs');const SCHEMA=fs.readFileSync(__dirname+'/schema.sql','utf8');const WORKER=fs.readFileSync(__dirname+'/worker.mjs','utf8');

const {DatabaseSync}=require('node:sqlite'),assert=require('assert/strict');
(async()=>{
 const mod=await import(require('node:url').pathToFileURL(__dirname+'/worker.mjs').href);
 const db=new DatabaseSync(':memory:');db.exec(SCHEMA);const run=(q,...a)=>db.prepare(q).run(...a);
 run("insert into erp_users(id,access_subject,email,branch_id,role,active) values ('m','fixture-m','m@example.invalid',NULL,'manager',1),('r','fixture-r','r@example.invalid','hotel','reception',1),('c','fixture-c','c@example.invalid','restaurant','restaurant',1),('s','fixture-s','s@example.invalid','hotel','housekeeping',1),('x','fixture-x','x@example.invalid','hotel','reception',0)");
 const adapter={prepare(sql){return {bind(...params){return {async all(){return {results:db.prepare(sql).all(...params)}},async first(){return db.prepare(sql).get(...params)},async run(){return {meta:{changes:Number(db.prepare(sql).run(...params).changes)}}}}}}},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB:adapter,ACCESS_ISSUER:'https://landmark-fixture.cloudflareaccess.com',ACCESS_AUD:'fixture-audience'};
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const pub=await crypto.subtle.exportKey('jwk',keys.publicKey);Object.assign(pub,{kid:'key-1',alg:'RS256',use:'sig'});
 globalThis.fetch=async(url,opts)=>{assert.equal(String(url),env.ACCESS_ISSUER+'/cdn-cgi/access/certs');return Response.json({keys:[pub]})};
 async function token(u,overrides={}){const head=Buffer.from(JSON.stringify({alg:'RS256',kid:'key-1'})).toString('base64url'),claims={sub:'fixture-'+u,email:u+'@example.invalid',iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUD],exp:Math.floor(Date.now()/1000)+300,...overrides},body=Buffer.from(JSON.stringify(claims)).toString('base64url'),sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(head+'.'+body));return head+'.'+body+'.'+Buffer.from(sig).toString('base64url')}
 const origin='https://erp.example.invalid';
 async function docGate(u){const h={};if(u)h['Cf-Access-Jwt-Assertion']=await token(u);return (await mod.default.fetch(new Request(origin+'/api/erp/guest-documents?branch=hotel&status=1',{headers:h}),env)).status}
 assert.equal(await docGate(null),401);assert.equal(await docGate('s'),403);assert.equal(await docGate('r'),503);console.log('PASS guest document endpoint respects JWT, role and config gates');
 async function call(u,module,branch,body,options={}){const headers={};if(u)headers['Cf-Access-Jwt-Assertion']=options.jwt||await token(u);if(body){headers['Content-Type']='application/json';headers.Origin=options.origin||origin}
 const request=new Request(origin+'/api/erp?module='+String(module)+'&branch='+String(branch),{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})});const out=await mod.default.fetch(request,env);return [out.status,await out.json()]}
 assert.equal((await call(null,'dashboard','hotel'))[0],401);
 assert.equal((await call('r','dashboard','hotel',null,{jwt:await token('r',{exp:1})}))[0],401);
 assert.equal((await call('r','dashboard','hotel',null,{jwt:await token('r',{aud:['wrong']})}))[0],401);
 assert.equal((await call('r','dashboard','hotel',null,{jwt:await token('r',{iss:'https://wrong.cloudflareaccess.com'})}))[0],401);
 let broken=await token('r');broken=broken.slice(0,-8)+'AAAAAAAA';assert.equal((await call('r','dashboard','hotel',null,{jwt:broken}))[0],401);
 assert.equal((await call('x','dashboard','hotel'))[0],403);
 assert.equal((await call('r','bookings','resort'))[0],403);assert.equal((await call('s','bookings','hotel'))[0],403);assert.equal((await call('c','staff','restaurant'))[0],403);
 assert.equal((await call('m','session','hotel'))[1].role,'manager');
 let body={action:'room-create',branch:'hotel',id:'u1',number:'201',unit_type:'Twin',floor:2,daily_rate:150000};
 assert.equal((await call('m','rooms','hotel',body,{origin:'https://attacker.invalid'}))[0],403);
 assert.equal((await call('r','rooms','hotel',body))[0],403);
 assert.equal((await call('m','rooms','hotel',body))[0],201);
 let now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ulaanbaatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(),tomorrow=new Date(Date.parse(now+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 let booking={action:'booking-create',branch:'hotel',id:'booking1',unit_id:'u1',guest_name:'QA only',arrival:now,departure:tomorrow,walkin:true};
 assert.equal((await call('s','bookings','hotel',booking))[0],403);
 assert.equal((await call('r','bookings','hotel',booking))[0],201);
 assert.equal((await call('r','bookings','hotel',{...booking,id:'booking2'}))[0],409);
 assert.equal((await call('r','bookings','hotel'))[1].result.length,1);
 assert.equal((await call('r','bookings','hotel',{action:'booking-checkout',branch:'hotel',id:'booking1',version:1}))[0],409);
 assert.equal((await call('r','payments','hotel',{action:'booking-payment',branch:'hotel',booking_id:'booking1',id:'p1',amount:150000,method:'cash'}))[0],201);
 assert.equal((await call('r','bookings','hotel',{action:'booking-checkout',branch:'hotel',id:'booking1',version:1}))[0],201);
 assert.equal((await call('s','housekeeping','hotel'))[1].result.length,1);
 assert.equal((await call('r','finance','hotel',{action:'finance-record',branch:'hotel',id:'e',kind:'expense',description:'fixture',amount:10}))[0],403);
 assert.equal((await call('m','finance','hotel',{action:'finance-record',branch:'hotel',id:'e',kind:'expense',description:'fixture',amount:10}))[0],201);
 assert.equal((await call('m','dashboard','hotel'))[1].result.income,150000);
 assert.equal((await call('m','dashboard','hotel'))[1].result.expense,10);
 assert.equal((await call('r','attendance','hotel',{action:'attendance-record',branch:'hotel'}))[0],503);

 assert.equal((await call('r','pos:menu','restaurant'))[0],403);assert.equal((await call('c','pos:menu','hotel'))[0],403);
 assert.equal((await call('c','pos','restaurant',{action:'pos-menu-create',branch:'restaurant',id:'food',name:'QA food',category:'QA',price:8500}))[0],403);
 assert.equal((await call('m','pos','restaurant',{action:'pos-menu-create',branch:'restaurant',id:'food',name:'QA food',category:'QA',price:8500}))[0],201);
 assert.equal((await call('m','pos','restaurant',{action:'pos-table-create',branch:'restaurant',id:'t1',number:'1',seats:4}))[0],201);
 assert.equal((await call('c','pos:menu','restaurant'))[1].result[0].price,8500);
 assert.equal((await call('c','pos','restaurant',{action:'pos-shift-open',branch:'restaurant',id:'sh',opening:10000}))[0],201);
 assert.equal((await call('c','pos','restaurant',{action:'pos-order-create',branch:'restaurant',id:'o',table_id:'t1'}))[0],201);
 assert.equal((await call('c','pos','restaurant',{action:'pos-line-add',branch:'restaurant',id:'l',order_id:'o',menu_id:'food',quantity:2,price:1}))[0],201);
 assert.equal((await call('c','pos:lines','restaurant'))[1].result[0].unit_price,8500);
 assert.equal((await call('c','pos','restaurant',{action:'pos-payment',branch:'restaurant',id:'pp',order_id:'o',shift_id:'sh',method:'cash',tender:20000}))[0],409);
 assert.equal((await call('c','pos','restaurant',{action:'pos-line-next',branch:'restaurant',id:'l',from:'draft'}))[0],201);
 assert.equal((await call('c','pos','restaurant',{action:'pos-payment',branch:'restaurant',id:'pp',order_id:'o',shift_id:'sh',method:'cash',tender:20000,amount:1}))[0],201);
 assert.equal((await call('c','pos:settlements','restaurant'))[1].result[0].amount,17000);
 assert.equal((await call('c','pos','restaurant',{action:'pos-shift-close',branch:'restaurant',id:'sh',counted:27000}))[0],201);
 console.log('PASS authenticated POS catalog, menu pricing, floor order, kitchen transition, settlement, shift close');
 console.log('PASS RSA-JWT real signature, expiry, issuer, audience, forgery; active enrollment; role/branch isolation; CSRF; authenticated room creation, check-in/overlap/pay/checkout, housekeeping queue, finance rollup, no fake attendance');
})().catch(e=>{console.error(e);process.exitCode=1});
