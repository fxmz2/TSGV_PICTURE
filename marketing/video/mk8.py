s=open('stage7.html').read()
def rep(a,b):
    global s
    assert s.count(a)==1, a[:90]; s=s.replace(a,b)
rep('#flash { position: absolute;', open('stage8.css').read() + '\n#flash { position: absolute;')
rep('<div class="layer" id="teaser">', '''<div class="layer" id="chap"><div class="ist"></div><div class="cin"><div class="ckap" id="ckap"></div><div class="cico" id="cico"></div><div class="ctit" id="ctit"></div><div class="csub" id="csub"></div></div></div>
<div class="layer" id="info"><div class="ilist" id="ilist"></div></div>
<div class="layer" id="teaser">''')
rep('<div class="timer" id="timer">', '<div class="chud" id="chud"></div><div class="cdots" id="cdots"></div><div class="timer" id="timer">')
rep('  confetti() {', '''  chapter(n, of, ico, tit, sub) { $('ckap').textContent = `KAPITEL ${n}/${of}`; $('cico').textContent = ico; $('ctit').innerHTML = tit; $('csub').innerHTML = sub || ''; const c = $('chap'); c.classList.remove('on'); c.offsetWidth; c.classList.add('on'); },
  chud(n, of, txt) { const h = $('chud'); h.innerHTML = txt ? `<b>${n}/${of}</b> · ${txt}` : ''; h.classList.toggle('on', !!txt); const d = $('cdots'); d.classList.toggle('on', !!txt); d.innerHTML = Array.from({ length: of }, (_, i) => `<i class="${i < n - 1 ? 'done' : i === n - 1 ? 'cur' : ''}"></i>`).join(''); },
  info(head, items) { this.show('info'); $('ilist').innerHTML = `<div class="ih">${head}</div>` + items.map(([ic, t, sm]) => `<div class="ii"><b>${ic}</b><div>${t}<small>${sm}</small></div></div>`).join(''); [...$('ilist').querySelectorAll('.ii')].forEach((e, i) => setTimeout(() => e.classList.add('in'), T(200 + i * 260))); },
  confetti() {''')
open('stage8.html','w').write(s)
print('ok')
