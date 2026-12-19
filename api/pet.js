import { neon } from '@neondatabase/serverless';
import { identify } from './_auth.js';
const colors={cat:['Laranja','Cinza','Preto','Creme'],dog:['Caramelo','Marrom','Preto','Branco','Preto e caramelo'],fox:['Ruiva','Ártica'],rabbit:['Bege','Branco','Marrom'],hamster:['Dourado','Cinza'],cockatiel:['Cinza','Lutino','Cara branca'],bat:['Grafite','Marrom','Preto']};
// Apelido: é o que os amigos veem (o nome completo da conta Google fica só com o próprio jogador).
const clean=v=>typeof v==='string'?v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,'').replace(/\s+/g,' ').trim():null;
let ready=false;
async function ensureNick(sql){if(ready)return;await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS nickname text`;ready=true}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido'});
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor ainda não configurado'});
 if(!req.headers.authorization)return res.status(401).json({error:'Entre com Google'});
 const identity=await identify(req,neon(process.env.DATABASE_URL));
 if(!identity)return res.status(401).json({error:'Sessão inválida'});
 try{
 const sql=neon(process.env.DATABASE_URL);await ensureNick(sql);
 const [player]=await sql`INSERT INTO players(google_subject,display_name) VALUES(${identity.sub},${identity.name||'Jogador'}) ON CONFLICT(google_subject) DO UPDATE SET display_name=COALESCE(${identity.name},players.display_name) RETURNING id,display_name,friend_code,nickname`;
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
