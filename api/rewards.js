import { notifyFriend } from './_push.js';
import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
import { kart, ablyToken } from './_kart.js';
// Recompensa diária (com sequência de dias), conquistas e presente de Natal.
// As tabelas são criadas automaticamente na primeira chamada; nada existente é alterado.
export const ACHIEVEMENTS={
 primeira_bolinha:10,carinho_10:10,carinho_100:30,limpeza_5:10,comprou_item:10,acessorio:5,visitou_amigo:15,amigo_novo:15,
 sequencia_3:10,sequencia_7:25,sequencia_30:80,curou:10,dormiu_cama:5,adulto:30,natal:20
};
const DAILY=[5,7,9,11,13,15,30];
const MG_SECONDS=30,MG_MAX=90,MG_DAILY=3;
const H=3600e3,CROPS={cenoura:{seed:3,need:4*H,coins:8},morango:{seed:5,need:8*H,coins:14},girassol:{seed:8,need:16*H,coins:24}};
const WALK={parque:['folha','flor','pinha','pena','trevo'],praia:['concha','estrela','pedra','caracol','perola']};
// Cada minijogo: tempo mínimo de partida, pontuação máxima possível e moedas por ponto (até 12 por partida).
const GAMES={chuva:{secs:MG_SECONDS-3,max:MG_MAX,per:1/3},esconde:{secs:12,max:15,per:.8}};
// Missões: o progresso vem só do que o servidor registrou (cuidados e presentes), então não dá para trapacear.
export const MISSIONS={
 d_food:{a:'food',n:2,r:10},d_water:{a:'water',n:2,r:10},d_love:{a:'love',n:5,r:10},d_play:{a:'play',n:3,r:10},d_clean:{a:'clean',n:1,r:10},
 d_mini:{a:'mini',n:1,r:10},d_walk:{a:'walk',n:1,r:10},d_kart:{a:'kart',n:1,r:12},
 d_friend:{a:'friend',n:1,r:15},d_gift:{a:'gift',n:1,r:15},d_all:{a:'all',n:3,r:20},
 fs_comer:{a:'fs',n:1,r:10,first:true},fs_carinho:{a:'fs',n:1,r:10,first:true},fs_loja:{a:'fs',n:1,r:10,first:true},fs_album:{a:'fs',n:1,r:10,first:true},fs_truque:{a:'fs',n:1,r:10,first:true},fs_amigo:{a:'fs',n:1,r:10,first:true},fs_all:{a:'fs',n:6,r:30,first:true},
 w_love:{a:'love',n:25,r:40,week:true},w_play:{a:'play',n:12,r:40,week:true},w_days:{a:'days',n:5,r:50,week:true},w_friend:{a:'friend',n:3,r:40,week:true},w_clean:{a:'clean',n:5,r:40,week:true}
};
// Álbum de descobertas: bichos que o seu animal já viu no jardim.
export const ALBUM=['borboleta_amarela','borboleta_branca','borboleta_azul','borboleta_laranja','borboleta_rosa','passarinho_marrom','passarinho_cinza','passarinho_ruivo','passarinho_azul','formigas','mosquito','vagalume','mariposa','mariposa_lua','sapo','libelula','mosca'];
// Truques: cada um precisa de 5 treinos, com pelo menos 2 h entre um treino e outro do mesmo truque.
const FIRST=['fs_comer','fs_carinho','fs_loja','fs_album','fs_truque','fs_amigo'];
export const TRICKS=['sentar','deitar','rolar','girar','pular','voar'];
const pickDaily=(owner,day,social)=>{const pool=['d_food','d_water','d_love','d_play','d_clean','d_mini','d_walk','d_kart'];let h=0;for(const ch of owner+day)h=(h*31+ch.charCodeAt(0))>>>0;
 const out=[];while(out.length<(social?2:3)){const k=pool.splice(h%pool.length,1)[0];out.push(k);h=(h*1103515245+12345)>>>0}
 if(social)out.push(h%2?'d_friend':'d_gift');return out};                 // 7º dia seguido rende mais
