// Painel de administração do Pet Village. Todo texto vindo do banco é inserido como texto (nunca como HTML).
import { drawPet } from '/sprites.js';

const SP = { cat: ['Gato', 'cat'], dog: ['Cachorro', 'dog'], fox: ['Raposa', 'fox'], rabbit: ['Coelho', 'rabbit'], hamster: ['Hamster', 'hamster'], cockatiel: ['Calopsita', 'bird'], bat: ['Morcego', 'bat'] };
const FUR = { Laranja: '#e6b37a', Cinza: '#a4a6af', Preto: '#51505b', Creme: '#e6d6b5', Caramelo: '#cf9650', Marrom: '#957768', Branco: '#e4ddd0', Ruiva: '#db7940', 'Ártica': '#dddcd8', Bege: '#d6c5bb', Dourado: '#c99b69', Lutino: '#eee3b8', 'Cara branca': '#f4f1e8', Grafite: '#777080', 'Preto e caramelo': '#51505b' };
const ITEM_NAMES = { laco: '🎀 Laço', gorro: '🎅 Gorro de Natal', chapeu: '🎩 Chapéu', cachecol: '🧣 Cachecol', coroa: '👑 Coroa', bone: '🧢 Boné', flor: '🌸 Flor', gravata: '👔 Gravatinha', bandana: '🧡 Bandana', novelo: '🧶 Novelo', bolapraia: '🏐 Bola de praia', ratinho: '🐭 Ratinho', pena: '🪶 Pena', osso: '🦴 Osso', frisbee: '🥏 Frisbee', cenoura: '🥕 Cenoura', semente: '🌻 Semente', sininho: '🔔 Sininho', fruta: '🍓 Morango', camaluxo: '🛏️ Cama luxo', flores: '🌷 Canteiro de flores', tapete: '🛋️ Tapete', comedouro: '🐦 Comedouro', laguinho: '🪷 Laguinho', lanterna: '🏮 Lanterna', caixa: '📦 Caixa', petisco: '🍪 Petisco' };
const KIND_NAMES = { accessory: 'Acessório', toy: 'Brinquedo', decor: 'Decoração', consumable: 'Petisco' };
const ACTIONS = { food: '🐟 comida', water: '💧 água', love: '💗 carinho', clean: '🧹 limpeza', medicine: '💊 remédio', blanket: '🛏️ cobertor', play: '🎾 brincadeira' };

let token = sessionStorage.getItem('pv-admin'), tab = 'overview', custom = {};
const $app = document.getElementById('app');

// ---------- utilidades ----------
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
function toast(msg) { const t = h('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), 3200); }
async function api(params, body) {
  const url = '/api/admin' + (params ? '?' + new URLSearchParams(params) : '');
  const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && body?.action !== 'login') { token = null; sessionStorage.removeItem('pv-admin'); login(); throw Error('Sessão encerrada'); }
  if (!r.ok) throw Error(j.error || 'Erro ' + r.status);
  return j;
}
const ago = d => { if (!d) return 'nunca'; const s = (Date.now() - new Date(d)) / 1000; if (s < 120) return 'agora'; if (s < 3600) return Math.round(s / 60) + ' min atrás'; if (s < 86400) return Math.round(s / 3600) + ' h atrás'; return Math.round(s / 86400) + ' dias atrás'; };
const date = d => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
const dias = n => n === 1 ? '1 dia' : n + ' dias';
// Mesma conta do jogo: dias de calendário desde o nascimento.
const ageDays = b => { if (!b) return 0; const d = new Date(b), n = new Date(); return Math.max(0, Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5)); };
const petName = (p) => p.pet_name || p.name;
const itemName = id => ITEM_NAMES[id] || (custom[id] ? (custom[id].icon || '🎁') + ' ' + custom[id].name : /^coins:/.test(id) ? '🪙 ' + id.slice(6) + ' moedas' : id);
function petCanvas(pet, size = 44, acc = null) {
  const cv = h('canvas', { width: size * 2, height: size * 2, class: 'pet' }); cv.style.width = cv.style.height = size + 'px';
  if (!pet?.species) return cv;
  const c = cv.getContext('2d'), k = size * 2 / 120; c.scale(k, k);
  try { drawPet(c, { species: SP[pet.species]?.[1] || 'cat', fur: FUR[pet.color] || '#e6b37a', light: pet.species === 'cockatiel' ? '#f6e6a0' : '#f8d69d', stripe: pet.species === 'fox' ? '#a44d32' : pet.species === 'dog' ? '#9d6637' : '#b57c52', age: ageDays(pet.born_at) >= 30 ? 2 : ageDays(pet.born_at) >= 7 ? 1 : 0, x: 60, y: 64, pose: 'sit', facing: 'front', acc, elapsed: 600 }); } catch {}
  return cv;
}

