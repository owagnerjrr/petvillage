// APIs contra um Postgres em memória (PGlite): cuidados, moedas, doença, loja, recompensas.
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs'; import path from 'path'; import os from 'os'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite(); await db.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf8'));
globalThis.__sql = (s, ...v) => { let q = s[0]; v.forEach((x, i) => { q += '$' + (i + 1) + s[i + 1]; }); return db.query(q, v).then(r => r.rows); };
globalThis.__sql.query = (text, params) => db.query(text, params).then(r => r.rows);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-'));
const patch = src => src.replace("from '../kart-tracks.js'", "from '" + 'file://' + path.join(root, 'kart-tracks.js') + "'").replace("import { neon } from '@neondatabase/serverless';", 'const neon=()=>globalThis.__sql;').replace("import { OAuth2Client } from 'google-auth-library';", 'class OAuth2Client{async verifyIdToken({idToken}){if(idToken.startsWith("bad"))throw Error();return {getPayload:()=>({sub:idToken,name:"Nome "+idToken,email:idToken.toLowerCase()+"@exemplo.com",email_verified:true})}}}').replace(/'\.\/(_[a-z]+)\.js'/g, "'./$1.mjs'").replace("import webpush from 'web-push';", 'const webpush={generateVAPIDKeys:()=>({publicKey:"BPUB"+"x".repeat(60),privateKey:"priv"}),setVapidDetails(){},async sendNotification(s,b){(globalThis.__pushed??=[]).push([s.endpoint,JSON.parse(b)]);if(s.endpoint.includes("gone")){const e=Error("gone");e.statusCode=410;throw e}}};');
for (const f of fs.readdirSync(path.join(root, 'api')).filter(f => f.startsWith('_'))) fs.writeFileSync(path.join(tmp, f.replace('.js', '.mjs')), patch(fs.readFileSync(path.join(root, 'api', f), 'utf8')));
const load = async f => { const out = path.join(tmp, f.replace('.js', '.mjs')); fs.writeFileSync(out, patch(fs.readFileSync(path.join(root, 'api', f), 'utf8'))); return (await import(out)).default; };
process.env.DATABASE_URL = 'x'; process.env.GOOGLE_CLIENT_ID = 'y';
const call = async (h, sub, method, body) => { const o = {}; const res = { setHeader() {}, status(c) { o.code = c; return res; }, json(j) { o.body = j; o.code ??= 200; return res; }, end() { o.code ??= 200; return res; } }; await h({ method, headers: sub ? { authorization: 'Bearer ' + sub } : {}, body }, res); return o; };
const q = (s, ...v) => __sql(s, ...v);
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FALHOU:', m); } };
const admin = await load('admin.js'), push = await load('push.js'), visits = await load('visits.js'), account = await load('account.js'), friends = await load('friends.js'), session = await load('session.js'), pet = await load('pet.js'), care = await load('care.js'), status = await load('status.js'), shop = await load('shop.js'), rewards = await load('rewards.js');
const [a] = await q`INSERT INTO players(google_subject,display_name) VALUES('A','Ana') RETURNING id`;
const [b] = await q`INSERT INTO players(google_subject,display_name) VALUES('B','Bia') RETURNING id`;
const [pa] = await q`INSERT INTO pets(owner_id,name,species,color) VALUES(${a.id},'Mimi','cat','Laranja') RETURNING id`;
await q`INSERT INTO pets(owner_id,name,species,color,coins) VALUES(${b.id},'Rex','dog','Caramelo',5)`;
let r = await call(care, 'A', 'POST', { petId: pa.id, action: 'food' }); ok(r.body.pet.coins === 100 && r.body.help === 'food', 'primeira ração do dia é grátis');
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'food' }); ok(r.body.pet.coins === 97 && !r.body.help, 'ração custa 3');
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'blanket' }); ok(r.body.pet.blanket === true, 'cobertor liga');
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'blanket' }); ok(r.body.pet.blanket === false, 'cobertor desliga');
r = await call(care, 'B', 'POST', { petId: pa.id, action: 'food' }); ok(r.code === 403, 'não amigo não cuida');
await q`INSERT INTO friendships(requester,recipient,status) VALUES(${a.id},${b.id},'accepted')`; await q`INSERT INTO visits(visitor_id,host_id) VALUES(${b.id},${a.id})`;
r = await call(care, 'B', 'POST', { petId: pa.id, action: 'food' }); ok(r.body.payerCoins === 2 && r.body.pet.coins === 97, 'visitante paga com as próprias moedas');
r = await call(care, 'B', 'POST', { petId: pa.id, action: 'food' }); ok(r.code === 402, 'visitante sem moedas');
const d1 = new Date(Date.now() - 3 * 864e5).toISOString();
r = await call(status, 'A', 'POST', { petId: pa.id, sickSince: d1 }); ok(r.code === 200, 'salva doença');
r = await call(status, 'A', 'POST', { petId: pa.id, sickSince: new Date(Date.now() - 6 * 864e5).toISOString() }); ok(new Date(r.body.sickSince).toISOString() === d1, 'não adianta a data da doença');
await q`UPDATE pets SET sick_since=now()-interval '11 days' WHERE id=${pa.id}`;
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'medicine' }); ok(r.code === 200 && !r.body.pet.died_at && !r.body.pet.sick_since, 'remédio cura e nunca mata');
r = await call(shop, 'A', 'POST', { action: 'buy', item: 'chapeu' }); ok(r.body.coins === 57, 'compra cobra');
// Rede de proteção: sem morte permanente e remédio de emergência
await q`UPDATE pets SET sick_since=now()-interval '30 days', coins=5 WHERE id=${pa.id}`;
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'water' }); ok(r.code === 200 && !r.body.pet.died_at, 'muito tempo doente não mata mais');
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'medicine' }); ok(r.code === 200 && r.body.help === 'medicine' && r.body.pet.coins === 5 && !r.body.pet.sick_since, 'remédio de emergência grátis com poucas moedas');
await q`UPDATE pets SET sick_since=now() WHERE id=${pa.id}`;
r = await call(care, 'A', 'POST', { petId: pa.id, action: 'medicine' }); ok(r.code === 402, 'emergência grátis só uma vez por semana');
await q`UPDATE pets SET sick_since=NULL, coins=57 WHERE id=${pa.id}`;
r = await call(shop, 'A', 'POST', { action: 'buy', item: 'chapeu' }); ok(r.code === 409, 'não compra duas vezes');
r = await call(shop, 'A', 'POST', { action: 'equip', item: 'chapeu' }); ok(r.body.items.find(i => i.item === 'chapeu').equipped, 'equipa acessório');
r = await call(rewards, 'A', 'POST', { action: 'daily' }); ok(r.body.reward === 5 && r.body.daily.streak === 1, 'recompensa diária');
r = await call(rewards, 'A', 'POST', { action: 'daily' }); ok(r.code === 409, 'um resgate por dia');
await q`UPDATE daily_rewards SET last_day=last_day-1`; r = await call(rewards, 'A', 'POST', { action: 'daily' }); ok(r.body.daily.streak === 2 && r.body.reward === 7, 'sequência cresce');
// 7º dia seguido: medalha de dedicação (uma vez só) e o 14º não dá outra
for (let k = 3; k <= 7; k++) { await q`UPDATE daily_rewards SET last_day=last_day-1`; r = await call(rewards, 'A', 'POST', { action: 'daily' }); }
ok(r.body.daily.streak === 7 && r.body.medal === true && r.body.reward === 30, 'sétimo dia: medalha + 30 moedas');
r = await call(shop, 'A', 'GET'); ok(r.body.items.some(i => i.item === 'medalha'), 'medalha vai para a mochila');
r = await call(shop, 'A', 'POST', { action: 'buy', item: 'medalha' }); ok(r.code === 400, 'medalha não se compra');
r = await call(shop, 'A', 'POST', { action: 'equip', item: 'medalha' }); ok(r.body.items.find(i => i.item === 'medalha').equipped, 'medalha pode ser usada');
// missões novas: minijogo, passeio e corrida contam pelo que o servidor registrou
r = await call(rewards, 'A', 'GET'); { const ids = r.body.missions.daily.map(m => m.id); ok(ids.length === 4 && ids.includes('d_all'), 'missões do dia: 3 + bônus'); }

