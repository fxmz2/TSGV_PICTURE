// Comic-Intro (Leon & Max) je Video → danach folgt der Hauptteil aus record9 (v9-<video>-body.mp4)
//   node record10.js <video> [--probe]      video: tor | aufstellung | ankuendigung | ergebnis | wochenende
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, VID = process.argv[2], PROBE = process.argv.includes('--probe');
const OUT = path.join(DIR, `comic-${VID}.mp4`);
let SLOW = 1;
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));

// ---- Grafik fürs Handy im Comic (gleiche Gestaltung wie im Hauptteil) ----
const PREP = {
    tor: async () => {
        switchTab('tor'); if ($('in-cutout-tor')) $('in-cutout-tor').checked = true;
        setVal('in-tor-player', 'Thomas Kraus'); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', '23. Min'); setVal('in-tor-kind', 'Kopfball');
        applyLayout('tor', 'classic');
        const imf = $('img-tor-player-feed'); imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92);
        applyStyle('tor', 'neonnacht'); updateAllViews(); await window._wait(300);
        return window._shot('capture-tor-feed');
    },
    aufstellung: async () => {
        switchTab('story'); setVal('in-pitch-mode', 'photos'); $('cfg-show-numbers').checked = true; $('in-lineup-match').checked = true;
        setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews(); await window._wait(300);
        return window._shot('capture-story-feed');
    },
    ankuendigung: async () => {
        const pad = n => String(n).padStart(2, '0'), sun = new Date(window._sun); sun.setHours(0, 0, 0, 0);
        const own = club.name, A1 = 'FC Blauhöhe', B1 = 'TSV Grünwald';
        const plan = [[0, '15:00', own, A1], [1, '14:00', B1, own], [11, '15:00', own, B1]];
        setVal('season-input', plan.map(([w, time, h, g]) => { const d = new Date(sun); d.setDate(sun.getDate() + 7 * w); return `So, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}  ${time}  ${h} - ${g}`; }).join('\n')); await importSeason();
        switchTab('post'); setVal('in-post-title', ''); applyNextKalenderToPost(); updateAllViews();
        await window._placeXp('capture-post-feed', 'Andreas Müller', 3.0); await window._wait(400);
        return window._shot('capture-post-feed');
    },
    ergebnis: async () => {
        switchTab('ergebnis'); if ($('in-cutout-ergebnis')) $('in-cutout-ergebnis').checked = true;
        setVal('in-xp1-ergebnis', 'Keiner'); renderExtraPlayers('ergebnis');
        const mv = m => [...$('erg-minute-1').options].map(o => o.value).find(v => parseInt(v, 10) === +m && !v.includes('+')) || '';
        const G = [['Thomas Kraus', mv(23)], ['Andreas Müller', mv(58)], ['Ralf Schneider', mv(81)]];
        const rows = document.querySelectorAll('#scorer-controls .scorer-row').length;
        for (let k = 1; k <= rows; k++) { const g = G[k - 1]; setVal(`erg-scorer-${k}`, g ? g[0] : 'Keiner'); setVal(`erg-minute-${k}`, g ? g[1] : ''); }
        applyLayout('ergebnis', 'bigscore'); setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); setVal('in-ergebnis-score', '3 : 1'); setVal('in-ergebnis-text', 'Heimsieg!'); updateErgebnis();
        return window._shot('capture-ergebnis-feed');
    },
    wochenende: async () => {
        const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const sun = new Date(window._sun), sat = new Date(sun); sat.setDate(sun.getDate() - 1);
        const W = [['1. Herren', 'FC Blauhöhe', 'heim', iso(sun), '15:00', '3:1'], ['2. Herren', 'TSV Grünwald', 'auswaerts', iso(sun), '12:30', '1:1'], ['A-Jugend', 'FC Blauhöhe', 'auswaerts', iso(sat), '11:00', '0:2']];
        switchTab('wochenende');
        W.forEach((r, k) => { const i = k + 1; setVal(`wk-team-${i}`, r[0]); setVal(`wk-opp-${i}`, r[1]); setVal(`wk-venue-${i}`, r[2]); setVal(`wk-date-${i}`, r[3]); setVal(`wk-time-${i}`, r[4]); setVal(`wk-score-${i}`, r[5]); });
        const lf = $('out-wk-list-feed'); setElOffset(lf, getElOffset(lf).x, getElOffset(lf).y + 24);
        setWkMode('ergebnis'); setVal('in-wk-sub', 'VOM WOCHENENDE'); updateWochenende(); updateAllViews();
        return window._shot('capture-wochenende-feed');
    }
};

