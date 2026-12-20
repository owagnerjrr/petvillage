// Catálogo da loja (preços conferidos no servidor). Arquivo com "_" na frente: não vira rota.
export const CATALOG = {
  laco: { price: 25, kind: 'accessory' }, gorro: { price: 20, kind: 'accessory' }, chapeu: { price: 30, kind: 'accessory' },
  cachecol: { price: 25, kind: 'accessory' }, coroa: { price: 60, kind: 'accessory' },
  festa: { price: 25, kind: 'accessory', season: 'newyear' },   // chapéu de festa: só vende de 26/12 a 6/1
  bone: { price: 30, kind: 'accessory' }, flor: { price: 15, kind: 'accessory' }, gravata: { price: 20, kind: 'accessory' }, bandana: { price: 25, kind: 'accessory' },
  novelo: { price: 15, kind: 'toy' }, bolapraia: { price: 20, kind: 'toy' },
  ratinho: { price: 15, kind: 'toy' }, pena: { price: 12, kind: 'toy' }, osso: { price: 15, kind: 'toy' }, frisbee: { price: 25, kind: 'toy' },
  cenoura: { price: 15, kind: 'toy' }, semente: { price: 12, kind: 'toy' }, sininho: { price: 15, kind: 'toy' }, fruta: { price: 15, kind: 'toy' },
  camaluxo: { price: 40, kind: 'decor' }, flores: { price: 20, kind: 'decor' }, tapete: { price: 30, kind: 'decor' },
  comedouro: { price: 35, kind: 'decor' }, laguinho: { price: 45, kind: 'decor' }, lanterna: { price: 25, kind: 'decor' }, caixa: { price: 10, kind: 'decor' },
  petisco: { price: 5, kind: 'consumable' },
};
export const ACCESSORIES = Object.keys(CATALOG).filter(k => CATALOG[k].kind === 'accessory');
// Presentes entre amigos: petisco e acessórios (o amigo recebe direto na mochila).
export const TOYS = Object.keys(CATALOG).filter(k => CATALOG[k].kind === 'toy');
export const GIFTABLE = ['petisco', ...ACCESSORIES.filter(k => !['gorro', 'festa'].includes(k)), ...TOYS];
// Acessórios combinados: um por região (pescoço, cabeça, enfeite). Itens do painel herdam a região do modelo.
export const SLOTS = { chapeu: 'head', gorro: 'head', festa: 'head', coroa: 'head', bone: 'head', laco: 'deco', flor: 'deco', cachecol: 'neck', gravata: 'neck', bandana: 'neck' };
export const slotOf = (cat, id) => SLOTS[cat[id]?.template || id] || 'head';
// Itens de época: o servidor confere a data (horário de Brasília) antes de vender.
export function inSeason(item, now = new Date()) {
  if (item?.season !== 'newyear') return true;
  const d = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  return (d.getMonth() === 11 && d.getDate() >= 26) || (d.getMonth() === 0 && d.getDate() <= 6);
}

// ---- Itens criados/ajustados pelo painel de administração ----
// Tabela shop_items: itens novos (baseados num desenho existente, com cor própria) e ajustes de
// preço/disponibilidade dos itens originais. O catálogo efetivo = original + ajustes + novos.
export const TEMPLATES = { accessory: ['laco', 'gorro', 'festa', 'chapeu', 'cachecol', 'coroa', 'bone', 'flor', 'gravata', 'bandana'], toy: ['bolapraia', 'novelo', 'ratinho', 'pena', 'osso', 'frisbee', 'cenoura', 'semente', 'sininho', 'fruta'], consumable: ['petisco'] };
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
  const giftable = Object.keys(cat).filter(k => !cat[k].disabled && !['gorro', 'festa'].includes(k) && ['accessory', 'toy', 'consumable'].includes(cat[k].kind));
  const overrides = rows.filter(r => r.builtin).map(r => ({ id: r.id, price: r.price, enabled: r.enabled }));
  cache = { catalog: cat, accessories, giftable, custom: info, overrides }; cacheAt = Date.now();
  return cache;
}
