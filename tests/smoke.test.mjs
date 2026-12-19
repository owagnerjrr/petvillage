// Teste de fumaça no navegador: o jogo abre, desenha o cenário e não gera erros,
// inclusive para quem já tem um animal salvo no servidor (caso da tela vazia de 18/12).
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
// Usa os mesmos cabeçalhos de segurança do vercel.json, para o teste pegar qualquer coisa que a política bloqueie.
const SEC = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).headers.find(h => h.source === '/(.*)').headers;
const srv = http.createServer((req, res) => { const f = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', ...Object.fromEntries(SEC.map(h => [h.key, h.value.replace('upgrade-insecure-requests', '')])) }); fs.createReadStream(f).pipe(res); }).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/`;
const now = Date.now(), iso = d => new Date(d).toISOString();
const pet = { id: '11111111-1111-1111-1111-111111111111', owner_id: 'me', name: 'Mimi', species: 'cat', color: 'Laranja', born_at: iso(now - 12 * 864e5), fed_at: iso(now), watered_at: iso(now), loved_at: iso(now), cleaned_at: iso(now), sick_since: iso(now - 864e5), cold_since: null, blanket: false, coins: 99 };
const api = { config: { googleClientId: 'test' }, pet: { player: { id: 'me', display_name: 'Teste', friend_code: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }, pet }, visits: { hostId: 'me', pets: [pet] }, shop: { coins: 99, items: [] }, rewards: { coins: 99, daily: { streak: 1, best: 1, claimedToday: true }, achievements: [] }, status: { ok: true }, session: { token: 'pv_teste' } };
let fails = 0;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
for (const saved of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } }); const errs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errs.push('CSP: ' + m.text()); });
  await page.route('**/api/**', r => { const k = r.request().url().split('/api/')[1].split('?')[0]; return r.fulfill({ status: 200, json: api[k] || {} }); });
  await page.route('**/accounts.google.com/**', r => r.abort()); await page.route('**/api.open-meteo.com/**', r => r.fulfill({ json: { current: { temperature_2m: 21, weather_code: 53, is_day: 1 } } }));
  await page.addInitScript(s => { localStorage.setItem('pv-weather', JSON.stringify({ lat: -23.5, lon: -46.6 })); if (s) localStorage.setItem('petvillage-v1', JSON.stringify({ id: '11111111-1111-1111-1111-111111111111', name: 'Mimi', species: 'Gato', color: 'Laranja', born: Date.now() - 12 * 864e5, food: Date.now(), water: Date.now(), clean: Date.now(), love: Date.now(), coins: 99, sickSince: Date.now() - 3600e3 })); window.google = { accounts: { id: { initialize(o) { window.__cb = o.callback; }, renderButton() { setTimeout(() => window.__cb({ credential: 'tok' }), 30); } } } }; }, saved);
  await page.goto(url); await page.waitForTimeout(1800);
  const colors = await page.evaluate(() => { const c = document.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4 * 97) s.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]); return s.size; });
  const hud = await page.isVisible('#hud');
  if (errs.length || colors < 30 || !hud) { fails++; console.log('FALHOU (animal salvo: ' + saved + ')', { errs, colors, hud }); }
  await page.close();
}
await browser.close(); srv.close();
console.log(fails ? `smoke: ${fails} falhas` : 'smoke: ok'); process.exit(fails ? 1 : 0);
