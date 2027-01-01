// Catálogo da loja (preços conferidos no servidor). Arquivo com "_" na frente: não vira rota.
export const CATALOG = {
  laco: { price: 25, kind: 'accessory' }, gorro: { price: 20, kind: 'accessory' }, chapeu: { price: 30, kind: 'accessory' },
  cachecol: { price: 25, kind: 'accessory' }, coroa: { price: 60, kind: 'accessory' },
  festa: { price: 25, kind: 'accessory', season: 'newyear' },
  roupa_branca: { price: 30, kind: 'accessory', season: 'newyear' }, roupa_vermelha: { price: 30, kind: 'accessory', season: 'newyear' }, roupa_preta: { price: 30, kind: 'accessory', season: 'newyear' },
  tiara_ny: { price: 25, kind: 'accessory', season: 'newyear' }, oculos_ny: { price: 25, kind: 'accessory', season: 'newyear' },
  parede_listras: { price: 40, kind: 'decor' }, parede_flores: { price: 45, kind: 'decor' }, parede_ceu: { price: 50, kind: 'decor' },
  piso_escuro: { price: 40, kind: 'decor' }, piso_xadrez: { price: 45, kind: 'decor' }, piso_carpete: { price: 40, kind: 'decor' },
  parede_rosa: { price: 30, kind: 'decor' }, parede_azul: { price: 30, kind: 'decor' }, parede_menta: { price: 30, kind: 'decor' }, parede_lilas: { price: 30, kind: 'decor' }, parede_amarela: { price: 30, kind: 'decor' },
  parede_tijolo: { price: 50, kind: 'decor' }, parede_madeira: { price: 45, kind: 'decor' }, parede_estrelas: { price: 55, kind: 'decor' },
  piso_claro: { price: 40, kind: 'decor' }, piso_marmore: { price: 55, kind: 'decor' }, piso_cimento: { price: 35, kind: 'decor' }, piso_rosa: { price: 45, kind: 'decor' }, piso_azul: { price: 40, kind: 'decor' }, parede_preta: { price: 40, kind: 'decor' },
  cortina_azul: { price: 25, kind: 'decor' }, cortina_verde: { price: 25, kind: 'decor' }, cortina_amarela: { price: 25, kind: 'decor' }, cortina_lilas: { price: 25, kind: 'decor' }, cortina_rosa: { price: 25, kind: 'decor' }, cortina_branca: { price: 25, kind: 'decor' }, cortina_preta: { price: 25, kind: 'decor' }, cortina_bolinhas: { price: 35, kind: 'decor' }, piso_preto: { price: 45, kind: 'decor' },
  plumas: { price: 30, kind: 'accessory', season: 'carnival' }, colar: { price: 20, kind: 'accessory', season: 'carnival' },   // só nas 2 semanas antes do Carnaval   // chapéu de festa: só vende de 26/12 a 6/1
  bone: { price: 30, kind: 'accessory' }, flor: { price: 15, kind: 'accessory' }, gravata: { price: 20, kind: 'accessory' }, bandana: { price: 25, kind: 'accessory' },
  novelo: { price: 15, kind: 'toy' }, bolapraia: { price: 20, kind: 'toy' },
  ratinho: { price: 15, kind: 'toy' }, pena: { price: 12, kind: 'toy' }, osso: { price: 15, kind: 'toy' }, frisbee: { price: 25, kind: 'toy' },
  cenoura: { price: 15, kind: 'toy' }, semente: { price: 12, kind: 'toy' }, sininho: { price: 15, kind: 'toy' }, fruta: { price: 15, kind: 'toy' },
  camaluxo: { price: 40, kind: 'decor' }, flores: { price: 20, kind: 'decor' }, tapete: { price: 30, kind: 'decor' },
  comedouro: { price: 35, kind: 'decor' }, laguinho: { price: 45, kind: 'decor' }, lanterna: { price: 25, kind: 'decor' }, caixa: { price: 10, kind: 'decor' },
  petisco: { price: 5, kind: 'consumable' },
  // Prêmios da corrida de kart: não estão à venda nem podem ser presenteados.
  capacete: { price: 0, kind: 'accessory', exclusive: true }, capacete_ouro: { price: 0, kind: 'accessory', exclusive: true }, oculos: { price: 0, kind: 'accessory', exclusive: true },
  // Prêmio de 7 dias seguidos cuidando do bichinho.
  medalha: { price: 0, kind: 'accessory', exclusive: true },
};
export const ACCESSORIES = Object.keys(CATALOG).filter(k => CATALOG[k].kind === 'accessory');
// Presentes entre amigos: petisco e acessórios (o amigo recebe direto na mochila).
export const TOYS = Object.keys(CATALOG).filter(k => CATALOG[k].kind === 'toy');
export const GIFTABLE = ['petisco', ...ACCESSORIES.filter(k => k !== 'gorro' && !CATALOG[k].season && !CATALOG[k].exclusive), ...TOYS];
// Acessórios combinados: um por região (pescoço, cabeça, enfeite). Itens do painel herdam a região do modelo.
export const SLOTS = { roupa_branca: 'neck', roupa_vermelha: 'neck', roupa_preta: 'neck', tiara_ny: 'head', oculos_ny: 'deco', plumas: 'head', colar: 'neck', chapeu: 'head', gorro: 'head', festa: 'head', coroa: 'head', bone: 'head', laco: 'deco', flor: 'deco', cachecol: 'neck', gravata: 'neck', capacete: 'head', capacete_ouro: 'head', oculos: 'deco', bandana: 'neck', medalha: 'neck' };
export const slotOf = (cat, id) => SLOTS[cat[id]?.template || id] || 'head';
// Itens de época: o servidor confere a data (horário de Brasília) antes de vender.
function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
export function inSeason(item, now = new Date()) {
  if (!item?.season) return true;
  const d = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  if (item.season === 'newyear') return (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() === 1 && d.getHours() < 6);   // 26/12 até a madrugada do dia 1º
  if (item.season === 'carnival') { const e = easter(d.getFullYear()), tue = new Date(e.getFullYear(), e.getMonth(), e.getDate() - 47), k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - tue) / 864e5); return k >= -14 && k <= 1; }
  return true;
}