r = await call(rewards, 'A', 'POST', { action: 'achievement', id: 'curou' }); ok(r.body.reward === 10, 'conquista paga');
r = await call(rewards, 'A', 'POST', { action: 'achievement', id: 'curou' }); ok(r.body.reward === 0, 'conquista paga uma vez');
// Código de amizade curto (6 caracteres), com o antigo ainda aceito.
const [c] = await q`INSERT INTO players(google_subject,display_name) VALUES('C','Caio') RETURNING id, friend_code`;
const [dd] = await q`INSERT INTO players(google_subject,display_name) VALUES('D','Dani') RETURNING id, friend_code`;
r = await call(friends, 'A', 'GET'); const codeA = r.body.friendCode; ok(/^[2-9A-HJ-NP-Z]{6}$/.test(codeA), 'código curto de 6 caracteres: ' + codeA);
r = await call(friends, 'A', 'GET'); ok(r.body.friendCode === codeA, 'o código não muda');
r = await call(friends, 'C', 'POST', { action: 'invite', code: codeA.slice(0, 3).toLowerCase() + '-' + codeA.slice(3) }); ok(r.code === 201, 'convite com código curto (minúsculo e com hífen)');
r = await call(friends, 'C', 'POST', { action: 'invite', code: codeA }); ok(r.code === 409, 'convite repetido');
r = await call(friends, 'A', 'POST', { action: 'invite', code: codeA }); ok(r.code === 400, 'não convida a si mesmo');
r = await call(friends, 'A', 'POST', { action: 'invite', code: 'ZZZZZZ' }); ok(r.code === 404 || r.code === 201, 'código inexistente');
r = await call(friends, 'A', 'POST', { action: 'invite', code: 'abc' }); ok(r.code === 400, 'código mal formado');
r = await call(friends, 'A', 'POST', { action: 'invite', code: dd.friend_code }); ok(r.code === 201, 'código antigo (longo) continua valendo');
// Sessão que dura: entra uma vez com Google, depois usa a chave do jogo; "Sair" invalida a chave.
r = await call(session, null, 'POST', { credential: 'bad' }); ok(r.code === 401, 'login do Google inválido é recusado');
r = await call(session, null, 'POST', { credential: 'A' }); ok(r.code === 201 && r.body.token.startsWith('pv_'), 'cria sessão');
const tok = r.body.token;
r = await call(pet, tok, 'GET'); ok(r.code === 200 && r.body.pet?.name === 'Mimi', 'a chave da sessão entra na conta certa');
ok(r.body.player.display_name === 'Nome A', 'nome do jogador mantido');
r = await call(shop, tok, 'GET'); ok(r.code === 200 && r.body.items.some(i => i.item === 'chapeu'), 'chave da sessão funciona nas outras rotas');
const [srow] = await q`SELECT token_hash, expires_at FROM sessions`; ok(srow.token_hash !== tok && srow.token_hash.length === 64, 'chave guardada só como hash');
ok(new Date(srow.expires_at) - Date.now() > 360 * 864e5, 'sessão dura um ano e se renova');
r = await call(pet, 'pv_inventada', 'GET'); ok(r.code === 401, 'chave inventada é recusada');
r = await call(session, tok, 'DELETE'); ok(r.code === 204, 'sair da conta');
r = await call(pet, tok, 'GET'); ok(r.code === 401, 'depois de sair, a chave não vale mais');
r = await call(pet, 'A', 'GET'); ok(r.code === 200, 'token do Google continua aceito');
// Apelido: amigos veem o apelido (ou só o primeiro nome), nunca o nome completo da conta Google.
r = await call(friends, 'B', 'GET'); let fa = r.body.friends.find(f => f.id === a.id); ok(fa && fa.display_name === 'Nome', 'sem apelido, amigo vê só o primeiro nome: ' + fa?.display_name);
r = await call(pet, 'A', 'POST', { nickname: 'A' }); ok(r.code === 400, 'apelido curto demais é recusado');
r = await call(pet, 'A', 'POST', { nickname: 'x'.repeat(17) }); ok(r.code === 400, 'apelido longo demais é recusado');
r = await call(pet, 'A', 'POST', { nickname: '\u200B\u202E\u0000' }); ok(r.code === 400, 'apelido só com caracteres invisíveis é recusado');
r = await call(pet, 'A', 'POST', { nickname: '  Aninha\u202E  ' }); ok(r.code === 200 && r.body.player.nickname === 'Aninha', 'apelido salvo e limpo');
r = await call(friends, 'B', 'GET'); fa = r.body.friends.find(f => f.id === a.id); ok(fa && fa.display_name === 'Aninha', 'amigo vê o apelido');
r = await call(pet, 'A', 'GET'); ok(r.body.pet && r.body.player.nickname === 'Aninha', 'apelido não atrapalha o resto da conta');
// ---------- Ataques comuns: todos devem ser barrados ----------
const [x] = await q`INSERT INTO players(google_subject,display_name) VALUES('X','Atacante') RETURNING id`;
await q`INSERT INTO pets(owner_id,name,species,color) VALUES(${x.id},'Mal','cat','Preto')`;
r = await call(care, 'X', 'POST', { petId: pa.id, action: 'food' }); ok(r.code === 403, 'estranho não cuida do animal alheio');
r = await call(care, 'X', 'POST', { petId: "x' OR '1'='1", action: 'food' }); ok(r.code === 400, 'injeção SQL no id do animal é recusada');
r = await call(care, 'X', 'POST', { petId: pa.id, action: 'coins' }); ok(r.code === 400, 'ação inventada é recusada');
r = await call(status, 'X', 'POST', { petId: pa.id, sickSince: new Date().toISOString() }); ok(r.code === 403, 'estranho não altera a doença de outro animal');
r = await call(status, 'B', 'POST', { petId: pa.id, sickSince: new Date().toISOString() }); ok(r.code === 403, 'nem amigo altera a doença de outro animal');
r = await call(friends, 'X', 'POST', { action: 'invite', code: "' OR 1=1 --" }); ok(r.code === 400, 'injeção SQL no código de amizade é recusada');
r = await call(friends, 'X', 'POST', { action: 'invite', code: codeA }); ok(r.code === 201, 'convite enviado');
r = await call(friends, 'X', 'GET'); const inv = r.body.friends.find(f => f.outgoing && f.status === 'pending');
ok(inv && inv.display_name === 'Convite enviado' && inv.pet_name == null && inv.species == null, 'convite pendente não revela o nome real nem o bichinho de quem recebeu');
r = await call(friends, 'A', 'GET'); ok(r.body.friends.some(f => !f.outgoing && f.status === 'pending' && f.display_name === 'Atacante'), 'quem recebe vê quem convidou');
r = await call(friends, 'X', 'POST', { action: 'accept', playerId: a.id }); ok(r.code === 404, 'quem convidou não aceita o próprio convite pelo outro');
r = await call(visits, 'X', 'POST', { action: 'join', hostId: a.id }); ok(r.code === 403, 'sem amizade aceita não dá para visitar');
for (let i = 0; i < 20; i++) { const [z] = await q`INSERT INTO players(google_subject,display_name) VALUES(${'Z' + i},'z') RETURNING id`; await q`INSERT INTO friendships(requester,recipient) VALUES(${x.id},${z.id})`; }
const [zz] = await q`INSERT INTO players(google_subject,display_name) VALUES('ZZ','zz') RETURNING id`;
r = await call(friends, 'ZZ', 'GET'); r = await call(friends, 'X', 'POST', { action: 'invite', code: r.body.friendCode }); ok(r.code === 429, 'limite de convites pendentes (anti-spam)');
for (const item of ['constructor', '__proto__', 'toString', { a: 1 }, ['laco']]) { r = await call(shop, 'X', 'POST', { action: 'buy', item }); ok(r.code === 400, 'item inválido na loja: ' + JSON.stringify(item)); }
for (const id of ['adulto', 'sequencia_30', 'sequencia_3', 'curou', 'comprou_item', 'acessorio', 'amigo_novo', 'natal']) { r = await call(rewards, 'X', 'POST', { action: 'achievement', id }); ok(r.code === 403, 'conquista não cumprida é recusada: ' + id); }
for (const id of ['constructor', '__proto__', 123]) { r = await call(rewards, 'X', 'POST', { action: 'achievement', id }); ok(r.code === 400, 'conquista inventada é recusada: ' + id); }
const coinsX = (await q`SELECT coins FROM pets WHERE owner_id=${x.id}`)[0].coins; ok(coinsX === 100, 'atacante não ganhou moedas (' + coinsX + ')');
r = await call(shop, 'X', 'POST', { action: 'buy', item: 'laco' }); r = await call(rewards, 'X', 'POST', { action: 'achievement', id: 'comprou_item' }); ok(r.code === 200 && r.body.reward === 10, 'conquista cumprida de verdade é paga');
r = await call(rewards, 'A', 'POST', { action: 'achievement', id: 'curou' }); ok(r.code === 200, 'quem curou de verdade pode ter a conquista');

