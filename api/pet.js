import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
const colors={cat:['Laranja','Cinza','Preto','Creme'],dog:['Caramelo','Marrom','Preto','Branco','Preto e caramelo'],fox:['Ruiva','Ártica'],rabbit:['Bege','Branco','Marrom'],hamster:['Dourado','Cinza'],cockatiel:['Cinza','Lutino','Cara branca'],bat:['Grafite','Marrom','Preto']};
// Apelido: é o que os amigos veem (o nome completo da conta Google fica só com o próprio jogador).
const clean=v=>typeof v==='string'?v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,'').replace(/\s+/g,' ').trim():null;
let ready=false;
async function ensureNick(sql){if(ready)return;await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS nickname text`;await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS house_layout jsonb`;ready=true}
// Casa decorada: posição (centro) de cada móvel, dentro dos limites do chão.
const LIMITS={bush:[28,292,300,450],rocks:[20,300,304,456],feeder:[12,308,312,456],pond:[30,294,306,450],lantern:[12,308,320,458],flowers:[32,288,304,458],bed:[46,274,298,448],bowls:[36,284,294,448],box:[24,296,312,456],rug:[66,254,300,452],carpet:[100,220,320,446],plant:[18,302,296,456],drawer:[32,288,290,456],tree:[20,300,296,456]};
const ROOM={wall:['parede_listras','parede_flores','parede_ceu','parede_rosa','parede_azul','parede_menta','parede_lilas','parede_amarela','parede_tijolo','parede_madeira','parede_estrelas','parede_preta'],floor:['piso_escuro','piso_xadrez','piso_carpete','piso_claro','piso_marmore','piso_cimento','piso_rosa','piso_azul','piso_preto'],curtain:['cortina_azul','cortina_verde','cortina_amarela','cortina_lilas','cortina_rosa','cortina_branca','cortina_preta','cortina_bolinhas']};
const cleanLayout=L=>{if(!L||typeof L!=='object'||Array.isArray(L))return null;if(Object.keys(L).some(k=>!LIMITS[k]&&!ROOM[k]))return null;const out={};for(const k of Object.keys(ROOM))if(L[k]!=null){if(!ROOM[k].includes(L[k]))return null;out[k]=L[k]}for(const [k,[x0,x1,y0,y1]] of Object.entries(LIMITS)){const v=L[k];if(v===undefined)continue;if(!v||!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.x<x0||v.x>x1||v.y<y0||v.y>y1)return null;out[k]={x:Math.round(v.x),y:Math.round(v.y)}}return Object.keys(out).length?out:null};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido'});
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor ainda não configurado'});
 if(!req.headers.authorization)return res.status(401).json({error:'Entre com Google'});
 const identity=await identify(req,neon(process.env.DATABASE_URL));
 if(!identity)return res.status(401).json({error:'Sessão inválida'});
 try{
 const sql=neon(process.env.DATABASE_URL);await ensureNick(sql);
 const [player]=await sql`INSERT INTO players(google_subject,display_name) VALUES(${identity.sub},${identity.name||'Jogador'}) ON CONFLICT(google_subject) DO UPDATE SET display_name=COALESCE(${identity.name},players.display_name) RETURNING id,display_name,friend_code,nickname,house_layout`;
 if(req.method==='POST'&&req.body&&'layout' in req.body&&!('species' in req.body)){
  const L=req.body.layout===null?null:cleanLayout(req.body.layout);
  if(req.body.layout!==null&&!L)return res.status(400).json({error:'Arrumação inválida'});
  // papel de parede e piso: só os que a pessoa comprou
  for(const k of Object.keys(ROOM))if(L?.[k]){const own=await sql`SELECT 1 FROM inventory WHERE owner_id=${player.id} AND item=${L[k]} AND qty>0`.catch(()=>[]);if(!own.length)return res.status(403).json({error:'Você ainda não tem esse item'})}
  await sql`UPDATE players SET house_layout=${L?JSON.stringify(L):null}::jsonb WHERE id=${player.id}`;
  return res.json({ok:true,layout:L});
 }
 if(req.method==='POST'&&req.body&&'nickname' in req.body&&!('species' in req.body)){
  const nick=clean(req.body.nickname);
  if(!nick||[...nick].length<2||[...nick].length>16)return res.status(400).json({error:'O apelido precisa ter de 2 a 16 caracteres'});
  const [u]=await sql`UPDATE players SET nickname=${nick} WHERE id=${player.id} RETURNING id,display_name,friend_code,nickname`;
  return res.json({player:u});
 }
 if(req.method==='POST'){
 const {species,color}=req.body||{};
 // Nome: sem caracteres invisíveis/de controle (que podem embaralhar o texto na tela dos amigos), espaços normalizados.
 const name=typeof req.body?.name==='string'?req.body.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,'').replace(/\s+/g,' '):null;
 if(typeof name!=='string'||name.trim().length<1||name.trim().length>24||!Object.hasOwn(colors,species)||!colors[species].includes(color))return res.status(400).json({error:'Adoção inválida'});
 const rows=await sql`INSERT INTO pets(owner_id,name,species,color) VALUES(${player.id},${name.trim()},${species},${color}) ON CONFLICT(owner_id) WHERE died_at IS NULL DO NOTHING RETURNING *`;
 if(!rows.length)return res.status(409).json({error:'Você já possui um bichinho'});
 return res.status(201).json({player,pet:rows[0]});
 }
 const [pet]=await sql`SELECT * FROM pets WHERE owner_id=${player.id} AND died_at IS NULL`;
 return res.status(200).json({player,pet:pet||null});
 }catch{return res.status(500).json({error:'Não foi possível acessar o jogo'})}
}
