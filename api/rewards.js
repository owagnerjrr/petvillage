import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
// Recompensa diária (com sequência de dias), conquistas e presente de Natal.
// As tabelas são criadas automaticamente na primeira chamada; nada existente é alterado.
export const ACHIEVEMENTS={
 primeira_bolinha:10,carinho_10:10,carinho_100:30,limpeza_5:10,comprou_item:10,acessorio:5,visitou_amigo:15,amigo_novo:15,
 sequencia_3:10,sequencia_7:25,sequencia_30:80,curou:10,dormiu_cama:5,adulto:30,natal:20
};
const DAILY=[5,7,9,11,13,15,30];                 // 7º dia seguido rende mais
let ready=false;
async function migrate(sql){if(ready)return;
 await sql`CREATE TABLE IF NOT EXISTS daily_rewards (owner_id uuid PRIMARY KEY REFERENCES players(id),last_day date NOT NULL,streak integer NOT NULL DEFAULT 1,best integer NOT NULL DEFAULT 1)`;
 await sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`;
 ready=true}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 try{
 const sql=neon(process.env.DATABASE_URL);await migrate(sql);
 const [me]=await sql`SELECT a.id,p.id AS pet_id FROM players a JOIN pets p ON p.owner_id=a.id AND p.died_at IS NULL WHERE a.google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Adote um bichinho primeiro'});
 const today=(await sql`SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d`)[0].d;
 const state=async(extra={})=>{const [d]=await sql`SELECT last_day,streak,best,(last_day=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AS claimed_today FROM daily_rewards WHERE owner_id=${me.id}`;
  const ach=await sql`SELECT id,unlocked_at FROM achievements WHERE owner_id=${me.id}`;const [c]=await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
  return {coins:c.coins,daily:d?{streak:d.streak,best:d.best,claimedToday:d.claimed_today}:{streak:0,best:0,claimedToday:false},achievements:ach.map(a=>a.id),...extra}};
 if(req.method==='GET')return res.json(await state());
 const {action,id}=req.body||{};
 if(action==='daily'){
  // Um resgate por dia (horário de Brasília). Dia seguido aumenta a sequência; falhou um dia, recomeça.
  const rows=await sql`INSERT INTO daily_rewards(owner_id,last_day,streak,best) VALUES(${me.id},(now() AT TIME ZONE 'America/Sao_Paulo')::date,1,1)
   ON CONFLICT(owner_id) DO UPDATE SET streak=CASE WHEN daily_rewards.last_day=(now() AT TIME ZONE 'America/Sao_Paulo')::date-1 THEN daily_rewards.streak+1 ELSE 1 END,
   best=GREATEST(daily_rewards.best,CASE WHEN daily_rewards.last_day=(now() AT TIME ZONE 'America/Sao_Paulo')::date-1 THEN daily_rewards.streak+1 ELSE 1 END),
   last_day=(now() AT TIME ZONE 'America/Sao_Paulo')::date
   WHERE daily_rewards.last_day<(now() AT TIME ZONE 'America/Sao_Paulo')::date RETURNING streak`;
  if(!rows.length)return res.status(409).json({error:'Recompensa de hoje já resgatada',...await state()});
  const reward=DAILY[(rows[0].streak-1)%7];
  await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id}`;
  return res.json(await state({reward}));
 }
 if(action==='achievement'){
  if(typeof id!=='string'||!Object.hasOwn(ACHIEVEMENTS,id))return res.status(400).json({error:'Conquista inválida'});
  // Conquistas que dá para provar com os dados do servidor são conferidas aqui (ninguém ganha sem cumprir).
  const proof={
   sequencia_3:()=>sql`SELECT EXISTS(SELECT 1 FROM daily_rewards WHERE owner_id=${me.id} AND best>=3) AS ok`,
   sequencia_7:()=>sql`SELECT EXISTS(SELECT 1 FROM daily_rewards WHERE owner_id=${me.id} AND best>=7) AS ok`,
   sequencia_30:()=>sql`SELECT EXISTS(SELECT 1 FROM daily_rewards WHERE owner_id=${me.id} AND best>=30) AS ok`,
   adulto:()=>sql`SELECT EXISTS(SELECT 1 FROM pets WHERE id=${me.pet_id} AND born_at<=now()-interval '30 days') AS ok`,
   comprou_item:()=>sql`SELECT EXISTS(SELECT 1 FROM inventory WHERE owner_id=${me.id}) AS ok`,
   acessorio:()=>sql`SELECT EXISTS(SELECT 1 FROM inventory WHERE owner_id=${me.id} AND equipped) AS ok`,
   natal:()=>sql`SELECT EXISTS(SELECT 1 FROM inventory WHERE owner_id=${me.id} AND item='gorro' AND equipped) AND (EXTRACT(MONTH FROM now() AT TIME ZONE 'America/Sao_Paulo')=12 OR (EXTRACT(MONTH FROM now() AT TIME ZONE 'America/Sao_Paulo')=1 AND EXTRACT(DAY FROM now() AT TIME ZONE 'America/Sao_Paulo')<=6)) AS ok`,
   curou:()=>sql`SELECT EXISTS(SELECT 1 FROM care_events WHERE actor_id=${me.id} AND action='medicine') AS ok`,
   amigo_novo:()=>sql`SELECT EXISTS(SELECT 1 FROM friendships WHERE status='accepted' AND (requester=${me.id} OR recipient=${me.id})) AS ok`
  };
  if(proof[id]){let ok=false;try{ok=(await proof[id]())[0].ok}catch{ok=false}if(!ok)return res.status(403).json({error:'Conquista ainda não cumprida',...await state()})}
  const rows=await sql`INSERT INTO achievements(owner_id,id) VALUES(${me.id},${id}) ON CONFLICT DO NOTHING RETURNING id`;
  if(rows.length)await sql`UPDATE pets SET coins=coins+${ACHIEVEMENTS[id]} WHERE id=${me.pet_id}`;
  return res.json(await state({reward:rows.length?ACHIEVEMENTS[id]:0}));
 }
 if(action==='gift'){
  // Presente de Natal: de 24/12 a 6/1, uma vez por ano: 50 moedas + gorro de Natal.
  const ok=(await sql`SELECT (EXTRACT(MONTH FROM now() AT TIME ZONE 'America/Sao_Paulo')=12 AND EXTRACT(DAY FROM now() AT TIME ZONE 'America/Sao_Paulo')>=24) OR (EXTRACT(MONTH FROM now() AT TIME ZONE 'America/Sao_Paulo')=1 AND EXTRACT(DAY FROM now() AT TIME ZONE 'America/Sao_Paulo')<=6) AS ok`)[0].ok;
  if(!ok)return res.status(409).json({error:'O presente só pode ser aberto a partir de 24 de dezembro'});
  const key='presente_'+(await sql`SELECT EXTRACT(YEAR FROM (now() AT TIME ZONE 'America/Sao_Paulo') - interval '10 days')::int AS y`)[0].y;
  const rows=await sql`INSERT INTO achievements(owner_id,id) VALUES(${me.id},${key}) ON CONFLICT DO NOTHING RETURNING id`;
  if(!rows.length)return res.status(409).json({error:'Presente já aberto',...await state()});
  await sql`UPDATE pets SET coins=coins+50 WHERE id=${me.pet_id}`;
  await sql`CREATE TABLE IF NOT EXISTS inventory (owner_id uuid NOT NULL REFERENCES players(id),item text NOT NULL,qty integer NOT NULL DEFAULT 0 CHECK(qty>=0),equipped boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,item))`;
  await sql`INSERT INTO inventory(owner_id,item,qty) VALUES(${me.id},'gorro',1) ON CONFLICT(owner_id,item) DO UPDATE SET qty=GREATEST(inventory.qty,1)`;
  return res.json(await state({reward:50,gift:'gorro'}));
 }
 return res.status(400).json({error:'Ação inválida'});
 }catch(e){console.error('rewards',e);return res.status(500).json({error:'Não foi possível acessar as recompensas'})}
}