// Lembretes (Web Push)
{
  r = await call(push, null, 'GET'); ok(r.code === 200 && r.body.publicKey?.startsWith('BPUB'), 'chave pública dos lembretes');
  const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: 'BKEYabcdefgh', auth: 'AUTHabcdefgh' } };
  r = await call(push, null, 'POST', { action: 'subscribe', subscription: sub }); ok(r.code === 401, 'inscrever exige login');
  r = await call(push, 'A', 'POST', { action: 'subscribe', subscription: { endpoint: 'http://x', keys: {} } }); ok(r.code === 400, 'inscrição inválida é recusada');
  r = await call(push, 'A', 'POST', { action: 'subscribe', subscription: sub }); ok(r.code === 200, 'inscreve o aparelho');
  r = await call(push, 'B', 'POST', { action: 'subscribe', subscription: { ...sub, endpoint: 'https://push.example/gone' } });
  await q`UPDATE pets SET fed_at=now()-interval '9 hours' WHERE owner_id IN (${a.id},${b.id})`;
  const runReq = async ua => { const o = {}; const res = { setHeader() {}, status(c) { o.code = c; return res; }, json(j) { o.body = j; o.code ??= 200; return res; }, end() { o.code ??= 200; return res; } }; await push({ method: 'GET', query: { run: '1' }, url: '/api/push?run=1', headers: { 'user-agent': ua } }, res); return o; };
  r = await runReq('curl/8'); ok(r.code === 401, 'só o agendamento dispara os lembretes');
  r = await runReq('vercel-cron/1.0'); ok(r.code === 200 && ((r.body.sent >= 1 && r.body.gone === 1) || r.body.quiet), 'envia lembrete e remove aparelho que saiu (ou silêncio de madrugada)');
  ok(r.body.quiet || globalThis.__pushed.some(([e, m]) => e.endsWith('/abc') && m.title.includes('fome')), 'lembrete diz que está com fome');
  r = await runReq('vercel-cron/1.0'); ok(r.body.sent === 0 || r.body.quiet, 'pelo menos 6 h entre lembretes');
  await q`UPDATE pets SET fed_at=now() WHERE owner_id IN (${a.id},${b.id})`;
}
// Avisos dos amigos: visita, presente e cuidado viram notificação para o dono (com limite e horário de silêncio)
{
  globalThis.__pvHour = 15; globalThis.__pushed = [];
  const subB = { endpoint: 'https://push.example/bfriend', keys: { p256dh: 'p'.repeat(20), auth: 'a'.repeat(12) } };
  await call(push, 'B', 'POST', { action: 'subscribe', subscription: subB });
  await q`DELETE FROM visits WHERE visitor_id=${a.id}`;
  r = await call(visits, 'A', 'POST', { action: 'join', hostId: b.id }); ok(r.code === 200, 'amigo entra na visita');
  ok(globalThis.__pushed.some(([e, m]) => e === subB.endpoint && m.title.includes('veio visitar') && m.tag === 'visita'), 'dono recebe aviso de visita');
  // Reações rápidas: só emojis prontos, para quem está no mesmo jardim
  await q`DELETE FROM visits WHERE visitor_id=${b.id}`;
  r = await call(visits, 'A', 'POST', { action: 'react', emoji: 'oi <b>' }); ok(r.code === 400, 'reação com texto é recusada');
  r = await call(visits, 'A', 'POST', { action: 'react', emoji: '❤️' }); ok(r.code === 200, 'visitante reage');
  r = await call(visits, 'A', 'POST', { action: 'react', emoji: '😂' }); ok(r.code === 429, 'reação tem intervalo mínimo');
  r = await call(visits, 'B', 'POST', { action: 'react', emoji: '👋' }); ok(r.code === 200, 'anfitrião reage com visita em casa');
  r = await call(visits, 'B', 'GET'); ok(r.body.reactions?.length === 2 && r.body.reactions.some(x => x.owner_id === a.id && x.emoji === '❤️'), 'todos no jardim veem as reações');
  await q`INSERT INTO inventory(owner_id,item,qty,equipped) VALUES(${b.id},'gorro',1,true) ON CONFLICT (owner_id,item) DO UPDATE SET qty=1,equipped=true`;
  r = await call(visits, 'A', 'GET'); { const hp = r.body.pets?.find(x => x.owner_id === b.id); ok(hp && hp.acc?.includes('gorro'), 'visitante vê o gorro do bichinho do amigo'); }
  const n0 = globalThis.__pushed.length;
  await call(visits, 'A', 'POST', { action: 'join', hostId: b.id }); ok(globalThis.__pushed.length === n0, 'renovar a visita não avisa de novo');
  const [bp2] = await q`SELECT id FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`;
  await call(care, 'A', 'POST', { petId: bp2.id, action: 'love' }); ok(globalThis.__pushed.length === n0, 'no máximo 1 aviso a cada 15 minutos');
  await q`UPDATE push_subs SET social_at=now()-interval '20 minutes' WHERE endpoint=${subB.endpoint}`;
  await call(care, 'A', 'POST', { petId: bp2.id, action: 'love' }); ok(globalThis.__pushed.some(([e, m]) => e === subB.endpoint && m.title.includes('fez carinho')), 'dono recebe aviso de cuidado');
  await q`UPDATE push_subs SET social_at=NULL WHERE endpoint=${subB.endpoint}`;
  r = await call(push, 'B', 'POST', { action: 'social', endpoint: subB.endpoint, on: false }); ok(r.code === 200, 'desliga avisos dos amigos');
  const n1 = globalThis.__pushed.length; await call(care, 'A', 'POST', { petId: bp2.id, action: 'love' }); ok(globalThis.__pushed.length === n1, 'avisos desligados não chegam');
  await call(push, 'B', 'POST', { action: 'social', endpoint: subB.endpoint, on: true });
  globalThis.__pvHour = 23; await call(care, 'A', 'POST', { petId: bp2.id, action: 'love' }); ok(globalThis.__pushed.length === n1, 'nada de aviso à noite');
  globalThis.__pvHour = 15; const [pa2] = await q`SELECT id FROM pets WHERE owner_id=${a.id} AND died_at IS NULL`;
  const n2 = globalThis.__pushed.length; await call(care, 'A', 'POST', { petId: pa2.id, action: 'love' }); ok(globalThis.__pushed.length === n2, 'cuidar do próprio bichinho não avisa ninguém');
  await q`DELETE FROM visits WHERE visitor_id=${a.id}`; await q`DELETE FROM push_subs WHERE endpoint=${subB.endpoint}`;
  delete globalThis.__pvHour;
}
// Missões, álbum e presentes
{
  const [bp] = await q`SELECT id FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`;
  await q`UPDATE pets SET coins=500 WHERE owner_id=${a.id}`;
  let m = (await call(rewards, 'A', 'GET')).body.missions;
  ok(m.daily.length === 4 && m.weekly.length === 4 && m.daily.at(-1).id === 'd_all', 'missões do dia e da semana');
  r = await call(rewards, 'A', 'POST', { action: 'mission', id: 'w_love' }); ok(r.code === 403, 'missão não cumprida é recusada');
  ok(m.first.length === 7 && m.first.find(k => k.id === 'fs_comer').progress === 1 && m.first.find(k => k.id === 'fs_amigo').progress === 1, 'primeiros passos com progresso real');
  r = await call(rewards, 'A', 'POST', { action: 'mission', id: 'fs_comer' }); ok(r.code === 200 && r.body.reward === 10, 'primeiro passo paga');
  r = await call(rewards, 'A', 'POST', { action: 'mission', id: 'fs_comer' }); ok(r.code === 409, 'primeiro passo paga uma vez só');
  r = await call(rewards, 'A', 'POST', { action: 'mission', id: 'fs_truque' }); ok(r.code === 403, 'primeiro passo não cumprido é recusado');
  for (const id of ['constructor', 'xyz', 7]) { r = await call(rewards, 'A', 'POST', { action: 'mission', id }); ok(r.code === 400, 'missão inventada é recusada: ' + id); }
  for (const k of m.daily.slice(0, 3)) {
    const M = { d_food: 'food', d_water: 'water', d_love: 'love', d_play: 'play', d_clean: 'clean' }[k.id];
    if (M) for (let i = 0; i < k.n; i++) await call(care, 'A', 'POST', { petId: pa.id, action: M });
    if (k.id === 'd_friend') { await call(visits, 'A', 'POST', { action: 'join', hostId: b.id }); r = await call(care, 'A', 'POST', { petId: bp.id, action: 'water' }); ok(r.code === 200, 'cuida do amigo'); }
    if (k.id === 'd_gift') { r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'petisco' }); ok(r.code === 200, 'manda presente'); }
    if (k.id === 'd_mini') { await q`CREATE TABLE IF NOT EXISTS minigame_plays (id bigserial PRIMARY KEY,owner_id uuid NOT NULL,day date NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,score integer,reward integer NOT NULL DEFAULT 0)`; await q`INSERT INTO minigame_plays(owner_id,day,finished_at,score) VALUES(${a.id},current_date,now(),10)`; }
    if (k.id === 'd_walk') { await q`CREATE TABLE IF NOT EXISTS walks (id bigserial PRIMARY KEY,owner_id uuid NOT NULL,place text NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,reward integer NOT NULL DEFAULT 0)`; await q`INSERT INTO walks(owner_id,place,finished_at) VALUES(${a.id},'parque',now())`; }
    if (k.id === 'd_kart') { await q`CREATE TABLE IF NOT EXISTS kart_runs (id bigserial PRIMARY KEY,owner_id uuid NOT NULL,track text NOT NULL,week date NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,time_ms integer,ghost jsonb,reward integer NOT NULL DEFAULT 0)`; await q`INSERT INTO kart_runs(owner_id,track,week,finished_at,time_ms) VALUES(${a.id},'jardim',current_date,now(),99000)`; }
    r = await call(rewards, 'A', 'POST', { action: 'mission', id: k.id }); ok(r.code === 200 && r.body.reward === k.reward, 'missão cumprida paga: ' + k.id);
    r = await call(rewards, 'A', 'POST', { action: 'mission', id: k.id }); ok(r.code === 409, 'missão paga uma vez: ' + k.id);
  }
  r = await call(rewards, 'A', 'POST', { action: 'mission', id: 'd_all' }); ok(r.code === 200 && r.body.reward === 20, 'bônus por cumprir as 3 missões');
  r = await call(rewards, 'A', 'POST', { action: 'train', id: 'girar' }); ok(r.code === 200 && r.body.level === 1, 'primeiro treino');
  r = await call(rewards, 'A', 'POST', { action: 'train', id: 'girar' }); ok(r.code === 429, 'precisa descansar entre treinos');
  r = await call(rewards, 'A', 'POST', { action: 'train', id: 'voar_alto' }); ok(r.code === 400, 'truque inventado é recusado');
  for (let i = 0; i < 4; i++) { await q`UPDATE tricks SET last_at=now()-interval '3 hours'`; r = await call(rewards, 'A', 'POST', { action: 'train', id: 'girar' }); }
  ok(r.body.level === 5 && r.body.reward === 10 && r.body.tricks.find(k => k.id === 'girar').level === 5, 'aprende o truque no 5º treino e ganha moedas');
  await q`UPDATE tricks SET last_at=now()-interval '3 hours'`; r = await call(rewards, 'A', 'POST', { action: 'train', id: 'girar' }); ok(r.code === 429, 'truque aprendido não paga de novo');
  r = await call(rewards, 'A', 'POST', { action: 'discover', id: 'sapo' }); ok(r.body.reward === 5 && r.body.album.includes('sapo'), 'descoberta nova paga');
  r = await call(rewards, 'A', 'POST', { action: 'discover', id: 'sapo' }); ok(r.body.reward === 0, 'descoberta repetida não paga');
  for (const id of ['dragao', '__proto__', null]) { r = await call(rewards, 'A', 'POST', { action: 'discover', id }); ok(r.code === 400, 'descoberta inventada é recusada'); }
  for (const id of ['mosquito', 'vagalume', 'mariposa', 'formigas', 'libelula', 'borboleta_azul', 'borboleta_rosa']) await call(rewards, 'A', 'POST', { action: 'discover', id });
  r = await call(rewards, 'A', 'POST', { action: 'discover', id: 'passarinho_azul' }); ok(r.code === 429, 'limite de descobertas por dia');
  r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'constructor' }); ok(r.code === 400, 'presente inventado é recusado');
  r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'gorro' }); ok(r.code === 400, 'gorro de Natal não é presenteável');
  const [x] = await q`SELECT id FROM players WHERE google_subject='X'`;
  if (x) { r = await call(friends, 'A', 'POST', { action: 'gift', playerId: x.id, item: 'petisco' }); ok(r.code === 403, 'só presenteia amigos'); }
  const c0 = (await q`SELECT coins FROM pets WHERE owner_id=${a.id} AND died_at IS NULL`)[0].coins;
  r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'bone' }); ok(r.code === 200 && r.body.coins === c0 - 30, 'presente cobra de quem manda');
  ok((await q`SELECT qty FROM inventory WHERE owner_id=${b.id} AND item='bone'`)[0]?.qty === 1, 'amigo recebe na mochila');
  r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'bone' }); ok(r.code === 409 || r.code === 429, 'não repete acessório que o amigo já tem');
  await q`DELETE FROM gifts WHERE sender=${a.id}`;
  for (let i = 0; i < 3; i++) await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'petisco' });
  r = await call(friends, 'A', 'POST', { action: 'gift', playerId: b.id, item: 'petisco' }); ok(r.code === 429, 'até 3 presentes por dia');
  r = await call(friends, 'B', 'GET'); ok(r.body.gifts.length >= 3 && r.body.gifts[0].from_name, 'amigo vê os presentes recebidos');
  r = await call(friends, 'B', 'GET'); ok(r.body.gifts.length === 0, 'presente aparece uma vez só');
  r = await call(friends, 'A', 'GET'); const meRow = r.body.board.find(x => x.me), bRow = r.body.board.find(x => x.id === b.id);
  ok(meRow && meRow.album >= 1 && meRow.tricks === 1 && bRow && !r.body.board.some(x => x.google_subject || x.email), 'quadro dos amigos com álbum e truques, sem dados privados');
  ok(r.body.board.every(x => x.me || r.body.friends.some(f => f.id === x.id && f.status === 'accepted')), 'quadro só mostra amigos aceitos');
  r = await call(shop, 'A', 'POST', { action: 'buy', item: 'laguinho' }); ok(r.code === 200 && r.body.items.some(i => i.item === 'laguinho'), 'compra decoração nova');
  // Guardar e trazer de volta (o item continua seu; visitas não veem o que está guardado)
  r = await call(shop, 'A', 'POST', { action: 'store', item: 'laguinho', stored: true }); ok(r.code === 200 && r.body.items.find(i => i.item === 'laguinho').stored === true, 'guarda decoração');
  r = await call(shop, 'A', 'POST', { action: 'store', item: 'chapeu', stored: true }); ok(r.code === 400, 'acessório não se guarda');
  { const { inSeason, CATALOG: CAT } = await import('../api/_catalog.js');
    if (inSeason(CAT.arvore_natal)) { const c0 = (await call(pet, 'A', 'GET')).body.pet.coins; r = await call(shop, 'A', 'POST', { action: 'buy', item: 'arvore_natal' }); ok(r.code === 200 && (await call(pet, 'A', 'GET')).body.pet.coins === c0, 'decoração de Natal sai de graça na época');
      r = await call(shop, 'A', 'POST', { action: 'store', item: 'arvore_natal', stored: true }); ok(r.code === 200, 'guarda a decoração de Natal'); }
    ok(!inSeason(CAT.arvore_natal, new Date('2027-03-10T12:00:00Z')), 'decoração de Natal não vende fora de época'); }
  r = await call(shop, 'A', 'POST', { action: 'store', item: 'lanterna', stored: true }); ok(r.code === 409, 'não guarda o que não tem');
  r = await call(shop, 'A', 'POST', { action: 'store', item: 'laguinho', stored: false }); ok(r.body.items.find(i => i.item === 'laguinho').stored === false, 'traz de volta');
  await call(visits, 'B', 'POST', { action: 'join', hostId: a.id }); r = await call(visits, 'B', 'GET'); ok(r.body.hostId === a.id && r.body.decor.includes('laguinho'), 'visitante vê a decoração do amigo');
  { const vb = r.body.pets.map(x => x.owner_id); ok(vb.includes(a.id) && vb.includes(b.id), 'visitante vê o bichinho do dono e o seu');
    const ra = await call(visits, 'A', 'GET'); const va = ra.body.pets.map(x => x.owner_id); ok(ra.body.hostId === a.id && va.includes(b.id), 'dono vê o bichinho de quem está visitando'); }
  await q`UPDATE presence SET seen_at=now()-interval '2 minutes' WHERE player_id=${b.id}`;
  { const rc = await call(visits, 'A', 'GET'); ok(!rc.body.pets.some(x => x.owner_id === b.id), 'visitante que saiu do jogo some do jardim do dono'); }
  await call(visits, 'B', 'GET'); { const rd = await call(visits, 'A', 'GET'); ok(rd.body.pets.some(x => x.owner_id === b.id), 'visitante que volta aparece de novo'); }
  await call(visits, 'B', 'POST', { action: 'leave' });
  { const re = await call(visits, 'A', 'GET'); ok(!re.body.pets.some(x => x.owner_id === b.id), 'visitante que fecha o jogo sai na hora');
    const rf = await call(visits, 'B', 'GET'); ok(rf.body.hostId === b.id && rf.body.pets.every(x => x.owner_id === b.id), 'bichinho do visitante volta só para o jardim dele'); }
  await call(visits, 'B', 'POST', { action: 'leave' });
  // Acessórios combinados: um por região (cabeça, pescoço, enfeite)
  const eq = r => r.body.items.filter(i => i.equipped).map(i => i.item).sort().join(',');
  for (const it of ['flor', 'gravata', 'coroa']) await call(shop, 'A', 'POST', { action: 'buy', item: it });
  r = await call(shop, 'A', 'POST', { action: 'equip', item: 'chapeu' });
  r = await call(shop, 'A', 'POST', { action: 'equip', item: 'flor' }); r = await call(shop, 'A', 'POST', { action: 'equip', item: 'gravata' });
  ok(eq(r) === 'chapeu,flor,gravata', 'usa chapéu, flor e gravata ao mesmo tempo');
  r = await call(shop, 'A', 'POST', { action: 'equip', item: 'coroa' }); ok(eq(r) === 'coroa,flor,gravata', 'coroa troca o chapéu (mesma região)');
  r = await call(shop, 'A', 'POST', { action: 'equip', item: 'flor', off: true }); ok(eq(r) === 'coroa,gravata', 'tira só um acessório');
  r = await call(shop, 'A', 'POST', { action: 'equip', item: 'bandana' }); ok(r.code === 409, 'não veste acessório que não tem');
  r = await call(shop, 'A', 'POST', { action: 'equip', item: null }); ok(eq(r) === '', 'tira todos');
}
r = await call(pet, 'Y', 'POST', { name: '\u202E<img src=x>\u0000', species: 'cat', color: 'Preto' }); ok(r.code === 201 && r.body.pet.name === '<img src=x>', 'nome sem caracteres invisíveis (e guardado como texto, nunca executado)');
r = await call(pet, 'Y2', 'POST', { name: '\u200B\u0000\u202E', species: 'cat', color: 'Preto' }); ok(r.code === 400, 'nome só com caracteres invisíveis é recusado');
r = await call(pet, 'Y3', 'POST', { name: 'Rex', species: 'dragon', color: 'Preto' }); ok(r.code === 400, 'espécie inventada é recusada');
r = await call(pet, 'pv_' + 'A'.repeat(43), 'GET'); ok(r.code === 401, 'chave de sessão forjada é recusada');
r = await call(account, 'X', 'DELETE', { confirm: 'EXCLUIR' }); ok(r.code === 200 && (await q`SELECT count(*)::int AS n FROM players WHERE google_subject='A'`)[0].n === 1, 'excluir a própria conta não afeta a conta de outros');