// ---------- login ----------
async function login() {
  $app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'card' }, h('img', { src: '/icons/icon-192.png', alt: '' }), h('h1', {}, 'Painel do Pet Village'), h('p', { class: 'muted' }, 'Entre com a conta Google de administrador.'), h('div', { id: 'gbtn' }), h('p', { id: 'lerr', class: 'muted' }))));
  const cfg = await (await fetch('/api/config')).json().catch(() => ({}));
  const go = () => {
    if (!window.google?.accounts?.id) return setTimeout(go, 300);
    google.accounts.id.initialize({ client_id: cfg.googleClientId, callback: async r => {
      try { const j = await api(null, { action: 'login', credential: r.credential }); token = j.token; sessionStorage.setItem('pv-admin', token); shell(); }
      catch (e) { document.getElementById('lerr').textContent = e.message; }
    } });
    google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'pt-BR' });
  };
  go();
}

// ---------- estrutura ----------
const TABS = [['overview', '📊', 'Visão geral'], ['players', '👥', 'Jogadores'], ['shop', '🛍️', 'Loja'], ['events', '📣', 'Eventos'], ['msgs', '💬', 'Mensagens'], ['log', '📜', 'Registro']];
let $main, autoT;
// Atualiza sozinho a visão geral e a lista de jogadores a cada 20 s (só com a aba visível e nenhum detalhe aberto).
function autoRefresh(fn) { clearInterval(autoT); autoT = setInterval(() => { if (document.hidden || document.querySelector('.drawer') || document.activeElement?.tagName === 'INPUT') return; fn().catch(() => {}); }, 20000); }
function shell() {
  clearInterval(autoT);
  $main = h('main');
  const nav = h('nav', { class: 'side' }, TABS.map(([id, ic, name]) => h('button', { class: tab === id ? 'on' : '', onclick: () => { tab = id; shell(); } }, h('span', {}, ic), ' ', h('span', {}, name))));
  $app.replaceChildren(
    h('div', { class: 'top' }, h('img', { src: '/icons/icon-192.png', alt: '' }), h('b', {}, 'Pet Village · Admin'), h('span', { class: 'sp' }), h('a', { href: '/', style: 'color:#fff;font-size:13px;margin-right:6px' }, 'Abrir jogo'), h('button', { onclick: async () => { try { await api(null, { action: 'logout' }); } catch {} token = null; sessionStorage.removeItem('pv-admin'); login(); } }, 'Sair')),
    h('div', { class: 'wrap' }, nav, $main));
  ({ overview, players, shop, events, msgs, log })[tab]().catch(e => $main.append(h('div', { class: 'card' }, '⚠️ ' + e.message)));
}

