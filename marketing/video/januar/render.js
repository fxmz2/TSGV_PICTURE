// node render.js reel1 [--preview 1,3.5,7]   → Vorschaubilder   |   node render.js reel1   → frames + reel1_stumm.mp4
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process'); const { chromium } = require('playwright');
const NAME = process.argv[2], PREV = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1].split(',').map(Number) : null;
const FPS = 30, DIR = __dirname;
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: PREV ? 1 : 3 });
  pg.on('pageerror', e => console.log('ERR', e.message)); pg.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await pg.goto('file://' + path.join(DIR, NAME + '.html'));
  await pg.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); });
  await pg.waitForTimeout(300);
  const dur = await pg.evaluate(() => window.DURATION);
  if (PREV) {
    for (const t of PREV) { await pg.evaluate(t => seek(t), t); await pg.screenshot({ path: path.join(DIR, `prev_${NAME}_${t}.png`) }); }
    const files = PREV.map(t => path.join(DIR, `prev_${NAME}_${t}.png`));
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]`).join('')}hstack=inputs=${files.length}`, path.join(DIR, `prev_${NAME}.png`)]);
    files.forEach(f => fs.unlinkSync(f));
  } else {
    const fd = path.join(DIR, 'frames_' + NAME); fs.rmSync(fd, { recursive: true, force: true }); fs.mkdirSync(fd);
    const n = Math.round(dur * FPS);
    for (let i = 0; i < n; i++) {
      await pg.evaluate(t => seek(t), i / FPS);
      await pg.screenshot({ path: path.join(fd, String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
      if (i % 90 === 0) process.stdout.write(`${(i / FPS).toFixed(0)}s `);
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(fd, '%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', path.join(DIR, NAME + '_stumm.mp4')]);
    console.log('\nfertig', n, 'Bilder');
  }
  await b.close();
})();
