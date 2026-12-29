/* OCR result parser. Treat extracted text only as suggestions; never as verified identity. */
const WEIGHTS=[7,3,1];
export function mrzDigit(s){let n=0;for(let i=0;i<s.length;i++){const c=s[i];const v=c==='<'?0:/^[0-9]$/.test(c)?Number(c):/^[A-Z]$/.test(c)?c.charCodeAt(0)-55:-1;if(v<0)return null;n+=v*WEIGHTS[i%3]}return String(n%10)}
export function parseTd3(text){
 const lines=String(text||'').toUpperCase().split(/\r?\n/).map(x=>x.replace(/\s/g,''));
 for(let i=0;i<lines.length-1;i++){
  const a=lines[i],b=lines[i+1];
  if(!/^P[A-Z<][A-Z]{3}[A-Z<]{39}$/.test(a)||!(/^[A-Z0-9<]{44}$/).test(b))continue;
  const checks=[[b.slice(0,9),b[9]],[b.slice(13,19),b[19]],[b.slice(21,27),b[27]],[b.slice(0,10)+b.slice(13,20)+b.slice(21,43),b[43]]];
  if(!checks.every(([s,d])=>mrzDigit(s)===d))continue;
  const personal=b.slice(28,42);if(b[42]!==mrzDigit(personal)&&!(b[42]==='<'&&/^<+$/.test(personal)))continue;
  if(!/^[A-Z]{3}$/.test(b.slice(10,13))||!/^\d{6}$/.test(b.slice(13,19))||!/^\d{6}$/.test(b.slice(21,27)))continue;
  const name=a.slice(5).split('<<'),surname=name.shift()?.replace(/<+/g,' ').trim(),givenName=name.join(' ').replace(/<+/g,' ').trim();
  if(surname&&givenName)return {surname,givenName,nationality:b.slice(10,13),method:'validated-mrz'};
 }
 return null;
}
const labels={
 surname:/^(?:ургийн\s*овог|овог|surname|family\s*name)(?:\s*\/\s*(?:surname|family name|ургийн овог|овог))?\s*(?::|[-–])?\s*/iu,
 patronymic:/^(?:эцэг\s*\/?эх\/?\s*[-–]?ийн\s*нэр|эцэг\s*\/\s*эх\s*\/-ийн нэр|эцгийн\s*нэр|father['’]?s\s*name|patronymic)\s*(?::|[-–])?\s*/iu,
 givenName:/^(?:өөрийн\s*нэр|нэр|given\s*names?|first\s*name)(?:\s*\/\s*(?:given names?|first name|нэр))?\s*(?::|[-–])?\s*/iu,
 nationality:/^(?:иргэншил|харьяалал|nationality|citizenship)\s*(?::|[-–])?\s*/iu,
 address:/^(?:оршин\s*суугаа\s*хаяг|оршин\s*суух\s*хаяг|хаяг|address)(?:\s*\/\s*address)?\s*(?::|[-–])?\s*/iu,
 location:/^(?:аймаг\s*\/\s*нийслэл|аймаг\s*,\s*нийслэл|city\s*\/\s*province|city|province|байршил|location)\s*(?::|[-–])?\s*/iu
};
const anyLabel=s=>Object.values(labels).some(re=>re.test(s))||/^(?:регистр|registration|төрсөн|date of|огноо|дугаар|document|sex|хүйс|valid|expiry|гарын үсэг)/iu.test(s);
function labelValue(lines,re,field){
 for(let i=0;i<lines.length;i++){
  const m=lines[i].match(re);if(!m)continue;
  // Require a delimiter, whitespace or end at the label boundary; avoid "Нэршил", etc.
  const prefix=m[0];if(prefix!==lines[i]&&!/[\s:\-–]$/.test(prefix))continue;
  const tail=lines[i].slice(prefix.length).trim(),s=tail||lines[i+1]||'';
  if(!s||anyLabel(s)||s.length>250||/[<>]/.test(s))continue;
  if(['surname','givenName','patronymic'].includes(field)&&(!/^[\p{L}\p{M}][\p{L}\p{M} .’'\-]{0,99}$/u.test(s)))continue;
  return s;
 }
 return '';
}
export function parseGuestDocument(text,kind){
 if(!['passport','mn-id'].includes(kind))throw Error('Unsupported document');
 const lines=String(text||'').normalize('NFKC').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const fields={surname:'',givenName:'',patronymic:'',nationality:'',address:'',location:''};const sources={};
 for(const [key,re] of Object.entries(labels)){let v=labelValue(lines,re,key);if(v){fields[key]=v;sources[key]='printed-label'}}
 if(kind==='passport'){const mrz=parseTd3(text);if(mrz)for(const key of ['surname','givenName','nationality'])if(!fields[key]){fields[key]=mrz[key];sources[key]=mrz.method}}
 return {fields,sources};
}
