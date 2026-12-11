# Ergänzungen für Videos 6–12: Themes + neue Szenen (wird nach mk9.py ausgeführt)
s = open('stage9.html', encoding='utf-8').read()
css = r'''
/* ===== Themes (neuer Look je Video) ===== */
html.th-sunset .bg { background: linear-gradient(170deg, #0b1d3a 0%, #3b1f5c 48%, #c2410c 100%) !important; }
html.th-sunset .bstripes { background: repeating-linear-gradient(125deg, transparent 0 34px, #ff9a3c22 34px 48px, transparent 48px 86px, #ffffff0a 86px 92px); }
html.th-sunset .a1 { background: radial-gradient(circle, #ff9a3c 0, #ff9a3c00 68%) !important; opacity: .45 !important; }
html.th-electric .bg { background: linear-gradient(160deg, #2563eb 0%, #1f5cf0 40%, #0b1d3a 100%) !important; }
html.th-electric .bstripes { background: repeating-linear-gradient(125deg, transparent 0 30px, #ffffff1c 30px 40px, transparent 40px 80px, #0b1d3a33 80px 96px); animation-duration: 5s; }
html.th-electric .a2 { opacity: .5 !important; }
html.th-night .bg { background: radial-gradient(ellipse at 50% 110%, #0f2a66 0%, #05070d 60%) !important; }
html.th-night .bstripes { left: -60%; right: -60%; top: auto; bottom: -40px; height: 330px; width: auto; background: repeating-linear-gradient(90deg, transparent 0 44px, #4f8bff55 44px 46px), repeating-linear-gradient(0deg, transparent 0 44px, #4f8bff55 44px 46px); transform: perspective(260px) rotateX(64deg); transform-origin: 50% 100%; animation: nightrun 1.6s linear infinite; -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 60%); mask-image: linear-gradient(180deg, transparent 0, #000 60%); }
@keyframes nightrun { to { background-position: 0 46px, 0 46px; } }
html.th-night .a1 { opacity: .35 !important; } html.th-night .dots { opacity: 1; }
/* ===== Umfrage-Ergebnis (Beispiel) ===== */
#poll { z-index: 31; }
.pcard { position: absolute; left: 34px; right: 54px; top: 150px; background: #fff; color: #0b1d3a; border-radius: 22px; padding: 16px 16px 12px; box-shadow: 0 24px 60px #000a; transform: scale(.6) rotate(-6deg); opacity: 0; }
#poll.on .pcard { animation: pcIn .5s cubic-bezier(.2,.9,.3,1.4) forwards; }
@keyframes pcIn { to { transform: rotate(-2deg); opacity: 1; } }
.pq { font: 900 16px/1.2 MS; text-align: center; margin-bottom: 10px; }
.prow { position: relative; height: 38px; border-radius: 12px; background: #eef1f7; margin-top: 8px; overflow: hidden; display: flex; align-items: center; padding: 0 12px; font: 900 15px MS; }
.prow i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: linear-gradient(90deg, #4f8bff, #1f5cf0); border-radius: 12px; transition: width 1.2s cubic-bezier(.2,.8,.2,1); }
.prow.win i { background: linear-gradient(90deg, #ff9a3c, #f07a3e); }
.prow span { position: relative; z-index: 1; flex: 1; } .prow b { position: relative; z-index: 1; font-variant-numeric: tabular-nums; }
.prow .crown { position: absolute; right: -6px; top: -26px; font-size: 30px; opacity: 0; transform: scale(.2) rotate(-30deg); z-index: 2; }
.prow.win .crown { animation: crown .5s cubic-bezier(.2,.9,.3,1.6) forwards; }
@keyframes crown { to { opacity: 1; transform: rotate(12deg); } }
.pnote { margin-top: 10px; text-align: center; font: 700 11px MS; color: #64748b; }
.phead { position: absolute; left: 10px; right: 10px; top: 84px; text-align: center; font: 800 italic 27px KA, MS, sans-serif; text-shadow: 0 6px 24px #000c; }
.phead .o { color: #f0a35e; }
/* ===== Look-Vergleich 1·2·3 ===== */
.trio { position: absolute; left: 0; right: 0; top: 190px; height: 300px; }
.trio > div { position: absolute; top: 0; width: 132px; border-radius: 12px; overflow: hidden; box-shadow: 0 0 0 2px #fff6, 0 20px 40px #000c; opacity: 0; }
.trio img { width: 100%; display: block; }
.trio > div b { position: absolute; left: 50%; bottom: -2px; transform: translate(-50%, 50%); width: 40px; height: 40px; border-radius: 50%; background: #ff9a3c; color: #0b1d3a; display: grid; place-items: center; font: 900 22px MS; border: 3px solid #fff; }
.trio > div:nth-child(1) { left: 4px; transform: rotate(-7deg) translateY(16px); } .trio > div:nth-child(2) { left: 114px; z-index: 2; } .trio > div:nth-child(3) { left: 224px; transform: rotate(7deg) translateY(16px); }
.trio.go > div { animation: trioIn .45s cubic-bezier(.2,.9,.3,1.4) forwards; } .trio.go > div:nth-child(2) { animation-delay: .15s; } .trio.go > div:nth-child(3) { animation-delay: .3s; }
@keyframes trioIn { from { opacity: 0; translate: 0 60px; scale: .7; } to { opacity: 1; } }
.tnum { position: absolute; top: auto; bottom: -22px; }
.tq { position: absolute; left: 0; right: 0; top: 500px; text-align: center; font: 900 20px MS; opacity: 0; } .tq .kw { background: #fff; color: #0b1d3a; padding: 1px 8px; border-radius: 6px; }
#trioL.on .tq { animation: up .5s .7s forwards; }
/* ===== Sperrbildschirm ===== */
#lock { z-index: 32; }
.lphone { position: absolute; left: 50%; top: 150px; width: 250px; height: 470px; margin-left: -125px; border-radius: 38px; padding: 9px; background: #0d0d12; box-shadow: 0 0 0 2.5px #2a4a8c, 0 30px 80px #000d; }
.lscr { position: relative; width: 100%; height: 100%; border-radius: 30px; overflow: hidden; background: radial-gradient(ellipse at 30% 20%, #4f8bff 0, transparent 55%), radial-gradient(ellipse at 80% 90%, #f07a3e 0, transparent 50%), linear-gradient(170deg, #0f2a66, #0b1d3a); }
.ltime { position: absolute; left: 0; right: 0; top: 46px; text-align: center; font: 700 58px/1 MS; letter-spacing: -1px; }
.ldate { position: absolute; left: 0; right: 0; top: 30px; text-align: center; font: 700 13px MS; opacity: .85; }
.lnote { position: absolute; left: 10px; right: 10px; top: 150px; background: #ffffffe8; color: #0b1d3a; border-radius: 18px; padding: 10px 12px; display: flex; gap: 10px; align-items: flex-start; transform: translateY(-260px); opacity: 0; box-shadow: 0 10px 30px #0006; }
.lnote img { width: 34px; height: 34px; border-radius: 9px; flex: none; }
.lnote div { flex: 1; font: 700 11.5px/1.3 MS; } .lnote b { display: block; font: 900 13px MS; margin: 1px 0 2px; } .lnote small { display: flex; justify-content: space-between; font: 700 10px MS; color: #64748b; }
.lnote.in { animation: noteIn .55s cubic-bezier(.2,.9,.3,1.3) forwards; }
@keyframes noteIn { to { transform: none; opacity: 1; } }
.lphone.vib { animation: vib .09s linear 7; }
@keyframes vib { 50% { transform: translateX(-3px) rotate(-1deg); } }
.lphone.zoomin { transition: transform .45s cubic-bezier(.7,0,.9,.4), filter .45s; transform: scale(3) translateY(-40px); filter: blur(6px) brightness(1.6); }
/* ===== Stempel ===== */
.stamp { position: absolute; left: 50%; top: 300px; z-index: 34; font: 900 46px MS; color: #22c55e; border: 6px solid #22c55e; border-radius: 12px; padding: 4px 16px; background: #ffffffe6; transform: translateX(-50%) rotate(-12deg) scale(3); opacity: 0; letter-spacing: 2px; box-shadow: 0 10px 30px #0008; white-space: nowrap; }
.stamp.on { animation: stampIn .32s cubic-bezier(.6,0,.4,1.4) forwards; }
@keyframes stampIn { to { opacity: 1; transform: translateX(-50%) rotate(-12deg) scale(1); } }
/* ===== Schnellfeuer ===== */
#rapid { z-index: 30; }
.rcard { position: absolute; left: 50%; top: 168px; width: 262px; transform: translateX(-50%); border-radius: 14px; overflow: hidden; box-shadow: 0 0 0 2px #fff5, 0 26px 60px #000e, 0 0 70px #1f5cf0aa; }
.rcard img { width: 100%; display: block; }
.rcard.story { width: 196px; top: 150px; }
.rcard.pop { animation: rpop .22s cubic-bezier(.2,.9,.3,1.4); }
@keyframes rpop { from { transform: translateX(-50%) scale(1.25) rotate(4deg); filter: brightness(1.8) blur(4px); } }
.rcnt { position: absolute; left: 0; right: 0; top: 84px; text-align: center; font: 800 italic 50px/1 KA, MS, sans-serif; color: #ff9a3c; -webkit-text-stroke: 1.5px #0b1d3a; text-shadow: 0 6px 24px #000a; }
.rcnt small { font-size: 24px; color: #fff; }
.rlab { position: absolute; left: 0; right: 0; bottom: 92px; text-align: center; }
.rlab span { display: inline-block; font: 900 18px MS; background: #fff; color: #0b1d3a; padding: 8px 16px; border-radius: 999px; box-shadow: 0 8px 24px #0008; }
/* ===== Vereins-Sync ===== */
#sync { z-index: 31; }
.sph { position: absolute; top: 170px; width: 132px; height: 262px; border-radius: 22px; padding: 6px; background: #0d0d12; box-shadow: 0 0 0 2px #2a4a8c, 0 20px 50px #000c; }
.sph.a { left: 20px; transform: rotate(-5deg); } .sph.b { right: 44px; transform: rotate(5deg); }
.sscr { width: 100%; height: 100%; border-radius: 17px; background: #f5f7fb; overflow: hidden; padding: 8px 6px; color: #0b1d3a; }
.sscr h4 { font: 900 10px MS; margin-bottom: 6px; display: flex; gap: 4px; align-items: center; } .sscr h4 img { width: 14px; height: 14px; }
.srow { display: flex; align-items: center; gap: 5px; padding: 3px; border-radius: 8px; background: #fff; margin-bottom: 4px; font: 800 8.5px MS; box-shadow: 0 1px 3px #0002; }
.srow img { width: 20px; height: 20px; border-radius: 50%; object-fit: cover; object-position: 50% 15%; background: #c7d2fe; }
.sph.b .srow { opacity: 0; transform: translateX(20px); } .sph.b .srow.in { transition: .3s; opacity: 1; transform: none; }
.slab { position: absolute; top: 444px; width: 140px; text-align: center; font: 900 13px MS; }
.slab.a { left: 16px; } .slab.b { right: 40px; }
.slock { position: absolute; left: 50%; top: 250px; margin-left: -34px; width: 68px; height: 68px; border-radius: 50%; background: #ff9a3c; display: grid; place-items: center; font-size: 30px; border: 3px solid #fff; box-shadow: 0 0 30px #ff9a3caa; z-index: 3; transform: scale(0); }
.slock.in { animation: crown .45s cubic-bezier(.2,.9,.3,1.6) forwards; } .slock.in { animation-name: lockIn; } @keyframes lockIn { to { transform: scale(1); } }
.sbeam { position: absolute; left: 140px; width: 150px; top: 282px; height: 6px; border-radius: 3px; background: linear-gradient(90deg, transparent, #4f8bff, #fff, #4f8bff, transparent); background-size: 200% 100%; opacity: 0; z-index: 2; }
.sbeam.on { opacity: 1; animation: beam .6s linear infinite; } @keyframes beam { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.shead { position: absolute; left: 0; right: 0; top: 84px; text-align: center; font: 800 italic 30px KA, MS, sans-serif; text-shadow: 0 6px 24px #000c; } .shead .o { color: #f0a35e; }
/* ===== Profil-Raster ===== */
#grid { z-index: 31; }
.gwrap { position: absolute; left: 30px; right: 50px; top: 150px; background: #fff; border-radius: 18px; padding: 12px 8px 10px; box-shadow: 0 24px 60px #000a; color: #0b1d3a; }
.ghead { display: flex; gap: 8px; align-items: center; font: 900 13px MS; margin: 0 4px 10px; } .ghead img { width: 36px; height: 36px; border-radius: 50%; border: 2px solid #ff9a3c; } .ghead small { display: block; font: 700 10px MS; color: #64748b; }
.ggrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.ggrid div { aspect-ratio: 3/4; background: #e5e7eb; overflow: hidden; } .ggrid img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0; transform: translateY(-40px); }
.ggrid img.in { transition: .3s cubic-bezier(.2,.9,.3,1.3); opacity: 1; transform: none; }
'''
html = r'''
<div class="layer" id="poll"><div class="phead" id="phead"></div><div class="pcard"><div class="pq" id="pq"></div><div id="prows"></div><div class="pnote">Beispiel: so sieht der Instagram-Umfrage-Sticker auf eurer Story aus</div></div></div>
<div class="layer" id="trioL"><div class="phead" id="thead"></div><div class="trio" id="trio"></div><div class="tq" id="tq"></div></div>
<div class="layer" id="lock"><div class="lphone" id="lphone"><div class="lscr"><div class="ldate" id="ldate"></div><div class="ltime" id="ltime"></div>
  <div class="lnote" id="lnote"><img src="/icons/icon-512.png" alt=""><div><small><span>MATCH-SHOT</span><span>jetzt</span></small><b id="ltitle"></b><span id="lbody"></span></div></div></div></div></div>
<div class="stamp" id="stamp"></div>
<div class="layer" id="rapid"><div class="rcnt" id="rcnt"></div><div class="rcard" id="rcard"><img id="rimg" alt=""></div><div class="rlab" id="rlab"></div></div>
<div class="layer" id="sync"><div class="shead" id="shead"></div><div class="sph a"><div class="sscr" id="sA"></div></div><div class="sbeam" id="sbeam"></div><div class="slock" id="slock">🔒</div><div class="sph b"><div class="sscr" id="sB"></div></div><div class="slab a" id="slA"></div><div class="slab b" id="slB"></div></div>
<div class="layer" id="grid"><div class="phead" id="ghd"></div><div class="gwrap"><div class="ghead"><img id="gcrest" alt=""><div><span id="gname"></span><small>Profil-Vorschau</small></div></div><div class="ggrid" id="ggrid"></div></div></div>
'''
js = r'''
  theme(t) { document.documentElement.classList.remove('th-sunset', 'th-electric', 'th-night'); if (t) document.documentElement.classList.add('th-' + t); },
  hl(t) { return t.replace(/\*([^*]+)\*/g, '<span class="o">$1</span>'); },
  poll(head, q, rows) { $('phead').innerHTML = this.hl(head); $('pq').textContent = q; $('prows').innerHTML = rows.map(r => `<div class="prow"><i></i><span>${r[0]}</span><b>0 %</b><em class="crown">👑</em></div>`).join(''); window._pollRows = rows; this.show('poll'); },
  pollGo() { const rows = [...$('prows').children], t0 = performance.now(); rows.forEach((el, i) => { el.querySelector('i').style.width = window._pollRows[i][1] + '%'; });
    (function f() { const k = Math.min(1, (performance.now() - t0) * window.TS / 1200); rows.forEach((el, i) => { el.querySelector('b').textContent = Math.round(window._pollRows[i][1] * (1 - Math.pow(1 - k, 3))) + ' %'; }); if (k < 1) requestAnimationFrame(f); })(); },
  pollWin(i) { $('prows').children[i].classList.add('win'); this.confetti(); },
  trio(head, srcs, q) { $('thead').innerHTML = this.hl(head); $('trio').innerHTML = srcs.map((s, i) => `<div><img src="${s}" alt=""><b>${i + 1}</b></div>`).join(''); $('tq').innerHTML = q; this.show('trioL'); this.anim('trio', 'go'); },
  lock(date, time) { $('ldate').textContent = date; $('ltime').textContent = time; $('lphone').className = 'lphone'; $('lnote').className = 'lnote'; this.show('lock'); },
  notify(title, body) { $('ltitle').textContent = title; $('lbody').textContent = body; this.anim('lnote', 'in'); setTimeout(() => this.anim('lphone', 'vib'), T(120)); },
  lockPos() { const r = $('lnote').getBoundingClientRect(), Z = document.documentElement.getBoundingClientRect().width / 360 || 1; return { x: (r.left + r.width / 2) / Z, y: (r.top + r.height / 2) / Z }; },
  fingerAt(p) { const g = $('finger'); if (!g.classList.contains('on')) { g.style.transition = 'none'; g.style.left = (p.x + 40) + 'px'; g.style.top = (p.y + 70) + 'px'; g.offsetWidth; g.style.transition = ''; } g.classList.add('on'); g.style.left = p.x + 'px'; g.style.top = p.y + 'px'; },
  lockOpen() { $('lphone').classList.add('zoomin'); },
  stamp(t) { const s = $('stamp'); s.textContent = t; s.classList.remove('on'); s.offsetWidth; s.classList.add('on'); this.shake('reveal'); },
  stampOff() { $('stamp').classList.remove('on'); },
  rapid(items, ms) { this.show('rapid'); const n = items.length; let i = 0; const step = () => { if (i >= n) return; const [src, lab, story] = items[i]; $('rimg').src = src; const c = $('rcard'); c.className = 'rcard' + (story ? ' story' : ''); c.offsetWidth; c.classList.add('pop'); $('rcnt').innerHTML = `${i + 1}<small> / ${n}</small>`; $('rlab').innerHTML = `<span>${lab}</span>`; i++; setTimeout(step, T(ms)); }; step(); },
  sync(head, players, crest) { $('shead').innerHTML = this.hl(head); const list = players.map(p => `<div class="srow"><img src="${p[1]}" alt="">${p[0]}</div>`).join(''); $('sA').innerHTML = `<h4><img src="${crest}">Trainer 1. Herren</h4>` + list; $('sB').innerHTML = `<h4><img src="${crest}">Trainerin A-Jugend</h4>` + list; $('slA').textContent = ''; $('slB').textContent = ''; this.show('sync'); },
  syncLab(a, b) { if (a !== null) $('slA').innerHTML = a; if (b !== null) $('slB').innerHTML = b; },
  syncGo() { $('sbeam').classList.add('on'); $('slock').classList.add('in'); [...$('sB').querySelectorAll('.srow')].forEach((r, i) => setTimeout(() => r.classList.add('in'), T(500 + i * 180))); },
  grid(head, crest, name, srcs) { $('ghd').innerHTML = this.hl(head); $('gcrest').src = crest; $('gname').textContent = name; $('ggrid').innerHTML = srcs.map(s => `<div><img src="${s}" alt=""></div>`).join(''); this.show('grid'); [...$('ggrid').querySelectorAll('img')].forEach((im, i) => setTimeout(() => im.classList.add('in'), T(120 + i * 140))); },
'''
assert '</style></head>' in s and '<div class="hud">' in s and '  confetti() {' in s
s = s.replace('</style></head>', css + '</style></head>', 1)
s = s.replace('<div class="hud">', html + '<div class="hud">', 1)
s = s.replace('  confetti() {', js + '  confetti() {', 1)
open('stage9.html', 'w', encoding='utf-8').write(s)
print('ok', len(s))