// ---------- visão geral ----------
async function overview(quiet) {
  if (!quiet) { $main.replaceChildren(h('h1', {}, 'Visão geral'), h('div', { class: 'empty' }, 'Carregando…')); autoRefresh(() => tab === 'overview' ? overview(true) : Promise.resolve()); }
  const d = await api({ view: 'overview' });
  const stat = (label, val, sub) => h('div', { class: 'card stat' }, h('small', {}, label), h('b', {}, String(val)), sub ? h('i', {}, sub) : null);
  const max = Math.max(1, ...d.days.map(x => Math.max(x.signups, x.active)));
  const chart = h('div', { class: 'bars' }, d.days.map(x => h('div', { class: 'bar', title: `${x.day}: ${x.active} ativos, ${x.signups} novos` }, h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:2px;align-items:end;height:100%' }, h('span', { style: `height:${x.active / max * 100}%;background:#3d8a5a` }), h('span', { style: `height:${x.signups / max * 100}%;background:#e0a33a` })), h('em', {}, x.day.slice(0, 2)))));
  const total = d.species.reduce((s, x) => s + x.n, 0) || 1;
  $main.replaceChildren(
    h('h1', {}, 'Visão geral'),
    h('div', { class: 'grid stats' },
      stat('🟢 Jogando agora', d.online), stat('👤 Jogadores', d.players), stat('📅 Ativos hoje', d.active_today), stat('🗓️ Ativos em 7 dias', d.active_7d),
      stat('✨ Novos hoje', d.new_today, d.new_7d + ' em 7 dias'), stat('🐾 Bichinhos', d.pets), stat('🪙 Moedas em jogo', d.coins.toLocaleString('pt-BR')),
      stat('👥 Amizades', d.friendships), stat('🔔 Com lembretes', d.reminders), stat('⛔ Suspensos', d.banned),
      h('div', { class: 'card stat', style: 'cursor:pointer', onclick: () => { tab = 'msgs'; shell(); } }, h('small', {}, '💬 Mensagens novas'), h('b', {}, String(d.unread || 0)), h('i', {}, 'sugestões e erros enviados'))),
    h('div', { class: 'grid two', style: 'margin-top:12px' },
      h('div', { class: 'card' }, h('h2', {}, 'Últimos 14 dias'), chart, h('div', { class: 'legend' }, h('span', {}, h('i', { style: 'background:#3d8a5a' }), 'Jogadores ativos'), h('span', {}, h('i', { style: 'background:#e0a33a' }), 'Novos jogadores'))),
      h('div', { class: 'card' }, h('h2', {}, 'Espécies'), d.species.length ? d.species.map(x => h('div', { class: 'hbar' }, h('span', {}, SP[x.species]?.[0] || x.species), h('div', {}, h('span', { style: `width:${x.n / total * 100}%` })), h('b', { class: 'right' }, String(x.n)))) : h('p', { class: 'muted' }, 'Sem dados'))),
    h('div', { class: 'card', style: 'margin-top:12px' }, h('h2', {}, '🟢 Jogando agora'), d.onlineList.length ? h('div', { class: 'chips' }, d.onlineList.map(p => h('span', { style: 'cursor:pointer', onclick: () => openPlayer(p.id) }, (p.name || '—') + (p.pet_name ? ' · ' + p.pet_name : '')))) : h('p', { class: 'muted' }, 'Ninguém online neste momento.')),
    h('p', { class: 'muted', style: 'margin-top:10px;font-size:12px' }, '"Jogando agora" = abriu o jogo nos últimos 2 minutos. E-mails não são guardados pelo jogo.'));
}

// ---------- jogadores ----------
let pq = '', pf = '';
async function players() {
  const input = h('input', { placeholder: 'Buscar por apelido, nome ou bichinho…', value: pq });
  let timer; input.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { pq = input.value; load(); }, 300); };
  const chips = h('div', { class: 'row' }, [['', 'Todos'], ['online', '🟢 Online'], ['new', '✨ Novos'], ['sick', '🤒 Doentes'], ['banned', '⛔ Suspensos']].map(([f, n]) => h('button', { class: 'chip' + (pf === f ? ' on' : ''), onclick: () => { pf = f; players(); } }, n)));
  const box = h('div', { class: 'card' }, h('div', { class: 'empty' }, 'Carregando…'));
  $main.replaceChildren(h('h1', {}, 'Jogadores'), h('div', { class: 'toolbar' }, input), chips, h('div', { style: 'height:10px' }), box);
  async function load() {
    const d = await api({ view: 'players', q: pq, filter: pf });
    if (!d.players.length) return box.replaceChildren(h('div', { class: 'empty' }, 'Nenhum jogador encontrado.'));
    box.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Jogador'), h('th', {}, 'Bichinho'), h('th', { class: 'hide-m' }, 'Moedas'), h('th', { class: 'hide-m' }, 'Amigos'), h('th', {}, 'Visto'))),
      h('tbody', {}, d.players.map(p => h('tr', { class: 'click', onclick: () => openPlayer(p.id) },
        h('td', {}, petCanvas(p)),
        h('td', {}, h('div', {}, h('span', { class: 'dot' + (p.online ? ' on' : '') }), h('b', {}, p.nickname || (p.display_name || '').split(' ')[0] || '—')), h('div', { class: 'muted', style: 'font-size:12px' }, p.display_name || ''), p.banned ? h('span', { class: 'tag red' }, 'suspenso') : null),
        h('td', {}, p.pet_name ? [h('div', {}, p.pet_name), h('div', { class: 'muted', style: 'font-size:12px' }, (SP[p.species]?.[0] || '') + ' · ' + dias(ageDays(p.born_at))), p.sick ? h('span', { class: 'tag amber' }, 'doente') : null] : h('span', { class: 'muted' }, 'sem bichinho')),
        h('td', { class: 'hide-m' }, p.coins ?? '—'), h('td', { class: 'hide-m' }, String(p.friends)),
        h('td', { class: 'muted' }, ago(p.last_seen)))))));
  }
  await load();
  autoRefresh(load);
}

