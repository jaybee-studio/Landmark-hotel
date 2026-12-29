import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {parseGuestDocument,parseTd3} from './guest-document-parser.mjs';
import {guestDocumentRoute,purgeExpiredGuestDocuments,encryptGuestPayload,decryptGuestPayload,validArchiveJpeg} from './guest-documents.mjs';

const mrz='P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10';
let fields=parseGuestDocument(mrz,'passport').fields;
assert.equal(fields.surname,'ERIKSSON');assert.equal(fields.givenName,'ANNA MARIA');assert.equal(fields.nationality,'UTO');assert.equal(fields.address,'');assert.equal(fields.location,'');
assert.equal(parseTd3(mrz.replace('L898902C36','L898902C39')),null);
fields=parseGuestDocument('Ургийн овог: ЖИШЭЭ\nНэр: ТУРШИЛТ\nИргэншил: Монгол\nХаяг: Туршилтын гудамж\nАймаг / Нийслэл: Орхон','mn-id').fields;
assert.equal(fields.surname,'ЖИШЭЭ');assert.equal(fields.givenName,'ТУРШИЛТ');assert.equal(fields.address,'Туршилтын гудамж');assert.equal(fields.location,'Орхон');
assert.equal(parseGuestDocument('Passport Country / Place of birth','passport').fields.address,'');
assert.equal(parseGuestDocument('Нэршил: ТУРШИЛТ','mn-id').fields.givenName,'');
console.log('PASS Mongolian labels; valid ICAO example MRZ; invalid MRZ; no inferred address/location');

