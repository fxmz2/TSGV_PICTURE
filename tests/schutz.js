/*
 * Match-Shot – Schutz-Test für Umbauten an der Oberfläche
 *
 * Prüft, dass bei Änderungen an Bedienung/Optik nichts an der Funktion verloren geht:
 *   1. Goldene Bilder: Jede Vorlage (Beitrag + Story) wird mit den Beispieldaten exportiert und
 *      mit dem gespeicherten Referenzbild verglichen (tests/golden/*.png). Die fertigen Grafiken
 *      dürfen sich durch einen Umbau der Bedienung nicht verändern.
 *   2. Funktions-Liste: Alle Eingabefelder, Knöpfe und Schalter (IDs) und alle Funktionen, die
 *      von Knöpfen aufgerufen werden, müssen weiter vorhanden sein (tests/golden/inventar.json).
 *   3. Alte Daten: Ein Backup des heutigen Stands (tests/fixtures/backup-schutz.json) muss
 *      importiert genauso aussehen wie vorher (tests/golden/backup-zusammenfassung.json).
 *
 * Start:       cd tests && node schutz.js
 * Neu anlegen: cd tests && GOLDEN=update node schutz.js   (nur wenn eine Änderung gewollt ist!)
 *
 * Nur erfundene Beispieldaten (SC-Beispielverein aus der App) – keine echten Personen.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require(process.env.PLAYWRIGHT_MODULE || '/opt/node22/lib/node_modules/playwright')); }

const ROOT = path.resolve(__dirname, '..');
const GOLD = path.join(__dirname, 'golden');
const TMP = path.join(__dirname, '.tmp');
const BACKUP = path.join(__dirname, 'fixtures', 'backup-schutz.json');
const UPDATE = process.env.GOLDEN === 'update';
const FIXTURE_LIST = fs.readFileSync(path.join(__dirname, 'fixtures', 'vereine.test.txt'), 'utf8');
const PORT = 8890 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}/index.html`;
const NOW = new Date('2026-11-05T10:00:00+01:00');   // feste Uhrzeit → gleiche Datumsangaben in den Grafiken
const THUMB_W = 300;          // Referenzbilder in verkleinerter Form (klein im Repository, erkennt trotzdem jede Verschiebung)
const PIXEL_TOL = 24;         // erlaubte Abweichung je Farbkanal (Kantenglättung)
const MAX_DIFF = 0.004;       // höchstens 0,4 % abweichende Pixel
// Auswahllisten mit Daten (Gegner, Spieler, Termine …) ändern sich mit den Daten – geprüft werden nur feste Einstellungen
const DYN_SELECT = /(opponent|player|scorer|assist|-photo|sponsor|tabcopy|copy-|version|team|xp\d|font|wk-|kal-|date|minute|potm|bday|new-|tf-row|pos|mass|import|sync)/i;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, BASE).pathname);
    const file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
    if (ok) { passed++; console.log(`  ✅ ${name}`); }
    else { failed++; console.log(`  ❌ ${name}${detail ? '  → ' + detail : ''}`); }
}

async function openApp(browser, colorScheme = 'light') {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true, colorScheme });
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.clock.setFixedTime(NOW);
    await page.route('**/vereine.txt*', r => r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: FIXTURE_LIST }));
    await page.goto(BASE);
    await page.waitForTimeout(600);
    await page.fill('#license-input', 'TEST-ADV1').catch(async () => { await page.evaluate(() => lpGoToCode()); await page.fill('#license-input', 'TEST-ADV1'); });
    await Promise.all([page.waitForEvent('load', { timeout: 8000 }).catch(() => null), page.click('#license-submit')]);
    await page.waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    if (await page.isVisible('#wizard-overlay')) await page.click('#wizard-overlay .license-cancel');
    return page;
}