async function openPlayer(id) {
  const dr = h('div', { class: 'drawer', onclick: e => { if (e.target === dr) dr.remove(); } }, h('div', {}, h('div', { class: 'empty' }, 'Carregando…')));
  document.body.append(dr);
  const refresh = async () => {
    const d = await api({ view: 'player', id }), p = d.player, pet = d.pet;
    const equipped = d.inventory.find(i => i.equipped)?.item || null;
    const accDraw = equipped && custom[equipped] ? custom[equipped].template + (custom[equipped].tint ? '|' + custom[equipped].tint : '') : equipped;
    const note = h('input', { placeholder: 'Recado (opcional), ex.: Valeu por testar!' });
    const amount = h('input', { type: 'number', value: 50, min: -100000, max: 100000 });
    const sel = h('select', {}, Object.keys(ITEM_NAMES).concat(Object.keys(custom)).filter(k => k !== 'gorro').map(k => h('option', { value: k }, itemName(k))));
    const act = async (body, msg) => { try { await api(null, { ...body, playerId: id }); toast(msg); refresh(); } catch (e) { toast('⚠️ ' + e.message); } };
    dr.firstChild.replaceChildren(
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('h1', { style: 'margin:0' }, p.nickname || p.display_name || 'Jogador'), h('button', { onclick: () => dr.remove() }, 'Fechar')),
      h('div', { class: 'card dhead' }, pet ? petCanvas(pet, 96, accDraw) : null, h('div', {},
        h('h2', { style: 'margin:0 0 4px' }, pet ? pet.name : 'Sem bichinho'),
        pet ? h('div', { class: 'muted' }, `${SP[pet.species]?.[0] || pet.species} ${pet.color} · ${dias(ageDays(pet.born_at))} · 🪙 ${pet.coins}`) : null,
        h('div', { class: 'row', style: 'margin-top:6px' }, p.banned ? h('span', { class: 'tag red' }, 'suspenso') : h('span', { class: 'tag green' }, 'ativo'), pet?.sick_since ? h('span', { class: 'tag amber' }, 'doente') : null, pet?.cold_since ? h('span', { class: 'tag blue' }, 'com frio') : null, pet?.died_at ? h('span', { class: 'tag' }, 'partiu') : null))),
      h('div', { class: 'card' }, h('dl', { class: 'kv' },
        h('dt', {}, 'Nome no Google'), h('dd', {}, p.display_name || '—'), h('dt', {}, 'Apelido'), h('dd', {}, p.nickname || '—'),
        h('dt', {}, 'Código de amigo'), h('dd', {}, p.short_code || '—'), h('dt', {}, 'Conta criada'), h('dd', {}, date(p.created_at)), h('dt', {}, 'Visto por último'), h('dd', {}, ago(p.last_seen)),
        h('dt', {}, 'Sequência'), h('dd', {}, d.streak ? `${d.streak.streak} dias (recorde ${d.streak.best})` : '—'),
        pet ? [h('dt', {}, 'Comeu'), h('dd', {}, ago(pet.fed_at)), h('dt', {}, 'Bebeu'), h('dd', {}, ago(pet.watered_at)), h('dt', {}, 'Carinho'), h('dd', {}, ago(pet.loved_at))] : null)),
      h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, 'Mochila'), d.inventory.length ? h('div', { class: 'chips' }, d.inventory.map(i => h('span', {}, itemName(i.item) + (i.qty > 1 ? ' ×' + i.qty : '') + (i.equipped ? ' ✓' : '')))) : h('p', { class: 'muted' }, 'Vazia'),
        h('h3', {}, `Álbum (${d.album.length}/17) · Truques (${d.tricks.filter(t => t.level >= 5).length})`), h('div', { class: 'chips' }, d.tricks.map(t => h('span', {}, `${t.id} ${t.level}/5`))),
        h('h3', {}, `Amigos (${d.friends.filter(f => f.status === 'accepted').length})`), h('div', { class: 'chips' }, d.friends.map(f => h('span', { style: 'cursor:pointer', onclick: () => { dr.remove(); openPlayer(f.id); } }, f.name + (f.status !== 'accepted' ? ' (convite)' : '')))),
        h('h3', {}, 'Conquistas'), h('div', { class: 'chips' }, d.achievements.map(a => h('span', {}, a.id)))),
      h('div', { class: 'card actions' }, h('h2', { style: 'margin:0' }, 'Ações'),
        note,
        h('div', { class: 'act' }, h('label', {}, 'Moedas (use negativo para tirar)', amount), h('span'), h('button', { class: 'pri', onclick: () => act({ action: 'coins', amount: Number(amount.value), note: note.value }, 'Moedas enviadas') }, '🪙 Dar moedas')),
        h('div', { class: 'act' }, h('label', {}, 'Item de presente', sel), h('span'), h('button', { class: 'pri', onclick: () => act({ action: 'item', item: sel.value, note: note.value }, 'Presente enviado') }, '🎁 Dar item')),
        h('div', { class: 'row' }, h('button', { onclick: () => act({ action: 'heal' }, 'Bichinho curado') }, '💊 Curar'), h('button', { onclick: () => act({ action: 'feed' }, 'Fome, sede e carinho em dia') }, '🍗 Alimentar'),
          h('button', { onclick: () => { if (confirm(p.banned ? 'Reativar esta conta?' : 'Suspender esta conta? A pessoa sai de todos os aparelhos e não consegue entrar.')) act({ action: 'ban', banned: !p.banned }, p.banned ? 'Conta reativada' : 'Conta suspensa'); } }, p.banned ? '✅ Reativar conta' : '⛔ Suspender conta'),
          h('button', { class: 'dan', onclick: async () => { const c = prompt('Isso apaga a conta, o bichinho e todo o progresso, sem volta.\nDigite EXCLUIR para confirmar:'); if (c === 'EXCLUIR') { try { await api(null, { action: 'delete', playerId: id, confirm: 'EXCLUIR' }); toast('Conta excluída'); dr.remove(); if (tab === 'players') players(); } catch (e) { toast('⚠️ ' + e.message); } } } }, '🗑️ Excluir conta'))),
      h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, 'Últimos cuidados'), d.care.length ? h('table', {}, h('tbody', {}, d.care.map(c => h('tr', {}, h('td', {}, ACTIONS[c.action] || c.action), h('td', { class: 'muted' }, c.by_friend ? 'por amigo' : ''), h('td', { class: 'muted right' }, date(c.created_at)))))) : h('p', { class: 'muted' }, 'Nada ainda'),
        h('h3', {}, 'Presentes'), d.gifts.length ? h('div', { class: 'list' }, d.gifts.map(g => h('div', { class: 'muted' }, `${g.received ? 'Recebeu' : 'Enviou'} ${itemName(g.item)} · ${date(g.created_at)}${g.note ? ' · “' + g.note + '”' : ''}`))) : h('p', { class: 'muted' }, 'Nenhum')));
  };
  try { await refresh(); } catch (e) { dr.firstChild.replaceChildren(h('div', { class: 'card' }, '⚠️ ' + e.message)); }
}

