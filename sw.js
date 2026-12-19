// Frend offline support: keeps the app working without a connection.
const CACHE = 'frend-v103';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'favicon.svg', 'fonts/fraunces-latin.woff2', 'fonts/fraunces-latin-ext.woff2', 'fonts/nunito-latin.woff2', 'fonts/nunito-latin-ext.woff2'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only the app's own files (fonts included) are kept for offline use; place lookups always go to the network.
  if (url.pathname.endsWith('version.json')) return; // always ask the server for the latest version number
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  // App pages: try the network first so updates arrive, fall back to the saved copy offline.
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'))) {
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match('./'))));
    return;
  }
  // Everything else (icons, fonts): use the saved copy, refresh it in the background.
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});

// Gentle nudges. The server only says "morning" or "evening"; the words come from Frend's notes on this phone.
function nudgeStore() {
  return new Promise(res => {
    try {
      const q = indexedDB.open('frend-nudge', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => { const db = q.result, tx = db.transaction('kv', 'readonly'), g = tx.objectStore('kv').get('plan'); g.onsuccess = () => { db.close(); res(g.result || null); }; g.onerror = () => { db.close(); res(null); }; };
      q.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
const localDay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  e.waitUntil((async () => {
    let n = null;
    if (d.slot === 'test') n = { t: 'Frend is all set', b: 'Gentle nudges will arrive here. Nothing more to do.', u: '' };
    else {
      const st = await nudgeStore(), slot = d.slot === 'e' ? 'e' : 'm';
      const day = st && st.plan && st.plan[d.date || localDay()];
      const it = day && day[slot];
      // Lock screen detail: names only (default), names and details, or private.
      const level = st.level || (st.priv ? 'private' : 'names');
      if (it) n = level === 'private' && it.p ? it.p : level !== 'details' && it.n ? Object.assign({}, it, it.n) : it;
    }
    if (!n) n = d.slot === 'e' ? { t: 'How did today go?', b: 'If you caught up with anyone, tap to note it.', u: '#go=ci' } : { t: 'Someone might be glad to hear from you', b: 'Tap to see today’s friend.', u: '#go=ci' };
    await self.registration.showNotification(n.t, { body: n.b, icon: 'icon-192.png', tag: 'frend-' + (d.slot || 'm'), data: { u: n.u || '' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = (e.notification.data && e.notification.data.u) || '';
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { try { await c.focus(); c.postMessage({ frendGo: u }); return; } catch (err) {} }
    await self.clients.openWindow('./' + u);
  })());
});
