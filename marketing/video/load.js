// Einmalig: Test-Verein freischalten und per Vereins-Sync laden (Profil bleibt im Ordner „profil“)
const path = require('path'), { chromium } = require('playwright'), serve = require('./server');
const CODE = process.env.MS_CODE, PW = process.env.MS_PW, PORT = 8940;
(async () => {
    const srv = await serve(PORT);
    const ctx = await chromium.launchPersistentContext(path.join(__dirname, 'profil'), { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'de-DE', hasTouch: true, serviceWorkers: 'block' });
    const pg = ctx.pages()[0] || await ctx.newPage();
    pg.on('dialog', d => { console.log('Dialog:', d.message().split('\n')[0]); d.accept(); });
    pg.on('pageerror', e => console.log('Fehler:', e.message));
    await pg.goto(`http://localhost:${PORT}/index.html`); await pg.waitForTimeout(1200);
    if (!(await pg.evaluate(() => typeof club !== 'undefined' && club && !club.demo))) {
        await pg.evaluate(() => lpGoToCode()); await pg.fill('#license-input', CODE);
        await Promise.all([pg.waitForEvent('load', { timeout: 10000 }).catch(() => null), pg.click('#license-submit')]);
    }
    await pg.waitForFunction(() => typeof appReady !== 'undefined' && appReady, null, { timeout: 30000 }); await pg.waitForTimeout(1000);
    if (await pg.isVisible('#wizard-overlay')) await pg.click('#wizard-overlay .license-cancel');
    console.log('Verein:', await pg.evaluate(() => club && club.name), '| Paket advanced:', await pg.evaluate(() => isAdvanced()));
    await pg.evaluate(() => { switchTab('start'); $('sect-sync').open = true; });
    await pg.waitForTimeout(500);
    if (await pg.isVisible('#sync-pw')) {
        await pg.fill('#sync-name', 'Video'); await pg.fill('#sync-pw', PW); await pg.check('#sync-consent');
        await pg.click('#sync-setup-btn');
    } else await pg.evaluate(() => { window._sp = syncPull(); });
    await pg.waitForSelector('#sync-overlay:not([hidden])', { timeout: 60000 });
    console.log('Vorschau:', (await pg.textContent('#sync-dlg-body')).replace(/\s+/g, ' ').slice(0, 300));
    await pg.click('#sync-dlg-ok'); await pg.waitForTimeout(6000);
    console.log(await pg.evaluate(() => JSON.stringify({ spieler: stammdaten.players.length, gegner: stammdaten.opponents.length, sponsoren: stammdaten.sponsors.length, mannschaften: ['v1','v2','v3'].map(versionLabel) })));
    await ctx.close(); srv.close();
})();
