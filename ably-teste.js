// Só no preview: testa a conexão real com a Ably usando o mesmo código da corrida ao vivo.
import { connectLive } from './kart-live.js';
const log = (...a) => { document.getElementById('log').textContent += a.join(' ') + '\n'; console.log(...a); };
const who = Math.random().toString(36).slice(2, 8);
const get = async () => (await (await fetch('/api/rewards?ablytest=' + who + location.search.replace('?', '&'))).json()).token;
log('eu:', who); const nc = navigator.connection; log('rede:', navigator.onLine ? 'online' : 'offline', nc ? nc.type + ' ' + nc.effectiveType : ''); log('navegador:', navigator.userAgent);
try {
  const net = await connectLive({ roomId: 'teste', me: 'teste-' + who, token: await get(), info: { pet: who }, call: async () => ({ token: await get() }), debug: log });
  log('CONECTADO');
  net.onPresence(l => log('sala:', l.map(x => x.data.pet).join(', ')));
  net.onMessage((n, d, from) => log('msg', n, JSON.stringify(d), from));
  setInterval(() => net.publish('p', [Date.now(), who]), 3000);
} catch (e) { log('ERRO:', e.message || e); }
// teste direto: o aparelho alcança os servidores da Ably?
for (const u of ['https://main.realtime.ably.net/time', 'https://internet-up.ably-realtime.com/is-the-internet-up.txt']) fetch(u).then(r => r.text()).then(t => log('alcança', u.split('/')[2], '→ ok', t.slice(0, 20).trim()), e => log('alcança', u.split('/')[2], '→ FALHOU', e.message));
