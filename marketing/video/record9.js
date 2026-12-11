// Alle Reels im Markenlook (stage9: Texte oben, App darunter – nichts überdeckt die App)
//   node record9.js <video> <teil> [startSekunden]      video: tor | aufstellung | ankuendigung | ergebnis | wochenende
//   teil: hookA | hookB | body | short | --probe
// Version 1 = short · Version 2 = hookA + body · Version 3 = hookB + body
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright'), serve = require('./server');
const DIR = __dirname, PORT = 8940, VID = process.argv[2], PART = process.argv[3] || 'body', P0 = parseFloat(process.argv[4] || '0');
const PROBE = PART === '--probe', OUT = path.join(DIR, `v9-${VID}-${PART}${process.argv.includes('--fast') ? '-fast' : ''}.mp4`);
let SLOW = 1;
const wait = ms => new Promise(r => setTimeout(r, ms * SLOW));
const ALL = { post: '📣 Ankündigung', story: '📋 Aufstellung', tor: '⚽ Tor', ergebnis: '🏁 Ergebnis', kader: '👥 Kader', potm: '⭐ Spieler des Spiels', kalender: '📅 Spielplan', geburtstag: '🎂 Geburtstag', neuzugang: '🆕 Neuzugang', sponsor: '🤝 Sponsor', wochenende: '📊 Wochenende', teamfoto: '📸 Teamfoto', eckball: '📐 Eckball-Taktik', frei: '✏️ Freie Vorlage' };
const others = (...ex) => Object.entries(ALL).filter(([k]) => !ex.includes(k)).map(([, v]) => v);

