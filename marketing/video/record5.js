// Video 3 · Spieltag ankündigen – Reel mit dem Test-Verein. 1080 × 1920, 60 fps (Aufnahme in 8× Zeitlupe).
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, PROBE = process.argv.includes('--probe');
const OUT = process.argv.find(a => a.endsWith('.mp4')) || path.join(DIR, 'out', 'reel-ankuendigung.mp4');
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
    await pg.goto(`http://localhost:${PORT}/stage5.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Vorbereitung: Endstand erzeugen, Grafiken rendern, dann Ausgangslage herstellen ----
    const info = await A(async () => {
        const pad = n => String(n).padStart(2, '0'), wait = ms => new Promise(r => setTimeout(r, ms));
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        const shot = async id => { const el = document.getElementById(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(400); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7)); sun.setHours(0, 0, 0, 0);
        const own = club.name, A1 = 'FC Blauhöhe', B1 = 'TSV Grünwald';
        const plan = [[0, '15:00', own, A1], [1, '14:00', B1, own], [11, '15:00', own, B1], [12, '15:00', A1, own], [13, '15:00', own, A1], [14, '15:00', B1, own]];
        window._plan = plan.map(([w, time, h, g]) => { const d = new Date(sun); d.setDate(sun.getDate() + 7 * w); return `So, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}  ${time}  ${h} - ${g}`; });
        // Endstand
        window._origErg = val('in-erg-mode');
        setVal('season-input', window._plan.join('\n')); await importSeason();
        switchTab('post'); setVal('in-post-title', ''); applyNextKalenderToPost(); updateAllViews();
        // Bildausschnitt: Oberkörper statt Riesenkopf, freigestellt, anderer Spieler (im Labor ausgewählt)
        const placeXp = async (TPL, name, sc) => {
            const tpl = $(TPL), tab = tpl.closest('.template-container').id.replace('view-', '');
            if ($(`in-cutout-${tab}`)) $(`in-cutout-${tab}`).checked = true;
            setVal(`in-xp1-${tab}`, name); renderExtraPlayers(tab); updateAllViews(); await wait(250);
            const xp = $(`xp-${TPL}-1`); setElScale(xp, sc); setElOffset(xp, 0, 0); await wait(60);
            const k = tpl.getBoundingClientRect().width / tpl.offsetWidth, r = xp.querySelector('.xp-img').getBoundingClientRect(), t = tpl.getBoundingClientRect();
            setElOffset(xp, tpl.offsetWidth + 10 - (r.right - t.left) / k, tpl.offsetHeight + 8 - (r.bottom - t.top) / k);
            scheduleSave();
        };
        await placeXp('capture-post-feed', 'Andreas Müller', 3.0); await wait(400);
        const out = { own: getClubLogoSrc(), opp: (findOpponent(A1) || {}).img || '', oppName: A1, ownName: own, date: val('in-post-date'), time: val('in-post-time') };
        out.post = await shot('capture-post-feed');
        out.story = $('capture-post-story') ? await shot('capture-post-story') : null;
        // Kalender: Liste unter den Titel schieben, nur 5 Spiele (wirkt luftiger)
        switchTab('kalender'); updateAllViews(); await wait(300);
        { const L = $('out-kal-list-feed'), T = $('out-kal-title-feed').closest('.draggable-text'), lr = L.getBoundingClientRect(), tr = T.getBoundingClientRect(), sc = lr.width / L.offsetWidth || 1;
          const need = (tr.bottom - lr.top) / sc + 12; if (need > 0) { const o = getElOffset(L); setElOffset(L, o.x, o.y + need); } scheduleSave(); }
        setVal('kal-date-6', ''); setVal('kal-date-5', ''); updateKalender();
        out.kal = await shot('capture-kalender-feed');
        switchTab('ergebnis'); setErgMode('countdown'); setVal('erg-cd-date', iso(sun)); updateAllViews(); out.cd = await shot('capture-ergebnis-feed');
        setErgMode(window._origErg || 'ergebnis');
        out.days = Math.round((sun - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
        // Ausgangslage: kein Spielplan, leerer Kalender, alte Ankündigung (Auswärts, anderer Gegner)
        season = []; renderSeasonPreview?.();
        for (let i = 1; i <= KAL_MAX; i++) { setVal(`kal-date-${i}`, ''); setVal(`kal-time-${i}`, ''); setVal(`kal-opp-${i}`, ''); }
        updateKalender();
        setVal('in-post-venue', 'auswaerts'); setVal('in-post-opponent-select', B1); setVal('in-post-date', 'Sonntag, 08.11.'); setVal('in-post-time', '15:00 Uhr');
        updatePostFields?.(); updateAllDates?.(); updateMatchup?.(); updateAllViews();
        switchTab('kalender'); setSec('kalender', 'content'); setSplitFmt('feed');
        const sd = $('season-details'); if (sd) sd.open = true;
        setVal('season-input', '');
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return out;
    });
    console.log('Gegner-Wappen:', info.opp ? 'ja' : 'FEHLT', '| Datum', info.date, info.time, '| Tage bis Anpfiff', info.days, '| Story', !!info.story);
    if (PROBE) {
        fs.mkdirSync(path.join(DIR, 'probe5'), { recursive: true });
        for (const k of ['post', 'story', 'kal', 'cd']) if (info[k]) fs.writeFileSync(path.join(DIR, 'probe5', k + '.jpg'), Buffer.from(info[k].split(',')[1], 'base64'));
        await S(i => { stage.show('vs'); stage.vs(i.own, i.ownName, i.opp, i.oppName, `${i.date}<br><em>${i.time}</em>`); stage.vsGo(); setTimeout(() => { stage.vsHit(); stage.vsDate(); }, 600); }, info);
        await wait(1600); await pg.screenshot({ path: path.join(DIR, 'probe5', 'vs.png') });
        await A(() => { setSplitFmt('feed'); }); await S(() => { stage.show('vs', false); stage.show('demo'); }); await wait(800); await pg.screenshot({ path: path.join(DIR, 'probe5', 'start.png') });
        await ctx.close(); srv.close(); return;
    }
    await S(src => { stage.bg('hookbg', src); stage.bg('revbg', src); stage.bg('bgimg', src); }, info.post);
    await S(i => stage.vs(i.own, i.ownName, i.opp, i.oppName, `${i.date}<br><em>${i.time}</em>`), info);
    await wait(500);

    // ---- Aufnahme ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const TOTAL = 30, t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.55) => {
        await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel);
        await S(() => window.scrollTo(0, 0)); await wait(60);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(420);
        await S(sel => stage.fingerTo(sel), sel); await wait(160);   // nachzielen, falls das Layout noch nachgerutscht ist
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };
    const out = async () => { await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(300); };

    // 1 · Hook
    await S(() => { stage.show('hook'); stage.words('hooklines'); }); await wait(900);
    await S(() => stage.shake('hooklines')); await prog(); await wait(1500); await prog();
    await S(() => stage.anim('hooklines', 'zout')); await wait(260);
    // 2 · „Der Trick: 1 TIPP“
    await S(() => { stage.flash(); stage.show('hook', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
    await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(600); await prog();
    await S(() => stage.anim('beatc', 'zout')); await wait(250);

    // 3 · Demo: Spielplan einfügen
    await S(() => { stage.show('beat', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.timer(true); stage.steps(1); stage.caption('Spielplan <em>1×</em> einfügen'); }); await wait(500);
    await show('#season-input', 1.45); await tap();
    for (let i = 0; i < 6; i++) { await A(i => { const t = $('season-input'); t.value = window._plan.slice(0, i + 1).join('\n'); t.scrollTop = 999; }, i); await wait(110); }
    await wait(350); await prog();
    await S(() => { stage.steps(2); stage.caption('Erkannt: <em>6 Spiele</em> ✅'); });
    await show('#season-details button[onclick="importSeason()"]', 1.5); await tap();
    await A(async () => { await importSeason(); updateAllViews(); }); await wait(300);
    await out(); await wait(900); await prog();

    // Ankündigung: nächsten Termin übernehmen
    await S(() => { stage.steps(3); stage.caption('Ab dann: <em>übernehmen</em>'); });
    await A(() => { switchTab('post'); setSec('post', 'content'); setSplitFmt('feed'); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(1100);
    await show('button[onclick="applyNextKalenderToPost()"]', 1.5); await tap();
    await A(() => { applyNextKalenderToPost(); updateAllViews(); }); await wait(300);
    await out();
    await S(() => { stage.stepsDone(); stage.caption('Alles <em>drin</em> ✅'); }); await wait(1300); await prog();
    await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
    await A(() => openShareSheet()); await wait(450);
    await S(() => { stage.timer(false); stage.fingerOff(); }); await wait(600); await prog();
    await S(() => { stage.caption(''); document.getElementById('cam').style.transformOrigin = '180px 190px'; document.getElementById('cam').classList.remove('zin'); stage.dive(true); }); await wait(380);

    // 4 · VS-Clash
    await S(() => { stage.flash(); stage.steps(0); stage.show('demo', false); stage.show('vs'); stage.vsGo(); }); await A(() => closeShareSheet());
    await wait(540); await S(() => stage.vsHit()); await wait(450); await S(() => stage.vsDate()); await wait(1400); await prog();

    // 5 · Fertiger Post + Countdown
    await S(([src, n]) => { stage.flash(); stage.ring(); stage.show('vs', false); stage.show('reveal'); stage.words('boom'); stage.anim('boom', 'glitch'); stage.hero(src); setTimeout(() => stage.cd(n), T(650)); }, [info.post, info.days]);
    await wait(450); await S(() => stage.shake('boom')); await wait(2200); await prog();

    // 6 · Montage
    await S(() => stage.wipe()); await wait(420);
    const items = [];
    items.push([info.kal, '📅 Nächste Spiele'], [info.cd, '⏳ Countdown'], [info.post, '📣 Ankündigung']);
    await S(it => { stage.show('reveal', false); stage.show('montage'); stage.words('mhead'); stage.carousel(it); }, items);
    await wait(900); await prog();
    for (let k = 1; k < items.length; k++) { await S(k => stage.carGo(k), k); await wait(760); await prog(); }
    await wait(250);

    // 7 · Schluss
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
