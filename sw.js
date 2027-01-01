// Versioned shell, with legacy caches retained for clients opened during an upgrade.
const VERSION='4.10.11',CACHE='arxiv-swipe-v'+VERSION;
const ASSETS=['style.css','app.js','research.js','statistics.js','review-mail.js','math-config.js','vendor/tex-svg-full.js'];
const STATIC=['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];
const scope=self.registration.scope;
const absolute=p=>new URL(p,scope).href;
const versioned=(p,v=VERSION)=>absolute(p+'?v='+encodeURIComponent(v)+'&arxivFresh='+encodeURIComponent(v));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const paths=['./',...ASSETS.map(p=>versioned(p)),...STATIC];
 const c=await caches.open(CACHE);
 // Fetch without the HTTP cache. Do not activate a partially downloaded shell.
 const pairs=await Promise.all(paths.map(async p=>{const url=absolute(p);const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Missing shell: '+p);return [url,r]}));
 const html=await pairs[0][1].clone().text();
 const app=await pairs.find(([u])=>u===versioned('app.js'))[1].clone().text();
 if(!html.includes('v='+VERSION)||!app.includes("APP_VERSION='"+VERSION+"'"))throw Error('Deployment version mismatch');
 await Promise.all(pairs.map(([url,r])=>c.put(url,r)));
 // Existing clients can continue using their versioned assets; never remove previous caches here.
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{if(e.data?.type==='activate-update')self.skipWaiting()});
async function shellAsset(relative,u,req){const v=u.searchParams.get('v');if(v){const c=await caches.open('arxiv-swipe-v'+v);const hit=await c.match(req);if(hit)return hit;return fetch(req,{cache:'no-store'});}
 // Older shells used unversioned paths. Prefer the previous complete cache, not a new unversioned script.
 const keys=(await caches.keys()).filter(k=>k.startsWith('arxiv-swipe-')&&k!==CACHE).reverse();
 for(const k of keys){const r=await (await caches.open(k)).match(absolute(relative),{ignoreSearch:true});if(r)return r;}
 const c=await caches.open(CACHE);return (await c.match(versioned(relative)))||fetch(req,{cache:'no-store'});
}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),s=new URL(scope);if(e.request.method!=='GET'||u.origin!==s.origin||!u.pathname.startsWith(s.pathname))return;const relative=u.pathname.slice(s.pathname.length)||'./';e.respondWith((async()=>{
 const cache=await caches.open(CACHE);
 if(ASSETS.includes(relative))return shellAsset(relative,u,e.request);
 if(e.request.mode==='navigate'){
   if(u.searchParams.has('arxivFresh')){try{const r=await fetch(e.request,{cache:'no-store'});if(r.ok)return r}catch{}}
   return (await cache.match(absolute('./')))||fetch(e.request,{cache:'no-store'});
 }
 if(STATIC.includes(relative)){const r=await cache.match(absolute(relative));if(r)return r;}
 if(u.searchParams.has('arxivFresh')){try{return await fetch(e.request,{cache:'no-store'})}catch{return new Response('Offline',{status:503})}}
 try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok){try{await cache.put(e.request,r.clone())}catch{}}return r}catch{const r=await cache.match(e.request,{ignoreSearch:true})||await caches.match(e.request,{ignoreSearch:true});return r||new Response('Offline',{status:503})}
})())});
self.addEventListener('push',e=>{let p={};try{p=e.data.json()}catch{}e.waitUntil(self.registration.showNotification(p.title||'arXiv Swipe',{body:p.body||'Ein neues Announcement ist verfügbar.',tag:p.tag||'arxiv',icon:'icons/icon-192.png',data:{url:p.url||'./'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const url=new URL(e.notification.data?.url||'./',scope);if(url.origin!==self.location.origin)return;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients){if(c.url.startsWith(scope)){await c.focus();c.postMessage({type:'refresh'});return}}return self.clients.openWindow(url.href)})())});