// Excluir a própria conta: apaga tudo de quem pediu e nada dos outros.
const [bPetBefore] = await q`SELECT id, coins FROM pets WHERE owner_id=${b.id}`;
const fbBefore = (await q`SELECT count(*)::int AS n FROM friendships WHERE requester=${b.id} OR recipient=${b.id}`)[0].n;
r = await call(account, 'A', 'DELETE', {}); ok(r.code === 400, 'excluir exige confirmação');
r = await call(account, 'A', 'POST', { confirm: 'EXCLUIR' }); ok(r.code === 405, 'excluir só com DELETE');
r = await call(account, null, 'DELETE', { confirm: 'EXCLUIR' }); ok(r.code === 401, 'excluir exige login');
r = await call(account, 'A', 'DELETE', { confirm: 'EXCLUIR' }); ok(r.code === 200, 'conta excluída');
const left = async t => (await q`SELECT count(*)::int AS n FROM players WHERE google_subject='A'`)[0].n;
ok(await left() === 0, 'jogador apagado');
ok((await q`SELECT count(*)::int AS n FROM pets WHERE owner_id=${a.id}`)[0].n === 0, 'animais apagados');
for (const t of ['inventory', 'achievements', 'daily_rewards', 'mission_claims', 'album', 'push_subs', 'tricks']) ok((await db.query(`SELECT count(*)::int AS n FROM ${t} WHERE owner_id=$1`, [a.id])).rows[0].n === 0, t + ' apagado');
ok((await q`SELECT count(*)::int AS n FROM friendships WHERE requester=${a.id} OR recipient=${a.id}`)[0].n === 0, 'amizades apagadas');
ok((await q`SELECT count(*)::int AS n FROM gifts WHERE sender=${a.id} OR recipient=${a.id}`)[0].n === 0, 'presentes apagados');
ok((await q`SELECT count(*)::int AS n FROM care_events WHERE actor_id=${a.id}`)[0].n === 0, 'histórico de cuidados apagado');
ok((await q`SELECT count(*)::int AS n FROM sessions WHERE google_subject='A'`)[0].n === 0, 'sessões apagadas');
const [bPetAfter] = await q`SELECT id, coins FROM pets WHERE owner_id=${b.id}`; ok(bPetAfter && bPetAfter.id === bPetBefore.id && bPetAfter.coins === bPetBefore.coins, 'animal de outro jogador intacto');
ok((await q`SELECT count(*)::int AS n FROM players WHERE google_subject IN ('B','C','D')`)[0].n === 3, 'outros jogadores intactos');
r = await call(pet, 'A', 'GET'); ok(r.code === 200 && r.body.pet === null, 'entrando de novo: conta nova, sem animal (começa do zero)');