/* Alle Vorlagen exportieren: verkleinertes Bild (PNG als Data-URL) je Export-Rahmen */
async function exportAll(page) {
    return page.evaluate(async W => {
        const out = {};
        for (const tab of [...editorTabs, 'eckball']) {   // Eckball-Taktik hat keinen Design-Bereich, wird aber genauso exportiert
            switchTab(tab); updateAllViews();
            await new Promise(r => setTimeout(r, 350));
            for (const el of document.querySelectorAll(`#view-${tab} [id^="capture-"]`)) {
                if (el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
                const c = await renderElementToCanvas(el);
                const t = document.createElement('canvas');
                t.width = W; t.height = Math.round(c.height * W / c.width);
                const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height);
                out[el.id] = { size: c.width + 'x' + c.height, thumb: t.toDataURL('image/png') };
            }
        }
        return out;
    }, THUMB_W);
}

/* Bildvergleich im Browser: Anteil der Pixel, die mehr als PIXEL_TOL abweichen */
async function compare(page, a, b) {
    return page.evaluate(async ([a, b, tol]) => {
        const load = src => new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = src; });
        const [ia, ib] = await Promise.all([load(a), load(b)]);
        if (ia.width !== ib.width || ia.height !== ib.height) return { ratio: 1, why: `Größe ${ia.width}x${ia.height} statt ${ib.width}x${ib.height}` };
        const px = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
        const da = px(ia), db = px(ib);
        let bad = 0;
        for (let i = 0; i < da.length; i += 4) if (Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3])) > tol) bad++;
        return { ratio: bad / (da.length / 4) };
    }, [a, b, PIXEL_TOL]);
}