// ---- Geschichten ----
// Schritte: ['A', nbox, {score, burst, kick}] · ['say', id, text] · ['bzz'] · ['phone', cap, time, likes] · ['cheer', text] · ['smug'] · ['beat', lines]
const STORY = {
    tor: { nbox: 'Sonntag, 15:23 · Sportplatz Lilaheim', kick: true, score: '0 : 0', goal: ['1 : 0', 'TOOOR!'],
        cheer: 'TOOOOR! 🙌', q: null, shock: 'Warte… das Tor ist *SCHON* auf Insta?! 😳',
        cap: 'TOOOR! ⚽ Thomas Kraus trifft zum 1:0!', time: 'vor 8 Sek.', likes: [12, 87],
        a2: 'Klar! Lilaheim hat doch *Match-Shot* 😎', b2: 'In 10 Sekunden?! 🤯',
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*LIVE* *VOM* *PLATZ* 👇' }] },
    aufstellung: { nbox: 'Sonntag, 14:30 · noch 30 Min. bis Anpfiff', score: '0 : 0',
        q: 'Wer spielt heute eigentlich? 🤔', shock: 'Die Aufstellung ist *SCHON* online?! 😳',
        cap: 'Unsere Startelf gegen FC Blauhöhe 🔥 Heute 15 Uhr!', time: 'vor 2 Min.', likes: [9, 64],
        a2: 'Klar! Lilaheim hat doch *Match-Shot* 😎', b2: 'Sieht aus wie im TV! 📺',
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }] },
    ankuendigung: { nbox: 'Freitag, 19:30 · nach dem Training', score: null,
        q: 'Gegen wen spielen wir eigentlich am Sonntag? 🤔', shock: 'Steht *SCHON* alles auf Insta! 😳',
        cap: 'HEIMSPIEL 🏟️ Sonntag, 15 Uhr gegen FC Blauhöhe – kommt vorbei!', time: 'vor 1 Std.', likes: [21, 112],
        a2: 'Spielplan einmal rein – *Match-Shot* macht den Rest 😎', b2: 'Jede Woche?! 🤯',
        beat: [{ cls: 'mid', text: 'Der Trick:' }, { cls: 'huge', text: '*SPIELPLAN* *EINFÜGEN* 👇' }] },
    ergebnis: { nbox: 'Sonntag, 16:52 · Sportplatz Lilaheim', score: '2 : 1', goal: ['3 : 1', 'ABPFIFF!', true],
        cheer: '3:1!! SIEG! 🙌', q: null, shock: 'Das Ergebnis ist *SCHON* online?! 😳',
        cap: 'ENDERGEBNIS 🏁 3:1 gegen FC Blauhöhe – Heimsieg! 💜', time: 'vor 30 Sek.', likes: [15, 96],
        a2: 'Klar! Lilaheim hat doch *Match-Shot* 😎', b2: 'Bevor wir aus dem Stadion sind! 🤯',
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }] },
    wochenende: { nbox: 'Sonntag, 19:00 · der Spieltag ist durch', score: null,
        q: 'Wie haben eigentlich die Zweite und die A-Jugend gespielt? 🤔', shock: '*ALLE* Ergebnisse in einem Post?! 😳',
        cap: 'ERGEBNISSE vom Wochenende 📊 Danke an alle Teams – weiter geht\'s!', time: 'vor 5 Min.', likes: [18, 73],
        a2: 'Klar! Lilaheim hat doch *Match-Shot* 😎', b2: 'Für alle Mannschaften?! 🤯',
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*FREITAG* *&* *SONNTAG* 👇' }] }
};

