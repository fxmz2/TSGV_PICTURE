import re
s = open('stage7.html', encoding='utf-8').read()
v5 = open('stage5.html', encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    assert s.count(a) >= 1, a[:60]
    s = s.replace(a, b, cnt)
# VS-CSS aus stage5
vcss = v5[v5.index('.vsburst {'):v5.index('#flash {')]
vhtml = v5[v5.index('<div class="layer" id="vs">'):v5.index('<div class="layer" id="reveal">')]
extra_css = vcss + r'''
/* ===== stage9: App-Bereich unter den Texten – nichts überdeckt die App ===== */
.phone { top: 174px !important; transform: translateX(-50%) scale(.645) !important; box-shadow: 0 0 0 2.5px #2a4a8c, 0 30px 80px #000d, 0 0 70px #1f5cf055 !important; }
#camwin { position: absolute; inset: 0; -webkit-mask-image: linear-gradient(180deg, transparent 0, transparent 150px, #000 174px); mask-image: linear-gradient(180deg, transparent 0, transparent 150px, #000 174px); }
#camz { position: absolute; inset: 0; transform-origin: 0 0; transition: transform .55s cubic-bezier(.3,0,.2,1); }
#cam.zoom { transform: none; }
.cap { top: 92px !important; }
.cnt { position: absolute; left: 112px; top: 58px; font: 900 15px MS; background: #1f5cf0; border: 1.5px solid #ffffff60; padding: 5px 10px; border-radius: 999px; opacity: 0; transform: scale(.8); transition: .3s; box-shadow: 0 0 20px #1f5cf0aa; font-variant-numeric: tabular-nums; }
.cnt.on { opacity: 1; transform: none; }
.cnt.bump { animation: bump .25s ease-out; }
@keyframes bump { 50% { transform: scale(1.25); } }
.cnt.full { background: #22c55e; box-shadow: 0 0 24px #22c55eaa; }
.hero.story { width: 226px; top: 140px; }
.vsc img { filter: drop-shadow(0 10px 24px #000c) drop-shadow(0 0 22px #4f8bff88); }
.c3.act { box-shadow: 0 0 0 2px #fff8, 0 30px 70px #000, 0 0 60px #4f8bffaa; }
.hero { box-shadow: 0 0 0 2px #ffffff30, 0 30px 70px #000e, 0 0 90px #1f5cf0aa; }
.brand span { color: #ff9a3c; } .brand img { box-shadow: 0 0 0 2px #ffffff18, 0 8px 28px #1f5cf0aa; } .brand { filter: drop-shadow(0 0 18px #4f8bffaa); }
.mchips span.cur { background: #ff9a3c; }
'''
rep('</style></head>', extra_css + '</style></head>')
rep('<div class="layer" id="demo"><div id="cam"><div class="phone"><iframe id="app" src="/index.html"></iframe></div></div></div>',
    '<div class="layer" id="demo"><div id="camwin"><div id="cam"><div id="camz"><div class="phone"><iframe id="app" src="/index.html"></iframe></div></div></div></div></div>\n' + vhtml)
rep('<div class="hero" id="hero"><img id="heroimg" alt=""><div class="shine"></div></div>',
    '<div class="hero" id="hero"><img id="heroimg" alt=""><video id="herovid" muted playsinline style="width:100%; display:none;"></video><div class="shine"></div></div>')
rep('<div class="timer" id="timer">⏱ 0,0 s</div></div>', '<div class="timer" id="timer">⏱ 0,0 s</div><div class="cnt" id="cnt"></div></div>')
# Zoom: Ziel in die Mitte des freien Bereichs schieben (nicht unter die Texte)
old_zoom = s[s.index('  zoomTo(sel, z = 1.5) {'):s.index('  fingerTo(sel) {')]
new_zoom = r'''  zoomTo(sel, z = 1.5) {
    const cz = $('camz');
    if (!sel) { cz.style.transform = 'translate(0px, 0px) scale(1)'; return; }
    const p = this.pos(sel); if (!p) return;
    const m = new DOMMatrix(getComputedStyle(cz).transform === 'none' ? undefined : getComputedStyle(cz).transform).inverse();
    const b = m.transformPoint(new DOMPoint(p.x, p.y));   // Position ohne aktuellen Zoom
    z = z * 1.15;
    const L = 180 - 121, R = 180 + 121, Tp = 174, B = 174 + 464;   // Handy auf der Bühne (ungezoomt)
    let tx = 180 + (b.x - 180) * .25 - z * b.x, ty = 405 - z * b.y;
    tx = Math.min(-z * L + 6, Math.max(360 - z * R - 6, tx));
    ty = Math.min(Tp - z * Tp, Math.max(640 - z * B, ty));
    cz.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${z})`;
  },
'''
s = s.replace(old_zoom, new_zoom)
# Zusätze
rep('  confetti() {', r'''  count(n, of = 11) { const c = $('cnt'); c.classList.toggle('on', n !== null); if (n === null) return; c.textContent = `👕 ${n}/${of}`; c.classList.toggle('full', n >= of); c.classList.remove('bump'); c.offsetWidth; c.classList.add('bump'); },
  heroVideo(url) { const v = $('herovid'); $('heroimg').style.display = 'none'; v.style.display = 'block'; v.src = url; v.currentTime = 0; v.playbackRate = Math.max(0.0625, window.TS); v.play().catch(() => {}); const h = $('hero'); h.classList.add('story'); h.classList.remove('in'); h.offsetWidth; h.classList.add('in'); },
  heroStory(on) { $('hero').classList.toggle('story', on); },
  vs(a, an, b, bn, date) { $('vsA').src = a; $('vsB').src = b; $('vsAn').textContent = an; $('vsBn').textContent = bn; $('vsdate').innerHTML = date; },
  vsGo() { $('vsl').classList.add('in'); $('vsr').classList.add('in'); $('vsburst').classList.add('on'); },
  vsHit() { $('vsl').classList.add('hit'); $('vsr').classList.add('hit'); $('bolt').classList.add('on'); $('vstxt').classList.add('on'); this.flash(); this.ring(); this.shake('vs'); },
  vsDate() { $('vsdate').classList.add('on'); },
  moreLabel(t) { document.querySelector('.mbig span').textContent = t; },
  confetti() {''')
# „Dive“ in die Grafik: Zoom zurücksetzen
open('stage9.html', 'w', encoding='utf-8').write(s)
print('ok', len(s))
