const path = require('path'), { chromium } = require('playwright'), { execFileSync } = require('child_process');
(async () => {
  const D = __dirname, O = path.join(D, 'out'); require('fs').mkdirSync(O, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 3104, height: 1350 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(D, 'pin.html')); await p.waitForTimeout(1500);
  const names = ['1_Start-hier', '2_14-Vorlagen', '3_Rueckrunde-gratis'];
  for (let i = 0; i < 3; i++) await p.screenshot({ path: path.join(O, `Pin${names[i]}_1.png`), clip: { x: i * 1012, y: 0, width: 1080, height: 1350 } });
  const map = { a2: 'Pin1_Start-hier_2', a3: 'Pin1_Start-hier_3', a4: 'Pin1_Start-hier_4', b2: 'Pin2_14-Vorlagen_2', b3: 'Pin2_14-Vorlagen_3', b4: 'Pin2_14-Vorlagen_4', b5: 'Pin2_14-Vorlagen_5', b6: 'Pin2_14-Vorlagen_6', c2: 'Pin3_Rueckrunde-gratis_2', c3: 'Pin3_Rueckrunde-gratis_3', c4: 'Pin3_Rueckrunde-gratis_4' };
  for (const [id, n] of Object.entries(map)) { const el = await p.$('#' + id); await el.screenshot({ path: path.join(O, n + '.png') }); }
  await b.close();
  // Profil-Vorschau: Instagram zeigt 3:4 (links/rechts je 34 px weg), 3 px Abstand
  const f = names.map(n => path.join(O, `Pin${n}_1.png`));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f[0], '-i', f[1], '-i', f[2], '-filter_complex', '[0]crop=1012:1350:34:0,pad=1018:1350:0:0:white[a];[1]crop=1012:1350:34:0,pad=1018:1350:0:0:white[b];[2]crop=1012:1350:34:0[c];[a][b][c]hstack=3,scale=1200:-1', path.join(O, 'Vorschau_Profil-Raster.png')]);
  console.log('fertig');
})();
