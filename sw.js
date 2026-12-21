/* Service Worker: macht die App offline nutzbar.
   - index.html: zuerst aus dem Netz (damit Updates sofort ankommen), offline aus dem Zwischenspeicher
   - Bibliotheken, Schriften, Icons: aus dem Zwischenspeicher
   - vereine.txt und Wappen: immer aus dem Netz (werden nie zwischengespeichert)
   Bei jeder neuen App-Version CACHE_VERSION erhöhen. */
const CACHE_VERSION = 'matchshot-v28.10';

const CORE_FILES = [
    './',
    './index.html',
    './manifest.json',
    './matchshot.png',
    './vendor/html2canvas.min.js',
    './vendor/localforage.min.js',
    './vendor/fonts.css',
    './vendor/fonts/bebas-neue-latin-400-normal.woff2',
    './vendor/fonts/big-shoulders-display-latin-800-normal.woff2',
    './vendor/fonts/big-shoulders-display-latin-900-normal.woff2',
    './vendor/fonts/rubik-dirt-latin-400-normal.woff2',
    './vendor/fonts/montserrat-latin-700-normal.woff2',
    './vendor/fonts/montserrat-latin-900-normal.woff2',
    './vendor/fonts/oswald-latin-600-normal.woff2',
    './vendor/fonts/oswald-latin-700-normal.woff2',
    './vendor/fonts/anton-latin-400-normal.woff2',
    './vendor/fonts/archivo-black-latin-400-normal.woff2',
    './vendor/fonts/bangers-latin-400-normal.woff2',
    './vendor/fonts/barlow-condensed-latin-800-normal.woff2',
    './vendor/fonts/barlow-condensed-latin-800-italic.woff2',
    './vendor/fonts/black-ops-one-latin-400-normal.woff2',
    './vendor/fonts/graduate-latin-400-normal.woff2',
    './vendor/fonts/kanit-latin-800-normal.woff2',
    './vendor/fonts/kanit-latin-800-italic.woff2',
    './vendor/fonts/permanent-marker-latin-400-normal.woff2',
    './vendor/fonts/russo-one-latin-400-normal.woff2',
    './vendor/fonts/teko-latin-600-normal.woff2',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/apple-touch-icon.png',
    './icons/icon-maskable-512.png',
    './icons/favicon-32.png',
    './impressum.html',
    './datenschutz.html',
    './agb.html'
];

/* Cloudflare Pages leitet „seite.html“ auf „/seite“ um. Eine umgeleitete Antwort darf ein Service Worker
   nicht für eine Seite zurückgeben (Safari: „Response served by service worker has redirections“).
   Deshalb solche Antworten neu verpacken – Inhalt bleibt gleich, nur ohne Umleitungs-Kennzeichen. */
async function unredirect(res) {
    if (!res || !res.redirected) return res;
    const body = await res.blob();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_VERSION);
        // Einzeln laden: fehlt eine Datei auf dem Server, funktioniert der Rest trotzdem
        await Promise.all(CORE_FILES.map(async url => {
            try {
                const res = await unredirect(await fetch(new Request(url, { cache: 'reload' })));
                if (res.ok) await cache.put(url, res);
            } catch (e) { /* offline oder fehlt – egal */ }
        }));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

function isCoreAsset(url) {
    const path = url.pathname;
    return path.includes('/vendor/') || path.includes('/icons/') || path.endsWith('/matchshot.png');
}

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // App-Seiten: Netz zuerst, offline aus dem Cache
    if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_VERSION);
            try {
                const res = await unredirect(await fetch(req.mode === 'navigate' ? new Request(req.url, { credentials: 'same-origin' }) : req));
                if (res.ok) cache.put(req.mode === 'navigate' && url.pathname.endsWith('/') ? './index.html' : req, res.clone());
                return res;
            } catch (e) {
                return (await unredirect(await cache.match(req, { ignoreSearch: true })))
                    || (await unredirect(await cache.match('./index.html')))
                    || Response.error();
            }
        })());
        return;
    }

    // Bibliotheken, Schriften, Icons: Cache zuerst
    if (isCoreAsset(url) || url.pathname.endsWith('manifest.json')) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_VERSION);
            const cached = await cache.match(req, { ignoreSearch: true });
            if (cached) return cached;
            const res = await fetch(req);
            if (res.ok) cache.put(req, res.clone());
            return res;
        })());
    }
    // Alles andere (vereine.txt, Wappen, …) geht direkt ans Netz
});

/* Erinnerungen aufs Handy (Web-Push vom Vereins-Server, ohne Inhalt).
   Der Text ergibt sich aus Wochentag und Uhrzeit – passend zu den Zeiten in sync/worker.js (PUSH_SLOTS). */
function reminderFor(d) {
    const day = d.getDay(), h = d.getHours();
    if (day === 5) return { title: '📣 Spieltag am Wochenende?', body: 'Jetzt die Ankündigung posten – in 1 Minute fertig.', tab: 'post' };
    if (day === 1) return { title: '📊 Wochenend-Rückblick', body: 'Alle Ergebnisse vom Wochenende in einer Grafik.', tab: 'wochenende' };
    if ((day === 6 || day === 0) && h < 15) return { title: '📋 Aufstellung steht?', body: 'Jetzt die Startelf posten.', tab: 'story' };
    if (day === 6 || day === 0) return { title: '🏆 Wie lief das Spiel?', body: 'Jetzt das Ergebnis posten.', tab: 'ergebnis' };
    return { title: 'Match-Shot', body: 'Zeit für einen neuen Beitrag?', tab: 'start' };
}
self.addEventListener('push', event => {
    let m = null;
    try { m = event.data ? event.data.json() : null; } catch (e) { m = null; }
    if (!m || !m.title) m = reminderFor(new Date());
    event.waitUntil(self.registration.showNotification(m.title, {
        body: m.body || '', icon: './icons/icon-192.png', badge: './icons/favicon-32.png', tag: 'matchshot-reminder', renotify: true, data: { tab: m.tab || 'start' }
    }));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    const tab = String(event.notification.data?.tab || 'start').replace(/[^a-z]/g, '');
    event.waitUntil((async () => {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const c of wins) {
            if ('focus' in c) { c.postMessage({ type: 'open-tab', tab }); return c.focus(); }
        }
        return self.clients.openWindow(new URL('./index.html?tab=' + tab, self.registration.scope).href);
    })());
});
