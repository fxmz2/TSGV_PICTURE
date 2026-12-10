// Lokaler Server: App aus dem Repo, Vereinsliste + Wappen echt von match-shot.de (über curl/Proxy), Bühne aus diesem Ordner
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = __dirname, ROOT = path.resolve(__dirname, '../..');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.css': 'text/css', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const cache = new Map();
function remote(p) { if (!cache.has(p)) { try { cache.set(p, execFileSync('curl', ['-sSf', '--max-time', '20', 'https://match-shot.de' + p], { maxBuffer: 50e6 })); } catch (e) { cache.set(p, null); } } return cache.get(p); }
module.exports = port => new Promise(res => { const s = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (p === '/vereine.txt' || p.startsWith('/Wappen/')) { const b = remote(p); if (!b) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); return r.end(b); }
    const f = fs.existsSync(path.join(DIR, p)) && !fs.statSync(path.join(DIR, p)).isDirectory() && /\.(html|js)$/.test(p) && p.split('/').length === 2 && !['/index.html', '/sw.js'].includes(p) ? path.join(DIR, p) : path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}); s.listen(port, () => res(s)); });