// ---------- loja ----------
async function shop() {
  $main.replaceChildren(h('h1', {}, 'Loja'), h('div', { class: 'empty' }, 'Carregando…'));
  const d = await api({ view: 'items' });
  custom = Object.fromEntries(d.custom.map(i => [i.id, i]));
  const form = itemForm(d, null);
  const builtin = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', { class: 'hide-m' }, 'Tipo'), h('th', {}, 'Preço'), h('th', {}, 'À venda'), h('th', {}, ''))),
    h('tbody', {}, d.builtin.map(it => { const price = h('input', { type: 'number', value: it.price, min: 0, max: 9999, style: 'width:80px' }), en = h('input', { type: 'checkbox', style: 'width:auto' }); en.checked = it.enabled;
      return h('tr', {}, h('td', {}, itemName(it.id), it.price !== it.basePrice ? h('div', { class: 'muted', style: 'font-size:11px' }, 'original: ' + it.basePrice) : null), h('td', { class: 'hide-m muted' }, KIND_NAMES[it.kind]), h('td', {}, price), h('td', {}, en),
        h('td', {}, h('button', { onclick: async () => { try { await api(null, { action: 'builtin_save', id: it.id, price: Number(price.value), enabled: en.checked }); toast('Salvo. Aparece no jogo em até 1 minuto.'); } catch (e) { toast('⚠️ ' + e.message); } } }, 'Salvar'))); })));
  const customList = d.custom.length ? h('div', { class: 'list' }, d.custom.map(it => h('div', { class: 'card ev' }, previewCanvas(it, 'cat', 56), h('div', {}, h('b', {}, (it.icon || '🎁') + ' ' + it.name), h('div', { class: 'muted' }, `${KIND_NAMES[it.kind]} · modelo ${it.template}${it.tint ? ' · cor ' + it.tint : ''} · 🪙 ${it.price}`), it.enabled ? h('span', { class: 'tag green' }, 'à venda') : h('span', { class: 'tag' }, 'fora da loja')),
    h('button', { onclick: () => { form.replaceWith(itemForm(d, it)); window.scrollTo(0, 0); } }, 'Editar')))) : h('p', { class: 'muted' }, 'Nenhum item criado ainda.');
  $main.replaceChildren(h('h1', {}, 'Loja'), form, h('div', { class: 'card', style: 'margin-top:12px' }, h('h2', {}, 'Itens criados por você'), customList), h('div', { class: 'card', style: 'margin-top:12px' }, h('h2', {}, 'Itens do jogo'), h('p', { class: 'muted' }, 'Mude o preço ou tire da loja. Quem já tem o item continua com ele.'), builtin));
}
function previewCanvas(it, species = 'cat', size = 120) {
  if (it.kind !== 'accessory') { const cv = h('div', { style: `width:${size}px;height:${size}px;border-radius:16px;background:#e8f3df;display:grid;place-items:center;font-size:${size / 2.4}px` }, it.icon || '🎁'); return cv; }
  return petCanvas({ species, color: species === 'bat' ? 'Grafite' : species === 'cockatiel' ? 'Cinza' : 'Laranja', born_at: new Date(Date.now() - 40 * 864e5).toISOString() }, size, it.template + (it.tint ? '|' + it.tint : ''));
}
function itemForm(d, it) {
  const v = it || { kind: 'accessory', template: 'laco', tint: '#e0b020', name: '', icon: '🎁', description: '', price: 30, species: [], enabled: true };
  const kind = h('select', {}, ['accessory', 'toy', 'consumable'].map(k => h('option', { value: k }, KIND_NAMES[k]))); kind.value = v.kind;
  const tpl = h('select'), tint = h('input', { type: 'color', value: v.tint || '#e0b020', style: 'height:40px;padding:2px' });
  const name = h('input', { value: v.name, maxlength: 24, placeholder: 'Ex.: Laço dourado' }), icon = h('input', { value: v.icon || '🎁', maxlength: 8 }), desc = h('input', { value: v.description || '', maxlength: 80, placeholder: 'Aparece na loja' });
  const price = h('input', { type: 'number', value: v.price, min: 0, max: 9999 }), en = h('input', { type: 'checkbox', style: 'width:auto' }); en.checked = v.enabled !== false;
  const sps = Object.keys(SP).map(s => { const c = h('input', { type: 'checkbox', style: 'width:auto' }); c.checked = (v.species || []).includes(s); c.dataset.s = s; return c; });
  const prevSpecies = h('select', {}, Object.keys(SP).map(s => h('option', { value: s }, SP[s][0])));
  const prev = h('div', { class: 'preview' });
  const fillTpl = () => { tpl.replaceChildren(...d.templates[kind.value].map(t => h('option', { value: t }, itemName(t)))); if (d.templates[kind.value].includes(v.template)) tpl.value = v.template; };
  const draw = () => prev.replaceChildren(previewCanvas({ kind: kind.value, template: tpl.value, tint: tint.value, icon: icon.value }, prevSpecies.value), h('div', { class: 'muted', style: 'font-size:12px' }, kind.value === 'accessory' ? 'Prévia no bichinho escolhido' : 'Brinquedos e petiscos usam o desenho do modelo escolhido; o ícone aparece na loja.'));
  kind.onchange = () => { fillTpl(); draw(); }; tpl.onchange = tint.oninput = icon.oninput = prevSpecies.onchange = draw;
  fillTpl(); draw();
  const save = async () => {
    try { const r = await api(null, { action: 'item_save', id: it?.id, kind: kind.value, template: tpl.value, tint: kind.value === 'accessory' ? tint.value : null, name: name.value, icon: icon.value, description: desc.value, price: Number(price.value), enabled: en.checked, species: sps.filter(c => c.checked).map(c => c.dataset.s) });
      toast(it ? 'Item atualizado' : 'Item criado! Aparece na loja do jogo em até 1 minuto.'); shop(); } catch (e) { toast('⚠️ ' + e.message); }
  };
  return h('div', { class: 'card' }, h('h2', {}, it ? 'Editar item' : '✨ Criar item novo'),
    h('div', { class: 'form' },
      h('label', {}, 'Tipo', kind), h('label', {}, 'Desenho (modelo)', tpl),
      h('label', {}, 'Nome', name), h('label', {}, 'Ícone (emoji)', icon),
      h('label', { class: 'full' }, 'Descrição', desc),
      h('label', {}, 'Preço (moedas)', price), h('label', {}, 'Cor (acessórios)', tint),
      h('div', { class: 'full' }, h('label', {}, 'Só para estas espécies (nenhuma marcada = todas)'), h('div', { class: 'row' }, sps.map(c => h('label', { style: 'display:flex;gap:4px;align-items:center;font-weight:500;color:var(--ink)' }, c, SP[c.dataset.s][0])))),
      h('label', { style: 'display:flex;gap:6px;align-items:center;color:var(--ink)' }, en, 'À venda na loja'),
      h('label', {}, 'Ver prévia em', prevSpecies),
      h('div', { class: 'full' }, prev),
      h('div', { class: 'full row' }, h('button', { class: 'pri', onclick: save }, it ? 'Salvar alterações' : 'Criar item'), it ? h('button', { onclick: () => shop() }, 'Cancelar') : null)));
}

