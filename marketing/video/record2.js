// Social-Media-Reel mit dem Test-Verein (Profil aus load.js). 1080 × 1920, 30 fps.
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, OUT = process.argv[2] || path.join(DIR, 'out', 'reel-tor.mp4');
let SLOW = 1;   // während der Aufnahme 4 = Zeitlupe, danach wird beschleunigt
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));

(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    // Sicherheit: nichts zum Vereins-Sync hochladen
    await ctx.route('https://sync.match-shot.de/**', r => r.request().method() === 'GET' || r.request().method() === 'OPTIONS' ? r.continue() : r.abort());
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });   // Bühne 3× → echte 1080×1920
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage2.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Vorbereitung: Grafiken für Ergebnis + Montage in voller Qualität erzeugen ----
    const assets = await A(async () => {
        const pad = n => String(n).padStart(2, '0'), wait = ms => new Promise(r => setTimeout(r, ms));
        const shot = async id => { const el = document.getElementById(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(350); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        // Ankündigung fürs nächste Wochenende
        const now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
        setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00'); updateAllDates?.();
        const out = {};
        for (const id of ['capture-post-feed', 'capture-story', 'capture-ergebnis-feed', 'capture-potm-feed', 'capture-geburtstag-feed', 'capture-wochenende-feed']) out[id] = await shot(id);
        // Tor: heute, Anstoß vor 23 Min. → „23. Minute“
        const k = new Date(Date.now() - 23 * 60000), wd = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][now.getDay()];
        setVal('in-post-date', `${wd}, ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`); setVal('in-post-time', `${pad(k.getHours())}:${pad(k.getMinutes())}`); updateAllDates?.();
        const pl = stammdaten.players.filter(p => !p.group || p.group === 'Spieler').map(p => p.name);
        window._scorer = pl.includes('Thomas Kraus') ? 'Thomas Kraus' : pl[0];
        window._start = pl.find(n => n !== window._scorer);
        switchTab('tor'); setVal('in-tor-player', window._scorer); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', `${liveMinute() || 23}. Min`); setVal('in-tor-kind', 'Kopfball'); updateAllViews();
        out.tor = await shot('capture-tor-feed');
        // Ausgangslage für die Demo
        switchTab('tor'); setSec('tor', 'content'); setSplitFmt('feed');
        setVal('in-tor-player', window._start); setVal('in-tor-score', '0 : 0'); setVal('in-tor-minute', ''); updateAllViews(); updateLiveMinute?.();
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return out;
    });
    await S(src => { stage.bg('hookbg', src); stage.bg('revbg', src); stage.bg('bgimg', src); }, assets.tor);
    await wait(500);

    // ---- Aufnahme ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const TOTAL = 27, t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.55) => {
        await A(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' }), sel);
        await S(() => { document.documentElement.scrollTop = 0; document.body.scrollTop = 0; window.scrollTo(0, 0); }); await wait(60);   // Scrollen in der App darf die Bühne nicht mitschieben
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(480);
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };

    // 1 · Hook (POV)
    await S(() => { stage.show('hook'); stage.words('hooklines'); }); await wait(900);
    await S(() => stage.shake('hooklines')); await prog(); await wait(1500); await prog();
    // 2 · „Schaffst du's in 10 Sek?“
    await S(() => { stage.anim('hooklines', 'zout'); }); await wait(260);
    await S(() => { stage.flash(); stage.show('hook', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
    await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(650); await prog();
    await S(() => stage.anim('beatc', 'zout')); await wait(250);
    // 3 · Demo
    await S(() => { stage.show('beat', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.timer(true); stage.steps(1); stage.caption('Torschütze <em>antippen</em>'); }); await wait(350);
    await show('#in-tor-player'); await tap();
    await A(() => { setVal('in-tor-player', window._scorer); updateTor(); updateCaption('tor'); }); await wait(650); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(250);

    await S(() => { stage.steps(2); stage.caption('<em>+1</em> → Spielstand ✅'); });
    await show('.tor-live .us', 1.6); await tap();
    await A(() => bumpScore(true)); await wait(700); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(250);

    await S(() => { stage.steps(3); stage.caption('Minute: <em>auto</em> 🤯'); });
    await show('#tor-min-now', 1.6); await tap();
    await A(() => { useLiveMinute(); setVal('in-tor-kind', 'Kopfball'); updateTor(); }); await wait(650); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); stage.stepsDone(); }); await wait(300);

    await S(() => stage.caption('Beitrag <em>UND</em> Story 🔥'));
    await A(() => setSplitFmt('story')); await wait(1000); await prog();
    await A(() => setSplitFmt('feed'));
    await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
    await A(() => openShareSheet()); await wait(450);
    await S(() => { stage.timer(false); stage.fingerOff(); }); await wait(650); await prog();
    await S(() => { stage.caption(''); document.getElementById('cam').style.transformOrigin = '180px 190px'; document.getElementById('cam').classList.remove('zin'); stage.dive(true); }); await wait(380);

    // 4 · Ergebnis groß
    await S(src => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.words('boom'); stage.anim('boom', 'glitch'); stage.hero(src); setTimeout(() => stage.confetti(), T(200)); }, assets.tor);
    await A(() => closeShareSheet());
    await wait(450); await S(() => stage.shake('boom')); await wait(2000); await prog();

    // 5 · Montage: Farbbalken-Wischer → 3D-Karussell
    await S(() => stage.wipe()); await wait(420);
    const items = [['capture-post-feed', '📣 Ankündigung'], ['capture-story', '📋 Aufstellung', true], ['capture-ergebnis-feed', '🏆 Ergebnis'], ['capture-potm-feed', '⭐ Spieler des Spiels'], ['capture-geburtstag-feed', '🎂 Geburtstag'], ['capture-wochenende-feed', '📊 Wochenende']];
    await S(it => { stage.show('reveal', false); stage.show('montage'); stage.words('mhead'); stage.carousel(it); }, items.map(([id, l, st]) => [assets[id], l, !!st]));
    await wait(900); await prog();
    for (let k = 1; k < items.length; k++) { await S(k => stage.carGo(k), k); await wait(k < 3 ? 760 : 620); await prog(); }
    await wait(250);

    // 6 · Abschluss: Karte fliegt in die Kamera → Wand aller Grafiken → Logo-Slam
    await S(n => { stage.carBoom(n); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, items.length - 1); await wait(380);
    await S(() => { stage.flash(); stage.ring(); stage.show('montage', false); stage.show('cta'); stage.progress(1, 2800); }); await wait(3800);
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    // ---- Bilder → MP4 ----
    const fd = FD;
    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(fd, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(fd, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', (frames[frames.length - 1].t - frames[0].t).toFixed(1), 's');
})();
