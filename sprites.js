// Canvas renderer: local coordinates, ground at y=44. No network dependencies.
export function drawPet(c,{species='cat',fur='#e6b37a',light='#f8d69d',stripe='#b57c52',age=0,x=160,y=400,dir=1,pose='sit',elapsed=0,distance=0,jump=0,blanket=false}={}){
const ink='#674939',cream='#fff0d4',baby=age===0,t=elapsed;
const poly=(a,f,s=ink)=>{c.beginPath();a.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=f;c.fill();if(s){c.strokeStyle=s;c.lineWidth=2.5;c.stroke()}};
const rect=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)};
const oval=(x,y,a,b,f)=>{c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fillStyle=f;c.fill()};
const limb=(x,y,ex,ey,px,py)=>{c.lineJoin='round';c.lineCap='round';for(const [w,f] of [[11,ink],[7,fur]]){c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.lineTo(px,py);c.lineWidth=w;c.strokeStyle=f;c.stroke()}};
const paw=(x,y,r=0)=>{c.save();c.translate(x,y);c.rotate(r);poly([[-5,-4],[4,-4],[7,1],[5,5],[-5,5],[-7,1]],cream);rect(-2,1,1,3,stripe);c.restore()};
const eye=(x,y,closed)=>{rect(x,y,12,closed?3:15,'#49382e');if(!closed){rect(x+2,y+2,5,5,'#fff5dc');rect(x+8,y+10,2,2,'#c49b72')}};
const walk=pose==='walk'||pose==='run',run=pose==='run',cold=pose==='cold',sick=pose==='sick',nap=pose==='nap',groom=pose==='groom',happy=['purr','love','knead'].includes(pose),crouch=pose==='crouch',air=pose==='jump',reach=pose==='reach',closed=nap||happy||cold||t%3900<140;
c.save();c.globalAlpha=.24;oval(x,y+44,Math.max(18,35-jump*.18),5,'#403a32');c.restore();c.save();c.translate(x+(cold?Math.sin(t/32)*1.8:0),y-jump);let size=[.76,.89,1][age]||1;c.scale(dir*size,size);
if(species==='cat'){
c.translate(0,44/size-23*1.22);c.scale(1.22,1.22);
const o='#75482f',coat=fur==='#e6b37a'?'#efa95f':fur,hi=fur==='#e6b37a'?'#ffc77d':fur,mark=fur==='#e6b37a'?'#b77a4c':'#80706b',phase=distance/(run?3.8:5.5),step=walk?Math.sin(phase)*5:0,breath=Math.sin(t/420)*0.65;
const resting=nap||pose==='lie'||pose==='roll',stretch=pose==='stretch',sit=pose==='sit',low=resting?12:0;
c.save();c.translate(-25,5);c.rotate(Math.sin(t/(happy?125:walk?180:650))*(happy?.24:.12));poly([[0,0],[-12,-8],[-14,-29],[-8,-29],[-7,-12],[3,-6]],coat,o);c.restore();
poly(resting?[[-33,8],[-25,1],[15,1],[29,9],[29,20],[-31,20]]:stretch?[[-35,0],[-23,-10],[14,4],[34,13],[34,20],[-32,20]]:sit?[[-27,-9],[-17,-17],[8,-12],[22,0],[25,20],[-26,20],[-30,12]]:[[-27,-5],[-19,-13],[13,-13],[25,-3],[25,20],[-26,20],[-30,12]],coat,o);rect(-20,-3+low,22,3,hi);
rect(-23,14,44,4,mark);rect(-17,-10,4,9,mark);
const gu=(t%2400)/2400,raise=groom?Math.min(1,gu*7,(1-gu)*7):0,wipe=groom&&gu>.52&&gu<.85?Math.sin((gu-.52)/.33*Math.PI):0;for(let i=0;i<4;i++){if(groom&&i===3)continue;let a=-23+(i%2)*35+(i<2?5:0),q=phase+(i%2)*Math.PI+(i<2?Math.PI:0),dx=walk?Math.sin(q)*(run?8:5):0,lift=walk?Math.max(0,Math.cos(q))*(run?7:4):0;if(air){let u=Math.min(1,jump/48);dx=(i%2?1:-1)*(5+u*7);lift=3+u*9}if(crouch){lift=0;dx=i%2?4:-4}if(resting){dx=i%2?-4:4;lift=0}if(stretch)dx=i%2?10:-4;poly([[a+dx*.35,10],[a+8+dx*.35,10],[a+7+dx,23-lift],[a-3+dx,23-lift]],i<2?hi:cream,o)}
if(blanket)poly([[-28,-9],[4,-9],[8,13],[-28,13]],'#8eaccb');
c.save();c.translate(13,-15+(groom?4+raise*7-wipe*5+Math.sin(t/120)*raise:crouch?15+Math.sin(t/135)*2:resting?20:stretch?17:walk?Math.sin(phase*2)*1.5:breath));c.scale(age===0?1.08:age===1?1.03:1,age===0?1.08:1);c.rotate(groom?-.13*raise+.18*wipe:pose==='roll'?Math.sin(t/300)*.35:crouch?.18:happy?Math.sin(t/240)*.045:walk?Math.sin(phase)*.025:0);
poly([[-24,-9],[-24,-32],[-8,-21],[8,-21],[24,-32],[24,-9],[29,0],[29,15],[20,23],[-20,23],[-29,15],[-29,0]],coat,o);
poly([[-21,-26],[-12,-20],[-21,-13]],'#e99c99',null);poly([[21,-26],[12,-20],[21,-13]],'#e99c99',null);
poly([[-21,-12],[-10,-20],[10,-20],[21,-12],[25,0],[25,13],[18,19],[-18,19],[-25,13],[-25,0]],hi,null);
for(let i=-1;i<=1;i++)rect(i*8-2,-20,4,9,mark);
for(let a of [-17,7]){if(closed||resting||(groom&&raise>.8)){rect(a,2,10,2,o);rect(a+2,0,6,2,o)}else{rect(a,-8,11,15,'#392e2e');rect(a+1,-6,9,10,'#51413b');rect(a+2,-6,4,5,'#fff9eb');rect(a+7,2,2,3,'#d8b58c');if(sick||pose==='sad')rect(a,-8,11,4,hi)}}
poly([[-14,9],[-8,4],[8,4],[14,9],[12,17],[6,20],[-6,20],[-12,17]],cream,null);rect(-24,8,7,4,'#e99a9d');rect(17,8,7,4,'#e99a9d');poly([[-4,8],[4,8],[0,12]],'#c57979',null);
c.strokeStyle=o;c.lineWidth=1.5;c.beginPath();c.moveTo(-7,cold||sick?16:13);c.lineTo(-4,cold||sick?13:16);c.lineTo(0,12);c.lineTo(4,cold||sick?13:16);c.lineTo(7,cold||sick?16:13);c.stroke();if(groom&&gu>.15&&gu<.48&&t%300<145){rect(-2,15,4,4,'#e99a9d');rect(-1,19,2,2,'#f2b3b0')}if(pose==='yawn'){oval(0,14,5,5,'#75482f');rect(-2,15,4,2,'#e99a9d')}c.restore();
if(groom){let px=17-4*raise+9*wipe,py=22-raise*8-wipe*17;limb(15,11,23,18-raise*3,px,py);paw(px,py,-wipe*.5)}else if(reach||pose==='scratch'){let w=Math.sin(Math.PI*Math.min(1,t/420));limb(13,5,22,14,25+8*w,20-20*w);paw(25+8*w,20-20*w)}if(happy){for(let i=0;i<3;i++){let u=(t/1100+i/3)%1,xx=8+i*12,yy=-43-u*18;c.globalAlpha=1-u;rect(xx-4,yy,3,3,'#e99a9d');rect(xx+1,yy,3,3,'#e99a9d');rect(xx-4,yy+3,8,3,'#e99a9d');rect(xx-2,yy+6,4,3,'#e99a9d')}c.globalAlpha=1}
c.restore();return;
}
if(species==='bird'||species==='bat'){
 const bat=species==='bat',flap=jump>3?Math.sin(t/65):0,w=[29,46,65][age]||65;
 if(bat){for(const side of [-1,1]){c.save();c.scale(side,1);c.rotate(flap*.55);poly([[0,0],[w*.6,-28],[w,-15],[w*.85,17],[w*.65,8],[w*.42,24],[0,15]],stripe);c.restore()}}
 oval(0,14,22,26,fur);
 if(!bat){poly([[-12,22],[-30,48],[-21,53],[-2,29]],stripe);c.save();c.rotate(flap*.8);poly([[-12,0],[-33,12],[-24,30],[-6,19]],stripe);c.restore()}
 c.save();c.translate(8,-13);let hs=baby?(bat?1.017:1.062):1;c.scale(hs,hs);
 if(bat){poly([[-23,-7],[-28,-39],[-9,-24],[9,-24],[28,-39],[23,-7]],fur);poly([[-23,-31],[-13,-23],[-21,-15]],light,null);poly([[23,-31],[13,-23],[21,-15]],light,null)}
 else poly([[-7,-16],[0,-44],[9,-33],[15,-17]],light);
 poly([[-23,-15],[-12,-25],[13,-25],[24,-12],[25,10],[12,20],[-14,20],[-25,8]],bat?fur:light);
 eye(-16,-10,closed);eye(5,-10,closed);
 if(bat){rect(-4,5,8,4,'#49382e');poly([[-8,9],[-3,9],[-5,15]],cream,null);poly([[3,9],[8,9],[5,15]],cream,null)}else{oval(-15,8,7,6,'#e99c53');oval(15,8,7,6,'#e99c53');poly([[-5,3],[7,3],[1,12]],'#bd9862')}
 c.restore();if(jump<3){rect(-12,36,5,8,ink);rect(8,36,5,8,ink)}c.restore();return;
}
let hip=nap?13:crouch?9:sick?12:0;let body=[.84,.93,1][age]||1;
c.save();c.translate(0,hip);c.scale(body,1);
if(species==='fox'){poly([[-26,4],[-49,-5],[-67,-31],[-49,-34],[-25,-18],[-16,-3]],fur);poly([[-67,-31],[-49,-34],[-43,-24],[-55,-17]],cream,null)}
else if(species==='rabbit'||species==='hamster')oval(-33,5,10,10,cream);
else{c.save();c.translate(-28,0);c.rotate(Math.sin(t/180)*(species==='dog'?.25:.08));poly([[0,8],[-16,4],[-22,-10],[-22,-28],[-14,-28],[-14,-9],[2,-2]],fur);c.restore()}
const foot=(phase,len,stance,lift)=>phase<stance?[len*stance/2-len*phase,0]:[-len*stance/2+len*stance*(phase-stance)/(1-stance),Math.sin(Math.PI*(phase-stance)/(1-stance))*lift];
for(const [px,off] of [[-24,.5],[19,.75],[-24,0],[19,.25]]){let len=run?37:28,ph=(distance/len+off)%1,[dx,dy]=walk?foot(ph,len,run?.46:.68,run?10:7):[0,0];if(air){dx=px>0?22:-15;dy=px>0?12:4}if(nap)dy=9;limb(px,14,px+dx*.5,28-dy*.5,px+dx,38-dy);paw(px+dx,39-dy)}
poly([[-35,0],[-23,-15],[17,-15],[32,0],[30,34],[-30,34],[-36,14]],fur);
if(species==='cat')for(let i=0;i<3;i++)rect(-23+i*9,-12,4,12,stripe);
if(blanket)poly([[-34,-5],[8,-5],[12,23],[-30,23]],'#8eaccb');
c.restore();c.save();c.translate(species==='hamster'?8:27,(-14)+(nap?22:groom?11:crouch?15:sick?17:0)+Math.sin(t/650)*1.2);c.scale(baby?1.017:age===1?1.04:1,baby?1.017:age===1?1.04:1);c.rotate(Math.sin(t/1100)*.035);
if(species==='rabbit'){for(const s of [-1,1]){poly([[s*8,-20],[s*12,-65],[s*25,-65],[s*27,-20]],fur);rect(s===1?17:-23,-56,6,28,'#e69c9b')}}
else if(species==='dog'){poly([[-25,-20],[-42,-36],[-47,-25],[-39,0],[-27,-3]],stripe);poly([[25,-20],[42,-36],[47,-25],[39,0],[27,-3]],stripe)}
else if(species==='hamster'){oval(-26,-24,12,12,fur);oval(26,-24,12,12,fur);oval(-26,-24,7,7,light);oval(26,-24,7,7,light)}
else{poly([[-30,-12],[-30,-47],[-9,-32],[9,-32],[30,-47],[30,-12]],fur);poly([[-26,-39],[-14,-30],[-26,-24]],'#d78f92',null);poly([[26,-39],[14,-30],[26,-24]],'#d78f92',null)}
if(species==='fox'){poly([[-34,-19],[-21,-33],[21,-33],[34,-19],[27,3],[0,27],[-27,3]],fur);poly([[-29,-2],[-13,0],[0,19],[13,0],[29,-2],[0,25]],cream,null)}
else poly([[-31,-21],[-20,-33],[20,-33],[31,-21],[34,1],[25,15],[-25,15],[-34,1]],fur);
if(species==='cat'){for(let i=-1;i<=1;i++)rect(i*9-2,-32,4,10,stripe);poly([[-30,-20],[-20,-29],[20,-29],[30,-20],[30,-16],[-30,-16]],light,null);for(let i=-1;i<=1;i++)rect(i*9-2,-29,4,10,stripe);}
eye(-21,-19,closed);eye(9,-19,closed);
if(species!=='fox')poly([[-20,3],[-12,-3],[12,-3],[20,3],[13,12],[-13,12]],cream,null);
let ny=species==='fox'?13:0;poly([[-4,ny],[4,ny],[0,ny+4]],species==='dog'?ink:'#b77b7b',null);
c.strokeStyle=ink;c.lineWidth=1.5;c.beginPath();if(cold||sick){c.moveTo(-7,ny+10);c.lineTo(0,ny+6);c.lineTo(7,ny+10)}else{c.moveTo(-8,ny+5);c.lineTo(-4,ny+8);c.lineTo(0,ny+4);c.lineTo(4,ny+8);c.lineTo(8,ny+5)}c.stroke();rect(-28,1,8,4,'#e69c9b');rect(20,1,8,4,'#e69c9b');if(sick)rect(19,-2,3,8,'#a7d7e9');c.restore();
if(groom){let q=t%5600,w=q>2750&&q<4600?Math.sin(Math.PI*(q-2750)/1850):0,px=27-15*w,py=24-18*w;if(q<400){px=20+7*q/400;py=38-14*q/400}if(q>4600){let u=Math.min(1,(q-4600)/500);px=27-7*u;py=24+14*u}limb(18,27,12,34,px,py);paw(px,py,-.65-.3*w)}
if(reach){let ext=Math.sin(Math.PI*Math.min(1,t/420));limb(20,25,25+ext*10,36-ext*5,20+ext*35,38-ext*3);paw(20+ext*35,38-ext*3)}
c.restore();
}
