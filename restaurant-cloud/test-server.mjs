import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import worker from './worker.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec(fs.readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const DB={prepare(sql){return {bind(...params){const stmt=sqlite.prepare(sql);return {async all(){return {results:stmt.all(...params)}},async first(){return stmt.get(...params)},async run(){const r=stmt.run(...params);return {meta:{changes:Number(r.changes)}}}}}}}};
const env={DB,POS_TOKEN:'a'.repeat(64),TABLE_MASTER:'b'.repeat(64)};
createServer(async (req,res)=>{let body='';for await(const q of req)body+=q;const headers={'Content-Type':'application/json','Origin':'https://jaybee-studio.github.io',...(req.headers.authorization?{Authorization:req.headers.authorization}:{})};const r=await worker.fetch(new Request('https://test.example/api/service',{method:'POST',headers,body}),env);res.writeHead(r.status,{'Content-Type':'application/json'});res.end(await r.text())}).listen(18733,'127.0.0.1');