let ready=false;
async function migrate(sql){if(ready)return;
 await sql`CREATE TABLE IF NOT EXISTS daily_rewards (owner_id uuid PRIMARY KEY REFERENCES players(id),last_day date NOT NULL,streak integer NOT NULL DEFAULT 1,best integer NOT NULL DEFAULT 1)`;
 await sql`CREATE TABLE IF NOT EXISTS mission_claims (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,period date NOT NULL,claimed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id,period))`;
 await sql`CREATE TABLE IF NOT EXISTS album (owner_id uuid NOT NULL REFERENCES players(id),entry text NOT NULL,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,entry))`;
 await sql`CREATE TABLE IF NOT EXISTS gifts (id bigserial PRIMARY KEY,sender uuid NOT NULL REFERENCES players(id),recipient uuid NOT NULL REFERENCES players(id),item text NOT NULL,seen boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS tricks (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,level integer NOT NULL DEFAULT 0 CHECK(level BETWEEN 0 AND 5),last_at timestamptz,PRIMARY KEY(owner_id,id))`;
 await sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`;
 ready=true}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 // TEMPORÁRIO, só no preview (nunca vai para produção): pedido de token para a sala de teste da página ably-teste.
 if(process.env.VERCEL_ENV==='preview'&&req.query?.ablytest)return res.json({token:await ablyToken('teste-'+String(req.query.ablytest).slice(0,8),'kart:live:teste')});
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor não configurado'});
 let sub;
 sub=(await identify(req,neon(process.env.DATABASE_URL)))?.sub;if(!sub)return res.status(401).json({error:'Sessão inválida'});
 try{
 const sql=neon(process.env.DATABASE_URL);await migrate(sql);
 const [me]=await sql`SELECT a.id,p.id AS pet_id FROM players a JOIN pets p ON p.owner_id=a.id AND p.died_at IS NULL WHERE a.google_subject=${sub}`;
 if(!me)return res.status(409).json({error:'Adote um bichinho primeiro'});
 const [per]=await sql`SELECT to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date,'YYYY-MM-DD') AS day,to_char(date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date,'YYYY-MM-DD') AS week`;
 // Progresso das missões de hoje e da semana (segunda a domingo, horário de Brasília).
 const missions=async()=>{
  const social=(await sql`SELECT EXISTS(SELECT 1 FROM friendships WHERE status='accepted' AND (requester=${me.id} OR recipient=${me.id})) AS ok`)[0].ok;
  const ev=await sql`SELECT ce.action,(p.owner_id<>${me.id}) AS friend,count(*) FILTER (WHERE (ce.created_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date)::int AS d,count(*)::int AS w
   FROM care_events ce JOIN pets p ON p.id=ce.pet_id WHERE ce.actor_id=${me.id} AND (ce.created_at AT TIME ZONE 'America/Sao_Paulo')::date>=${per.week}::date GROUP BY 1,2`;
  const [x]=await sql`SELECT (SELECT count(DISTINCT (created_at AT TIME ZONE 'America/Sao_Paulo')::date) FROM care_events WHERE actor_id=${me.id} AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date>=${per.week}::date)::int AS days,
   (SELECT count(*) FROM gifts WHERE sender=${me.id} AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date)::int AS gd`;
  // Minijogos, passeios e corridas terminados hoje (cada tabela só existe depois do primeiro uso de alguém).
  const today=async q=>{try{return (await q)[0].n}catch{return 0}};
  x.mg=await today(sql`SELECT count(*)::int AS n FROM minigame_plays WHERE owner_id=${me.id} AND finished_at IS NOT NULL AND (finished_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date`);
  x.wk=await today(sql`SELECT count(*)::int AS n FROM walks WHERE owner_id=${me.id} AND finished_at IS NOT NULL AND (finished_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date`);
  x.kt=await today(sql`SELECT count(*)::int AS n FROM kart_runs WHERE owner_id=${me.id} AND finished_at IS NOT NULL AND (finished_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date`);
  const claims=new Set((await sql`SELECT id,to_char(period,'YYYY-MM-DD') AS period FROM mission_claims WHERE owner_id=${me.id} AND (period>=${per.week}::date OR period='2000-01-01')`).map(r=>r.id+'@'+r.period));
  const count=(a,week)=>a==='days'?x.days:a==='gift'?x.gd:a==='mini'?x.mg:a==='walk'?x.wk:a==='kart'?x.kt:a==='friend'?ev.filter(e=>e.friend).reduce((s,e)=>s+(week?e.w:e.d),0):ev.filter(e=>e.action===a&&!e.friend).reduce((s,e)=>s+(week?e.w:e.d),0);
  // Primeiros passos (uma vez só na vida da conta): ensinam o básico do jogo.
  let fs={};try{[fs]=await sql`SELECT EXISTS(SELECT 1 FROM care_events ce JOIN pets p ON p.id=ce.pet_id WHERE ce.actor_id=${me.id} AND p.owner_id=${me.id} AND ce.action='food') AS comer,
   EXISTS(SELECT 1 FROM care_events ce WHERE ce.actor_id=${me.id} AND ce.action='love') AS carinho,
   EXISTS(SELECT 1 FROM inventory WHERE owner_id=${me.id} AND item<>'gorro') AS loja,EXISTS(SELECT 1 FROM album WHERE owner_id=${me.id} AND entry NOT LIKE 'col\_%') AS album,
   EXISTS(SELECT 1 FROM tricks WHERE owner_id=${me.id} AND level>=1) AS truque`;}catch{fs={}}
  fs.amigo=social;
  const FIRSTP='2000-01-01',fsDone=k=>claims.has(k+'@'+FIRSTP);
  const daily=pickDaily(me.id,per.day,social),weekly=['w_love','w_play','w_days',social?'w_friend':'w_clean'];
  const item=id=>{const M=MISSIONS[id],period=M.first?FIRSTP:M.week?per.week:per.day;const done=M.first?(id==='fs_all'?FIRST.filter(fsDone).length:fs[id.slice(3)]?1:0):id==='d_all'?daily.filter(k=>claims.has(k+'@'+per.day)).length:count(M.a,M.week);return {id,n:M.n,reward:M.r,progress:Math.min(M.n,done),claimed:claims.has(id+'@'+period)}};
  return {day:per.day,week:per.week,first:fsDone('fs_all')?[]:[...FIRST,'fs_all'].map(item),daily:[...daily,'d_all'].map(item),weekly:weekly.map(item)}};
 const state=async(extra={})=>{const [d]=await sql`SELECT last_day,streak,best,(last_day=(now() AT TIME ZONE 'America/Sao_Paulo')::date) AS claimed_today FROM daily_rewards WHERE owner_id=${me.id}`;
  const ach=await sql`SELECT id,unlocked_at FROM achievements WHERE owner_id=${me.id}`;const [c]=await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
  return {coins:c.coins,tricks:await sql`SELECT id,level,last_at FROM tricks WHERE owner_id=${me.id}`,missions:await missions(),album:(await sql`SELECT entry FROM album WHERE owner_id=${me.id} ORDER BY first_at`).map(r=>r.entry),daily:d?{streak:d.streak,best:d.best,claimedToday:d.claimed_today}:{streak:0,best:0,claimedToday:false},achievements:ach.map(a=>a.id),...extra}};
 if(req.method==='GET')return res.json(await state());
 const b=req.body||{},{action,id}=b;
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
  // 7 dias seguidos: Medalha de dedicação (uma vez; acessório exclusivo, não se compra).
  let medal=false;if(rows[0].streak%7===0){medal=(await sql`INSERT INTO inventory(owner_id,item,qty) VALUES(${me.id},'medalha',1) ON CONFLICT DO NOTHING RETURNING item`).length>0}
  return res.json(await state({reward,medal}));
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
 if(action==='mission'){
  const ms=await missions(),m=[...ms.first,...ms.daily,...ms.weekly].find(k=>k.id===id);
  if(typeof id!=='string'||!m)return res.status(400).json({error:'Missão inválida'});
  if(m.progress<m.n)return res.status(403).json({error:'Missão ainda não cumprida',...await state()});
  const rows=await sql`INSERT INTO mission_claims(owner_id,id,period) VALUES(${me.id},${id},${MISSIONS[id].first?'2000-01-01':MISSIONS[id].week?per.week:per.day}::date) ON CONFLICT DO NOTHING RETURNING id`;
  if(!rows.length)return res.status(409).json({error:'Recompensa já resgatada',...await state()});
  await sql`UPDATE pets SET coins=coins+${m.reward} WHERE id=${me.pet_id}`;
  return res.json(await state({reward:m.reward}));
 }
 if(action==='train'){
  if(typeof id!=='string'||!TRICKS.includes(id))return res.status(400).json({error:'Truque inválido'});
  const rows=await sql`INSERT INTO tricks(owner_id,id,level,last_at) VALUES(${me.id},${id},1,now())
   ON CONFLICT(owner_id,id) DO UPDATE SET level=LEAST(5,tricks.level+1),last_at=now() WHERE tricks.level<5 AND (tricks.last_at IS NULL OR tricks.last_at<now()-interval '2 hours') RETURNING level`;
  if(!rows.length)return res.status(429).json({error:'Ele precisa descansar um pouco antes de treinar esse truque de novo',...await state()});
  let reward=0;if(rows[0].level===5){reward=10;await sql`UPDATE pets SET coins=coins+10 WHERE id=${me.pet_id}`}
  return res.json(await state({reward,level:rows[0].level}));
 }
 if(action==='discover'){
  // Cada bicho novo no álbum rende 5 moedas; completar o álbum rende 50. Limite diário evita abuso.
  if(typeof id!=='string'||!ALBUM.includes(id))return res.status(400).json({error:'Descoberta inválida'});
  const today=(await sql`SELECT count(*)::int AS n FROM album WHERE owner_id=${me.id} AND entry NOT LIKE 'col\_%' AND (first_at AT TIME ZONE 'America/Sao_Paulo')::date=${per.day}::date`)[0].n;
  if(today>=8)return res.status(429).json({error:'Muitas descobertas hoje. Amanhã tem mais!',...await state()});
  const rows=await sql`INSERT INTO album(owner_id,entry) VALUES(${me.id},${id}) ON CONFLICT DO NOTHING RETURNING entry`;
  let reward=0;
  if(rows.length){reward=5;const n=(await sql`SELECT count(*)::int AS n FROM album WHERE owner_id=${me.id} AND entry NOT LIKE 'col\_%'`)[0].n;
   if(n>=ALBUM.length&&(await sql`INSERT INTO achievements(owner_id,id) VALUES(${me.id},'album_completo') ON CONFLICT DO NOTHING RETURNING id`).length)reward+=50;
   await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id}`}
  return res.json(await state({reward,isNew:!!rows.length}));
 }
 // Aniversário do bichinho: no "mesmo dia" de cada mês (horário de Brasília; quem nasceu dia 31 comemora no último dia
 // dos meses mais curtos). Presente uma vez por mês: 10 moedas + 2 por mês de vida (até 40); 1 ano, 2 anos... valem 100.
 if(action==='bday'){
  const [r]=await sql`WITH d AS (SELECT (born_at AT TIME ZONE 'America/Sao_Paulo')::date AS b,(now() AT TIME ZONE 'America/Sao_Paulo')::date AS t FROM pets WHERE id=${me.pet_id})
   SELECT ((extract(year FROM t)-extract(year FROM b))*12+extract(month FROM t)-extract(month FROM b))::int AS months,
    extract(day FROM t)::int=LEAST(extract(day FROM b)::int,extract(day FROM (date_trunc('month',t)+interval '1 month - 1 day'))::int) AS today FROM d`;
  if(!r||!r.today||r.months<1)return res.status(403).json({error:'Hoje não é aniversário'});
  await sql`CREATE TABLE IF NOT EXISTS achievements (owner_id uuid NOT NULL REFERENCES players(id),id text NOT NULL,unlocked_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,id))`;
  if(!(await sql`INSERT INTO achievements(owner_id,id) VALUES(${me.id},${'bday_'+r.months}) ON CONFLICT DO NOTHING RETURNING id`).length)return res.status(409).json({error:'O presente de aniversário já foi aberto',months:r.months});
  const reward=r.months%12===0?100:Math.min(40,10+2*r.months);
  const [{coins}]=await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id} RETURNING coins`;
  return res.json({reward,coins,months:r.months});
 }
 // Minijogo "Chuva de petiscos": o servidor marca o início e confere tempo e pontos no fim.
 // Até 3 partidas premiadas por dia (horário de Brasília); cada uma vale no máximo 12 moedas.
 if(action==='mg_start'){
  await sql`CREATE TABLE IF NOT EXISTS minigame_plays (id bigserial PRIMARY KEY,owner_id uuid NOT NULL REFERENCES players(id),day date NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,score integer,reward integer NOT NULL DEFAULT 0)`;
  await sql`ALTER TABLE minigame_plays ADD COLUMN IF NOT EXISTS game text NOT NULL DEFAULT 'chuva'`;
  const game=GAMES[b.game]?b.game:'chuva';
  await sql`DELETE FROM minigame_plays WHERE owner_id=${me.id} AND finished_at IS NULL AND started_at<now()-interval '10 minutes'`;
  const [{n}]=await sql`SELECT count(*)::int AS n FROM minigame_plays WHERE owner_id=${me.id} AND day=${per.day}::date AND reward>0 AND game=${game}`;
  const [row]=await sql`INSERT INTO minigame_plays(owner_id,day,game) VALUES(${me.id},${per.day}::date,${game}) RETURNING id`;
  return res.json({playId:String(row.id),rewardsLeft:Math.max(0,MG_DAILY-n)});
 }
 // Diário do bichinho: os momentos marcantes, montados a partir do que já está guardado (nada novo é gravado).
 if(action==='diary'){
  const safe=async f=>{try{return await f()}catch{return []}};
  const [pet]=await sql`SELECT name,born_at FROM pets WHERE id=${me.pet_id}`;
  const ach=await safe(()=>sql`SELECT id,unlocked_at AS at FROM achievements WHERE owner_id=${me.id} AND id NOT LIKE 'socorro_%' AND id NOT LIKE 'natal_%' AND unlocked_at>=${pet.born_at}`);
  const album=await safe(()=>sql`SELECT entry AS id,first_at AS at FROM album WHERE owner_id=${me.id} AND first_at>=${pet.born_at}`);   // col_* = coleção dos passeios
  const tricks=await safe(()=>sql`SELECT id,last_at AS at FROM tricks WHERE owner_id=${me.id} AND level>=5 AND last_at IS NOT NULL`);
  const friends=await safe(()=>sql`SELECT coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1)) AS nick,f.created_at AS at FROM friendships f JOIN players a ON a.id=CASE WHEN f.requester=${me.id} THEN f.recipient ELSE f.requester END WHERE f.status='accepted' AND ${me.id} IN (f.requester,f.recipient) ORDER BY f.created_at LIMIT 10`);
  const gifts=await safe(()=>sql`SELECT g.item,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Equipe Pet Village') AS nick,g.created_at AS at FROM gifts g LEFT JOIN players a ON a.id=g.sender WHERE g.recipient=${me.id} AND g.created_at>=${pet.born_at} ORDER BY g.created_at LIMIT 10`);
  const mg=await safe(()=>sql`SELECT min(finished_at) AS at,max(score)::int AS best FROM minigame_plays WHERE owner_id=${me.id} AND score IS NOT NULL AND started_at>=${pet.born_at}`);
  const ev=[{k:'born',at:pet.born_at,name:pet.name},...ach.map(r=>r.id.startsWith('bday_')?{k:'bday',n:+r.id.slice(5),at:r.at}:{k:'ach',id:r.id,at:r.at}),...album.map(r=>({k:'album',id:r.id,at:r.at})),
   ...tricks.map(r=>({k:'trick',id:r.id,at:r.at})),...friends.map(r=>({k:'friend',nick:r.nick,at:r.at})),...gifts.map(r=>({k:'gift',item:r.item,nick:r.nick,at:r.at})),...(mg[0]?.at?[{k:'mg',best:mg[0].best,at:mg[0].at}]:[])];
  ev.sort((a,b)=>new Date(b.at)-new Date(a.at));
  return res.json({diary:ev.slice(0,120)});
 }
 // Horta: 4 canteiros. A planta só cresce enquanto está regada (cada rega vale 24 h). Pronta, a colheita vira moedas.
 if(typeof action==='string'&&action.startsWith('horta')){
  await sql`CREATE TABLE IF NOT EXISTS garden_plots (owner_id uuid NOT NULL REFERENCES players(id),slot integer NOT NULL,crop text NOT NULL,planted_at timestamptz NOT NULL DEFAULT now(),grown_ms bigint NOT NULL DEFAULT 0,last_tick timestamptz NOT NULL DEFAULT now(),water_until timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,slot))`;
  const [{now}]=await sql`SELECT now() AS now`,N=+new Date(now);
  const tick=r=>{const wu=+new Date(r.water_until),lt=+new Date(r.last_tick),add=Math.max(0,Math.min(N,wu)-lt);return {...r,grown_ms:Number(r.grown_ms)+add,last_tick:new Date(Math.max(lt,N))}};
  const view=r=>{const C=CROPS[r.crop],g=Math.min(C.need,Number(r.grown_ms));return {slot:r.slot,crop:r.crop,progress:g/C.need,ready:g>=C.need,watered:+new Date(r.water_until)>N,waterLeftMs:Math.max(0,+new Date(r.water_until)-N),leftMs:Math.max(0,C.need-g)}};
  const load=async()=>(await sql`SELECT * FROM garden_plots WHERE owner_id=${me.id} ORDER BY slot`).map(tick);
  const slot=Number(b.slot);const okSlot=Number.isInteger(slot)&&slot>=0&&slot<4;
  if(action==='horta_plant'){const C=CROPS[b.crop];if(!okSlot||!C)return res.status(400).json({error:'Canteiro ou semente inválida'});
   const paid=await sql`UPDATE pets SET coins=coins-${C.seed} WHERE id=${me.pet_id} AND coins>=${C.seed} RETURNING coins`;if(!paid.length)return res.status(402).json({error:'Moedas insuficientes'});
   const ins=await sql`INSERT INTO garden_plots(owner_id,slot,crop,water_until) VALUES(${me.id},${slot},${b.crop},now()+interval '24 hours') ON CONFLICT DO NOTHING RETURNING slot`;
   if(!ins.length){await sql`UPDATE pets SET coins=coins+${C.seed} WHERE id=${me.pet_id}`;return res.status(409).json({error:'Esse canteiro já tem planta'})}}
  else if(action==='horta_water'){if(!okSlot)return res.status(400).json({error:'Canteiro inválido'});const [r]=(await load()).filter(x=>x.slot===slot);if(!r)return res.status(404).json({error:'Canteiro vazio'});
   await sql`UPDATE garden_plots SET grown_ms=${r.grown_ms},last_tick=${r.last_tick},water_until=now()+interval '24 hours' WHERE owner_id=${me.id} AND slot=${slot}`}
  else if(action==='horta_harvest'){if(!okSlot)return res.status(400).json({error:'Canteiro inválido'});const [r]=(await load()).filter(x=>x.slot===slot);if(!r)return res.status(404).json({error:'Canteiro vazio'});
   if(r.grown_ms<CROPS[r.crop].need)return res.status(409).json({error:'Ainda não está pronto'});
   const del=await sql`DELETE FROM garden_plots WHERE owner_id=${me.id} AND slot=${slot} RETURNING crop`;if(!del.length)return res.status(409).json({error:'Já colhido'});
   await sql`UPDATE pets SET coins=coins+${CROPS[r.crop].coins} WHERE id=${me.pet_id}`;}
  const plots=(await load()).map(view),[{coins}]=await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
  return res.json({plots,coins,crops:CROPS});
 }
 // Passeio (parque ou praia): coisinhas coletadas vão para a coleção (álbum, prefixo col_). Moedas: 1 passeio a cada 3 horas.
 if(action==='walk_start'){
  await sql`CREATE TABLE IF NOT EXISTS walks (id bigserial PRIMARY KEY,owner_id uuid NOT NULL REFERENCES players(id),place text NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,reward integer NOT NULL DEFAULT 0)`;
  const place=WALK[b.place]?b.place:'parque';
  await sql`DELETE FROM walks WHERE owner_id=${me.id} AND finished_at IS NULL AND started_at<now()-interval '10 minutes'`;
  const [row]=await sql`INSERT INTO walks(owner_id,place) VALUES(${me.id},${place}) RETURNING id`;return res.json({walkId:String(row.id)});
 }
 if(action==='walk_finish'){
  const id=Number(b.walkId),found=Array.isArray(b.found)?b.found:[];
  if(!Number.isSafeInteger(id))return res.status(400).json({error:'Passeio inválido'});
  const [w]=await sql`SELECT id,place,extract(epoch FROM now()-started_at)::float AS secs FROM walks WHERE id=${id} AND owner_id=${me.id} AND finished_at IS NULL`;
  if(!w)return res.status(409).json({error:'Passeio já encerrado'});
  // Voltar mais cedo vale para a coleção (sem moedas), com no máximo 1 item a cada ~2,5 s de passeio.
  const early=w.secs<50;
  if((early&&found.length>Math.floor(w.secs/2.5)+1)||found.length>24||found.some(f=>!WALK[w.place].includes(f))){await sql`UPDATE walks SET finished_at=now() WHERE id=${id}`;return res.status(400).json({error:'Passeio inválido'})}
  await sql`CREATE TABLE IF NOT EXISTS album (owner_id uuid NOT NULL REFERENCES players(id),entry text NOT NULL,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(owner_id,entry))`;
  const fresh=[];for(const f of [...new Set(found)])if((await sql`INSERT INTO album(owner_id,entry) VALUES(${me.id},${'col_'+f}) ON CONFLICT DO NOTHING RETURNING entry`).length)fresh.push(f);
  const [{recent}]=await sql`SELECT count(*)::int AS recent FROM walks WHERE owner_id=${me.id} AND reward>0 AND finished_at>now()-interval '3 hours'`;
  const reward=recent||early?0:Math.min(15,5+2*fresh.length+Math.min(3,found.length));
  await sql`UPDATE walks SET finished_at=now(),reward=${reward} WHERE id=${id}`;
  const [{coins}]=reward?await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id} RETURNING coins`:await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
  return res.json({reward,coins,fresh});
 }
 // Recordes da Chuva de petiscos entre amigos (você + amigos aceitos com bichinho vivo).
 if(action==='mg_rank'){
  await sql`CREATE TABLE IF NOT EXISTS minigame_plays (id bigserial PRIMARY KEY,owner_id uuid NOT NULL REFERENCES players(id),day date NOT NULL,started_at timestamptz NOT NULL DEFAULT now(),finished_at timestamptz,score integer,reward integer NOT NULL DEFAULT 0)`;
  await sql`ALTER TABLE minigame_plays ADD COLUMN IF NOT EXISTS game text NOT NULL DEFAULT 'chuva'`;const game=GAMES[b.game]?b.game:'chuva';
  const rows=await sql`WITH f AS (SELECT CASE WHEN requester=${me.id} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me.id} IN (requester,recipient) UNION SELECT ${me.id}::uuid)
   SELECT a.id=${me.id} AS me,coalesce(to_jsonb(a)->>'nickname',split_part(a.display_name,' ',1),'Amigo') AS nick,p.name AS pet,p.species,max(m.score)::int AS best
   FROM f JOIN players a ON a.id=f.id JOIN pets p ON p.owner_id=a.id AND p.died_at IS NULL JOIN minigame_plays m ON m.owner_id=a.id AND m.score IS NOT NULL AND m.game=${game}
   GROUP BY a.id,p.name,p.species ORDER BY best DESC LIMIT 10`;
  return res.json({rank:rows});
 }
 if(action==='mg_finish'){
  const id=Number(b.playId),score=Math.round(Number(b.score));
  if(!Number.isSafeInteger(id)||!Number.isFinite(score)||score<0)return res.status(400).json({error:'Partida inválida'});
  await sql`ALTER TABLE minigame_plays ADD COLUMN IF NOT EXISTS game text NOT NULL DEFAULT 'chuva'`;
  const [play]=await sql`SELECT id,game,extract(epoch FROM now()-started_at)::float AS secs FROM minigame_plays WHERE id=${id} AND owner_id=${me.id} AND finished_at IS NULL`;
  if(!play)return res.status(409).json({error:'Partida já encerrada'});
  const G=GAMES[play.game]||GAMES.chuva;
  if(play.secs<G.secs||score>G.max){await sql`UPDATE minigame_plays SET finished_at=now(),score=NULL,reward=0 WHERE id=${id}`;return res.status(400).json({error:'Partida inválida'})}
  const [{n}]=await sql`SELECT count(*)::int AS n FROM minigame_plays WHERE owner_id=${me.id} AND day=${per.day}::date AND reward>0 AND game=${play.game}`;
  const reward=n<MG_DAILY?Math.min(12,Math.floor(score*G.per)):0;
  await sql`UPDATE minigame_plays SET finished_at=now(),score=${score},reward=${reward} WHERE id=${id}`;
  let coins;if(reward)[{coins}]=await sql`UPDATE pets SET coins=coins+${reward} WHERE id=${me.pet_id} RETURNING coins`;else[{coins}]=await sql`SELECT coins FROM pets WHERE id=${me.pet_id}`;
  const [{prev}]=await sql`SELECT coalesce(max(score),0)::int AS prev FROM minigame_plays WHERE owner_id=${me.id} AND id<>${id} AND game=${play.game}`;
  const [{best}]=await sql`SELECT coalesce(max(score),0)::int AS best FROM minigame_plays WHERE owner_id=${me.id} AND game=${play.game}`;
  // Passou o recorde de algum amigo? Avisa quem foi ultrapassado agora (não quem já estava atrás).
  if(score>prev&&play.game==='chuva'){try{const beaten=await sql`WITH f AS (SELECT CASE WHEN requester=${me.id} THEN recipient ELSE requester END AS id FROM friendships WHERE status='accepted' AND ${me.id} IN (requester,recipient))
    SELECT f.id,max(m.score) AS b FROM f JOIN minigame_plays m ON m.owner_id=f.id AND m.score IS NOT NULL GROUP BY f.id HAVING max(m.score)>=${prev} AND max(m.score)<${score} LIMIT 20`;
   if(beaten.length){const [n]=await sql`SELECT coalesce(to_jsonb(a)->>'nickname','Um amigo') AS nick FROM players a WHERE a.id=${me.id}`;
    for(const f of beaten)await notifyFriend(sql,f.id,`🏆 ${n.nick} passou seu recorde!`,`Fez ${score} pontos na Chuva de petiscos. Você tinha ${f.b}. Bora recuperar?`,'recorde')}}catch{}}
  return res.json({reward,coins,best,rewardsLeft:Math.max(0,MG_DAILY-n-(reward?1:0))});
 }
 if(typeof action==='string'&&action.startsWith('kart_'))return kart(sql,me,per,b,res);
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