(async () => {
    const st = STORY[VID]; if (!st) { console.log('Unbekanntes Video:', VID); process.exit(1); }
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage10.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);
    await A(() => {
        const wait = ms => new Promise(r => setTimeout(r, ms)); window._wait = wait;
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        window._shot = async id => { const el = $(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(380); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', 0.95); freeCanvas(c); return u; };
        window._placeXp = async (TPL, name, sc) => {
            const tpl = $(TPL), tab = tpl.closest('.template-container').id.replace('view-', '');
            if ($(`in-cutout-${tab}`)) $(`in-cutout-${tab}`).checked = true;
            setVal(`in-xp1-${tab}`, name); renderExtraPlayers(tab); updateAllViews(); await wait(250);
            const xp = $(`xp-${TPL}-1`); setElScale(xp, sc); setElOffset(xp, 0, 0); await wait(60);
            const k = tpl.getBoundingClientRect().width / tpl.offsetWidth, r = xp.querySelector('.xp-img').getBoundingClientRect(), tr = tpl.getBoundingClientRect();
            setElOffset(xp, tpl.offsetWidth + 10 - (r.right - tr.left) / k, tpl.offsetHeight + 8 - (r.bottom - tr.top) / k);
        };
        const pad = n => String(n).padStart(2, '0'), now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
        window._sun = sun;
        setVal('in-post-venue', 'heim'); setVal('in-post-opponent-select', 'FC Blauhöhe'); updatePostFields?.(); updateMatchup?.();
        setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00 Uhr'); updateAllDates?.();
    });
    const img = await app().evaluate(`(${PREP[VID].toString()})()`);
    const crest = await A(() => getClubLogoSrc());
    await S(([img, crest, st]) => { stage.bg('bgimg', img); comic.phone(img, crest, st.cap, st.time, st.likes[0]); comic.beat(st.beat); if (st.score) comic.score(st.score); else comic.noScore(); }, [img, crest, st]);
    await wait(500);
    if (PROBE) { fs.writeFileSync(path.join(DIR, `comic-${VID}-phone.jpg`), Buffer.from(img.split(',')[1], 'base64')); }

    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = PROBE ? 4 : 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const say = async (id, text, ms = 32) => { await S(([id, text, ms]) => { comic.type(id, text, ms); }, [id, text, ms]); await wait([...text].length * ms + 120); };

    // Panel A: Ort & Zeit (Tor: Schuss, Ergebnis: Abpfiff)
    await S(k => { if (!k) document.querySelector('#pA .ball').style.display = 'none'; stage.show('comic'); comic.panel('pA'); }, !!st.kick); await wait(250);
    await say('nboxA', st.nbox, 24);
    if (st.kick) { await S(() => comic.kick()); await wait(900); }
    else await wait(st.goal ? 500 : 700);
    if (st.goal) { await S(g => { comic.score(g[0], true); comic.burst(g[1], g[2]); document.querySelector('#pA .net').classList.add('bulge'); stage.flash(); stage.shake('pA'); }, st.goal); await wait(1300); }
    // Panel B: die Fans
    await S(() => comic.panel('pB')); await wait(150);
    if (st.cheer) {
        await S(() => { comic.fan('svgA', 'e-cheer p-up'); comic.fan('svgB', 'e-cheer p-up'); comic.box('fanA', 'jump', true); comic.box('fanB', 'jump', true); document.getElementById('bubB').classList.add('big'); });
        await wait(200); await say('bubB', st.cheer, 40); await wait(700);
        await S(() => { comic.box('fanA', 'jump', false); comic.box('fanB', 'jump', false); comic.hide('bubB'); document.getElementById('bubB').classList.remove('big'); });
    } else {
        await S(() => { comic.fan('svgA', 'e-smile'); comic.fan('svgB', 'e-smile turnL'); });
        await say('bubA', st.q, 30); await wait(650);
        await S(() => comic.hide('bubA'));
    }
    // BZZ – Blick aufs Handy
    await S(() => { comic.fan('svgB', 'e-smile turnL'); comic.fan('svgA', 'e-smile p-phone look'); comic.pop('bzz'); comic.box('fanA', 'shake', true); }); await wait(700);
    await S(() => { comic.fan('svgA', 'e-shock p-phone look'); comic.box('fanA', 'shake', false); }); await wait(150);
    await say('bubA', st.shock, 30); await wait(650);
    // Handy groß
    await S(() => { comic.panel('pC'); comic.pop('bigphone'); }); await wait(500);
    await S(n => { comic.likes(n); comic.pop('wow'); }, st.likes[1]); await wait(1700);
    // Auflösung
    await S(() => { comic.panel('pB'); comic.hide('bubA'); comic.hide('bzz'); document.getElementById('bzz').classList.remove('on'); comic.fan('svgA', 'e-shock p-phone turnR'); comic.fan('svgB', 'e-smug turnL'); }); await wait(250);
    await say('bubB', st.a2, 30); await wait(450);
    await say('bubA', st.b2, 34); await wait(800);
    // Übergang → Beat (wie Hook-Ende im Hauptteil)
    await S(() => stage.anim('pB', 'zout')); await wait(260);
    await S(() => { stage.flash(); stage.show('comic', false); stage.show('beat'); stage.words('beatc'); }); await wait(350);
    await S(() => { stage.anim('beatc', 'glitch'); stage.shake('beatc'); }); await wait(600);
    await S(() => stage.anim('beatc', 'zout')); await wait(250);
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(FD, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FD, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-r', '60', '-movflags', '+faststart', PROBE ? OUT.replace('.mp4', '-probe.mp4') : OUT]);
    fs.rmSync(FD, { recursive: true, force: true });
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(2), 's');
})();
