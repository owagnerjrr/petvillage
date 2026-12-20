// Catálogo da loja (preços conferidos no servidor). Arquivo com "_" na frente: não vira rota.
export const CATALOG = {
  laco: { price: 25, kind: 'accessory' }, gorro: { price: 20, kind: 'accessory' }, chapeu: { price: 30, kind: 'accessory' },
  cachecol: { price: 25, kind: 'accessory' }, coroa: { price: 60, kind: 'accessory' },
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
export const GIFTABLE = ['petisco', ...ACCESSORIES.filter(k => k !== 'gorro'), ...TOYS];
