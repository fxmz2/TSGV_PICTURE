// Nimmt ein Demo-Video der App auf (1080 × 1920, 9:16) – Bühne: stage.html, App im iframe.
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const DIR = __dirname, ROOT = path.resolve(__dirname, '../..'), PORT = 8931, OUT = process.argv[2] || path.join(DIR, 'out', 'tor-test.mp4');
const LIST = 'HANDBUCH-1 = SC Lilaheim = Wappen/SC_Lilaheim.png = 2099-12-31 = advanced\n';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const f = p === '/stage.html' ? path.join(DIR, 'stage.html') : path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    await new Promise(r => srv.listen(PORT, r));
    const b = await chromium.launch();
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: 'de-DE', colorScheme: 'light', hasTouch: true });
    const pg = await ctx.newPage();
    pg.on('dialog', d => d.accept());
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await ctx.route('**/vereine.txt*', r => r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: LIST }));
    await pg.goto(`http://localhost:${PORT}/stage.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1200);
    // Verein freischalten (lädt die App im iframe neu)
    await app().evaluate(() => lpGoToCode());
    await app().fill('#license-input', 'HANDBUCH-1');
    await app().click('#license-submit');
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 20000 });
    await wait(800);
    if (await app().isVisible('#wizard-overlay')) await app().click('#wizard-overlay .license-cancel');
    // Beispieldaten + heutiges Spiel (Anstoß vor 82 Min. → „67. Min“)
    await app().evaluate(async () => {
        await loadDemoData(false);
        const now = new Date(), k = new Date(now.getTime() - 82 * 60000), pad = n => String(n).padStart(2, '0');
        const wd = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][now.getDay()];
        setVal('in-post-date', `${wd}, ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`); setVal('in-post-time', `${pad(k.getHours())}:${pad(k.getMinutes())}`);
        updateAllDates?.();
        switchTab('tor'); setSec('tor', 'content');
        setVal('in-tor-score', '1 : 1');
        const pl = stammdaten.players.filter(p => !p.group || p.group === 'Spieler');
        setVal('in-tor-player', pl[3].name); setVal('in-tor-minute', '');
        setSplitFmt('feed'); updateAllViews(); updateLiveMinute?.();
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        window._scorer = pl[7].name;
    });
    await pg.evaluate(() => stage.card('intro', true));
    await wait(1500);

    // ---- Aufnahme (CDP-Screencast: scharfe Einzelbilder mit Zeitstempel) ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    cdp.on('Page.screencastFrame', async f => { frames.push({ t: f.metadata.timestamp, data: f.data }); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    // kleine unsichtbare Animation, damit auch in ruhigen Momenten Bilder kommen
    await pg.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;animation:spin 1s linear infinite'; const s = document.createElement('style'); s.textContent = '@keyframes spin{to{transform:rotate(360deg)}}'; document.head.append(s); document.body.append(d); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const S = (fn, arg) => pg.evaluate(fn, arg), A = (fn, arg) => app().evaluate(fn, arg);
    const show = async sel => { await A(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), sel); await wait(450); await S(sel => stage.fingerTo(sel), sel); await wait(650); };
    const tap = async () => { await S(() => stage.tap()); await wait(180); };

    await wait(2300);                                                     // Intro: „TOOOR! ⚽“
    await S(() => stage.card('intro', false)); await wait(500);

    await S(() => stage.caption('<span class="num">1</span>Torschütze <b>wählen</b>'));
    await show('#in-tor-player'); await tap();
    await A(() => { setVal('in-tor-player', window._scorer); updateTor(); }); await wait(1300);

    await S(() => stage.caption('<span class="num">2</span>Spielstand: <b>1 Tipp</b>'));
    await show('.tor-live .us'); await tap();
    await A(() => bumpScore(true)); await wait(1400);

    await S(() => stage.caption('<span class="num">3</span>Minute <b>automatisch</b>'));
    await show('#tor-min-now'); await tap();
    await A(() => useLiveMinute()); await wait(1500);

    await S(() => stage.caption('Beitrag <b>&amp;</b> Story<br>gleichzeitig fertig'));
    await S(() => stage.fingerTo('#split-bar [data-fmt="story"]')); await wait(650); await tap();
    await A(() => setSplitFmt('story')); await wait(1900);

    await S(() => stage.caption('Teilen – <b>fertig!</b> ✅'));
    await S(() => stage.fingerTo('#split-actions .sa-share')); await wait(650); await tap();
    await A(() => openShareSheet()); await wait(600);
    await S(() => stage.fingerTo('#share-card .share-opt.both')); await wait(700); await tap();
    // fertige Grafik in voller Qualität erzeugen und groß zeigen
    const img = await A(async () => { const c = await renderElementToCanvas(document.getElementById('capture-tor-feed')); const d = c.toDataURL('image/jpeg', 0.9); freeCanvas(c); return d; });
    await S(() => { stage.fingerOff(); stage.caption(''); });
    await S(src => { document.getElementById('result-img').src = src; stage.card('result', true); }, img); await wait(2800);
    await S(() => stage.card('result', false));

    await S(() => stage.card('outro', true)); await wait(3600);           // Abschluss
    await cdp.send('Page.stopScreencast'); await wait(200);
    await b.close(); srv.close();

    // ---- Bilder → MP4 (30 fps) ----
    const fd = path.join(require('os').tmpdir(), 'ms-frames'); fs.rmSync(fd, { recursive: true, force: true }); fs.mkdirSync(fd);
    let list = '';
    frames.forEach((f, i) => {
        const name = path.join(fd, `f${String(i).padStart(5, '0')}.jpg`);
        fs.writeFileSync(name, Buffer.from(f.data, 'base64'));
        const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.5;
        list += `file '${name}'\nduration ${dur.toFixed(4)}\n`;
    });
    list += `file '${path.join(fd, `f${String(frames.length - 1).padStart(5, '0')}.jpg`)}'\n`;
    fs.writeFileSync(path.join(fd, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(fd, 'list.txt'), '-vf', 'scale=1080:1920:flags=lanczos,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', (frames[frames.length - 1].t - frames[0].t).toFixed(1), 's');
})();
