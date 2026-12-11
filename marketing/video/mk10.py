# stage10 = Comic-Bühne (stage4) im Markenlook + Helfer für mehrere Geschichten
s = open('stage4.html', encoding='utf-8').read()
brand = open('stage7.css', encoding='utf-8').read().split('/* ===== Mini-Intro')[0]
extra = brand + r'''
.wow { right: 40px !important; top: 26px !important; }
.burst span.sm { font-size: 36px; }
.score.off { display: none; }
#beat .huge { font: 800 italic 50px/0.95 KA, MS, sans-serif; color: #f0a35e; text-shadow: 0 6px 30px #f07a3e88; }
#beat .huge .o, #beat .mid .o { color: #f0a35e; }
'''
assert '</style></head>' in s
s = s.replace('</style></head>', extra + '</style></head>', 1)
s = s.replace('<div class="bg"><div class="kb" id="bgimg"></div>', '<div class="bg"><div class="kb" id="bgimg"></div><div class="bstripes"></div><div class="dots"></div>', 1)
helpers = r'''
  burst(text, small) { const b = $('burstA'), sp = b.querySelector('span'); sp.textContent = text; sp.classList.toggle('sm', !!small); b.classList.remove('on'); b.offsetWidth; b.classList.add('on'); },
  score(txt, hit) { const s = $('scoreA'); s.classList.remove('off'); $('scoreNum').textContent = txt; if (hit) { s.classList.remove('hit'); s.offsetWidth; s.classList.add('hit'); } },
  noScore() { $('scoreA').classList.add('off'); },
  phone(src, crest, cap, time, likes0) { $('phImg').src = src; $('phCrest').src = crest; document.querySelector('.ph-cap').innerHTML = '<b>sc_lilaheim</b> ' + cap; document.querySelector('.ph-top small').textContent = time; $('likes').textContent = likes0; $('phHeart').classList.remove('liked'); },
  beat(lines) { $('beatc').innerHTML = lines.map((l, i) => `<div class="${l.cls} w" style="--d:${(i * .15).toFixed(2)}s">${l.text.replace(/\*([^*]+)\*/g, '<span class="o">$1</span>')}</div>`).join(''); },
'''
key = '  kick() {'
assert key in s
s = s.replace(key, helpers + key, 1)
open('stage10.html', 'w', encoding='utf-8').write(s)
print('ok')