/* Funktions-Liste: alle IDs und alle von Knöpfen aufgerufenen Funktionen (nachdem jeder Reiter einmal aufgebaut wurde) */
async function inventory(page) {
    return page.evaluate(dynSrc => {
        const DYN = new RegExp(dynSrc, 'i');
        [...editorTabs, 'eckball', 'stammdaten'].forEach(t => { switchTab(t); updateAllViews(); });
        switchTab('start');
        const ids = [...new Set([...document.querySelectorAll('[id]')].map(e => e.id).filter(Boolean))].sort();
        // Auswahl-Möglichkeiten in Auswahllisten (z. B. Namensformat, Layouts) – Wert je Liste
        const options = [...new Set([...document.querySelectorAll('select[id] option')].map(o => o.closest('select').id + ' = ' + o.value))].sort();
        const skip = new Set(['if', 'for', 'while', 'switch', 'return', 'function', 'catch', 'typeof', 'new', 'await', 'async', 'Number', 'String', 'Boolean', 'parseInt', 'parseFloat',
            'Math', 'JSON', 'Date', 'Array', 'Object', 'setTimeout', 'alert', 'confirm', 'prompt', 'event', 'this', 'document', 'window', 'console', 'encodeURIComponent', 'decodeURIComponent']);
        const handlers = new Set();
        document.querySelectorAll('*').forEach(el => [...el.attributes].forEach(a => {
            if (!/^on/.test(a.name)) return;
            for (const m of a.value.matchAll(/(?:^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) if (!skip.has(m[1])) handlers.add(m[1]);
        }));
        const undefinedHandlers = [...handlers].filter(n => { try { return (0, eval)('typeof ' + n) !== 'function'; } catch (e) { return true; } });
        return { ids, options: options.filter(o => !DYN.test(o.split(' = ')[0])), handlers: [...handlers].sort(), undefinedHandlers };
    }, DYN_SELECT.source);
}

/* Zusammenfassung eines Datenstands (zum Vergleich nach dem Import) */
async function summary(page) {
    return page.evaluate(async () => {
        await saveSlotNow();
        const slots = {};
        for (const v of ['v1', 'v2', 'v3']) {
            const s = await localforage.getItem(STORE.slot(v));
            if (!s) { slots[v] = null; continue; }
            const inputs = Object.fromEntries(Object.entries(s.inputs || {}).filter(([, x]) => typeof x !== 'string' || x.length < 200).sort());
            slots[v] = { inputs, tabSettings: Object.keys(s.tabSettings || {}).sort(), positions: Object.keys(s.positions || {}).length };
        }
        const names = k => (stammdaten[k] || []).map(e => e.name).sort();
        return { players: names('players'), opponents: names('opponents'), sponsors: names('sponsors'), teams: stammdaten.teams || [], slots };
    });
}

(async () => {
    await new Promise(r => server.listen(PORT, r));
    const browser = await chromium.launch();
    fs.mkdirSync(GOLD, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
    try {
        console.log(`\n▶ Schutz-Test ${UPDATE ? '(Referenzen NEU anlegen)' : ''}`);
        const page = await openApp(browser);
        await page.evaluate(async () => { await loadDemoData(false); renderAll(); await saveSlotNow(); });
        await page.waitForTimeout(800);

        // 1. Goldene Bilder
        const shots = await exportAll(page);
        const ids = Object.keys(shots);
        if (UPDATE) {
            const again = await exportAll(page);   // Kontrolle: zweimal exportieren muss gleich aussehen
            const unstable = [];
            for (const id of ids) if ((await compare(page, shots[id].thumb, again[id].thumb)).ratio > MAX_DIFF) unstable.push(id);
            check('Exporte sind wiederholbar (zweimal gleich)', !unstable.length, unstable.join(', '));
            fs.readdirSync(GOLD).filter(f => f.endsWith('.png')).forEach(f => fs.unlinkSync(path.join(GOLD, f)));
            const meta = {};
            for (const id of ids) { fs.writeFileSync(path.join(GOLD, id + '.png'), Buffer.from(shots[id].thumb.split(',')[1], 'base64')); meta[id] = shots[id].size; }
            fs.writeFileSync(path.join(GOLD, 'exporte.json'), JSON.stringify(meta, null, 1));
            console.log(`  📸 ${ids.length} Referenzbilder gespeichert`);
        } else {
            const meta = JSON.parse(fs.readFileSync(path.join(GOLD, 'exporte.json'), 'utf8'));
            const missing = Object.keys(meta).filter(id => !shots[id]);
            check(`Alle ${Object.keys(meta).length} Vorlagen-Exporte vorhanden`, !missing.length, 'fehlt: ' + missing.join(', '));
            const changed = [];
            for (const id of Object.keys(meta).filter(id => shots[id])) {
                if (shots[id].size !== meta[id]) { changed.push(`${id} (Größe ${shots[id].size} statt ${meta[id]})`); continue; }
                const ref = 'data:image/png;base64,' + fs.readFileSync(path.join(GOLD, id + '.png')).toString('base64');
                const d = await compare(page, shots[id].thumb, ref);
                if (d.ratio > MAX_DIFF) {
                    changed.push(`${id} (${(d.ratio * 100).toFixed(1)} % anders${d.why ? ', ' + d.why : ''})`);
                    fs.writeFileSync(path.join(TMP, id + '-neu.png'), Buffer.from(shots[id].thumb.split(',')[1], 'base64'));
                }
            }
            check('Fertige Grafiken unverändert (Beitrag + Story aller Vorlagen)', !changed.length, changed.join('; ') + (changed.length ? `  – neue Bilder in tests/.tmp/` : ''));
            // Dunkelmodus des Geräts darf die Grafiken nicht verändern
            const dark = await openApp(browser, 'dark');
            await dark.evaluate(async () => { await loadDemoData(false); renderAll(); await saveSlotNow(); });
            await dark.waitForTimeout(800);
            const dshots = await exportAll(dark), dchanged = [];
            for (const id of Object.keys(meta).filter(id => dshots[id])) {
                const ref = 'data:image/png;base64,' + fs.readFileSync(path.join(GOLD, id + '.png')).toString('base64');
                const d = await compare(dark, dshots[id].thumb, ref);
                if (d.ratio > MAX_DIFF) { dchanged.push(`${id} (${(d.ratio * 100).toFixed(1)} %)`); fs.writeFileSync(path.join(TMP, id + '-dunkel.png'), Buffer.from(dshots[id].thumb.split(',')[1], 'base64')); }
            }
            check('Grafiken im Dunkelmodus identisch', !dchanged.length && Object.keys(dshots).length === Object.keys(meta).length, dchanged.join('; '));
            if (dark.errors.length) page.errors.push(...dark.errors);
            await dark.context().close();
        }

        // 2. Funktions-Liste
        const inv = await inventory(page);
        check('Alle von Knöpfen aufgerufenen Funktionen existieren', !inv.undefinedHandlers.length, inv.undefinedHandlers.join(', '));
        const invFile = path.join(GOLD, 'inventar.json');
        if (UPDATE) {
            fs.writeFileSync(invFile, JSON.stringify({ ids: inv.ids, options: inv.options, handlers: inv.handlers }, null, 1));
            console.log(`  📋 Funktions-Liste gespeichert: ${inv.ids.length} Elemente, ${inv.options.length} Auswahl-Möglichkeiten, ${inv.handlers.length} Funktionen`);
        } else {
            const ref = JSON.parse(fs.readFileSync(invFile, 'utf8'));
            const goneIds = ref.ids.filter(id => !inv.ids.includes(id));
            const goneFns = ref.handlers.filter(h => !inv.handlers.includes(h));
            const goneOpts = (ref.options || []).filter(o => !inv.options.includes(o));
            check(`Alle Auswahl-Möglichkeiten in Einstellungen noch vorhanden`, !goneOpts.length, 'fehlt: ' + goneOpts.slice(0, 30).join(', '));   // nicht mehr über einen Knopf/ein Feld erreichbar
            check(`Alle ${ref.ids.length} Eingabefelder/Knöpfe/Schalter noch vorhanden`, !goneIds.length, 'fehlt: ' + goneIds.slice(0, 40).join(', ') + (goneIds.length > 40 ? ` … (+${goneIds.length - 40})` : ''));
            check(`Alle ${ref.handlers.length} Funktionen weiter über Knöpfe/Felder erreichbar`, !goneFns.length, 'nicht mehr erreichbar: ' + goneFns.join(', '));
        }

        // 3. Alte Daten (Backup von heute)
        if (UPDATE) {
            const raw = await page.evaluate(async () => await (await buildBackup()).blob.text());
            // Bilder durch ein winziges Platzhalterbild ersetzen (Datei bleibt klein; geprüft wird die Struktur)
            const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
            const slim = raw.replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]{300,}/g, tiny);
            fs.writeFileSync(BACKUP, slim);
        }
        const fresh = await openApp(browser);
        await fresh.setInputFiles('#json-import-input', BACKUP);
        await fresh.waitForTimeout(600);
        if (await fresh.evaluate(() => !$('import-overlay').hidden)) {
            await fresh.evaluate(() => document.querySelectorAll('#import-list input').forEach(cb => cb.checked = true));
            await fresh.click('#import-overlay button:has-text("Importieren")');
        }
        await fresh.waitForTimeout(1200);
        const sum = await summary(fresh);
        const sumFile = path.join(GOLD, 'backup-zusammenfassung.json');
        if (UPDATE) { fs.writeFileSync(sumFile, JSON.stringify(sum, null, 1)); console.log('  💾 Backup und Zusammenfassung gespeichert'); }
        else {
            const ref = JSON.parse(fs.readFileSync(sumFile, 'utf8'));
            const diffs = [];
            ['players', 'opponents', 'sponsors', 'teams'].forEach(k => { if (JSON.stringify(ref[k]) !== JSON.stringify(sum[k])) diffs.push(k); });
            for (const v of ['v1', 'v2', 'v3']) {
                const a = ref.slots[v], b = sum.slots[v];
                if (!a) continue;
                if (!b) { diffs.push(v + ' fehlt'); continue; }
                Object.entries(a.inputs).forEach(([k, x]) => { if (JSON.stringify(b.inputs[k]) !== JSON.stringify(x)) diffs.push(`${v}.${k}`); });
                a.tabSettings.forEach(t => { if (!b.tabSettings.includes(t)) diffs.push(`${v}.design.${t}`); });
            }
            check('Altes Backup wird vollständig übernommen (Spieler, Gegner, Sponsoren, alle Eingaben)', !diffs.length, diffs.slice(0, 30).join(', '));
        }
        check('Keine JavaScript-Fehler', !page.errors.length && !fresh.errors.length, [...page.errors, ...fresh.errors].join(' | '));
    } catch (e) {
        failed++; console.log(`  ❌ Abbruch: ${e.message.split('\n')[0]}`);
    }
    await browser.close(); server.close();
    console.log(`\n${failed ? '❌' : '✅'} Schutz-Test: ${passed} bestanden, ${failed} fehlgeschlagen`);
    process.exit(failed ? 1 : 0);
})();
