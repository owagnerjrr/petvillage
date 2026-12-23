// Service worker do Pet Village.
// Sempre busca a versão mais nova na rede (as atualizações chegam na hora);
// a cópia guardada só é usada se o celular estiver sem internet.
// As chamadas ao servidor (/api) e ao login do Google nunca passam por aqui.
const CACHE = 'pv-offline-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) { const c = await caches.open(CACHE); c.put(e.request, r.clone()); }
      return r;
    } catch {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      if (e.request.mode === 'navigate') return (await caches.match('/')) || Response.error();
      return Response.error();
    }
  })());
});

// Lembretes que chegam com o app fechado (enviados pelo servidor uma vez por dia, no máximo).
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(String(d.title || 'Pet Village').slice(0, 80), { body: String(d.body || 'Seu bichinho está esperando você!').slice(0, 200), icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'pv-' + String(d.tag || 'daily').replace(/[^a-z]/g, '').slice(0, 20), lang: 'pt-BR', data: { url: /^\/\?corrida=\d+$/.test(d.url || '') ? d.url : '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || '/', room = url.match(/corrida=(\d+)/)?.[1];
  // Convite da corrida ao vivo: com o jogo aberto, avisa a tela para abrir a sala; fechado, abre já com a sala.
  e.waitUntil((async () => { const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of all) if ('focus' in c) { if (room) c.postMessage({ corrida: room }); return c.focus(); } return self.clients.openWindow(url); })());
});