(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(DIR, 'profil'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', hasTouch: true, serviceWorkers: 'block' });
    await ctx.route('https://sync.match-shot.de/**', r => ['GET', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort());   // nie hochladen
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => d.accept());
    await pg.addInitScript(() => { if (location.pathname.includes('stage')) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = 3; }); });
    pg.on('pageerror', e => console.log('Seitenfehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/stage9.html`);
    const app = () => pg.frames().find(f => /index\.html/.test(f.url()));
    await wait(1500);
    await app().waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 });
    await wait(1200);
    const A = (fn, arg) => app().evaluate(fn, arg), S = (fn, arg) => pg.evaluate(fn, arg);

    // ---- Gemeinsame Vorbereitung: Helfer, Spieltag Sonntag 15:00, Wand (je Reiter eine Grafik) ----
    const wall = await A(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const t = document.getElementById('toast'); if (t) t.style.display = 'none';
        document.querySelectorAll('details').forEach(d => { if (/Vereins-Sync/.test(d.querySelector('summary')?.textContent || '')) d.style.display = 'none'; });   // Sync-Kennung nie im Video
        { const v = $('app-version-label'); const f = v?.parentElement; if (f) f.style.visibility = 'hidden'; }   // Fußzeile (Platzhalter) nicht im Video
        window._wait = wait;
        window._shot = async (id, q = 0.95) => { const el = $(id); switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(380); const c = await renderElementToCanvas(el); const u = c.toDataURL('image/jpeg', q); freeCanvas(c); return u; };
        window._placeXp = async (TPL, name, sc) => {   // Spieler freigestellt, Oberkörper unten rechts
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
        if ($('in-spon-text')) { setVal('in-spon-text', 'für eure tolle Unterstützung!'); updateSponsorPost?.(); }   // passt in die Breite
        { switchTab('tor'); applyLayout('tor', 'classic'); const imf = $('img-tor-player-feed'); if (imf) { imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92); } const ims = $('img-tor-player'); if (ims) { ims.style.left = '175px'; ims.style.top = '405px'; setElScale(ims, 0.9); } }   // Name frei
        { switchTab('kalender'); const L = $('out-kal-list-feed'); if (L) { const o = getElOffset(L); setElOffset(L, o.x, o.y - 55); } ['4', '5', '6'].forEach(k => setVal('kal-date-' + k, '')); updateKalender?.(); }   // 3 Spiele, Spieler verdecken nichts
        const out = [];
        for (const id of ['capture-post-feed', 'capture-story', 'capture-tor-feed', 'capture-kader-feed', 'capture-potm-feed', 'capture-eckball', 'capture-kalender-feed', 'capture-geburtstag-feed', 'capture-neuzugang-feed', 'capture-sponsor-feed', 'capture-wochenende-feed', 'capture-teamfoto-feed', 'capture-frei-feed', 'capture-ergebnis-feed']) {
            if (!$(id)) continue;
            try { out.push(await window._shot(id, 0.8)); } catch (e) {}
        }
        return out;
    });

    // ---- Videos ----
    const V = {};

    // ========== 1 · TOR ==========
    V.tor = {
        total: 27,
        hookA: [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: 'Tor in der *23.* Minute ⚽' }, { cls: 'mid', text: 'Der Post ist online, *bevor* der Jubel vorbei ist 🔥' }],
        hookB: [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Tor-Post erst am *Montag?* 😅' }, { cls: 'mid', text: 'Das geht *live.* Direkt vom Platz.' }],
        short: [{ cls: 'big', text: 'Tor → *online.*' }, { cls: 'mid', text: 'Live-Post in *Sekunden* ⚽' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*LIVE* *VOM* *PLATZ* 👇' }],
        prep: () => A(async () => {
            const pad = n => String(n).padStart(2, '0'), now = new Date(), out = {};
            window.liveMinute = () => 23;   // Aufnahme läuft in Zeitlupe → Minute fest auf 23 (passt zur fertigen Grafik)
            const pl = stammdaten.players.filter(p => !p.group || p.group === 'Spieler').map(p => p.name);
            window._scorer = pl.includes('Thomas Kraus') ? 'Thomas Kraus' : pl[0];
            window._start = pl.find(n => n !== window._scorer);
            // Heute, Anstoß vor 23 Min. → Minute automatisch „23.“
            const k = new Date(Date.now() - 23 * 60000), wd = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][now.getDay()];
            setVal('in-post-date', `${wd}, ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`); setVal('in-post-time', `${pad(k.getHours())}:${pad(k.getMinutes())}`); updateAllDates?.();
            switchTab('tor'); if ($('in-cutout-tor')) $('in-cutout-tor').checked = true;
            setVal('in-tor-player', window._scorer); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', `${liveMinute() || 23}. Min`); setVal('in-tor-kind', 'Kopfball'); updateAllViews();
            // Sauberer Ausschnitt (im Labor geprüft): Spieler rechts unten, Name frei lesbar
            applyLayout('tor', 'classic');
            const imf = $('img-tor-player-feed'), ims = $('img-tor-player');
            imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92);
            ims.style.left = '175px'; ims.style.top = '405px'; setElScale(ims, 0.9);
            updateAllViews(); await window._wait(300);
            for (const st of ['zeitung', 'kraeftig', 'modern', 'retro']) { applyStyle('tor', st); await window._wait(250); out[st] = await window._shot('capture-tor-feed'); }
            applyStyle('tor', 'neonnacht'); await window._wait(250);
            out.main = await window._shot('capture-tor-feed'); out.mainS = await window._shot('capture-tor');
            switchTab('tor'); setSec('tor', 'content'); setSplitFmt('feed');
            setVal('in-tor-player', window._start); setVal('in-tor-score', '0 : 0'); setVal('in-tor-minute', ''); updateAllViews(); updateLiveMinute?.();
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.main,
        probeSel: ['#in-tor-player', '.tor-live .us', '#tor-min-now', '#split-actions .sa-share'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Torschütze <em>antippen</em>'); }, short); await wait(450);
            if (!short) { await show('#in-tor-player'); await tap(); }
            await A(() => { setVal('in-tor-player', window._scorer); updateTor(); updateCaption('tor'); updateAllViews(); }); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(2); stage.caption('<em>+1</em> → Spielstand ✅'); });
            if (!short) { await show('.tor-live .us', 1.6); await tap(); }
            await A(() => bumpScore(true)); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(3); stage.caption('Minute: <em>automatisch</em> 🤯'); });
            if (!short) { await show('#tor-min-now', 1.6); await tap(); }
            await A(() => { useLiveMinute(); setVal('in-tor-kind', 'Kopfball'); updateTor(); updateAllViews(); }); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.stepsDone(); stage.caption('Beitrag <em>UND</em> Story 🔥'); });
            await A(() => setSplitFmt('story')); await wait(short ? 700 : 950); await prog();
            await A(() => setSplitFmt('feed')); await wait(150);
            return h.share('*1:0* – online ✅', i.main, false);
        },
        mont: i => ({ head: 'Ein Tor – *4* *Looks* 👇', legend: ['📰 Zeitung', '💪 Kräftig', '✨ Modern', '📱 Story'], items: [[i.zeitung, '📰 Design-Stil Zeitung'], [i.kraeftig, '💪 Design-Stil Kräftig'], [i.modern, '✨ Design-Stil Modern'], [i.mainS, '📱 Auch als Story', true]], more: others('tor') }),
        shortItems: i => [[i.main, ''], [i.mainS, '', true], [i.zeitung, ''], [i.kraeftig, '']]
    };

    // ========== 2 · AUFSTELLUNG ==========
    V.aufstellung = {
        total: 29,
        hookA: [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: 'Aufstellung kommt *30* *Min.* vor Anpfiff 😰' }, { cls: 'mid', text: 'Kein Problem. *Post* *steht* – sogar als Reel 🎬' }],
        hookB: [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Aufstellung noch per *Paint?* 😅' }, { cls: 'mid', text: 'Das geht *schöner.* Und schneller.' }],
        short: [{ cls: 'big', text: 'Startelf → *online.*' }, { cls: 'mid', text: 'Post *+* Reel in Sekunden 🎬' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }],
        prep: () => A(async () => {
            const wait = window._wait;
            switchTab('story');
            const sel = () => [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none').map(r => r.querySelector('select'));
            window._form = val('formation-select');
            window._lineup = sel().map(s => s.value);
            const forms = [...$('formation-select').options].map(o => o.value);
            window._startForm = forms.find(f => f !== window._form && /^4/.test(f)) || forms.find(f => f !== window._form);
            setVal('in-pitch-mode', 'photos'); $('cfg-show-numbers').checked = true; $('in-lineup-match').checked = true;
            setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews();
            const out = {};
            out.persp = await window._shot('capture-story');
            setVal('in-pitch-mode', 'jerseys'); buildFormation(); out.jerseys = await window._shot('capture-story');
            setVal('in-pitch-mode', 'photos'); setVal('in-field-view-story', 'flat'); buildFormation(); out.flat = await window._shot('capture-story');
            setVal('in-field-view-story', 'persp'); setVal('in-team-size', '9'); setTeamSize('9'); buildFormation(); out.nine = await window._shot('capture-story');
            setVal('in-team-size', '11'); setTeamSize('11'); setVal('formation-select', window._form); buildFormation();
            sel().forEach((s, i) => { s.value = window._lineup[i] || ''; }); buildFormation();
            switchTab('story'); setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews(); await wait(400);
            if ($('in-vid-anim-story')) setVal('in-vid-anim-story', 'pop');
            try { await openVidOrder('story'); await vidPreset('rows', 'single'); closeVidOrder(); } catch (e) {}
            try {
                const el = $('capture-story');
                const { base, layers } = await renderVideoLayers(el, () => {});
                const blob = await recordVideo(base, layers, () => {}, videoOptions('story'));
                freeCanvas(base); layers.forEach(l => freeCanvas(l.canvas));
                out.reel = URL.createObjectURL(blob);
            } catch (e) { out.reelErr = e.message; }
            setVal('in-field-view-story', 'flat');
            setVal('formation-select', window._startForm); buildFormation();
            sel().forEach(s => { s.value = ''; }); buildFormation(); updateAllViews();
            setSec('story', 'content'); setSplitFmt('story');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            out.n = window._lineup.filter(Boolean).length;
            return out;
        }),
        bg: i => i.persp,
        probeSel: ['#formation-select', '#starter-controls .player-input-row select', '#in-field-view-story'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Formation <em>wählen</em>'); }, short); await wait(450);
            if (!short) { await show('#formation-select'); await tap(); }
            await A(() => { setVal('formation-select', window._form); buildFormation(); updateAllViews(); }); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(2); stage.caption('Spieler <em>antippen</em> ⚡'); stage.count(0); });
            const firstSel = '#starter-controls .player-input-row select';
            if (!short) { await show(firstSel, 1.5); await tap(); }
            const n = await A(() => [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none').length);
            for (let k = 0; k < n; k++) {
                await A(k => { const rows = [...document.querySelectorAll('#starter-controls .player-input-row')].filter(r => r.style.display !== 'none'); rows[k].querySelector('select').value = window._lineup[k] || ''; buildFormation(); }, k);
                await S(([k, n]) => stage.count(k, n), [k + 1, n]);
                if (k === 0 && !short) await out();
                await wait(short ? 110 : k < 2 ? 260 : 150);
            }
            await A(() => updateAllViews()); await wait(short ? 300 : 500); await prog();
            await S(() => { stage.steps(3); stage.caption('Schräg <em>wie im TV</em> 📺'); });
            if (!short) { await show('#in-field-view-story', 1.5); await tap(); }
            await A(() => { setVal('in-field-view-story', 'persp'); buildFormation(); updateAllViews(); }); await wait(450);
            if (!short) await out();
            await A(() => { setSec('story', 'content'); document.querySelector('.sidebar')?.scrollTo(0, 0); });
            await S(() => { stage.stepsDone(); stage.count(null); }); await wait(short ? 600 : 900); await prog();
            // Teilen → Video (Story)
            await S(() => { stage.caption('Und jetzt: <em>als Reel</em> 🎬'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
            await A(() => { openShareSheet(); const o = [...document.querySelectorAll('#share-card .share-opt.video')]; (o.find(x => /Story/.test(x.textContent)) || o[0])?.setAttribute('id', 'vid-story-opt'); }); await wait(900);
            await S(() => stage.fingerTo('#vid-story-opt')); await wait(420); await S(() => stage.fingerTo('#vid-story-opt')); await wait(200); await tap();
            const secs = await S(() => document.getElementById('timer').textContent.replace(/[^\d,]/g, ''));
            await S(sh => { if (!sh) stage.timer(false); stage.fingerOff(); }, short); await wait(450); await prog();
            await S(() => { stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
            await S(([url, short, secs]) => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.lines('boom', [{ cls: '', text: 'Startelf *als* *Reel* 🎬' }], 0, .1); document.getElementById('boom').style.fontSize = '30px'; stage.words('boom'); stage.anim('boom', 'glitch'); stage.heroVideo(url); setTimeout(() => stage.cd(short ? '✅ Bild <em>+</em> Reel fertig' : `⏱ in <em>${secs} Sek.</em> erstellt`), T(900)); setTimeout(() => stage.confetti(), T(3000)); }, [i.reel, short, secs]);
            await A(() => closeShareSheet());
            await wait(450); await S(() => stage.shake('boom')); await wait(short ? 3000 : 3500); await prog();
        },
        mont: i => ({ head: 'Eine Vorlage – *4* *Looks* 👇', legend: ['📺 Schräg', '👕 Trikots', '🔝 Von oben', '🧒 9er'], items: [[i.persp, '📺 Schräg wie im TV', true], [i.jerseys, '👕 Trikots mit Nummer', true], [i.flat, '🔝 Von oben', true], [i.nine, '🧒 Auch für die Jugend: 9er', true]], more: others('story') }),
        shortItems: i => [[i.persp, '', true], [i.jerseys, '', true], [i.flat, '', true], [i.nine, '', true]]
    };

    // ========== 3 · ANKÜNDIGUNG ==========
    V.ankuendigung = {
        total: 30,
        hookA: [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: 'Freitag, *18* *Uhr.*' }, { cls: 'mid', text: 'Die Ankündigung fürs Wochenende ist *längst* *fertig* 😎' }],
        hookB: [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Jede Woche Gegner & Datum *abtippen?* 😩' }, { cls: 'mid', text: 'Spielplan *einmal* rein – ab dann *übernehmen.*' }],
        short: [{ cls: 'big', text: 'Spieltag *angekündigt.*' }, { cls: 'mid', text: 'Gegner, Datum, Wappen: *automatisch* ✅' }],
        beat: [{ cls: 'mid', text: 'Der Trick:' }, { cls: 'huge', text: '*SPIELPLAN* *EINFÜGEN* 👇' }],
        prep: () => A(async () => {
            const wait = window._wait, pad = n => String(n).padStart(2, '0');
            const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            const sun = new Date(window._sun); sun.setHours(0, 0, 0, 0);
            const own = club.name, A1 = 'FC Blauhöhe', B1 = 'TSV Grünwald';
            const plan = [[0, '15:00', own, A1], [1, '14:00', B1, own], [11, '15:00', own, B1], [12, '15:00', A1, own], [13, '15:00', own, A1], [14, '15:00', B1, own]];
            window._plan = plan.map(([w, time, h, g]) => { const d = new Date(sun); d.setDate(sun.getDate() + 7 * w); return `So, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}  ${time}  ${h} - ${g}`; });
            const origErg = val('in-erg-mode');
            setVal('season-input', window._plan.join('\n')); await importSeason();
            switchTab('post'); setVal('in-post-title', ''); applyNextKalenderToPost(); updateAllViews();
            if (window._postLayout) applyLayout('post', window._postLayout);
            await window._placeXp('capture-post-feed', 'Andreas Müller', 3.0); await wait(400);
            const out = { own: getClubLogoSrc(), opp: (findOpponent(A1) || {}).img || '', oppName: A1, ownName: own, date: val('in-post-date'), time: val('in-post-time') };
            out.post = await window._shot('capture-post-feed');
            { // Wochenend-Vorschau (alle Mannschaften)
              const sat = new Date(sun); sat.setDate(sun.getDate() - 1);
              const W = [['1. Herren', A1, 'heim', iso(sun), '15:00'], ['2. Herren', B1, 'auswaerts', iso(sun), '12:30'], ['A-Jugend', A1, 'auswaerts', iso(sat), '11:00']];
              switchTab('wochenende'); W.forEach((r, k) => { const n = k + 1; setVal(`wk-team-${n}`, r[0]); setVal(`wk-opp-${n}`, r[1]); setVal(`wk-venue-${n}`, r[2]); setVal(`wk-date-${n}`, r[3]); setVal(`wk-time-${n}`, r[4]); setVal(`wk-score-${n}`, ''); });
              const lf = $('out-wk-list-feed'); setElOffset(lf, getElOffset(lf).x, getElOffset(lf).y + 24);
              setWkMode('vorschau'); setVal('in-wk-sub', 'AM WOCHENENDE'); updateWochenende(); updateAllViews();
              out.wk = await window._shot('capture-wochenende-feed'); switchTab('post'); }
            switchTab('kalender'); updateAllViews(); await wait(300);
            { const L = $('out-kal-list-feed'), o = getElOffset(L); setElOffset(L, o.x, o.y - 55); }   // 3 Spiele, Liste höher → Spieler verdecken nichts
            setVal('kal-date-6', ''); setVal('kal-date-5', ''); setVal('kal-date-4', ''); updateKalender();
            out.kal = await window._shot('capture-kalender-feed');
            switchTab('ergebnis'); applyLayout('ergebnis', 'classic'); setErgMode('countdown'); setVal('erg-cd-date', iso(sun)); updateAllViews(); out.cd = await window._shot('capture-ergebnis-feed');
            setErgMode(origErg || 'ergebnis');
            const now = new Date(); out.days = Math.round((sun - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
            // Ausgangslage: kein Spielplan, leerer Kalender, alte Ankündigung (auswärts, anderer Gegner)
            season = []; renderSeasonPreview?.();
            for (let k = 1; k <= KAL_MAX; k++) { setVal(`kal-date-${k}`, ''); setVal(`kal-time-${k}`, ''); setVal(`kal-opp-${k}`, ''); }
            updateKalender();
            setVal('in-post-venue', 'auswaerts'); setVal('in-post-opponent-select', B1); setVal('in-post-date', 'Sonntag, 08.11.'); setVal('in-post-time', '15:00 Uhr');
            updatePostFields?.(); updateAllDates?.(); updateMatchup?.(); updateAllViews();
            switchTab('kalender'); setSec('kalender', 'content'); setSplitFmt('feed');
            const sd = $('season-details'); if (sd) sd.open = true;
            setVal('season-input', '');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.post,
        probeSel: ['#season-input', '#season-details button[onclick="importSeason()"]'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await S(i => stage.vs(i.own, i.ownName, i.opp, i.oppName, `${i.date}<br><em>${i.time}</em>`), i);
            await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Spielplan <em>1×</em> einfügen'); }, short); await wait(500);
            if (!short) { await show('#season-input', 1.45); await tap(); }
            for (let k = 0; k < 6; k++) { await A(k => { const t = $('season-input'); t.value = window._plan.slice(0, k + 1).join('\n'); t.scrollTop = 999; }, k); await wait(short ? 70 : 110); }
            await wait(300); await prog();
            await S(() => { stage.steps(2); stage.caption('Erkannt: <em>6 Spiele</em> ✅'); });
            if (!short) { await show('#season-details button[onclick="importSeason()"]', 1.5); await tap(); }
            await A(async () => { await importSeason(); updateAllViews(); }); await wait(300);
            if (!short) await out();
            await wait(short ? 500 : 900); await prog();
            await S(() => { stage.steps(3); stage.caption('Ab dann: <em>übernehmen</em>'); });
            await A(() => { switchTab('post'); setSec('post', 'content'); setSplitFmt('feed'); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(short ? 700 : 1000);
            if (!short) { await show('button[onclick="applyNextKalenderToPost()"]', 1.5); await tap(); }
            await A(() => { applyNextKalenderToPost(); updateAllViews(); }); await wait(300);
            if (!short) await out();
            await S(() => { stage.stepsDone(); stage.caption('Gegner, Datum, Wappen: <em>drin</em> ✅'); }); await wait(short ? 900 : 1300); await prog();
            await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
            await A(() => openShareSheet()); await wait(450);
            await S(sh => { if (!sh) stage.timer(false); stage.fingerOff(); }, short); await wait(500); await prog();
            await S(() => { stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
            // VS-Clash
            await S(() => { stage.flash(); stage.steps(0); stage.show('demo', false); stage.show('vs'); stage.vsGo(); }); await A(() => closeShareSheet());
            await wait(540); await S(() => stage.vsHit()); await wait(450); await S(() => stage.vsDate()); await wait(short ? 1000 : 1400); await prog();
            await S(([src, n]) => { stage.flash(); stage.ring(); stage.show('vs', false); stage.show('reveal'); stage.lines('boom', [{ cls: '', text: 'Post *steht.* ✅' }], 0, .1); stage.words('boom'); stage.anim('boom', 'glitch'); stage.hero(src); setTimeout(() => stage.cd(`⏳ Noch <em>${n} ${n === 1 ? 'Tag' : 'Tage'}</em> bis Anpfiff`), T(650)); }, [i.post, i.days]);
            await wait(450); await S(() => stage.shake('boom')); await wait(short ? 1600 : 2200); await prog();
        },
        mont: i => ({ head: 'Ein Spielplan – *4* *Grafiken* 👇', legend: ['📣 Spiel', '📅 Spielplan', '⏳ Countdown', '📊 Alle Teams'], items: [[i.post, '📣 Ankündigung fürs Spiel'], [i.kal, '📅 Die nächsten Spiele'], [i.cd, '⏳ Countdown bis Anpfiff'], [i.wk, '📊 Alle Mannschaften']], more: others('post', 'kalender', 'wochenende') }),
        shortItems: i => [[i.post, ''], [i.kal, ''], [i.cd, ''], [i.wk, '']]
    };

    // ========== 4 · ERGEBNIS ==========
    V.ergebnis = {
        total: 29,
        hookA: [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: 'Abpfiff. *3:1!*' }, { cls: 'mid', text: 'Du sitzt noch in der Kabine – und das Ergebnis ist *schon* *online* 🔥' }],
        hookB: [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Ergebnis erst am *Montag?* 😅' }, { cls: 'mid', text: 'Das geht *schneller.* Viel schneller.' }],
        short: [{ cls: 'big', text: 'Abpfiff → *online.*' }, { cls: 'mid', text: 'Endergebnis in *Sekunden* 🔥' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }],
        prep: () => A(async () => {
            const shot = () => window._shot('capture-ergebnis-feed');
            switchTab('ergebnis');
            if ($('in-cutout-ergebnis')) $('in-cutout-ergebnis').checked = true;
            setVal('in-xp1-ergebnis', 'Keiner'); renderExtraPlayers('ergebnis');
            const mv = m => [...$('erg-minute-1').options].map(o => o.value).find(v => parseInt(v, 10) === +m && !v.includes('+')) || '';
            const rows = document.querySelectorAll('#scorer-controls .scorer-row').length;
            window._goals = [['Thomas Kraus', mv(23)], ['Andreas Müller', mv(58)], ['Ralf Schneider', mv(81)]];
            window._setGoals = n => { for (let k = 1; k <= rows; k++) { const g = window._goals[k - 1]; setVal(`erg-scorer-${k}`, g && k <= n ? g[0] : 'Keiner'); setVal(`erg-minute-${k}`, g && k <= n ? g[1] : ''); } };
            const out = {};
            applyLayout('ergebnis', 'bigscore'); setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); setVal('in-ergebnis-score', '3 : 1'); setVal('in-ergebnis-text', 'Heimsieg!'); window._setGoals(3); updateErgebnis();
            out.final = await shot();
            applyLayout('ergebnis', 'scoreboard'); setErgMode('halbzeit'); setVal('in-ergebnis-score', '1 : 0'); setVal('in-ergebnis-text', 'Weiter geht\'s!'); window._setGoals(1); updateErgebnis();
            out.half = await shot();
            applyLayout('ergebnis', 'classic'); setErgMode('absage'); updateErgebnis(); out.cancel = await shot();
            applyLayout('ergebnis', 'classic'); setErgMode('countdown'); updateErgebnis(); out.cd = await shot();
            applyLayout('ergebnis', 'bigscore'); setErgMode('halbzeit'); setVal('in-ergebnis-score', '1 : 0'); setVal('in-ergebnis-text', 'Weiter geht\'s!'); window._setGoals(1); updateErgebnis(); updateAllViews();
            setSec('ergebnis', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.final,
        probeSel: ['[data-erg-mode="ergebnis"]', '#in-ergebnis-score', '#erg-scorer-2'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            const typeScore = async (txt) => { for (let k = 1; k <= txt.length; k++) { await A(v => { setVal('in-ergebnis-score', v); updateErgebnis(); }, txt.slice(0, k)); await wait(110); } };
            await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Endergebnis <em>antippen</em>'); }, short); await wait(450);
            if (!short) { await show('[data-erg-mode="ergebnis"]'); await tap(); }
            await A(() => { setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); updateErgebnis(); updateAllViews(); }); await wait(short ? 500 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(2); stage.caption('Spielstand: <em>3:1</em>'); });
            if (!short) { await show('#in-ergebnis-score + .score-pick', 1.7); await tap(); }
            await typeScore('3 : 1'); await A(() => { setVal('in-ergebnis-text', 'Heimsieg!'); updateErgebnis(); }); await wait(short ? 350 : 500); await prog();
            if (!short) await out();
            await S(() => { stage.steps(3); stage.caption('Torschützen <em>ergänzen</em> ⚽'); });
            if (!short) { await show('#erg-scorer-2', 1.6); await tap(); }
            await A(() => { window._setGoals(2); updateErgebnis(); }); await wait(short ? 300 : 450);
            await A(() => { window._setGoals(3); updateErgebnis(); updateAllViews(); }); await wait(short ? 400 : 550); await prog();
            if (!short) await out();
            await S(() => stage.stepsDone());
            return h.share('*3:1* – online ✅', i.final, false);
        },
        mont: i => ({ head: 'Eine Vorlage – *4* *Grafiken* 👇', legend: ['⏸️ Halbzeit', '❌ Absage', '⏳ Countdown', '🏁 Ergebnis'], items: [[i.half, '⏸️ Für die Halbzeit'], [i.cancel, '❌ Für Spielabsagen'], [i.cd, '⏳ Countdown bis Anpfiff'], [i.final, '🏁 Fürs Endergebnis']], more: others('ergebnis') }),
        shortItems: i => [[i.final, ''], [i.half, ''], [i.cancel, ''], [i.cd, '']]
    };

    // ========== 5 · WOCHENENDE ==========
    V.wochenende = {
        total: 28,
        hookA: [{ cls: 'pov', text: 'POV:' }, { cls: 'big', text: '*3* Mannschaften. *1* Wochenende.' }, { cls: 'mid', text: 'Und *eine* Grafik für alle Spiele 🔥' }],
        hookB: [{ cls: 'pov', text: 'Ehrlich jetzt?' }, { cls: 'big', text: 'Für jede Mannschaft *einzeln* posten? 😵' }, { cls: 'mid', text: 'Eine Grafik *reicht.*' }],
        short: [{ cls: 'big', text: '*3* Teams. *1* Grafik.' }, { cls: 'mid', text: 'Vorschau *+* Ergebnisse ✅' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*FREITAG* *&* *SONNTAG* 👇' }],
        prep: () => A(async () => {
            const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            const sun = new Date(window._sun), sat = new Date(sun); sat.setDate(sun.getDate() - 1);
            const teams = ['1. Herren', '2. Herren', 'A-Jugend'];
            window._wk = [
                { team: teams[0], opp: 'FC Blauhöhe', venue: 'heim', date: iso(sun), time: '15:00', score: '3:1' },
                { team: teams[1], opp: 'TSV Grünwald', venue: 'auswaerts', date: iso(sun), time: '12:30', score: '1:1' },
                { team: teams[2], opp: 'FC Blauhöhe', venue: 'auswaerts', date: iso(sat), time: '11:00', score: '0:2' }];
            window._wkFill = (n, scores) => { window._wk.forEach((r, k) => { const i = k + 1; if (k >= n) return; setVal(`wk-team-${i}`, r.team); setVal(`wk-opp-${i}`, r.opp); setVal(`wk-venue-${i}`, r.venue); setVal(`wk-date-${i}`, r.date); setVal(`wk-time-${i}`, r.time); setVal(`wk-score-${i}`, scores ? r.score : ''); }); updateWochenende(); };
            const clear = () => { for (let k = 1; k <= WK_MAX; k++) { setVal(`wk-team-${k}`, ''); setVal(`wk-score-${k}`, ''); setVal(`wk-opp-${k}`, ''); setVal(`wk-venue-${k}`, 'heim'); setVal(`wk-date-${k}`, ''); setVal(`wk-time-${k}`, ''); } };
            switchTab('wochenende'); clear();
            const out = { teams };
            const lf = $('out-wk-list-feed'), ls = $('out-wk-list');
            setElOffset(lf, getElOffset(lf).x, getElOffset(lf).y + 24); setElScale(ls, 1.12); setElOffset(ls, getElOffset(ls).x, getElOffset(ls).y + 30);
            setWkMode('vorschau'); setVal('in-wk-sub', 'AM WOCHENENDE'); window._wkFill(3, false); updateAllViews();
            out.pre = await window._shot('capture-wochenende-feed'); out.preS = await window._shot('capture-wochenende');
            setWkMode('ergebnis'); setVal('in-wk-sub', 'VOM WOCHENENDE'); window._wkFill(3, true); updateAllViews();
            out.res = await window._shot('capture-wochenende-feed'); out.resS = await window._shot('capture-wochenende');
            // Ausgangslage: leer, Vorschau
            clear(); setWkMode('vorschau'); setVal('in-wk-sub', 'AM WOCHENENDE'); updateWochenende(); updateAllViews();
            switchTab('wochenende'); setSec('wochenende', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.res,
        probeSel: ['#wk-import-btn', '#wk-mode-btns button[data-wk-mode="ergebnis"]', '#wk-score-1'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await S(sh => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.steps(1); stage.caption('Freitag: Spiele <em>übernehmen</em>'); }, short); await wait(450);
            if (!short) { await show('#wk-import-btn', 1.45); await tap(); }
            for (let n = 1; n <= 3; n++) { await A(n => { window._wkFill(n, false); updateAllViews(); }, n); await wait(short ? 220 : 330); }
            await A(() => toast('✅ 3 Spiele aus den Ankündigungen übernommen')); await wait(short ? 400 : 600); await prog();
            if (!short) await out();
            await S(() => { stage.caption('<em>3</em> Teams – <em>1</em> Vorschau ✅'); }); await wait(short ? 800 : 1200); await prog();
            await S(() => { stage.steps(2); stage.caption('Sonntag: auf <em>Ergebnisse</em>'); });
            if (!short) { await show('#wk-mode-btns button[data-wk-mode="ergebnis"]', 1.6); await tap(); }
            await A(() => { setWkMode('ergebnis'); setVal('in-wk-sub', 'VOM WOCHENENDE'); updateWochenende(); updateAllViews(); }); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(3); stage.caption('Ergebnisse <em>eintragen</em> ⚽'); });
            if (!short) { await show('#wk-score-1 + .score-pick', 1.6); await tap(); }
            for (let k = 1; k <= 3; k++) { await A(k => { setVal(`wk-score-${k}`, window._wk[k - 1].score); updateWochenende(); }, k); await wait(short ? 260 : 380); }
            if (!short) await out();
            await A(() => updateAllViews()); await S(() => { stage.stepsDone(); stage.caption('Sieg, Remis, Niederlage: <em>farbig</em> 🟢⚪🔴'); }); await wait(short ? 900 : 1300); await prog();
            return h.share('*Alle* *Spiele.* *1* *Post.* ✅', i.res, false);
        },
        mont: i => ({ head: 'Ein Wochenende – *4* *Grafiken* 👇', legend: ['📣 Vorschau', '🏁 Ergebnisse', '📱 Story', '📱 Story'], items: [[i.pre, '📣 Freitag: Vorschau'], [i.res, '🏁 Sonntag: Ergebnisse'], [i.preS, '📱 Vorschau als Story', true], [i.resS, '📱 Ergebnisse als Story', true]], more: others('wochenende') }),
        shortItems: i => [[i.res, ''], [i.pre, ''], [i.resS, '', true], [i.preS, '', true]]
    };

    // ======================= Videos 6–12 =======================
    const HK = (pov, big, mid) => [{ cls: 'pov', text: pov }, { cls: 'big', text: big }, { cls: 'mid', text: mid }];
    const start = async (short, cap, timer = true) => { await S(([sh, cap, tm]) => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh && tm) stage.timer(true); stage.steps(1); stage.caption(cap); }, [short, cap, timer]); await wait(450); };
    const point = async sel => { await S(sel => stage.fingerTo(sel), sel); await wait(380); await S(sel => stage.fingerTo(sel), sel); await wait(120); };
    const cap = (n, c) => S(([n, c]) => { if (n === 'done') stage.stepsDone(); else if (n) stage.steps(n); stage.caption(c); }, [n, c]);
    const boomTo = (text, src, story, chip) => S(([text, src, story, chip]) => { stage.flash(); stage.ring(); stage.show('reveal'); stage.lines('boom', [{ cls: '', text }], 0, .1); document.getElementById('boom').style.fontSize = (n => n > 19 ? '25px' : n > 17 ? '27px' : n > 13 ? '32px' : '')(text.replace(/[*]/g, '').length); stage.words('boom'); stage.anim('boom', 'glitch'); stage.heroStory(story); stage.hero(src); if (chip) setTimeout(() => stage.cd(chip), T(600)); }, [text, src, story, chip]);
    const hideAll = () => S(() => ['poll', 'trioL', 'lock', 'rapid', 'sync', 'grid', 'reveal', 'demo'].forEach(x => stage.show(x, false)));

    // ---------- 6 · Umfrage Spieler des Spiels ----------
    V.potm = {
        total: 34, theme: 'sunset',
        hookA: HK('POV:', '*Die* *Fans* entscheiden 🗳️', 'Wer war euer *Spieler* *des* *Spiels?*'),
        hookB: HK('Ehrlich jetzt?', 'Null *Kommentare* unterm Post? 🦗', 'Lass die Fans *abstimmen.*'),
        short: [{ cls: 'big', text: 'Fans *stimmen* *ab* 🗳️' }, { cls: 'mid', text: 'Umfrage-Grafik in *Sekunden*' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }],
        prep: () => A(async () => {
            const out = {};
            switchTab('potm'); if ($('in-cutout-potm')) $('in-cutout-potm').checked = true;
            setVal('in-pb-sponsor-potm', ''); updateTabDesign?.('potm');
            applyStyle('potm', 'kraeftig');
            window._poll = ['Stefan Fuchs', 'Thomas Kraus', 'Andreas Müller', 'Ralf Schneider'];
            setVal('in-potm-mode', 'poll'); window._poll.forEach((n, k) => setVal(`in-potm-poll-${k + 1}`, n)); setVal('in-potm-poll-q', 'WER WAR EUER SPIELER DES SPIELS?'); updatePotm();
            out.pollF = await window._shot('capture-potm-feed'); out.pollS = await window._shot('capture-potm');
            setVal('in-potm-mode', 'single'); setVal('in-potm-player', 'Stefan Fuchs'); setVal('in-potm-text', '46 % der Stimmen'); updatePotm();
            out.win = await window._shot('capture-potm-feed'); out.winS = await window._shot('capture-potm');
            for (let k = 1; k <= 4; k++) setVal(`in-potm-poll-${k}`, 'Keiner');
            setVal('in-potm-player', 'Thomas Kraus'); setVal('in-potm-text', '2 Tore'); updatePotm(); updateAllViews();
            switchTab('potm'); setSec('potm', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.pollF,
        probeSel: ['#seg-in-potm-mode button[data-v="poll"]', '#in-potm-poll-1'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await start(short, 'Art: <em>Umfrage</em> 🗳️');
            if (!short) { await show('#seg-in-potm-mode button[data-v="poll"]', 1.6); await tap(); }
            await A(() => { setVal('in-potm-mode', 'poll'); updatePotm(); updateAllViews(); }); await wait(short ? 450 : 650); await prog();
            if (!short) await out();
            await S(() => { stage.steps(2); stage.caption('<em>4</em> Spieler antippen ⚡'); stage.count(0, 4); });
            if (!short) { await show('#in-potm-poll-1', 1.5); await tap(); }
            for (let k = 0; k < 4; k++) { await A(k => { setVal(`in-potm-poll-${k + 1}`, window._poll[k]); updatePotm(); }, k); await S(k => stage.count(k + 1, 4), k); if (k === 0 && !short) await out(); await wait(short ? 200 : 330); }
            await A(() => updateAllViews()); await wait(300); await prog();
            await S(() => { stage.steps(3); stage.caption('Story mit Platz für den <em>Sticker</em> ✅'); stage.count(null); });
            await A(() => setSplitFmt('story')); await wait(short ? 800 : 1200); await prog();
            await S(() => stage.stepsDone());
            await h.share('Die Fans *entscheiden* 🗳️', i.pollS, true);
            await S(() => { stage.flash(); stage.show('reveal', false); stage.poll('Die *Fans* stimmen ab 🗳️', 'WER WAR EUER SPIELER DES SPIELS?', [['A · Stefan Fuchs', 46], ['B · Thomas Kraus', 27], ['C · Andreas Müller', 18], ['D · Ralf Schneider', 9]]); }); await wait(550);
            await S(() => stage.pollGo()); await wait(1500); await S(() => stage.pollWin(0)); await wait(short ? 900 : 1300); await prog();
            await S(() => stage.show('poll', false)); await boomTo('*Player* *of* *the* *Match* 👑', i.win, false, '👑 Stefan Fuchs · <em>46 %</em>'); await wait(short ? 1500 : 2100); await prog();
        },
        mont: i => ({ head: 'Eine Umfrage – *4* *Grafiken* 👇', legend: ['🗳️ Umfrage', '📱 Story', '👑 Gewinner', '📱 Story'], items: [[i.pollF, '🗳️ Umfrage als Beitrag'], [i.pollS, '📱 Story mit Sticker-Platz', true], [i.win, '👑 Danach: der Gewinner'], [i.winS, '📱 Gewinner als Story', true]], more: others('potm') }),
        shortItems: i => [[i.win, ''], [i.pollS, '', true], [i.pollF, ''], [i.winS, '', true]]
    };

    // ---------- 7 · Euer Look ----------
    V.look = {
        total: 33, theme: 'electric',
        hookA: HK('POV:', 'Dein Verein. *Dein* *Look.*', 'Ein Tipp aufs Design – und alles sieht *anders* aus 🎨'),
        hookB: HK('Ehrlich jetzt?', 'Jede Grafik sieht *anders* aus? 😬', 'Einheitlich – und trotzdem *euer* *Stil.*'),
        short: [{ cls: 'big', text: '*6* Looks. *1* Grafik.' }, { cls: 'mid', text: 'Welcher passt zu euch? 👇' }],
        beat: [{ cls: 'mid', text: 'Neuer Look?' }, { cls: 'huge', text: '*ANTIPPEN.* 👇' }],
        prep: () => A(async () => {
            const out = {};
            switchTab('tor'); if ($('in-cutout-tor')) $('in-cutout-tor').checked = true;
            window.liveMinute = () => 23;
            setVal('in-tor-player', 'Thomas Kraus'); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', '23. Min'); setVal('in-tor-kind', 'Kopfball');
            applyLayout('tor', 'classic'); const imf = $('img-tor-player-feed'); imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92);
            const T = stammdaten.templates.filter(t => templateFits(t, 'feed')).map(t => t.id);
            window._bgs = T;
            const combos = [[T[0], 'neonnacht'], [T[1], 'zeitung'], [T[2], 'retro'], [T[3], 'trikot'], ['diagonal', 'kraeftig'], ['farbe', 'comic']];
            for (let k = 0; k < combos.length; k++) { applyStyle('tor', combos[k][1]); selectBg('tor', 'feed', combos[k][0]); updateAllViews(); await window._wait(300); out['L' + k] = await window._shot('capture-tor-feed'); }
            applyStyle('tor', 'neonnacht'); selectBg('tor', 'feed', T[0]); updateAllViews();
            setSec('tor', 'design'); window._styleSub = 'styles'; window._bgSub = 'design';
            setSec('tor', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.L0,
        probeSel: ['#editor-tor > .sec-tabs button[data-sec="design"]'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await start(short, 'Auf <em>Aussehen</em> tippen 🎨');
            if (!short) { await show('#editor-tor > .sec-tabs button[data-sec="design"]', 1.5); await tap(); }
            await A(() => { setSec('tor', 'design'); setSub?.('tor', window._styleSub); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(short ? 400 : 600); await prog();
            if (!short) await out();
            await cap(2, 'Design-Stil <em>antippen</em> ✨');
            if (!short) { await show(`[onclick="applyStyle('tor', 'zeitung')"]`, 1.45); await tap(); }
            await A(() => { applyStyle('tor', 'zeitung'); selectBg('tor', 'feed', window._bgs[1]); updateAllViews(); }); await S(() => stage.flash()); await wait(short ? 500 : 750);
            if (!short) { await point(`[onclick="applyStyle('tor', 'retro')"]`); await tap(); }
            await A(() => { applyStyle('tor', 'retro'); updateAllViews(); }); await S(() => stage.flash()); await wait(short ? 500 : 750); await prog();
            if (!short) await out();
            await cap(3, 'Hintergrund <em>wechseln</em> 🖼️');
            await A(() => { setSub?.('tor', window._bgSub); document.querySelector('.sidebar')?.scrollTo(0, 0); }); await wait(300);
            const bsel = await A(() => `#thumb-grid-tor-feed [data-bg="${window._bgs[2]}"]`);
            if (!short) { await show(bsel, 1.45); await tap(); }
            await A(() => { selectBg('tor', 'feed', window._bgs[2]); updateAllViews(); }); await S(() => stage.flash()); await wait(short ? 500 : 800); await prog();
            if (!short) await out();
            await S(() => stage.stepsDone());
            await h.share('*Dein* *Look.* ✅', i.L2, false);
            await S(() => stage.show('reveal', false));
            await S(l => stage.trio('Welcher Look passt zu *euch?*', l, 'Kommentiere <span class="kw">1</span>, <span class="kw">2</span> oder <span class="kw">3</span> 👇'), [i.L0, i.L1, i.L4]); await wait(short ? 1800 : 2600); await prog();
            await S(() => stage.show('trioL', false));
        },
        mont: i => ({ head: 'Noch mehr *Looks* 👇', legend: ['👕 Trikot', '💥 Comic', '💪 Kräftig', '📰 Zeitung'], items: [[i.L3, '👕 Trikot + eigener Hintergrund'], [i.L5, '💥 Comic + Farbfläche'], [i.L4, '💪 Kräftig + Diagonale'], [i.L1, '📰 Zeitung + Stadion']], more: ['🏟️ Klassisch', '✨ Modern', '💪 Kräftig', '📼 Retro', '◻️ Minimal', '⚡ Leuchten', '🌃 Neon-Nacht', '📰 Zeitung', '👕 Trikot', '💥 Comic'], moreLabel: 'Design-Stile' }),
        shortItems: i => [[i.L2, ''], [i.L0, ''], [i.L1, ''], [i.L5, '']]
    };

    // ---------- 8 · Sponsoren ----------
    V.sponsor = {
        total: 30, theme: 'night',
        hookA: HK('POV:', 'Der Sponsor fragt, wann sein *Logo* kommt 😅', 'Antwort: *auf* *jeder* *Grafik.*'),
        hookB: HK('Ehrlich jetzt?', 'Sponsor-Logos *vergessen?* 🙈', 'Ab jetzt sind sie *überall* dabei.'),
        short: [{ cls: 'big', text: 'Sponsoren *überall* *dabei* 🤝' }, { cls: 'mid', text: 'Danke-Post in *Sekunden*' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }],
        prep: () => A(async () => {
            const out = {};
            switchTab('sponsor'); setVal('in-spon-select', 'Burger House'); setVal('in-spon-text', 'für eure tolle Unterstützung!'); setVal('in-spon-extra', 'Hauptsponsor 2026/27'); setVal('in-spon-shape', 'circle'); updateSponsorPost(); updateAllViews();
            out.spon = await window._shot('capture-sponsor-feed'); out.sponS = await window._shot('capture-sponsor');
            // „Präsentiert von“ auf anderen Grafiken
            switchTab('tor'); if ($('in-cutout-tor')) $('in-cutout-tor').checked = true; window.liveMinute = () => 23;
            setVal('in-tor-player', 'Thomas Kraus'); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', '23. Min'); setVal('in-tor-kind', 'Kopfball');
            applyLayout('tor', 'classic'); const imf = $('img-tor-player-feed'); imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92);
            applyStyle('tor', 'kraeftig'); setVal('in-pb-sponsor-tor', 'Burger House'); updateTabDesign?.('tor'); updateAllViews();
            out.tor = await window._shot('capture-tor-feed');
            switchTab('potm'); setVal('in-potm-mode', 'single'); setVal('in-potm-player', 'Stefan Fuchs'); setVal('in-potm-text', '2 Tore · 1 Vorlage'); setVal('in-pb-sponsor-potm', 'Burger House'); updateTabDesign?.('potm'); updatePotm();
            out.potm = await window._shot('capture-potm-feed');
            switchTab('neuzugang'); setVal('in-new-mode', 'neuzugang'); onNewModeChange?.(); setVal('in-new-player', 'Bernd Weber'); setVal('in-new-from-select', 'TSV Grünwald'); updateNeuzugang();
            out.neu = await window._shot('capture-neuzugang-feed');
            // Ausgangslage
            switchTab('sponsor'); setVal('in-spon-select', 'Bier'); setVal('in-spon-extra', ''); setVal('in-spon-shape', 'rounded'); updateSponsorPost(); updateAllViews();
            setSec('sponsor', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.spon,
        probeSel: ['#in-spon-select', '#in-spon-extra', '#in-spon-shape'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await start(short, 'Sponsor <em>auswählen</em> 🤝');
            if (!short) { await show('#in-spon-select'); await tap(); }
            await A(() => { setVal('in-spon-select', 'Burger House'); updateSponsorPost(); updateAllViews(); }); await wait(short ? 500 : 700); await prog();
            if (!short) await out();
            await cap(2, 'Text <em>ergänzen</em> ✍️');
            if (!short) { await show('#in-spon-extra', 1.6); await tap(); }
            const t = 'Hauptsponsor 2026/27';
            for (let k = 2; k <= t.length; k += 2) { await A(v => { setVal('in-spon-extra', v); updateSponsorPost(); }, t.slice(0, k)); await wait(short ? 40 : 70); }
            await A(() => { setVal('in-spon-extra', 'Hauptsponsor 2026/27'); updateSponsorPost(); updateAllViews(); }); await wait(400); await prog();
            if (!short) await out();
            await cap(3, 'Logo im <em>Kreis</em> ⭕');
            if (!short) { await show('#in-spon-shape', 1.5); await tap(); }
            await A(() => { setVal('in-spon-shape', 'circle'); updateSponsorPost(); updateAllViews(); }); await wait(short ? 500 : 800); await prog();
            if (!short) await out();
            await S(() => stage.stepsDone());
            await h.share('Danke, *Burger* *House!* 🍔', i.spon, false);
        },
        mont: i => ({ head: 'Sponsoren – *überall* *dabei* 👇', legend: ['⚽ Tor', '⭐ POTM', '🆕 Neuzugang', '🙏 Danke'], items: [[i.tor, '⚽ „Präsentiert von“ beim Tor'], [i.potm, '⭐ … beim Spieler des Spiels'], [i.neu, '🆕 Logo-Leiste: Neuzugang'], [i.sponS, '🙏 Danke-Post als Story', true]], more: others('sponsor') }),
        shortItems: i => [[i.spon, ''], [i.tor, ''], [i.potm, ''], [i.neu, '']]
    };

    // ---------- 9 · Erinnerungen + Profil-Vorschau ----------
    V.erinnerung = {
        total: 33, theme: '',
        hookA: HK('POV:', 'Montag, 9 Uhr: „Habt ihr das *Ergebnis* gepostet?“ 💀', 'Nie wieder *vergessen.*'),
        hookB: HK('Ehrlich jetzt?', 'Schon wieder *vergessen* zu posten? 🙈', 'Match-Shot *erinnert* dich.'),
        short: [{ cls: 'big', text: 'Nie wieder *vergessen* 🔔' }, { cls: 'mid', text: 'Erinnerung *+* Profil-Vorschau' }],
        beat: [{ cls: 'mid', text: 'Der Trick:' }, { cls: 'huge', text: '*ERINNERUNGEN* 👇' }],
        prep: () => A(async (wall) => {
            const pad = n => String(n).padStart(2, '0'), sun = new Date(window._sun); sun.setHours(0, 0, 0, 0);
            const own = club.name, A1 = 'FC Blauhöhe', B1 = 'TSV Grünwald';
            const plan = [[0, '15:00', own, A1], [1, '14:00', B1, own], [11, '15:00', own, B1]];
            setVal('season-input', plan.map(([w, time, hh, g]) => { const d = new Date(sun); d.setDate(sun.getDate() + 7 * w); return `So, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}  ${time}  ${hh} - ${g}`; }).join('\n')); await importSeason();
            switchTab('post'); setVal('in-post-title', ''); applyNextKalenderToPost(); updateAllViews();
            await window._placeXp('capture-post-feed', 'Andreas Müller', 3.0); await window._wait(300);
            const out = { post: await window._shot('capture-post-feed'), crest: getClubLogoSrc() };
            const fri = new Date(sun); fri.setDate(sun.getDate() - 2);
            out.fri = `${['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'][fri.getDay()]}, ${fri.getDate()}. ${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][fri.getMonth()]}`;
            // Profil-Vorschau: bisher geteilte Beiträge (Video-Kopie)
            try { localStorage.removeItem(GRID_KEY); } catch (e) {}
            const thumb = src => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * im.height / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .72)); }; im.src = src; });
            const th = []; for (const img of wall.slice(2, 10)) th.push(await thumb(img));
            th.reverse().forEach((img, k) => rememberFeedShot(img, 'w' + k));
            out.gridImgs = wall.slice(2, 10);
            // Erinnerungen: noch aus
            localStorage.setItem(PUSH_KEY, JSON.stringify({ on: false, slots: ['ank', 'aufst', 'erg', 'woche'], days: ['so'] })); renderPushSettings();
            // Ankündigung zurück auf alten Stand
            setVal('in-post-venue', 'auswaerts'); setVal('in-post-opponent-select', B1); setVal('in-post-date', 'Sonntag, 08.11.'); setVal('in-post-time', '15:00 Uhr');
            updatePostFields?.(); updateAllDates?.(); updateMatchup?.(); updateAllViews();
            switchTab('start'); const d = $('push-body')?.closest('details'); if (d) d.open = true;
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }, wall),
        bg: i => i.post,
        probeSel: ['#push-save-btn', 'button[onclick="applyNextKalenderToPost()"]'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await start(short, 'Erinnerungen <em>einschalten</em> 🔔', false);
            if (!short) { await show('#push-save-btn', 1.45); await tap(); }
            await A(() => { localStorage.setItem(PUSH_KEY, JSON.stringify({ on: true, slots: ['ank', 'aufst', 'erg', 'woche'], days: ['so'] })); renderPushSettings(); toast('🔔 Erinnerungen eingeschaltet'); }); await wait(short ? 700 : 1100); await prog();
            if (!short) await out();
            // Freitag, 18 Uhr: Mitteilung
            await S(d => { stage.fingerOff(); stage.steps(2); stage.caption('Freitag, 18 Uhr: <em>Erinnerung</em> 📲'); stage.flash(); stage.show('demo', false); stage.lock(d, '18:00'); }, i.fri); await wait(600);
            await S(() => stage.notify('📣 Spieltag am Wochenende?', 'Jetzt die Ankündigung erstellen – SC Lilaheim gegen FC Blauhöhe.')); await wait(1300); await prog();
            await S(() => stage.fingerAt(stage.lockPos())); await wait(450); await tap();
            await S(() => stage.lockOpen()); await wait(380);
            await A(() => { switchTab('post'); setSec('post', 'content'); setSplitFmt('feed'); document.querySelector('.sidebar')?.scrollTo(0, 0); });
            await S(sh => { stage.flash(); stage.show('lock', false); stage.fingerOff(); stage.show('demo'); stage.anim('cam', 'zin'); if (!sh) stage.timer(true); stage.caption('Nächsten Termin <em>übernehmen</em>'); }, short); await wait(500);
            if (!short) { await show('button[onclick="applyNextKalenderToPost()"]', 1.5); await tap(); }
            await A(() => { applyNextKalenderToPost(); updateAllViews(); }); await wait(short ? 600 : 900); await prog();
            if (!short) await out();
            await cap(3, 'Teilen → <em>Profil-Vorschau</em> 🧩');
            await S(() => stage.fingerTo('#split-actions .sa-share')); await wait(500); await tap();
            await A(() => openShareSheet()); await wait(600);
            if (!short) { await point('#share-card .share-grid-btn'); await tap(); }
            await A(() => openGridPreview()); await wait(400);
            await S(() => { stage.fingerOff(); stage.zoomTo('#share-card .ig-grid', 1.25); }); await wait(short ? 1100 : 1700); await prog();
            await S(sh => { if (!sh) stage.timer(false); stage.zoomTo(null); stage.stepsDone(); }, short); await wait(400);
            await S(() => { stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
            await A(() => closeShareSheet());
            await S(([i, imgs]) => { stage.flash(); stage.steps(0); stage.show('demo', false); stage.grid('Alles aus *einem* *Guss* ✅', i.crest, 'sc_lilaheim', [i.post, ...imgs]); }, [{ crest: i.crest, post: i.post }, i.gridImgs]); await wait(short ? 1900 : 2600); await prog();
            await S(() => stage.show('grid', false)); await boomTo('Nie wieder *vergessen* 🔔', i.post, false, '🔔 Erinnerung → <em>Post</em> → fertig'); await wait(short ? 1400 : 2000); await prog();
        },
        mont: i => ({ head: 'Erinnerung für *jeden* *Post* 👇', legend: ['📣 Fr 18 Uhr', '📋 11 Uhr', '🏆 18 Uhr', '📊 Mo 18 Uhr'], items: [[i.post, '📣 Freitag 18 Uhr: Ankündigung'], [wall[1], '📋 Spieltag 11 Uhr: Aufstellung', true], [wall[13], '🏆 Spieltag 18 Uhr: Ergebnis'], [wall[10], '📊 Montag 18 Uhr: Wochenende']], more: others(), moreLabel: 'Vorlagen in der App' }),
        shortItems: i => [[i.post, ''], [wall[13], ''], [wall[10], ''], [wall[1], '', true]]
    };

    // ---------- 10 · Neuzugang / Spielervorstellung ----------
    V.neuzugang = {
        total: 33, theme: 'electric',
        hookA: HK('POV:', 'Transfer-*Bombe* im Amateurfußball 💣', '*HERE* *WE* *GO!* – und der Post ist schon raus.'),
        hookB: HK('Ehrlich jetzt?', 'Neue Spieler *nie* vorgestellt? 🤷', 'Stell sie vor – *wie* *die* *Profis.*'),
        short: [{ cls: 'big', text: '*HERE* *WE* *GO!* 🆕' }, { cls: 'mid', text: 'Neuzugang-Grafik in *Sekunden*' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*IN* *SEKUNDEN* 👇' }],
        prep: () => A(async () => {
            const out = {};
            switchTab('neuzugang'); if ($('in-cutout-neuzugang')) $('in-cutout-neuzugang').checked = true;
            applyStyle('neuzugang', 'neonnacht');
            setVal('in-new-mode', 'neuzugang'); onNewModeChange?.(); setVal('in-new-title', 'NEUZUGANG'); setVal('in-new-player', 'Bernd Weber'); setVal('in-new-from-select', 'TSV Grünwald'); setVal('in-new-from-text', '');
            $('in-new-show-number').checked = true; updateNumberInputs?.(); updateNeuzugang(); updateAllViews();
            out.neu = await window._shot('capture-neuzugang-feed'); out.neuS = await window._shot('capture-neuzugang');
            setVal('in-new-mode', 'vorstellung'); onNewModeChange?.(); setVal('in-new-title', 'UNSER TEAM'); setVal('in-new-text', 'Lerne unser Team kennen!');
            window._vor = window._vorNames;
            out.vor = [];
            for (const n of window._vor) { setVal('in-new-player', n); updateNeuzugang(); out.vor.push(await window._shot('capture-neuzugang-feed')); }
            // Ausgangslage
            setVal('in-new-mode', 'neuzugang'); onNewModeChange?.(); setVal('in-new-title', 'NEUZUGANG'); setVal('in-new-text', 'Herzlich willkommen im Team!');
            setVal('in-new-player', 'Keiner'); setVal('in-new-from-select', ''); $('in-new-show-number').checked = false; updateNumberInputs?.(); updateNeuzugang(); updateAllViews();
            setSec('neuzugang', 'content'); setSplitFmt('feed');
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.neu,
        probeSel: ['#in-new-player', '#in-new-from-select', '#in-new-show-number', 'button[onclick="openBulkDialog()"]'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await start(short, 'Spieler <em>antippen</em> 🆕');
            if (!short) { await show('#in-new-player'); await tap(); }
            await A(() => { setVal('in-new-player', 'Bernd Weber'); updateNeuzugang(); updateAllViews(); }); await wait(short ? 500 : 700); await prog();
            if (!short) await out();
            await cap(2, 'Kommt von: <em>Wappen</em> automatisch');
            if (!short) { await show('#in-new-from-select', 1.5); await tap(); }
            await A(() => { setVal('in-new-from-select', 'TSV Grünwald'); updateNeuzugang(); updateAllViews(); }); await wait(short ? 500 : 700); await prog();
            if (!short) await out();
            await cap(3, 'Nummer & Position: <em>aus</em> <em>den</em> <em>Daten</em> ✅');
            if (!short) { await show('#in-new-show-number', 1.5); await tap(); }
            await A(() => { $('in-new-show-number').checked = true; updateNumberInputs?.(); updateNeuzugang(); updateAllViews(); }); await wait(short ? 500 : 800); await prog();
            if (!short) await out();
            await S(() => { stage.stepsDone(); stage.caption('Ganzer Kader? <em>Auf</em> <em>einmal</em> 👥'); });
            if (!short) { await show('button[onclick="openBulkDialog()"]', 1.5); await tap(); await A(() => openBulkDialog()); await out(); await wait(1300); await A(() => closeBulkDialog()); await wait(250); }
            else { await wait(700); }
            await h.share('*HERE* *WE* *GO!* ✍️', i.neu, false);
            await S(() => stage.stamp('OFFICIAL ✅')); await wait(short ? 900 : 1300);
            await S(v => { stage.stampOff(); stage.flash(); stage.show('reveal', false); stage.rapid(v, 430); }, i.vor.map((s, k) => [s, '👋 ' + ['Ralf Schneider', 'Klaus Huber', 'Dieter Schmid', 'Wolfgang Schuster', 'Thomas Kraus'][k]])); await wait(430 * i.vor.length + 300); await prog();
            await S(() => stage.show('rapid', false));
        },
        mont: i => ({ head: 'Neuzugang – *4* *Grafiken* 👇', legend: ['🆕 Neuzugang', '📱 Story', '👋 Vorstellung', '👋 Vorstellung'], items: [[i.neu, '🆕 Neuzugang mit „Kommt von“'], [i.neuS, '📱 … und als Story', true], [i.vor[0], '👋 Spielervorstellung'], [i.vor[1], '👋 Für jeden im Kader']], more: others('neuzugang') }),
        shortItems: i => [[i.neu, ''], [i.neuS, '', true], [i.vor[0], ''], [i.vor[1], '']]
    };

    // ---------- 11 · Vereins-Sync / 3 Mannschaften ----------
    V.sync = {
        total: 31, theme: 'night',
        hookA: HK('POV:', 'Jeder Trainer hat *andere* Spielerfotos 😵', 'Ab jetzt: *ein* *Stand* für alle.'),
        hookB: HK('Ehrlich jetzt?', 'Fotos per *WhatsApp* hin und her? 📲', 'Der ganze Verein – *eine* *App.*'),
        short: [{ cls: 'big', text: 'Ganzer Verein. *Eine* *App.*' }, { cls: 'mid', text: '3 Mannschaften – *ein* *Stand*' }],
        beat: [{ cls: 'mid', text: 'So geht\'s' }, { cls: 'huge', text: '*VEREINS-SYNC* 👇' }],
        prep: () => A(async () => {
            const out = {}, wait = window._wait;
            const small = src => new Promise(res => { if (!src) return res(''); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 72; const x = c.getContext('2d'); const s = Math.max(72 / im.width, 72 / im.height); x.drawImage(im, (72 - im.width * s) / 2, 0, im.width * s, im.height * s); res(c.toDataURL('image/jpeg', .85)); }; im.onerror = () => res(''); im.src = src; });
            out.players = [];
            for (const n of ['Stefan Fuchs', 'Thomas Kraus', 'Andreas Müller', 'Ralf Schneider', 'Bernd Weber', 'Klaus Huber']) { const p = stammdaten.players.find(x => x.name === n); out.players.push([n, await small(p?.cutImg || p?.img)]); }
            out.crest = getClubLogoSrc();
            prefs.versionNames = { v1: '1. Herren', v2: '2. Herren', v3: 'A-Jugend' }; await savePrefs?.(); updateTeamChip?.();
            switchTab('post'); await window._placeXp('capture-post-feed', 'Andreas Müller', 3.0); updateAllViews(); await wait(300);
            out.t1 = await window._shot('capture-post-feed');
            const T = [['v2', 'TSV Grünwald', 'auswaerts', 'Sonntag, ' + val('in-post-date').replace(/^[^,]*, /, ''), '12:30 Uhr', 'Ralf Schneider'], ['v3', 'FC Blauhöhe', 'auswaerts', 'Samstag, ' + (d => { const x = new Date(window._sun); x.setDate(x.getDate() - 1); return `${String(x.getDate()).padStart(2, '0')}.${String(x.getMonth() + 1).padStart(2, '0')}.`; })(), '11:00 Uhr', 'Klaus Huber']];
            for (const [v, opp, venue, date, time, pl] of T) {
                await switchVersion(v); await wait(600); switchTab('post');
                setVal('in-post-venue', venue); setVal('in-post-opponent-select', opp); setVal('in-post-date', date); setVal('in-post-time', time); setVal('in-post-title', '');
                updatePostFields?.(); updateAllDates?.(); updateMatchup?.(); updateAllViews();
                await window._placeXp('capture-post-feed', pl, 3.0); await wait(300);
                out[v === 'v2' ? 't2' : 't3'] = await window._shot('capture-post-feed'); scheduleSave?.(); await wait(400);
            }
            await switchVersion('v1'); await wait(600); switchTab('post'); setSec('post', 'content'); setSplitFmt('feed'); updateTeamChip?.();
            document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0);
            return out;
        }),
        bg: i => i.t1,
        probeSel: ['#team-chip'],
        async body(short, i, h) {
            const { show, tap, out, prog } = h;
            await S(([p, c]) => { stage.show('beat', false); stage.show('hook', false); stage.sync('', p, c); stage.steps(1); stage.caption('Einer pflegt <em>Spieler</em> & <em>Fotos</em>'); stage.syncLab('📤 Hochladen', null); }, [i.players, i.crest]); await wait(short ? 1100 : 1600); await prog();
            await S(() => { stage.steps(2); stage.caption('<em>Verschlüsselt</em> geteilt 🔒'); stage.syncGo(); }); await wait(short ? 1500 : 2000); await prog();
            await S(() => { stage.steps(3); stage.caption('Alle haben <em>alles</em> ✅'); stage.syncLab('✅ Aktuell', '📥 Geholt – fertig'); }); await wait(short ? 1100 : 1600); await prog();
            await S(() => { stage.flash(); stage.show('sync', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.stepsDone(); stage.caption('3 Mannschaften – <em>ein</em> <em>Tipp</em> ⚡'); }); await wait(600);
            for (const [k, v] of [[1, 'v2'], [2, 'v3']]) {
                if (!short) { await show('#team-chip', 1.6); await tap(); }
                await A(() => toggleTeamMenu()); await wait(short ? 350 : 900);   // Menü fertig aufklappen lassen, dann zielen
                if (!short) { await point(`#team-menu button:nth-of-type(${k + 1})`); await tap(); }
                await A(v => pickTeam(v), v); await wait(short ? 700 : 1000);
                if (!short) await out();
                await prog();
            }
            await A(() => pickTeam('v1')); await wait(300);
            await S(() => { stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
            await S(l => { stage.flash(); stage.steps(0); stage.show('demo', false); stage.trio('Jede Mannschaft – *eigene* *Posts*', l, '1. Herren · 2. Herren · A-Jugend'); }, [i.t1, i.t2, i.t3]); await wait(short ? 1900 : 2600); await prog();
            await S(() => stage.show('trioL', false));
        },
        mont: i => ({ head: 'Ein Verein – *3* *Mannschaften* 👇', legend: ['1. Herren', '2. Herren', 'A-Jugend'], items: [[i.t1, '⚽ 1. Herren: Heimspiel'], [i.t2, '⚽ 2. Herren: Auswärts'], [i.t3, '⚽ A-Jugend: Samstag']], more: others() }),
        shortItems: i => [[i.t1, ''], [i.t2, ''], [i.t3, ''], [wall[13], '']]
    };

    // ---------- 12 · Übersicht ----------
    const WALL_LABELS = ['📣 Ankündigung', '📋 Aufstellung', '⚽ Tor', '👥 Kader', '⭐ Spieler des Spiels', '📐 Eckball-Taktik', '📅 Spielplan', '🎂 Geburtstag', '🆕 Neuzugang', '🤝 Sponsor', '📊 Wochenende', '📸 Teamfoto', '✏️ Freie Vorlage', '🏁 Ergebnis'];
    V.uebersicht = {
        total: 24, theme: 'sunset',
        hookA: HK('POV:', '*14* Vorlagen. *1* App.', 'Alles für deinen Verein – *hier* *im* *Überblick* 👇'),
        hookB: HK('Ehrlich jetzt?', 'Noch *5* Apps für eure Grafiken? 🤯', 'Eine *reicht.*'),
        short: [{ cls: 'big', text: '*14* Vorlagen. *1* App.' }, { cls: 'mid', text: 'Alles für deinen Verein ⚽' }],
        beat: [{ cls: 'mid', text: 'Das alles' }, { cls: 'huge', text: '*KANN* *MATCH-SHOT* 👇' }],
        prep: () => A(() => { switchTab('post'); setSec('post', 'content'); setSplitFmt('feed'); document.querySelector('.sidebar')?.scrollTo(0, 0); window.scrollTo(0, 0); return {}; }),
        bg: () => wall[0],
        probeSel: ['.tab-btn[data-tab="tor"]'],
        async body(short, i, h) {
            const { tap, prog } = h;
            await S(() => { stage.show('beat', false); stage.show('hook', false); stage.show('demo'); stage.anim('cam', 'zin'); stage.caption('Alles in <em>einer</em> App 📱'); }); await wait(500);
            for (const t of ['tor', 'ergebnis', 'potm']) {
                const sel = `.tab-btn[data-tab="${t}"]`;
                await A(sel => document.querySelector(sel)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }), sel); await S(() => window.scrollTo(0, 0));
                await point(sel); await tap(); await A(t => { switchTab(t); updateAllViews(); }, t); await wait(short ? 450 : 650);
            }
            await prog();
            await S(() => { stage.fingerOff(); stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
            const items = wall.map((s, k) => [s, WALL_LABELS[k] || '', k === 1]);
            const ms = short ? 300 : 420;
            await S(([it, ms]) => { stage.flash(); stage.show('demo', false); stage.rapid(it, ms); }, [items, ms]); await wait(ms * items.length + 250); await prog();
            await S(() => { stage.show('rapid', false); });
        },
        mont: () => null,
        shortItems: () => [[wall[0], ''], [wall[2], ''], [wall[13], ''], [wall[4], '']]
    };

    const cfg = V[VID]; if (!cfg) { console.log('Unbekanntes Video:', VID); process.exit(1); }
    await S(t => stage.theme(t), cfg.theme || '');
    if (VID === 'neuzugang') await A(n => { window._vorNames = n; }, ['Ralf Schneider', 'Klaus Huber', 'Dieter Schmid', 'Wolfgang Schuster', 'Thomas Kraus']);
    const info = await cfg.prep();
    console.log('Vorbereitung', VID, JSON.stringify(Object.fromEntries(Object.entries(info).map(([k, v]) => [k, typeof v === 'string' ? (v.length > 80 ? v.slice(0, 22) + '…' + v.length : v) : v]))));
    if (PROBE) {
        const PD = path.join(DIR, 'probe9-' + VID); fs.mkdirSync(PD, { recursive: true });
        for (const [k, v] of Object.entries(info)) if (typeof v === 'string' && v.startsWith('data:image')) fs.writeFileSync(path.join(PD, k + '.jpg'), Buffer.from(v.split(',')[1], 'base64'));
        await S(() => { stage.show('demo'); stage.caption('Beispiel <em>Text</em> mit zwei Zeilen zum Prüfen'); stage.steps(2); stage.timer(true); }); await wait(900);
        await pg.screenshot({ path: path.join(PD, 'stage-start.png') });
        for (const sel of (cfg.probeSel || [])) { await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel); await S(() => window.scrollTo(0, 0)); await S(sel => { stage.zoomTo(sel, 1.6); }, sel); await wait(800); await S(sel => stage.fingerTo(sel), sel); await wait(600); await pg.screenshot({ path: path.join(PD, 'zoom-' + sel.replace(/[^a-z0-9]+/gi, '_').slice(0, 30) + '.png') }); await S(() => stage.zoomTo(null)); await wait(700); }
        await ctx.close(); srv.close(); return;
    }
    await S(src => { stage.bg('hookbg', src); stage.bg('revbg', src); stage.bg('bgimg', src); }, cfg.bg(info));
    await S(w => stage.wall(w), wall);
    await S(b => { stage.lines('beatc', b); document.querySelector('#beatc .huge').style.fontSize = '50px'; }, cfg.beat);
    await wait(500);

    // ---- Aufnahme ----
    const cdp = await ctx.newCDPSession(pg), frames = [];
    const FD = path.join(os.tmpdir(), 'ms-reel-frames-' + path.basename(OUT, '.mp4')); fs.rmSync(FD, { recursive: true, force: true }); fs.mkdirSync(FD, { recursive: true });
    cdp.on('Page.screencastFrame', async f => { const name = path.join(FD, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, name }); fs.writeFileSync(name, Buffer.from(f.data, 'base64')); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch (e) {} });
    await S(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.02;background:#fff;animation:pulse .5s linear infinite'; document.body.append(d); });
    SLOW = process.argv.includes('--fast') ? 3 : 16; await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW }); await S(ts => { window.TS = ts; }, 1 / SLOW);
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 94, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
    const TOTAL = PART === 'short' ? 14 : cfg.total;
    const t0 = Date.now(), prog = () => S(([p]) => stage.progress(p, 300), [Math.min(1, P0 / TOTAL + (Date.now() - t0) / 1000 / SLOW / TOTAL)]);
    const show = async (sel, z = 1.6) => {
        await A(sel => { const e = document.querySelector(sel); revealInEditor?.(e); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); }, sel);
        await S(() => window.scrollTo(0, 0)); await wait(60);
        await S(([sel, z]) => stage.zoomTo(sel, z), [sel, z]); await wait(600);
        await S(sel => stage.fingerTo(sel), sel); await wait(420);
        await S(sel => stage.fingerTo(sel), sel); await wait(160);   // nachzielen
    };
    const tap = async () => { await S(() => stage.tap()); await wait(160); };
    const out = async () => { await S(() => { stage.fingerOff(); stage.zoomTo(null); }); await wait(320); };
    // Teilen → Dive → Ergebnis groß (gemeinsam für Tor / Ergebnis / Wochenende)
    const share = async (boom, src, story) => {
        const short = PART === 'short';
        await S(() => { stage.caption('Teilen. <em>Fertig.</em>'); stage.fingerTo('#split-actions .sa-share'); }); await wait(500); await tap();
        await A(() => openShareSheet()); await wait(450);
        const secs = await S(() => document.getElementById('timer').textContent.replace(/[^\d,]/g, ''));
        await S(sh => { if (!sh) stage.timer(false); stage.fingerOff(); }, short); await wait(500); await prog();
        await S(() => { stage.caption(''); const c = document.getElementById('cam'); c.style.transformOrigin = '180px 400px'; c.classList.remove('zin'); stage.dive(true); }); await wait(380);
        await S(([src, secs, short, boom, story]) => { stage.flash(); stage.ring(); stage.steps(0); stage.show('demo', false); stage.show('reveal'); stage.lines('boom', [{ cls: '', text: boom }], 0, .1); document.getElementById('boom').style.fontSize = (n => n > 19 ? '25px' : n > 17 ? '27px' : n > 13 ? '32px' : '')(boom.replace(/[*]/g, '').length); stage.words('boom'); stage.anim('boom', 'glitch'); stage.heroStory(story); stage.hero(src); setTimeout(() => stage.confetti(), T(200)); setTimeout(() => stage.cd(short ? '✅ Beitrag <em>+</em> Story fertig' : `⏱ in <em>${secs} Sek.</em> gepostet`), T(700)); }, [src, secs, short, boom, story]);
        await A(() => closeShareSheet());
        await wait(450); await S(() => stage.shake('boom')); await wait(short ? 1500 : 2100); await prog();
        return secs;
    };
    const h = { show, tap, out, prog, share };

    const teaser = async () => {
        await S(() => { stage.white('out'); stage.intro(); }); await wait(1450);
        await S(() => stage.introOut()); await wait(320);
        await S(() => { stage.flash(); stage.show('intro', false); });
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
    const ending = async (montage) => {
        if (montage) {
            const m = cfg.mont(info);
            await S(() => stage.wipe()); await wait(420);
            await S(() => ['poll', 'trioL', 'lock', 'rapid', 'sync', 'grid'].forEach(x => stage.show(x, false)));
            if (!m) { await S(() => { stage.flash(); stage.ring(); stage.show('reveal', false); stage.show('wallL'); document.getElementById('wall').classList.add('on'); stage.show('cta'); stage.progress(1, 3000); }); await wait(3400); await S(() => stage.white('in')); await wait(320); return; }
            await S(m => { stage.legend(m.legend.slice(0, m.items.length)); stage.legendOn(0); }, m);
            await S(m => { stage.show('reveal', false); stage.show('montage'); stage.lines('mhead', [{ cls: '', text: m.head }], 0, .1); document.getElementById('mhead').style.fontSize = '25px'; stage.words('mhead'); stage.carousel(m.items); }, m);
            await wait(900); await prog();
            for (let k = 1; k < m.items.length; k++) { await S(k => { stage.carGo(k); stage.legendOn(k); }, k); await wait(800); await prog(); }
            await wait(250);
            await S(nn => { stage.carBoom(nn); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, m.items.length - 1); await wait(300);
            await S(([names, lab]) => { stage.flash(); stage.show('montage', false); stage.moreLabel(lab || 'weitere Vorlagen'); stage.more(names.length, names); }, [m.more, m.moreLabel]);
            await wait(2300); await prog();
            await S(() => { stage.flash(); stage.ring(); stage.show('more', false); stage.show('cta'); stage.progress(1, 3000); }); await wait(3400);
        } else {
            await S(() => ['poll', 'trioL', 'lock', 'rapid', 'sync', 'grid'].forEach(x => stage.show(x, false)));
            await S(it => { stage.carousel(it); stage.show('wallL'); document.getElementById('wall').classList.add('on'); }, cfg.shortItems(info));
            await S(() => { stage.flash(); stage.ring(); stage.show('reveal', false); stage.show('cta'); stage.progress(1, 2600); }); await wait(2900);
        }
        await S(() => stage.white('in')); await wait(320);   // → Weiß = erstes Bild → nahtloser Loop
    };

    if (PART === 'hookA') { await teaser(); await hook(cfg.hookA); }
    else if (PART === 'hookB') { await teaser(); await hook(cfg.hookB); }
    else if (PART === 'body') { await cfg.body(false, info, h); await ending(true); }
    else if (PART === 'short') { await teaser(); await hook(cfg.short, false); await cfg.body(true, info, h); await ending(false); }
    await cdp.send('Page.stopScreencast'); await wait(200);
    await ctx.close(); srv.close();

    let list = '';
    frames.forEach((f, i) => { const dur = i < frames.length - 1 ? Math.max(0.001, frames[i + 1].t - f.t) : 0.05 * SLOW; list += `file '${f.name}'\nduration ${dur.toFixed(4)}\n`; });
    list += `file '${frames[frames.length - 1].name}'\n`;
    fs.writeFileSync(path.join(FD, 'list.txt'), list);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FD, 'list.txt'), '-vf', `setpts=PTS/${SLOW},scale=1080:1920:flags=lanczos,fps=60,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-r', '60', '-movflags', '+faststart', OUT]);
    fs.rmSync(FD, { recursive: true, force: true });
    console.log('fertig:', OUT, frames.length, 'Bilder,', ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(2), 's');
})();
