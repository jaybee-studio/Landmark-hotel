const form=document.querySelector('form'),statusBox=document.querySelector('[role=status]'),submit=form.querySelector('button')
const request=crypto.randomUUID()
form.arrival.min=new Date(Date.now()+28800000).toISOString().slice(0,10)
form.arrival.onchange=()=>{if(form.arrival.value)form.departure.min=new Date(Date.parse(form.arrival.value)+86400000).toISOString().slice(0,10)}
form.onsubmit=async e=>{
 e.preventDefault();submit.disabled=true
 try{
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'request',p:{...Object.fromEntries(new FormData(form)),request}}),signal:AbortSignal.timeout(15000)})
 if(res.ok){form.replaceChildren();form.textContent='Хүсэлт хүлээн авлаа. Өрөө хараахан баталгаажаагүй. Ресепшн тантай утсаар холбогдоно.';return}
 const {code}=await res.json()
 statusBox.textContent=code==='LIMIT'?'10 минутын дараа оролдоно уу.':code==='DATES'?'Сул өрөө олдсонгүй. Огноогоо шалгана уу.':'Нэр, утас, огноогоо шалгана уу.'
 }catch{statusBox.textContent='Холболт тасарлаа. Хүсэлт очсон эсэхийг ресепшнээс лавлана уу.'}
 finally{submit.disabled=false}
}
