import { neon } from '@neondatabase/serverless';
import { OAuth2Client } from 'google-auth-library';
const colors={cat:['Laranja','Cinza','Preto','Creme'],dog:['Caramelo','Marrom','Preto','Branco','Preto e caramelo'],fox:['Ruiva','Ártica'],rabbit:['Bege','Branco','Marrom'],hamster:['Dourado','Cinza'],cockatiel:['Cinza','Lutino','Cara branca'],bat:['Grafite','Marrom','Preto']};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Método inválido'});
 if(!process.env.DATABASE_URL||!process.env.GOOGLE_CLIENT_ID)return res.status(503).json({error:'Servidor ainda não configurado'});
 const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return res.status(401).json({error:'Entre com Google'});
 let identity;
 try{identity=(await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({idToken:token,audience:process.env.GOOGLE_CLIENT_ID})).getPayload();if(!identity?.sub)throw Error('Invalid identity')}catch{return res.status(401).json({error:'Sessão inválida'})}
 try{
 const sql=neon(process.env.DATABASE_URL);
 const [player]=await sql`INSERT INTO players(google_subject,display_name) VALUES(${identity.sub},${identity.name||'Jogador'}) ON CONFLICT(google_subject) DO UPDATE SET display_name=EXCLUDED.display_name RETURNING id,display_name,friend_code`;
 if(req.method==='POST'){
 const {name,species,color}=req.body||{};
 if(typeof name!=='string'||name.trim().length<1||name.trim().length>24||!Object.hasOwn(colors,species)||!colors[species].includes(color))return res.status(400).json({error:'Adoção inválida'});
 const rows=await sql`INSERT INTO pets(owner_id,name,species,color) VALUES(${player.id},${name.trim()},${species},${color}) ON CONFLICT(owner_id) WHERE died_at IS NULL DO NOTHING RETURNING *`;
 if(!rows.length)return res.status(409).json({error:'Você já possui um bichinho'});
 return res.status(201).json({player,pet:rows[0]});
 }
 const [pet]=await sql`SELECT * FROM pets WHERE owner_id=${player.id} AND died_at IS NULL`;
 return res.status(200).json({player,pet:pet||null});
 }catch{return res.status(500).json({error:'Não foi possível acessar o jogo'})}
}
