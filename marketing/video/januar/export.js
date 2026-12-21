// Exportiert Grafiken des erfundenen Demo-Vereins SC Lilaheim (Profil-Kopie, Port 8940) nach gfx/
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright'); const serve = require('../video2/server');
(async () => {
  const srv = await serve(8940);
  const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profil_exp'), { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1, locale: 'de-DE', colorScheme: 'light', serviceWorkers: 'block' });
  await ctx.route('https://sync.match-shot.de/**', r => r.abort());
  const pg = ctx.pages()[0] || await ctx.newPage(); pg.on('dialog', d => d.accept()); pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.goto('http://localhost:8940/index.html');
  await pg.waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 }); await pg.waitForTimeout(1500);
  const shots = await pg.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
    const t = document.getElementById('toast'); if (t) t.style.display = 'none';
    const shot = async (key, id) => { const el = $(id); if (!el) return; switchTab(el.closest('.template-container').id.replace('view-', '')); updateAllViews(); await wait(450);
      const c = await renderElementToCanvas(el); out[key] = c.toDataURL('image/jpeg', 0.95); freeCanvas?.(c); };
    setVal('in-post-venue', 'heim'); setVal('in-post-opponent-select', 'FC Blauhöhe'); updatePostFields?.(); updateMatchup?.();
    setVal('in-post-date', 'Sonntag, 07.03.'); setVal('in-post-time', '15:00 Uhr'); updateAllDates?.();
    if ($('in-spon-text')) { setVal('in-spon-text', 'für eure tolle Unterstützung!'); updateSponsorPost?.(); }
    { switchTab('tor'); applyLayout('tor', 'classic'); const imf = $('img-tor-player-feed'); if (imf) { imf.style.left = '175px'; imf.style.top = '245px'; setElScale(imf, 0.92); } const ims = $('img-tor-player'); if (ims) { ims.style.left = '175px'; ims.style.top = '405px'; setElScale(ims, 0.9); } }
    { switchTab('kalender'); const L = $('out-kal-list-feed'); if (L) { const o = getElOffset(L); setElOffset(L, o.x, o.y - 55); } ['4', '5', '6'].forEach(k => setVal('kal-date-' + k, '')); updateKalender?.(); }
    // Tor: Thomas Kraus (Nr. 9), 12. Minute, 1 : 0
    switchTab('tor'); if ($('in-cutout-tor')) $('in-cutout-tor').checked = true;
    const mins = [...$('in-tor-minute').options].map(o => o.value); setVal('in-tor-player', 'Thomas Kraus'); setVal('in-tor-score', '1 : 0'); setVal('in-tor-minute', mins.find(v => parseInt(v) === 12) || '12. Min'); setVal('in-tor-kind', ''); updateAllViews();
    await shot('tor_feed', 'capture-tor-feed'); await shot('tor_story', 'capture-tor');
    // Ankündigung, Aufstellung
    await shot('post_feed', 'capture-post-feed'); await shot('post_story', 'capture-post-story');
    await shot('aufst_feed', 'capture-story-feed'); await shot('aufst_story', 'capture-story');
    // Ergebnis 3 : 1 + Absage
    switchTab('ergebnis'); if ($('in-cutout-ergebnis')) $('in-cutout-ergebnis').checked = true; setVal('in-xp1-ergebnis', 'Keiner'); renderExtraPlayers('ergebnis');
    const mv = m => [...$('erg-minute-1').options].map(o => o.value).find(v => parseInt(v, 10) === +m && !v.includes('+')) || '';
    const goals = [['Thomas Kraus', mv(12)], ['Andreas Müller', mv(58)], ['Ralf Schneider', mv(81)]], rows = document.querySelectorAll('#scorer-controls .scorer-row').length;
    for (let k = 1; k <= rows; k++) { const g = goals[k - 1]; setVal(`erg-scorer-${k}`, g ? g[0] : 'Keiner'); setVal(`erg-minute-${k}`, g ? g[1] : ''); }
    applyLayout('ergebnis', 'bigscore'); setErgMode('ergebnis'); setVal('in-ergebnis-title', 'ENDERGEBNIS'); setVal('in-ergebnis-score', '3 : 1'); setVal('in-ergebnis-text', 'Heimsieg!'); updateErgebnis();
    await shot('erg_feed', 'capture-ergebnis-feed'); await shot('erg_story', 'capture-ergebnis');
    applyLayout('ergebnis', 'classic'); setErgMode('absage'); updateErgebnis(); await shot('absage_feed', 'capture-ergebnis-feed'); await shot('absage_story', 'capture-ergebnis');
    applyLayout('ergebnis', 'bigscore'); setErgMode('ergebnis'); updateErgebnis();
    // Spieler des Spiels: Umfrage
    setVal('in-potm-mode', 'poll'); ['Thomas Kraus', 'Andreas Müller', 'Ralf Schneider'].forEach((n, k) => setVal(`in-potm-poll-${k + 1}`, n)); setVal('in-potm-poll-4', 'Keiner');
    setVal('in-potm-poll-q', 'WER WAR EUER SPIELER DES SPIELS?'); updatePotm(); await shot('potm_feed', 'capture-potm-feed'); await shot('potm_story', 'capture-potm');
    // Neuzugang
    setVal('in-new-mode', 'neuzugang'); onNewModeChange?.(); setVal('in-new-title', 'NEUZUGANG'); setVal('in-new-player', 'Bernd Weber'); setVal('in-new-from-select', 'TSV Grünwald'); setVal('in-new-from-text', '');
    setVal('in-new-text', 'Herzlich willkommen im Team!'); $('in-new-show-number').checked = true; updateNumberInputs?.(); updateNeuzugang(); updateAllViews();
    await shot('neu_feed', 'capture-neuzugang-feed'); await shot('neu_story', 'capture-neuzugang');
    setVal('in-new-player', 'Stefan Fuchs'); setVal('in-new-from-select', 'FC Blauhöhe'); updateNeuzugang(); await shot('neu2_feed', 'capture-neuzugang-feed');
    // Frei: Trainingsauftakt
    if ($('in-frei-title')) { setVal('in-frei-title', 'TRAININGSAUFTAKT'); setVal('in-frei-sub', 'Montag, 18.01. · 19:00 Uhr'); setVal('in-frei-text', 'Wir freuen uns auf euch!'); updateFrei?.(); }
    { const uniq = [...new Set(stammdaten.players.filter(p => (p.group || 'Spieler') === 'Spieler').map(p => p.name))]; for (let i = 1; i <= KADER_MAX; i++) setVal(`kader-player-${i}`, uniq[i - 1] || 'Keiner'); updateKader(); }
    // restliche Vorlagen als Story
    for (const [k, id] of [['kader_story', 'capture-kader'], ['kader_feed', 'capture-kader-feed'], ['kal_story', 'capture-kalender'], ['bday_story', 'capture-geburtstag'], ['spon_story', 'capture-sponsor'], ['spon_feed', 'capture-sponsor-feed'],
      ['wk_story', 'capture-wochenende'], ['frei_story', 'capture-frei'], ['team_story', 'capture-teamfoto'], ['eck', 'capture-eckball']]) await shot(k, id);
    return out;
  });
  for (const [k, u] of Object.entries(shots)) fs.writeFileSync(path.join(__dirname, 'gfx', k + '.jpg'), Buffer.from(u.split(',')[1], 'base64'));
  console.log(Object.keys(shots).join(' '));
  await ctx.close(); srv.close(); process.exit(0);
})();