// ---- Itens criados/ajustados pelo painel de administração ----
// Tabela shop_items: itens novos (baseados num desenho existente, com cor própria) e ajustes de
// preço/disponibilidade dos itens originais. O catálogo efetivo = original + ajustes + novos.
export const TEMPLATES = { accessory: ['laco', 'gorro', 'festa', 'plumas', 'colar', 'chapeu', 'cachecol', 'coroa', 'bone', 'flor', 'gravata', 'bandana'], toy: ['bolapraia', 'novelo', 'ratinho', 'pena', 'osso', 'frisbee', 'cenoura', 'semente', 'sininho', 'fruta'], consumable: ['petisco'] };
let cache = null, cacheAt = 0;
export async function ensureShopItems(sql) {
  await sql`CREATE TABLE IF NOT EXISTS shop_items (id text PRIMARY KEY, builtin boolean NOT NULL DEFAULT false, name text, icon text, description text, price integer CHECK (price BETWEEN 0 AND 100000), kind text, template text, tint text, species text[], enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`;
}
export function invalidateCatalog() { cache = null; }
export async function loadCatalog(sql) {
  if (cache && Date.now() - cacheAt < 60000) return cache;
  let rows = [];
  try { await ensureShopItems(sql); rows = await sql`SELECT * FROM shop_items`; } catch { rows = []; }
  const cat = {}, info = {};
  for (const [k, v] of Object.entries(CATALOG)) cat[k] = { ...v };
  for (const r of rows) {
    if (r.builtin) { if (cat[r.id]) { if (r.price != null) cat[r.id].price = r.price; if (!r.enabled) cat[r.id].disabled = true; } continue; }
    cat[r.id] = { price: r.price, kind: r.kind, template: r.template, disabled: !r.enabled };
    info[r.id] = { name: r.name, icon: r.icon, description: r.description, kind: r.kind, template: r.template, tint: r.tint, species: r.species, price: r.price, enabled: r.enabled };
  }
  const accessories = Object.keys(cat).filter(k => cat[k].kind === 'accessory');
  const giftable = Object.keys(cat).filter(k => !cat[k].disabled && k !== 'gorro' && !cat[k].season && !cat[k].exclusive && ['accessory', 'toy', 'consumable'].includes(cat[k].kind));
  const overrides = rows.filter(r => r.builtin).map(r => ({ id: r.id, price: r.price, enabled: r.enabled }));
  cache = { catalog: cat, accessories, giftable, custom: info, overrides }; cacheAt = Date.now();
  return cache;
}
