// node shoot.js k_5posts Karussell_03-01_5-Posts [--preview]  → jede .slide als eigenes Bild (Faktor 3)
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process'); const { chromium } = require('playwright');
const [NAME, OUT] = process.argv.slice(2), PREV = process.argv.includes('--preview'), DIR = __dirname;
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 400, height: 800 }, deviceScaleFactor: PREV ? 1 : 3 });
  pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.goto('file://' + path.join(DIR, NAME + '.html'));
  await pg.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); });
  await pg.waitForTimeout(300);
  const slides = await pg.$$('.slide'), od = path.join(DIR, 'out', OUT); fs.mkdirSync(od, { recursive: true });
  const files = [];
  for (let i = 0; i < slides.length; i++) {
    const f = path.join(PREV ? DIR : od, (PREV ? 'p_' : '') + `${OUT}_${String(i + 1).padStart(2, '0')}.${PREV ? 'png' : 'jpg'}`);
    await slides[i].screenshot({ path: f, type: PREV ? 'png' : 'jpeg', ...(PREV ? {} : { quality: 95 }) }); files.push(f);
  }
  if (PREV) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]scale=360:-1,pad=360:640:0:0:#222222[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${files.length}`, path.join(DIR, `prev_${OUT}.png`)]);
    files.forEach(f => fs.unlinkSync(f));
  }
  console.log(slides.length, 'Folien');
  await b.close();
})();