// ---------- eventos ----------
async function events() {
  $main.replaceChildren(h('h1', {}, 'Eventos e avisos'), h('div', { class: 'empty' }, 'Carregando…'));
  const [d, items] = await Promise.all([api({ view: 'events' }), api({ view: 'items' })]);
  custom = Object.fromEntries(items.custom.map(i => [i.id, i]));
  const doIt = async (body, msg) => { try { const r = await api(null, body); toast(typeof msg === 'function' ? msg(r) : msg); events(); } catch (e) { toast('⚠️ ' + e.message); } };
  const f = (fields, btn, onclick) => h('div', { class: 'form' }, fields, h('div', { class: 'full' }, h('button', { class: 'pri', onclick }, btn)));
  const bT = h('input', { placeholder: 'Ex.: Feliz Natal!' }), bM = h('textarea', { placeholder: 'Mensagem que aparece ao abrir o jogo' }), bD = h('input', { type: 'number', value: 3, min: 1, max: 60 });
  const xT = h('input', { value: 'Moedas em dobro!' }), xM = h('textarea', { placeholder: 'Ex.: Neste fim de semana, brincar vale o dobro' }), xM2 = h('select', {}, [2, 3, 4, 5].map(n => h('option', { value: n }, n + '×'))), xD = h('input', { type: 'number', value: 2, min: 1, max: 60 });
  const gC = h('input', { type: 'number', value: 20, min: 0, max: 1000 }), gI = h('select', {}, h('option', { value: '' }, '— nenhum item —'), Object.keys(ITEM_NAMES).concat(Object.keys(custom)).filter(k => k !== 'gorro').map(k => h('option', { value: k }, itemName(k)))), gN = h('input', { placeholder: 'Recado, ex.: Obrigado por jogar!' });
  const nT = h('input', { placeholder: 'Ex.: Novidade no Pet Village!' }), nB = h('input', { placeholder: 'Ex.: Chegaram os truques. Venha ensinar o seu bichinho!' });
  const now = Date.now(), status = e => e.kind === 'gift' || e.kind === 'notify' ? h('span', { class: 'tag blue' }, 'enviado') : (!e.ends_at || new Date(e.ends_at) > now) && new Date(e.starts_at) <= now ? h('span', { class: 'tag green' }, 'ativo') : h('span', { class: 'tag' }, 'encerrado');
  const KN = { banner: '📣 Aviso', bonus: '🎉 Bônus', gift: '🎁 Presente para todos', notify: '🔔 Notificação' };
  $main.replaceChildren(h('h1', {}, 'Eventos e avisos'),
    h('div', { class: 'grid two' },
      h('div', { class: 'card' }, h('h2', {}, '📣 Aviso no jogo'), h('p', { class: 'muted' }, 'Aparece uma vez para cada jogador ao abrir o jogo.'), f([h('label', { class: 'full' }, 'Título', bT), h('label', { class: 'full' }, 'Mensagem', bM), h('label', {}, 'Dias no ar', bD)], 'Publicar aviso', () => doIt({ action: 'event_create', kind: 'banner', title: bT.value, message: bM.value, days: Number(bD.value) }, 'Aviso publicado'))),
      h('div', { class: 'card' }, h('h2', {}, '🎉 Bônus de moedas'), h('p', { class: 'muted' }, 'Multiplica as moedas ganhas ao brincar durante o período.'), f([h('label', { class: 'full' }, 'Título', xT), h('label', { class: 'full' }, 'Mensagem', xM), h('label', {}, 'Multiplicador', xM2), h('label', {}, 'Dias', xD)], 'Começar bônus', () => doIt({ action: 'event_create', kind: 'bonus', title: xT.value, message: xM.value, mult: Number(xM2.value), days: Number(xD.value) }, 'Bônus ativo'))),
      h('div', { class: 'card' }, h('h2', {}, '🎁 Presente para todos'), h('p', { class: 'muted' }, 'Vai para a mochila de todo mundo agora, com cartão de presente da Equipe Pet Village.'), f([h('label', {}, 'Moedas', gC), h('label', {}, 'Item', gI), h('label', { class: 'full' }, 'Recado', gN)], 'Enviar para todos', () => { if (confirm('Enviar este presente para TODOS os jogadores?')) doIt({ action: 'gift_all', coins: Number(gC.value), item: gI.value, note: gN.value }, r => `Presente enviado para ${r.players} jogadores`); })),
      h('div', { class: 'card' }, h('h2', {}, '🔔 Notificação no celular'), h('p', { class: 'muted' }, 'Chega para quem ativou os lembretes, mesmo com o app fechado. Use com moderação (1 a cada 30 min).'), f([h('label', { class: 'full' }, 'Título', nT), h('label', { class: 'full' }, 'Mensagem', nB)], 'Enviar notificação', () => { if (confirm('Enviar notificação para todos com lembretes ativos?')) doIt({ action: 'notify_all', title: nT.value, body: nB.value }, r => `Enviada para ${r.sent} aparelhos`); }))),
    h('div', { class: 'card', style: 'margin-top:12px' }, h('h2', {}, 'Histórico'), d.events.length ? h('div', { class: 'list' }, d.events.map(e => h('div', { class: 'ev', style: 'border-bottom:1px solid var(--line);padding-bottom:8px' }, h('span', {}, KN[e.kind] || e.kind),
      h('div', {}, h('b', {}, e.title || ''), e.message ? h('div', { class: 'muted' }, e.message) : null, h('div', { class: 'muted', style: 'font-size:12px' }, date(e.created_at) + (e.ends_at && e.kind !== 'gift' && e.kind !== 'notify' ? ' → ' + date(e.ends_at) : '') + (e.kind === 'gift' ? ` · ${e.data.players} jogadores` : '') + (e.kind === 'notify' ? ` · ${e.data.sent} aparelhos` : '') + (e.kind === 'bonus' ? ` · ${e.data.mult}×` : ''))),
      h('div', { class: 'row' }, status(e), ['banner', 'bonus'].includes(e.kind) && (!e.ends_at || new Date(e.ends_at) > now) ? h('button', { onclick: () => doIt({ action: 'event_end', id: e.id }, 'Encerrado') }, 'Encerrar') : null)))) : h('p', { class: 'muted' }, 'Nada ainda.')));
}

