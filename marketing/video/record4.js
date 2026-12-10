// Video 1b · Comic-Intro + Tor live. 1080 × 1920, 60 fps (Aufnahme in 8× Zeitlupe).
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, OUT = process.argv.find(a => a.endsWith('.mp4')) || path.join(DIR, 'out', 'reel-comic-tor.mp4');
let SLOW = 1;
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));

(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });   // Bühne 3× → echte 1080×1920
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage4.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    const assets = await A(async () => {
        const pad = n => String(n).padStart(2, '0'), wait = ms => new Promise(r => setTimeout(r, ms));
        const shot = async id => { const el = document.getElementById(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(350); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        const now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
        setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00'); updateAllDates?.();
        const out = { crest: getClubLogoSrc() };
        for (const id of ['capture-post-feed', 'capture-story', 'capture-ergebnis-feed', 'capture-potm-feed']) out[id] = await shot(id);
        const k = new Date(Date.now() - 23 * 60000), wd = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][now.getDay()];
        setVal('in-post-date', `${wd}, ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`); setVal('in-post-time', `${pad(k.getHours())}:${pad(k.getMinutes())}`); updateAllDates?.();
        const pl = stammdaten.players.filter(p => !p.group || p.group === 'Spieler').map(p => p.name);
        window._scorer = pl.includes('Thomas Kraus') ? 'Thomas Kraus' : pl[0];
        window._start = pl.find(n => n !== window._scorer);
        switchTab('tor'); setVal('in-tor-player', window._scorer); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', `${liveMinute() || 23}. Min`); setVal('in-tor-kind', 'Kopfball'); updateAllViews();
        out.tor = await shot('capture-tor-feed');
        switchTab('tor'); setSec('tor', 'content'); setSplitFmt('feed');
        setVal('in-tor-player', window._start); setVal('in-tor-score', '0 : 0'); setVal('in-tor-minute', ''); updateAllViews(); updateLiveMinute?.();
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return out;
    });
    await S(a => { stage.bg('revbg', a.tor); stage.bg('bgimg', a.tor); document.getElementById('phImg').src = a.tor; document.getElementById('phCrest').src = a.crest; }, assets);
    await wait(500);

    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const TOTAL = 34, t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.55) => {
        await A(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' }), sel);
        await S(() => { window.scrollTo(0, 0); }); await wait(60);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(480);
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };
    const say = async (id, text, ms = 34) => { await S(([id, text, ms]) => { window._say = comic.type(id, text, ms); }, [id, text, ms]); await wait([...text].length * ms + 120); };

    // ===== COMIC =====
    await S(() => { stage.show('comic'); comic.panel('pA'); }); await wait(250);
    await say('nboxA', 'Sonntag, 15:23 · Sportplatz Lilaheim', 26);
    await S(() => comic.kick()); await wait(900);
    await S(() => { comic.goal(); stage.flash(); stage.shake('pA'); }); await wait(1300); await prog();
    // Jubel
    await S(() => { comic.panel('pB'); comic.fan('svgA', 'e-cheer p-up'); comic.fan('svgB', 'e-cheer p-up'); comic.box('fanA', 'jump', true); comic.box('fanB', 'jump', true); document.getElementById('bubB').classList.add('big'); });
    await wait(200); await say('bubB', 'TOOOOR! 🙌', 40); await wait(700); await prog();
    // BZZ – Blick aufs Handy
    await S(() => { comic.box('fanA', 'jump', false); comic.box('fanB', 'jump', false); comic.hide('bubB'); comic.fan('svgB', 'e-smile turnL'); comic.fan('svgA', 'e-smile p-phone look'); comic.pop('bzz'); comic.box('fanA', 'shake', true); }); await wait(700);
    await S(() => { comic.fan('svgA', 'e-shock p-phone look'); comic.box('fanA', 'shake', false); }); await wait(150);
    await say('bubA', 'Warte… das Tor ist *SCHON* auf Insta?! 😳', 30); await wait(650); await prog();
    // Handy groß
    await S(() => { comic.panel('pC'); comic.pop('bigphone'); }); await wait(500);
    await S(() => { comic.likes(87); comic.pop('wow'); }); await wait(1700); await prog();
    // Auflösung
    await S(() => { comic.panel('pB'); comic.hide('bubA'); comic.hide('bzz'); document.getElementById('bzz').classList.remove('on'); document.getElementById('bubB').classList.remove('big'); comic.fan('svgA', 'e-shock p-phone turnR'); comic.fan('svgB', 'e-smug turnL'); }); await wait(250);
    await say('bubB', 'Klar! Lilaheim hat doch *Match-Shot* 😎', 30); await wait(450);
    await say('bubA', 'In 10 Sekunden?! 🤯', 34); await wait(800); await prog();
    // Übergang: Zoom durch → „So geht's in 10 SEK 👇“
    await S(() => stage.anim('pB', 'zout')); await wait(260);
    await S(() => { stage.flash(); stage.show('comic', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
    await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(600); await prog();
    await S(() => stage.anim('beatc', 'zout')); await wait(250);

    // ===== DEMO =====
    await S(() => { stage.show('beat', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.timer(true); stage.steps(1); stage.caption('Torschütze <em>antippen</em>'); }); await wait(350);
    await show('#in-tor-player'); await tap();
    await A(() => { setVal('in-tor-player', window._scorer); updateTor(); updateCaption('tor'); }); await wait(600); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(250);
    await S(() => { stage.steps(2); stage.caption('<em>+1</em> → Spielstand ✅'); });
    await show('.tor-live .us', 1.6); await tap();
    await A(() => bumpScore(true)); await wait(650); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(250);
    await S(() => { stage.steps(3); stage.caption('Minute: <em>auto</em> 🤯'); });
    await show('#tor-min-now', 1.6); await tap();
    await A(() => { useLiveMinute(); setVal('in-tor-kind', 'Kopfball'); updateTor(); }); await wait(600); await prog();
    await S(() => { stage.fingerOff(); stage.zoomTo(null); stage.stepsDone(); }); await wait(300);
    await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
    await A(() => openShareSheet()); await wait(450);
    await S(() => { stage.timer(false); stage.fingerOff(); }); await wait(600); await prog();
    await S(() => { stage.caption(''); document.getElementById('cam').style.transformOrigin = '180px 190px'; document.getElementById('cam').classList.remove('zin'); stage.dive(true); }); await wait(380);

    // ===== ERGEBNIS =====
    await S(src => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.words('boom'); stage.anim('boom', 'glitch'); stage.hero(src); setTimeout(() => stage.confetti(), T(200)); }, assets.tor);
    await A(() => closeShareSheet());
    await wait(450); await S(() => stage.shake('boom')); await wait(1800); await prog();

    // ===== MONTAGE (kurz) =====
    await S(() => stage.wipe()); await wait(420);
    const items = [[assets['capture-post-feed'], '📣 Ankündigung'], [assets['capture-story'], '📋 Aufstellung', true], [assets['capture-ergebnis-feed'], '🏆 Ergebnis'], [assets['capture-potm-feed'], '⭐ Spieler des Spiels']];
    await S(it => { stage.show('reveal', false); stage.show('montage'); stage.words('mhead'); stage.carousel(it); }, items);
    await wait(800); await prog();
    for (let k = 1; k < items.length; k++) { await S(k => stage.carGo(k), k); await wait(600); await prog(); }
    await wait(200);

    // ===== SCHLUSS =====
    await S(nn => { stage.carBoom(nn); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, items.length - 1); await wait(380);
    await S(() => { stage.flash(); stage.ring(); stage.show('montage', false); stage.show('cta'); stage.progress(1, 2800); }); await wait(3600);
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    const fd = FD;
    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(fd, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(fd, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(1), 's');
})();
