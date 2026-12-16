// Greitas paleidimas: rodoma iš atminties, nauja versija parsiunčiama fone
const CACHE='autoistorija-v12';
const FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const net=fetch(e.request).then(r=>{if(r&&(r.ok||r.type==='opaque')){const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c))}return r}).catch(()=>null);
  e.waitUntil(net.then(()=>{}));
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||net.then(r=>r||caches.match('./index.html'))));
});

// Paspaudus pranešimą – atidaryti priminimus
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    for(const c of cs){if('focus' in c){c.navigate&&c.navigate('./#reminders');return c.focus()}}
    return self.clients.openWindow('./#reminders')}))});

// Foninis tikrinimas (kur telefonas leidžia) – kartą per ~12 val.
self.addEventListener('periodicsync',e=>{if(e.tag==='priminimai')e.waitUntil(checkReminders())});
function idbAll(db,s){return new Promise(r=>{try{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result||[]);q.onerror=()=>r([])}catch(x){r([])}})}
function pd(s){const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)}
async function checkReminders(){
  const db=await new Promise(r=>{const q=indexedDB.open('autoistorija',1);q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)});if(!db)return;
  const [cars,entries,rems]=await Promise.all([idbAll(db,'cars'),idbAll(db,'entries'),idbAll(db,'reminders')]);
  const now=new Date();now.setHours(0,0,0,0);let n=0;
  for(const r of rems){const c=cars.find(x=>x.id===r.carId);if(!c)continue;
    const odo=entries.filter(e=>e.carId===c.id&&e.odo).reduce((m,e)=>Math.max(m,e.odo),c.startOdo||0);
    let kmLeft=null,daysLeft=null;
    if(r.everyKm&&r.lastOdo!=null)kmLeft=r.lastOdo+r.everyKm-odo;
    if(r.everyMonths&&r.lastDate){const d=pd(r.lastDate);d.setMonth(d.getMonth()+r.everyMonths);daysLeft=Math.round((d-now)/864e5)}
    const over=(kmLeft!=null&&kmLeft<0)||(daysLeft!=null&&daysLeft<0);const due=over||(kmLeft!=null&&kmLeft<=1000)||(daysLeft!=null&&daysLeft<=30);
    if(!due)continue;n++;
    const t=[kmLeft!=null?(kmLeft<0?`${-kmLeft} km praleista`:`liko ${kmLeft} km`):null,daysLeft!=null?(daysLeft<0?`${-daysLeft} d. vėluoja`:`liko ${daysLeft} d.`):null].filter(Boolean).join(' · ');
    await self.registration.showNotification(`${over?'Vėluoja':'Artėja'}: ${r.title}`,{body:`${c.name} · ${t}`,tag:'rem-'+r.id,icon:'icon-192.png',badge:'icon-192.png',data:{url:'./#reminders'}});
  }
  try{if(self.navigator.setAppBadge){n?self.navigator.setAppBadge(n):self.navigator.clearAppBadge()}}catch(x){}
}
