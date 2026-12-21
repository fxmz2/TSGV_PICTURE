// Deterministische Zeitachse für das Rendern Bild für Bild: seek(t) setzt alle CSS-Animationen auf Sekunde t
// und zeigt den passenden Untertitel (Wörter mit Zeitmarken aus ElevenLabs, verschoben um den Start der Stimme).
window.CAP_CHUNKS = [];
function addVoice(words, offset, opt = {}) {
  const ws = words.filter(w => !/^\[.*\]$/.test(w[0]) && w[0] !== '…' && w[0] !== '–').map(w => ({ w: w[0], s: w[1] + offset, e: w[2] + offset }));
  let cur = [];
  const flush = () => { if (cur.length) CAP_CHUNKS.push(cur); cur = []; };
  const maxLen = opt.maxLen || 18;
  for (const x of ws) {
    const len = cur.map(c => c.w).join(' ').length + x.w.length;
    if (cur.length && len > maxLen) flush();
    cur.push(x);
    if (/[.!?,:]$/.test(x.w)) flush();
  }
  flush();
}
function renderCap(t) {
  const el = document.getElementById('cap'); if (!el) return;
  let chunk = null;
  for (let i = 0; i < CAP_CHUNKS.length; i++) {
    const c = CAP_CHUNKS[i], next = CAP_CHUNKS[i + 1];
    const t0 = c[0].s - 0.05, t1 = next ? Math.min(next[0].s - 0.05, c[c.length - 1].e + 0.9) : c[c.length - 1].e + 0.6;
    if (t >= t0 && t < t1) { chunk = c; break; }
  }
  if (!chunk) { el.innerHTML = ''; return; }
  el.innerHTML = chunk.map(x => `<span class="${t >= x.s ? 'on' : ''} ${t >= x.s && t < x.e + 0.08 ? 'now' : ''}">${x.w}</span>`).join('');
}
window.HOOKS = [];
window.seek = t => {
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
  renderCap(t);
  HOOKS.forEach(f => f(t));
};
