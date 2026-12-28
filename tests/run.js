/*
 * Match-Shot – automatische Tests (Playwright / Chromium)
 *
 * Start:  cd tests && npm install && npx playwright install chromium && npm test
 * Optional: HEADED=1 npm test   (Browser sichtbar)
 *
 * Die Tests starten einen kleinen lokalen Webserver auf dem Projektordner, ersetzen
 * vereine.txt durch eine Test-Liste (fixtures/vereine.test.txt) und erzeugen ihre
 * Testbilder selbst – es werden keine echten Spielerfotos benötigt.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(process.env.PLAYWRIGHT_MODULE || '/opt/node22/lib/node_modules/playwright')); }

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_LIST = fs.readFileSync(path.join(__dirname, 'fixtures', 'vereine.test.txt'), 'utf8');
const TMP = path.join(__dirname, '.tmp');
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}/index.html`;

/* ---------- kleiner statischer Webserver ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.tflite': 'application/octet-stream' };
let SW_SUFFIX = '';   // simuliert eine neue App-Version (sw.js ändert sich)
const CF_PRETTY = ['impressum', 'datenschutz', 'agb'];   // wie Cloudflare Pages: /seite.html → 308 → /seite
const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, BASE).pathname);
    const pretty = p.match(/^\/(\w+)\.html$/);
    if (pretty && CF_PRETTY.includes(pretty[1])) { res.writeHead(308, { Location: '/' + pretty[1] }); return res.end(); }
    if (CF_PRETTY.includes(p.slice(1))) p += '.html';
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    if (p === '/sw.js' && SW_SUFFIX) return res.end(fs.readFileSync(file, 'utf8') + SW_SUFFIX);
    fs.createReadStream(file).pipe(res);
});

/* ---------- Mini-Testrahmen ---------- */
let passed = 0, failed = 0;
function check(name, ok, detail = '') {
    if (ok) { passed++; console.log(`  ✅ ${name}`); }
    else { failed++; console.log(`  ❌ ${name}${detail ? '  → ' + detail : ''}`); }
}
async function section(title, fn) {
    console.log(`\n▶ ${title}`);
    try { await fn(); } catch (e) { failed++; console.log(`  ❌ Abbruch: ${e.message.split('\n')[0]}`); }
}

async function newPage(browser, opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...opts });
    const page = await ctx.newPage();
    page.errors = [];
    page.external = [];
    page.dialogs = [];
    page.answers = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('request', r => { const u = r.url(); if (!/^(http:\/\/localhost|data:|blob:)/.test(u)) page.external.push(u); });
    page.on('dialog', d => { page.dialogs.push(d.message()); const a = page.answers.length ? page.answers.shift() : true; !a ? d.dismiss() : typeof a === 'string' ? d.accept(a) : d.accept(); });
    await page.route('**/vereine.txt*', r => r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: FIXTURE_LIST }));
    return page;
}
async function waitReady(page) {
    await page.waitForTimeout(800);
    await page.waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    if (await page.isVisible('#wizard-overlay')) await page.click('#wizard-overlay .license-cancel');
}
async function enterCode(page, code) {
    if (!(await page.isVisible('#license-overlay'))) { await page.click('.tab-btn[data-tab="start"]'); await page.click('.club-card-btn'); }
    await page.fill('#license-input', code);
    await Promise.all([page.waitForEvent('load', { timeout: 8000 }).catch(() => null), page.click('#license-submit')]);
    await waitReady(page);
}
async function exportSize(page, id) {
    return page.evaluate(async id => { const c = await renderElementToCanvas(document.getElementById(id)); return c.width + 'x' + c.height; }, id);
}

/* Testbilder erzeugen (einfarbige „Porträts“) */
async function makePhotos(browser) {
    fs.mkdirSync(TMP, { recursive: true });
    const page = await browser.newPage();
    const names = ['Max_Muster', 'Max_Muster_TOR', 'Max_Muster_SPEZIAL', 'Tim_Test', 'Ben_Beispiel'];
    for (const [i, n] of names.entries()) {
        await page.setContent(`<div id=p style="width:300px;height:380px;background:hsl(${i * 80},60%,45%);display:flex;align-items:center;justify-content:center;font:bold 60px Arial;color:#fff">${n[0]}${n.includes('TOR') ? '⚽' : ''}</div>`);
        await page.locator('#p').screenshot({ path: path.join(TMP, n + '.png') });
    }
    await page.close();
    return names.map(n => path.join(TMP, n + '.png'));
}