const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8')+readFileSync(new URL('guest-documents.sql',import.meta.url),'utf8');
const db=new DatabaseSync(':memory:');db.exec(schema);const run=(sql,...args)=>db.prepare(sql).run(...args);
run("INSERT INTO erp_users(id,access_subject,email,role,branch_id,active) VALUES ('m','m','m@example.invalid','manager',NULL,1),('r','r','r@example.invalid','reception','hotel',1),('h','h','h@example.invalid','housekeeping','hotel',1),('z','z','z@example.invalid','resort','resort',1)");
run("INSERT INTO erp_units(id,branch_id,number,unit_type,floor,daily_rate) VALUES ('u','hotel','999','QA',1,100)");
run("INSERT INTO erp_bookings(id,branch_id,unit_id,guest_name,arrival,departure,total,nightly_rate,created_by) VALUES ('b','hotel','u','QA','2040-01-01','2040-01-02',100,100,'r')");
const adapter={prepare(sql){return {bind(...params){return {async all(){return {results:db.prepare(sql).all(...params)}},async first(){return db.prepare(sql).get(...params)},async run(){return {meta:{changes:Number(db.prepare(sql).run(...params).changes)}}}}}}},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
const env={DB:adapter,GUEST_DOCS_ENABLED:'1',GUEST_DOC_PURGE_ENABLED:'1',GUEST_DOC_RETENTION_DAYS:'30',GUEST_DOC_KEY_VERSION:'test-v1',GUEST_DOC_AES_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
const reception={id:'r',role:'reception',branch_id:'hotel'},manager={id:'m',role:'manager',branch_id:null},house={id:'h',role:'housekeeping',branch_id:'hotel'},resort={id:'z',role:'resort',branch_id:'resort'};
// Generated 128x128 white JPEG labeled 'QA ONLY', no identity data.
const img=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCACAAIADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iisK61u/N9ewaZpaXiWG0XDPc+UxcqH2RjadzbWU8lR8wGeuADdorn7fxXBd61p9pbwGS0vbZJo7vfj5nVnRNuO6RuxOeOOOeI7jxRcQw3uoR6aj6PZSvHPcm4xJiNtsrrHtIKqQ2csCdrYHTIB0lFcla+NxOl+JNPMU1tqcdkiGbPmxPd/ZhMDt4+YP8v+zjPINa9rq899ol5fWtkHnhmuoY7cy481oZXjHzY43bM9OM98ZoA1qKx9E8QQa/JNJYxlrKNIyLgnBaRl3FNuOCqlM89WI6g1sUAFFFFABRRRQAUUUUAFFFFABXP6hoepmfUJtF1aGwa/UGbzrQz7ZAgQSJh1wdqqOcj5Rx1z0FFAHJWXgWztLaBl+zLqEE0EkV2tuC0UcQRBEpJ3bSiFTz/ETirNx4YuJob3T49SRNHvZXlntjb5kxI26VFk3ABWJbOVJG5sHpjpKKAOSuvBAnSxKagYprbU5L15BDnzYnu/tJhI3cfME+b/AGc45IrT0bSdR0mSWI6hazWL3NxcCMWjLKPNleTG/wAwg4L4+7yB2raooAz9F0pdHsZLZZA4e6uLnITbjzZnkxjPbfjPfHbpWhRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAf/9k=",'base64');
const fake=Buffer.alloc(150);fake[0]=255;fake[1]=216;fake[148]=255;fake[149]=217;assert.equal(validArchiveJpeg(fake),false);assert.equal(validArchiveJpeg(img),true);
const payload={kind:'mn-id',fields,imagesBase64:[img.toString('base64')],reviewed:true,authorized:true};
async function call(actor,method='GET',params='branch=hotel&booking_id=b',data,opts={}){
 const headers={};if(method!=='GET')headers.Origin=opts.origin||'https://erp.example.invalid';if(data)headers['Content-Type']='application/json';
 const r=await guestDocumentRoute(new Request('https://erp.example.invalid/api/erp/guest-documents?'+params,{method,headers,...(data?{body:JSON.stringify(data)}:{})}),opts.env||env,actor);assert.ok(r.headers.get('Cache-Control').includes('no-store'));return [r.status,await r.json()];
}
assert.equal((await call(null))[0],403);assert.equal((await call(house))[0],403);assert.equal((await call(resort))[0],403);
assert.equal((await call(reception,'GET','branch=hotel&status=1',null,{env:{...env,GUEST_DOC_AES_KEY:''}}))[0],503);
assert.equal((await call(reception,'GET','branch=hotel&status=1'))[1].enabled,true);
assert.equal((await call(reception,'POST',undefined,payload,{origin:'https://evil.example.invalid'}))[0],403);
assert.equal((await call(reception,'POST',undefined,{...payload,reviewed:false}))[0],400);
assert.equal((await call(reception,'POST',undefined,{...payload,authorized:false}))[0],400);
assert.equal((await call(reception,'POST',undefined,{...payload,imagesBase64:['abc=']}))[0],415);assert.equal((await call(reception,'POST',undefined,{...payload,imagesBase64:[fake.toString('base64')]}))[0],415);
const result=await call(reception,'POST',undefined,payload);assert.equal(result[0],201);const id=result[1].id;
const doc=db.prepare('SELECT * FROM erp_guest_documents WHERE id=?').get(id);
assert.equal(doc.encrypted_payload.includes('ТУРШИЛТ'),false);assert.equal(doc.encrypted_payload.includes(img.toString('base64')),false);assert.notEqual(doc.encrypted_payload,payload.imagesBase64[0]);
const second=await call(reception,'POST',undefined,payload);assert.equal(second[0],201);
assert.notEqual(doc.nonce,db.prepare('SELECT nonce FROM erp_guest_documents WHERE id=?').get(second[1].id).nonce);
const listing=await call(reception);assert.equal(listing[1].result.length,2);assert.equal(listing[1].result.some(x=>'fields' in x||'encrypted_payload' in x),false);
const detail=await call(reception,'GET','branch=hotel&booking_id=b&document_id='+id);assert.equal(detail[0],200);assert.equal(detail[1].fields.givenName,'ТУРШИЛТ');assert.equal(detail[1].imagesBase64[0],img.toString('base64'));
assert.equal((await call(reception,'DELETE','branch=hotel&booking_id=b&document_id='+id))[0],403);
assert.equal((await call(manager,'DELETE','branch=hotel&booking_id=b&document_id='+id))[0],200);
assert.equal((await call(reception,'GET','branch=hotel&booking_id=b&document_id='+id))[0],404);
const id2=second[1].id;
const original=db.prepare('SELECT encrypted_payload FROM erp_guest_documents WHERE id=?').get(id2).encrypted_payload;
const corrupted=(original[0]==='A'?'B':'A')+original.slice(1);run('UPDATE erp_guest_documents SET encrypted_payload=? WHERE id=?',corrupted,id2);
assert.equal((await call(reception,'GET','branch=hotel&booking_id=b&document_id='+id2))[0],409);
run('UPDATE erp_guest_documents SET encrypted_payload=? WHERE id=?',original,id2);
await purgeExpiredGuestDocuments(env,Math.floor(Date.now()/1000)+31*86400);
assert.equal(db.prepare('SELECT count(*) n FROM erp_guest_documents').get().n,0);assert.equal((await call(reception,'GET','branch=hotel&booking_id=b&document_id='+id2))[0],404);
const events=db.prepare('SELECT operation,document_id,booking_id,actor_id FROM erp_guest_doc_events').all();for(const op of ['archive','list','read','delete','expire'])assert.ok(events.some(e=>e.operation===op));
console.log('PASS fail-closed config, branch/role isolation, CSRF, review & authorization, encrypted data, independent nonce, metadata-only list, audit, manager delete, tamper rejection, expiry purge');
