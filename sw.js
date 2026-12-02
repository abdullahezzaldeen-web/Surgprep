/* Service worker: offline cache and background reminders */
const V='p1-v1',DATA='p1-data';
const ASSETS=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-180.png'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!==DATA).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

// Network first, cache as fallback, so updates arrive and the app still opens offline.
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  const ok=u.origin===location.origin||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
  if(!ok)return;
  e.respondWith(
    fetch(r).then(res=>{
      if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
      return res;
    }).catch(()=>caches.match(r).then(m=>m||(r.mode==='navigate'?caches.match('index.html'):Response.error())))
  );
});

async function getJ(k,d){try{const c=await caches.open(DATA);const r=await c.match(k);return r?await r.json():d}catch(e){return d}}
async function putJ(k,v){const c=await caches.open(DATA);await c.put(k,new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}}))}

// The page sends today's and tomorrow's reminders. They are shown here when the page is closed.
self.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='schedule')e.waitUntil(putJ('/__sched',{items:d.items||[],fired:d.fired||[]}));
  if(d.type==='fired')e.waitUntil((async()=>{const s=await getJ('/__sched',{items:[],fired:[]});s.fired.push(d.id);await putJ('/__sched',s)})());
});
async function showDue(){
  const s=await getJ('/__sched',{items:[],fired:[]}),now=Date.now();let changed=false;
  for(const it of s.items){
    if(it.at<=now&&now-it.at<3*3600000&&!s.fired.includes(it.id)){
      s.fired.push(it.id);changed=true;
      await self.registration.showNotification(it.title,{body:it.body,icon:'icon-192.png',badge:'icon-192.png',tag:it.id});
    }
  }
  if(changed)await putJ('/__sched',s);
}
// Runs on Chrome for Android when the app is installed. The browser decides how often.
self.addEventListener('periodicsync',e=>{if(e.tag==='p1-remind')e.waitUntil(showDue())});
// Web Push (only if you later add a push server).
self.addEventListener('push',e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){}
  e.waitUntil(self.registration.showNotification(d.title||'Study reminder',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png'}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{
    for(const c of cs){if('focus' in c)return c.focus()}
    return self.clients.openWindow('./index.html');
  }));
});
