// Video 4 · Ergebnis – in Bausteinen aufgenommen (1080 × 1920, 60 fps, 8× Zeitlupe):
//   node record6.js hookA | hookB | body <startSekunden> | short | --probe
// Danach: Version 2 = hookA + body, Version 3 = hookB + body, Version 1 = short
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, PART = process.argv[2] || 'body', P0 = parseFloat(process.argv[3] || '0');
const PROBE = PART === '--probe', OUT = path.join(DIR, 'out', `erg7-${PART}.mp4`);
const TOTAL = PART === 'short' ? 14 : 29;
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
    await pg.goto(`http://localhost:${PORT}/stage7.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Vorbereitung: alle Ergebnis-Varianten rendern, dann Ausgangslage „Halbzeit 1:0“ ----
    const info = await A(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        const tpl = $('capture-ergebnis-feed');
        const shot = async () => { updateAllViews(); await wait(350); const c = await renderElementToCanvas(tpl); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        setVal('in-post-venue', 'heim'); setVal('in-post-opponent-select', 'FC Blauhöhe'); updatePostFields?.(); updateMatchup?.();
        switchTab('ergebnis');
        if ($('in-cutout-ergebnis')) $('in-cutout-ergebnis').checked = true;
        setVal('in-xp1-ergebnis', 'Keiner'); renderExtraPlayers('ergebnis');
        const mv = m => [...$('erg-minute-1').options].map(o => o.value).find(v => parseInt(v, 10) === +m && !v.includes('+')) || '';
        const rows = document.querySelectorAll('#scorer-controls .scorer-row').length;
        window._goals = [['Thomas Kraus', mv(23)], ['Andreas Müller', mv(58)], ['Ralf Schneider', mv(81)]];
        const setGoals = n => { for (let i = 1; i <= rows; i++) { const g = window._goals[i - 1]; setVal(`erg-scorer-${i}`, g && i <= n ? g[0] : 'Keiner'); setVal(`erg-minute-${i}`, g && i <= n ? g[1] : ''); } };
        window._setGoals = setGoals;
        const out = {};
        // Wand im Hintergrund: je Reiter eine Grafik (Spieltag Sonntag, 15:00)
        { const pad = n => String(n).padStart(2, '0'), now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
          setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00 Uhr'); updateAllDates?.(); }
        out.wall = [];
        for (const id of ['capture-post-feed', 'capture-story', 'capture-tor-feed', 'capture-kader-feed', 'capture-potm-feed', 'capture-eckball', 'capture-kalender-feed', 'capture-geburtstag-feed', 'capture-neuzugang-feed', 'capture-sponsor-feed', 'capture-wochenende-feed', 'capture-teamfoto-feed', 'capture-frei-feed']) {
            const el = $(id); if (!el) continue;
            switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(300);
            try { const c = await renderElementToCanvas(el); out.wall.push(c.toDataURL('image/jpeg', 0.8)); freeCanvas(c); } catch (e) {}
        }
        switchTab('ergebnis');
        // Endergebnis 3:1 – Riesen-Ergebnis
        applyLayout('ergebnis', 'bigscore'); setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); setVal('in-ergebnis-score', '3 : 1'); setVal('in-ergebnis-text', 'Heimsieg!'); setGoals(3); updateErgebnis();
        out.final = await shot();
        // Halbzeit 1:0 – Anzeigetafel
        applyLayout('ergebnis', 'scoreboard'); setErgMode('halbzeit'); setVal('in-ergebnis-score', '1 : 0'); setVal('in-ergebnis-text', 'Weiter geht\'s!'); setGoals(1); updateErgebnis();
        out.half = await shot();
        // Absage – Stempel
        applyLayout('ergebnis', 'bigscore'); setErgMode('absage'); updateErgebnis(); out.cancel = await shot();
        // Countdown – klassisch
        applyLayout('ergebnis', 'classic'); setErgMode('countdown'); updateErgebnis(); out.cd = await shot();
        // Ausgangslage: Halbzeit-Post (1:0, Kraus 23'), Layout Riesen-Ergebnis
        applyLayout('ergebnis', 'bigscore'); setErgMode('halbzeit'); setVal('in-ergebnis-score', '1 : 0'); setVal('in-ergebnis-text', 'Weiter geht\'s!'); setGoals(1); updateErgebnis(); updateAllViews();
        setSec('ergebnis', 'content'); setSplitFmt('feed');
        document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return out;
    });
    if (PROBE) {
        fs.mkdirSync(path.join(DIR, 'probe6'), { recursive: true });
        for (const k of ['final', 'half', 'cancel', 'cd']) fs.writeFileSync(path.join(DIR, 'probe6', k + '.jpg'), Buffer.from(info[k].split(',')[1], 'base64'));
        await S(() => stage.show('demo')); await wait(900); await pg.screenshot({ path: path.join(DIR, 'probe6', 'start.png') });
        await ctx.close(); srv.close(); return;
    }
    await S(src => { stage.bg('hookbg', src); stage.bg('revbg', src); stage.bg('bgimg', src); }, info.final);
    await S(w => stage.wall(w), info.wall);
    await S(() => stage.lines('beatc', [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }]));
    await S(() => { document.querySelector('#beatc .huge').style.fontSize = '50px'; });
    await wait(500);

    // ---- Aufnahme ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, P0 / TOTAL + (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.65) => {
        await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel);
        await S(() => window.scrollTo(0, 0)); await wait(60);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(420);
        await S(sel => stage.fingerTo(sel), sel); await wait(160);
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };
    const out = async () => { await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(300); };
    const typeScore = async (txt) => { for (let i = 1; i <= txt.length; i++) { await A(v => { setVal('in-ergebnis-score', v); updateErgebnis(); }, txt.slice(0, i)); await wait(110); } };

    // Teaser: Ergebnis zuerst (aus Weiß – passt zum Loop-Ende)
    // Mini-Intro (Logo + Markenfarben) → fertige Grafik
    const teaser = async () => {
        await S(() => { stage.white('out'); stage.intro(); }); await wait(1450);
        await S(() => stage.introOut()); await wait(320);
        await S(() => { stage.flash(); stage.show('intro', false); });   // direkt in den Hook – kein Zwischenbild
    };
    const hook = async (lines, beat = true) => {
        await S(l => { stage.teaserAway(); stage.lines('hooklines', l); stage.show('hook'); stage.words('hooklines'); }, lines); await wait(380);
        await S(() => stage.show('teaser', false)); await wait(800);
        await S(() => stage.shake('hooklines')); await prog(); await wait(1500); await prog();
        await S(() => stage.anim('hooklines', 'zout')); await wait(260);
        if (!beat) return;
        await S(() => { stage.flash(); stage.show('hook', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
        await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(600); await prog();
        await S(() => stage.anim('beatc', 'zout')); await wait(250);
    };
    const HOOK_A = [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: 'Abpfiff. *3:1!*' }, { cls: 'mid', text: 'Du sitzt noch in der Kabine – und das Ergebnis ist *schon* *online* 🔥' }];
    const HOOK_B = [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Ergebnis erst am *Montag?* 😅' }, { cls: 'mid', text: 'Das geht *schneller.* Viel schneller.' }];

    const body = async (short) => {
        await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Endergebnis <em>antippen</em>'); }, short); await wait(450);
        if (!short) { await show('[data-erg-mode="ergebnis"]'); await tap(); }
        await A(() => { setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); updateErgebnis(); updateAllViews(); }); await wait(short ? 500 : 650); await prog();
        if (!short) await out();
        await S(() => { stage.steps(2); stage.caption('Spielstand: <em>3:1</em>'); });
        if (!short) { await show('#in-ergebnis-score', 1.7); await tap(); }
        await typeScore('3 : 1'); await A(() => { setVal('in-ergebnis-text', 'Heimsieg!'); updateErgebnis(); }); await wait(short ? 350 : 500); await prog();
        if (!short) await out();
        await S(() => { stage.steps(3); stage.caption('Torschützen <em>ergänzen</em> ⚽'); });
        if (!short) { await show('#erg-scorer-2', 1.6); await tap(); }
        await A(() => { window._setGoals(2); updateErgebnis(); }); await wait(short ? 300 : 450);
        await A(() => { window._setGoals(3); updateErgebnis(); updateAllViews(); }); await wait(short ? 400 : 550); await prog();
        if (!short) await out();
        await S(() => stage.stepsDone());
        await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
        await A(() => openShareSheet()); await wait(450);
        const secs = await S(() => document.getElementById('timer').textContent.replace(/[^\d,]/g, ''));
        await S(sh => { if (!sh) stage.timer(false); stage.fingerOff(); }, short); await wait(500); await prog();
        await S(() => { stage.caption(''); document.getElementById('cam').style.transformOrigin = '180px 190px'; document.getElementById('cam').classList.remove('zin'); stage.dive(true); }); await wait(380);
        // Ergebnis groß
        await S(([src, secs, short]) => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.lines('boom', [{ cls: '', text: '*3:1* – online ✅' }], 0, .1); stage.words('boom'); stage.anim('boom', 'glitch'); stage.hero(src); setTimeout(() => stage.confetti(), T(200)); setTimeout(() => stage.cd(short ? '✅ Beitrag <em>+</em> Story fertig' : `⏱ in <em>${secs} Sek.</em> gepostet`), T(700)); }, [info.final, secs, short]);
        await A(() => closeShareSheet());
        await wait(450); await S(() => stage.shake('boom')); await wait(short ? 1500 : 2100); await prog();
        return secs;
    };
    const ending = async (montage) => {
        if (montage) {
            await S(() => stage.wipe()); await wait(420);
            const items = [[info.half, '⏸️ Für die Halbzeit'], [info.cancel, '❌ Für Spielabsagen'], [info.cd, '⏳ Countdown bis Anpfiff'], [info.final, '🏁 Fürs Endergebnis']];
            await S(() => { stage.legend(['⏸️ Halbzeit', '❌ Absage', '⏳ Countdown', '🏁 Ergebnis']); stage.legendOn(0); });
            await S(it => { stage.show('reveal', false); stage.show('montage'); stage.lines('mhead', [{ cls: '', text: 'Eine Vorlage – *4* *Grafiken* 👇' }], 0, .1); document.getElementById('mhead').style.fontSize = '25px'; stage.words('mhead'); stage.carousel(it); }, items);
            await wait(900); await prog();
            for (let k = 1; k < items.length; k++) { await S(k => { stage.carGo(k); stage.legendOn(k); }, k); await wait(800); await prog(); }
            await wait(250);
            // „… und 13 weitere Vorlagen“
            await S(nn => { stage.carBoom(nn); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, items.length - 1); await wait(300);
            await S(names => { stage.flash(); stage.show('montage', false); stage.more(13, names); }, ['📣 Ankündigung', '📋 Aufstellung', '⚽ Tor', '👥 Kader', '⭐ Spieler des Spiels', '📅 Spielplan', '🎂 Geburtstag', '🆕 Neuzugang', '🤝 Sponsor', '📊 Wochenende', '📸 Teamfoto', '📐 Eckball-Taktik', '✏️ Freie Vorlage']);
            await wait(2300); await prog();
            await S(() => { stage.flash(); stage.ring(); stage.show('more', false); stage.show('cta'); stage.progress(1, 3000); }); await wait(3400);
        } else {
            await S(it => { stage.carousel(it); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, [[info.final, ''], [info.half, ''], [info.cancel, ''], [info.cd, '']]);
            await S(() => { stage.flash(); stage.ring(); stage.show('reveal', false); stage.show('cta'); stage.progress(1, 2600); }); await wait(2900);
        }
        await S(() => stage.white('in')); await wait(320);   // → Weiß = erstes Bild → nahtloser Loop
    };

    if (PART === 'hookA') { await teaser(); await hook(HOOK_A); }
    else if (PART === 'hookB') { await teaser(); await hook(HOOK_B); }
    else if (PART === 'body') { await body(false); await ending(true); }
    else if (PART === 'short') {
        await teaser();
        await hook([{ cls: 'big', text: 'Abpfiff → *online.*' }, { cls: 'mid', text: 'Endergebnis in *Sekunden* 🔥' }], false);
        const secs = await body(true); console.log('Stoppuhr kurz:', secs);
        await ending(false);
    }
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    const fd = FD;
    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(fd, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(fd, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-r', '60', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(2), 's');
})();
