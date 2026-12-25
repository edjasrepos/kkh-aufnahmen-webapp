// Nur App-Dateien: zuerst Netz (immer aktuell), ohne Netz aus dem Speicher. Fremde Adressen bleiben unberührt.
'use strict';
const SPEICHER = 'kkh-aufnahmen-1.73';
const DATEIEN = ['./', 'kern.js', 'spieler.js', 'app.js', 'style.css', 'manifest.webmanifest', 'kirche-192.png', 'kirche-512.png', 'logo-weiss.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SPEICHER).then(c => c.addAll(DATEIEN))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kkh-aufnahmen-') && n !== SPEICHER).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(a => { if (a.ok) { const k = a.clone(); e.waitUntil(caches.open(SPEICHER).then(c => c.put(r, k))); } return a; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(t => t || Response.error())));
});
