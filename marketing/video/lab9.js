// Labor: node lab9.js <snippet.js> → führt den Code in der App aus (Profil-Kopie), speichert zurückgegebene Bilder als lab9-<name>.jpg
const path = require('path'), fs = require('fs'), { chromium } = require('playwright'), serve = require('./server');
(async () => {
    const code = fs.readFileSync(process.argv[2], 'utf8');
    fs.rmSync(path.join(__dirname, 'profil.lab'), { recursive: true, force: true });
    fs.cpSync(path.join(__dirname, 'profil.bak9'), path.join(__dirname, 'profil.lab'), { recursive: true });
    const srv = await serve(8940);
    const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profil.lab'), { viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());
    const pg = ctx.pages()[0]; pg.on('dialog', d => d.accept()); pg.on('console', m => { if (m.type() === 'log') console.log('app:', m.text()); });
    await pg.goto('http://localhost:8940/index.html');
    await pg.waitForFunction(() => typeof appReady !== 'undefined' && appReady); await pg.waitForTimeout(1200);
    const res = await pg.evaluate(`(async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
        const shot = async id => { const el = $(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(380); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.9); freeCanvas(c); return u; };
        const rects = id => { const t = $(id), tr = t.getBoundingClientRect(), k = tr.width / t.offsetWidth; return [...t.querySelectorAll('*')].filter(e => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && (e.matches('.draggable-text, .movable, [id^=out-], img, .extra-player, .team-logos') )).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className.toString().split(' ')[0] || e.tagName, Math.round((r.left - tr.left) / k), Math.round((r.top - tr.top) / k), Math.round(r.width / k), Math.round(r.height / k)]; }).filter(x => x[3] > 4 && x[4] > 4); };
        ${code}
    })()`);
    for (const [k, v] of Object.entries(res.imgs || {})) fs.writeFileSync(path.join(__dirname, 'lab9-' + k + '.jpg'), Buffer.from(v.split(',')[1], 'base64'));
    if (res.info) console.log(JSON.stringify(res.info, null, 0));
    await ctx.close(); srv.close();
    fs.rmSync(path.join(__dirname, 'profil.lab'), { recursive: true, force: true });
})();
