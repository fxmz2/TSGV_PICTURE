// Bildausschnitte testen: node lab.js <Vorlage-ID> → lab-<id>.jpg (Raster aller Varianten)
const path = require('path'), fs = require('fs'), { chromium } = require('playwright'), serve = require('./server'), { execFileSync } = require('child_process');
const TPL = process.argv[2] || 'capture-post-feed';
(async () => {
    const srv = await serve(8940);
    const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profil'), { viewport: { width: 390, height: 844 }, locale: 'de-DE', serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());
    const pg = ctx.pages()[0]; pg.on('dialog', d => d.accept());
    await pg.goto('http://localhost:8940/index.html');
    await pg.waitForFunction(() => typeof appReady !== 'undefined' && appReady); await pg.waitForTimeout(1200);
    const res = await pg.evaluate(async ([TPL, process_pick]) => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const tpl = $(TPL), tab = tpl.closest('.template-container').id.replace('view-', '');
        switchTab(tab); updateAllViews(); await wait(300);
        if ($(`in-cutout-${tab}`)) { $(`in-cutout-${tab}`).checked = true; $(`in-cutout-${tab}`).dispatchEvent(new Event('change')); }
        const xp = $(`xp-${TPL}-1`);
        const players = stammdaten.players.filter(p => !p.group || p.group === 'Spieler').map(p => p.name);
        const info = { cur: { player: val(`in-xp1-${tab}`), scale: getElScale(xp), off: getElOffset(xp) }, players };
        // Element so platzieren, dass seine Unterkante/rechte Kante an (rx, by) im Vorlagen-Maß liegt
        window._place = async (name, s, rx, by) => {
            setVal(`in-xp1-${tab}`, name); renderExtraPlayers(tab); await wait(150);
            setElScale(xp, s); setElOffset(xp, 0, 0); await wait(50);
            const k = tpl.getBoundingClientRect().width / tpl.offsetWidth;
            const r = xp.querySelector('.xp-img').getBoundingClientRect(), t = tpl.getBoundingClientRect();
            const right = (r.right - t.left) / k, bottom = (r.bottom - t.top) / k;
            setElOffset(xp, rx - right, by - bottom);
        };
        const out = [];
        const pick = (process_pick || players).slice(0, 6);
        for (const name of pick) for (const s of [3.0, 3.6]) {
            await window._place(name, s, tpl.offsetWidth + 10, tpl.offsetHeight + 8);
            const c = await renderElementToCanvas(tpl); out.push({ name, s, img: c.toDataURL('image/jpeg', .8) }); freeCanvas(c);
        }
        return { info, out };
    }, [TPL, process.argv[3] ? process.argv[3].split(',') : null]);
    console.log(JSON.stringify(res.info));
    const d = path.join(__dirname, 'lab'); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d);
    res.out.forEach((o, i) => fs.writeFileSync(path.join(d, `${String(i).padStart(2, '0')}.jpg`), Buffer.from(o.img.split(',')[1], 'base64')));
    console.log(res.out.map((o, i) => `${i}: ${o.name} ×${o.s}`).join(' | '));
    await ctx.close(); srv.close();
    const files = fs.readdirSync(d).sort();
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...files.flatMap(f => ['-i', path.join(d, f)]), '-filter_complex', files.map((f, i) => `[${i}]scale=200:-1[v${i}];`).join('') + `${files.map((f, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((f, i) => `${(i % 6) * 200}_${Math.floor(i / 6)}*250`.replace('*250', '') ).join('|')}`, path.join(__dirname, `lab-${TPL}.jpg`)].filter(Boolean));
})();
