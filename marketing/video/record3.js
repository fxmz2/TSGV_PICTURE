// Video 2 · Aufstellung – Reel mit dem Test-Verein (Profil aus load.js). 1080 × 1920, 60 fps.
// node record3.js            → Aufnahme
// node record3.js --probe    → nur Vorbereitung, speichert Grafiken + App-Reel zum Prüfen
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, PROBE = process.argv.includes('--probe');
const OUT = process.argv.find(a => a.endsWith('.mp4')) || path.join(DIR, 'out', 'reel-aufstellung.mp4');
let SLOW = 1;
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));

(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());   // nie hochladen
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });   // Bühne 3× → echte 1080×1920
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage3.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Vorbereitung ----
    if (PROBE) await A(() => { window._probe = true; });
    const info = await A(async () => {
        const pad = n => String(n).padStart(2, '0'), wait = ms => new Promise(r => setTimeout(r, ms));
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        const shot = async id => { const el = document.getElementById(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(400); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        // Spiel am kommenden Sonntag
        const now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
        setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00'); updateAllDates?.();
        switchTab('story');
        const sel = () => [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none').map(r => r.querySelector('select'));
        window._form = val('formation-select');
        window._lineup = sel().map(s => s.value);
        const forms = [...$('formation-select').options].map(o => o.value);
        window._startForm = forms.find(f => f !== window._form && /^4/.test(f)) || forms.find(f => f !== window._form);
        // Bestes Aussehen: Fotos, schräg, Nummern, Gegner & Datum
        setVal('in-pitch-mode', 'photos'); $('cfg-show-numbers').checked = true; $('in-lineup-match').checked = true;
        setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews();
        const out = {};
        out.persp = await shot('capture-story');
        setVal('in-pitch-mode', 'jerseys'); buildFormation(); out.jerseys = await shot('capture-story');
        setVal('in-pitch-mode', 'photos'); setVal('in-field-view-story', 'flat'); buildFormation(); out.flat = await shot('capture-story');
        // 9er-Jugend (danach zurück auf 11er + Original-Formation)
        setVal('in-field-view-story', 'persp'); setVal('in-team-size', '9'); setTeamSize('9'); buildFormation(); out.nine = await shot('capture-story');
        setVal('in-team-size', '11'); setTeamSize('11'); setVal('formation-select', window._form); buildFormation();
        sel().forEach((s, i) => { s.value = window._lineup[i] || ''; }); buildFormation();
        // Das eingebaute Aufstellungs-Reel der App (Spieler ploppen einzeln auf)
        switchTab('story'); setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews(); await wait(400);
        if ($('in-vid-anim-story')) setVal('in-vid-anim-story', 'pop');
        try { await openVidOrder('story'); await vidPreset('rows', 'single'); closeVidOrder(); } catch (e) { console.log('Reihenfolge:', e.message); }
        let reel = { size: 0 };
        try {
            const el = $('capture-story');
            const { base, layers } = await renderVideoLayers(el, () => {});
            const blob = await recordVideo(base, layers, () => {}, videoOptions('story'));
            freeCanvas(base); layers.forEach(l => freeCanvas(l.canvas));
            window._reelUrl = URL.createObjectURL(blob); reel = { size: blob.size, type: blob.type, url: window._reelUrl, layers: layers.length };
            if (window._probe) { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); reel.b64 = btoa(s); }
        } catch (e) { reel.err = e.message; }
        // Ausgangslage für die Demo: andere Formation, leeres Feld, Ansicht „von oben“
        setVal('in-field-view-story', 'flat');
        setVal('formation-select', window._startForm); buildFormation();
        sel().forEach(s => { s.value = ''; }); buildFormation(); updateAllViews();
        setSec('story', 'content'); setSplitFmt('story');
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return { out, reel, form: window._form, start: window._startForm, lineup: window._lineup.length, filled: window._lineup.filter(Boolean).length };
    });
    console.log('Formation', info.form, '← Start', info.start, '| Spieler', info.filled, '/', info.lineup, '| App-Reel', JSON.stringify({ ...info.reel, b64: undefined }));
    if (PROBE) {
        fs.mkdirSync(path.join(DIR, 'probe3'), { recursive: true });
        for (const [k, v] of Object.entries(info.out)) if (v) fs.writeFileSync(path.join(DIR, 'probe3', k + '.jpg'), Buffer.from(v.split(',')[1], 'base64'));
        if (info.reel.b64) fs.writeFileSync(path.join(DIR, 'probe3', 'app-reel.mp4'), Buffer.from(info.reel.b64, 'base64'));
        await ctx.close(); srv.close(); return;
    }
    await S(src => { stage.bg('hookbg', src); stage.bg('revbg', src); stage.bg('bgimg', src); }, info.out.persp);
    await wait(500);

    // ---- Aufnahme (8× Zeitlupe → beschleunigt, ruckelfrei) ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const TOTAL = 28, t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.55) => {
        await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel);
        await S(() => { document.documentElement.scrollTop = 0; document.body.scrollTop = 0; window.scrollTo(0, 0); }); await wait(60);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(420);
        await S(sel => stage.fingerTo(sel), sel); await wait(160);   // nachzielen
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };
    const out = async () => { await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(280); };

    // 1 · Hook
    await S(() => { stage.show('hook'); stage.words('hooklines'); }); await wait(900);
    await S(() => stage.shake('hooklines')); await prog(); await wait(1400); await prog();
    await S(() => stage.anim('hooklines', 'zout')); await wait(260);
    // 2 · „Nur 3 Tipps.“
    await S(() => { stage.flash(); stage.show('hook', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
    await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(600); await prog();
    await S(() => stage.anim('beatc', 'zout')); await wait(250);
    // 3 · Demo
    await S(() => { stage.show('beat', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.timer(true); stage.steps(1); stage.caption('Formation <em>wählen</em>'); }); await wait(350);
    await show('#formation-select'); await tap();
    await A(() => { setVal('formation-select', window._form); buildFormation(); updateAllViews(); }); await wait(700); await prog();
    await out();

    await S(() => { stage.steps(2); stage.caption('Spieler <em>antippen</em> ⚡'); stage.count(0); });
    const firstSel = '#starter-controls .player-input-row select';
    await show(firstSel, 1.5); await tap();
    const n = await A(() => [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none').length);
    for (let i = 0; i < n; i++) {
        await A(i => { const rows = [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none'); rows[i].querySelector('select').value = window._lineup[i] || ''; buildFormation(); }, i);
        await S(([k, n]) => stage.count(k, n), [i + 1, n]);
        if (i === 0) await out();
        await wait(i < 2 ? 260 : 150);
    }
    await A(() => updateAllViews()); await wait(500); await prog();

    await S(() => { stage.steps(3); stage.caption('Schräg <em>wie im TV</em> 📺'); });
    await show('#in-field-view-story', 1.5); await tap();
    await A(() => { setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews(); }); await wait(450);
    await out();
    await A(() => { setSec('story', 'content'); document.querySelector('.sidebar')?.scrollTo(0, 0); });
    await S(() => { stage.stepsDone(); stage.count(null); }); await wait(900); await prog();

    await S(() => { stage.caption('Und jetzt: <em>als Reel</em> 🎬'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
    await A(() => { openShareSheet(); const o = [...document.querySelectorAll('#share-card .share-opt.video')]; (o.find(x => /Spielfeld Story|Story/.test(x.textContent)) || o[0])?.setAttribute('id', 'vid-story-opt'); }); await wait(1000);
    const vsel = '#vid-story-opt';
    await S(sel => stage.fingerTo(sel), vsel); await wait(450); await S(sel => stage.fingerTo(sel), vsel); await wait(200); await tap();
    await S(() => { stage.timer(false); stage.fingerOff(); }); await wait(450); await prog();
    await S(() => { stage.caption(''); document.getElementById('cam').style.transformOrigin = '180px 300px'; document.getElementById('cam').classList.remove('zin'); stage.dive(true); }); await wait(380);

    // 4 · Das echte App-Reel groß
    await S(url => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.words('boom'); stage.anim('boom', 'glitch'); stage.heroVideo(url); setTimeout(() => stage.confetti(), T(3100)); }, info.reel.url);
    await A(() => closeShareSheet());
    await wait(450); await S(() => stage.shake('boom')); await wait(3600); await prog();

    // 5 · Montage: Wischer → 3D-Karussell „Dein Stil“
    await S(() => stage.wipe()); await wait(420);
    const items = [[info.out.persp, '📺 Schräg wie im TV', true], [info.out.jerseys, '👕 Trikots mit Nummer', true], [info.out.flat, '🔝 Von oben', true], [info.out.nine, '🧒 9er-Jugend', true]];
    await S(it => { stage.show('reveal', false); stage.show('montage'); stage.words('mhead'); stage.carousel(it); }, items);
    await wait(900); await prog();
    for (let k = 1; k < items.length; k++) { await S(k => stage.carGo(k), k); await wait(700); await prog(); }
    await wait(250);

    // 6 · Schluss
    await S(nn => { stage.carBoom(nn); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, items.length - 1); await wait(380);
    await S(() => { stage.flash(); stage.ring(); stage.show('montage', false); stage.show('cta'); stage.progress(1, 2800); }); await wait(3800);
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    // ---- Bilder → MP4 (60 fps) ----
    const fd = FD;
    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(fd, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(fd, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(1), 's');
})();