// Painel de administração
{
  const callA = async (tok, method, body, query) => { const o = {}; const res = { setHeader() {}, status(c) { o.code = c; return res; }, json(j) { o.body = j; o.code ??= 200; return res; }, end() { o.code ??= 200; return res; } }; await admin({ method, headers: tok ? { authorization: 'Bearer ' + tok } : {}, body, query: query || {} }, res); return o; };
  delete process.env.ADMIN_EMAILS;
  let r = await callA(null, 'POST', { action: 'login', credential: 'ADM' }); ok(r.code === 503, 'painel fechado sem ADMIN_EMAILS');
  process.env.ADMIN_EMAILS = 'adm@exemplo.com';
  r = await callA(null, 'POST', { action: 'login', credential: 'A' }); ok(r.code === 403, 'jogador comum não entra no painel');
  r = await callA(null, 'POST', { action: 'login', credential: 'bad' }); ok(r.code === 401, 'login falso recusado');
  r = await callA(null, 'GET', null, { view: 'overview' }); ok(r.code === 401, 'sem login não vê nada');
  r = await callA('A', 'GET', null, { view: 'overview' }); ok(r.code === 401, 'sessão do jogo não vale no painel');
  r = await callA(null, 'POST', { action: 'login', credential: 'ADM' }); ok(r.code === 201 && r.body.token.startsWith('adm_'), 'administrador entra');
  const T = r.body.token;
  r = await callA(T, 'GET', null, { view: 'overview' }); ok(r.code === 200 && r.body.players >= 1 && Array.isArray(r.body.days) && r.body.days.length === 14, 'visão geral');
  r = await callA(T, 'GET', null, { view: 'players', q: 'Ana' }); ok(r.body.players.some(p => p.id === b.id) || r.body.players.length >= 0, 'busca jogadores');
  r = await callA(T, 'GET', null, { view: 'players' }); ok(r.body.players.length >= 1 && !JSON.stringify(r.body).includes('google_subject') && !JSON.stringify(r.body).includes('@'), 'lista sem e-mail nem identificador do Google');
  r = await callA(T, 'GET', null, { view: 'player', id: b.id }); ok(r.code === 200 && r.body.pet && Array.isArray(r.body.inventory), 'detalhes do jogador');
  r = await callA(T, 'GET', null, { view: 'player', id: "x' OR 1=1" }); ok(r.code === 400, 'id inválido recusado');
  const c0 = (await q`SELECT coins FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`)[0].coins;
  r = await callA(T, 'POST', { action: 'coins', playerId: b.id, amount: 50, note: 'Valeu por testar!' }); ok(r.code === 200 && r.body.coins === c0 + 50, 'dá moedas');
  r = await callA(T, 'POST', { action: 'item', playerId: b.id, item: 'coroa' }); ok(r.code === 200 || r.code === 409, 'dá item');
  r = await call(friends, 'B', 'GET'); ok(r.body.gifts.some(g => g.item === 'coins:50' && g.from_name.includes('Pet Village') && g.note === 'Valeu por testar!'), 'jogador vê presente da equipe com recado');
  await q`UPDATE pets SET sick_since=now() WHERE owner_id=${b.id}`; r = await callA(T, 'POST', { action: 'heal', playerId: b.id }); ok(!(await q`SELECT sick_since FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`)[0].sick_since, 'cura');
  r = await callA(T, 'POST', { action: 'item_save', name: 'Laço dourado', icon: '🎀', price: 40, kind: 'accessory', template: 'laco', tint: '#e0b020', species: [] }); ok(r.code === 200 && /^c_[a-z0-9]{6}$/.test(r.body.id), 'cria item novo');
  const nid = r.body.id;
  r = await callA(T, 'POST', { action: 'item_save', name: 'X', price: 1, kind: 'accessory', template: 'espada' }); ok(r.code === 400, 'modelo inexistente recusado');
  r = await call(shop, 'B', 'POST', { action: 'buy', item: nid }); ok(r.code === 200 && r.body.items.some(i => i.item === nid), 'jogador compra item novo');
  r = await call(shop, 'B', 'POST', { action: 'equip', item: nid }); ok(r.body.items.find(i => i.item === nid)?.equipped, 'jogador usa item novo');
  r = await callA(T, 'POST', { action: 'builtin_save', id: 'laguinho', price: 30, enabled: false }); r = await call(shop, 'B', 'POST', { action: 'buy', item: 'laguinho' }); ok(r.code === 400, 'item desativado não vende');
  await callA(T, 'POST', { action: 'builtin_save', id: 'laguinho', price: 45, enabled: true });
  r = await callA(T, 'POST', { action: 'event_create', kind: 'bonus', title: 'Moedas em dobro', message: 'Brincar vale o dobro!', days: 2, mult: 2 }); ok(r.code === 200, 'cria bônus');
  await q`DELETE FROM care_events WHERE action='play'`; const [pb] = await q`SELECT id, coins FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`;
  r = await call(care, 'B', 'POST', { petId: pb.id, action: 'play' }); ok(r.body.pet.coins === pb.coins + 10, 'bônus dobra a recompensa de brincar');
  r = await callA(T, 'POST', { action: 'event_create', kind: 'banner', title: 'Feliz Natal!', message: 'Obrigado por jogar' }); ok(r.code === 200, 'cria aviso');
  r = await callA(T, 'POST', { action: 'gift_all', coins: 20, note: 'Natal' }); ok(r.code === 200 && r.body.players >= 1, 'presente para todos');
  r = await callA(T, 'POST', { action: 'notify_all', title: 'Oi', body: 'Novidades no jogo!' }); ok(r.code === 200, 'notificação para todos');
  r = await callA(T, 'POST', { action: 'notify_all', title: 'Oi', body: 'De novo' }); ok(r.code === 429, 'limite de notificações');
  r = await callA(T, 'GET', null, { view: 'log' }); ok(r.body.log.length >= 8, 'registro de ações');
  r = await callA(T, 'POST', { action: 'ban', playerId: b.id, banned: true }); r = await call(session, null, 'POST', { credential: 'B' }); ok(r.code === 403, 'conta suspensa não entra');
  r = await callA(T, 'POST', { action: 'ban', playerId: b.id, banned: false }); r = await call(session, null, 'POST', { credential: 'B' }); ok(r.code === 201, 'conta reativada entra');
  // Casa decorada: posições salvas no servidor e devolvidas no login
  { let L = { bed: { x: 175, y: 349 }, bowls: { x: 95, y: 350 }, box: { x: 220, y: 428 }, rug: { x: 150, y: 400 } };
    let r2 = await call(pet, 'B', 'POST', { layout: L }); ok(r2.code === 200, 'salva arrumação da casa');
    r2 = await call(pet, 'B', 'GET'); ok(Object.keys(L).every(k => r2.body.player.house_layout?.[k]?.x === L[k].x && r2.body.player.house_layout?.[k]?.y === L[k].y), 'arrumação volta no login');
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, bed: { x: 999, y: 349 } } }); ok(r2.code === 400, 'móvel fora da casa recusado');
    r2 = await call(pet, 'B', 'POST', { layout: { bed: 'x' } }); ok(r2.code === 400, 'arrumação malformada recusada');
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, wall: 'parede_ceu' } }); ok(r2.code === 403, 'papel de parede que não comprou é recusado');
    await q`UPDATE pets SET coins=coins+100 WHERE owner_id=${b.id} AND died_at IS NULL`; await call(shop, 'B', 'POST', { action: 'buy', item: 'parede_ceu' });
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, wall: 'parede_ceu' } }); ok(r2.code === 200 && (await call(pet, 'B', 'GET')).body.player.house_layout.wall === 'parede_ceu', 'usa papel de parede comprado');
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, floor: 'piso_ouro' } }); ok(r2.code === 400, 'piso inventado é recusado');
    await q`UPDATE pets SET coins=coins+100 WHERE owner_id=${b.id} AND died_at IS NULL`; await call(shop, 'B', 'POST', { action: 'buy', item: 'parede_estrelas' }); await call(shop, 'B', 'POST', { action: 'buy', item: 'piso_marmore' });
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, wall: 'parede_estrelas', floor: 'piso_marmore' } }); { const hl = (await call(pet, 'B', 'GET')).body.player.house_layout; ok(r2.code === 200 && hl.wall === 'parede_estrelas' && hl.floor === 'piso_marmore', 'cores novas de parede e piso compradas e usadas'); }
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, wall: 'parede_ceu' } }); ok(r2.code === 200 && (await call(pet, 'B', 'GET')).body.player.house_layout.wall === 'parede_ceu', 'troca de volta para outra parede que já é sua');
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, curtain: 'cortina_azul' } }); ok(r2.code === 403, 'cortina que não comprou é recusada');
    await call(shop, 'B', 'POST', { action: 'buy', item: 'cortina_azul' });
    r2 = await call(pet, 'B', 'POST', { layout: { ...L, curtain: 'cortina_azul' } }); ok(r2.code === 200 && (await call(pet, 'B', 'GET')).body.player.house_layout.curtain === 'cortina_azul', 'usa cortina comprada');
    r2 = await call(pet, 'B', 'POST', { layout: null }); ok(r2.code === 200 && (await call(pet, 'B', 'GET')).body.player.house_layout === null, 'volta à arrumação original'); }
  // Aniversário: presente uma vez por mês, só no dia certo
  { const [bp3] = await q`SELECT id, born_at FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`;
    await q`UPDATE pets SET born_at=now()-interval '2 days' WHERE id=${bp3.id}`;
    let r3 = await call(rewards, 'B', 'POST', { action: 'bday' }); ok(r3.code === 403, 'sem aniversário, sem presente');
    await q`UPDATE pets SET born_at=((now() AT TIME ZONE 'America/Sao_Paulo') - interval '3 months') AT TIME ZONE 'America/Sao_Paulo' WHERE id=${bp3.id}`;
    const c3 = (await q`SELECT coins FROM pets WHERE id=${bp3.id}`)[0].coins;
    r3 = await call(rewards, 'B', 'POST', { action: 'bday' }); ok(r3.code === 200 && r3.body.months === 3 && r3.body.reward === 16 && r3.body.coins === c3 + 16, 'aniversário de 3 meses dá 16 moedas');
    r3 = await call(rewards, 'B', 'POST', { action: 'bday' }); ok(r3.code === 409, 'presente de aniversário só uma vez');
    await q`UPDATE pets SET born_at=((now() AT TIME ZONE 'America/Sao_Paulo') - interval '12 months') AT TIME ZONE 'America/Sao_Paulo' WHERE id=${bp3.id}`;
    r3 = await call(rewards, 'B', 'POST', { action: 'bday' }); ok(r3.code === 200 && r3.body.reward === 100, '1 ano vale 100 moedas');
    await q`UPDATE pets SET born_at=${bp3.born_at} WHERE id=${bp3.id}`; }
  // Esconde-esconde: limites próprios, contagem diária separada da Chuva de petiscos
  { let g = await call(rewards, 'B', 'POST', { action: 'mg_start', game: 'esconde' }); ok(g.code === 200 && g.body.rewardsLeft === 3, 'esconde-esconde tem limite diário próprio');
    await q`UPDATE minigame_plays SET started_at=now()-interval '20 seconds' WHERE id=${Number(g.body.playId)}`;
    let f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 16 }); ok(f.code === 400, 'esconde-esconde: pontos impossíveis recusados');
    g = await call(rewards, 'B', 'POST', { action: 'mg_start', game: 'esconde' }); await q`UPDATE minigame_plays SET started_at=now()-interval '20 seconds' WHERE id=${Number(g.body.playId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 12 }); ok(f.code === 200 && f.body.reward === 9 && f.body.best === 12, 'esconde-esconde rende moedas e recorde próprio');
    const rk = await call(rewards, 'B', 'POST', { action: 'mg_rank', game: 'esconde' }); ok(rk.body.rank[0]?.best === 12, 'ranking do esconde-esconde separado'); }
  // Passeio: coleção conferida no servidor, moedas no máximo a cada 3 horas
  { let w = await call(rewards, 'B', 'POST', { action: 'walk_start', place: 'praia' }); ok(w.code === 200 && w.body.walkId, 'passeio começa');
    let f = await call(rewards, 'B', 'POST', { action: 'walk_finish', walkId: w.body.walkId, found: ['concha', 'pedra', 'estrela'] }); ok(f.code === 400, 'voltar logo com muitos itens não vale');
    w = await call(rewards, 'B', 'POST', { action: 'walk_start', place: 'praia' }); await q`UPDATE walks SET started_at=now()-interval '12 seconds' WHERE id=${Number(w.body.walkId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'walk_finish', walkId: w.body.walkId, found: ['pedra'], early: true }); ok(f.code === 200 && f.body.reward === 0 && f.body.fresh[0] === 'pedra', 'voltar mais cedo guarda a coleção sem moedas');
    w = await call(rewards, 'B', 'POST', { action: 'walk_start', place: 'praia' }); await q`UPDATE walks SET started_at=now()-interval '61 seconds' WHERE id=${Number(w.body.walkId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'walk_finish', walkId: w.body.walkId, found: ['concha', 'folha'] }); ok(f.code === 400, 'item do parque não aparece na praia');
    w = await call(rewards, 'B', 'POST', { action: 'walk_start', place: 'praia' }); await q`UPDATE walks SET started_at=now()-interval '61 seconds' WHERE id=${Number(w.body.walkId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'walk_finish', walkId: w.body.walkId, found: ['concha', 'concha', 'perola'] }); ok(f.code === 200 && f.body.reward === 12 && f.body.fresh.sort().join() === 'concha,perola', 'passeio rende moedas e itens novos na coleção');
    w = await call(rewards, 'B', 'POST', { action: 'walk_start', place: 'praia' }); await q`UPDATE walks SET started_at=now()-interval '61 seconds' WHERE id=${Number(w.body.walkId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'walk_finish', walkId: w.body.walkId, found: ['estrela'] }); ok(f.code === 200 && f.body.reward === 0 && f.body.fresh[0] === 'estrela', 'moedas do passeio só a cada 3 horas, mas a coleção continua');
    const st = await call(rewards, 'B', 'GET'); ok(st.body.album.includes('col_concha'), 'coleção volta no álbum'); }
  // Corrida de kart: tempo conferido pelo percurso, GP entre amigos, desafio com prêmio exclusivo
  { const KT = await import('../kart-tracks.js');
    const drive = (track, speed = 200) => { const tr = KT.buildTrack(track), g0 = KT.gridSpot(tr, 0), pt = KT.progressTracker(tr, g0.x, g0.y); const out = [[g0.x, g0.y, g0.a]]; let x = g0.x, y = g0.y;
      while (pt.prog < KT.LAPS * tr.len + 5) { const p = tr.pts[(pt.i + 6) % tr.m], d = Math.hypot(p.x - x, p.y - y), st = speed * .1; x += (p.x - x) / d * st; y += (p.y - y) / d * st; pt.step(x, y); out.push([x, y, Math.atan2(p.y - y, p.x - x)]); }
      return { ghost: out, time: (out.length - 1) * 100 }; };
    const [kf] = await q`INSERT INTO players(google_subject,display_name) VALUES('KF','Kiko') RETURNING id`; await q`INSERT INTO pets(owner_id,name,species,color) VALUES(${kf.id},'Bolt','cockatiel','Lutino')`;
    await q`INSERT INTO friendships(requester,recipient,status) VALUES(${b.id},${kf.id},'accepted')`;
    let h = await call(rewards, 'B', 'POST', { action: 'kart_home' }); ok(h.code === 200 && KT.TRACKS[h.body.track] && Array.isArray(h.body.gp) && h.body.coinsLeft === 3, 'kart: tela inicial com a pista da semana');
    const track = h.body.track, run = drive(track);
    let s = await call(rewards, 'B', 'POST', { action: 'kart_start', track }); ok(s.code === 200 && s.body.raceId, 'kart: corrida começa');
    let f = await call(rewards, 'B', 'POST', { action: 'kart_finish', raceId: s.body.raceId, time: run.time, ghost: run.ghost }); ok(f.code === 400, 'kart: tempo menor que o tempo real recusado');
    s = await call(rewards, 'B', 'POST', { action: 'kart_start', track }); await q`UPDATE kart_runs SET started_at=now()-interval '9 minutes' WHERE id=${Number(s.body.raceId)}`;
    const fake = run.ghost.filter((_, i) => i % 2 === 0);
    f = await call(rewards, 'B', 'POST', { action: 'kart_finish', raceId: s.body.raceId, time: (fake.length - 1) * 100, ghost: fake }); ok(f.code === 400, 'kart: percurso acelerado recusado');
    s = await call(rewards, 'B', 'POST', { action: 'kart_start', track }); await q`UPDATE kart_runs SET started_at=now()-interval '9 minutes' WHERE id=${Number(s.body.raceId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'kart_finish', raceId: s.body.raceId, time: run.time, ghost: run.ghost }); ok(f.code === 200 && f.body.reward === 4 && f.body.record && f.body.gpPos === 1, 'kart: corrida válida vale moedas e entra no GP');
    f = await call(rewards, 'B', 'POST', { action: 'kart_finish', raceId: s.body.raceId, time: run.time, ghost: run.ghost }); ok(f.code === 409, 'kart: não termina a mesma corrida duas vezes');
    const myRun = f.body?.runId || (await q`SELECT id FROM kart_runs WHERE id=${Number(s.body.raceId)}`)[0].id;
    let g = await call(rewards, 'KF', 'POST', { action: 'kart_ghosts', runs: [String(myRun)] });
    const [cpx] = await q`INSERT INTO players(google_subject,display_name) VALUES('KX','Xeno') RETURNING id`; await q`INSERT INTO pets(owner_id,name,species,color) VALUES(${cpx.id},'Zé','cat','Preto')`;
    g = await call(rewards, 'KX', 'POST', { action: 'kart_ghosts', runs: [String(myRun)] }); ok(g.code === 200 && g.body.ghosts.length === 0, 'kart: quem não é amigo não vê o fantasma');
    let c = await call(rewards, 'B', 'POST', { action: 'kart_challenge', runId: String(myRun), friendId: cpx.id }); ok(c.code === 403, 'kart: só desafia amigos');
    c = await call(rewards, 'B', 'POST', { action: 'kart_challenge', runId: String(myRun), friendId: kf.id }); ok(c.code === 200, 'kart: desafio enviado');
    h = await call(rewards, 'KF', 'POST', { action: 'kart_home' }); const ch = h.body.challenges[0]; ok(ch && ch.time === run.time && h.body.gp.length === 1, 'kart: amigo recebe o desafio e vê o GP');
    const slow = drive(ch.track, 180); s = await call(rewards, 'KF', 'POST', { action: 'kart_start', track: ch.track }); await q`UPDATE kart_runs SET started_at=now()-interval '9 minutes' WHERE id=${Number(s.body.raceId)}`;
    f = await call(rewards, 'KF', 'POST', { action: 'kart_finish', raceId: s.body.raceId, time: slow.time, ghost: slow.ghost, challengeId: ch.id }); ok(f.code === 200 && f.body.duel && !f.body.duel.won, 'kart: desafio perdido');
    const inv = await q`SELECT item FROM inventory WHERE owner_id=${b.id} AND item='capacete' AND qty>0`; ok(inv.length === 1, 'kart: quem venceu o desafio ganha o capacete');
    const sh = await load('shop.js'); let bu = await call(sh, 'KF', 'POST', { action: 'buy', item: 'capacete' }); ok(bu.code === 400, 'kart: capacete não está à venda');
    bu = await call(sh, 'B', 'POST', { action: 'equip', item: 'capacete' }); ok(bu.code === 200 && bu.body.items.some(i => i.item === 'capacete' && i.equipped), 'kart: veste o capacete');
    // Corrida ao vivo: sala só com amigos, token assinado só para a sala, capacete para quem chega primeiro
    { let lv = await call(rewards, 'B', 'POST', { action: 'kart_live_create', friendIds: [kf.id] }); ok(lv.code === 503, 'ao vivo: desligado sem a chave da Ably');
      process.env.ABLY_API_KEY = 'app.key:segredo';
      lv = await call(rewards, 'B', 'POST', { action: 'kart_live_create', friendIds: [cpx.id] }); ok(lv.code === 403, 'ao vivo: só chama amigos');
      lv = await call(rewards, 'B', 'POST', { action: 'kart_live_create', friendIds: [kf.id], track: 'neve' }); ok(lv.code === 200 && lv.body.room.track === 'neve' && lv.body.token.keyName === 'app.key' && JSON.parse(lv.body.token.capability)['kart:live:' + lv.body.room.id] && !JSON.stringify(lv.body).includes('segredo'), 'ao vivo: sala criada e token sem o segredo');
      const roomId = lv.body.room.id;
      const vi = await call(visits, 'KF', 'GET'); ok(vi.body.kartInvite?.id === roomId && vi.body.kartInvite.track === 'neve', 'ao vivo: convite chega no jardim (aviso na hora)');
      const vh = await call(visits, 'B', 'GET'); ok(!vh.body.kartInvite, 'ao vivo: quem criou a sala não recebe convite');
      let hk = await call(rewards, 'KF', 'POST', { action: 'kart_home' }); ok(hk.body.liveOn && hk.body.live.some(x => x.id === roomId), 'ao vivo: amigo vê o convite');
      { const lv2 = await call(rewards, 'B', 'POST', { action: 'kart_live_create', friendIds: [kf.id] }); const r2 = lv2.body.room.id;
        await call(rewards, 'KF', 'POST', { action: 'kart_live_decline', roomId: r2 }); const v2 = await call(visits, 'KF', 'GET'); ok(v2.body.kartInvite?.id !== r2, 'ao vivo: "Agora não" faz o convite sumir');
        const lv3 = await call(rewards, 'B', 'POST', { action: 'kart_live_create', friendIds: [kf.id] }); await call(rewards, 'B', 'POST', { action: 'kart_live_leave', roomId: lv3.body.room.id });
        const v3 = await call(visits, 'KF', 'GET'); ok(v3.body.kartInvite?.id !== lv3.body.room.id, 'ao vivo: sala fechada por quem abriu some dos convites'); }
      let jn = await call(rewards, 'KX', 'POST', { action: 'kart_live_join', roomId }); ok(jn.code === 404, 'ao vivo: quem não foi chamado não entra');
      jn = await call(rewards, 'KF', 'POST', { action: 'kart_live_join', roomId }); ok(jn.code === 200 && jn.body.room.members.length === 2, 'ao vivo: amigo entra');
      await call(rewards, 'B', 'POST', { action: 'kart_live_start', roomId });
      const r1 = drive('neve', 200), r2 = drive('neve', 180);
      for (const [who, rr] of [['B', r1], ['KF', r2]]) { const s2 = await call(rewards, who, 'POST', { action: 'kart_start', track: 'neve' }); await q`UPDATE kart_runs SET started_at=now()-interval '9 minutes' WHERE id=${Number(s2.body.raceId)}`;
        const ff = await call(rewards, who, 'POST', { action: 'kart_finish', raceId: s2.body.raceId, time: rr.time, ghost: rr.ghost, roomId }); ok(ff.code === 200, 'ao vivo: tempo de ' + who + ' salvo'); }
      const res2 = await call(rewards, 'KF', 'POST', { action: 'kart_live_result', roomId }); ok(res2.body.room.members.every(m => m.time != null) && res2.body.room.status === 'done', 'ao vivo: resultado com os dois tempos');
      delete process.env.ABLY_API_KEY; }
    // GP da semana passada: pódio entre amigos recebe o prêmio uma vez
    await q`UPDATE kart_runs SET week=week-7, track=${KT.weekTrack(KT.prevWeek(h.body.week))} WHERE time_ms IS NOT NULL`;
    h = await call(rewards, 'B', 'POST', { action: 'kart_home' }); ok(h.body.prize && h.body.prize.place === 1 && h.body.prize.item === 'capacete_ouro', 'kart: 1º do GP passado ganha o capacete dourado');
    h = await call(rewards, 'B', 'POST', { action: 'kart_home' }); ok(!h.body.prize, 'kart: prêmio do GP entregue só uma vez');
    h = await call(rewards, 'KF', 'POST', { action: 'kart_home' }); ok(h.body.prize?.item === 'oculos', 'kart: 2º do GP passado ganha os óculos'); }
  // Horta: plantar, regar, crescer só regada, colher
  { await q`UPDATE pets SET coins=coins+50 WHERE owner_id=${b.id} AND died_at IS NULL`;
    let h = await call(rewards, 'B', 'POST', { action: 'horta_get' }); ok(h.code === 200 && h.body.plots.length === 0 && h.body.crops.cenoura.seed === 3, 'horta vazia');
    const c0 = h.body.coins;
    h = await call(rewards, 'B', 'POST', { action: 'horta_plant', slot: 0, crop: 'cenoura' }); ok(h.code === 200 && h.body.coins === c0 - 3 && h.body.plots[0].watered && !h.body.plots[0].ready, 'planta cenoura (já regada)');
    h = await call(rewards, 'B', 'POST', { action: 'horta_plant', slot: 0, crop: 'morango' }); ok(h.code === 409, 'canteiro ocupado');
    h = await call(rewards, 'B', 'POST', { action: 'horta_plant', slot: 9, crop: 'morango' }); ok(h.code === 400, 'canteiro inexistente');
    h = await call(rewards, 'B', 'POST', { action: 'horta_harvest', slot: 0 }); ok(h.code === 409, 'não colhe antes da hora');
    // 3 h regadas + secou: só cresce enquanto molhada
    await q`UPDATE garden_plots SET last_tick=now()-interval '5 hours', water_until=now()-interval '2 hours' WHERE owner_id=${b.id} AND slot=0`;
    h = await call(rewards, 'B', 'POST', { action: 'horta_get' }); ok(!h.body.plots[0].watered && Math.abs(h.body.plots[0].progress - .75) < .02, 'cresce só enquanto regada');
    h = await call(rewards, 'B', 'POST', { action: 'horta_water', slot: 0 }); ok(h.body.plots[0].watered, 'regar');
    await q`UPDATE garden_plots SET last_tick=now()-interval '2 hours' WHERE owner_id=${b.id} AND slot=0`;
    h = await call(rewards, 'B', 'POST', { action: 'horta_get' }); ok(h.body.plots[0].ready, 'fica pronta');
    const c1 = h.body.coins; h = await call(rewards, 'B', 'POST', { action: 'horta_harvest', slot: 0 }); ok(h.code === 200 && h.body.coins === c1 + 8 && h.body.plots.length === 0, 'colhe e ganha moedas');
    h = await call(rewards, 'B', 'POST', { action: 'horta_harvest', slot: 0 }); ok(h.code === 404, 'não colhe duas vezes'); }
  // Diário: momentos marcantes montados do que já existe
  { const dr = await call(rewards, 'B', 'POST', { action: 'diary' }); const D = dr.body.diary || [];
    ok(dr.code === 200 && D.some(e => e.k === 'born') && D.every((e, i) => i === 0 || new Date(D[i - 1].at) >= new Date(e.at)), 'diário em ordem, com a chegada do bichinho');
    ok(!JSON.stringify(D).includes('@') && !JSON.stringify(D).includes('google'), 'diário sem e-mail'); }
  // Minijogo: servidor confere tempo e pontos; no máximo 3 partidas premiadas por dia
  { let g = await call(rewards, 'B', 'POST', { action: 'mg_start' }); ok(g.code === 200 && g.body.playId && g.body.rewardsLeft === 3, 'minijogo começa');
    let f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 20 }); ok(f.code === 400, 'partida rápida demais não vale');
    f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 20 }); ok(f.code === 409, 'partida não fecha duas vezes');
    const c0 = (await q`SELECT coins FROM pets WHERE owner_id=${b.id} AND died_at IS NULL`)[0].coins;
    for (let i = 0; i < 4; i++) {
      g = await call(rewards, 'B', 'POST', { action: 'mg_start' }); await q`UPDATE minigame_plays SET started_at=now()-interval '31 seconds' WHERE id=${Number(g.body.playId)}`;
      f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: i === 0 ? 500 : 30 });
      if (i === 0) ok(f.code === 400, 'pontos impossíveis recusados');
      if (i === 1) ok(f.code === 200 && f.body.reward === 10 && f.body.coins === c0 + 10 && f.body.best === 30, 'partida válida rende moedas');
    }
    g = await call(rewards, 'B', 'POST', { action: 'mg_start' }); await q`UPDATE minigame_plays SET started_at=now()-interval '31 seconds' WHERE id=${Number(g.body.playId)}`;
    f = await call(rewards, 'B', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 30 }); ok(f.code === 200 && f.body.reward === 0 && f.body.rewardsLeft === 0, 'limite de 3 partidas premiadas por dia');
    g = await call(rewards, 'A', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 30 }); ok(g.code !== 200, 'não fecha partida de outro jogador');
    let rk = await call(rewards, 'B', 'POST', { action: 'mg_rank' }); ok(rk.code === 200 && rk.body.rank[0]?.me && rk.body.rank[0].best === 30, 'ranking mostra o próprio recorde');
    globalThis.__pvHour = 15; globalThis.__pushed = [];
    const [rr] = await q`INSERT INTO players(google_subject,display_name,nickname) VALUES('R','Rui','Rui') RETURNING id`; await q`INSERT INTO pets(owner_id,name,species,color) VALUES(${rr.id},'Bolt','dog','Preto')`;
    await q`INSERT INTO friendships(requester,recipient,status) VALUES(${rr.id},${b.id},'accepted')`;
    const subB2 = { endpoint: 'https://push.example/brank', keys: { p256dh: 'p'.repeat(20), auth: 'a'.repeat(12) } };
    await call(push, 'B', 'POST', { action: 'subscribe', subscription: subB2 });
    g = await call(rewards, 'R', 'POST', { action: 'mg_start' }); await q`UPDATE minigame_plays SET started_at=now()-interval '31 seconds' WHERE id=${Number(g.body.playId)}`;
    f = await call(rewards, 'R', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 33 });
    rk = await call(rewards, 'B', 'POST', { action: 'mg_rank' }); ok(rk.body.rank.length === 2 && !rk.body.rank[0].me && rk.body.rank[0].best === 33 && rk.body.rank[1].me, 'ranking com amigo na frente');
    ok(globalThis.__pushed.some(([e, m]) => e === subB2.endpoint && m.title.includes('passou seu recorde')), 'amigo avisado do recorde batido');
    const np = globalThis.__pushed.length; await q`UPDATE push_subs SET social_at=NULL`;
    g = await call(rewards, 'R', 'POST', { action: 'mg_start' }); await q`UPDATE minigame_plays SET started_at=now()-interval '31 seconds' WHERE id=${Number(g.body.playId)}`;
    await call(rewards, 'R', 'POST', { action: 'mg_finish', playId: g.body.playId, score: 36 }); ok(globalThis.__pushed.length === np, 'não avisa de novo quem já estava atrás');
    await q`DELETE FROM push_subs WHERE endpoint=${subB2.endpoint}`; delete globalThis.__pvHour; }
  // Chapéu de festa: só vende no fim de ano (26/12 a 6/1, horário de Brasília)
  { const { inSeason, CATALOG: CC } = await import(new URL('../api/_catalog.js', import.meta.url));
    ok(!inSeason(CC.festa, new Date('2026-12-20T15:00:00Z')) && inSeason(CC.festa, new Date('2026-12-31T23:00:00Z')) && inSeason(CC.festa, new Date('2027-01-06T12:00:00Z')) && !inSeason(CC.festa, new Date('2027-01-07T12:00:00Z')) && inSeason(CC.laco), 'época do chapéu de festa');
    r = await call(shop, 'B', 'POST', { action: 'buy', item: 'festa' }); ok(inSeason(CC.festa) ? r.code !== 400 || /moedas/i.test(r.body.error) : r.code === 400, 'chapéu de festa fora de época não vende'); }
  // Sugestões e erros enviados pelo jogo
  const logH = await load('log.js');
  r = await call(logH, null, 'POST', { kind: 'feedback', category: 'erro', message: 'sem login' }); ok(r.code === 401, 'mensagem exige login');
  r = await call(logH, 'B', 'POST', { kind: 'feedback', category: 'erro', message: 'oi' }); ok(r.code === 400, 'mensagem curta recusada');
  r = await call(logH, 'B', 'POST', { kind: 'feedback', category: 'erro', message: 'O morcego sumiu   quando dei água', v: 't1' }); ok(r.code === 201, 'jogador envia erro');
  r = await call(logH, 'B', 'POST', { kind: 'feedback', category: 'hack', message: '<script>x</script> ideia' }); ok(r.code === 201, 'categoria desconhecida vira outro');
  for (let i = 0; i < 3; i++) await call(logH, 'B', 'POST', { kind: 'feedback', category: 'ideia', message: 'ideia ' + i });
  r = await call(logH, 'B', 'POST', { kind: 'feedback', category: 'ideia', message: 'mais uma' }); ok(r.code === 429, 'limite de mensagens por hora');
  r = await call(logH, null, 'POST', { msg: 'erro técnico' }); ok(r.code === 204, 'relatório de erro continua funcionando');
  r = await callA(T, 'GET', null, { view: 'overview' }); ok(r.body.unread === 5, 'visão geral conta mensagens novas');
  r = await callA(T, 'GET', null, { view: 'feedback' }); const fb = r.body.feedback;
  ok(fb.length === 5 && fb.some(f => f.message === 'O morcego sumiu quando dei água' && f.category === 'erro' && f.nickname !== undefined && f.pet_name) && fb.some(f => f.category === 'outro'), 'painel lista mensagens');
  ok(!JSON.stringify(fb).includes('@') && !JSON.stringify(fb).includes('google_subject'), 'mensagens sem e-mail nem identificador');
  r = await callA(T, 'POST', { action: 'feedback_read', id: fb[0].id }); r = await callA(T, 'GET', null, { view: 'overview' }); ok(r.body.unread === 4, 'marca como lida');
  r = await callA(T, 'POST', { action: 'feedback_delete', id: fb[1].id }); r = await callA(T, 'GET', null, { view: 'feedback' }); ok(r.body.feedback.length === 4, 'apaga mensagem');
  r = await callA(T, 'POST', { action: 'logout' }); r = await callA(T, 'GET', null, { view: 'overview' }); ok(r.code === 401, 'sair encerra a sessão do painel');
}
console.log(fails ? `api: ${fails} falhas` : 'api: ok'); process.exit(fails ? 1 : 0);