// ---------- mensagens dos jogadores ----------
const CAT = { erro: ['🐞', 'Erro'], ideia: ['💡', 'Ideia'], outro: ['💬', 'Outro'] };
let mf = 'new';
async function msgs(quiet) {
  if (!quiet) { $main.replaceChildren(h('h1', {}, 'Mensagens'), h('div', { class: 'empty' }, 'Carregando…')); autoRefresh(() => tab === 'msgs' ? msgs(true) : Promise.resolve()); }
  const d = await api({ view: 'feedback' });
  const act = async (body, msg) => { try { await api(null, body); if (msg) toast(msg); msgs(true); } catch (e) { toast('⚠️ ' + e.message); } };
  const list = d.feedback.filter(f => mf === 'all' || (mf === 'new' ? !f.read : f.category === mf));
  const unread = d.feedback.filter(f => !f.read).length;
  const chip = (id, label) => h('button', { class: 'chip' + (mf === id ? ' on' : ''), onclick: () => { mf = id; msgs(true); } }, label);
  $main.replaceChildren(h('h1', {}, 'Mensagens'),
    h('p', { class: 'muted' }, 'Sugestões e erros que os jogadores enviam pelo jogo (Mais → Enviar sugestão ou erro).'),
    h('div', { class: 'row', style: 'margin-bottom:10px' }, chip('new', `🆕 Não lidas (${unread})`), chip('erro', '🐞 Erros'), chip('ideia', '💡 Ideias'), chip('outro', '💬 Outras'), chip('all', 'Todas')),
    list.length ? h('div', { style: 'display:grid;gap:10px' }, list.map(f => h('div', { class: 'card', style: f.read ? 'opacity:.7' : 'border-left:4px solid #3d8a5a' },
      h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
        h('b', {}, (CAT[f.category] || CAT.outro).join(' ') + ' · ', h('span', { style: f.player_id ? 'cursor:pointer;text-decoration:underline' : '', onclick: () => f.player_id && openPlayer(f.player_id) }, f.nickname || f.display_name || 'Jogador'), f.pet_name ? ' (' + f.pet_name + ')' : ''),
        h('span', { class: 'muted', style: 'font-size:12px' }, date(f.created_at))),
      h('p', { style: 'white-space:pre-wrap;margin:8px 0' }, f.message),
      h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
        h('span', { class: 'muted', style: 'font-size:12px' }, [f.device, f.app_version && 'versão ' + f.app_version].filter(Boolean).join(' · ')),
        h('div', { class: 'row', style: 'gap:6px' },
          h('button', { onclick: () => act({ action: 'feedback_read', id: f.id, read: !f.read }) }, f.read ? 'Marcar como não lida' : '✓ Marcar como lida'),
          h('button', { class: 'dan', onclick: () => confirm('Apagar esta mensagem?') && act({ action: 'feedback_delete', id: f.id }, 'Mensagem apagada') }, 'Apagar'))))))
      : h('div', { class: 'card empty' }, mf === 'new' ? 'Nenhuma mensagem nova 🎉' : 'Nada por aqui.'));
}

// ---------- registro ----------
async function log() {
  $main.replaceChildren(h('h1', {}, 'Registro de ações'), h('div', { class: 'empty' }, 'Carregando…'));
  const d = await api({ view: 'log' });
  $main.replaceChildren(h('h1', {}, 'Registro de ações'), h('p', { class: 'muted' }, 'Tudo o que foi feito pelo painel fica anotado aqui.'),
    h('div', { class: 'card' }, d.log.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Quando'), h('th', {}, 'Ação'), h('th', {}, 'Alvo'), h('th', { class: 'hide-m' }, 'Detalhes'))),
      h('tbody', {}, d.log.map(l => h('tr', {}, h('td', { class: 'muted' }, date(l.at)), h('td', {}, l.action), h('td', {}, l.target || '—'), h('td', { class: 'hide-m muted', style: 'font-size:12px' }, Object.entries(l.detail || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => k + ': ' + v).join(' · ')))))) : h('div', { class: 'empty' }, 'Nada ainda.')));
}

// Começo: carrega itens criados (para nomes) e abre o painel ou o login.
fetch('/api/config').then(r => r.json()).then(j => { custom = j.items || {}; }).catch(() => {});
if (token) shell(); else login();
