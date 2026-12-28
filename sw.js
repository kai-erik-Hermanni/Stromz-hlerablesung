const CACHE = 'energie-v2-10-r1';
const base = self.registration.scope;
const index = new URL('index.html', base).href;
const assets = ['manifest.json','icon-192.png','icon-512.png'].map(path => new URL(path,base).href);

async function currentPage() {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),6000);
  let response, html;
  try {
    response = await fetch(index,{cache:'no-store',signal:controller.signal});
    html = await response.clone().text();
  } finally {clearTimeout(timer);}
  if (!response.ok || response.redirected) throw Error('Startseite nicht verfügbar');

  const version = html.match(/V(\d+)\.(\d+)<\/small>/);
  if (!version || +version[1]<2 || (+version[1]===2 && +version[2]<10) ||
      !html.includes('Energieablesung') || !html.includes('</html>')) throw Error('Ungültige oder veraltete Startseite');
  return response;
}
self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all([
    currentPage().then(page=>cache.put(index,page)),
    cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})))
  ]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>/^(strom|energie)-v\d+-\d+(-r\d+)?$/.test(key)&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
async function start() {
  const cache=await caches.open(CACHE);
  try {
    const page=await currentPage();
    try { await cache.put(index,page.clone()); } catch {}
    return page;
  } catch {
    return (await cache.match(index)) || Response.error();
  }
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  url.search='';url.hash='';
  if(request.mode==='navigate' && (url.href===base||url.href===index)){
    event.respondWith(start());
  } else if(assets.includes(url.href)){
    event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.href))||fetch(request)));
  }
});