import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
// Loja: itens comprados com as moedas do próprio animal. A tabela de inventário é criada
// automaticamente na primeira chamada (CREATE TABLE IF NOT EXISTS), sem alterar dados existentes.
import { CATALOG, loadCatalog, inSeason, slotOf } from './_catalog.js';
export { CATALOG };
let ready=false;
const STORABLE=['arvore_natal','caixa','tapete','camaluxo','laguinho','flores','comedouro','lanterna'];
async function migrate(sql){if(ready)return;await sql`CREATE TABLE IF NOT EXISTS inventory (owner_id uuid NOT NULL REFERENCES players(id),item text NOT NULL,qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),equipped boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,item))`;await sql`ALTER TABLE IF EXISTS inventory ADD COLUMN IF NOT EXISTS stored boolean NOT NULL DEFAULT false`;ready=true}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 try{
 const sql=neon(process.env.DATABASE_URL);await migrate(sql);
 const [me]=await sql`SELECT a.id,p.id AS pet_id,p.coins FROM players a JOIN pets p ON p.owner_id=a.id AND p.died_at IS NULL WHERE a.google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Adote um bichinho primeiro'});
 const list=async()=>({coins:(await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`)[0].coins,items:await sql`SELECT item,qty,equipped,stored FROM inventory WHERE owner_id=${me.id} AND qty>0`});
 if(req.method==='GET')return res.json(await list());
 const C=await loadCatalog(sql),b=req.body||{},{action,item}=b,c=typeof item==='string'&&Object.hasOwn(C.catalog,item)?C.catalog[item]:null;   // hasOwn: impede nomes como 'constructor'
 if(action==='buy'){
  if(!c||c.disabled)return res.status(400).json({error:'Item inválido'});
  if(c.exclusive)return res.status(400).json({error:'Esse item é prêmio da corrida de kart'});
  if(!inSeason(c))return res.status(400).json({error:'Esse item é só de fim de ano'});
  const owned=(await sql`SELECT qty FROM inventory WHERE owner_id=${me.id} AND item=${item}`)[0]?.qty||0;
  if(c.kind!=='consumable'&&owned>0)return res.status(409).json({error:'Você já tem esse item'});
  const rows=await sql`WITH paid AS (UPDATE pets SET coins=coins-${c.price} WHERE id=${me.pet_id} AND coins>=${c.price} RETURNING id)
   INSERT INTO inventory(owner_id,item,qty) SELECT ${me.id},${item},1 FROM paid ON CONFLICT(owner_id,item) DO UPDATE SET qty=inventory.qty+1,updated_at=now() RETURNING qty`;
  if(!rows.length)return res.status(402).json({error:'Moedas insuficientes'});
  return res.json(await list());
 }
 if(action==='equip'){
  if(item!=null&&(!c||c.kind!=='accessory'))return res.status(400).json({error:'Item inválido'});
  // Sem item: tira tudo. Com "off": tira só esse. Senão veste esse e tira o que estava na mesma região.
  if(item==null)await sql`UPDATE inventory SET equipped=false WHERE owner_id=${me.id} AND item = ANY(${C.accessories})`;
  else if(b.off)await sql`UPDATE inventory SET equipped=false WHERE owner_id=${me.id} AND item=${item}`;
  else{const same=C.accessories.filter(k=>slotOf(C.catalog,k)===slotOf(C.catalog,item));
   if(!(await sql`SELECT 1 FROM inventory WHERE owner_id=${me.id} AND item=${item} AND qty>0`).length)return res.status(409).json({error:'Você não tem esse item'});
   await sql`UPDATE inventory SET equipped=(item=${item}) WHERE owner_id=${me.id} AND item = ANY(${same})`}
  return res.json(await list());
 }
 // Guardar / trazer de volta uma decoração comprada (não perde a compra).
 if(action==='store'){
  if(!STORABLE.includes(item))return res.status(400).json({error:'Esse item não pode ser guardado'});
  const rows=await sql`UPDATE inventory SET stored=${!!b.stored},updated_at=now() WHERE owner_id=${me.id} AND item=${item} AND qty>0 RETURNING item`;
  if(!rows.length)return res.status(409).json({error:'Você não tem esse item'});
  return res.json(await list());
 }
 if(action==='use'){
  if(!c||c.kind!=='consumable')return res.status(400).json({error:'Item inválido'});
  const rows=await sql`UPDATE inventory SET qty=qty-1,updated_at=now() WHERE owner_id=${me.id} AND item=${item} AND qty>0 RETURNING qty`;
  if(!rows.length)return res.status(409).json({error:'Você não tem esse item'});
  await sql`UPDATE pets SET loved_at=now() WHERE id=${me.pet_id}`;
  return res.json(await list());
 }
 return res.status(400).json({error:'Ação inválida'});
 }catch{return res.status(500).json({error:'Não foi possível acessar a loja'})}
}