(async () => {
    await new Promise(r => server.listen(PORT, r));
    const browser = await chromium.launch({ headless: !process.env.HEADED });
    const photos = await makePhotos(browser);
    console.log(`Match-Shot-Tests auf ${BASE}`);

    await section('Start, Sicherheit, Demo-Modus', async () => {
        const page = await newPage(browser);
        await page.goto(BASE);
        await page.waitForTimeout(800);
        check('Freischalt-Fenster erscheint', await page.isVisible('#license-overlay'));
        check('Landingpage beim ersten Besuch', await page.evaluate(() => $('license-overlay').classList.contains('landing-mode') && document.querySelectorAll('.lp-gallery img').length >= 13 && document.querySelectorAll('.lp-role').length === 2));
        await page.evaluate(() => document.querySelectorAll('#license-overlay img[loading="lazy"]').forEach(i => i.loading = 'eager'));
        await page.waitForTimeout(800);
        check('Landingpage: alle Bilder geladen', await page.evaluate(() => [...document.querySelectorAll('.lp-gallery img, .lp-step img, .lp-role img')].every(i => i.complete && i.naturalWidth > 0)));
        check('Landingpage: Testmonat per E-Mail anfragen', await page.evaluate(() => /^mailto:info@match-shot\.de\?subject=[\s\S]*(Testmonat|Start-Aktion)[\s\S]*&body=[\s\S]*Wappen/.test(decodeURIComponent($('lp-buy-btn').href))));
        check('Landingpage: Vereinscode auch per Instagram-Nachricht anfragen', await page.evaluate(() => $('lp-dm-btn')?.href === 'https://ig.me/m/match_shot_de' && /match_shot_de/.test(document.querySelector('.license-contact')?.innerHTML || '')));
        check('Landingpage: Start-Aktion „Rückrunde gratis“ nur bis 31.01.2027', await page.evaluate(() => promoActive(new Date('2027-01-31T20:00:00')) && !promoActive(new Date('2027-02-01T00:01:00'))
            && $('lp-promo').hidden === !promoActive() && (!promoActive() || (/R%C3%BCckrunde|Rückrunde/.test(decodeURIComponent($('lp-buy-btn').href)) && /30\.06\.2027/.test($('lp-promo').textContent)))));
        check('Landingpage: Preise Basis & Advanced', await page.evaluate(() => { const t = $('lp-prices')?.textContent || ''; return document.querySelectorAll('.lp-price').length === 2 && /24,99/.test(t) && /39,99/.test(t) && /14 Vorlagen/.test(document.querySelector('.lp-feats').textContent); }));
        check('Impressum, Datenschutz & AGB ohne Platzhalter, mit neuer Adresse', await page.evaluate(async () => { const pages = await Promise.all(['impressum.html', 'datenschutz.html', 'agb.html'].map(f => fetch(f).then(r => r.text())));
            return pages.every(t => !/class="todo"|\[[A-ZÄÖÜ][^\]]*\]|clubshotinfo|Netlify/.test(t) && t.includes('info@match-shot.de') && t.includes('Schwäbisch Gmünd')); }));
        check('Landingpage: Instagram-Link aktiv', await page.evaluate(() => $('lp-insta-btn').href === 'https://www.instagram.com/match_shot_de/' && !$('lp-insta-btn').hasAttribute('aria-disabled')));
        check('Landingpage ohne seitliches Scrollen', await page.evaluate(() => $('license-overlay').scrollWidth <= $('license-overlay').clientWidth + 1));
        await page.click('#license-demo');
        await waitReady(page);
        await page.reload();
        await waitReady(page);
        check('Nach dem Freischalten keine Landingpage mehr', await page.evaluate(() => $('license-overlay').hidden && !document.documentElement.classList.contains('lp-boot')));
        const counts = await page.evaluate(() => [stammdaten.players.length, stammdaten.opponents.length, stammdaten.sponsors.length]);
        check('Demo füllt Beispieldaten', counts[0] >= 18 && counts[1] >= 6 && counts[2] >= 3, counts.join('/'));
        check('Export Beitrag 4:5 = 1200x1500', (await exportSize(page, 'capture-post-feed')) === '1200x1500');
        // Ein Bild, das nie fertig lädt, darf die Erstellung nicht dauerhaft blockieren
        await page.route('**/haengt.png', () => {});
        const stuck = await page.evaluate(async () => { const img = document.createElement('img'); img.src = 'haengt.png?' + Date.now(); img.className = 'test-stuck';
            $('capture-post-story').appendChild(img); const t0 = performance.now();
            try { const c = await renderElementToCanvas($('capture-post-story')); return { ok: c.width === 1200, s: Math.round((performance.now() - t0) / 1000) }; }
            finally { img.remove(); } });
        const cloned = await page.evaluate(async () => { const tpl = $('capture-post-feed'); const { holder, clone } = await prepareExportClone(tpl);
            try { let n = -1; await html2canvas(clone, { ...captureOptions(clone, 1), onclone: d => { n = d.images.length; } });
                return { kopiert: n, vorlage: clone.querySelectorAll('img').length, app: document.images.length }; } finally { holder.remove(); } });
        check('Erstellung kopiert nur die Vorlage (nicht die ganze App)', cloned.kopiert <= cloned.vorlage && cloned.app > cloned.vorlage * 2, JSON.stringify(cloned));
        check('Hängendes Bild blockiert die Erstellung nicht', stuck.ok && stuck.s < 15, JSON.stringify(stuck));
        check('Export Story = 1200x2133', (await exportSize(page, 'capture-post-story')) === '1200x2133');
        check('Keine Verbindungen zu fremden Servern', page.external.length === 0, page.external.join(', '));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Lizenzen, Pakete, Daten je Verein', async () => {
        const page = await newPage(browser);
        await page.goto(BASE);
        await page.waitForTimeout(600);
        await page.fill('#license-input', 'TEST-OLD1');
        await page.click('#license-submit');
        await page.waitForTimeout(800);
        check('Abgelaufener Code wird abgelehnt', /abgelaufen/i.test(await page.textContent('#license-error')));
        await enterCode(page, 'TEST-BAS1');
        check('Basis-Paket erkannt', /Basis/.test(await page.textContent('#club-card-code')));
        check('Advanced-Reiter gesperrt', (await page.$$eval('.tab-btn.locked', l => l.map(b => b.dataset.tab).sort().join(','))) === 'eckball,neuzugang,sponsor,wochenende');
        await page.click('.tab-btn[data-tab="eckball"]');
        check('Gesperrter Reiter zeigt Hinweis', await page.isVisible('#editor-locked'));
        await page.click('.tab-btn[data-tab="stammdaten"]');
        await page.fill('#new-player-name', 'Nur Basis');
        await page.click('button:has-text("Spieler speichern")');
        await page.waitForTimeout(500);
        page.answers.push(false);   // keine Daten übernehmen
        await enterCode(page, 'TEST-ADV1');
        check('Advanced: keine Sperren', (await page.$$eval('.tab-btn.locked', l => l.length)) === 0);
        check('Neuer Verein startet leer', (await page.evaluate(() => stammdaten.players.length)) === 0);
        await enterCode(page, 'TEST-BAS1');
        check('Daten des ersten Vereins wieder da', (await page.evaluate(() => stammdaten.players.map(p => p.name).join(','))) === 'Nur Basis');
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Spieler, Fotos, Einwilligungen, Zusatzspieler', async () => {
        const page = await newPage(browser);
        await page.goto(BASE);
        await page.waitForTimeout(600);
        await enterCode(page, 'TEST-ADV1');
        await page.click('.tab-btn[data-tab="stammdaten"]');
        await page.setInputFiles('#bulk-photo-upload', photos);
        await page.waitForTimeout(2000);
        const p = await page.evaluate(() => { const x = findPlayer('Max Muster'); return x && !!x.img && !!x.torImg; });
        check('Mehrfach-Upload mit Torjubel-Foto', p);
        // Eigener Hintergrund: standardmäßig für Story & Beitrag, Format nachträglich änderbar
        await page.evaluate(() => { $('new-template-img').closest('details').open = true; });
        await page.setInputFiles('#new-template-img', photos[0]);
        await page.waitForFunction(() => stammdaten.templates.length > 0, null, { timeout: 8000 });
        const bg = await page.evaluate(async () => { const t = stammdaten.templates[0], r = { format: t.format };
            renderBgThumbs('post');
            r.grids = ['feed', 'story'].every(f => !!document.querySelector(`#thumb-grid-post-${f} [data-bg="${t.id}"]`));
            selectBg('post', 'feed', t.id); selectBg('post', 'story', t.id);
            r.used = getBgValue('post', 'feed') === t.id && getBgValue('post', 'story') === t.id && $('capture-post-story').style.backgroundImage.includes('blob:');
            await setTemplateFormat(0, 'feed');
            r.feedOnly = getBgValue('post', 'story') === DEFAULT_BG && !document.querySelector(`#thumb-grid-post-story [data-bg="${t.id}"]`) && getBgValue('post', 'feed') === t.id;
            stammdaten.templates = []; await onStammdatenChanged('templates'); selectBg('post', 'feed', DEFAULT_BG); selectBg('post', 'story', DEFAULT_BG);
            return r; });
        check('Hintergrund einmal hochladen → für Story & Beitrag (Format änderbar)', bg.format === 'both' && bg.grids && bg.used && bg.feedOnly, JSON.stringify(bg));
        // 🔍 Hintergrund-Ausschnitt: Zoom + Position, gespeichert, im Export, ältere Stände = ganzes Bild
        const fit = await page.evaluate(async () => { const r = {};
            const c = document.createElement('canvas'); c.width = 600; c.height = 1200; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1200);
            g.addColorStop(0, '#ff0000'); g.addColorStop(0.5, '#ff0000'); g.addColorStop(0.5, '#0000ff'); g.addColorStop(1, '#0000ff'); x.fillStyle = g; x.fillRect(0, 0, 600, 1200);
            stammdaten.templates.push({ id: 'tpl_fit', name: 'Fit', format: 'both', img: c.toDataURL('image/jpeg', 0.95), thumb: c.toDataURL('image/jpeg', 0.5) });
            renderBgThumbs('post'); selectBg('post', 'feed', 'tpl_fit'); await new Promise(res => setTimeout(res, 400));
            const px = async () => { const cv = await renderElementToCanvas($('capture-post-feed')); const d = cv.getContext('2d').getImageData(6, 6, 1, 1).data; return d[0] > d[2] ? 'rot' : 'blau'; };
            r.box = !$('bgfit-post-feed').hidden && $('bgfit-post-story').hidden;
            r.before = await px();
            const box = $('bgfit-post-feed'); box.querySelector('[data-k="z"]').value = 200; box.querySelector('[data-k="y"]').value = 100; onBgFit('post', 'feed');
            await new Promise(res => setTimeout(res, 400));
            const card = $('capture-post-feed');
            r.css = /px/.test(card.style.backgroundSize) && /^50% -?[\d.]+px$/.test(card.style.backgroundPosition) && card.dataset.bgZoom === '200';
            r.after = await px();
            r.saved = collectSlotData().tabSettings.post.bgFitFeed === '200,50,100';
            // Nur oben abschneiden: Zoom 100 %, „Oben weg“ ganz rechts → volle Breite, Lücke unten in der Farbe der untersten Bildzeile
            box.querySelector('[data-k="z"]').value = 100; box.querySelector('[data-k="y"]').value = 200; onBgFit('post', 'feed'); await new Promise(res => setTimeout(res, 300));
            const cw = card.offsetWidth || 400, ch = card.offsetHeight || (card.classList.contains('fmt-45') ? 500 : 400);
            r.fullWidth = Math.abs(parseFloat(card.style.backgroundSize) - cw) <= 1 && /^rgb/.test(card.style.backgroundColor);
            { const cv = await renderElementToCanvas(card), k = cv.width / cw, g = (x, y) => { const d = cv.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data; return d[2] > 150 && d[0] < 90 ? 'blau' : d[0] > 150 && d[2] < 90 ? 'rot' : 'x'; };
              r.topOnly = g(3, 3) === 'blau' && g(cw - 3, 3) === 'blau' && g(3, ch - 4) === 'blau'; }
            box.querySelector('[data-k="z"]').value = 200; box.querySelector('[data-k="y"]').value = 100; onBgFit('post', 'feed');
            const d = collectSlotData(); delete d.tabSettings.post.bgFitFeed; applySlotData(d); updateTabDesign('post');
            r.old = val('in-bgfit-post-feed') === '100,50,50' && !card.dataset.bgZoom;
            setVal('in-bgfit-post-feed', '150,50,0'); selectBg('post', 'feed', DEFAULT_BG);
            r.reset = val('in-bgfit-post-feed') === '100,50,50' && $('bgfit-post-feed').hidden && !card.style.backgroundSize;
            stammdaten.templates = stammdaten.templates.filter(t => t.id !== 'tpl_fit'); renderBgThumbs('post');
            return r; });
        check('Hintergrund-Ausschnitt: Zoom und Position (Vorschau und Export), gespeichert, alte Stände = ganzes Bild', fit.box && fit.before === 'rot' && fit.css && fit.after === 'blau' && fit.saved && fit.fullWidth && fit.topOnly && fit.old && fit.reset, JSON.stringify(fit));
        // Speichern: Bilder als eigene Einträge (nur neue Bilder werden geschrieben), alte Stände weiter lesbar
        const st = await page.evaluate(async () => { const r = {};
            const noise = () => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'), d = x.createImageData(200, 200);
                for (let i = 0; i < d.data.length; i++) d.data[i] = (i % 4 === 3) ? 255 : Math.random() * 255; x.putImageData(d, 0, 0); return c.toDataURL('image/png'); };
            const bigIn = v => { let n = 0; (function walk(x) { if (typeof x === 'string') { if (x.length >= IMG_SPLIT_MIN && x.startsWith('data:')) n++; } else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(v); return n; };
            const n0 = (await listImgKeys(clubNs)).length;
            stammdaten.ownImages.push({ id: 'oi_t1', name: 'Test', img: noise() });
            await saveStammdaten();
            const raw = await localforage.getItem(STORE.stammdaten);
            r.light = bigIn(raw) === 0 && JSON.stringify(raw).includes(IMG_REF);
            const keys = (await listImgKeys(clubNs)).length; r.keys = keys - n0;
            const before = JSON.stringify(stammdaten);
            r.same = JSON.stringify(await readStammdaten()) === before;
            stammdaten.ownImages.push({ id: 'oi_t2', name: 'Test 2', img: noise() });
            await saveStammdaten(); r.added = (await listImgKeys(clubNs)).length === keys + 1;
            stammdaten.ownImages = stammdaten.ownImages.filter(o => o.id !== 'oi_t2');
            await saveStammdaten(); r.removed = (await listImgKeys(clubNs)).length === keys;
            await localforage.setItem(STORE.stammdaten, JSON.parse(JSON.stringify(stammdaten)));   // Stand vor 28.6: Bilder direkt im Eintrag
            r.oldOk = JSON.stringify(await readStammdaten()) === before;
            await saveStammdaten(); r.migrated = bigIn(await localforage.getItem(STORE.stammdaten)) === 0 && (await listImgKeys(clubNs)).length === keys;
            stammdaten.ownImages = []; await saveStammdaten(); r.clean = (await listImgKeys(clubNs)).length === n0;
            return r; });
        check('Speichern: Fotos als eigene Einträge, nur neue Bilder schreiben, aufräumen, alte Stände lesbar', st.light && st.keys === 1 && st.same && st.added && st.removed && st.oldOk && st.migrated && st.clean, JSON.stringify(st));
        // Foto-Umschalter
        await page.click('.tab-btn[data-tab="potm"]');
        await page.selectOption('#in-potm-player', 'Max Muster');
        await page.evaluate(() => { setVal('in-photo-type-potm', 'tor'); updateAllViews(); });
        check('Torjubel-Foto umschaltbar', await page.evaluate(() => { const im = $('out-potm-img'); return [im.src, im.dataset.fxSrc].includes(findPlayer('Max Muster').torImg); }));
        // Neues Hochformat-Foto: Ausschnitt setzt oben an (Kopf), Foto-Dialog → 🔍 Ausschnitt direkt nach dem Hochladen, über dem Dialog
        const pf = await page.evaluate(() => { const p = findPlayer('Max Muster'); return { img: p.focus?.img?.y, tor: p.focus?.torImg?.y }; });
        check('Neues Hochformat-Foto: Ausschnitt oben (Kopf statt Mitte)', pf.img > 20 && pf.img < 50 && pf.tor > 20 && pf.tor < 50, JSON.stringify(pf));
        await page.evaluate(() => { switchTab('stammdaten'); const i = stammdaten.players.findIndex(p => p.name === 'Max Muster'); const p = stammdaten.players[i];
            window._keepSpecial = { img: p.specialImg, cut: p.specialCutImg, fc: p.focus?.specialImg }; p.focus = { ...(p.focus || {}), specialImg: { x: 10, y: 10, z: 2 } }; openPhotoDialog(i); });
        await page.evaluate(() => { const i = stammdaten.players.findIndex(p => p.name === 'Max Muster'); changeEntryImage('players', i, 'specialImg'); });
        await page.setInputFiles('#hidden-image-input', photos[3]);
        await page.waitForSelector('#crop-edit:not([hidden])', { timeout: 10000 });
        const pc = await page.evaluate(() => { const ce = $('crop-edit'), r = ce.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
            const p = findPlayer('Max Muster');
            return { over: ce.classList.contains('over-modal') && ce.contains(top), isNew: /Neues Foto/.test(ce.textContent), reset: p.focus.specialImg.z === 1 && p.focus.specialImg.y > 20, noModes: !ce.querySelector('.cr-modes') }; });
        // Rahmen nach unten ziehen ändert den Ausschnitt; Schließen zeigt ihn im Vorschaubild des Dialogs
        const bb = await (await page.$('#cr-rect')).boundingBox();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 60, { steps: 6 }); await page.mouse.up();
        await page.evaluate(() => closeCropEdit());
        const after = await page.evaluate(() => { const p = findPlayer('Max Muster'); const row = $('photo-rows').querySelectorAll('.photo-row')[2];
            return { y: p.focus.specialImg.y, pos: row.querySelector('img').style.objectPosition, btn: !!row.querySelector('button[title^="Ausschnitt"]'), modal: !$('photo-overlay').hidden, cls: $('crop-edit').classList.contains('over-modal') }; });
        check('Daten → Fotos: 🔍 Ausschnitt nach dem Hochladen, über dem Dialog, Vorschau zeigt Ausschnitt', pc.over && pc.isNew && pc.reset && pc.noModes && after.y > 55 && /px/.test(after.pos) && after.btn && after.modal && !after.cls, JSON.stringify({ pc, after }));
        await page.evaluate(async () => { const p = findPlayer('Max Muster'), k = window._keepSpecial; p.specialImg = k.img; if (k.cut) p.specialCutImg = k.cut; else delete p.specialCutImg;
            p.focus = { ...(p.focus || {}) }; if (k.fc) p.focus.specialImg = k.fc; else delete p.focus.specialImg; await saveStammdaten(); closePhotoDialog(); switchTab('potm'); });
        // Spezial-Foto (3. Bild): per Mehrfach-Upload, umschaltbar, ohne Spezial-Foto → normales Foto
        const sp = await page.evaluate(() => { const r = { has: !!findPlayer('Max Muster').specialImg };
            setVal('in-photo-type-potm', 'special'); updateAllViews(); r.shown = $('out-potm-img').src === findPlayer('Max Muster').specialImg;
            setVal('in-potm-player', 'Tim Test'); updatePotm(); r.fallback = $('out-potm-img').src === findPlayer('Tim Test').img;
            setVal('in-photo-type-potm', 'normal'); setVal('in-potm-player', 'Max Muster'); updateAllViews(); return r; });
        check('Spezial-Foto: Upload, Auswahl und Ersatz durch normales Foto', sp.has && sp.shown && sp.fallback, JSON.stringify(sp));
        check('Foto-Fenster mit drei Fotos', await page.evaluate(() => { openPhotoDialog(stammdaten.players.findIndex(x => x.name === 'Max Muster'));
            const n = document.querySelectorAll('#photo-rows .photo-row').length; const ok = !$('photo-overlay').hidden; closePhotoDialog(); return n === 3 && ok; }));
        check('Freistellung je Foto entfernbar (andere bleiben)', await page.evaluate(async () => { const i = stammdaten.players.findIndex(x => x.name === 'Max Muster'), p = stammdaten.players[i];
            p.cutImg = p.img; p.torCutImg = p.torImg; openPhotoDialog(i); const btns = document.querySelectorAll('#photo-rows .sd-btn.active').length;
            await togglePhotoCutout('img'); const r = !p.cutImg && !!p.torCutImg && btns === 2; delete p.torCutImg; closePhotoDialog(); return r; }));
        // Zusatzspieler
        await page.click('.tab-btn[data-tab="post"]');
        await page.evaluate(() => { setVal('in-xp1-post', 'Tim Test'); updateTabDesign('post'); });
        check('Zusatzspieler sichtbar', (await page.$$eval('#capture-post-feed .extra-player', l => l.filter(e => e.style.display !== 'none').length)) === 1);
        // Einwilligungen
        await page.click('.tab-btn[data-tab="stammdaten"]');
        await page.check('#sd-consent-check');
        await page.click('.tab-btn[data-tab="post"]');
        page.answers.push(false);
        page.dialogs.length = 0;
        await page.click('#view-post .download-btn >> nth=0');
        await page.waitForTimeout(500);
        check('Warnung bei fehlender Einwilligung', /Einwilligung/.test(page.dialogs[0] || ''));
        // Leeren
        await page.click('.tab-btn[data-tab="kader"]');
        await page.evaluate(() => { document.querySelector('#editor-kader .kader-single').open = true; });   // Einzel-Auswahl ist eingeklappt (Liste per Pop-up)
        await page.selectOption('#kader-player-1', 'Max Muster');
        await page.click('button:has-text("Kader leeren")');
        await page.waitForTimeout(300);
        check('Kader leeren', (await page.inputValue('#kader-player-1')) === 'Keiner');
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Design, Ansicht, Sponsoren, Spielplan', async () => {
        const page = await newPage(browser);
        await page.goto(BASE);
        await page.waitForTimeout(600);
        await page.click('#license-demo');
        await waitReady(page);
        // Design auf alle Reiter
        await page.evaluate(() => { setVal('in-frame-shape-post', 'shield'); setVal('in-font-title-post', "'Anton', sans-serif"); updateTabDesign('post'); });
        page.answers.push(true, false);
        await page.evaluate(() => applyDesignToAllTabs('post'));
        check('Design auf alle Reiter übertragen', await page.evaluate(() => val('in-frame-shape-kader') === 'shield' && val('in-font-title-kader').includes('Anton')));
        // Ansicht anpassen
        await page.evaluate(() => uiPreset('simple'));
        check('Einfach-Modus blendet Bereiche aus', await page.$eval('#editor-ergebnis [data-section="labels"]', e => e.hidden));
        await page.waitForTimeout(600);
        await page.reload();
        await waitReady(page);
        check('Ansicht bleibt nach Neuladen', await page.$eval('#editor-ergebnis [data-section="labels"]', e => e.hidden));
        await page.evaluate(() => uiPreset('all'));
        // Sponsoren-Raster
        await page.evaluate(() => { selectedSponsors.ergebnis = stammdaten.sponsors.map(s => s.name); $('in-show-sponsors-ergebnis').checked = true; setVal('in-sponsor-layout-ergebnis', 'grid'); renderSelectedSponsors('ergebnis'); });
        check('Sponsoren als Raster', await page.$eval('#capture-ergebnis-feed .sponsor-banner', b => b.classList.contains('sb-grid') && b.style.display === 'grid'));
        // Spielplan-Erkennung
        const games = await page.evaluate(() => parseSchedule('So, 05.10.2099 15:00 SV Demo 1920 - FC Musterstadt\n12.10.2099 14:30 FV Testingen - SV Demo 1920\n19.10.2099 13:00 TSV Demoheim (H)', ['SV Demo 1920']));
        check('Spielplan wird erkannt', games.length === 3 && games[0].venue === 'heim' && games[1].venue === 'auswaerts' && games[1].opp === 'FV Testingen', JSON.stringify(games));
        // Nummern optional
        check('Rückennummern standardmäßig aus', (await page.$$eval('#pitch .player-number-badge', l => l.length)) === 0);
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Verschieben: Sponsoren einzeln, Beitrag+Story, Wappen, Zurücksetzen', async () => {
        const page = await newPage(browser);
        await page.goto(BASE);
        await page.waitForTimeout(600);
        await page.click('#license-demo');
        await waitReady(page);
        await page.evaluate(() => switchTab('post'));
        // Sponsorenlogos einzeln verschieben – Position bleibt beim Neuaufbau und nach dem Laden
        await page.evaluate(() => { selectedSponsors.post = stammdaten.sponsors.map(s => s.name); $('in-show-sponsors-post').checked = true; $('in-sponsor-free-post').checked = true; renderSelectedSponsors('post'); });
        const logoId = await page.$eval('#capture-post-feed .sponsor-banner .movable', e => e.id);
        await page.evaluate(id => { setElOffset(document.getElementById(id), 40, -60); setVal('in-sponsor-size-post', '120'); renderSelectedSponsors('post'); }, logoId);
        check('Sponsorenlogo einzeln verschiebbar', await page.evaluate(id => { const o = getElOffset(document.getElementById(id)); return o.x === 40 && o.y === -60; }, logoId));
        await page.evaluate(() => { const d = collectSlotData(); applySlotData(JSON.parse(JSON.stringify(d))); renderAll(); });
        check('Logo-Position nach dem Laden', await page.evaluate(id => getElOffset(document.getElementById(id)).x === 40, logoId));
        // Wappen übereinander mit Abstand
        await page.evaluate(() => { setVal('in-logo-dir-post', 'column'); setVal('in-logo-gap-post', '50'); updateTabDesign('post'); });
        check('Wappen übereinander mit Abstand', await page.$eval('#team-logos-post-container', e => getComputedStyle(e).flexDirection === 'column' && getComputedStyle(e).rowGap === '50px'));
        // Beitrag + Story gemeinsam
        await page.evaluate(() => { prefs.syncFormats = true; selectElement(document.getElementById('team-logos-post-container')); nudgeSelectedScale(0.3); selectElement(null); prefs.syncFormats = false; });
        check('Beitrag & Story gemeinsam skaliert', await page.evaluate(() => getElScale(document.getElementById('team-logos-post-story-container')) === 1.3));
        await page.evaluate(() => { selectElement(document.getElementById('team-logos-post-container')); nudgeSelectedScale(0.2); selectElement(null); });
        check('Ohne 🔗 bleibt die Story unverändert', await page.evaluate(() => getElScale(document.getElementById('team-logos-post-story-container')) === 1.3 && getElScale(document.getElementById('team-logos-post-container')) === 1.5));
        // Gezielt zurücksetzen: nur Wappen im Beitrag
        await page.evaluate(() => setElOffset(document.getElementById('team-logos-post-container'), 900, 0));
        await page.evaluate(() => resetTabDefaults('post'));
        const row = await page.evaluate(() => [...document.querySelectorAll('#reset-list .reset-row')].map(r => r.textContent).find(t => /Wappen/.test(t) && /außerhalb/.test(t)));
        check('Zurücksetzen-Liste zeigt Element außerhalb des Bildes', !!row);
        await page.click('#reset-overlay button:has-text("Auswahl zurücksetzen")');
        check('Nur ausgewähltes Element zurückgesetzt', await page.evaluate(id => getElScale(document.getElementById('team-logos-post-container')) === 1
            && getElOffset(document.getElementById('team-logos-post-container')).x === 0
            && getElScale(document.getElementById('team-logos-post-story-container')) === 1.3
            && getElOffset(document.getElementById(id)).x === 40 && val('in-logo-dir-post') === 'column', logoId));
        // Aufstellung: Spieler verschieben (je Formation), Kapitän, Profi-Look, Spielfeld
        await page.evaluate(() => { switchTab('story'); const n = stammdaten.players.filter(p => p.group !== 'Trainer').map(p => p.name);
            setVal('formation-select', '4-3-3'); for (let i = 1; i <= 11; i++) setVal('player-' + i, n[(i - 1) % n.length]); setVal('in-captain', n[1]); buildFormation(); });
        const pcId = await page.$eval('#pitch .player-card:last-child', e => e.id);
        await page.evaluate(id => { setElOffset(document.getElementById(id), 0, 30); setVal('formation-select', '4-4-2'); buildFormation(); }, pcId);
        check('Neue Formation startet auf Standard', await page.evaluate(() => [...document.querySelectorAll('#pitch .player-card')].every(e => !getElOffset(e).y)));
        await page.evaluate(() => { setVal('formation-select', '4-3-3'); buildFormation(); });
        check('Formation merkt sich verschobene Spieler', await page.evaluate(id => getElOffset(document.getElementById(id)).y === 30, pcId));
        check('Kapitän mit „(C)“ hinter dem Namen', (await page.$$eval('#pitch .player-name', l => l.filter(e => /\(C\)/.test(e.textContent)).length)) === 1);
        await page.evaluate(() => { setVal('in-pitch-namemode-story', 'last'); $('in-lineup-match').checked = true; buildFormation(); });
        check('Nur Nachname auf dem Spielfeld', await page.$$eval('#pitch .player-name', l => l.every(e => !/\S\s+\S/.test(e.textContent.replace(' (C)', '').trim()))));
        check('Gegner & Datum im Kopf', await page.$eval('#lineup-match', e => e.style.display === 'block' && /vs/i.test(e.textContent)));
        await page.evaluate(() => { $('in-lm-names-story').checked = false; $('in-lm-date-story').checked = true; setVal('in-lm-layout-story', 'stack'); buildFormation(); });
        check('Gegner-Kopf: nur Wappen + Datum wählbar', await page.evaluate(() => !document.querySelector('#lm-teams .lm-name') && document.querySelectorAll('#lm-teams .lm-logo').length === 2));
        check('Paarung einzeln verschiebbar', await page.evaluate(() => $('lm-teams').classList.contains('movable') && syncPartners($('lm-teams')).map(e => e.id).join() === 'lm-teams-feed'));
        await page.evaluate(() => { setVal('in-color-text-story', '#111111'); setVal('in-box-mode-story', 'custom'); setVal('in-box-color-story', '#ffffff'); setVal('in-box-opacity-story', '80'); updateTabDesign('story'); });
        check('Schriftfarbe gilt auch für die Datumszeile', await page.$eval('#lm-date', e => getComputedStyle(e).color === 'rgb(17, 17, 17)'));
        check('Kästen-Farbe gilt für Namensschilder', await page.$eval('#pitch .player-name', e => getComputedStyle(e).backgroundColor === 'rgba(255, 255, 255, 0.8)'));
        await page.evaluate(() => { setVal('in-pitch-namemode-story', 'stack'); buildFormation(); });
        check('Spielernamen untereinander', await page.$eval('#pitch .player-name', e => e.innerHTML.includes('<br>')));
        check('Neue Schriften in der Auswahl', await page.evaluate(() => ['Big Shoulders', 'Rubik Dirt'].every(f => [...$('in-font-story').options].some(o => o.value.includes(f)))));
        check('Titel standardmäßig „Startaufstellung“', /startaufstellung/i.test(await page.textContent('#out-story-title')));
        await page.evaluate(() => { setVal('in-player-style-story', 'pro'); setVal('in-field-style-story', 'grass'); setVal('in-field-view-story', 'persp'); $('in-pitch-bench-story').checked = true; buildFormation(); });
        check('Profi-Look mit gezeichnetem Spielfeld', await page.evaluate(() => $('pitch').classList.contains('pc-pro') && !!document.querySelector('#pitch .field-img') && $('pitch-bench').style.display === 'flex'));
        check('Export Aufstellung mit Spielfeld', (await exportSize(page, 'capture-story')) === '1200x2133');

        // Spielervorstellung: Position & Mannschaft optional
        await page.evaluate(() => { switchTab('neuzugang'); const pl = stammdaten.players.find(x => x.position && x.team); setVal('in-new-player', pl.name); setVal('in-new-mode', 'vorstellung'); $('in-new-show-position').checked = false; $('in-new-show-team').checked = false; updateNeuzugang(); });
        await page.evaluate(() => { setVal('in-new-namefmt', 'stack'); updateNeuzugang(); });
        check('Neuzugang: Name untereinander', await page.$eval('#out-new-name', e => e.innerHTML.includes('<br>')));
        // Spitzname & Namensformat
        const nickInfo = await page.evaluate(() => { const pl = stammdaten.players.find(x => x.name === val('in-new-player')); pl.nick = 'Testi'; setVal('in-new-namefmt', 'nick'); updateNeuzugang();
            const a = $('out-new-name').textContent; setVal('in-new-namefmt', 'last'); updateNeuzugang(); const b = $('out-new-name').textContent; delete pl.nick; setVal('in-new-namefmt', 'nick'); updateNeuzugang();
            return { a, b, c: $('out-new-name').textContent, last: pl.name.split(' ').slice(1).join(' ') }; });
        check('Spitzname als Name', nickInfo.a === 'Testi', JSON.stringify(nickInfo));
        check('Nur Nachname', nickInfo.b === nickInfo.last, JSON.stringify(nickInfo));
        check('Ohne Spitzname → Nachname', nickInfo.c === nickInfo.last, JSON.stringify(nickInfo));
        check('Namensformat wird gespeichert', await page.evaluate(() => { const d = collectSlotData(); setVal('in-new-namefmt', 'full'); applySlotData(d); return val('in-new-namefmt') === 'nick'; }));
        check('Alte Stände (untereinander) werden übernommen', await page.evaluate(() => { const d = collectSlotData(); delete d.newNameFmt; d.newNameStack = true; applySlotData(d); const ok = val('in-new-namefmt') === 'stack'; setVal('in-new-namefmt', 'full'); updateNeuzugang(); return ok; }));
        check('Spielervorstellung ohne Position & Mannschaft', await page.$eval('#out-new-chips', e => e.style.display === 'none'));
        // Kästen abschaltbar
        await page.evaluate(() => { setVal('in-box-mode-neuzugang', 'none'); updateTabDesign('neuzugang'); });
        check('Ohne Kästen hinter der Schrift', await page.$eval('#out-new-name', e => getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)'));
        await page.evaluate(() => { $('in-accent-line-neuzugang').checked = false; updateTabDesign('neuzugang'); });
        check('Akzent-Linie unter dem Namen abschaltbar', await page.$eval('#out-new-name', e => getComputedStyle(e).borderBottomStyle === 'none'));
        // Textausrichtung: Reiter + einzelner Text
        await page.evaluate(() => { setVal('in-text-align-neuzugang', 'left'); updateTabDesign('neuzugang'); });
        check('Texte linksbündig (Reiter)', await page.$eval('#out-new-title', e => getComputedStyle(e).textAlign === 'left'));
        await page.evaluate(() => { const t = $('out-new-text').closest('.draggable-text'); selectElement(t); cycleAlignSelected(); cycleAlignSelected(); selectElement(null); });
        check('Einzelner Text rechtsbündig', await page.$eval('#out-new-text', e => getComputedStyle(e).textAlign === 'right'));
        await page.evaluate(() => { setVal('in-text-align-neuzugang', 'center'); updateTabDesign('neuzugang'); });
        // Für mehrere Spieler auf einmal (Bilder)
        await page.evaluate(() => { openBulkDialog(); [...document.querySelectorAll('#bulk-list input[data-bulk-player]')].forEach((cb, i) => cb.checked = i < 2);
            document.querySelector('[data-bulk-fmt="feed"]').checked = false; });
        await page.click('#bulk-run');
        await page.waitForFunction(() => !$('bulk-result').hidden || /Fehler/.test($('bulk-progress').textContent), null, { timeout: 60000 });
        check('Massenerstellung: 2 Spieler → 2 Story-Bilder', await page.evaluate(() => packFiles.length === 2 && packFiles[0].name !== packFiles[1].name));
        await page.evaluate(() => closeBulkDialog());
        // Design-Stile
        await page.evaluate(() => { switchTab('post'); applyStyle('post', 'retro'); });
        check('Design-Stil „Retro“ wirkt', await page.evaluate(() => val('in-frame-shape-post') === 'square' && val('in-box-mode-post') === 'custom'));
        page.answers.push('Test-Stil');
        await page.evaluate(() => saveCurrentStyle('post'));
        await page.waitForTimeout(300);
        check('Eigener Stil gespeichert', await page.evaluate(() => (stammdaten.designStyles || []).some(x => x.name === 'Test-Stil')));
        // Video: Ebenen für die Animation
        const layers = await page.evaluate(async () => { const r = await renderVideoLayers($('capture-ergebnis')); return { n: r.layers.length, w: r.base.width }; });
        check('Video: Ebenen werden erzeugt', layers.n >= 4 && layers.w === 1080, JSON.stringify(layers));
        // Verschobene Spieler: Name darf im Video nicht abgeschnitten werden (letztes Bild = Foto)
        const vcut = await page.evaluate(async () => {
            switchTab('story'); buildFormation(); const cards = [...document.querySelectorAll('#pitch .player-card')];
            setElOffset(cards[0], 0, 75); setElOffset(cards[cards.length - 1], 10, 70);
            const tpl = $('capture-story'); const { base, layers } = await renderVideoLayers(tpl);
            const comp = document.createElement('canvas'); comp.width = base.width; comp.height = base.height; const g = comp.getContext('2d');
            g.drawImage(base, 0, 0); layers.forEach(L => g.drawImage(L.canvas, L.x, L.y));
            const { holder, clone } = await prepareExportClone(tpl); let full; try { full = await html2canvas(clone, captureOptions(clone, VIDEO_SCALE)); } finally { holder.remove(); }
            const a = g.getImageData(0, 0, comp.width, comp.height).data, f = full.getContext('2d').getImageData(0, 0, full.width, full.height).data;
            let bad = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - f[i]) + Math.abs(a[i + 1] - f[i + 1]) + Math.abs(a[i + 2] - f[i + 2]) > 60) bad++;
            resetPlayerPositions(); return bad; });
        check('Video: verschobene Spieler werden nicht abgeschnitten', vcut === 0, vcut + ' abweichende Bildpunkte');
        const vo = await page.evaluate(() => { const def = videoOptions('ergebnis'); setVal('in-vid-speed-ergebnis', 'xslow'); setVal('in-vid-gap-ergebnis', 'long'); setVal('in-vid-dist-ergebnis', 'far');
            const slow = videoOptions('ergebnis'); const saved = collectSlotData().tabSettings.ergebnis;
            ['speed', 'gap', 'dist'].forEach(k => setVal(`in-vid-${k}-ergebnis`, k === 'dist' ? 'short' : 'normal'));
            return { def: def.dur, slow: slow.dur, gap: slow.gap[0], dist: slow.dist, saved: saved.vidSpeed + '/' + saved.vidGap + '/' + saved.vidDist }; });
        check('Video: Tempo, Abstand und Einflug-Weg einstellbar', vo.def === 0.6 && vo.slow === 1.5 && vo.gap === 0.75 && vo.dist === 6 && vo.saved === 'xslow/long/far', JSON.stringify(vo));
        // Video: eigene Reihenfolge der Elemente (Liste mit Ziehen / ▲▼, wird gespeichert und beim Video genutzt)
        const vord = await page.evaluate(async () => { switchTab('post'); delete vidOrder['capture-post-feed'];
            const nat = await vidUnitsFor('capture-post-feed'); const r = { n: nat.length };
            await openVidOrder('post'); r.list = document.querySelectorAll('#vo-list .vo-item').length === nat.length && !$('vidorder-overlay').hidden;
            const last = voState.items[voState.items.length - 1].key;
            for (let i = voState.items.length - 1; i > 0; i--) moveVidOrder(i, -1);
            r.first = voState.items[0].key === last;
            r.used = (await vidUnitsFor('capture-post-feed'))[0].key === last;
            r.saved = collectSlotData().vidOrder['capture-post-feed'][0] === last;
            await resetVidOrder(); r.reset = !vidOrder['capture-post-feed'] && voState.items[0].key === nat[0].key;
            closeVidOrder(); return r; });
        check('Video: Reihenfolge der Elemente einstellbar', vord.n >= 3 && vord.list && vord.first && vord.used && vord.saved && vord.reset, JSON.stringify(vord));
        await page.evaluate(() => openVidOrder('post')); await page.waitForFunction(() => document.querySelectorAll('#vo-list .vo-handle').length >= 3);
        const vh = await page.$$('#vo-list .vo-handle'), va = await vh[vh.length - 1].boundingBox(), vb = await vh[0].boundingBox();
        const vlast = await page.evaluate(() => voState.items[voState.items.length - 1].key);
        await page.mouse.move(va.x + va.width / 2, va.y + va.height / 2); await page.mouse.down(); await page.mouse.move(vb.x + vb.width / 2, vb.y + 2, { steps: 8 }); await page.mouse.up();
        check('Video-Reihenfolge per Ziehen', await page.evaluate(k => { const ok = voState.items[0].key === k && vidOrder['capture-post-feed'][0] === k; delete vidOrder['capture-post-feed']; closeVidOrder(); return ok; }, vlast));
        // Video: Elemente aufteilen (Wappen einzeln) und Gruppen (gleichzeitig) – Spieler je Reihe / einzeln / alle zusammen
        const vgr = await page.evaluate(async () => { const r = {};
            switchTab('post'); delete vidOrder['capture-post-feed']; delete vidCfg['capture-post-feed']; delete vidCfg['capture-post-story'];
            await openVidOrder('post');
            const nat = voState.items.length; r.logoBtn = !!document.querySelector('#vo-quick button') && voState.items.some(it => it.kind === 'logos' && it.splittable);
            const lay0 = (await renderVideoLayers($('capture-post-feed'))).layers.length;
            await vidPreset('logos', 'single');
            const wap = voState.items.filter(it => it.kind === 'logos' && it.part);
            r.split = wap.filter(it => it.label.startsWith('🛡️ Wappen')).length === 2 && voState.items.length > nat;
            r.story = vidCfgOf('capture-post-story').split.length === 1;
            const L1 = (await renderVideoLayers($('capture-post-feed'))).layers;
            r.layers = L1.length === lay0 + wap.length - 1 && new Set(L1.map(l => l.slot)).size === L1.length;
            const wi = voState.items.findIndex(it => it.part && it.kind === 'logos');
            toggleVidJoin(wi + 1);
            const sl = vidSlots(voState.items, voState.tplId); r.join = sl[wi + 1] === sl[wi] && document.querySelectorAll('#vo-list .vo-joined').length === 1;
            r.saved = collectSlotData().vidCfg['capture-post-feed'].join.length === 1;
            await unsplitVidUnit(wi); r.unsplit = voState.items.length === nat && !vidCfgOf('capture-post-feed').join.length;
            await resetVidOrder(); r.reset = !vidCfg['capture-post-feed'] && !vidOrder['capture-post-feed'];
            delete vidCfg['capture-post-story']; closeVidOrder();
            // Aufstellung: Spieler einzeln / alle zusammen
            switchTab('story'); buildFormation(); delete vidOrder['capture-story']; delete vidCfg['capture-story'];
            await openVidOrder('story'); await selectVidOrderTpl('capture-story');
            const rows = voState.items.filter(it => it.row).length, cards = document.querySelectorAll('#pitch .player-card').length;
            await vidPreset('rows', 'single'); r.single = voState.items.filter(it => it.row && it.part).length === cards && cards > rows;
            await vidPreset('rows', 'all'); const rs = vidSlots(voState.items, 'capture-story').filter((s, i) => voState.items[i].row);
            const ri = voState.items.map((it, i) => it.row ? i : -1).filter(i => i >= 0);
            r.all = rows > 1 && new Set(rs).size === 1 && ri[ri.length - 1] - ri[0] === ri.length - 1;
            const L2 = (await renderVideoLayers($('capture-story'))).layers; r.allLayers = new Set(L2.filter(l => l.row).map(l => l.slot)).size === 1;
            await vidPreset('rows', 'row'); r.row = new Set(vidSlots(voState.items, 'capture-story').filter((s, i) => voState.items[i].row)).size === rows;
            for (const t of ['capture-story-feed', 'capture-story', 'capture-story-list']) { delete vidCfg[t]; delete vidOrder[t]; }
            closeVidOrder();
            // Ältere Stände: Reihenfolge mit leeren Schlüsseln funktioniert weiter
            vidOrder['capture-post-feed'] = ['', 'team-logos-post-container'];
            const u = sortAnimUnits([{ key: 'team-logos-post-container' }, { key: '@0' }], 'capture-post-feed'); r.legacy = u[0].key === '@0';
            delete vidOrder['capture-post-feed'];
            return r; });
        check('Video: Wappen einzeln, Gruppen (gleichzeitig), Spieler je Reihe / einzeln / zusammen', Object.values(vgr).every(Boolean), JSON.stringify(vgr));
        const vsp = await page.evaluate(() => { switchTab('post'); const c = $('team-logos-post-container'), r = {};
            r.def = val('in-vs-pos-post'); const dir = val('in-logo-dir-post'); setVal('in-logo-dir-post', 'row');
            ['top', 'center', 'bottom'].forEach(p => { setVal('in-vs-pos-post', p); updateTabDesign('post'); const a = c.querySelector('.logos-vs').getBoundingClientRect(), b = c.querySelector('.logo').getBoundingClientRect();
                r[p] = Math.round((a.top + a.height / 2 - b.top) / b.height * 100); });
            setVal('in-vs-size-post', '200'); updateTabDesign('post'); r.big = parseFloat(getComputedStyle(c.querySelector('.logos-vs')).fontSize) > parseFloat(getComputedStyle(c).fontSize) * 1.8;
            setVal('in-vs-size-post', '100'); setVal('in-vs-pos-post', 'center'); setVal('in-logo-dir-post', dir); updateTabDesign('post'); return r; });
        check('„VS“ bei der Ankündigung: Position oben/mittig/unten und Größe', vsp.def === 'center' && vsp.top < 25 && Math.abs(vsp.center - 50) <= 8 && vsp.bottom > 75 && vsp.big, JSON.stringify(vsp));
        // Ankündigung: Titel automatisch nach Spielort, Datum per Kalender, Spielstand als Zahlen
        const pk = await page.evaluate(() => { switchTab('post'); const r = {};
            setVal('in-post-title-mode', 'auto'); setVal('in-post-venue', 'auswaerts'); updatePostFields(); r.away = $('out-post-title').textContent === 'AUSWÄRTSSPIEL' && $('in-post-title').disabled;
            setVal('in-post-venue', 'heim'); updatePostFields(); r.home = $('out-post-title').textContent === 'HEIMSPIEL';
            setVal('in-post-title-mode', 'custom'); setVal('in-post-title', 'DERBY'); updatePostFields(); r.custom = $('out-post-title').textContent === 'DERBY';
            const d = collectSlotData(); delete d.postTitleMode; applySlotData(d); r.migr = val('in-post-title-mode') === 'custom';
            setVal('in-post-title-mode', 'auto'); updatePostFields();
            const db = $('in-post-date').previousElementSibling; db.querySelector('.dp-d').value = '2026-11-07'; db.querySelector('.dp-f').value = 'short';
            db.querySelector('.dp-f').dispatchEvent(new Event('change', { bubbles: true })); r.date = val('in-post-date');
            setVal('in-post-date', 'Samstag, 14.11.'); r.parsed = new Date(db.querySelector('.dp-d').value).getDay() === 6 && db.querySelector('.dp-f').value === 'long';
            const tb = $('in-tor-score').nextElementSibling; tb.querySelector('.sp-a').value = '2'; tb.querySelector('.sp-a').dispatchEvent(new Event('input', { bubbles: true }));
            tb.querySelector('.sp-b').value = '1'; tb.querySelector('.sp-b').dispatchEvent(new Event('input', { bubbles: true })); r.score = val('in-tor-score');
            setVal('wk-score-1', 'abgesagt'); r.free = $('wk-score-1').nextElementSibling.hidden && $('wk-score-1').style.display !== 'none'; setVal('wk-score-1', '');
            setErgMode('absage'); r.forced = $('in-ergebnis-score').nextElementSibling.hidden; setErgMode('ergebnis'); r.back = !$('in-ergebnis-score').nextElementSibling.hidden;
            return r; });
        check('Ankündigung: Titel automatisch/eigener, Datum aus Kalender, Spielstand als Zahlen', pk.away && pk.home && pk.custom && pk.migr && pk.date === 'Sa, 07.11.' && pk.parsed && pk.score === '2 : 1' && pk.free && pk.forced && pk.back, JSON.stringify(pk));
        check('Wochenende: lange Vereinsnamen werden verkleinert statt abgeschnitten', await page.evaluate(() => { switchTab('wochenende');
            stammdaten.opponents.push({ name: 'SpVgg Vorlagendorfhausen-Musterberg' }); refreshOpponentDropdown(); setVal('wk-team-1', 'A-Jugend'); setVal('wk-opp-1', 'SpVgg Vorlagendorfhausen-Musterberg'); setVal('wk-score-1', '0:1'); updateWochenende();
            const els = [...document.querySelectorAll('#view-wochenende .fit-text')].filter(e => e.clientWidth); const ok = els.length > 0 && els.every(e => e.scrollWidth <= e.clientWidth + 1);
            stammdaten.opponents.pop(); refreshOpponentDropdown(); setVal('wk-team-1', ''); setVal('wk-opp-1', ''); setVal('wk-score-1', ''); updateWochenende(); return ok; }));
        // Wochenende als Vorschau: Spiele aller Versionen aus den Ankündigungen übernehmen, danach auf Ergebnisse umschalten
        const wkp = await page.evaluate(async () => { const r = {}, O = stammdaten.opponents.map(o => o.name); switchTab('wochenende');
            const keepPost = [val('in-post-opponent-select'), val('in-post-venue'), val('in-post-date'), val('in-post-time')], keepV2 = await localforage.getItem(STORE.slot('v2'));
            setVal('in-post-opponent-select', O[0]); setVal('in-post-venue', 'heim'); setVal('in-post-date', 'Sonntag, 08.11.'); setVal('in-post-time', '15:00 Uhr');
            const d2 = collectSlotData(); d2.opponentSelect = O[1]; d2.venue = 'auswaerts'; d2.postDate = 'Samstag, 07.11.'; d2.postTime = '13:30 Uhr';
            await localforage.setItem(STORE.slot('v2'), d2); setVal('wk-score-1', '9:9');
            await importWeekendFromVersions();
            const rows = readWeekendRows();
            r.import = wkMode() === 'vorschau' && rows.length >= 2 && rows[0].opp === O[0] && rows[0].time === '15:00' && /-11-08$/.test(rows[0].date) && rows[1].venue === 'auswaerts' && rows[1].time === '13:30' && rows[0].score === '';
            const when = [...document.querySelectorAll('#out-wk-list-feed .wk-when')].map(e => e.textContent);
            r.view = val('in-wk-title') === 'SPIELTAG' && when[0] === 'So 08.11.15:00' && !document.querySelector('#out-wk-list-feed .wk-score');
            r.caption = /gegen .* · So 08\.11\. · 15:00 Uhr/.test(buildCaption('wochenende')) && /bei /.test(buildCaption('wochenende'));
            const d = collectSlotData(); r.saved = d.inputs['in-wk-mode'] === 'vorschau' && d.inputs['wk-time-2'] === '13:30';
            setWkMode('ergebnis'); setVal('wk-score-1', '2:1'); updateWochenende();
            r.results = val('in-wk-title') === 'ERGEBNISSE' && readWeekendRows()[0].opp === O[0] && !!document.querySelector('#out-wk-list-feed .wk-score.win') && !document.querySelector('#out-wk-list-feed .wk-when');
            const old = JSON.parse(JSON.stringify(collectSlotData())); delete old.inputs['in-wk-mode']; for (let i = 1; i <= WK_MAX; i++) { delete old.inputs[`wk-date-${i}`]; delete old.inputs[`wk-time-${i}`]; }
            setWkMode('vorschau'); applySlotData(old); updateWochenende(); r.old = wkMode() === 'ergebnis' && val('wk-time-1') === '';
            for (let i = 1; i <= WK_MAX; i++) clearWeekendRow(i);
            [['in-post-opponent-select', 0], ['in-post-venue', 1], ['in-post-date', 2], ['in-post-time', 3]].forEach(([id, k]) => setVal(id, keepPost[k]));
            if (keepV2) await localforage.setItem(STORE.slot('v2'), keepV2); else await localforage.removeItem(STORE.slot('v2'));
            updateAllViews(); return r; });
        check('Wochenende-Vorschau: Spiele aller Versionen aus den Ankündigungen (Tag, Anstoß, Heim/Auswärts), Bildtext', wkp.import && wkp.view && wkp.caption, JSON.stringify(wkp));
        check('Wochenende: Vorschau gespeichert, Umschalten auf Ergebnisse behält Spiele, alte Stände = Ergebnisse', wkp.saved && wkp.results && wkp.old, JSON.stringify(wkp));
        // Farben & Schrift: Hinweise „wirkt auf“, Zeigen, und umgekehrt vom Element zur Einstellung
        const roles = await page.evaluate(async () => { switchTab('post'); const host = $('design-controls-post'), r = {};
            host.querySelector('details[data-section="colors"]').open = true; setVal('in-crest-shape-post', 'circle'); updateTabDesign('post'); renderRoleHints('post');
            r.title = /HEIMSPIEL|AUSWÄRTS|DERBY/i.test(host.querySelector('.role-hint[data-role="title"]').textContent);
            r.unusedBox = host.querySelector('[data-role-ctl="boxbg"]').classList.contains('role-unused');
            r.frame = /Wappen/.test(host.querySelector('.role-hint[data-role="frame"]').textContent);
            setVal('in-crest-shape-post', 'free'); updateTabDesign('post'); renderRoleHints('post');
            r.frameFree = !/Wappen/.test(host.querySelector('.role-hint[data-role="frame"]').textContent);   // freigestellte Wappen haben keinen Rahmen
            r.targets = roleTargets('post', DESIGN_ROLES.find(x => x.key === 'title')).some(el => el.id === 'out-post-title');
            r.restored = getComputedStyle($('out-post-title')).color !== 'rgb(255, 0, 255)';
            selectElement($('txt-post-title')); showElementRoles(); r.pop = !$('role-pop').hidden && /Überschriften|Schriftfarbe/.test($('role-pop').textContent);
            jumpToRole('post', 'text'); r.jump = $('role-pop').hidden && !selectedEl && host.querySelector('details[data-section="colors"]').open;
            return r; });
        check('Farben & Schrift: „wirkt auf“, nicht genutzte ausgegraut, vom Element zur Einstellung', Object.values(roles).every(Boolean), JSON.stringify(roles));
        // Uhrzeit als Stunde/Minute + „Uhr“ statt Freitext
        const tp = await page.evaluate(() => { switchTab('post'); const src = $('in-post-time'), box = src.nextElementSibling, r = {};
            const h = box.querySelector('.tp-h'), m = box.querySelector('.tp-m'), u = box.querySelector('.tp-u');
            h.value = '9'; h.dispatchEvent(new Event('input', { bubbles: true })); m.value = '5'; m.dispatchEvent(new Event('input', { bubbles: true }));
            r.a = src.value; u.checked = false; u.dispatchEvent(new Event('change', { bubbles: true })); r.b = src.value;
            setVal('in-post-time', '18:30 Uhr'); r.c = [h.value, m.value, u.checked].join('/'); updatePostFields(); r.out = $('out-post-time').textContent;
            setVal('in-kader-meeting', '13:45 Uhr am Sportplatz'); const kb = $('in-kader-meeting').nextElementSibling; r.k = [kb.querySelector('.tp-h').value, kb.querySelector('.tp-x').value].join('/');
            return r; });
        check('Uhrzeit mit zwei Kästchen und „Uhr“ an/aus', tp.a === '9:05 Uhr' && tp.b === '9:05' && tp.c === '18/30/true' && tp.out === '18:30 Uhr' && tp.k === '13/am Sportplatz', JSON.stringify(tp));
        check('Video-Knöpfe an den Vorlagen', (await page.$$eval('.video-btn', l => l.length)) >= 20);
        // Import: Auswahl-Dialog und Zusammenführen
        const backup = await page.evaluate(async () => await (await buildBackup()).blob.text());
        fs.mkdirSync(TMP, { recursive: true });
        fs.writeFileSync(path.join(TMP, 'backup.json'), backup);
        await page.evaluate(async () => { stammdaten.players.push({ name: 'Nur Lokal', group: 'Spieler' }); await saveStammdaten(); });
        await page.setInputFiles('#json-import-input', path.join(TMP, 'backup.json'));
        await page.waitForTimeout(500);
        check('Import zeigt Auswahl', await page.evaluate(() => !$('import-overlay').hidden));
        await page.evaluate(() => document.querySelectorAll('#import-list input').forEach(cb => cb.checked = cb.dataset.imp === 'players'));
        await page.click('#import-overlay button:has-text("Importieren")');
        await page.waitForTimeout(800);
        check('Zusammenführen behält lokale Spieler', await page.evaluate(() => !!findPlayer('Nur Lokal')));

        // 7er / 9er
        const small = await page.evaluate(() => { switchTab('story'); setTeamSize('7'); const r = { f: val('formation-select'), cards: document.querySelectorAll('#pitch .player-card').length };
            const d = collectSlotData(); setTeamSize('11'); applySlotData(d); buildFormation(); r.restored = val('formation-select') + '/' + val('in-team-size'); setTeamSize('11'); return r; });
        check('7er-Aufstellung mit 7 Spielern', small.cards === 7 && small.f === '2-3-1', JSON.stringify(small));
        check('Spielform wird gespeichert', small.restored === '2-3-1/7', small.restored);
        // Präsentiert von
        // Design neu geordnet + ✨ Extras (Kästen, Überschriften, Riesen-Text, Hintergrund-Ebenen, neue Stile)
        const ex = await page.evaluate(async () => { const r = {}, host = $('design-controls-tor'), sec = k => host.querySelector(`details[data-section="${k}"]`);
            const order = [...host.querySelectorAll('details[data-section]')].map(d => d.dataset.section);
            r.order = ['styles', 'colors', 'boxes', 'design', 'logo', 'extras'].every((k, i, a) => !i || order.indexOf(k) > order.indexOf(a[i - 1]));
            r.moved = !sec('colors').querySelector('#in-text-effect-tor') && !!sec('extras').querySelector('#in-text-effect-tor') && !!sec('boxes').querySelector('#in-box-mode-tor') && !!sec('boxes').querySelector('#in-frame-shape-tor')
                && !!$('design-controls-post').querySelector('details[data-section="logo"] #in-logo-size-post');
            switchTab('tor'); setVal('in-tor-minute', '67. Min');
            setVal('in-box-fill-tor', 'stripes'); setVal('in-box-edge-tor', 'neon'); setVal('in-title-style-tor', 'outline'); setVal('in-title-rot-tor', 'vl');
            setVal('in-big-mode-tor', 'auto'); setVal('in-ov-grad-tor', 'bottom'); setVal('in-ov-pattern-tor', 'halftone'); updateAllViews();
            const v = $('view-tor'), big = $('bigtxt-capture-tor');
            r.box = v.classList.contains('bx-img') && /svg/.test(v.style.getPropertyValue('--box-img')) && v.classList.contains('bx-edge-neon');
            r.title = v.classList.contains('tt-outline') && v.classList.contains('tt-vert-l') && getComputedStyle(document.querySelector('#capture-tor .title-dyn')).color === 'rgba(0, 0, 0, 0)';
            r.big = big.style.display !== 'none' && big.textContent === "67'";
            r.ov = document.querySelector('#capture-tor .bg-ov').classList.contains('on') && document.querySelectorAll('#capture-tor .bg-ov > div').length === 2;
            r.badge = $('ex-count-tor').textContent.includes('aktiv') && !$('ex-count-tor').hidden;
            r.export = (await renderElementToCanvas($('capture-tor'))).width === 1200;
            const d = collectSlotData(); r.saved = d.tabSettings.tor.boxFill === 'stripes' && d.tabSettings.tor.bigMode === 'auto';
            const old = JSON.parse(JSON.stringify(d)); ['boxFill', 'boxEdge', 'titleStyle', 'titleRot', 'bigMode', 'ovGrad', 'ovPattern'].forEach(k => delete old.tabSettings.tor[k]);
            applySlotData(old); updateAllViews(); r.old = val('in-box-fill-tor') === 'solid' && !v.classList.contains('bx-img') && $('bigtxt-capture-tor').style.display === 'none';
            applyStyle('tor', 'neonnacht'); r.style = val('in-box-edge-tor') === 'neon' && val('in-ov-grad-tor') === 'vignette';
            applyStyle('tor', 'klassisch'); r.styleReset = val('in-box-edge-tor') === 'none' && val('in-ov-grad-tor') === 'none';
            setVal('in-box-shadow-tor', 'hard'); resetExtras('tor'); r.reset = val('in-box-shadow-tor') === 'none' && $('ex-count-tor').hidden;
            setVal('in-tor-minute', ''); updateAllViews();
            // *Wort* = Akzentfarbe, Beitragstext ohne Sternchen
            switchTab('sponsor'); const keepT = val('in-spon-title'); setVal('in-spon-title', '*DANKE* Partner'); updateSponsorPost();
            r.hl = !!document.querySelector('#out-spon-title .hl') && $('out-spon-title').textContent === 'DANKE Partner' && !buildCaption('sponsor').includes('*');
            setVal('in-spon-title', keepT); updateSponsorPost();
            return r; });
        check('Design-Bereiche neu geordnet (Kästen & Rahmen, Hintergrund, Wappen beim Logo, Extras)', ex.order && ex.moved, JSON.stringify(ex));
        check('Extras: Kasten-Muster/Neon, Umriss- und Hochkant-Titel, Riesen-Text, Hintergrund-Ebenen, Export', ex.box && ex.title && ex.big && ex.ov && ex.badge && ex.export, JSON.stringify(ex));
        check('Extras: gespeichert, alte Stände unverändert, Stile setzen/entfernen Extras, Zurücksetzen', ex.saved && ex.old && ex.style && ex.styleReset && ex.reset, JSON.stringify(ex));
        check('*Wort* erscheint in Akzentfarbe, Beitragstext ohne Sternchen', ex.hl, JSON.stringify(ex));
        // 🧩 Layouts (alle Pakete): Elemente neu anordnen, Zurücksetzen führt zum Layout, gespeichert, alte Stände = Klassisch
        const lay = await page.evaluate(async () => { const r = {};
            switchTab('tor'); applyLayout('tor', 'poster');
            const ph = $('img-tor-player-feed'), tpl = $('capture-tor-feed');
            r.applied = $('view-tor').classList.contains('lay-tor-poster') && ph.style.top === Math.round(30 * tpl.querySelector('.tpl-content').offsetHeight / 500) + 'px' && document.querySelector('#layout-grid-tor [data-layout="poster"]').classList.contains('active');
            ph.style.top = '5px'; resetTabAll('tor'); r.reset = ph.style.top === ph.getAttribute('data-default-top') && ph.getAttribute('data-default-top') !== '200px';
            r.export = (await renderElementToCanvas($('capture-tor'))).width === 1200;
            r.saved = collectSlotData().tabSettings.tor.layout === 'poster';
            switchTab('post'); applyLayout('post', 'player'); r.player = val('in-logo-dir-post') === 'column' && parseFloat($('team-logos-post-container').dataset.x) < 0;
            applyLayout('post', 'classic'); r.back = val('in-logo-dir-post') === 'row' && !parseFloat($('team-logos-post-container').dataset.x || 0) && !$('view-post').classList.contains('lay-post-player');
            switchTab('ergebnis'); applyLayout('ergebnis', 'scoreboard'); r.board = $('view-ergebnis').classList.contains('lay-ergebnis-scoreboard') && val('in-logo-gap-ergebnis') === '65';
            applyLayout('ergebnis', 'classic');
            const old = JSON.parse(JSON.stringify(collectSlotData())); delete old.tabSettings.tor.layout;
            applySlotData(old); updateTabDesign('tor'); r.old = val('in-layout-tor') === 'classic' && !$('view-tor').classList.contains('lay-tor-poster');
            applyLayout('tor', 'classic'); return r; });
        check('Layouts: Tor-Plakat, Ankündigung mit Spieler, Ergebnis-Anzeigetafel; Zurücksetzen zum Layout; Export', lay.applied && lay.reset && lay.export && lay.player && lay.back && lay.board, JSON.stringify(lay));
        check('Layouts: gespeichert, alte Stände klassisch', lay.saved && lay.old, JSON.stringify(lay));
        // Foto-Effekte + Sticker (✨ Extras)
        const fx = await page.evaluate(async () => { const r = {}; switchTab('potm');
            const img = $('out-potm-img'), before = img.getAttribute('src');
            setVal('in-photo-fx-potm', 'outline-w'); updateAllViews(); await new Promise(res => setTimeout(res, 1200));
            r.fx = img.getAttribute('src') !== before && /^data:image\/(webp|png)/.test(img.getAttribute('src')) && img.dataset.fxSrc === before;
            updatePotm(); afterViewsUpdated(); await new Promise(res => setTimeout(res, 400)); r.stays = img.getAttribute('src') !== before;
            setVal('in-photo-fx-potm', 'none'); updateAllViews(); r.off = img.getAttribute('src') === before;
            customTexts.potm = (customTexts.potm || []).filter(c => c.type !== 'sticker');
            addSticker('potm', 'blitz'); addSticker('potm', 'stern');
            const st = document.querySelectorAll('#capture-potm .sticker-el');
            r.sticker = st.length === 2 && st[0].style.left !== st[1].style.left && !!st[0].querySelector('img.ct-sticker') && document.querySelectorAll('#st-list-potm .st-item').length === 2 && $('ct-count-potm').textContent === '0';
            const it = document.querySelector('#st-list-potm .st-item select[data-field="colorMode"]'); it.value = 'white'; it.dispatchEvent(new Event('change', { bubbles: true }));
            r.color = decodeURIComponent(document.querySelector('#capture-potm .ct-sticker').src).includes('#ffffff');
            r.saved = (collectSlotData().customTexts.potm || []).filter(c => c.type === 'sticker').length === 2;
            updateTabDesign('potm'); r.badge = /2 aktiv/.test($('ex-count-potm').textContent);
            r.export = (await renderElementToCanvas($('capture-potm'))).width === 1200;
            customTexts.potm = customTexts.potm.filter(c => c.type !== 'sticker'); renderCustomTextEditors('potm'); renderCustomTextElements('potm'); updateTabDesign('potm');
            return r; });
        check('Foto-Effekte (Sticker-Rand, bleibt nach Aktualisieren, abschaltbar)', fx.fx && fx.stays && fx.off, JSON.stringify(fx));
        check('Sticker: einfügen (versetzt), Farbe, gespeichert, Zähler, Export', fx.sticker && fx.color && fx.saved && fx.badge && fx.export, JSON.stringify(fx));
        // 🖼️ Eigene Bilder: bis zu 3 je Vorlage, über der Grafik, Rahmen, gespeichert ohne Bilddaten im Versions-Stand
        await page.evaluate(() => { switchTab('post'); customTexts.post = (customTexts.post || []).filter(c => c.type !== 'image'); renderCustomTextEditors('post'); renderCustomTextElements('post'); });
        await page.setInputFiles('#oi-file-post', [photos[0], photos[1]]); await page.waitForTimeout(800);
        await page.setInputFiles('#oi-file-post', [photos[2], photos[3]]); await page.waitForTimeout(800);
        const oi = await page.evaluate(async () => { const r = {};
            const feed = document.querySelectorAll('#capture-post-feed .ownimg-el img.ct-ownimg'), story = document.querySelectorAll('#capture-post-story .ownimg-el img.ct-ownimg');
            r.max3 = feed.length === 3 && story.length === 3 && (customTexts.post || []).filter(c => c.type === 'image').length === 3;
            r.apart = new Set([...document.querySelectorAll('#capture-post-feed .ownimg-el')].map(e => e.style.left + e.style.top)).size === 3;
            r.list = document.querySelectorAll('#oi-list-post .oi-item').length === 3 && $('oi-count-post').textContent === '3' && $('oi-add-post').disabled;
            r.visible = feed[0].getBoundingClientRect().width > 40 && /^data:image\//.test(feed[0].getAttribute('src'));
            const fr = document.querySelector('#oi-list-post .oi-item select[data-field="frame"]'); fr.value = 'white'; fr.dispatchEvent(new Event('change', { bubbles: true }));
            r.frame = document.querySelectorAll('#capture-post-feed img.ct-ownimg.fr-white').length === 1;
            const tg = document.querySelectorAll('#oi-list-post .oi-item select[data-field="target"]')[1]; tg.value = 'story'; tg.dispatchEvent(new Event('change', { bubbles: true }));
            r.target = document.querySelectorAll('#capture-post-feed .ownimg-el').length === 2 && document.querySelectorAll('#capture-post-story .ownimg-el').length === 3;
            // Deckkraft-Regler und Wasserzeichen (ältere Stände ohne Werte: 100 %, vorne)
            const id0 = customTexts.post.filter(c => c.type === 'image')[0].id, el0 = () => $(`ct-${id0}-capture-post-feed`);
            const op = document.querySelector(`#oi-list-post .oi-item[data-id="${id0}"] input[data-field="opacity"]`); op.value = '40'; op.dispatchEvent(new Event('input', { bubbles: true }));
            r.opacity = el0().querySelector('img').style.opacity === '0.4' && /40 %/.test(document.querySelector(`#oi-list-post .oi-item[data-id="${id0}"] .oi-op`).textContent) && customTexts.post.find(c => c.id === id0).opacity === 40;
            ownImgWatermark('post', id0);
            const c0 = customTexts.post.find(c => c.id === id0);
            r.wm = c0.opacity === 25 && c0.layer === 'back' && c0.frame === 'none' && el0().classList.contains('oi-back') && getComputedStyle(el0()).zIndex === '1' && el0().querySelector('img').style.opacity === '0.25';
            r.defaults = ownImgOpacity({}) === 100 && ownImgOpacity({ opacity: 5 }) === 100;
            r.wmExport = (await renderElementToCanvas($('capture-post-feed'))).width === 1200;
            const slot = JSON.stringify(collectSlotData().customTexts.post || []);
            r.lean = !slot.includes('data:image') && (stammdaten.ownImages || []).length >= 3;
            r.textOnly = !isTextElement(document.querySelector('#capture-post-feed .ownimg-el'));
            r.quick = !!document.querySelector('#editor-post > .sec-content .oi-quick') && document.querySelectorAll('.oi-quick').length >= 10;
            r.export = (await renderElementToCanvas($('capture-post-feed'))).width === 1200;
            removeCustomText('post', customTexts.post.filter(c => c.type === 'image')[0].id);
            r.removed = document.querySelectorAll('#capture-post-story .ownimg-el').length === 2 && !$('oi-add-post').disabled;
            await saveSlotNow(); const n0 = stammdaten.ownImages.length; r.cleaned = (await cleanupOwnImages()) >= 1 && stammdaten.ownImages.length === n0 - 1 && document.querySelectorAll('#capture-post-story .ownimg-el img').length === 2;
            customTexts.post = customTexts.post.filter(c => c.type !== 'image'); renderCustomTextEditors('post'); renderCustomTextElements('post'); await saveSlotNow(); await cleanupOwnImages();
            r.empty = stammdaten.ownImages.length === 0;
            return r; });
        check('Eigene Bilder: bis zu 3 je Vorlage, versetzt über der Grafik, Rahmen, Feed/Story, Export', oi.max3 && oi.apart && oi.list && oi.visible && oi.frame && oi.target && oi.export && oi.textOnly && oi.quick, JSON.stringify(oi));
        check('Eigene Bilder: Bilddaten außerhalb des Versions-Stands, löschen und aufräumen', oi.lean && oi.removed && oi.cleaned && oi.empty, JSON.stringify(oi));
        check('Eigene Bilder: Deckkraft-Regler und Wasserzeichen (blass, hinter den Inhalten), Export', oi.opacity && oi.wm && oi.defaults && oi.wmExport, JSON.stringify(oi));
        // Werkzeuge (⋯ Mehr: Drehen, genaue Werte), Einrasten an anderen Elementen, Reel-Einflug-Arten
        const tools = await page.evaluate(async () => { const r = {}; switchTab('ergebnis');
            const el = $('out-ergebnis-score'); selectElement(el); toggleElMore(true);
            r.panel = !$('el-more').hidden && $('em-scale').value === String(Math.round(getElScale(el) * 100));
            rotateSelected(5); rotateSelected(5); r.rot = el.dataset.rot === '10' && el.style.getPropertyValue('--el-rot') === '10deg';
            setSelectedExact('y', 150); r.exact = el.style.top === '150px';
            const d = collectSlotData(); r.saved = d.positions['out-ergebnis-score']?.rot === 10;
            setElRot(el, 0); applySlotData(d); r.loaded = $('out-ergebnis-score').dataset.rot === '10';
            resetElement($('out-ergebnis-score')); r.reset = !$('out-ergebnis-score').dataset.rot;
            selectElement(null); r.closed = $('el-more').hidden;
            // Einrasten: Text nahe an der linken Kante eines anderen Elements
            const t = $('out-ergebnis-text').closest('.draggable-text'), tpl = $('capture-ergebnis');
            const sc = $('out-erg-scorers-wrap'); const box = sc.querySelector('.scorer-box').getBoundingClientRect(), tr = tpl.getBoundingClientRect(), k = tr.width / tpl.offsetWidth;
            const keep = [t.style.left]; const tb = contentRect(t); t.style.left = ((parseFloat(t.style.left) || 0) + (box.left - tb.left) / k + 3) + 'px';
            const info = snapInfo(t); r.snap = !!info && info.gx !== null && Math.abs(info.gx - (box.left - tr.left) / k) < 1;
            t.style.left = keep[0]; resetElement(t);
            // Reel
            r.anim = !!$('in-vid-anim-ergebnis') && (setVal('in-vid-anim-ergebnis', 'spin'), videoOptions('ergebnis').anim === 'spin');
            const { base, layers } = await renderVideoLayers($('capture-ergebnis-feed'));
            r.vid = typeof MediaRecorder === 'undefined' || (await recordVideo(base, layers.slice(0, 2), null, { ...videoOptions('ergebnis'), gap: [0.1, 1] })).size > 1000;
            setVal('in-vid-anim-ergebnis', 'fly');
            return r; });
        check('Werkzeuge: ⋯ Mehr mit Drehen und genauen Werten (gespeichert, zurücksetzbar)', tools.panel && tools.rot && tools.exact && tools.saved && tools.loaded && tools.reset && tools.closed, JSON.stringify(tools));
        check('Einrasten an Kanten anderer Elemente', tools.snap, JSON.stringify(tools));
        check('Reel: Einflug-Arten (z.B. Hereindrehen) und Aufnahme', tools.anim && tools.vid, JSON.stringify(tools));
        // ✏️ Textfeld im Bild bearbeiten + 🔒 Sperre
        const ee = await page.evaluate(async () => { const r = {}; switchTab('ergebnis');
            const t = document.querySelector('#capture-ergebnis-feed .title-dyn').closest('.draggable-text'), other = document.querySelector('#capture-ergebnis-feed [id^="out-ergebnis-text"]').closest('.draggable-text');
            selectElement(t); r.btn = !$('el-edit-btn').hidden; openElEdit(); r.open = !$('el-edit').hidden && $('ee-text').value === val('in-ergebnis-title');
            const ta = $('ee-text'); ta.value = 'SIEG!'; ta.dispatchEvent(new Event('input')); r.text = val('in-ergebnis-title') === 'SIEG!' && $('out-ergebnis-title-feed').textContent === 'SIEG!';
            setElStyle('color', '#ff0000'); setElStyle('weight', '900'); setElStyle('fx', 'hollow');
            const h = t.querySelector('.title-dyn'), cs = getComputedStyle(h), cs2 = getComputedStyle(other.querySelector('p'));
            r.style = cs.fontWeight === '900' && cs.color === 'rgba(0, 0, 0, 0)' && cs2.fontWeight !== '900';
            r.saved = collectSlotData().elStyles[t.id]?.color === '#ff0000';
            const d = collectSlotData(); applyElStyle(t, null); applySlotData(d); applyAllElStyles(); r.loaded = t.classList.contains('es-hollow');
            r.export = (await renderElementToCanvas($('capture-ergebnis-feed'))).width === 1200;
            resetElStyle(); r.reset = !elStyles[t.id] && !t.classList.contains('es-color');
            closeElEdit(); setVal('in-ergebnis-title', 'ENDERGEBNIS'); updateErgebnis();
            // Eingabefeld eines festen Textes (Label) wird gefunden
            switchTab('tor'); const tt = document.querySelector('#capture-tor .title-dyn').closest('.draggable-text'); r.label = !!elTextSource(tt)?.label;
            // Sperre: Element
            switchTab('ergebnis'); selectElement(t); toggleLockSelected(); r.lock = t.dataset.lock === '1' && $('el-lock-btn').textContent === '🔒' && collectSlotData().positions[t.id]?.lock === true;
            const top0 = t.style.top, rc = t.getBoundingClientRect();
            t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: rc.x + 20, clientY: rc.y + 10, button: 0, pointerType: 'mouse' }));
            t.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: rc.x + 80, clientY: rc.y + 60, pointerType: 'mouse' }));
            t.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'mouse' }));
            r.noMove = t.style.top === top0;
            toggleLockSelected(); r.unlock = !t.dataset.lock;
            // Sperre: alle
            toggleLockAll(); r.all = document.body.classList.contains('lock-move') && isMoveLocked(other) && /gesperrt/.test(document.querySelector('#view-ergebnis .lock-all-btn').textContent);
            toggleLockAll(); r.allOff = !document.body.classList.contains('lock-move');
            selectElement(null); return r; });
        check('✏️ Textfeld bearbeiten: Text, Farbe/Stärke/Effekt nur für dieses Feld, gespeichert, Export, zurücksetzen', ee.btn && ee.open && ee.text && ee.style && ee.saved && ee.loaded && ee.export && ee.reset && ee.label, JSON.stringify(ee));
        check('🔒 Verschieben sperren (je Element gespeichert, für alle)', ee.lock && ee.noMove && ee.unlock && ee.all && ee.allOff, JSON.stringify(ee));
        // 🧹 Inhalte eines Reiters leeren (neues Spiel) – Design und Einstellungen bleiben
        const clr = await page.evaluate(() => { const r = {}, P = stammdaten.players[0].name, O = stammdaten.opponents[0].name;
            switchTab('ergebnis'); setVal('in-ergebnis-score', '4 : 2'); setVal('in-ergebnis-text', 'Derbysieg'); setVal('erg-scorer-1', P); setVal('erg-minute-1', '12');
            setVal('in-erg-shownames', ''); setVal('in-box-fill-ergebnis', 'dots'); updateErgebnis();
            r.btn = !!document.querySelector('#editor-ergebnis .clear-tab-btn');
            clearTabContent('ergebnis');
            r.erg = val('in-ergebnis-score') === '0 : 0' && val('in-ergebnis-text') !== 'Derbysieg' && val('erg-scorer-1') === 'Keiner' && val('erg-minute-1') === '' && val('in-box-fill-ergebnis') === 'dots';
            setVal('in-box-fill-ergebnis', 'solid'); updateTabDesign('ergebnis');
            switchTab('tor'); setVal('in-tor-player', P); setVal('in-tor-minute', '67. Min'); setVal('in-tor-opp-mode', 'names'); updateTor();
            clearTabContent('tor'); r.tor = val('in-tor-player') === 'Keiner' && val('in-tor-minute') === '' && val('in-tor-opp-mode') === 'names';
            setVal('in-tor-opp-mode', 'logos'); updateTor();
            switchTab('post'); setVal('in-post-opponent-select', O); clearTabContent('post'); r.post = val('in-post-opponent-select') === '';
            r.story = !document.querySelector('#editor-story .clear-tab-btn');
            return r; });
        check('🧹 Inhalte leeren (Ergebnis, Tor, Ankündigung), Design und Einstellungen bleiben', clr.btn && clr.erg && clr.tor && clr.post && clr.story, JSON.stringify(clr));
        // 🔍 Bildausschnitt je Spielerfoto (Fokus + Zoom), Leeren-Knopf oben im Inhalt
        const crop = await page.evaluate(async () => { const r = {}; switchTab('geburtstag');
            const P = stammdaten.players.find(p => p.img).name; setVal('in-bday-player', P); updateGeburtstag(); afterViewsUpdated();
            const img = $('out-bday-img-feed'); selectElement(img.closest('.draggable-img'));
            r.btn = !$('el-crop-btn').hidden; openCropEdit(); r.open = !$('crop-edit').hidden && !!$('cr-img');
            const orig = img.getAttribute('src'); r.rect = !!$('cr-rect') && !$('cr-rect').hidden;
            setCrop({ x: 50, y: 30, z: 2 }, true); await new Promise(res => setTimeout(res, 900));
            const f = findPlayer(P).focus?.img; r.saved = !!f && f.z === 2 && Math.abs(f.y - 30) < 1;
            r.zoom = img.getAttribute('src') !== orig && img.dataset.fxSrc === orig && parseFloat($('cr-rect').style.width) > 40 && parseFloat($('cr-rect').style.width) < 60;
            setCropFit('contain'); await new Promise(res => setTimeout(res, 300));
            r.whole = getComputedStyle(img).objectFit === 'contain' && img.getAttribute('src') === orig && $('cr-rect').hidden;
            const P2 = stammdaten.players.find(p => p.img && p.name !== P).name; setVal('in-bday-player', P2); updateGeburtstag(); afterViewsUpdated();
            r.keep = getComputedStyle(img).objectFit === 'contain' && !!imgFit[frameKeyOf(img)] && !findPlayer(P2).focus;
            r.savedFit = collectSlotData().imgFit[frameKeyOf(img)] === 'contain';
            setVal('in-bday-player', P); updateGeburtstag(); afterViewsUpdated(); selectElement(img.closest('.draggable-img')); openCropEdit();
            setCropFit('cover'); await new Promise(res => setTimeout(res, 600)); r.back = img.getAttribute('src') !== orig && !imgFit[frameKeyOf(img)];
            // für alle Fotos einer Vorlage (Spielfeld)
            switchTab('kader'); updateKader(); afterViewsUpdated(); const grid = document.querySelector('#capture-kader .kader-grid-pitch'); selectElement(grid); openCropEdit();
            if ($('cr-all')) { $('cr-all').checked = true; setCropFit('contain'); }
            const imgs = [...document.querySelectorAll('#view-kader img.kader-grid-img')];
            r.all = imgFit['tab:kader'] === 'contain' && imgs.length > 3 && imgs.every(i => getComputedStyle(i).objectFit === 'contain');
            $('cr-all').checked = true; setCropFit('cover'); r.allOff = !imgFit['tab:kader']; closeCropEdit(); selectElement(null); switchTab('geburtstag'); selectElement(img.closest('.draggable-img')); openCropEdit();
            switchTab('story'); r.other = true;
            switchTab('geburtstag'); r.export = (await renderElementToCanvas($('capture-geburtstag-feed'))).width === 1200;
            selectElement(img.closest('.draggable-img')); openCropEdit(); setCrop(null, true); await new Promise(res => setTimeout(res, 300));
            r.reset = !findPlayer(P).focus && img.getAttribute('src') === orig;
            closeCropEdit(); selectElement(null);
            const first = document.querySelector('#editor-ergebnis .clear-tab-btn'), sec = first.closest('.details-body') || first.parentElement;
            r.clearEnd = sec.lastElementChild === first && sec.closest('.sect') && !sec.closest('.sect-design');   // ab 27.2: am Ende des Inhalts (seltener aus Versehen)
            return r; });
        check('🔍 Bildausschnitt: Rahmen ziehen/zoomen, ganzes Bild, gespeichert, Export, zurücksetzen', crop.btn && crop.open && crop.rect && crop.saved && crop.zoom && crop.whole && crop.keep && crop.savedFit && crop.back && crop.all && crop.allOff && crop.export && crop.reset, JSON.stringify(crop));
        check('🧹 Leeren-Knopf steht am Ende des Inhalts', !!crop.clearEnd, JSON.stringify(crop));
        // 👥 Kader per Liste (Pop-up) auswählen
        const kp = await page.evaluate(() => { const r = {}; switchTab('kader');
            for (let i = 1; i <= KADER_MAX; i++) setVal(`kader-player-${i}`, 'Keiner');
            const P = stammdaten.players.filter(p => (p.group || 'Spieler') === 'Spieler').map(p => p.name);
            setVal('kader-player-1', P[3]); updateKader();
            openKaderPicker(); r.open = !$('kader-overlay').hidden && document.querySelectorAll('#kp-list .kp-row').length >= P.length;
            [P[0], P[1]].forEach(n => { const cb = document.querySelector(`#kp-list input[data-name="${CSS.escape(n)}"]`); cb.checked = true; cb.dispatchEvent(new Event('change')); });
            r.count = $('kp-count').textContent.startsWith('3 /');
            setVal('kp-search', P[1].split(' ')[0]); renderKaderPicker(); r.search = document.querySelectorAll('#kp-list .kp-row').length >= 1 && document.querySelectorAll('#kp-list .kp-row').length < P.length;
            applyKaderPicker();
            r.apply = val('kader-player-1') === P[3] && [val('kader-player-2'), val('kader-player-3')].sort().join() === [P[0], P[1]].sort().join() && val('kader-player-4') === 'Keiner' && $('kader-overlay').hidden;
            r.chips = document.querySelectorAll('#kader-chips .kader-chip').length === 3 && /3 \/ 20/.test($('kader-count').textContent);
            r.view = document.querySelectorAll('#capture-kader .kader-grid-img').length === 3;
            // Höchstzahl
            openKaderPicker(); stammdaten.players.forEach(p => kaderPick.add(p.name)); [...kaderPick].slice(KADER_MAX).forEach(n => kaderPick.delete(n)); renderKaderPicker();
            r.max = $('kp-count').classList.contains('full') && !!document.querySelector('#kp-list input:disabled') === (stammdaten.players.length > KADER_MAX);
            closeKaderPicker(); r.cancel = val('kader-player-4') === 'Keiner';
            for (let i = 1; i <= KADER_MAX; i++) setVal(`kader-player-${i}`, 'Keiner'); updateKader();
            return r; });
        check('👥 Kader per Liste: Pop-up, Suche, Zähler, Reihenfolge bleibt, Abbrechen, Höchstzahl', Object.values(kp).every(Boolean), JSON.stringify(kp));
        check('„Präsentiert von“ mit Sponsor', await page.evaluate(() => { switchTab('post'); setVal('in-pb-sponsor-post', stammdaten.sponsors[0].name); updateTabDesign('post');
            const ok = [...document.querySelectorAll('#view-post .presented-by')].every(e => e.style.display !== 'none' && /PRÄSENTIERT/.test(e.textContent));
            setVal('in-pb-sponsor-post', ''); updateTabDesign('post'); return ok && [...document.querySelectorAll('#view-post .presented-by')].every(e => e.style.display === 'none'); }));
        // Neuzugang: Rückennummer auf Trikotfarbe immer lesbar (weiß auf dunkel, schwarz auf hell)
        const num = await page.evaluate(() => { const keep = val('cfg-color-jersey'), r = {}; switchTab('neuzugang'); const sn = $('in-new-show-number').checked; $('in-new-show-number').checked = true; setVal('in-new-number', '7'); updateNeuzugang();
            const col = () => getComputedStyle(document.querySelector('#view-neuzugang .transfer-number')).color;
            setVal('cfg-color-jersey', '#5b2a86'); updateDesignSettings(); r.dark = col() === 'rgb(255, 255, 255)';
            setVal('cfg-color-jersey', '#f1c40f'); updateDesignSettings(); r.light = col() === 'rgb(17, 17, 17)';
            setVal('cfg-color-jersey', keep); updateDesignSettings(); $('in-new-show-number').checked = sn; setVal('in-new-number', ''); updateNeuzugang(); return r; });
        check('Neuzugang: Rückennummer passt sich der Trikotfarbe an (lesbar)', num.dark && num.light, JSON.stringify(num));
        // Sponsor: Logo-Kasten in verschiedenen Formen oder ganz ohne Kasten, Name ausblendbar, alte Stände → Standard
        const spon = await page.evaluate(async () => { const r = {}; switchTab('sponsor'); setVal('in-spon-select', stammdaten.sponsors[0].name); updateSponsorPost();
            const c = $('out-spon-card'), cs = () => getComputedStyle(c);
            r.def = c.classList.contains('ss-rounded') && cs().backgroundColor === 'rgb(255, 255, 255)';
            setVal('in-spon-shape', 'circle'); updateSponsorPost(); r.circle = c.offsetWidth === c.offsetHeight && cs().borderRadius === '50%';
            setVal('in-spon-shape', 'shield'); setVal('in-spon-border', 'frame'); updateSponsorPost(); r.shield = /svg/.test(c.style.backgroundImage) && cs().backgroundColor === 'rgba(0, 0, 0, 0)';
            r.shieldExport = (await renderElementToCanvas($('capture-sponsor'))).width === 1200;
            setVal('in-spon-shape', 'square'); setVal('in-spon-boxcolor', '#112233'); updateSponsorPost(); r.square = cs().backgroundColor === 'rgb(17, 34, 51)' && cs().borderTopWidth === '3px';
            setVal('in-spon-shape', 'none'); setVal('in-spon-showname', 'no'); updateSponsorPost();
            r.none = cs().backgroundColor === 'rgba(0, 0, 0, 0)' && cs().boxShadow === 'none' && document.querySelector('#editor-sponsor .spon-box-only').hidden && $('out-spon-name').style.display === 'none';
            const d = collectSlotData(); r.saved = d.inputs['in-spon-shape'] === 'none' && d.inputs['in-spon-showname'] === 'no';
            const old = JSON.parse(JSON.stringify(d)); ['in-spon-shape', 'in-spon-boxcolor', 'in-spon-border', 'in-spon-showname'].forEach(k => delete old.inputs[k]);
            applySlotData(old); updateSponsorPost(); r.old = val('in-spon-shape') === 'rounded' && val('in-spon-showname') === 'yes' && c.classList.contains('ss-rounded') && $('out-spon-name').style.display === '';
            return r; });
        check('Sponsor: Logo-Kasten als Kreis, Schild, eckig (Farbe/Rahmen) oder ohne Kasten, Name ausblendbar', spon.def && spon.circle && spon.shield && spon.shieldExport && spon.square && spon.none, JSON.stringify(spon));
        check('Sponsor: Kasten-Einstellungen gespeichert, alte Stände wie bisher', spon.saved && spon.old, JSON.stringify(spon));
        // Ergebnis: Spielabsage, Countdown
        const modes = await page.evaluate(() => { switchTab('ergebnis'); setErgMode('absage'); const a = [val('in-ergebnis-title'), !!document.querySelector('#out-ergebnis-score .erg-stamp'), $('out-erg-scorers-wrap').style.display];
            setErgMode('countdown'); const d = new Date(); d.setDate(d.getDate() + 4); setVal('erg-cd-date', d.toISOString().slice(0, 10)); updateErgebnis(); const c = $('out-ergebnis-score').textContent;
            setVal('erg-cd-date', ''); setErgMode('ergebnis'); return { a, c, back: val('in-ergebnis-title') }; });
        check('Spielabsage mit Stempel, ohne Torschützen', modes.a[0] === 'SPIELABSAGE' && modes.a[1] && modes.a[2] === 'none', JSON.stringify(modes));
        check('Countdown zählt Tage bis zum Datum', /^4\s*TAGE$/.test(modes.c), modes.c);
        check('Zurück zum Endergebnis', modes.back === 'ENDERGEBNIS');
        const many = await page.evaluate(() => { const P = stammdaten.players.filter(x => (x.group || 'Spieler') === 'Spieler').map(x => x.name);
            const visible = () => [...document.querySelectorAll('#scorer-controls .scorer-row')].filter(r => r.style.display !== 'none').length;
            const start = visible(); showMoreScorers(); const more = visible();
            for (let i = 1; i <= 20; i++) { setVal('erg-scorer-' + i, P[i % P.length]); setVal('erg-minute-' + i, String(i * 4)); } updateErgebnis();
            const saved = Object.keys(collectSlotData().inputs).filter(k => /^erg-scorer-/.test(k)).length;
            const r = { start, more, filled: visible(), saved, lines: document.querySelectorAll('#out-erg-scorers .scorer-line').length };
            for (let i = 1; i <= SCORER_MAX; i++) { setVal('erg-scorer-' + i, 'Keiner'); setVal('erg-minute-' + i, ''); } updateErgebnis(); return r; });
        const mins = await page.evaluate(() => { const t = $('in-tor-minute'), e = $('erg-minute-1'), r = {};
            r.select = t.tagName === 'SELECT' && e.tagName === 'SELECT';
            r.range = [...t.options].some(o => o.value === '0. Min') && [...t.options].some(o => o.value === '120. Min') && [...e.options].some(o => o.value === '90+3');
            setVal('in-tor-minute', '88. Min'); updateTor(); r.shown = $('out-tor-minute').textContent === '88. Min';
            setVal('erg-minute-1', "17'"); r.old = val('erg-minute-1') === "17'";   // ältere, frei eingetippte Werte bleiben erhalten
            setVal('erg-minute-1', ''); return r; });
        check('Minute als Auswahl 0–120 (Tor & Torschützen), alte Werte bleiben', Object.values(mins).every(Boolean), JSON.stringify(mins));
        check('Bis zu 25 Torschützen (zuerst 10, mehr per Knopf)', many.start === 10 && many.more === 15 && many.filled >= 20 && many.saved === 25 && many.lines > 0, JSON.stringify(many));
        // Tor: Gegner aus der Ankündigung (Anzeigetafel Heim links), Spielart, Vorlage als Foto oder Zeile, ins Ergebnis übernehmen
        const tor = await page.evaluate(() => { const r = {}, P = stammdaten.players.filter(x => (x.group || 'Spieler') === 'Spieler').map(x => x.name);
            const opp = stammdaten.opponents[0].name; switchTab('tor');
            setVal('in-post-opponent-select', opp); setVal('in-post-venue', 'auswaerts'); updateMatchup();
            setVal('in-tor-player', P[0]); setVal('in-tor-assist', P[1]); setVal('in-tor-score', '0 : 1'); setVal('in-tor-minute', '67. Min'); setVal('in-tor-kind', 'Kopfball');
            setVal('in-tor-opp-mode', 'names'); setVal('in-tor-assist-mode', 'photo'); updateTor();
            const names = [...document.querySelectorAll('#capture-tor .tb-team span')].map(e => e.textContent);
            r.board = names.length === 2 && names[0] === opp && names[1] === getTeamName() && $('out-tor-score').textContent === '0 : 1';
            r.sub = $('out-tor-minute').textContent === '67. Min · Kopfball';
            r.photo = $('out-tor-assist-wrap').style.display === 'flex' && !document.querySelector('#out-tor-player-name .tor-assist-line');
            r.info = $('tor-match-info').textContent.includes(opp) && /Auswärtsspiel/.test($('tor-match-info').textContent);
            setVal('in-post-venue', 'heim'); updateMatchup(); r.home = document.querySelector('#capture-tor .tb-team span').textContent === getTeamName();
            setVal('in-tor-assist-mode', 'line'); updateTor();
            r.line = $('out-tor-assist-wrap').style.display === 'none' && /Vorlage/.test(document.querySelector('#out-tor-player-name-feed .tor-assist-line')?.textContent || '');
            setVal('in-tor-opp-mode', 'off'); updateTor(); r.off = !$('out-tor-score').closest('.tor-details').classList.contains('tor-board') && !document.querySelector('#capture-tor .tb-team');
            const d = collectSlotData(); r.saved = d.torOppMode === 'off' && d.torAssistMode === 'line' && d.torKind === 'Kopfball';
            const old = JSON.parse(JSON.stringify(d)); delete old.torOppMode; delete old.torAssistMode; delete old.torKind;
            setVal('in-tor-opp-mode', 'logos'); applySlotData(old); r.migrated = val('in-tor-opp-mode') === 'off' && val('in-tor-assist-mode') === (freshSlot.torAssistMode || 'photo');
            setVal('in-tor-score', '1 : 0'); addTorToErgebnis(); addTorToErgebnis();
            r.erg = val('erg-scorer-1') === P[0] && val('erg-minute-1') === '67' && val('in-ergebnis-score') === '1 : 0' && val('erg-scorer-2') !== P[0];
            setVal('erg-scorer-1', 'Keiner'); setVal('erg-minute-1', ''); setVal('in-tor-assist', 'Keiner'); setVal('in-tor-kind', ''); setVal('in-tor-opp-mode', 'logos'); setVal('in-tor-assist-mode', 'photo'); updateErgebnis(); updateTor();
            return r; });
        check('Tor: Gegner als Anzeigetafel (Heim links) aus der Ankündigung, Spielart, Vorlage als Foto oder Zeile', tor.board && tor.sub && tor.photo && tor.info && tor.home && tor.line && tor.off, JSON.stringify(tor));
        check('Tor: neue Einstellungen gespeichert, alte Stände ohne Gegner-Anzeige', tor.saved && tor.migrated, JSON.stringify(tor));
        check('Tor: „Auch beim Ergebnis eintragen“ (ohne doppelten Eintrag)', tor.erg, JSON.stringify(tor));
        check('Export Tor Story mit Anzeigetafel', (await exportSize(page, 'capture-tor')) === '1200x2133');
        // Freie Vorlage & Mannschaftsfoto
        check('Freie Vorlage', await page.evaluate(() => { switchTab('frei'); setVal('in-frei-title', 'SOMMERFEST'); setVal('in-frei-icon-mode', 'emoji'); updateFrei(); return $('out-frei-title').textContent === 'SOMMERFEST' && $('out-frei-icon-feed').textContent.length > 0; }));
        check('Export freie Vorlage', (await exportSize(page, 'capture-frei')) === '1200x2133');
        const tf = await page.evaluate(async () => {
            switchTab('teamfoto');
            const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillStyle = '#3d8b37'; c.getContext('2d').fillRect(0, 0, 600, 400);
            const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
            await uploadTeamPhoto({ target: { files: [new File([blob], 'Team.jpg', { type: 'image/jpeg' })], value: '' } });
            setVal('in-tf-team', ''); fillTeamfotoNames();
            return { photos: (stammdaten.teamPhotos || []).length, src: !!$('out-tf-photo').getAttribute('src'), names: /HINTEN/.test($('out-tf-names').textContent) };
        });
        check('Mannschaftsfoto mit Foto und Namen', tf.photos === 1 && tf.src && tf.names, JSON.stringify(tf));
        const board = await page.evaluate(() => { tfClearBoard(); const n = tfPool()[0]; tfMove(n, 'front', null);
            const r = { front: tfBoard.front.join(), text: val('in-tf-row3'), saved: (collectSlotData().tfBoard?.front || []).join(), n };
            tfMove(n, 'missing', 0); r.missing = val('in-tf-missing'); r.front2 = tfBoard.front.length; return r; });
        const tfShort = await page.evaluate(() => { tfClearBoard(); const n = tfPool().find(x => normName(x).includes(' ')); tfMove(n, 'front', null);
            setVal('in-tf-namefmt', 'short'); tfSyncText(); const parts = normName(n).split(' ');
            const r = { want: `${parts[0][0]}. ${parts.slice(1).join(' ')}`, text: val('in-tf-row3'), opt: !!document.querySelector('#in-tf-namefmt option[value="short"]') };
            setVal('in-tf-namefmt', 'full'); tfClearBoard(); return r; });
        const tfl2 = await page.evaluate(async () => {
            const c = document.createElement('canvas'); c.width = 800; c.height = 700; const g = c.getContext('2d'); g.fillStyle = '#3a6'; g.fillRect(0, 0, 800, 700);
            stammdaten.teamPhotos = [...(stammdaten.teamPhotos || []), { id: 'tfhigh', name: 'Hoch', img: c.toDataURL('image/jpeg', 0.8) }]; refreshTeamPhotoSelect();
            setVal('in-tf-photo', 'tfhigh'); setVal('in-tf-row1', 'A B, C D, E F, G H, I J, K L, M N, O P, Q R, S T, U V, W X, Y Z, Aa Bb, Cc Dd, Ee Ff');
            setVal('in-tf-row2', 'A B, C D, E F, G H, I J, K L, M N, O P, Q R, S T, U V, W X, Y Z, Aa Bb, Cc Dd, Ee Ff'); setVal('in-tf-missing', 'A B, C D, E F, G H, I J, K L, M N, O P, Q R, S T, U V');
            updateTeamfoto(); await new Promise(r => setTimeout(r, 300)); layoutTeamfoto();
            const res = {};
            for (const sfx of ['', '-feed']) {
                const box = $('tf-photo-box' + sfx), names = $('out-tf-names' + sfx), H = box.offsetParent.clientHeight;
                res[sfx || 'story'] = { below: names.offsetTop >= box.offsetTop + box.offsetHeight, fits: names.offsetTop + names.offsetHeight <= H, ratio: Math.abs($('out-tf-photo' + sfx).offsetWidth / $('out-tf-photo' + sfx).offsetHeight - 800 / 700) < 0.05 };
            }
            // Vorschau = Export: Namensbox im Export an derselben Stelle (unter dem Foto)
            const { holder, clone } = await prepareExportClone($('capture-teamfoto-feed'));
            try { const b2 = clone.querySelector('.tf-photo-wrap'), n2 = clone.querySelector('.tf-names'); res.exportBelow = n2.offsetTop >= b2.offsetTop + b2.offsetHeight; } finally { holder.remove(); }
            // Version ohne Fotoauswahl bekommt nicht automatisch das letzte Foto
            setVal('in-tf-photo', ''); refreshTeamPhotoSelect(); res.noAuto = val('in-tf-photo') === '';
            stammdaten.teamPhotos = stammdaten.teamPhotos.filter(t => t.id !== 'tfhigh'); refreshTeamPhotoSelect();
            ['in-tf-row1', 'in-tf-row2', 'in-tf-missing'].forEach(id => setVal(id, '')); updateTeamfoto();
            return res; });
        check('Mannschaftsfoto: Namen immer unter dem Foto, alles passt ins Bild, Export gleich, kein automatisches Foto', tfl2.story.below && tfl2.story.fits && tfl2.story.ratio && tfl2['-feed'].below && tfl2['-feed'].fits && tfl2['-feed'].ratio && tfl2.exportBelow && tfl2.noAuto, JSON.stringify(tfl2));
        // Maximale Qualität: große Fotos/Hintergründe nicht unnötig verkleinern, Ausschnitt/Effekte in voller Auflösung, Logos sauber verkleinert
        const q = await page.evaluate(async () => {
            const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#246'; g.fillRect(0, 0, w, h); g.fillStyle = '#fc0'; g.fillRect(w * 0.3, h * 0.2, w * 0.4, h * 0.5); return c; };
            const dims = async src => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; };
            const blob = c => new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
            const r = {};
            r.photo = await dims(await compressImage(await blob(mk(2400, 3200)), IMG_OPTS.photo));
            r.feed = await dims(await compressImage(await blob(mk(1080, 1350)), IMG_OPTS.feed));
            r.story = await dims(await compressImage(await blob(mk(1080, 1920)), IMG_OPTS.story));
            const big = mk(1400, 1800).toDataURL('image/jpeg', 0.95);
            r.crop = await dims(await cropImage(big, { x: 50, y: 40, z: 1 }, 1));
            r.fx = await dims(await fxImage(big, 'bw', '#005f73', '#bb3e03'));
            // Logo: großes Bild klein angezeigt → im Export hochwertig auf genaue Export-Größe gebracht
            const holder = document.createElement('div'); holder.style.cssText = 'position:fixed;left:-5000px;top:0;';
            const img = new Image(); img.src = mk(1000, 1000).toDataURL('image/png'); await img.decode(); img.style.cssText = 'width:100px;height:100px;';
            holder.appendChild(img); document.body.appendChild(holder); replaceObjectFitImages(holder); await new Promise(res => setTimeout(res, 50));
            r.logo = img.src.startsWith('data:image/png') ? await dims(img.src) : 'unverändert'; holder.remove();
            return r; });
        // Mannschaftsfoto im Export: aus voller Auflösung neu entschlüsselt (iPhone-Subsampling) und exakt auf Export-Größe
        const tfx = await page.evaluate(async () => {
            const c = document.createElement('canvas'); c.width = 2400; c.height = 1480; const g = c.getContext('2d'); g.fillStyle = '#eef'; g.fillRect(0, 0, 2400, 1480);
            g.fillStyle = '#000'; for (let x = 0; x < 2400; x += 4) g.fillRect(x, 0, 2, 1480);   // feine Linien → Schärfe messbar
            stammdaten.teamPhotos = [...(stammdaten.teamPhotos || []), { id: 'tfq', name: 'Q', img: c.toDataURL('image/jpeg', 0.95) }]; refreshTeamPhotoSelect();
            switchTab('teamfoto'); setVal('in-tf-photo', 'tfq'); updateTeamfoto(); await new Promise(r => setTimeout(r, 300));
            let used = 0; const orig = window.fullImageSource; window.fullImageSource = async im => { used++; return orig(im); };
            const { holder, clone } = await prepareExportClone($('capture-teamfoto-feed'));
            const r = {};
            try {
                const im = clone.querySelector('.tf-photo'); await im.decode?.();
                r.w = im.naturalWidth; r.want = Math.round(im.clientWidth * 3); r.png = im.src.startsWith('data:image/png');
                // Kontrast der feinen Linien in der Mitte (hoch = scharf)
                const t = document.createElement('canvas'); t.width = im.naturalWidth; t.height = 4; const tc = t.getContext('2d'); tc.drawImage(im, 0, -Math.round(im.naturalHeight / 2));
                const d = tc.getImageData(0, 0, t.width, 1).data; let mn = 255, mx = 0; for (let i = 400; i < 800; i += 4) { mn = Math.min(mn, d[i]); mx = Math.max(mx, d[i]); } r.contrast = mx - mn;
            } finally { holder.remove(); window.fullImageSource = orig; }
            r.used = used;
            stammdaten.teamPhotos = stammdaten.teamPhotos.filter(t => t.id !== 'tfq'); setVal('in-tf-photo', ''); refreshTeamPhotoSelect(); updateTeamfoto();
            return r; });
        check('Mannschaftsfoto im Export: volle Auflösung, exakt Export-Größe, scharf', tfx.used >= 1 && Math.abs(tfx.w - tfx.want) <= 2 && tfx.png && tfx.contrast > 60, JSON.stringify(tfx));
        check('Maximale Qualität: Fotos/Hintergründe groß genug, Ausschnitt & Effekte in voller Auflösung, Logos sauber verkleinert',
            q.photo[1] === 1800 && q.feed[0] === 1080 && q.feed[1] === 1350 && q.story[1] === 1920 && q.crop[0] === 1400 && q.fx[0] === 1400 && q.logo[0] === 300, JSON.stringify(q));
        check('Teamfoto: Vorname abgekürzt (F. Munz)', tfShort.opt && tfShort.text === tfShort.want, JSON.stringify(tfShort));
        check('Teamfoto: Spieler auf Reihen verteilen (gespeichert, Text befüllt)', board.front === board.n && board.text.length > 0 && board.saved === board.n && board.missing.length > 0 && board.front2 === 0, JSON.stringify(board));
        const tfl = await page.evaluate(() => { tfClearBoard(); const [a, b2] = tfPool();
            tfToggleRow('middle', false); const zones = [...document.querySelectorAll('#tf-board .tf-zone')].map(z => z.dataset.zone).join();
            tfBoard.view = 'list'; renderTfBoard(); const sels = document.querySelectorAll('#tf-board select[data-tf-player]').length;
            tfMove(a, 'front', null); tfMove(b2, 'front', null); tfReorder('front', 0, 1);
            const r = { zones, sels, order: tfBoard.front.join() === [b2, a].join(), mid: val('in-tf-row2') };
            tfToggleRow('middle', true); tfBoard.view = 'board'; renderTfBoard(); return r; });
        check('Teamfoto: Reihe ausblenden, Liste zuweisen, Reihenfolge ▲▼', !tfl.zones.includes('middle') && tfl.sels > 0 && tfl.order && tfl.mid === '', JSON.stringify(tfl));
        check('Export Mannschaftsfoto', (await exportSize(page, 'capture-teamfoto-feed')) === '1200x1500');
        // Spieler umbenennen: Name wird in der Aufstellung mitgenommen
        const oldName = await page.evaluate(() => val('player-1'));
        page.answers.push('Umbenannt Neu');
        await page.evaluate(n => renameEntry('players', stammdaten.players.findIndex(p => p.name === n)), oldName);
        await page.waitForTimeout(400);
        check('Spieler umbenannt', await page.evaluate(n => !findPlayer(n) && !!findPlayer('Umbenannt Neu'), oldName));
        check('Umbenannt auch in der Aufstellung', await page.evaluate(() => val('player-1') === 'Umbenannt Neu'));
        check('Umbenannt auch im gespeicherten Stand', await page.evaluate(async () => (await localforage.getItem(STORE.slot(currentVersion))).inputs['player-1'] === 'Umbenannt Neu'));
        // Mehrere Spieler auf einmal bearbeiten: Namen (auch vertauscht), Nummer, Mannschaft, Löschen
        const mass = await page.evaluate(async () => {
            stammdaten.players.push({ name: 'Weg Damit' }, { name: 'tausch_a' }, { name: 'tausch_b' });
            await onStammdatenChanged('players');
            const lineupName = val('player-1');
            openMassEdit('players');
            const row = n => massRows().find(r => r.querySelector('.mass-name').value === n) || (() => { throw new Error('Zeile fehlt: ' + n + ' / ' + massRows().map(r => r.querySelector('.mass-name').value).join('|')); })();
            const r = { rows: massRows().length === stammdaten.players.length };
            const lr = row(lineupName);
            lr.querySelector('.mass-name').value = 'Massen Neu';
            lr.querySelector('.mass-nr').value = '77';
            row('tausch_a').querySelector('.mass-name').value = 'tausch_b';
            row('tausch_b').querySelector('.mass-name').value = 'tausch_a';
            massTidyNames();
            r.tidy = !!row('Tausch A') && !!row('Tausch B');
            row('Weg Damit').querySelector('.mass-check').checked = true; massDeleteSelected();
            if (stammdaten.teams?.length) { row('Massen Neu').querySelector('.mass-check').checked = true; setVal('mass-team', stammdaten.teams[0]); massApplyToSelected(); }
            await saveMassEdit();
            const p = findPlayer('Massen Neu');
            r.saved = !!p && p.number === '77' && (!stammdaten.teams?.length || p.team === stammdaten.teams[0]);
            r.lineup = val('player-1') === 'Massen Neu';
            r.deleted = !findPlayer('Weg Damit');
            r.closed = $('mass-overlay').hidden;
            r.stored = (await localforage.getItem(STORE.slot(currentVersion))).inputs['player-1'] === 'Massen Neu';
            openMassEdit('players'); const a = massRows()[0].querySelector('.mass-name'), b = massRows()[1].querySelector('.mass-name');
            a.value = b.value; await saveMassEdit(); r.dupBlocked = !$('mass-overlay').hidden && a.classList.contains('bad'); closeMassEdit();
            stammdaten.players = stammdaten.players.filter(x => !/^Tausch /.test(x.name)); await onStammdatenChanged('players');
            return r; });
        check('Mehrere Spieler auf einmal bearbeiten (Namen, Nummer, Mannschaft, Löschen, Doppelte verhindert)', Object.values(mass).every(Boolean), JSON.stringify(mass));
        check('Gegner: mehrere auf einmal umbenennen', await page.evaluate(async () => { const o = stammdaten.opponents[0]?.name; if (!o) return true;
            openMassEdit('opponents'); massRows()[0].querySelector('.mass-name').value = 'Gegner Massen'; await saveMassEdit();
            const ok = !!stammdaten.opponents.find(x => x.name === 'Gegner Massen'); await applyRenames('opponents', new Map([['Gegner Massen', o]])); return ok && !!stammdaten.opponents.find(x => x.name === o); }));
        // Gegner & Sponsoren umbenennen (inkl. einzeln verschobenem Sponsor-Logo)
        const prep = await page.evaluate(async () => {
            const opp = stammdaten.opponents[0].name; setVal('in-post-opponent-select', opp);
            const sp = stammdaten.sponsors[0].name; selectedSponsors.post = [sp];
            const id = sponsorLogoId('capture-post-feed', sp);
            const d = collectSlotData(); d.positions[id] = { x: 15, y: 5, scale: 1 }; applySlotData(d); renderAll(); await saveSlotNow();
            return { opp, sp };
        });
        page.answers.push('Gegner Neu');
        await page.evaluate(n => renameEntry('opponents', stammdaten.opponents.findIndex(o => o.name === n)), prep.opp);
        await page.waitForTimeout(300);
        check('Gegner umbenannt (auch in der Ankündigung)', await page.evaluate(() => !!stammdaten.opponents.find(o => o.name === 'Gegner Neu') && val('in-post-opponent-select') === 'Gegner Neu'));
        page.answers.push('Sponsor Neu');
        await page.evaluate(n => renameEntry('sponsors', stammdaten.sponsors.findIndex(o => o.name === n)), prep.sp);
        await page.waitForTimeout(300);
        check('Sponsor umbenannt (Auswahl & Logo-Position bleiben)', await page.evaluate(async () => {
            const d = await localforage.getItem(STORE.slot(currentVersion));
            return !!stammdaten.sponsors.find(o => o.name === 'Sponsor Neu') && selectedSponsors.post.includes('Sponsor Neu') && d.positions[sponsorLogoId('capture-post-feed', 'Sponsor Neu')]?.x === 15;
        }));
        // Eckball 2.0: 16:9, freie Spieler mit Rollen, Darstellungen, Gegner, Zonen, Spiegeln, Varianten, Pfeile
        const eck = await page.evaluate(() => { switchTab('eckball'); resetEckballPositions(); const r = { start: curEck().arrows.length };
            setVal('eck-new-color', 'red'); setVal('eck-new-line', 'solid'); setVal('eck-new-shape', '1'); addEckArrow();
            const pth = document.querySelector('#eck-arrow-svg > path');
            r.arrow = / Q /.test(pth.getAttribute('d')) && pth.getAttribute('stroke') === ECK_ARROW_COLORS.red && !pth.getAttribute('stroke-dasharray');
            r.legacy = normEckArrows(LEGACY_DEFAULT_ARROWS).length;
            deleteEckArrow(curEck().arrows[0].id); r.after = curEck().arrows.length;
            setVal('eck-add-role', 'cover'); addEckPlayer();
            r.cover = curEck().players.filter(p => p.role === 'cover').length;
            const name = stammdaten.players[0].name;
            setEckPlayer(curEck().players[0].id, 'name', name);
            r.tokens = document.querySelectorAll('#eckball-players-container .eck-tok').length === curEck().players.length;
            r.legend = $('eck-legend').textContent.includes(formatEckName(name)) && /ABSICHERUNG/.test($('eck-legend').textContent);
            r.styles = ['circle', 'square', 'jersey', 'dot'].map(t => { setEckOpt('token', t); return document.querySelector('#eckball-players-container .eck-tok').classList.contains('eck-tok-' + t); }).every(Boolean);
            setEckOpt('token', 'circle'); setEckOpt('showNames', false); r.noNames = !document.querySelector('.eck-tok-name'); setEckOpt('showNames', true);
            eckOppTemplate('zone'); r.opps = document.querySelectorAll('#eck-opps .eck-opp').length;
            setVal('eck-zone-tpl', 'near'); addEckZone(); r.zone = document.querySelectorAll('#eck-zones .eck-zone').length === 1;
            const z0 = { ...curEck().zones[0] }, x0 = curEck().players[0].x;
            mirrorEck(); r.mirror = curEck().players[0].x === eckR(68 - x0) && curEck().side === 'right' && curEck().zones[0].x === eckR(68 - z0.x - z0.w);
            return r; });
        check('Eckball: ohne Standardpfeile, Pfeil mit Farbe/Linie/Bogen', eck.start === 0 && eck.arrow && eck.legacy === 0 && eck.after === 0, JSON.stringify(eck));
        check('Eckball: freie Spieler mit Rollen (3× Absicherung), Legende, Darstellungen, Namen optional', eck.cover === 3 && eck.tokens && eck.legend && eck.styles && eck.noNames, JSON.stringify(eck));
        check('Eckball: Gegenspieler, Zonen, Seite spiegeln', eck.opps === 9 && eck.zone && eck.mirror, JSON.stringify(eck));
        page.answers.push('Kurz');
        const vars = await page.evaluate(async () => { addEckVariant(); const r = { n: eck2.variants.length, name: curEck().name, active: eck2.active };
            curEck().players.pop(); updateEckball(); selectEckVariant(0); r.sep = eck2.variants[0].players.length === eck2.variants[1].players.length + 1;
            await saveSlotNow(); r.saved = (await localforage.getItem(STORE.slot(currentVersion))).eck2.variants.length;
            eckZoomBy(1); r.zoom = $('capture-eckball').style.transform !== `scale(${Math.min(1, $('eck-stage').clientWidth / 800)})` && $('eck-scaler').style.overflow === 'auto';
            eckZoomBy(-5); toggleEckFull(true); r.full = $('eck-stage').classList.contains('eck-full'); toggleEckFull(false);
            setEckOpt('view', 'half'); r.half = eckView().s < 9; setEckOpt('view', 'box');
            return r; });
        check('Eckball: mehrere Varianten (gespeichert), Zoom, Vollbild, Ausschnitt', vars.n === 2 && vars.name === 'Kurz' && vars.active === 1 && vars.sep && vars.saved === 2 && vars.zoom && vars.full && vars.half, JSON.stringify(vars));
        const pad = await page.evaluate(() => { const p = curEck().players[0], x0 = p.x, y0 = p.y; eckSelect('p:' + p.id);
            const r = { mark: !!document.querySelector('#eckball-players-container .eck-tok.eck-sel') };
            eckNudge(1, 0); eckNudge(1, 0); eckNudge(0, 1); r.fine = [eckR(p.x - x0), eckR(p.y - y0)].join();
            toggleEckStep(); eckNudge(0, 1); toggleEckStep(); r.big = eckR(p.y - y0);
            addEckArrow(); const a = curEck().arrows.at(-1), ax = [a.x1, a.x2]; eckSelect('a:' + a.id); eckNudge(-1, 0); r.arrow = eckR(ax[0] - a.x1) === 0.5 && eckR(ax[1] - a.x2) === 0.5;
            r.mid = !!document.querySelector('.tactics-arrow-handle.mid-handle'); r.opts = $('eck-sel').options.length > curEck().players.length;
            eckDeleteSel(); r.del = !curEck().arrows.some(x => x.id === a.id); return r; });
        check('Eckball: Steuerkreuz verschiebt Auswahl (fein/grob), ganzer Pfeil, Entfernen', pad.mark && pad.fine === '1,0.5' && pad.big === 2.5 && pad.arrow && pad.mid && pad.opts && pad.del, JSON.stringify(pad));
        check('Export Eckball 16:9 = 2400x1350', (await exportSize(page, 'capture-eckball')) === '2400x1350');
        const mig = await page.evaluate(() => { const keep = collectSlotData(), d = JSON.parse(JSON.stringify(keep)); delete d.eck2;
            const [a, b] = stammdaten.players.map(p => p.name);
            Object.assign(d.inputs, { 'eck-player-1': a, 'eck-player-4': b, 'eck-role-4': 'zielspieler' }); d.eckNodes = JSON.parse(JSON.stringify(defaultEckNodes));
            applySlotData(d); updateEckball();
            const r = { n: eck2.variants.length, taker: curEck().players.find(p => p.role === 'taker')?.name === a, target: curEck().players.some(p => p.role === 'target' && p.name === b) };
            applySlotData(keep); updateEckball(); r.back = eck2.variants.length; return r; });
        check('Eckball: alte Stände (feste 11 Plätze) werden übernommen', mig.n === 1 && mig.taker && mig.target && mig.back === 2, JSON.stringify(mig));
        // Startseite: Kacheln
        await page.evaluate(() => switchTab('start'));
        check('Startseite zeigt Vorlagen-Kacheln', (await page.$$eval('#create-grid .create-tile', l => l.length)) >= 10);
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Versionen getrennt (Leeren betrifft nur die aktuelle Version)', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600);
        await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const out = {};
            await switchVersion('v1');
            for (const v of ['v2', 'v3']) await localforage.removeItem(STORE.slot(v));   // Version 2/3 auf diesem Gerät noch nie benutzt
            setVal('cfg-hashtags', '#TestVerein'); setVal('in-frei-title', 'Spiel A'); setVal('in-post-time', '15:00'); updateAllViews(); await saveSlotNow();
            await switchVersion('v2');
            out.v2empty = val('in-frei-title') !== 'Spiel A' && val('in-post-time') !== '15:00';
            out.v2design = val('cfg-hashtags') === '#TestVerein';
            setVal('in-frei-title', 'Spiel B'); updateAllViews(); await saveSlotNow();
            window.confirm = () => true;
            clearTabContent('frei'); await saveSlotNow();
            out.v2cleared = val('in-frei-title') !== 'Spiel B';
            await switchVersion('v1');
            out.v1kept = val('in-frei-title') === 'Spiel A' && val('in-post-time') === '15:00';
            clearTabContent('frei'); await saveSlotNow();
            await switchVersion('v3');
            out.v3empty = val('in-frei-title') !== 'Spiel A';
            await switchVersion('v1');
            out.v1cleared = val('in-frei-title') !== 'Spiel A';
            const st1 = await localforage.getItem(STORE.slot('v1')); out.v1stored = st1?.postTime === '15:00' && st1?.hashtags === '#TestVerein';
            return out; });
        check('Neue (nie benutzte) Version übernimmt keine Inhalte, Design bleibt; Leeren nur in der aktuellen Version', Object.values(r).every(Boolean), JSON.stringify(r));
        // Stand ohne einzelne Werte (älter / anderes Gerät): fehlende Werte → Ausgangszustand, nicht die der vorigen Version
        const miss = await page.evaluate(async () => {
            await switchVersion('v1');
            setVal('in-tor-score', '3 : 2'); setVal('cfg-hashtags', '#Alt'); setVal('in-tf-title', 'ALTER TITEL'); setVal('in-ergebnis-title', 'Alt'); updateAllViews(); await saveSlotNow();
            await localforage.setItem(STORE.slot('v2'), { teamName: 'Zweite', inputs: { 'in-frei-title': 'Nur das' } });
            await switchVersion('v2');
            return { score: val('in-tor-score') === (freshSlot.torScore || ''), tags: val('cfg-hashtags') === '', tf: val('in-tf-title') === (freshSlot.inputs['in-tf-title'] ?? ''), erg: val('in-ergebnis-title') !== 'Alt', own: val('in-frei-title') === 'Nur das' }; });
        check('Versionswechsel: fehlende Werte nehmen den Standard (keine alten Daten der vorigen Version)', Object.values(miss).every(Boolean), JSON.stringify(miss));
        // Design kopieren nimmt die Vereinsfarben mit
        const dc = await page.evaluate(async () => {
            await switchVersion('v1'); setVal('cfg-color-primary', '#ff0000'); setVal('cfg-color-jersey', '#00aa00'); updateAllViews(); await saveSlotNow();
            await switchVersion('v2'); setVal('cfg-color-primary', '#0000ff'); updateAllViews(); await saveSlotNow();
            refreshTabCopySelects(); setVal('tabcopy-from-post', 'v1'); setVal('tabcopy-what-post', 'design'); await copyTabFromVersion('post');
            return { p: val('cfg-color-primary'), j: val('cfg-color-jersey'), title: val('in-frei-title') }; });
        check('Design aus anderer Version übernehmen: inkl. Vereinsfarben, Inhalte bleiben', dc.p === '#ff0000' && dc.j === '#00aa00' && dc.title === 'Nur das', JSON.stringify(dc));
        // 🔄 Aktualisieren lädt die Version neu (z.B. nach Änderung durch den Sync)
        const rf = await page.evaluate(async () => {
            const btns = document.querySelectorAll('.btn-action-group .refresh-btn').length;
            const st = await localforage.getItem(STORE.slot('v2')); st.inputs['in-frei-title'] = 'Vom Kollegen'; await localforage.setItem(STORE.slot('v2'), st);
            await saveSlotNow();   // keine offenen eigenen Eingaben
            await localforage.setItem(STORE.slot('v2'), st);   // z.B. ein zweiter Browser-Tab oder der Sync hat geändert
            const before = val('in-frei-title');
            await refreshPreview(); return { btns, before, after: val('in-frei-title') }; });
        check('🔄 Aktualisieren unter jedem Bild lädt die Vorschau neu', rf.btns >= 20 && rf.after === 'Vom Kollegen', JSON.stringify(rf));
        // Jeder Reiter zeigt nach dem Versionswechsel sofort genau den Stand dieser Version (ohne erst etwas zu ändern)
        const vsw = await page.evaluate(async () => {
            const snap = tab => { const v = $(`view-${tab}`); return v.innerText + '|' + [...v.querySelectorAll('img')].map(i => (i.getAttribute('src') || '').length + (i.hidden ? 'h' : '')).join(','); };
            const set = async (v, txt) => { await switchVersion(v); setVal('in-tf-title', txt); setVal('in-tf-row1', txt + ' Reihe'); setVal('in-frei-title', txt + ' Frei');
                setVal('in-potm-text', txt + ' POTM'); setVal('in-ergebnis-title', txt + ' Erg'); updateTeamfoto(); updateFrei(); updateAllViews(); await saveSlotNow(); };
            const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400);
            stammdaten.teamPhotos = [{ id: 'p1', name: 'Eins', img: c.toDataURL('image/png') }]; refreshTeamPhotoSelect();
            await set('v1', 'EINS'); setVal('in-tf-photo', 'p1'); updateTeamfoto(); await saveSlotNow();
            await set('v2', 'ZWEI'); setVal('in-tf-photo', ''); updateTeamfoto(); await saveSlotNow();
            const bad = [];
            for (const tab of editorTabs) {
                switchTab(tab);
                for (const v of ['v1', 'v2', 'v1']) {
                    await switchVersion(v);
                    const after = snap(tab);
                    updateAllViews();   // so sähe es nach „etwas ändern“ aus
                    if (snap(tab) !== after) bad.push(tab + ':' + v);
                }
            }
            switchTab('teamfoto'); await switchVersion('v1');
            const tf1 = { title: $('out-tf-title-feed').textContent, photo: !$('out-tf-photo-feed').hidden };
            await switchVersion('v2');
            const tf2 = { title: $('out-tf-title-feed').textContent, photo: !$('out-tf-photo-feed').hidden };
            stammdaten.teamPhotos = []; refreshTeamPhotoSelect();
            return { bad, tf1, tf2 }; });
        check('Versionswechsel: jeder Reiter zeigt sofort den richtigen Stand (Mannschaftsfoto, Freie Vorlage …)', !vsw.bad.length && vsw.tf1.title === 'EINS' && vsw.tf1.photo && vsw.tf2.title === 'ZWEI' && !vsw.tf2.photo, JSON.stringify(vsw));
        // Wappen: eigene Form je Reiter, Standard „Freigestellt mit Schatten“ – auch in der Tor-Anzeigetafel und beim Wochenende
        const crest = await page.evaluate(async () => {
            switchTab('tor'); resetTabStyle('tor'); setVal('in-tor-opp-mode', 'logos'); updateTor(); updateTabDesign('tor');
            const cs = sel => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return { r: c.borderTopLeftRadius, bg: c.backgroundColor, f: c.filter }; };
            const def = { board: cs('#view-tor .tor-board .tb-team img'), corner: cs('#view-tor .tor-wappen'), sel: val('in-crest-shape-tor'), photo: val('in-frame-shape-tor') };
            setVal('in-crest-shape-tor', 'circle'); updateTabDesign('tor');
            const circ = cs('#view-tor .tor-board .tb-team img');
            switchTab('wochenende'); resetTabStyle('wochenende'); updateWochenende(); updateTabDesign('wochenende');
            $('out-wk-list-feed').insertAdjacentHTML('beforeend', '<img class="wk-own" id="wk-probe" alt="">');
            const wk = cs('#wk-probe'); $('wk-probe').remove();
            // älterer Stand ohne Wappen-Form: Wappen bleiben so, wie sie waren (Form der Fotos)
            const d = collectSlotData(); d.tabSettings.post.frameShape = 'rounded'; delete d.tabSettings.post.crestShape; applySlotData(d);
            const old = val('in-crest-shape-post');
            const d2 = collectSlotData(); d2.tabSettings.post.frameShape = 'circle'; d2.tabSettings.post.crestShape = 'free'; applySlotData(d2); renderAll();
            switchTab('tor'); resetTabStyle('tor'); updateTabDesign('tor');
            return { def, circ, wk, old }; });
        check('Wappen: Standard „Freigestellt mit Schatten“, auch in der Anzeigetafel; Form einstellbar; alte Stände behalten ihre Form',
            crest.def.sel === 'free' && crest.def.photo === 'circle' && crest.def.board && /^0(px|%)$/.test(crest.def.board.r) && crest.def.board.bg === 'rgba(0, 0, 0, 0)' && /drop-shadow/.test(crest.def.board.f)
            && /drop-shadow/.test(crest.def.corner.f) && crest.circ.r === '50%' && crest.wk && /drop-shadow/.test(crest.wk.f) && crest.old === 'rounded', JSON.stringify(crest));
        // Export: sperrt der Browser das Bild („The operation is insecure“, Safari/Firefox), wird automatisch im sicheren Modus neu gezeichnet
        const safeExp = await page.evaluate(async () => {
            switchTab('post'); updateAllViews();
            const orig = canvasReadable; let calls = 0;
            canvasReadable = c => (calls++ === 0 ? false : orig(c));   // erster Versuch „gesperrt“
            try {
                const c = await renderElementToCanvas($('capture-post-feed'));
                const blob = await new Promise(res => c.toBlob(res, 'image/png'));
                return { size: c.width + 'x' + c.height, blob: !!blob && blob.size > 10000, calls };
            } finally { canvasReadable = orig; }
        });
        check('Export: gesperrtes Bild wird automatisch sicher neu erstellt und lässt sich teilen', safeExp.size === '1200x1500' && safeExp.blob && safeExp.calls === 2, JSON.stringify(safeExp));
        const svgSafe = await page.evaluate(async () => !!(await cleanImageUrl(makeBadgeSvg('FC Test'))) && (await cleanImageUrl(makeBadgeSvg('FC Test'))).startsWith('data:image/png'));
        check('Sicherer Modus: SVG-Bilder werden in PNG umgewandelt', svgSafe);
        // Mannschafts-Schalter in der Kopfzeile (ersetzt „Version 1/2/3“)
        const chip = await page.evaluate(async () => {
            const r = {};
            await switchVersion('v1'); r.n1 = $('team-chip-name').textContent;
            $('team-chip').click(); r.open = !$('team-menu').hidden; r.items = $('team-menu').querySelectorAll('button').length;
            await pickTeam('v2'); await new Promise(x => setTimeout(x, 200));
            r.v = currentVersion; r.n2 = $('team-chip-name').textContent; r.closed = $('team-menu').hidden;
            setVal('cfg-version-name-v2', 'Zweite'); updateVersionNames(); r.renamed = $('team-chip-name').textContent;
            setVal('cfg-version-name-v2', ''); updateVersionNames();
            await switchVersion('v1');
            r.hiddenOld = getComputedStyle(document.querySelector('.team-switch-container')).display === 'none';
            await new Promise(x => setTimeout(x, 700)); await saveSlotNow(); await savePrefs();   // offene Speichervorgänge abschließen
            return r; });
        check('Mannschafts-Schalter oben: zeigt Namen, wechselt, Umbenennen wirkt sofort', chip.n1 === 'Mannschaft 1' && chip.open && chip.items === 4 && chip.v === 'v2' && chip.n2 === 'Mannschaft 2'
            && chip.closed && chip.renamed === 'Zweite' && chip.hiddenOld, JSON.stringify(chip));
        // Zwei Browser-Tabs (PC): Tab B überschreibt beim Wegklicken nicht, was Tab A gespeichert hat, und lädt beim Zurückkommen neu
        const pageB = await page.context().newPage(); pageB.errors = []; pageB.on('pageerror', e => pageB.errors.push(e.message)); pageB.on('dialog', d => d.accept());
        await pageB.goto(BASE); await waitReady(pageB);
        await pageB.evaluate(() => switchVersion('v2'));
        await pageB.waitForTimeout(700);   // Tab B hat seinen Wechsel fertig gespeichert, danach arbeitet nur Tab A
        await page.evaluate(async () => { await switchVersion('v2'); setVal('in-frei-title', 'Aus Tab A'); updateAllViews(); await saveSlotNow(); });
        await pageB.waitForTimeout(300);
        const tabs = await pageB.evaluate(async () => { const r = { flag: otherTabSaved, stale: val('in-frei-title') !== 'Aus Tab A' };
            onAppHidden();                                    // Tab B wird verlassen – ohne eigene Änderungen
            await new Promise(res => setTimeout(res, 200));
            r.notOverwritten = (await localforage.getItem(STORE.slot('v2')))?.inputs?.['in-frei-title'] === 'Aus Tab A';
            onAppVisible(); await new Promise(res => setTimeout(res, 600));   // zurück zu Tab B
            r.reloaded = val('in-frei-title') === 'Aus Tab A';
            return r; });
        check('Zwei Browser-Tabs: kein Überschreiben beim Wegklicken, neu laden beim Zurückkommen', Object.values(tabs).every(Boolean), JSON.stringify(tabs));
        check('Keine JavaScript-Fehler (2. Tab)', pageB.errors.length === 0, pageB.errors.join(' | '));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Vereins-Sync (verschlüsselt, zwei Geräte)', async () => {
        const { default: worker } = await import(require('url').pathToFileURL(path.join(ROOT, 'sync', 'worker.js')).href);
        const { FakeR2 } = require('./fake-r2');
        const env = { BUCKET: new FakeR2(), LICENSE_TEXT: '' };
        // Server allein: Zugang nur für freigeschaltete Advanced-Vereine, fremde Seiten ohne CORS, Aufräumen
        {
            const club = 'a'.repeat(64), basis = 'b'.repeat(64), old = 'c'.repeat(64), sp = '1'.repeat(64), sp2 = '2'.repeat(64), id = 'd'.repeat(64);
            const e = { BUCKET: new FakeR2(), LICENSE_TEXT: `${club} = A = = 2099-12-31 = advanced\n${basis} = B = = 2099-12-31 = basis\n${old} = O = = 2020-01-01\n`, QUOTA_MB: '1', MAX_SPACES: '1' };
            const call = async (method, p, h = club, body, origin = 'https://match-shot.de') => worker.fetch(new Request('https://sync.match-shot.de' + p, { method, body, headers: { 'X-MS-Club': h, Origin: origin } }), e);
            const st = [(await call('GET', `/v1/s/${sp}/ver`, basis)).status, (await call('GET', `/v1/s/${sp}/ver`, old)).status, (await call('GET', `/v1/s/${sp}/ver`, 'f'.repeat(64))).status];
            const evil = (await call('GET', `/v1/s/${sp}/ver`, club, undefined, 'https://evil.example')).headers.get('access-control-allow-origin');
            const q = (await call('PUT', `/v1/s/${sp}/b/${id}`, club, new Uint8Array(1200000))).status;
            await call('PUT', `/v1/s/${sp}/b/${id}`, club, new Uint8Array([1, 2]));
            const ms = (await call('PUT', `/v1/s/${sp2}/b/${id}`, club, new Uint8Array([1]))).status;
            e.BUCKET.store.get(`v1/${club}/${sp}/b/${id}`).uploaded = new Date(Date.now() - 8 * 864e5);
            const cl = await worker.cleanup(e);
            check('Sync-Server: nur Advanced mit gültiger Lizenz, Speichergrenze, Aufräumen', st.join() === '403,403,403' && evil === null && q === 413 && ms === 403 && cl === 1 && e.BUCKET.store.size === 0, JSON.stringify({ st, evil, q, ms, cl }));
        }
        // Erinnerungen (Web-Push): Schlüssel, Anmelden, stündlicher Versand zur richtigen deutschen Uhrzeit
        {
            const club = 'a'.repeat(64), basis = 'b'.repeat(64), old = 'c'.repeat(64);
            const e = { BUCKET: new FakeR2(), LICENSE_TEXT: `${club} = A = = 2099-12-31 = advanced\n${basis} = B = = 2099-12-31 = basis\n${old} = O = = 2020-01-01\n` };
            const call = async (method, p, h, body) => worker.fetch(new Request('https://sync.match-shot.de' + p, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'X-MS-Club': h || '', Origin: 'https://match-shot.de', 'Content-Type': 'application/json' } }), e);
            const k1 = (await (await call('GET', '/v1/push/key')).json()).key, k2 = (await (await call('GET', '/v1/push/key')).json()).key;
            const ep = 'https://fcm.googleapis.com/fcm/send/abc123', ep2 = 'https://web.push.apple.com/QWxsZQ';
            const st = {
                bad: (await call('POST', '/v1/push/subscribe', basis, { sub: { endpoint: 'https://evil.example/x' }, slots: ['ank'] })).status,
                expired: (await call('POST', '/v1/push/subscribe', old, { sub: { endpoint: ep }, slots: ['ank'] })).status,
                ok: (await call('POST', '/v1/push/subscribe', basis, { sub: { endpoint: ep }, slots: ['ank', 'erg', 'quatsch'], days: ['so'] })).status,
                ok2: (await call('POST', '/v1/push/subscribe', club, { sub: { endpoint: ep2 }, slots: ['aufst'], days: ['sa'] })).status
            };
            const subs = [...e.BUCKET.store.keys()].filter(k => k.startsWith('push/subs/'));
            const calls = [], send = async (url, init) => { calls.push({ url, init }); return new Response(null, { status: url === ep2 ? 410 : 201 }); };
            const at = iso => Date.parse(iso);
            const fri = await worker.sendReminders(e, at('2026-12-04T17:02:00Z'), send);          // Freitag 18:02 deutsche Zeit
            const friCalls = calls.splice(0).map(c => c.url);
            const sat = await worker.sendReminders(e, at('2026-12-05T10:02:00Z'), send);          // Samstag 11:02 → nur Gerät 2 (Spieltag Sa), antwortet 410
            const sun18 = await worker.sendReminders(e, at('2026-12-06T17:02:00Z'), send);        // Sonntag 18:02 → Ergebnis für Gerät 1
            const summer = worker.berlinTime(at('2026-07-03T16:02:00Z'));                         // Sommerzeit: 18 Uhr
            const auth = calls[calls.length - 1]?.init.headers.Authorization || '';   // Sonntag → Gerät 1 (fcm)
            // Unterschrift mit dem öffentlichen Schlüssel prüfen
            const m = auth.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
            const ub = x => Buffer.from(x.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
            const pub = await crypto.subtle.importKey('raw', ub(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
            const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, ub(m[3]), Buffer.from(m[1] + '.' + m[2]));
            const jwt = JSON.parse(ub(m[2]).toString());
            const un = (await call('POST', '/v1/push/unsubscribe', basis, { endpoint: ep })).status;
            const left = [...e.BUCKET.store.keys()].filter(k => k.startsWith('push/subs/')).length;
            const o = { k1: k1.length, same: k1 === k2, st, subs: subs.length, fri, friCalls: friCalls.length, sat, sun18, summer, valid, aud: jwt.aud, un, left };
            check('Erinnerungen-Server: Schlüssel, Anmelden (Basis/Advanced), Versand nach deutscher Uhrzeit, gültige Unterschrift, Abmelden',
                k1.length === 87 && o.same && st.bad === 400 && st.expired === 403 && st.ok === 200 && st.ok2 === 200 && subs.length === 2
                && fri.sent === 1 && friCalls[0] === ep && sat.removed === 1 && sat.sent === 0 && sun18.sent === 1 && summer.hour === 18 && summer.day === 5
                && valid && jwt.aud === 'https://fcm.googleapis.com' && un === 200 && left === 0, JSON.stringify(o));
            // Service Worker: Text nach Wochentag/Uhrzeit
            const vm = require('vm'), ctx = { self: { addEventListener() {}, location: { origin: 'https://match-shot.de' } }, caches: {}, URL, Response, fetch: () => null };
            vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), ctx);
            const tabs = [new Date(2026, 11, 4, 18), new Date(2026, 11, 5, 11), new Date(2026, 11, 6, 18), new Date(2026, 11, 7, 18)].map(d => ctx.reminderFor(d).tab);
            check('Erinnerung auf dem Handy öffnet die passende Vorlage (Fr Ankündigung, Spieltag Aufstellung/Ergebnis, Mo Wochenende)', tabs.join() === 'post,story,ergebnis,wochenende', tabs.join());
        }
        const device = async () => {
            const page = await newPage(browser, { viewport: { width: 390, height: 844 } });
            await page.route('https://sync.match-shot.de/**', async route => {
                const r = route.request(), h = { ...r.headers() }; delete h['content-length'];
                const res = await worker.fetch(new Request(r.url(), { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() }), env);
                route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers.entries()), body: Buffer.from(await res.arrayBuffer()) });
            });
            await page.goto(BASE); await page.waitForTimeout(600);
            await enterCode(page, 'TEST-ADV1');
            await page.evaluate(() => { switchTab('start'); $('sect-sync').open = true; });
            return page;
        };
        const pull = async page => {   // „Neueste holen“ mit Vorschau → Übernehmen
            await page.evaluate(() => { window._sp = syncPull(); });
            await page.waitForSelector('#sync-overlay:not([hidden])', { timeout: 15000 });
            const txt = await page.textContent('#sync-dlg-body');
            await page.click('#sync-dlg-ok');
            return { txt, r: await page.evaluate(() => window._sp) };
        };
        const A = await device();
        env.LICENSE_TEXT = `${await A.evaluate(() => hashLicenseCode(club.code))} = Test Advanced FC = = 2099-12-31 = advanced\n`;
        await A.evaluate(async () => { await loadDemoData(false); renderAll(); prefs.versionNames = { v1: 'Erste' }; await savePrefs(); });
        const pw = await A.evaluate(() => syncSuggestPw());
        await A.fill('#sync-name', 'Anna'); await A.fill('#sync-pw', pw); await A.click('#sync-setup-btn');
        await A.waitForTimeout(300);
        const noConsent = await A.evaluate(() => !prefs.sync);
        check('Sync: ohne Häkchen (Einwilligungen, § 12a AGB) kein Einrichten', noConsent && /Häkchen/.test(A.dialogs[A.dialogs.length - 1] || ''), A.dialogs.slice(-1)[0]);
        await A.check('#sync-consent'); await A.click('#sync-setup-btn');
        await A.waitForFunction(() => !!prefs.sync?.key, null, { timeout: 15000 });
        check('Sync: Zustimmung wird mit Zeitpunkt gespeichert', await A.evaluate(() => !!prefs.sync.consentAt && /12a/.test(prefs.sync.consentTerms)));
        const a1 = await A.evaluate(async () => ({ ok: await syncPush(), ver: prefs.sync.lastVer, n: stammdaten.players.length, img: stammdaten.players.find(p => (p.img || '').length > 2000)?.img.length || 0, name: stammdaten.players[0].name }));
        // Auf dem Server liegt nichts Lesbares (weder Namen noch Bilder)
        const blobs = [...env.BUCKET.store.values()];
        const plain = blobs.some(v => Buffer.from(v.data).toString('latin1').includes(a1.name) || Buffer.from(v.data).toString('latin1').includes('data:image'));
        check('Sync: Hochladen (verschlüsselt, Fotos einzeln)', a1.ok === true && !!a1.ver && a1.img > 0 && blobs.length > 3 && !plain, JSON.stringify({ ...a1, blobs: blobs.length, plain }));

        // Gerät B: gleiches Passwort → Stand holen
        const B = await device();
        // Ganze Nachricht aus „Passwort an Kollegen“ eingefügt → nur das Passwort zählt
        const msg = await A.evaluate(p => `Match-Shot Vereins-Sync für ${club.name}\nVereins-Passwort: ${syncFmtPw(p)} \n\n(In Match-Shot: Start → 🔄 Vereins-Sync → Passwort eingeben → „⬇️ Neueste holen“.)`, pw);
        check('Sync: eingefügte Nachricht ergibt dasselbe Passwort', await A.evaluate(([m, p]) => syncNormPw(m) === syncNormPw(p) && syncNormPw(m.replace(/\n/g, '')) === syncNormPw(p) && syncNormPw(p.toLowerCase().replace(/-/g, ' ')) === syncNormPw(p) && syncNormPw('mein-eigenes-langes-passwort') === 'MEINEIGENESLANGESPASSWORT', [msg, pw]));
        await B.fill('#sync-name', 'Ben'); await B.fill('#sync-pw', msg); await B.check('#sync-consent');
        await B.click('#sync-setup-btn');
        await B.waitForSelector('#sync-overlay:not([hidden])', { timeout: 20000 });
        const btxt = await B.textContent('#sync-dlg-body');
        await B.click('#sync-dlg-ok');
        await B.waitForFunction(() => $('sync-overlay').hidden && prefs.sync?.lastVer, null, { timeout: 20000 });
        const b1 = await B.evaluate(async n => ({ n: stammdaten.players.length, img: stammdaten.players.find(p => (p.img || '').length > 2000)?.img.length || 0, vn: prefs.versionNames.v1,
            slot: JSON.stringify(await localforage.getItem(STORE.slot('v1'))).length, same: await syncPull({ quiet: true }) }), a1.name);
        const aslot = await A.evaluate(async () => JSON.stringify(await localforage.getItem(STORE.slot('v1'))).length);
        const fps = [await A.evaluate(async () => syncFp(await syncCrypto())), await B.evaluate(() => $('sync-fp')?.textContent)];
        check('Sync: gleiche Sync-Kennung auf beiden Geräten', /^[0-9A-F]{4}-[0-9A-F]{4}$/.test(fps[0]) && fps[0] === fps[1], JSON.stringify(fps));
        // Alle Knöpfe im Sync-Bereich echt antippen können (kein Fehler im onclick)
        const nBefore = B.dialogs.length;
        await B.click('#sync-body button:has-text("Passwort zeigen")');
        await B.waitForTimeout(300);
        const shown = B.dialogs.slice(nBefore).join(' ');
        const badClick = await B.evaluate(() => [...document.querySelectorAll('#sync-body [onclick], #sync-card [onclick]')].filter(el => { try { new Function(el.getAttribute('onclick')); return false; } catch (e) { return true; } }).length);
        check('Sync: „Passwort zeigen“ antippen zeigt Passwort und Kennung, alle Knöpfe gültig', shown.includes(await A.evaluate(p => syncFmtPw(p), pw)) && shown.includes(fps[0]) && badClick === 0, JSON.stringify({ shown, badClick }));
        B.answers.push(true);
        await B.evaluate(() => syncDiagnose());
        const diag = B.dialogs[B.dialogs.length - 1] || '';
        check('Sync: „Verbindung prüfen“ zeigt Version, Kennung, Server und Stand', /App-Version: \d+\.\d/.test(diag) && diag.includes(fps[0]) && /Server: ✅/.test(diag) && /Stand im Sync: ✅/.test(diag), diag);
        check('Sync: zweites Gerät holt alles (ganze Nachricht eingefügt)', b1.n === a1.n && b1.img === a1.img && b1.vn === 'Erste' && b1.slot === aslot && b1.same === 'same' && /Stand von Anna/.test(btxt), JSON.stringify({ b1, aslot, btxt: btxt.slice(0, 120) }));

        // B ändert → A sieht den Hinweis und holt
        await B.evaluate(async () => { stammdaten.players.push({ name: 'Neu Spieler', group: 'Spieler', img: '' }); await saveStammdaten(); });
        const b2 = await B.evaluate(() => syncPush());
        await A.evaluate(() => syncCheckOnStart()); await A.waitForTimeout(300);
        const card = await A.isVisible('#sync-card');
        const p2 = await pull(A);
        const a2 = await A.evaluate(() => stammdaten.players.some(p => p.name === 'Neu Spieler'));
        check('Sync: Hinweis beim Start, Vorschau zeigt Neues, Übernehmen', b2 && card && /Neu Spieler/.test(p2.txt) && p2.r === true && a2, JSON.stringify({ b2, card, txt: p2.txt.slice(0, 160), a2 }));

        // Gleichzeitig geändert: A und B ändern denselben Spieler; B behält seine Version
        const who = a1.name;
        await A.evaluate(async n => { stammdaten.players.find(p => p.name === n).position = 'Sturm'; await saveStammdaten(); }, who);
        await B.evaluate(async n => { stammdaten.players.find(p => p.name === n).position = 'Abwehr'; await saveStammdaten(); }, who);
        await A.evaluate(() => syncPush());
        await B.evaluate(() => { window._sp = syncPush(); });
        await B.waitForSelector('#sync-overlay:not([hidden])', { timeout: 15000 });
        const ctxt = await B.textContent('#sync-dlg-body');
        await B.check('input[name="sync-conf"][value="local"]'); await B.click('#sync-dlg-ok');
        const bpush = await B.evaluate(() => window._sp);
        const p3 = await pull(A).catch(() => null);
        const a3 = await A.evaluate(n => stammdaten.players.find(p => p.name === n).position, who);
        check('Sync: Konflikt wird angezeigt, eigene Version behalten, danach hochgeladen', /beiden Geräten/.test(ctxt) && bpush === true && a3 === 'Abwehr', JSON.stringify({ ctxt: ctxt.slice(0, 160), bpush, a3, p3: p3?.r }));

        // Löschen wird übertragen, eigene Änderungen gehen dabei nicht verloren
        await A.evaluate(async () => { stammdaten.players = stammdaten.players.filter(p => p.name !== 'Neu Spieler'); await saveStammdaten(); await syncPush(); });
        await B.evaluate(async () => { stammdaten.opponents.push({ name: 'FC Lokal', logo: '' }); await saveStammdaten(); });
        const p4 = await pull(B);
        const b4 = await B.evaluate(() => ({ gone: !stammdaten.players.some(p => p.name === 'Neu Spieler'), mine: stammdaten.opponents.some(o => o.name === 'FC Lokal') }));
        check('Sync: Entfernen wird übernommen, eigene neue Einträge bleiben', /entfernt/.test(p4.txt) && b4.gone && b4.mine, JSON.stringify({ txt: p4.txt.slice(0, 160), b4 }));

        // Dieselbe Version, verschiedene Stellen (A: Ankündigung, B: Aufstellung) → ohne Rückfrage beides behalten
        await A.evaluate(async () => { setVal('in-frei-title', 'Titel von A'); await saveSlotNow(); await syncPush(); });
        await B.evaluate(async () => { setVal('num-player-1', '77'); await saveSlotNow(); window._sp = syncPush(); });
        await B.waitForSelector('#sync-overlay:not([hidden])', { timeout: 15000 });
        const mtxt = await B.textContent('#sync-dlg-body'), mconf = await B.evaluate(() => !!document.querySelector('#sync-dlg-body .sync-conf'));
        await B.click('#sync-dlg-ok'); const mpush = await B.evaluate(() => window._sp);
        const p5 = await pull(A).catch(() => null);
        const mA = await A.evaluate(() => ({ t: val('in-frei-title'), n: val('num-player-1') })), mB = await B.evaluate(() => ({ t: val('in-frei-title'), n: val('num-player-1') }));
        check('Sync: gleiche Version, verschiedene Stellen → ohne Rückfrage zusammengeführt', !mconf && mpush === true && mA.t === 'Titel von A' && mA.n === '77' && mB.t === 'Titel von A' && mB.n === '77' && /Version 1|Erste/.test(mtxt), JSON.stringify({ mconf, mpush, mA, mB, mtxt: mtxt.slice(0, 200), p5: p5?.r }));
        // Auswahl: B gleicht Version 2 nicht ab → B's Version 2 bleibt lokal, die der Kollegen bleibt im Sync
        await B.evaluate(() => { switchTab('start'); $('sect-sync').open = true; });
        await B.uncheck('[data-sync-scope="v2"]');
        const scopeSaved = await B.evaluate(() => prefs.sync.scope?.v2 === false && prefs.sync.scope?.v1 === true);
        const setV2 = (pg, txt) => pg.evaluate(async t => { const s2 = (await localforage.getItem(STORE.slot('v2'))) || { inputs: {} }; s2.inputs = { ...(s2.inputs || {}), 'in-frei-title': t }; await localforage.setItem(STORE.slot('v2'), s2); }, txt);
        const getV2 = pg => pg.evaluate(async () => (await localforage.getItem(STORE.slot('v2')))?.inputs?.['in-frei-title']);
        await setV2(A, 'A-Version2'); await A.evaluate(() => syncPush());
        await setV2(B, 'B-Version2');
        const bp = await B.evaluate(() => syncPull({ quiet: true }));
        const afterPullB = await getV2(B);
        await B.evaluate(async () => { setVal('in-frei-title', 'Titel von B'); await saveSlotNow(); await syncPush(); });
        const remoteV2 = await B.evaluate(async () => { const st = await syncCrypto(); const r = await syncFetchRemote(st); return { v2: r.entities['slot.v2:inputs#in-frei-title'], v1: r.entities['slot.v1:inputs#in-frei-title'], legacy: !!r.wholeHash.v1 }; });
        check('Sync: Auswahl „Version 2 nicht abgleichen“ – bleibt lokal, Stand der Kollegen bleibt im Sync', scopeSaved && afterPullB === 'B-Version2' && remoteV2.v2 === 'A-Version2' && remoteV2.v1 === 'Titel von B' && remoteV2.legacy, JSON.stringify({ scopeSaved, bp, afterPullB, remoteV2 }));
        await B.check('[data-sync-scope="v2"]');
        // Ältere Stände (Version als Ganzes) werden gelesen; Zerlegen + Zusammensetzen ergibt dieselbe Version
        const legacy = await B.evaluate(async () => { const slot = await localforage.getItem(STORE.slot('v1'));
            const back = syncJoinSlot('v1', syncSplitSlot('v1', slot, {}));
            const n = syncNormalizeRemote({ 'slot.v1': { inputs: { a: '1' }, positions: {}, x: 2 }, vn: {} });
            return { same: JSON.stringify(back) === JSON.stringify(slot), n: n['slot.v1:inputs#a'] === '1' && n['slot.v1:x'] === 2 && n['slot.v1:positions'] === 1 && !('slot.v1' in n) }; });
        check('Sync: ältere Stände lesbar, Version zerlegen/zusammensetzen verlustfrei', legacy.same && legacy.n, JSON.stringify(legacy));

        // Falsches Passwort: anderer (leerer) Bereich, keine Daten
        const wrong = await B.evaluate(async () => { const keep = prefs.sync; prefs.sync = { ...keep, key: await syncDeriveKey('FALSCHES-PASSWORT-1', club.code) }; syncState = null;
            const r = await syncPull({ quiet: true }); prefs.sync = keep; syncState = null; return r; });
        // Trennen
        B.answers.push(true);
        await B.evaluate(() => syncDisconnect());
        const disc = await B.evaluate(() => !prefs.sync && !!document.querySelector('#sync-setup-btn'));
        check('Sync: falsches Passwort sieht nichts, Trennen', wrong === 'empty' && disc, JSON.stringify({ wrong, disc }));
        // Basis-Paket: kein Sync
        const C = await newPage(browser); await C.goto(BASE); await C.waitForTimeout(600); await enterCode(C, 'TEST-BAS1');
        // Kopfleiste: Wappen statt Name (ohne Wappen der Name)
        const hdr = await C.evaluate(async () => { const r = { name: $('brand-club-name').textContent, crest: $('brand-crest').hidden };
            club.logo = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#c00"/></svg>');
            applyClubBranding(); await new Promise(res => setTimeout(res, 200));
            r.withCrest = !$('brand-crest').hidden && $('brand-club-name').textContent === '' && $('brand-crest').naturalWidth > 0 && $('brand-club').title === club.name;
            delete club.logo; applyClubBranding(); r.back = $('brand-crest').hidden && $('brand-club-name').textContent === club.name; return r; });
        check('Kopfleiste zeigt das Vereinswappen statt des Namens', hdr.name === 'Test Basis SV' && hdr.crest && hdr.withCrest && hdr.back, JSON.stringify(hdr));
        check('Sync: nicht im Basis-Paket', await C.evaluate(() => !syncAvailable() && getComputedStyle($('sect-sync')).display === 'none'));
        check('Sync: keine JavaScript-Fehler', [A, B, C].every(p => !p.errors.length), [A, B, C].map(p => p.errors.join(' | ')).join(' # '));
        for (const p of [A, B, C]) await p.context().close();
    });

    await section('Service Worker: rechtliche Seiten (Cloudflare-Weiterleitung) und App-Update', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600);
        await page.click('#license-demo'); await waitReady(page);
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload(); await page.waitForTimeout(800);
        const ctrl = await page.evaluate(() => !!navigator.serviceWorker.controller);
        const res = [];
        for (const f of ['impressum.html', 'datenschutz.html', 'agb.html']) {
            const p2 = await page.context().newPage();
            let ok = false, title = '';
            try { const r = await p2.goto(BASE.replace('index.html', f)); title = await p2.title(); ok = !!r && r.ok() && /Impressum|Datenschutz|Geschäftsbedingungen|AGB/i.test(title); }
            catch (e) { title = e.message.split('\n')[0]; }
            res.push({ f, ok, title }); await p2.close();
        }
        // Offline: Seiten kommen aus dem Zwischenspeicher – auch dort darf keine umgeleitete Antwort liegen
        const cached = await page.evaluate(async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); for (const f of ['impressum.html', 'datenschutz.html', 'agb.html']) { const r = await c.match(f, { ignoreSearch: true }); out.push(f + ':' + (r ? (r.redirected ? 'umgeleitet' : r.status) : 'fehlt')); } } return out; });
        await page.context().setOffline(true);
        const p3 = await page.context().newPage();
        let off = '';
        try { await p3.goto(BASE.replace('index.html', 'impressum.html')); off = await p3.title(); } catch (e) { off = e.message.split('\n')[0]; }
        await page.context().setOffline(false);
        // Neue App-Version: Hinweis erscheint (beim Zurückholen aus dem Hintergrund), Tippen lädt neu
        const noBar = await page.evaluate(() => $('update-bar').hidden);
        SW_SUFFIX = '\n// neue Version ' + Date.now();
        await page.evaluate(() => checkForAppUpdate(true));
        const shown = await page.waitForSelector('#update-bar:not([hidden])', { timeout: 15000 }).then(() => true).catch(() => false);
        await Promise.all([page.waitForEvent('load', { timeout: 15000 }).catch(() => null), page.click('#update-bar .update-go')]);
        await page.waitForTimeout(800);
        const after = await page.evaluate(() => typeof appReady !== 'undefined' && $('update-bar').hidden);
        SW_SUFFIX = '';
        check('Neue App-Version: Hinweis „Jetzt aktualisieren“ erscheint und lädt neu', noBar && shown && after, JSON.stringify({ noBar, shown, after }));
        check('Impressum, Datenschutz & AGB öffnen sich auch mit Service Worker (online und offline)', ctrl && res.every(r => r.ok) && /Impressum/.test(off) && cached.every(c => /:200$/.test(c)), JSON.stringify({ ctrl, res, off, cached }));
        await page.context().close();
    });

    await section('Neuer Look: hell und dunkel nach Geräte-Einstellung', async () => {
        for (const scheme of ['light', 'dark']) {
            const page = await newPage(browser, { colorScheme: scheme });
            await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
            const r = await page.evaluate(() => {
                const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
                switchTab('post');
                const body = lum(getComputedStyle(document.body).backgroundColor);
                const sect = document.querySelector('#view-post') ? lum(getComputedStyle(document.querySelector('.sidebar .sect')).backgroundColor) : 0;
                const label = lum(getComputedStyle(document.querySelector('.sidebar label')).color);
                return { body, sect, label, contrast: Math.abs(sect - label) };
            });
            const ok = scheme === 'dark' ? r.body < 0.2 && r.sect < 0.25 && r.label > 0.7 : r.body > 0.85 && r.sect > 0.9 && r.label < 0.2;
            check(`Oberfläche ${scheme === 'dark' ? 'dunkel' : 'hell'} und gut lesbar`, ok && r.contrast > 0.6, JSON.stringify(r));
            check(`Keine JavaScript-Fehler (${scheme})`, page.errors.length === 0, page.errors.join(' | '));
            await page.context().close();
        }
    });

    await section('Bearbeiten mit Live-Vorschau (Handy)', async () => {
        const page = await newPage(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {};
            await loadDemoData(false); switchTab('post'); await new Promise(x => setTimeout(x, 300));
            const area = document.querySelector('.preview-area').getBoundingClientRect(), side = document.querySelector('.sidebar').getBoundingClientRect();
            o.split = document.body.classList.contains('split') && area.height > 200 && side.top >= area.bottom - 2;
            const tpl = $('capture-post-feed').getBoundingClientRect();
            o.fits = tpl.height > 150 && tpl.bottom <= area.bottom + 1 && tpl.width <= 390;
            setSplitFmt('story'); o.story = $('capture-post-story').getBoundingClientRect().height > 150 && !$('capture-post-feed').closest('.preview-wrapper').classList.contains('split-on');
            setSplitFmt('feed');
            // Live: Eingabe ändert die Vorschau sofort
            $('seg-in-post-venue').querySelector('[data-v="auswaerts"]').click(); await new Promise(x => setTimeout(x, 100));
            o.venue = val('in-post-venue') === 'auswaerts' && $('seg-in-post-venue').querySelector('[data-v="auswaerts"]').classList.contains('on');
            const chip = $('chips-in-post-opponent-select').querySelectorAll('.opp-chip')[1];
            chip.click(); await new Promise(x => setTimeout(x, 100));
            o.opp = val('in-post-opponent-select') === chip.dataset.v && $('chips-in-post-opponent-select').querySelector('.opp-chip').dataset.v === chip.dataset.v;
            o.recent = JSON.parse(localStorage.getItem('matchshot-recent-opp') || '[]')[0] === chip.dataset.v;
            // Teilen-Fenster: Beitrag, Story, Videos, Text
            const calls = []; const orig = shareImage; shareImage = (id) => calls.push(id);
            openShareSheet(); o.sheet = !$('share-sheet').hidden && $('share-card').querySelectorAll('.share-opt').length >= 2 && !!$('share-card').querySelector('.sr-copy');
            o.both = !!$('share-card').querySelector('.share-opt.both');
            $('share-card').querySelector('.share-opt:not(.both)').click(); o.shared = calls[0] === 'capture-post-feed' && $('share-sheet').hidden;
            shareImage = orig;
            // Großansicht und zurück
            toggleMobileView(); o.big = document.body.classList.contains('show-preview') && !document.querySelector('.preview-wrapper.split-on');
            toggleMobileView(); o.back = !!document.querySelector('.preview-wrapper.split-on');
            switchTab('start'); o.startNoSplit = !document.body.classList.contains('split');
            return o; });
        check('Handy: Vorschau oben immer sichtbar, Eingaben darunter, Beitrag/Story umschaltbar', r.split && r.fits && r.story, JSON.stringify(r));
        check('Heim/Auswärts als Knöpfe, Gegner als Wappen (zuletzt genutzte zuerst)', r.venue && r.opp && r.recent, JSON.stringify(r));
        check('Teilen-Fenster mit Beitrag, Story, Video und Text; Großansicht hin und zurück', r.sheet && r.both && r.shared && r.big && r.back && r.startNoSplit, JSON.stringify(r));
        // Trennlinie: ziehen ändert die Größe (gemerkt), Knopf blendet die Vorschau aus und ein
        await page.evaluate(() => switchTab('post')); await page.waitForTimeout(300);
        const hb = await page.locator('#split-handle').boundingBox();
        const h0 = await page.evaluate(() => document.querySelector('.preview-area').getBoundingClientRect().height);
        await page.mouse.move(hb.x + 40, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(hb.x + 40, hb.y + 120, { steps: 6 }); await page.mouse.up();
        await page.waitForTimeout(200);
        const sz = await page.evaluate(() => {
            const o = { h1: document.querySelector('.preview-area').getBoundingClientRect().height, saved: JSON.parse(localStorage.getItem('matchshot-split') || '{}').h };
            const tpl = $('capture-post-feed').getBoundingClientRect(), area = document.querySelector('.preview-area').getBoundingClientRect();
            o.fits = tpl.bottom <= area.bottom + 1;
            document.querySelector('#split-handle .sh-toggle').click();
            o.hidden = getComputedStyle(document.querySelector('.preview-area')).display === 'none' && document.querySelector('.sidebar').getBoundingClientRect().top < 120;
            document.querySelector('#split-handle .sh-toggle').click();
            o.shown = document.querySelector('.preview-area').getBoundingClientRect().height > 100;
            return o; });
        // Bereiche als Reiter: nur der gewählte Bereich ist sichtbar, Sprung von der Vorschau wählt den passenden Bereich
        const sec = await page.evaluate(() => {
            const vis = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; };
            const o = { bar: document.querySelectorAll('#sec-tabs-post button').length };
            setSec('post', 'content'); o.c = vis('#editor-post > .sec-content') && !vis('#editor-post > .sec-design') && !vis('#editor-post > .sec-caption');
            document.querySelector('#sec-tabs-post [data-sec="design"]').click(); o.d = vis('#editor-post > .sec-design') && !vis('#editor-post > .sec-content');
            document.querySelector('#sec-tabs-post [data-sec="caption"]').click(); o.t = vis('#cap-text-post');
            setSec('post', 'content'); jumpToRole('post', 'primary'); o.jump = $('editor-post').dataset.sec === 'design';
            setSec('post', 'content');
            return o; });
        check('Menü: Inhalt · Aussehen · Text · Mehr als Reiter, Sprung zur Einstellung wählt den Bereich', sec.bar === 5 && sec.c && sec.d && sec.t && sec.jump, JSON.stringify(sec));
        const swipe = await page.evaluate(() => {
            setSplitFmt('feed');
            const area = document.querySelector('.preview-area'), r = area.getBoundingClientRect();
            const mk = (type, x) => { const tch = new Touch({ identifier: 1, target: area, clientX: x, clientY: r.top + 60 }); area.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : [tch], changedTouches: [tch] })); };
            mk('touchstart', r.left + 300); mk('touchend', r.left + 120);
            const toStory = !!document.querySelector('#capture-post-story').closest('.preview-wrapper.split-on');
            mk('touchstart', r.left + 100); mk('touchend', r.left + 300);
            const toFeed = !!document.querySelector('#capture-post-feed').closest('.preview-wrapper.split-on');
            return { toStory, toFeed, big: document.body.classList.contains('show-preview') }; });
        check('Mini-Vorschau: wischen wechselt Beitrag/Story (öffnet nicht die Großansicht)', swipe.toStory && swipe.toFeed && !swipe.big, JSON.stringify(swipe));
        check('Trennlinie: Vorschau größer ziehen (gemerkt), aus- und einblenden', sz.h1 > h0 + 80 && Math.abs(sz.saved - sz.h1) < 2 && sz.fits && sz.hidden && sz.shown, JSON.stringify({ h0, ...sz }));
        // Ganz nach unten ziehen: Linie und Menü bleiben erreichbar; alter, zu großer Wert wird repariert; Doppeltipp = Standard
        const hb2 = await page.locator('#split-handle').boundingBox();
        await page.mouse.move(hb2.x + 40, hb2.y + hb2.height / 2); await page.mouse.down(); await page.mouse.move(hb2.x + 40, 1200, { steps: 8 }); await page.mouse.up();
        await page.waitForTimeout(200);
        const reach = () => page.evaluate(() => {
            const hd = $('split-handle').getBoundingClientRect(), side = document.querySelector('.sidebar').getBoundingClientRect(), tabs = $('tab-bar').getBoundingClientRect();
            return { handleOk: hd.bottom <= tabs.top + 1 && hd.height >= 20, sideH: Math.round(Math.min(side.bottom, tabs.top) - side.top) }; });
        const down = await reach();
        await page.evaluate(() => { localStorage.setItem('matchshot-split', JSON.stringify({ h: 2000 })); applySplitPrefs(); updateSplit(); });
        const stale = await reach();
        const hb3 = await page.locator('#split-handle').boundingBox();
        await page.mouse.click(hb3.x + 40, hb3.y + hb3.height / 2); await page.mouse.click(hb3.x + 40, hb3.y + hb3.height / 2);
        await page.waitForTimeout(200);
        const reset = await page.evaluate(() => !JSON.parse(localStorage.getItem('matchshot-split') || '{}').h && !document.body.style.getPropertyValue('--split-h'));
        check('Trennlinie: ganz nach unten gezogen bleibt sie greifbar, Menü sichtbar; Doppeltipp setzt zurück',
            down.handleOk && down.sideH >= 120 && stale.handleOk && stale.sideH >= 120 && reset, JSON.stringify({ down, stale, reset }));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Beitrag im Querformat 16:9', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {};
            await loadDemoData(false); switchTab('teamfoto');
            setVal('in-feed-fmt-teamfoto', '169'); applyFeedFormatClasses(); updateAllViews(); await new Promise(x => setTimeout(x, 300));
            const tf = $('capture-teamfoto-feed'), post = $('capture-post-feed');
            o.size = tf.offsetWidth === 711 && tf.offsetHeight === 400 && tf.classList.contains('fmt-169');
            o.others = post.classList.contains('fmt-45') && !post.classList.contains('fmt-169');
            const ct = tf.querySelector(':scope > .tpl-content');
            o.center = /translate\(155\.5px/.test(ct.style.transform) && ct.offsetWidth === 400;
            o.label = /16:9/.test(tf.parentElement.querySelector('.preview-label-tag').textContent);
            const c = await renderElementToCanvas(tf); o.export = c.width === 2133 && c.height === 1200;
            o.saved = collectSlotData().tabSettings.teamfoto.feedFmt === '169';
            const d = collectSlotData(); delete d.tabSettings.teamfoto.feedFmt; applySlotData(d); renderAll();
            o.old = val('in-feed-fmt-teamfoto') === '' && !tf.classList.contains('fmt-169');
            setVal('cfg-feed-format', '169'); applyFeedFormat(); o.global = post.classList.contains('fmt-169') && collectSlotData().feedFormat === '169';
            setVal('cfg-feed-format', '45'); applyFeedFormat();
            return o; });
        check('Beitrag 16:9: je Vorlage oder überall, Inhalt mittig, Export 2133 × 1200, gespeichert, alte Stände unverändert', Object.values(r).every(Boolean), JSON.stringify(r));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Freistellen: Rand säubern', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {};
            // Freigestelltes Bild: roter Kreis (Person) mit weißem, halbdurchsichtigem Saum außen
            const mk = () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d');
                x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.arc(150, 150, 104, 0, 7); x.fill();
                x.globalCompositeOperation = 'source-atop'; x.globalCompositeOperation = 'source-over';
                x.fillStyle = '#b01818'; x.beginPath(); x.arc(150, 150, 100, 0, 7); x.fill(); return c; };
            const px = (c, xx, yy) => [...c.getContext('2d').getImageData(xx, yy, 1, 1).data];
            o.def = cutCleanLevel() === 2 && $('cfg-cut-clean')?.value === '2' && !!document.querySelector('button[onclick="cleanAllCutouts()"]');
            const c0 = cleanCutCanvas(mk(), 0), rim0 = px(c0, 150 + 102, 150);
            o.off = rim0[0] > 200 && rim0[1] > 200 && rim0[3] > 150;   // Stufe 0: weißer Saum bleibt
            const c2 = cleanCutCanvas(mk(), 2), rim2 = px(c2, 150 + 102, 150), core = px(c2, 150, 150), edge = px(c2, 150 + 98, 150);
            o.rim = rim2[3] < 40 || (rim2[1] < 120 && rim2[2] < 120);   // Saum weg oder rot eingefärbt
            o.edge = edge[1] < 120 && edge[2] < 120;                      // Kante rötlich statt weiß
            o.core = core[0] > 150 && core[1] < 60 && core[3] === 255;   // Inneres unverändert
            setCutCleanLevel(3); o.saved = prefs.cutClean === 3; setCutCleanLevel(2);
            const url = c2.toDataURL('image/png'); o.dataUrl = /^data:image\/(png|webp)/.test(await cleanCutDataUrl(mk().toDataURL('image/png'), 2));
            return o; });
        check('Freistellen: Rand säubern entfernt hellen Saum, Inneres bleibt, Stufe einstellbar (Standard Mittel)', r.def && r.off && r.rim && r.edge && r.core && r.saved && r.dataUrl, JSON.stringify(r));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Sponsoren-Tafel', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {};
            await loadDemoData(false);
            const mk = n => { const c = document.createElement('canvas'); c.width = 300; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#0a58a5'; x.fillRect(0, 0, 300, 160); return c.toDataURL('image/png'); };
            stammdaten.sponsors = Array.from({ length: 20 }, (_, i) => ({ name: 'Sponsor ' + (i + 1), img: i === 7 ? null : mk(i), tier: i < 2 ? 'gold' : i < 5 ? 'silber' : i === 19 ? 'none' : undefined }));
            switchTab('sponsor'); o.single = sponMode() === 'single' && !$('view-sponsor').classList.contains('spon-tafel-mode');
            setSponMode('tafel'); updateAllViews(); await new Promise(x => setTimeout(x, 300));
            const f = $('out-spt-feed'), tiers = [...f.querySelectorAll('.spt-hd span')].map(e => e.textContent);
            o.tiers = tiers.join('|') === 'GOLD-PARTNER|SILBER-PARTNER|BRONZE-PARTNER';
            o.count = f.querySelectorAll('.spt-card').length === 19 && $('out-spt').querySelectorAll('.spt-card').length === 19;   // „Nicht zeigen“ fehlt, ohne Stufe = Bronze
            o.text = !!f.querySelector('.spt-txt') && /Sponsor 8/.test(f.querySelector('.spt-txt').textContent);
            o.title = $('out-spon-title-feed').textContent === 'UNSERE SPONSOREN' && getComputedStyle(document.querySelector('#capture-sponsor-feed .spon-card').closest('.draggable-img')).display === 'none';
            const card = $('capture-sponsor-feed').getBoundingClientRect(), last = f.lastElementChild.getBoundingClientRect(), sc = card.height / $('capture-sponsor-feed').offsetHeight;
            o.fits = last.bottom <= card.bottom + 1 && last.height > 5;
            const st = $('capture-sponsor').getBoundingClientRect(), sl = $('out-spt').lastElementChild.getBoundingClientRect();
            o.fitsStory = sl.bottom <= st.bottom + 1;
            o.rows = [...f.querySelectorAll('.spt-grid')].map(g => new Set([...g.children].map(c => Math.round(c.getBoundingClientRect().top))).size).join(',') === '1,1,3';
            o.list = document.querySelectorAll('#spt-list .spt-row').length === 20;
            const sel = document.querySelector('#spt-list .spt-row[data-name="Sponsor 6"] select'); sel.value = 'gold'; sel.dispatchEvent(new Event('change', { bubbles: true }));
            o.tierSet = findSponsor('Sponsor 6').tier === 'gold' && $('out-spt-feed').querySelector('.spt-grid').children.length === 3;
            setVal('lbl-sponsor-tierGold', 'PREMIUM'); document.getElementById('lbl-sponsor-tierGold')?.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(x => setTimeout(x, 150));
            o.label = /PREMIUM/.test($('out-spt-feed').querySelector('.spt-hd').textContent);
            o.cap = /Sponsor 1 · Sponsor 2/.test(buildCaption('sponsor'));
            o.saved = collectSlotData().inputs['in-spon-mode'] === 'tafel';
            o.export = (await renderElementToCanvas($('capture-sponsor-feed'))).width === 1200;
            const d = collectSlotData(); delete d.inputs['in-spon-mode']; applySlotData(d); updateSponsorPost();
            o.old = sponMode() === 'single' && !$('view-sponsor').classList.contains('spon-tafel-mode');
            return o; });
        check('Sponsoren-Tafel: Stufen Gold/Silber/Bronze, „Nicht zeigen“, passt in Beitrag und Story, Export', r.tiers && r.count && r.text && r.title && r.fits && r.fitsStory && r.rows && r.export, JSON.stringify(r));
        check('Sponsoren-Tafel: Stufe je Sponsor wählbar, Stufen-Namen änderbar, Beitragstext, gespeichert, alte Stände = einzelner Sponsor', r.list && r.tierSet && r.label && r.cap && r.saved && r.old && r.single, JSON.stringify(r));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Neuzugang: Name und Position bündig (links/rechts)', async () => {
        const page = await newPage(browser);
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            await loadDemoData(false); switchTab('neuzugang');
            setVal('in-new-mode', 'vorstellung'); onNewModeChange?.(); setVal('in-new-player', (stammdaten.players.find(x => x.position) || stammdaten.players[0]).name); updateNeuzugang();
            const o = {};
            for (const box of ['', 'none']) for (const ta of ['left', 'right']) {
                setVal('in-box-mode-neuzugang', box); setVal('in-text-align-neuzugang', ta); updateTabDesign('neuzugang'); updateAllViews(); await new Promise(x => setTimeout(x, 150));
                const n = $('out-new-name-feed'), chips = [...document.querySelectorAll('#out-new-chips-feed .transfer-chip')], c = ta === 'left' ? chips[0] : chips[chips.length - 1];
                const nr = n.getBoundingClientRect(), cr = c.getBoundingClientRect(), pad = (e, s) => parseFloat(getComputedStyle(e)['padding' + s]);
                o[(box || 'box') + '-' + ta] = ta === 'left' ? Math.abs((nr.left + pad(n, 'Left')) - (cr.left + pad(c, 'Left'))) < 1.5 && Math.abs(nr.left - cr.left) < 1.5
                    : Math.abs((nr.right - pad(n, 'Right')) - (cr.right - pad(c, 'Right'))) < 1.5 && Math.abs(nr.right - cr.right) < 1.5;
            }
            setVal('in-text-align-neuzugang', 'center'); setVal('in-box-mode-neuzugang', ''); updateTabDesign('neuzugang'); updateAllViews();
            o.center = getComputedStyle(document.querySelector('#out-new-chips-feed .transfer-chip')).paddingLeft === '10px';
            return o; });
        check('Neuzugang: Position und Nummer stehen links- und rechtsbündig genau unter dem Namen (mit und ohne Kästen)', Object.values(r).every(Boolean), JSON.stringify(r));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Startseite und PC-Ansicht (Schritt 3)', async () => {
        const page = await newPage(browser, { viewport: { width: 1440, height: 900 } });
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {};
            await loadDemoData(false);
            season.length = 0;
            for (let i = 1; i <= KAL_MAX; i++) setVal(`kal-date-${i}`, '');
            switchTab('start'); await new Promise(x => setTimeout(x, 200));
            o.empty = $('home-next').classList.contains('empty');
            const opp = stammdaten.opponents[1].name;
            const d = new Date(Date.now() + 3 * 86400000), iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            setVal('kal-date-1', iso); setVal('kal-opp-1', opp); setVal('kal-time-1', '15:30'); setVal('kal-venue-1', 'auswaerts');
            setVal('in-post-opponent-select', '');
            switchTab('start'); await new Promise(x => setTimeout(x, 300));
            o.next = !$('home-next').classList.contains('empty') && $('home-next').textContent.includes(opp) && $('home-next').textContent.includes('15:30');
            homeNextAnnounce(); await new Promise(x => setTimeout(x, 200));
            o.applied = activeTab === 'post' && val('in-post-opponent-select') === opp && val('in-post-venue') === 'auswaerts';
            switchTab('tor'); switchTab('start'); await new Promise(x => setTimeout(x, 300));
            o.recent = [...$('home-recent').querySelectorAll('button')].map(b => b.textContent).join('|');
            const thumbs = [...document.querySelectorAll('#create-grid .ct-thumb')];
            o.thumbs = thumbs.filter(x => x.shadowRoot?.querySelector('.post-template, .story-template')).length;
            o.noDupIds = document.querySelectorAll('[id="capture-post-feed"]').length === 1;
            o.setup = $('home-setup').textContent;
            o.report = problemReportUrl();
            o.reportBtn = !!$('report-btn');
            // PC: Vorlagen links, Eingaben Mitte, Beitrag und Story nebeneinander
            switchTab('post'); await new Promise(x => setTimeout(x, 300));
            const bar = document.querySelector('.bottom-bar').getBoundingClientRect(), side = document.querySelector('.sidebar').getBoundingClientRect();
            const f = $('capture-post-feed').getBoundingClientRect(), s = $('capture-post-story').getBoundingClientRect();
            o.desk = bar.left === 0 && bar.width > 150 && bar.height > 600 && side.left >= bar.right - 1 && Math.abs(f.top - s.top) < 2 && s.left > f.right;
            return o; });
        check('Start: „Nächstes Spiel“ aus dem Kalender, ein Tipp füllt die Ankündigung', r.empty && r.next && r.applied, JSON.stringify(r));
        check('Start: zuletzt bearbeitet, Vorlagen mit echter Mini-Vorschau (ohne doppelte IDs)', /Tor/.test(r.recent) && r.thumbs >= 10 && r.noDupIds, JSON.stringify(r));
        check('Start: „Problem melden“ öffnet E-Mail mit Version und Gerät', r.reportBtn && r.report.startsWith('mailto:info@match-shot.de') && r.report.includes(encodeURIComponent('Version: ')), r.report.slice(0, 120));
        check('PC: Vorlagen links, Eingaben in der Mitte, Beitrag und Story nebeneinander', r.desk, JSON.stringify(r));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Komfort-Funktionen (27.5)', async () => {
        const page = await newPage(browser, { viewport: { width: 1280, height: 900 } });
        await page.goto(BASE); await page.waitForTimeout(600); await enterCode(page, 'TEST-ADV1');
        const r = await page.evaluate(async () => {
            const o = {}, wait = ms => new Promise(x => setTimeout(x, ms));
            await loadDemoData(false); renderAll();
            // 1 · Spielminute aus der Anstoßzeit
            const now = new Date(), k = new Date(now.getTime() - 30 * 60000);
            setVal('in-post-time', `${pad(k.getHours())}:${pad(k.getMinutes())} Uhr`); setVal('in-post-date', `Samstag, ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`);
            o.min = liveMinute(); switchTab('tor'); await wait(100); o.minBtn = !$('tor-min-now').hidden;
            useLiveMinute(); o.minSet = val('in-tor-minute') === `${o.min}. Min`;
            const k2 = new Date(now.getTime() - 75 * 60000); setVal('in-post-time', `${pad(k2.getHours())}:${pad(k2.getMinutes())}`); o.min2 = liveMinute();
            setVal('in-post-date', 'Samstag, 01.01.'); o.noMin = liveMinute() === null;
            // 2 · +1 (Heim: links; Auswärts: rechts)
            setVal('in-post-venue', 'heim'); captionDirty.tor = false; setScoreZero(); bumpScore(true); bumpScore(true); bumpScore(false); o.home = val('in-tor-score'); o.capScore = $('cap-text-tor').value.includes('2 : 1');
            setVal('in-post-venue', 'auswaerts'); setScoreZero(); bumpScore(true); o.away = val('in-tor-score'); setVal('in-post-venue', 'heim');
            // 3 · Aufstellung zuerst
            switchTab('story'); await wait(100);
            const st = [...document.querySelectorAll('#starter-controls select.lineup-select')].map(s => s.value).filter(v => v && v !== 'Keiner');
            switchTab('tor'); await wait(100);
            const grp = $('in-tor-player').querySelector('optgroup');
            o.lineupFirst = !!grp && /Aufstellung/.test(grp.label) && grp.querySelectorAll('option').length === new Set(st).size + [...document.querySelectorAll('#bench-controls select.lineup-select')].filter(s => s.value && s.value !== 'Keiner' && !st.includes(s.value)).length;
            o.noDup = [...$('in-tor-player').options].filter(x => x.value === st[0]).length === 1;
            // 7 · Dateiname
            setVal('in-post-opponent-select', stammdaten.opponents[0].name);
            o.file = smartFileName($('capture-post-feed'));
            o.fileStory = smartFileName($('capture-post-story'));
            // 4 + 5 · Fortschritt und nächster Schritt
            const d = new Date(Date.now() + 2 * 86400000); setVal('kal-date-1', `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`); setVal('kal-opp-1', stammdaten.opponents[0].name);
            localStorage.removeItem('matchshot-progress');
            afterShared('post'); o.next = !$('action-bar').hidden && $('ab-go').textContent.includes('Kader');
            $('ab-go').click(); o.went = activeTab === 'kader';
            switchTab('start'); await wait(200); o.prog = $('home-next').querySelector('.hn-prog .done')?.textContent || '';
            // 9 · Aufstellung merken und laden
            switchTab('story'); await wait(100);
            localStorage.removeItem(lineupKey());
            const before = val('player-1'); saveLineup(true);
            setVal('player-1', 'Keiner'); buildFormation(); loadLineup(0); await wait(50);
            o.lineup = val('player-1') === before && lsGet(lineupKey(), []).length === 1 && !!$('lineup-hist-sel');
            // 10 · Einstellung suchen
            switchTab('post'); toggleSettingSearch('post'); runSettingSearch('post', 'Schrift'); o.hits = (window._setHits || []).length;
            gotoSettingHit('post', 0); o.found = $('editor-post').dataset.sec === 'design';
            // 11 · Meistgenutzte zuerst
            for (let i = 0; i < 5; i++) countTabUse('frei');
            setSortByUse(true); o.sorted = [...document.querySelectorAll('#tab-bar .tab-btn')].map(b => b.dataset.tab).slice(0, 3).join(',');
            setSortByUse(false); o.unsorted = [...document.querySelectorAll('#tab-bar .tab-btn')].map(b => b.dataset.tab)[2];
            // 13 · Speicher-Anzeige
            scheduleSave(); o.busy = $('save-state').classList.contains('busy'); await saveSlotNow(); o.saved = !$('save-state').classList.contains('busy') && /Gespeichert/.test($('save-state').textContent);
            // 14 · Rückgängig im Hinweis
            switchTab('tor'); setVal('in-tor-score', '4 : 2'); await saveSlotNow();
            clearTabContent('tor'); o.undoBar = !$('action-bar').hidden && /Rückgängig/.test($('ab-go').textContent);
            $('ab-go').click(); await wait(300); o.undone = val('in-tor-score') === '4 : 2';
            return o; });
        check('Spielminute aus der Anstoßzeit (nur am Spieltag, Halbzeit beachtet)', r.min === '30' && r.minBtn && r.minSet && r.min2 === '60' && r.noMin, JSON.stringify(r));
        check('Tor mit einem Tipp hochzählen (Heim/Auswärts richtig, Beitragstext zieht mit)', r.home === '2 : 1' && r.away === '0 : 1' && r.capScore, JSON.stringify(r));
        check('Torschützen: Spieler der Aufstellung zuerst, ohne doppelte Einträge', r.lineupFirst && r.noDup, JSON.stringify(r));
        check('Dateiname mit Datum, Vorlage, Gegner und Format', /^\d{4}-\d\d-\d\d_Ankuendigung_.+_Beitrag\.png$/.test(r.file) && /_Story\.png$/.test(r.fileStory), r.file + ' ' + r.fileStory);
        check('Nach dem Teilen „Als Nächstes“, Spieltags-Fortschritt auf der Startseite', r.next && r.went && /Ankündigung/.test(r.prog), JSON.stringify(r));
        check('Aufstellung merken und „wie letztes Spiel“ laden', r.lineup, JSON.stringify(r));
        check('Einstellung suchen springt zum richtigen Bereich', r.hits > 0 && r.found, JSON.stringify(r));
        check('Meistgenutzte Vorlagen nach vorne (abschaltbar)', r.sorted.startsWith('start,stammdaten,frei') && r.unsorted !== 'frei', JSON.stringify(r));
        check('Speicher-Anzeige und Rückgängig direkt im Hinweis', r.busy && r.saved && r.undoBar && r.undone, JSON.stringify(r));
        // 15 · Tastenkürzel, 6 · Beitrag + Story zusammen
        await page.evaluate(() => { switchTab('start'); document.activeElement?.blur(); });
        await page.keyboard.press('2'); const k2 = await page.evaluate(() => activeTab);
        await page.keyboard.press('t'); const sheet = await page.evaluate(() => !$('share-sheet').hidden && !!$('share-card').querySelector('.share-opt.both'));
        await page.keyboard.press('Escape'); const closed = await page.evaluate(() => $('share-sheet').hidden);
        check('Tastenkürzel: Zahl = Vorlage, T = Teilen, Esc = schließen', k2 !== 'start' && sheet && closed, JSON.stringify({ k2, sheet, closed }));
        const both = await page.evaluate(async () => { switchTab('post'); const dl = []; const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { dl.push(this.download); };
            try { await shareBoth(['capture-post-feed', 'capture-post-story']); } finally { HTMLAnchorElement.prototype.click = orig; } return dl; });
        check('Beitrag + Story zusammen (ohne Teilen-Menü: beide Dateien)', both.length === 2 && /_Beitrag\.png$/.test(both[0]) && /_Story\.png$/.test(both[1]), JSON.stringify(both));
        const low = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 75; c.getContext('2d').fillRect(0, 0, 60, 75);
            const img = document.createElement('img'); img.src = c.toDataURL(); img.style.cssText = 'width:200px;height:250px;position:absolute;'; await img.decode(); $('capture-post-feed').appendChild(img);
            const n = lowResPhotos($('capture-post-feed')).length; img.remove(); return n; });
        check('Warnung bei zu kleinem Foto', low === 1, String(low));
        const sub = await page.evaluate(async () => {
            const o = {}, vis = d => d && getComputedStyle(d).display !== 'none';
            switchTab('post'); setSec('post', 'design');
            const body = subTabsBody('post');
            o.chips = body.querySelectorAll(':scope > .sub-tabs button').length;
            setSub('post', 'colors');
            o.only = [...body.querySelectorAll(':scope > details[data-section]')].filter(vis).map(d => d.dataset.section).join(',');
            setSub('post', 'layout'); jumpToRole('post', 'primary'); await new Promise(x => setTimeout(x, 50));
            o.jump = body.querySelector('details.sub-on')?.dataset.section;
            // Freistellen je Spieler (Player of the Match)
            switchTab('potm'); setVal('in-cutout-potm', ''); $('in-cutout-potm').checked = false;
            const p = stammdaten.players.find(x => x.group === 'Spieler' || !x.group); const cc = document.createElement('canvas'); cc.width = cc.height = 64; cc.getContext('2d').fillRect(10, 10, 40, 40); p.cutImg = cc.toDataURL('image/png'); setVal('in-potm-player', p.name); updateAllViews();
            const img = $('out-potm-img-feed'); o.before = img.getAttribute('src') === p.img;
            selectElement(img); o.btn = !$('el-cut-btn').hidden && /Freistellen/.test($('el-cut-btn').textContent);
            toggleCutSelected(); o.after = $('out-potm-img-feed').getAttribute('src') === p.cutImg || $('out-potm-img-feed').dataset.fxSrc === p.cutImg;
            o.otherTab = getPlayerImageSrc(p.name, 'geburtstag') === p.img;
            o.saved = collectSlotData().cutOverride?.potm?.[p.name] === true;
            selectElement($('out-potm-img-feed')); toggleCutSelected(); o.back = !collectSlotData().cutOverride?.potm;
            selectElement(null); delete p.cutImg; updateAllViews();
            return o; });
        const poll = await page.evaluate(async () => {
            switchTab('potm'); const pl = stammdaten.players.filter(x => !x.group || x.group === 'Spieler').slice(0, 3).map(x => x.name);
            setVal('in-potm-mode', 'poll'); pl.forEach((n, i) => setVal(`in-potm-poll-${i + 1}`, n)); setVal('in-potm-poll-4', 'Keiner'); updateAllViews();
            const o = { cards: document.querySelectorAll('#out-potm-poll .potm-poll-card').length, feedCards: document.querySelectorAll('#out-potm-poll-feed .potm-poll-card').length,
                single: getComputedStyle($('out-potm-img')).display === 'none' && getComputedStyle($('out-potm-text').parentElement).display === 'none', hint: !!document.querySelector('#capture-potm .poll-sticker-hint'), cap: $('cap-text-potm').value };
            const { holder, clone } = await prepareExportClone($('capture-potm')); o.hintInExport = !!clone.querySelector('.poll-sticker-hint'); holder.remove();
            o.saved = collectSlotData().inputs?.['in-potm-mode'] === 'poll';
            setVal('in-potm-mode', 'single'); updateAllViews(); o.back = getComputedStyle($('out-potm-img')).display !== 'none' && getComputedStyle($('potm-poll-box')).display === 'none';
            return o; });
        const grid = await page.evaluate(async () => {
            try { localStorage.removeItem('matchshot-grid'); } catch (e) {}
            switchTab('post'); updateAllViews();
            const c = await renderElementToCanvas(currentFeedTemplate('post')); const th = feedThumb(c); freeCanvas(c);
            const o = { jpeg: /^data:image\/jpeg/.test(th || '') };
            rememberFeedShot(th, 'ergebnis'); rememberFeedShot(th, 'kader'); rememberFeedShot(th, 'kader');   // 2. Mal „kader“ kurz danach ersetzt den alten Eintrag
            o.count = gridHistory().length;
            openShareSheet(); o.btn = !!$('share-card').querySelector('.share-grid-btn');
            openGridPreview(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
            o.tiles = $('share-card').querySelectorAll('.ig-tile').length; o.imgs = $('share-card').querySelectorAll('.ig-tile img').length;
            o.live = !!$('ig-live')?.shadowRoot?.querySelector('.post-template'); o.liveNoId = !$('ig-live')?.shadowRoot?.querySelector('[id]');
            closeShareSheet(); try { localStorage.removeItem('matchshot-grid'); } catch (e) {}
            return o; });
        check('Profil-Vorschau: aktueller Beitrag + geteilte Beiträge im 3×3-Raster (3:4)', grid.jpeg && grid.count === 2 && grid.btn && grid.tiles === 9 && grid.imgs === 2 && grid.live && grid.liveNoId, JSON.stringify(grid));
        const push = await page.evaluate(async () => {
            switchTab('start'); $('sect-push').open = true; renderPushSettings();
            const o = { boxes: document.querySelectorAll('#push-body [data-push-slot]').length, days: document.querySelectorAll('#push-body [data-push-day]').length,
                defaults: pushChoice().slots.join() + '|' + pushChoice().days.join(), btn: !!$('push-save-btn') };
            try { localStorage.setItem('matchshot-push', JSON.stringify({ on: true, slots: ['woche'], days: ['sa'] })); } catch (e) {}
            renderPushSettings(); o.on = /Eingeschaltet/.test($('push-body').textContent) && pushChoice().slots.join() === 'woche';
            try { localStorage.removeItem('matchshot-push'); } catch (e) {}
            openTabFromLink('ergebnis'); o.tab = activeTab; openTabFromLink('gibtsnicht'); o.tab2 = activeTab;
            return o; });
        check('Erinnerungen-Einstellungen: Auswahl je Gerät, Antippen öffnet Vorlage', push.boxes === 4 && push.days === 2 && push.defaults === 'ank,aufst,erg|so' && push.btn && push.on && push.tab === 'ergebnis' && push.tab2 === 'ergebnis', JSON.stringify(push));
        const polish = await page.evaluate(() => {
            switchTab('post'); const src = $('in-post-date'); src.value = 'Samstag, 12.12.2026'; syncDatePick(src);
            const box = src.previousElementSibling;
            return { copy: $('tabcopy-from-post').options.length, fmt: [...box.querySelectorAll('.dp-f option')].map(o => o.textContent).slice(0, 2).join('|'), head: $('editor-post').querySelector('h2')?.textContent.trim(), intro: document.querySelectorAll('#view-start .ic-go button').length };
        });
        check('Feinschliff: „Aus anderer Mannschaft“ gefüllt, Datumsformat zeigt das gewählte Datum, einheitliche Überschriften', polish.copy === 2 && polish.fmt.startsWith('Samstag, 12.12.|Sa, 12.12.') && /^📣 Ankündigung/.test(polish.head) && polish.intro === 4, JSON.stringify(polish));
        check('Spieler des Spiels als Umfrage: 2–4 Spieler, Sticker-Fläche nur in der Vorschau, Beitragstext', poll.cards === 3 && poll.feedCards === 3 && poll.single && poll.hint && !poll.hintInExport && /🗳️/.test(poll.cap) && poll.saved && poll.back, JSON.stringify(poll));
        check('Aussehen: Unterbereiche als zweite Reiterzeile, Sprung zur Einstellung wählt den Unterbereich', sub.chips >= 8 && sub.only === 'colors' && sub.jump === 'colors', JSON.stringify(sub));
        check('Spieler im Bild antippen: nur dieses Foto freigestellt / mit Hintergrund (gespeichert)', sub.before && sub.btn && sub.after && sub.otherTab && sub.saved && sub.back, JSON.stringify(sub));
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await section('Handy (Touch, Samsung-Galaxy-Größe)', async () => {
        const page = await newPage(browser, { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
            userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36' });
        await page.goto(BASE);
        await page.waitForTimeout(600);
        await page.click('#license-demo');
        await waitReady(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        check('Kein seitliches Scrollen der Seite', !overflow);
        check('Reiterleiste sichtbar', await page.isVisible('#tab-bar'));
        check('Export auf dem Handy', (await exportSize(page, 'capture-post-feed')) === '1200x1500');
        check('Keine JavaScript-Fehler', page.errors.length === 0, page.errors.join(' | '));
        await page.context().close();
    });

    await browser.close();
    server.close();
    fs.rmSync(TMP, { recursive: true, force: true });
    console.log(`\n${failed ? '❌' : '✅'} ${passed} bestanden, ${failed} fehlgeschlagen`);
    process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
