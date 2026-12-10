import re
s=open('stage6.html').read()
def rep(a,b):
    global s
    assert s.count(a)==1, a[:90]; s=s.replace(a,b)
i=s.index('<div class="bg">'); end='<div class="vig"></div><div class="grain"></div></div>'; j=s.index(end)+len(end)
s=s[:i]+'''<div class="bg"><div class="kb" id="bgimg"></div><div class="bstripes"></div><div class="aur a1"></div><div class="aur a2"></div><div class="aur a3"></div><div class="dots"></div>
  <canvas id="dust" width="720" height="1280"></canvas><div class="vig"></div></div>'''+s[j:]
css_bg=open('stage7.css').read()
rep('#flash { position: absolute;', css_bg + '\n#flash { position: absolute;')
mq = 'MATCH-SHOT · MATCHDAY · ' * 6
rots=[-4,3,-2,4,-3,0,2,-4,3,-2]
letters=''
for k,c in enumerate("MATCH-SHOT"):
    cls=' class="o"' if k>=6 else ''
    letters+='<span style="--d:%.3fs; --r:%ddeg"%s>%s</span>' % (0.045*k, rots[k], cls, c)
intro_html = '''<div class="layer" id="intro"><div class="ist"></div>
  <div class="mq mq1">MQ</div><div class="mq mq2">MQ</div><div class="mq mq3">MQ</div>
  <div class="istage" id="istage">
    <div class="iring" id="iring"></div>
    <div class="ilogo" id="ilogo"><img src="/icons/icon-512.png" alt=""></div>
    <div class="spk" style="left:70px; top:180px">✦</div><div class="spk" style="left:266px; top:160px; font-size:22px">✦</div><div class="spk" style="left:286px; top:300px">✦</div><div class="spk" style="left:52px; top:318px; font-size:20px">✦</div>
    <div class="iword" id="iword">LETTERS</div>
    <div class="itag" id="itag">Vereinsgrafiken in Sekunden ⚡</div>
  </div></div>
'''.replace('MQ', mq).replace('LETTERS', letters)
rep('<div class="layer" id="teaser">', intro_html + '<div class="layer" id="teaser">')
rep('  teaser(src) {','''  intro() { this.show('intro'); $('ilogo').classList.add('in'); setTimeout(() => { $('iring').classList.add('go'); this.shake('istage'); }, T(380)); setTimeout(() => { $('iword').classList.add('go'); }, T(430)); setTimeout(() => { document.querySelectorAll('.spk').forEach(e => e.classList.add('in')); $('itag').classList.add('in'); $('ilogo').classList.remove('in'); $('ilogo').style.transform = 'none'; $('ilogo').classList.add('wig'); }, T(820)); },
  introOut() { $('istage').classList.add('out'); },
  teaser(src) {''')
s=s.replace("rgba(230,210,255,${p.a})","rgba(200,220,255,${p.a})").replace("'rgba(230,210,255,0)'","'rgba(200,220,255,0)'")
s=s.replace("cols = ['#9d4dff', '#c99bff', '#ffffff', '#f0a35e', '#ffd166', '#ff5e8a']","cols = ['#1f5cf0', '#4f8bff', '#ffffff', '#ff9a3c', '#ffd166', '#f07a3e']")
open('stage7.html','w').write(s)
print('ok')
