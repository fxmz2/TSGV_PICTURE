// Tutorial „So einfach geht Match-Shot“ (ca. 90 s) – 1080 × 1920, 60 fps
//   node record8.js --probe   → Durchlauf in Echtzeit mit Standbildern (probe8/)
//   node record8.js           → Aufnahme (16× Zeitlupe)
// WICHTIG: Profil vorher sichern und danach zurückspielen (das Tutorial legt Spieler/Gegner/Sponsor an).
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, PROBE = process.argv.includes('--probe');
const OUT = process.argv.find(a => a.endsWith('.mp4')) || path.join(DIR, 'out', 'tutorial.mp4');
const TOTAL = 92, OF = 6;
let SLOW = 1;
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));

(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());   // nie hochladen
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage8.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Vorbereitung ----
    const info = await A(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        const pad = n => String(n).padStart(2, '0'), now = new Date(), sun = new Date(now); sun.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
        setVal('in-post-date', `Sonntag, ${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}.`); setVal('in-post-time', '15:00 Uhr'); updateAllDates?.();
        // Wand-Grafiken (je Reiter eine)
        const wall = [];
        for (const id of ['capture-post-feed', 'capture-story', 'capture-tor-feed', 'capture-ergebnis-feed', 'capture-kader-feed', 'capture-potm-feed', 'capture-eckball', 'capture-kalender-feed', 'capture-geburtstag-feed', 'capture-neuzugang-feed', 'capture-sponsor-feed', 'capture-wochenende-feed', 'capture-teamfoto-feed', 'capture-frei-feed']) {
            const el = $(id); if (!el) continue; switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(300);
            try { const c = await renderElementToCanvas(el); wall.push(c.toDataURL('image/jpeg', 0.8)); freeCanvas(c); } catch (e) {}
        }
        // Thomas Maier wird im Tutorial neu angelegt → vorher entfernen; Beispiel-Gegner/-Sponsor ebenso
        const i = stammdaten.players.findIndex(p => p.name === 'Thomas Maier'); if (i >= 0) stammdaten.players.splice(i, 1);
        stammdaten.opponents = stammdaten.opponents.filter(o => o.name !== 'SV Musterstadt');
        stammdaten.sponsors = stammdaten.sponsors.filter(o => o.name !== 'Autohaus Beispiel');
        await onStammdatenChanged('players'); await onStammdatenChanged('opponents'); await onStammdatenChanged('sponsors');
        // Kalender/Spielplan leeren (wird im Tutorial eingefügt)
        season = []; renderSeasonPreview?.();
        for (let k = 1; k <= KAL_MAX; k++) { setVal(`kal-date-${k}`, ''); setVal(`kal-time-${k}`, ''); setVal(`kal-opp-${k}`, ''); }
        updateKalender();
        const plan = [[0, '15:00', club.name, 'FC Blauhöhe'], [1, '14:00', 'TSV Grünwald', club.name], [11, '15:00', club.name, 'TSV Grünwald'], [12, '15:00', 'FC Blauhöhe', club.name], [13, '15:00', club.name, 'FC Blauhöhe'], [14, '15:00', 'TSV Grünwald', club.name]];
        window._plan = plan.map(([w, time, h, g]) => { const d = new Date(sun); d.setDate(sun.getDate() + 7 * w); return `So, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}  ${time}  ${h} - ${g}`; });
        // Wappen/Logo für Gegner und Sponsor (Zeichnungen der App, keine echten Vereine)
        const toPng = (uri, w, h) => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); res(c.toDataURL('image/png')); }; im.src = uri; });
        const crest = await toPng(demoCrestSvg('SV Musterstadt', '#c1121f', '#fdf0d5'), 400, 460);
        const logo = await toPng(demoSponsorSvg('Autohaus Beispiel', 'Ihr Partner vor Ort', '#1f5cf0'), 720, 240);
        // Markierungen für Finger-Ziele
        const sec = txt => [...document.querySelectorAll('#editor-stammdaten details > summary')].find(s => s.textContent.includes(txt));
        sec('Spieler & Trainer').id = 'sum-players'; sec('Gegner').id = 'sum-opp'; sec('Sponsoren').id = 'sum-spons';
        document.querySelectorAll('#editor-stammdaten details').forEach(d => d.open = false);
        const tb = t => [...document.querySelectorAll(`.tab-btn[data-tab="${t}"]`)].find(b => b.offsetParent) || document.querySelector(`.tab-btn[data-tab="${t}"]`);
        tb('stammdaten').id = 'tb-daten';
        const pos = [...$('new-player-position').options].map(o => o.value);
        window._pos = pos.find(v => /sturm/i.test(v)) || pos[pos.length - 1];
        window._placeXp = async (name, sc) => {
            const tpl = $('capture-post-feed'); if ($('in-cutout-post')) $('in-cutout-post').checked = true;
            setVal('in-xp1-post', name); renderExtraPlayers('post'); updateAllViews(); await wait(200);
            const xp = $('xp-capture-post-feed-1'); setElScale(xp, sc); setElOffset(xp, 0, 0); await wait(50);
            const k = tpl.getBoundingClientRect().width / tpl.offsetWidth, r = xp.querySelector('.xp-img').getBoundingClientRect(), t = tpl.getBoundingClientRect();
            setElOffset(xp, tpl.offsetWidth + 10 - (r.right - t.left) / k, tpl.offsetHeight + 8 - (r.bottom - t.top) / k);
        };
        switchTab('post'); setSec('post', 'design');
        window._xpSub = $('in-xp1-post').closest('details[data-section]')?.dataset.section;
        window._styleSub = document.querySelector('#editor-post [onclick^="applyStyle"]')?.closest('details[data-section]')?.dataset.section;
        window._layoutSub = document.querySelector('#editor-post [onclick^="applyLayout"]')?.closest('details[data-section]')?.dataset.section;
        setSec('post', 'content');
        switchTab('start'); document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
        return { wall, crest, logo, post: wall[0], pos: window._pos, subs: [window._xpSub, window._styleSub, window._layoutSub] };
    });
    console.log('Position:', info.pos, '| Unterbereiche:', info.subs.join(', '), '| Wand:', info.wall.length);
    const FOTO = path.join(DIR, 'tut_foto.png'), WAPPEN = path.join(DIR, 'tut_wappen.png'), LOGO = path.join(DIR, 'tut_logo.png');
    fs.writeFileSync(WAPPEN, Buffer.from(info.crest.split(',')[1], 'base64')); fs.writeFileSync(LOGO, Buffer.from(info.logo.split(',')[1], 'base64'));
    await S(src => { stage.bg('hookbg', src); stage.bg('bgimg', src); }, info.post);
    await S(w => stage.wall(w), info.wall);
    await wait(600);

    // ---- Aufnahme ----
    const frames = []; let FD = null, cdp = null;
    if (!PROBE) {
        cdp = await ctx.newCDPSession(pg);
        FD = path.join(os.tmpdir(), 'ms-reel-frames-tutorial'); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
        cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
        await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
        SLOW = 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    } else fs.mkdirSync(path.join(DIR, 'probe8'), { recursive: true });
    let snapN = 0; const snap = async name => { if (PROBE) await pg.screenshot({ path: path.join(DIR, 'probe8', `${String(++snapN).padStart(2, '0')}_${name}.jpg`), type: 'jpeg', quality: 70 }); };
    const t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.6) => {
        await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel);
        await S(() => window.scrollTo(0, 0)); await wait(80);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(560);
        await S(sel => stage.fingerTo(sel), sel); await wait(420);
        await S(sel => stage.fingerTo(sel), sel); await wait(150);
    };
    const point = async sel => { await A(sel => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await wait(60); await S(sel => stage.fingerTo(sel), sel); await wait(420); await S(sel => stage.fingerTo(sel), sel); await wait(120); };
    const tap = async () => { await S(() => stage.tap()); await wait(170); };
    const out = async () => { await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(320); };
    const cap = html => S(h => stage.caption(h), html);
    const type = async (id, text, ms = 55) => { for (let i = 1; i <= text.length; i++) { await A(([id, v]) => { const e = $(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, text.slice(0, i)]); await wait(ms); } };
    const chapter = async (n, ico, tit, sub, plain) => {
        await S(() => { stage.fingerOff(); stage.zoomTo(null); stage.caption(''); });
        await S(([n, of, ico, tit, sub]) => { stage.show('chap'); stage.chapter(n, of, ico, tit, sub); }, [n, OF, ico, tit, sub]); await wait(1350); await snap('kapitel' + n); await prog();
        await S(([n, of, plain]) => { stage.flash(); stage.show('chap', false); stage.chud(n, of, plain); }, [n, OF, plain]); await wait(250);
    };

    // 1 · Intro
    await S(() => { stage.white('out'); stage.intro(); }); await wait(1450); await snap('intro');
    await S(() => stage.introOut()); await wait(320);
    await S(() => { stage.flash(); stage.show('intro', false); stage.lines('hooklines', [{ cls: 'pov', text: 'TUTORIAL' }, { cls: 'big', text: 'So einfach geht *Match-Shot*' }, { cls: 'mid', text: 'Alles Wichtige in *90* *Sekunden* 👇' }]); stage.show('hook'); stage.words('hooklines'); });
    await wait(900); await S(() => stage.shake('hooklines')); await wait(1500); await snap('titel'); await prog();
    await S(() => stage.anim('hooklines', 'zout')); await wait(260);
    await S(() => { stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); }); await wait(300);

    // 2 · Spieler anlegen
    await chapter(1, '👤', 'Spieler <span class="o">anlegen</span>', 'Name, Position, Nummer & Foto', 'Spieler anlegen');
    await cap('Unten auf <em>Daten</em> tippen'); await wait(300);
    await point('#tb-daten'); await tap(); await A(() => { switchTab('stammdaten'); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(700); await snap('daten');
    await cap('<em>Spieler & Trainer</em> öffnen');
    await show('#sum-players', 1.5); await tap(); await A(() => { $('sum-players').parentElement.open = true; }); await wait(450); await out();
    await cap('Name <em>eintippen</em>');
    await show('#new-player-name', 1.65); await tap(); await type('new-player-name', 'Thomas Maier'); await wait(300); await prog();
    await cap('Position & <em>Nummer</em>');
    await point('#new-player-position'); await tap(); await A(p => { setVal('new-player-position', p); }, info.pos); await wait(450);
    await point('#new-player-number'); await tap(); await type('new-player-number', '9', 80); await wait(350); await snap('name');
    await cap('<em>Foto</em> auswählen 📷');
    await point('#new-player-img'); await tap(); await app().setInputFiles('#new-player-img', FOTO); await wait(650); await out();
    await cap('<em>Speichern</em> – fertig ✅');
    await show('[onclick="addPlayer()"]', 1.5); await tap(); await A(async () => { await addPlayer(); }); await wait(300); await out();
    const idx = await A(() => stammdaten.players.findIndex(p => p.name === 'Thomas Maier'));
    await A(i => document.querySelector(`[onclick="openPhotoDialog(${i})"]`)?.scrollIntoView({ block: 'center', behavior: 'instant' }), idx); await wait(900); await snap('gespeichert'); await prog();

    // 3 · Foto freistellen
    await chapter(2, '✂️', 'Foto <span class="o">freistellen</span>', 'Hintergrund weg per KI – direkt auf dem Handy', 'Foto freistellen');
    await cap('Fotos <em>öffnen</em> 📷');
    await show(`[onclick="openPhotoDialog(${idx})"]`, 1.6); await tap(); await A(i => openPhotoDialog(i), idx); await wait(450); await out(); await wait(400);
    await cap('Hintergrund weg – <em>per KI</em> ✂️');
    await show(`#photo-rows button[onclick="togglePhotoCutout('img')"]`, 1.5); await tap();
    await A(async () => { await togglePhotoCutout('img'); }); await wait(300); await out();
    await cap('Freigestellt <em>✓</em>'); await wait(1300); await snap('freigestellt'); await prog();
    await point('#photo-overlay [onclick="closePhotoDialog()"]'); await tap(); await A(() => closePhotoDialog()); await wait(350);

    // 4 · Gegner & Sponsoren
    await chapter(3, '🛡️', 'Gegner & <span class="o">Sponsoren</span>', 'mit Wappen und Logo', 'Gegner & Sponsoren');
    await cap('<em>Gegner</em> mit Wappen 🛡️');
    await show('#sum-opp', 1.5); await tap(); await A(() => { $('sum-opp').parentElement.open = true; }); await wait(400);
    await show('#new-opponent-name', 1.65); await tap(); await type('new-opponent-name', 'SV Musterstadt', 45);
    await point('#new-opponent-img'); await tap(); await app().setInputFiles('#new-opponent-img', WAPPEN); await wait(450);
    await point(`[onclick="addSimpleEntry('opponents')"]`); await tap(); await A(async () => { await addSimpleEntry('opponents'); }); await wait(350); await out();
    await A(() => { const r = [...document.querySelectorAll('#editor-stammdaten *')].find(e => e.children.length === 0 && e.textContent.trim() === 'SV Musterstadt'); r?.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await wait(800); await snap('gegner'); await prog();
    await cap('<em>Sponsor</em> mit Logo 🤝');
    await show('#sum-spons', 1.5); await tap(); await A(() => { $('sum-spons').parentElement.open = true; }); await wait(400);
    await show('#new-sponsor-name', 1.65); await tap(); await type('new-sponsor-name', 'Autohaus Beispiel', 40);
    await point('#new-sponsor-img'); await tap(); await app().setInputFiles('#new-sponsor-img', LOGO); await wait(450);
    await point(`[onclick="addSimpleEntry('sponsors')"]`); await tap(); await A(async () => { await addSimpleEntry('sponsors'); }); await wait(350); await out();
    await A(() => { const r = [...document.querySelectorAll('#editor-stammdaten *')].find(e => e.children.length === 0 && e.textContent.trim() === 'Autohaus Beispiel'); r?.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await wait(800); await snap('sponsor'); await prog();

    // 5 · Spielplan
    await chapter(4, '📅', 'Spiel<span class="o">plan</span>', 'Einmal einfügen – für die ganze Saison', 'Spielplan');
    await A(() => { switchTab('kalender'); setSec('kalender', 'content'); setSplitFmt('feed'); const sd = $('season-details'); if (sd) sd.open = true; document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(600);
    await cap('Spielplan <em>einfügen</em>');
    await show('#season-input', 1.45); await tap();
    for (let i = 0; i < 6; i++) { await A(i => { const t = $('season-input'); t.value = window._plan.slice(0, i + 1).join('\n'); t.scrollTop = 999; }, i); await wait(100); }
    await cap('Alle Spiele <em>erkannt</em> ✅');
    await show('#season-details button[onclick="importSeason()"]', 1.5); await tap(); await A(async () => { await importSeason(); updateAllViews(); }); await wait(300); await out(); await wait(1000); await snap('spielplan'); await prog();

    // 6 · Vorlagen & Design
    await chapter(5, '🎨', 'Vorlagen & <span class="o">Design</span>', 'Layouts, Stile, Beitrag oder Story', 'Vorlagen & Design');
    await A(() => { switchTab('post'); setSplitFmt('feed'); setSec('post', 'design'); if (window._xpSub) setSub('post', window._xpSub); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(700);
    await cap('Neuer Spieler: <em>sofort</em> drin');
    await show('#in-xp1-post', 1.55); await tap(); await A(() => { setVal('in-xp1-post', 'Thomas Maier'); renderExtraPlayers('post'); updateAllViews(); }); await wait(600); await out(); await wait(700); await snap('spieler-drin'); await prog();
    await cap('Layout <em>wechseln</em>');
    await A(() => { if (window._layoutSub) setSub('post', window._layoutSub); }); await wait(300);
    await show(`[onclick="applyLayout('post', 'player')"]`, 1.45); await tap(); await A(() => { applyLayout('post', 'player'); updateAllViews(); }); await wait(700);
    await point(`[onclick="applyLayout('post', 'poster')"]`); await tap(); await A(() => { applyLayout('post', 'poster'); updateAllViews(); }); await wait(750);
    await point(`[onclick="applyLayout('post', 'classic')"]`); await tap(); await A(async () => { applyLayout('post', 'classic'); await window._placeXp('Thomas Maier', 3.0); updateAllViews(); }); await wait(500); await out(); await wait(500); await snap('layout'); await prog();
    await cap('Design-Stil per <em>Tipp</em> ✨');
    await A(() => { if (window._styleSub) setSub('post', window._styleSub); }); await wait(300);
    await show(`[onclick="applyStyle('post', 'zeitung')"]`, 1.45); await tap(); await A(() => { applyStyle('post', 'zeitung'); updateAllViews(); }); await wait(700);
    await point(`[onclick="applyStyle('post', 'comic')"]`); await tap(); await A(() => { applyStyle('post', 'comic'); updateAllViews(); }); await wait(700);
    await point(`[onclick="applyStyle('post', 'neonnacht')"]`); await tap(); await A(() => { applyStyle('post', 'neonnacht'); updateAllViews(); }); await wait(800); await out(); await wait(500); await snap('stil'); await prog();
    await cap('Beitrag oder <em>Story</em>');
    await S(() => stage.fingerTo('#split-bar [data-fmt="story"]')); await wait(450); await tap(); await A(() => setSplitFmt('story')); await wait(1000); await A(() => setSplitFmt('feed')); await S(() => stage.fingerOff()); await wait(300); await snap('story');
    await cap('<em>14</em> Vorlagen, deine Daten');
    for (const t of ['tor', 'ergebnis', 'potm', 'geburtstag', 'wochenende', 'teamfoto']) { await A(t => { switchTab(t); setSplitFmt('feed'); document.querySelector('.sidebar')?.scrollTo(0, 0); }, t); await wait(520); }
    await snap('vorlagen'); await prog();

    // 7 · Teilen
    await chapter(6, '📲', '<span class="o">Teilen</span>', 'Bild, Story, Video & Text', 'Teilen');
    await A(() => { switchTab('post'); setSplitFmt('feed'); }); await wait(400);
    await cap('Teilen – <em>fertig</em> 📲');
    await S(() => stage.fingerTo('#split-actions .sa-share')); await wait(450); await tap(); await A(() => openShareSheet()); await wait(1700); await snap('teilen'); await prog();
    await S(() => stage.fingerOff()); await A(() => closeShareSheet());

    // 8 · Außerdem + Schluss
    await S(() => { stage.caption(''); stage.chud(0, 6, ''); stage.flash(); stage.show('demo', false); stage.info('Und <span class="o">außerdem:</span>', [['🔒', 'Deine Daten bleiben auf dem Handy', 'kein Konto, keine Installation – läuft im Browser'], ['👥', '3 Mannschaften in einer App', 'Erste, Zweite, Jugend – jede mit eigenen Inhalten'], ['🔄', 'Vereins-Sync', 'alle Helfer haben dieselben Spieler & Fotos'], ['🎬', 'Jede Grafik auch als Reel', 'per Knopfdruck animiert']]); });
    await wait(3000); await snap('info'); await prog();
    await S(() => { stage.show('wallL'); document.getElementById('wall').classList.add('on'); stage.flash(); stage.ring(); stage.show('info', false); stage.show('cta'); stage.progress(1, 3000); }); await wait(3500); await snap('cta');
    await S(() => stage.white('in')); await wait(320);

    if (PROBE) { await ctx.close(); srv.close(); console.log('Probe fertig'); return; }
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();
    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(FD, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FD, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-r', '60', '-movflags', '+faststart', OUT]);
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(1), 's');
})();
