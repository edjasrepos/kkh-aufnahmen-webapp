// Nur App-Dateien: zuerst Netz (immer aktuell), ohne Netz aus dem Speicher. Fremde Adressen bleiben unberührt.
'use strict';
const SPEICHER = 'kkh-aufnahmen-4.37';
const DATEIEN = ['./', 'kern.js', 'schnitt.js', 'spieler.js', 'app.js', 'style.css', 'manifest.webmanifest', 'kirche-192.png', 'kirche-512.png', 'logo-weiss.png', 'zeichen.png', ...['chorlied', 'gruppenlied', 'gesang', 'kinderchor', 'orchester', 'lieder', 'predigt', 'lesung', 'gedicht', 'abendmahl', 'kirche'].map(m => 'motive/' + m + '.jpg')];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SPEICHER).then(c => c.addAll(DATEIEN))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kkh-aufnahmen-') && n !== SPEICHER).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(a => { if (a.ok) { const k = a.clone(); e.waitUntil(caches.open(SPEICHER).then(c => c.put(r, k))); } return a; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(t => t || Response.error())));
});
// Benachrichtigung vom Prüfprogramm bei GitHub: { titel, text, id }. Jede muss angezeigt werden, sonst entzieht der Browser die Erlaubnis.
self.addEventListener('push', e => {
  let n = {}; try { n = e.data.json(); } catch (x) { /* leer */ }
  e.waitUntil(self.registration.showNotification(n.titel || 'KKH Aufnahmen', { body: n.text || '', icon: 'kirche-192.png', badge: 'zeichen.png', lang: 'de', tag: n.id || 'kkh', renotify: true, data: { id: n.id || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const id = /^[\w-]{11}$/.test((e.notification.data || {}).id) ? e.notification.data.id : '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const f = l.find(x => x.url.startsWith(self.registration.scope)); if (!f) return self.clients.openWindow(self.registration.scope + (id ? '#g=' + id : ''));
    f.postMessage({ zeige: id }); return f.focus();
  }));
});
