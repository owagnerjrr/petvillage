export const WHITEFACE='#a8aab3';
// Canvas renderer: local coordinates, ground at y=44. No network dependencies.
function drawPetInner(c,{species='cat',fur='#e6b37a',light='#f8d69d',stripe='#b57c52',age=0,x=160,y=400,dir=1,pose='sit',elapsed=0,distance=0,jump=0,blanket=false,facing='side',mood='neutral',stuffed=0,ease=1,acc=null,thirsty=false}={}){
// Calopsita cara-branca: corpo cinza, cara e crista brancas, sem as bochechas laranja.
const whiteface=species==='bird'&&fur===WHITEFACE;if(whiteface)light='#f8f6ef';
const ink='#674939',cream='#fff0d4',baby=age===0,t=elapsed;
const poly=(a,f,s=ink)=>{c.beginPath();a.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=f;c.fill();if(s){c.strokeStyle=s;c.lineWidth=2.5;c.stroke()}};
const rect=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)};
const oval=(x,y,a,b,f)=>{c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fillStyle=f;c.fill()};
const limb=(x,y,ex,ey,px,py)=>{c.lineJoin='round';c.lineCap='round';for(const [w,f] of [[11,ink],[7,fur]]){c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.lineTo(px,py);c.lineWidth=w;c.strokeStyle=f;c.stroke()}};
const paw=(x,y,r=0,pf=cream)=>{c.save();c.translate(x,y);c.rotate(r);poly([[-5,-4],[4,-4],[7,1],[5,5],[-5,5],[-7,1]],pf);rect(-2,1,1,3,stripe);c.restore()};
const eye=(x0,y0,closed,lid)=>{if(closed){rect(x0,y0,12,3,'#49382e');return}const [x,y,w,h]=eyeBox(x0,y0,12,15);rect(x,y,w,h,'#49382e');rect(x+2,y+2,w*.42,h*.33,'#fff5dc');rect(x+w-4,y+h-6,2,2,'#fff5dc');eyeExtras(rect,x,y,w,h);if(lid)rect(x-1,y+h-4,w+2,5,lid)};
const walk=pose==='walk'||pose==='run',run=pose==='run',cold=pose==='cold',sick=pose==='sick',nap=pose==='nap',groom=pose==='groom',happy=['purr','love','knead'].includes(pose),crouch=pose==='crouch',air=pose==='jump',reach=pose==='reach',hang=pose==='hang',closed=nap||hang||happy||cold||t%(BLINK[species]||3900)<140;
c.save();c.globalAlpha=.24;oval(x,y+44,Math.max(18,35-jump*.18),5,'#403a32');c.restore();c.save();c.translate(x+(cold?Math.sin(t/32)*1.8:0),y-jump);let size=([.76,.89,1][age]||1)*(species==='hamster'?.72:1);c.scale(dir*size,size);if(baby&&walk)c.rotate(Math.sin(distance/4)*.045);
if(species==='hamster'){drawHamster(c,{fur,age,pose,t,distance,facing:pose==='stand'?'front':facing,closed,size,mood,stuffed,ease,jump,blanket,sick,cold,acc,thirsty});c.restore();return}
if(pose==='stand'&&species!=='cat'&&species!=='bird'&&species!=='bat')facing='front';
if(facing!=='side'&&(FACING_POSES.has(pose)||pose==='stand'||(pose==='crouch'&&facing==='back'))&&!(facing==='front'&&(species==='bird'||species==='bat'))){drawFacing(c,{species,fur,light,stripe,age,pose,t,distance,facing,blanket,closed,size,mood,stuffed,ease,acc,thirsty});c.restore();return}
if(species==='cat'){
c.translate(0,44/size-23*1.22-(pose==='walk'||pose==='run'?Math.abs(Math.sin(distance/(pose==='run'?7:5.5)))*(pose==='run'?2.4:1.4):0));c.scale(1.22,1.22);
const o='#75482f',coat=fur==='#e6b37a'?'#efa95f':fur,hi=fur==='#e6b37a'?'#ffc77d':fur,mark=fur==='#e6b37a'?'#b77a4c':'#80706b',phase=distance/(run?7:5.5),step=walk?Math.sin(phase)*5:0,breath=Math.sin(t/420)*0.65;
const lw=nap||pose==='lie'||pose==='roll'?Math.max(0,Math.min(1,ease)):0,resting=lw>.5,stretch=pose==='stretch',sit=pose==='sit',low=12*lw;
const mix=(A,B,u)=>A.map((p,k)=>[p[0]+(B[k][0]-p[0])*u,p[1]+(B[k][1]-p[1])*u]);
const droop=sick||cold||mood==='sad';c.save();c.translate(-25,5);c.rotate(-1.45*lw+(droop?-1.05*(1-lw):0)+Math.sin(t/(crouch?70:happy?125:walk?180:mood==='happy'?380:650))*(crouch?.3:happy?.24:droop?.05:.12));poly([[0,0],[-12,-8],[-14,-29],[-8,-29],[-7,-12],[3,-6]],coat,o);c.restore();
const CB=lw>0?mix([[-27,-9],[-17,-17],[8,-12],[22,0],[25,20],[-26,20],[-30,12]],[[-33,8],[-25,1],[15,1],[29,9],[29,20],[-31,20],[-32,14]],lw):stretch?[[-35,0],[-23,-10],[14,4],[34,13],[34,20],[-32,20]]:sit?[[-27,-9],[-17,-17],[8,-12],[22,0],[25,20],[-26,20],[-30,12]]:[[-27,-5],[-19,-13],[13,-13],[25,-3],[25,20],[-26,20],[-30,12]];poly(CB,coat,o);rect(-20,-3+low,22,3,hi);
rect(-23,14,44,4,mark);rect(-17,-10,4,9,mark);if(age===2&&!resting){poly([[14,-6],[22,-2],[19,4],[24,8],[16,10]],hi,null)}if(age===0)rect(-20,-3+low,16,3,cream);{const O=outfitOf(acc);if(O)COAT(c,polyPath(CB),-36,-20,36,22,O,false)}
const gu=(t%2400)/2400,flank=groom&&Math.floor(t/2400)%3===2,fk=flank?Math.min(1,Math.sin(Math.PI*gu)*2.2):0,raise=groom&&!flank?Math.min(1,gu*7,(1-gu)*7):0,wipe=groom&&!flank&&gu>.52&&gu<.85?Math.sin((gu-.52)/.33*Math.PI):0;for(let i=0;i<4;i++){if(((groom&&!flank)||reach)&&i===3)continue;let a=-23+(i%2)*35+(i<2?5:0),q=phase+(i%2)*Math.PI+(i<2?Math.PI:0),dx=walk?Math.sin(q)*(run?11:8):0,lift=walk?Math.max(0,Math.cos(q))*(run?9:6):0;if(air){let u=Math.min(1,jump/48);dx=(i%2?1:-1)*(5+u*7);lift=3+u*9}if(crouch){lift=0;dx=i%2?4:-4}if(lw>0){dx+=((i%2?-4:4)-dx)*lw;lift*=1-lw}if(stretch)dx=i%2?10:-4;poly([[a+dx*.35,10],[a+8+dx*.35,10],[a+7+dx,23-lift],[a-3+dx,23-lift]],i<2?hi:cream,o)}
if(blanket)quilt(c,[[-29,-10],[6,-10],[9,14],[-30,14]]);
c.save();c.translate(13-27*fk,-15+(flank?4+15*fk+Math.sin(t/110)*fk:groom?4+raise*7-wipe*5+Math.sin(t/120)*raise:crouch?15+Math.sin(t/135)*2:lw>0?20*lw+breath*(1-lw):stretch?17:walk?Math.sin(phase*2)*1.5:breath));c.scale(age===0?1.2:age===1?1.08:1,age===0?1.2:age===1?1.08:1);c.rotate(flank?-.55*fk:groom?-.13*raise+.18*wipe:pose==='roll'?Math.sin(t/300)*.35:crouch?.18:happy?Math.sin(t/240)*.045:walk?Math.sin(phase)*.025:0);
poly([[-24,-9],[-24,-32],[-8,-21],[8,-21],[24,-32],[24,-9],[29,0],[29,15],[20,23],[-20,23],[-29,15],[-29,0]],coat,o);
poly([[-21,-26],[-12,-20],[-21,-13]],'#e99c99',null);poly([[21,-26],[12,-20],[21,-13]],'#e99c99',null);
poly([[-21,-12],[-10,-20],[10,-20],[21,-12],[25,0],[25,13],[18,19],[-18,19],[-25,13],[-25,0]],hi,null);
for(let i=-1;i<=1;i++)rect(i*8-2,-20,4,9,mark);
for(let a of [-17,7]){if(closed||resting||(groom&&raise>.8)||fk>.5){rect(a,2,10,2,o);rect(a+2,0,6,2,o)}else{rect(a,-8,11,15,'#392e2e');rect(a+1,-6,9,10,'#51413b');rect(a+2,-6,4,5,'#fff9eb');rect(a+7,1,2,2,'#fff9eb');if(sick||pose==='sad'||mood==='sad')rect(a,-8,11,4,hi);else if(mood==='happy')rect(a-1,4,13,4,hi)}}
poly([[-14,9],[-8,4],[8,4],[14,9],[12,17],[6,20],[-6,20],[-12,17]],cream,null);rect(-24,8,7,4,'#e99a9d');rect(17,8,7,4,'#e99a9d');poly([[-4,8],[4,8],[0,12]],'#c57979',null);
c.strokeStyle=o;c.lineWidth=1.5;c.beginPath();c.moveTo(-7,cold||sick?16:13);c.lineTo(-4,cold||sick?13:16);c.lineTo(0,12);c.lineTo(4,cold||sick?13:16);c.lineTo(7,cold||sick?16:13);c.stroke();if(mood==='happy'&&!cold&&!sick&&!closed){poly([[-3,15],[3,15],[2,19],[-2,19]],'#c57979',null);rect(-1,17,3,2,'#f2b3b0')}if((flank&&fk>.6&&t%300<160)||(groom&&!flank&&gu>.15&&gu<.48&&t%300<145)){rect(-2,15,4,4,'#e99a9d');rect(-1,19,2,2,'#f2b3b0')}if(pose==='yawn'){oval(0,14,5,5,'#75482f');rect(-2,15,4,2,'#e99a9d')}else if(thirsty&&!closed)THIRST(rect,0,15,t,1,[[-17,-8,11,15],[7,-8,11,15]],hi,27,-24);ACC(c,acc,0,-24,22,27);c.restore();
if(groom&&!flank){let px=16-3*raise+8*wipe,py=22-raise*12-wipe*14,ex=16+11*raise+2*wipe,ey=16+raise*1-wipe*3;limb(15,10,ex,ey,px,py);paw(px,py,-.25*raise-wipe*.5)}else if(reach){let [px,py]=reachPath(t,[16,21],[40,8],[35,14],[37,15]);armTo(limb,15,10,px,py);paw(px,py,py<12?-.4:.1)}else if(pose==='scratch'){let w=Math.sin(Math.PI*Math.min(1,t/420));limb(13,5,22,14,25+8*w,20-20*w);paw(25+8*w,20-20*w)}if(happy){for(let i=0;i<3;i++){let u=(t/1100+i/3)%1,xx=8+i*12,yy=-43-u*18;c.globalAlpha=1-u;rect(xx-4,yy,3,3,'#e99a9d');rect(xx+1,yy,3,3,'#e99a9d');rect(xx-4,yy+3,8,3,'#e99a9d');rect(xx-2,yy+6,4,3,'#e99a9d')}c.globalAlpha=1}
c.restore();return;
}
if(species==='bird'||species==='bat'){
 c.translate(0,44/size-44);
 const bat=species==='bat',flying=jump>3&&!hang&&pose==='jump',glide=!bat&&flying&&(t%1700)>1050,flap=flying?(glide?-.25:Math.sin(t/(bat?70:55))):0,stepP=distance/4.2,bob=!flying&&walk?Math.sin(stepP):0,w=[29,46,65][age]||65,wing=bat?shade(fur,-.35):shade(fur,-.22);
 if(hang){c.translate(0,44);c.scale(1,-1);c.translate(0,-44)}
 if(!flying&&!hang&&walk){c.translate(0,-Math.abs(Math.sin(stepP))*3.5);c.rotate(bob*.05)}
 const eating=crouch&&!flying&&!hang,peck=eating?Math.abs(Math.sin(t/(bat?260:150))):0;if(eating){c.save();c.translate(0,34);c.rotate(.3+peck*.06);c.translate(0,-34)}
 if(bat){
  if(flying)for(const side of [-1,1]){c.save();c.scale(side,1);c.rotate(flap*.6);poly([[2,0],[w*.6,-28],[w,-15],[w*.85,17],[w*.65,8],[w*.42,24],[2,15]],wing);for(const k of [.42,.65,.85])rect(w*k-1,-10,2,22,shade(wing,-.2));c.restore()}
 }else{
  c.save();c.translate(0,34);c.rotate(-bob*.18+(flying?.15:0));poly([[-6,0],[6,0],[4,26],[0,30],[-4,26]],wing);c.restore();
  if(flying)for(const side of [-1,1]){c.save();c.scale(side,1);c.translate(14,4);c.rotate(-.5+flap*.75);poly([[0,-4],[38,-14],[46,-6],[34,8],[0,14]],wing);rect(18,-6,14,4,'#f7f3e6');c.restore()}
 }
 oval(0,14,22,26,fur);ink&&(()=>{c.strokeStyle=ink;c.lineWidth=2.5;c.beginPath();c.ellipse(0,14,22,26,0,0,Math.PI*2);c.stroke()})();
 if(!bat)oval(2,20,13,16,shade(fur,.12));else if(age===2)poly([[-11,6],[11,6],[7,14],[3,11],[0,16],[-3,11],[-7,14]],shade(fur,.22),null);{const O=outfitOf(acc);if(O)COAT(c,ellPath(0,14,22,26),-24,0,24,42,O,true)}
 if(!flying){
  if(bat)for(const side of [-1,1]){const wk=[.82,1,1.22][age]||1;c.save();c.scale(side,1);c.translate(10,-6);c.scale(wk,wk);c.translate(-10,6);poly(hang?[[-2,-6],[24,-2],[26,26],[14,40],[-2,38]]:[[10,-6],[26,0],[28,24],[20,36],[12,30]],wing);rect(hang?8:16,4,2,22,shade(wing,-.2));if(age===2&&!hang){poly([[24,-2],[29,-7],[27,1]],cream,null);rect(19,10,2,16,shade(wing,-.2))}c.restore()}   // asas: filhote pequenas, adulto grandes com garrinha
  else for(const side of [-1,1]){c.save();c.scale(side,1);poly([[12,-4],[24,4],[26,24],[20,40],[13,30]],wing);rect(18,8,6,4,'#f7f3e6');rect(19,14,5,3,'#f7f3e6');c.restore()}
 }
 if(blanket&&!flying)quilt(c,[[-27,4],[27,4],[18,34],[-18,34]],true);
 c.save();c.translate(hang?0:8+(bat?0:Math.max(-1,bob)*3.5)+(eating?8:0),-13+(bat?0:Math.abs(bob)*1.2)+(eating?8+peck*8:0));let hs=baby?1.15:age===1?1.06:1;c.scale(hs,hs);
 if(bat){const et=[-31,-39,-46][age]??-39,ex=[25,28,30][age]??28;poly([[-23,-7],[-ex,et],[-9,-24],[9,-24],[ex,et],[23,-7]],fur);poly([[-23,et+8],[-13,-23],[-21,-15]],light,null);poly([[23,et+8],[13,-23],[21,-15]],light,null)}   // orelhas: filhote curtinhas, adulto bem pontudas
 else{const up=happy||air||flying||walk||mood==='happy'?1:nap||mood==='sad'||sick?0:.55;c.save();c.translate(2,-16);c.rotate(-(1-up)*.95);poly([[-9,0],[-2,-28],[7,-17],[13,-1]],light);poly([[-2,-28],[3,-34],[6,-20]],light);c.restore()}
 poly([[-23,-15],[-12,-25],[13,-25],[24,-12],[25,10],[12,20],[-14,20],[-25,8]],bat?fur:light);
 eye(-16,-10,closed,mood==='happy'&&!bat?light:null);eye(5,-10,closed,mood==='happy'&&!bat?light:null);
 if(bat){rect(-4,5,8,4,'#49382e');if(age===0)poly([[-2,9],[2,9],[0,13]],cream,null);else{const fl=age===2?18:15;poly([[-8,9],[-3,9],[-5,fl]],cream,null);poly([[3,9],[8,9],[5,fl]],cream,null)}}   // presinhas: filhote um dentinho, adulto presas maioreselse{if(!whiteface){oval(-15,8,7,6,'#e99c53');oval(15,8,7,6,'#e99c53')}poly([[-5,3],[7,3],[1,12]],'#bd9862')}
 ACC(c,noCollar(acc),0,-24,19,24);c.restore();
 if(eating)c.restore();
 if(hang){rect(-9,40,4,7,ink);rect(5,40,4,7,ink)}
 else if(!flying){const legC=bat?ink:'#d29b86';for(const [lx,ph] of [[-8,0],[8,Math.PI]]){const sv=walk?Math.sin(stepP+ph):0,up=Math.max(0,sv)*5,fx=lx+(walk?Math.cos(stepP+ph)*4:0);c.lineCap='round';c.strokeStyle=bat?ink:'#8a5f52';c.lineWidth=4;c.beginPath();c.moveTo(lx,34);c.lineTo(fx,43-up);c.stroke();c.strokeStyle=legC;c.lineWidth=2.2;c.beginPath();c.moveTo(lx,34);c.lineTo(fx,43-up);c.stroke();if(!bat){rect(fx-4,42-up,8,2,'#8a5f52');rect(fx+2,41-up,3,2,'#8a5f52')}}}
 else{c.strokeStyle=bat?ink:'#8a5f52';c.lineWidth=3;for(const lx of [-5,5]){c.beginPath();c.moveTo(lx,34);c.lineTo(lx-3,42);c.stroke()}}
 if(happy){for(let i=0;i<3;i++){let u=(t/1100+i/3)%1,xx=-6+i*12,yy=-50-u*18;c.globalAlpha=1-u;rect(xx-4,yy,3,3,'#e99a9d');rect(xx+1,yy,3,3,'#e99a9d');rect(xx-4,yy+3,8,3,'#e99a9d');rect(xx-2,yy+6,4,3,'#e99a9d')}c.globalAlpha=1}
 c.restore();return;
}
c.translate(0,44/size-44);
const lw=nap||pose==='lie'?Math.max(0,Math.min(1,ease)):0;let hip=lw>0?13*lw:crouch?9:sick?12:0;let body=[.84,.93,1][age]||1;
c.save();c.translate(0,hip);c.scale(body,1);
if(species==='fox'){if(!nap){c.save();c.translate(-20,0);c.rotate(Math.sin(t/(walk?210:900))*(walk?.13:.06)+(mood==='sad'||sick?.45:0)+(air?-.25:0));c.translate(20,0);poly([[-26,4],[-49,-5],[-67,-31],[-49,-34],[-25,-18],[-16,-3]],fur);poly([[-67,-31],[-49,-34],[-43,-24],[-55,-17]],cream,null);c.restore()}}
else if(species==='rabbit')oval(-33,5,10,10,cream);
else if(species==='hamster')oval(-34,20,5,4,shade(fur,.2));
else{const dog=species==='dog',sad=mood==='sad'||sick||cold;c.save();c.translate(-28,0);c.rotate(dog?(sad?-1.55+Math.sin(t/700)*.04:mood==='happy'||happy?Math.sin(t/65)*.6:Math.sin(t/170)*.28):Math.sin(t/180)*.08);poly([[0,8],[-16,4],[-22,-10],[-22,-28],[-14,-28],[-14,-9],[2,-2]],fur);c.restore()}
const foot=(phase,len,stance,lift)=>phase<stance?[len*stance/2-len*phase,0]:[-len*stance/2+len*stance*(phase-stance)/(1-stance),Math.sin(Math.PI*(phase-stance)/(1-stance))*lift];
for(const [px,off] of [[-24,.5],[19,.75],[-24,0],[19,.25]]){let len=run?37:28,ph=(distance/len+off)%1,[dx,dy]=walk?foot(ph,len,run?.46:.68,run?10:7):[0,0];if(air){dx=px>0?22:-15;dy=px>0?12:4}if(lw>0)dy=dy*(1-lw)+9*lw;if(species==='hamster'){const hx=px*.62+dx*.35,hy=41-dy*.5;c.beginPath();c.ellipse(hx,hy,7,4.5,0,0,Math.PI*2);c.fillStyle=shade(fur,-.1);c.fill();c.strokeStyle=ink;c.lineWidth=2.5;c.stroke();rect(hx-3,hy+1,6,2,'#f2b8b5')}else{limb(px,14,px+dx*.5,28-dy*.5,px+dx,38-dy);if(species==='fox'){c.lineCap='round';c.lineWidth=6.5;c.strokeStyle='#3d302b';c.beginPath();c.moveTo(px+dx*.5,28-dy*.5);c.lineTo(px+dx,38-dy);c.stroke()}paw(px+dx,39-dy,0,species==='fox'?'#3d302b':species==='dog'&&(fur==='#51505b'||fur==='#957768')?'#f4ece0':cream)}}
if(species==='hamster'){c.beginPath();c.ellipse(-2,20,36,23,0,0,Math.PI*2);c.fillStyle=fur;c.fill();c.strokeStyle=ink;c.lineWidth=2.5;c.stroke();oval(-8,8,24,8,shade(fur,-.07));oval(-14,6,12,4,shade(fur,.2));oval(10,29,24,12,'#fdf4e4');rect(-38,14,4,3,shade(fur,.2));rect(-36,22,3,3,shade(fur,.2));}
else{poly([[-35,0],[-23,-15],[17,-15],[32,0],[30,34],[-30,34],[-36,14]],fur);rect(-26,-11,30,3,shade(fur,.16));
 if(species==='dog'){poly([[-22,-15],[4,-15],[2,6],[-20,8]],shade(fur,-.14),null);poly([[16,-8],[31,2],[29,26],[17,22]],'#fbf1de',null)}
 if(species==='fox'){poly([[14,-10],[31,1],[29,30],[12,24]],'#fbf1de',null);rect(-30,-12,14,3,shade(fur,-.12))}
 if(age===2&&(species==='dog'||species==='fox')){poly([[22,-2],[33,4],[28,10],[34,14],[24,16]],'#fbf1de',null)}}
if(species==='cat')for(let i=0;i<3;i++)rect(-23+i*9,-12,4,12,stripe);
{const O=outfitOf(acc);if(O){if(species==='hamster')COAT(c,ellPath(-2,20,36,23),-40,8,36,45,O,false);else COAT(c,polyPath([[-35,0],[-23,-15],[17,-15],[32,0],[30,34],[-30,34],[-36,14]]),-38,-16,34,36,O,false)}}
if(blanket)quilt(c,[[-35,-6],[9,-6],[13,23],[-31,23]]);
if(species==='fox'&&nap){poly([[-40,18],[-10,12],[22,16],[36,26],[24,36],[-36,36]],fur);poly([[24,36],[36,26],[30,22],[18,30]],cream,null)}
c.restore();c.save();c.translate(species==='hamster'?16:27,(species==='hamster'?-4:-14)+(lw>0?22*lw:groom?11:crouch?15:sick?17:0)+Math.sin(t/650)*1.2);c.scale(baby?1.18:age===1?1.08:1,baby?1.18:age===1?1.08:1);c.rotate(Math.sin(t/1100)*.035);
if(HEADS[species]){HEADS[species](kit(c),{fur,light,stripe,closed,mood,sick,cold,t,happy,stuffed,thirsty,back:false,wag:mood==='happy'||happy,hands:!walk&&!air&&lw===0});ACC(c,acc,0,species==='fox'?-30:-29,species==='fox'?20:15,28);c.restore()}else{
if(species==='rabbit'){const flop=nap||mood==='sad'||sick?1:0;for(const s of [-1,1]){c.save();c.translate(s*17,-20);c.rotate(s*(flop*1.05+Math.sin(t/700+s*2)*.06+(t%5200<260&&s===1?.25:0)));c.translate(-s*17,20);poly([[s*8,-20],[s*12,-65],[s*25,-65],[s*27,-20]],fur);rect(s===1?17:-23,-56,6,28,'#e69c9b');c.restore()}}
else if(species==='dog'){poly([[-25,-20],[-42,-36],[-47,-25],[-39,0],[-27,-3]],stripe);poly([[25,-20],[42,-36],[47,-25],[39,0],[27,-3]],stripe)}
else if(species==='hamster'){oval(-26,-24,12,12,fur);oval(26,-24,12,12,fur);oval(-26,-24,7,7,light);oval(26,-24,7,7,light)}
else{poly([[-30,-12],[-30,-47],[-9,-32],[9,-32],[30,-47],[30,-12]],fur);poly([[-26,-39],[-14,-30],[-26,-24]],'#d78f92',null);poly([[26,-39],[14,-30],[26,-24]],'#d78f92',null)}
if(species==='fox'){poly([[-34,-19],[-21,-33],[21,-33],[34,-19],[27,3],[0,27],[-27,3]],fur);poly([[-29,-2],[-13,0],[0,19],[13,0],[29,-2],[0,25]],cream,null)}
else poly([[-31,-21],[-20,-33],[20,-33],[31,-21],[34,1],[25,15],[-25,15],[-34,1]],fur);
if(species==='hamster'&&stuffed>0){for(const s of [-1,1]){c.beginPath();c.ellipse(s*31,6,6+8*stuffed,6+6*stuffed,0,0,Math.PI*2);c.fillStyle=fur;c.fill();c.strokeStyle=ink;c.lineWidth=2.5;c.stroke()}}
if(species==='cat'){for(let i=-1;i<=1;i++)rect(i*9-2,-32,4,10,stripe);poly([[-30,-20],[-20,-29],[20,-29],[30,-20],[30,-16],[-30,-16]],light,null);for(let i=-1;i<=1;i++)rect(i*9-2,-29,4,10,stripe);}
{const lid=mood==='happy'&&!sick&&!cold?fur:null;eye(-21,-19,closed,lid);eye(9,-19,closed,lid);if(mood==='sad'||sick){rect(-21,-19,12,4,fur);rect(9,-19,12,4,fur)}}
if(species!=='fox')poly([[-20,3],[-12,-3],[12,-3],[20,3],[13,12],[-13,12]],cream,null);
let ny=species==='fox'?13:species==='rabbit'&&Math.sin(t/55)>.4?1:0;poly([[-4,ny],[4,ny],[0,ny+4]],species==='dog'?ink:'#b77b7b',null);
c.strokeStyle=ink;c.lineWidth=1.5;c.beginPath();if(cold||sick){c.moveTo(-7,ny+10);c.lineTo(0,ny+6);c.lineTo(7,ny+10)}else{c.moveTo(-8,ny+5);c.lineTo(-4,ny+8);c.lineTo(0,ny+4);c.lineTo(4,ny+8);c.lineTo(8,ny+5)}c.stroke();if(thirsty&&!closed)THIRST(rect,0,ny+7,t,1,[[-21,-19,12,15],[9,-19,12,15]],fur,31,-28);rect(-28,1,8,4,'#e69c9b');rect(20,1,8,4,'#e69c9b');if(sick)rect(19,-2,3,8,'#a7d7e9');ACC(c,acc,0,-31,15,30);c.restore();}
if(groom){let q=t%5600,w=q>2750&&q<4600?Math.sin(Math.PI*(q-2750)/1850):0,px=27-15*w,py=24-18*w;if(q<400){px=20+7*q/400;py=38-14*q/400}if(q>4600){let u=Math.min(1,(q-4600)/500);px=27-7*u;py=24+14*u}limb(18,27,12,34,px,py);paw(px,py,-.65-.3*w)}
if(reach){let [px,py]=reachPath(t,[20,40],[38,22],[44,34],[47,36]);armTo(limb,20,25,px,py);paw(px,py,py<30?-.4:.1)}
c.restore();
}

// ---------------------------------------------------------------------------
// Vistas direcionais (frente e costas), golpe de pata na bolinha e utilidades.
// ---------------------------------------------------------------------------
const FACING_POSES = new Set(['walk', 'run', 'sit', 'lie', 'nap']);
const INK = '#674939', CREAM = '#fff0d4';
// Fase do bichinho que está sendo desenhado agora: muda a carinha (olhos, tufinho, bigodes), não só o tamanho.
let AGE = 1, SPECIES = 'cat', FUR = '#e6b37a';
export function drawPet(c, o = {}) { AGE = o.age ?? 0; SPECIES = o.species || 'cat'; FUR = o.fur || '#e6b37a'; return drawPetInner(c, o); }
// Olhos por fase: filhote tem olhão redondo com dois brilhos; adulto tem olho menor, amendoado, com pálpebra e sobrancelha.
function eyeBox(x, y, w, h) {
  if (AGE === 0) { const nw = w * 1.3, nh = h * 1.22; return [x - (nw - w) / 2, y - (nh - h) / 2 + 1, nw, nh]; }
  if (AGE === 2) { const nw = w * .96, nh = h * .74; return [x + (w - nw) / 2, y + (h - nh) * .65, nw, nh]; }
  return [x, y, w, h];
}
function eyeExtras(R, x, y, w, h) {
  if (AGE === 0) { R(x + w * .58, y + h * .6, Math.max(2, w * .18), Math.max(2, w * .18), '#fff8e6'); }
  if (AGE === 2) { R(x - 1, y - 1, w + 2, 2, '#2f2622'); if (SPECIES !== 'bird') R(x + w * .15, y - 5, w * .75, 2, shade(FUR, -.35)); }   // calopsita sem sobrancelha (ficava com cara de brava)
}
// Cobertor de verdade: manta xadrez com barra clara, contorno e franjinhas na borda de baixo.
// pts = [canto sup. esq., canto sup. dir., canto inf. dir., canto inf. esq.]
function quilt(c, pts, wrap = false) {
  const [a, b, r, l] = pts, path = () => { c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 4, b[0], b[1]); if (wrap) { c.quadraticCurveTo(b[0] + 3, (b[1] + r[1]) / 2, r[0], r[1]); c.quadraticCurveTo((r[0] + l[0]) / 2, r[1] + 6, l[0], l[1]); c.quadraticCurveTo(a[0] - 3, (a[1] + l[1]) / 2, a[0], a[1]); } else { c.lineTo(r[0], r[1]); c.lineTo(l[0], l[1]); } c.closePath(); };
  c.save(); path(); c.fillStyle = '#6f9fd8'; c.fill(); c.clip();
  const x0 = Math.min(a[0], l[0]) - 2, x1 = Math.max(b[0], r[0]) + 2, y0 = Math.min(a[1], b[1]) - 6, y1 = Math.max(r[1], l[1]) + 2;
  c.fillStyle = 'rgba(255,255,255,.28)'; for (let x = x0 + 3; x < x1; x += 9) c.fillRect(x, y0, 3, y1 - y0);
  c.fillStyle = 'rgba(40,70,140,.22)'; for (let y = y0 + 6; y < y1; y += 9) c.fillRect(x0, y, x1 - x0, 3);
  c.fillStyle = '#f3e7c9'; c.fillRect(x0, y0, x1 - x0, 7);
  c.fillStyle = '#e0605a'; c.fillRect(x0, y0 + 7, x1 - x0, 1.5);
  c.restore();
  c.save(); path(); c.strokeStyle = INK; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
  if (wrap) { c.lineWidth = 1.5; c.beginPath(); c.moveTo(b[0] - 4, b[1] + 1); c.quadraticCurveTo((a[0] + b[0]) / 2 + 4, (b[1] + r[1]) / 2, (r[0] + l[0]) / 2 - 2, r[1] + 5); c.stroke(); c.restore(); return; }
  const n = Math.max(3, Math.round(Math.abs(r[0] - l[0]) / 5));
  c.fillStyle = '#f3e7c9'; for (let k = 0; k <= n; k++) { const u = k / n, x = l[0] + (r[0] - l[0]) * u, y = l[1] + (r[1] - l[1]) * u; c.fillRect(Math.round(x) - .75, y, 1.5, 3.5); }
  c.restore();
}
export const REACH_MS = 520, REACH_CONTACT = 0.5;
const SIZE = [.76, .89, 1];

// Distância horizontal (a profundidade 1) entre o centro do animal e o centro
// da bolinha no instante em que a pata a toca. Usa a mesma geometria do desenho.
const BLINK = { cat: 3900, dog: 3100, fox: 4600, rabbit: 5200, hamster: 2700, bird: 2300, bat: 3400 };
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join(''); }
export function pawReach(species, age) {
  const s = (SIZE[age] || 1) * (species === 'hamster' ? .72 : 1);
  return species === 'cat' ? 1.22 * 38 * s : 47 * s;
}

const ease = u => u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
// Trajetória da pata: prepara (sobe), golpeia até a bola, acompanha e recolhe.
function reachPath(t, rest, raised, contact, through) {
  const u = Math.min(1, t / REACH_MS);
  if (u < .38) return lerp(rest, raised, ease(u / .38));
  if (u < REACH_CONTACT) { const k = (u - .38) / (REACH_CONTACT - .38); return lerp(raised, contact, k * k); }
  if (u < .7) return lerp(contact, through, ease((u - REACH_CONTACT) / .2));
  return lerp(through, rest, ease((u - .7) / .3));
}
function armTo(limb, sx, sy, px, py) {
  const mx = (sx + px) / 2, my = (sy + py) / 2, dx = px - sx, dy = py - sy, l = Math.hypot(dx, dy) || 1;
  limb(sx, sy, mx + dy / l * 4, my - dx / l * 4 + 2, px, py);
}

// Linguinha para fora, ofegando de sede: boca aberta, língua rosa com risquinho no meio e a ponta
// subindo e descendo devagar (como quem está arfando). Desenhada só com retângulos, no estilo pixel.
function TONGUE(R, x, y, t = 0, k = 1) {
  const L = Math.round((5 + (Math.sin(t / 140) + 1) * 1.6) * k), w = Math.max(4, Math.round(6 * k)), h = w >> 1;
  R(x - h - 1, y - 1, w + 2, 2, '#6e3434');                       // boca aberta
  R(x - h - 1, y, 1, L, '#b8586a'); R(x + w - h, y, 1, L, '#b8586a');   // contorno
  R(x - h, y, w, L, '#ee8d9a'); R(x - h + 1, y + L, w - 2, 2, '#ee8d9a'); R(x - h + 1, y + L + 2, w - 2, 1, '#b8586a');
  R(x - h, y + L, 1, 2, '#b8586a'); R(x + w - h - 1, y + L, 1, 2, '#b8586a');
  R(x, y + 1, 1, L - 1, '#cf6b7c');                                  // risquinho no meio
  R(x - h + 1, y + 1, 1, 2, '#fbc1c8');                              // brilho
}

// Carinha de sede: pálpebras pesadas (olhar cansado), sobrancelhas de preocupação, gotinha de suor
// e a linguinha para fora, ofegando. eyes = [[x, y, largura, altura], ...] dos olhos daquele desenho.
function THIRST(R, x, y, t, k, eyes, fur, dx, dy) {
  for (const [ex, ey, w, h] of eyes) {
    const left = ex < x, base = Math.round(h * .34);
    const W = w + 2, X = ex - 1, steps = [[W, base], [Math.round(W * .62), base + Math.round(h * .12)], [Math.round(W * .3), base + Math.round(h * .22)]];
    for (const [sw, lh] of steps) R(left ? X : X + W - sw, ey - 1, sw, lh + 1, fur);       // pálpebra caída em degraus (sem emendas), mais baixa no canto de fora
    steps.forEach(([sw, lh], i) => { const nw = steps[i + 1]?.[0] || 0; R(left ? X + nw : X + W - sw, ey + lh, sw - nw, 1, '#3e302a'); });
    const n = 4, sw = Math.ceil((w + 2) / n) + 1;                                          // sobrancelha contínua, subindo para o meio
    for (let i = 0; i < n; i++) { const up = left ? i : n - 1 - i; R(ex - 1 + Math.round(i * (w + 2 - sw) / (n - 1)), ey - 4 - Math.round(up * .8), sw, 2, '#5a4036'); }
  }
  const b = Math.round(Math.sin(t / 500) * 1.2);                                           // gotinha de suor balançando
  R(dx + 1, dy + b, 2, 2, '#9fdcf5'); R(dx, dy + 2 + b, 4, 2, '#9fdcf5'); R(dx - 1, dy + 4 + b, 6, 3, '#9fdcf5'); R(dx, dy + 7 + b, 4, 1, '#6fbfe3');
  R(dx - 2, dy + 4 + b, 1, 3, '#6fbfe3'); R(dx + 5, dy + 4 + b, 1, 3, '#6fbfe3'); R(dx, dy + 4 + b, 1, 2, '#ffffff');
  TONGUE(R, x, y, t, k);
}

// Roupinha de Réveillon no corpo todo: pinta a roupa por cima do corpo (recortada no formato dele), com barra e
// faixa dourada, brilhinhos e botões; depois refaz o contorno. A golinha (no pescoço) continua por cima.
const OUTFIT = { roupa_branca: ['#ffffff', '#c9d3df'], roupa_vermelha: ['#d63b3b', '#a92a2c'], roupa_preta: ['#2f2c35', '#1d1b22'] };
// Na calopsita e no morcego o rosto fica no próprio corpo: a golinha da roupa caía no queixo e parecia uma barba.
const noCollar = acc => (Array.isArray(acc) ? acc : String(acc || '').split(',')).filter(id => id && !OUTFIT[id.split('|')[0]]).join(',');
function outfitOf(acc) { for (const id of (Array.isArray(acc) ? acc : String(acc || '').split(','))) if (OUTFIT[id]) return OUTFIT[id]; return null; }
const polyPath = pts => c => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };
const ellPath = (x, y, rx, ry) => c => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
function COAT(c, path, x0, y0, x1, y1, [a, b], buttons) {
  c.save(); path(c); c.clip();
  c.fillStyle = a; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = b; c.fillRect(x0, y1 - 7, x1 - x0, 7); c.fillRect(x1 - (x1 - x0) * .18, y0, (x1 - x0) * .18, y1 - y0);   // barra e sombrinha de um lado
  c.fillStyle = '#f2c14e'; c.fillRect(x0, y1 - 9, x1 - x0, 2);                                                         // faixa dourada
  c.fillStyle = '#fff3b0'; for (const [u, v] of [[.22, .3], [.7, .22], [.4, .62], [.8, .55], [.15, .72]]) { const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0 - 9) * v; c.fillRect(x - 1.5, y - .5, 3, 1); c.fillRect(x - .5, y - 1.5, 1, 3); }
  if (buttons) { const mx = (x0 + x1) / 2, w = x1 - x0; c.fillStyle = '#f2c14e'; c.beginPath(); c.moveTo(mx - w * .28, y0); c.lineTo(mx, y0 + (y1 - y0) * .5); c.lineTo(mx + w * .28, y0); c.lineTo(mx + w * .2, y0); c.lineTo(mx, y0 + (y1 - y0) * .36); c.lineTo(mx - w * .2, y0); c.closePath(); c.fill(); }   // gola em V dourada (destaca a roupa branca do peito branco)
  if (buttons) for (const v of [.3, .58]) { const x = (x0 + x1) / 2, y = y0 + (y1 - y0) * v; c.beginPath(); c.ellipse(x, y, 2.2, 2.2, 0, 0, 7); c.fillStyle = '#f2c14e'; c.fill(); }
  c.restore(); path(c); c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
}

function kit(c, ink = INK) {
  const poly = (a, f, s = ink, w = 2.5) => { c.beginPath(); a.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); if (s) { c.strokeStyle = s; c.lineWidth = w; c.stroke(); } };
  const rect = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  const oval = (x, y, a, b, f, s) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, Math.PI * 2); c.fillStyle = f; c.fill(); if (s) { c.strokeStyle = s; c.lineWidth = 2.5; c.stroke(); } };
  const stroke = (pts, w, col) => { c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  const tail = (pts, w, fill, edge = ink) => { stroke(pts, w + 3, edge); stroke(pts, w, fill); };
  const limb = (x, y, ex, ey, px, py, fill) => { for (const [w, f] of [[11, ink], [7, fill]]) stroke([[x, y], [ex, ey], [px, py]], w, f); };
  return { poly, rect, oval, stroke, tail, limb };
}

// Ciclo de passos para as vistas de frente e costas (pernas alternadas).
function gait(pose, distance) {
  const walk = pose === 'walk' || pose === 'run', run = pose === 'run';
  const ph = distance / (run ? 7 : 5.5);
  return {
    walk, run,
    a: walk ? Math.max(0, Math.sin(ph)) * (run ? 7 : 5) : 0,
    b: walk ? Math.max(0, -Math.sin(ph)) * (run ? 7 : 5) : 0,
    bob: walk ? Math.abs(Math.cos(ph)) * (run ? 2 : 1.2) : 0,
    sway: walk ? Math.sin(ph) * (run ? 1.6 : 1) : 0,
  };
}

function drawFacing(c, o) {
  const { species } = o;
  if (species === 'cat') return catFacing(c, o);
  if (species === 'bird' || species === 'bat') return flyerBack(c, o);
  return quadFacing(c, o);
}

function catFacing(c, { fur, age, pose, t, distance, facing, blanket, closed, size, mood, ease = 1, acc, thirsty }) {
  const lw = pose === 'lie' || pose === 'nap' ? Math.max(0, Math.min(1, ease)) : 0, breathe = pose === 'nap' ? Math.sin(t / 700) * .8 : 0;
  const o = '#75482f', orange = fur === '#e6b37a', coat = orange ? '#efa95f' : fur, hi = orange ? '#ffc77d' : fur, mark = orange ? '#b77a4c' : '#80706b';
  const K = kit(c, o), g = gait(pose, distance), sit = pose === 'sit' || lw > 0, back = facing === 'back';
  const OF = outfitOf(acc), sleeve = OF ? OF[0] : null;   // roupinha: pernas e coxinhas na cor da roupa (de frente a cabeça cobre quase todo o corpo)
  c.translate(0, 44 / size - 23 * 1.22); c.scale(1.22, 1.22); c.translate(g.sway * .4, 0);
  if (lw > 0) { c.translate(0, 23); c.scale(1 + .18 * lw, 1 - .42 * lw + breathe * .02); c.translate(0, -23); }
  const sw = Math.sin(t / (g.walk ? 260 : 650)) * (g.walk ? 3 : 4);
  if (!back) K.tail([[8, 16], [20, 6], [23 + sw, -8], [19 + sw, -18]], 5, coat, o);
  // Pernas traseiras (aparecem nas laterais de frente; em primeiro plano de costas).
  if (!back) for (const s of [-1, 1]) { const lift = s < 0 ? g.b : g.a; K.poly([[s * 12, sit ? 10 : 11], [s * 19, sit ? 10 : 11], [s * 20, 23 - lift], [s * 12, 23 - lift]], sleeve || coat, o); if (sleeve) K.rect(s > 0 ? 12 : -20, 18 - lift, 8, 2, '#f2c14e'); K.poly([[s * 12 - s, 20 - lift], [s * 20 + s, 20 - lift], [s * 20 + s, 23 - lift], [s * 12 - s, 23 - lift]], CREAM, o, 2); }
  // Tronco
  const top = sit ? -9 : -5;
  K.poly([[-16, top], [16, top], [21, 6], [20, 21], [-20, 21], [-21, 6]], coat, o);
  if (sit) for (const s of [-1, 1]) K.oval(s * 15, 16, 8, 7, sleeve || coat, o);
  if (back) { for (let i = 0; i < 3; i++) K.rect(-13, top + 3 + i * 6, 26, 3, mark); }
  else { K.rect(-19, 2, 3, 8, mark); K.rect(16, 2, 3, 8, mark); K.poly([[-8, top + 2], [8, top + 2], [10, 9], [5, 17], [-5, 17], [-10, 9]], CREAM, null); }
  { const O = outfitOf(acc); if (O) COAT(c, polyPath([[-16, top], [16, top], [21, 6], [20, 21], [-20, 21], [-21, 6]]), -22, top, 22, 22, O, !back); }
  // Patas (de frente: dianteiras; de costas: traseiras com almofadas visíveis ao levantar)
  for (const [x0, lift] of [[-11, g.a], [4, g.b]]) {
    const yb = 23 - lift;
    K.poly([[x0, sit ? 4 : 9], [x0 + 7, sit ? 4 : 9], [x0 + 7, yb], [x0, yb]], sleeve || (back ? coat : hi), o);
    if (sleeve) K.rect(x0, yb - 7, 7, 2, '#f2c14e');
    K.poly([[x0 - 1, yb - 4], [x0 + 8, yb - 4], [x0 + 8, yb], [x0 - 1, yb]], back && lift > 1 ? '#e99a9d' : CREAM, o, 2);
    if (!back) { K.rect(x0 + 2, yb - 3, 1, 3, mark); K.rect(x0 + 5, yb - 3, 1, 3, mark); }
  }
  if (blanket) quilt(c, [[-21, top + 2], [21, top + 2], [23, 15], [-23, 15]]);
  // Cabeça
  const eat = pose === 'crouch' ? 9 + Math.abs(Math.sin(t / 260)) * 2 : 0;
  if (lw > 0 && !back) for (const s of [-1, 1]) K.poly([[s * 3, 16], [s * 13, 16], [s * 14, 23], [s * 2, 23]], hi, o);   // patinhas estendidas à frente
  c.save(); if (lw > 0) { c.translate(0, 23); c.scale(1 / (1 + .18 * lw), 1 / (1 - .42 * lw + breathe * .02)); c.translate(0, -23); }
  c.translate(0, (sit ? -21 : -17) - (sleeve && !lw && !eat ? 10 : 0) + g.bob + eat + 22 * lw - (g.walk ? 0 : Math.sin(t / 420) * .6));   // de roupinha a cabeça sobe um pouco para a roupa aparecer
  const hs = age === 0 ? 1.2 : age === 1 ? 1.08 : 1; c.scale(hs, hs); c.rotate(g.sway * .015);
  K.poly([[-24, -9], [-24, -32], [-8, -21], [8, -21], [24, -32], [24, -9], [29, 0], [29, 15], [20, 23], [-20, 23], [-29, 15], [-29, 0]], coat, o);
  if (back) {
    for (let i = -1; i <= 1; i++) K.rect(i * 8 - 2, -20, 4, 14, mark);
    K.rect(-22, 4, 8, 3, mark); K.rect(14, 4, 8, 3, mark); K.rect(-18, 12, 36, 3, mark);
  } else {
    K.poly([[-21, -26], [-12, -20], [-21, -13]], '#e99c99', null); K.poly([[21, -26], [12, -20], [21, -13]], '#e99c99', null);
    K.poly([[-21, -12], [-10, -20], [10, -20], [21, -12], [25, 0], [25, 13], [18, 19], [-18, 19], [-25, 13], [-25, 0]], hi, null);
    for (let i = -1; i <= 1; i++) K.rect(i * 8 - 2, -20, 4, 9, mark);
    for (const a of [-17, 7]) {
      if (closed) { K.rect(a, 2, 10, 2, o); K.rect(a + 2, 0, 6, 2, o); }
      else { const [x, y, w, h] = eyeBox(a, -8, 11, 15); K.rect(x, y, w, h, '#392e2e'); K.rect(x + 1, y + 2, w - 2, h * .66, '#51413b'); K.rect(x + 2, y + 2, w * .36, h * .33, '#fff9eb'); K.rect(x + w - 4, y + h - 6, 2, 2, '#fff9eb'); eyeExtras(K.rect, x, y, w, h); if (mood === 'happy') K.rect(x - 1, y + h - 4, w + 2, 4, hi); else if (mood === 'sad') K.rect(x, y, w, 4, hi); }
    }
    K.poly([[-14, 9], [-8, 4], [8, 4], [14, 9], [12, 17], [6, 20], [-6, 20], [-12, 17]], CREAM, null);
    K.rect(-24, 8, 7, 4, '#e99a9d'); K.rect(17, 8, 7, 4, '#e99a9d'); K.poly([[-4, 8], [4, 8], [0, 12]], '#c57979', null);
    K.stroke([[-7, 13], [-4, 16], [0, 12], [4, 16], [7, 13]], 1.5, o);
    if (mood === 'happy' && !closed) { K.poly([[-3, 15], [3, 15], [2, 19], [-2, 19]], '#c57979', null); K.rect(-1, 17, 3, 2, '#f2b3b0'); }
    if (thirsty && !closed) THIRST(K.rect, 0, 15, t, 1, [[-17, -8, 11, 15], [7, -8, 11, 15]], hi, 27, -24);
  }
  ACC(c, sleeve && !back && !lw ? noCollar(acc) : acc, 0, -24, 22, 27, back);   // de frente o gato mostra a roupa no corpo; a golinha cobria a gola em V
  c.restore();
  if (back) K.tail([[0, 17], [-2 + sw * .3, 4], [-6 + sw, -8], [-4 + sw, -18]], 5, coat, o);
}

function quadHead(K, species, fur, light, stripe, closed, back, mood, thirsty, t = 0) {
  if (species === 'rabbit') for (const s of [-1, 1]) { K.poly([[s * 8, -20], [s * 12, -65], [s * 25, -65], [s * 27, -20]], fur); if (!back) K.rect(s === 1 ? 17 : -23, -56, 6, 28, '#e69c9b'); }
  else if (species === 'dog') { if (back) { K.poly([[-22, -30], [-34, -28], [-38, -4], [-29, 2], [-24, -12]], stripe); K.poly([[22, -30], [34, -28], [38, -4], [29, 2], [24, -12]], stripe); } else { K.poly([[-25, -20], [-42, -36], [-47, -25], [-39, 0], [-27, -3]], stripe); K.poly([[25, -20], [42, -36], [47, -25], [39, 0], [27, -3]], stripe); } }
  else if (species === 'hamster') { K.oval(-26, -24, 12, 12, fur, INK); K.oval(26, -24, 12, 12, fur, INK); if (!back) { K.oval(-26, -24, 7, 7, light); K.oval(26, -24, 7, 7, light); } }
  else { K.poly([[-30, -12], [-30, -47], [-9, -32], [9, -32], [30, -47], [30, -12]], fur); if (!back) { K.poly([[-26, -39], [-14, -30], [-26, -24]], '#d78f92', null); K.poly([[26, -39], [14, -30], [26, -24]], '#d78f92', null); } else if (species === 'fox') { K.poly([[-30, -47], [-22, -41], [-30, -36]], '#51413b', null); K.poly([[30, -47], [22, -41], [30, -36]], '#51413b', null); } }
  if (species === 'fox') { K.poly([[-34, -19], [-21, -33], [21, -33], [34, -19], [27, 3], [0, 27], [-27, 3]], fur); if (!back) K.poly([[-29, -2], [-13, 0], [0, 19], [13, 0], [29, -2], [0, 25]], CREAM, null); }
  else K.poly([[-31, -21], [-20, -33], [20, -33], [31, -21], [34, 1], [25, 15], [-25, 15], [-34, 1]], fur);
  if (back) { if (species === 'hamster') K.rect(-3, -31, 6, 18, stripe); return; }
  const eye = (x, y) => { K.rect(x, y, 12, closed ? 3 : 15, '#49382e'); if (!closed) { K.rect(x + 2, y + 2, 5, 5, '#fff5dc'); K.rect(x + 8, y + 9, 2, 2, '#fff5dc'); if (mood === 'happy') K.rect(x - 1, y + 11, 14, 5, fur); else if (mood === 'sad') K.rect(x, y, 12, 4, fur); } };
  eye(-21, -19); eye(9, -19);
  if (species !== 'fox') K.poly([[-20, 3], [-12, -3], [12, -3], [20, 3], [13, 12], [-13, 12]], CREAM, null);
  const ny = species === 'fox' ? 13 : 0; K.poly([[-4, ny], [4, ny], [0, ny + 4]], species === 'dog' ? INK : '#b77b7b', null);
  K.stroke([[-8, ny + 5], [-4, ny + 8], [0, ny + 4], [4, ny + 8], [8, ny + 5]], 1.5, INK);
  if (thirsty && !closed) THIRST(K.rect, 0, ny + 7, t, 1, [[-21, -19, 12, 15], [9, -19, 12, 15]], fur, 31, -28);
  K.rect(-28, 1, 8, 4, '#e69c9b'); K.rect(20, 1, 8, 4, '#e69c9b');
}

function quadFacing(c, { species, fur, light, stripe, age, pose, t, distance, facing, blanket, closed, size, mood, stuffed, ease = 1, acc, thirsty }) {
  const stand = pose === 'stand', lw = pose === 'lie' || pose === 'nap' ? Math.max(0, Math.min(1, ease)) : 0, breathe = pose === 'nap' ? Math.sin(t / 700) * .8 : 0;
  const K = kit(c), g = gait(pose, distance), sit = pose === 'sit' || stand || lw > 0, back = facing === 'back', body = [.84, .93, 1][age] || 1;
  c.translate(0, 44 / size - 44); c.translate(g.sway * .5, 0);
  if (lw > 0) { c.translate(0, 44); c.scale(1 + .15 * lw, 1 - .4 * lw + breathe * .02); c.translate(0, -44); }
  const sw = Math.sin(t / (species === 'dog' ? 150 : g.walk ? 260 : 700));
  const fox = species === 'fox', dog = species === 'dog', small = species === 'rabbit' || species === 'hamster';
  const OF = species !== 'hamster' && outfitOf(acc), leg = OF ? OF[0] : fur;   // roupinha: pernas e coxinhas na cor da roupa
  if (!back) {
    if (fox) { c.save(); c.translate(16, 26); c.rotate(sw * .08); K.poly([[0, 0], [20, -16], [28, -38], [18, -42], [6, -20], [-6, -6]], fur); K.poly([[28, -38], [18, -42], [16, -33], [24, -30]], CREAM, null); c.restore(); }
    if (dog) { c.save(); c.translate(17, 18); c.rotate(-.5 + sw * .35); K.poly([[0, 4], [3, -18], [9, -20], [6, 4]], fur); c.restore(); }

  }
  c.save(); c.scale(body, 1);
  const top = stand ? -12 : sit ? 2 : 6;
  if (species === 'hamster') { K.oval(0, stand ? 16 : 24, 30, stand ? 26 : 20, fur, INK); if (!back) K.oval(0, stand ? 22 : 28, 18, stand ? 15 : 11, '#fbf1de'); }
  else K.poly(stand ? [[-16, top], [16, top], [22, 14], [22, 39], [-22, 39], [-22, 14]] : [[-21, top], [21, top], [28, 22], [25, 39], [-25, 39], [-28, 22]], fur);
  if (sit) for (const s of [-1, 1]) K.oval(s * 19, 33, 10, 8, leg, INK);
  if (!back && species !== 'hamster') K.poly([[-11, top + 3], [11, top + 3], [14, 20], [8, 32], [-8, 32], [-14, 20]], CREAM, null);
  { const O = outfitOf(acc); if (O && species !== 'hamster') COAT(c, polyPath(stand ? [[-16, top], [16, top], [22, 14], [22, 39], [-22, 39], [-22, 14]] : [[-21, top], [21, top], [28, 22], [25, 39], [-25, 39], [-28, 22]]), -29, top, 29, 40, O, !back); }
  if (blanket) quilt(c, [[-27, top + 4], [27, top + 4], [29, 28], [-29, 28]]);
  c.restore();
  if (stand && species !== 'hamster') { for (const s of [-1, 1]) { K.limb(s * 12, 0, s * 13, 10, s * 5, 8 + Math.sin(t / 300 + s) * 1.5, leg); K.oval(s * 5, 8, 4, 3.5, CREAM, INK); } }
  // Patas traseiras: aparecem nas laterais, por fora do corpo, alternando com as da frente.
  if (!back && species !== 'hamster' && !stand && lw < .5) for (const s of [-1, 1]) { const lift = (s < 0 ? g.b : g.a) * 1.2, x = s * 25 * body; K.limb(x, 30, x + s * 1.5, 36 - lift * .5, x, 41 - lift, leg); if (OF) K.rect(x - 4, 35 - lift, 8, 2, '#f2c14e'); K.poly([[x - 5, 38 - lift], [x + 5, 38 - lift], [x + 6, 43 - lift], [x - 6, 43 - lift]], species === 'fox' ? '#3d302b' : CREAM); }
  if (lw > 0 && facing !== 'back') for (const s of [-1, 1]) K.poly([[s * 3, 34], [s * 15, 34], [s * 16, 44], [s * 2, 44]], CREAM);
  if (species === 'hamster') { for (const [x, lift] of [[-13, g.a], [13, g.b]]) { K.oval(x, 41 - lift, 8, 4.5, back && lift > 1 ? '#f2b8b5' : shade(fur, -.08), INK); if (!back) K.rect(x - 4, 41 - lift, 8, 2, '#f2b8b5'); } }
  for (const [x, lift] of (stand || lw > .5 || species === 'hamster' ? [] : [[-11, g.a], [11, g.b]])) {
    K.limb(x, sit ? 22 : 26, x + (x > 0 ? 1 : -1), 34, x, 40 - lift, leg);
    if (OF) K.rect(x - 4, 34 - lift, 8, 2, '#f2c14e');
    K.poly([[x - 6, 37 - lift], [x + 6, 37 - lift], [x + 7, 43 - lift], [x - 7, 43 - lift]], back && lift > 1 ? '#e99a9d' : CREAM);
  }
  const eat = pose === 'crouch' ? 11 + Math.abs(Math.sin(t / 260)) * 2.5 : 0;
  c.save(); if (lw > 0) { c.translate(0, 44); c.scale(1 / (1 + .15 * lw), 1 / (1 - .4 * lw + breathe * .02)); c.translate(0, -44); }
  c.translate(0, (stand ? -30 : sit ? -18 : -14) + g.bob + eat + 26 * lw + Math.sin(t / 650) * (g.walk ? 0 : 1.2)); const hs = age === 0 ? 1.18 : age === 1 ? 1.08 : 1; c.scale(hs, hs);
  if (species === 'hamster') c.translate(0, 6);
  if (HEADS[species]) HEADS[species](K, { fur, light, stripe, closed, mood, t, stuffed, back, thirsty, wag: mood === 'happy', hands: !g.walk && lw === 0 && (!stand || species === 'hamster') }); else quadHead(K, species, fur, light, stripe, closed, back, mood, thirsty, t);
  ACC(c, acc, 0, species === 'fox' ? -30 : -29, species === 'fox' ? 20 : 15, 28, back);
  c.restore();
  if (back) {
    c.save(); c.translate(0, 30);
    if (fox) { c.rotate(sw * .1); K.poly([[-7, 0], [7, 0], [15, -22], [8, -44], [-6, -46], [-14, -22]], fur); K.poly([[8, -44], [-6, -46], [-5, -36], [6, -35]], CREAM, null); }
    else if (dog) { c.rotate(sw * .4); K.poly([[-3, 0], [3, 0], [6, -24], [-1, -27]], fur); }
    else if (species === 'rabbit') K.oval(0, 0, 8, 7, CREAM, INK);
    else if (small) K.oval(0, 3, 4, 3, light, INK);
    c.restore();
  }
}

function flyerBack(c, { species, fur, light, stripe, age, pose, t, distance, size, acc, blanket }) {
  const K = kit(c), g = gait(pose, distance), bat = species === 'bat', w = [29, 46, 65][age] || 65; stripe = shade(fur, bat ? -.35 : -.22);
  c.translate(0, 44 / size - 44);
  const stepP = distance / 4.2, walking = pose === 'walk' || pose === 'run', bob = walking ? Math.sin(stepP) : 0;
  if (walking) { c.translate(0, -Math.abs(Math.sin(stepP)) * 3.5); c.rotate(bob * .06); }
  if (bat) for (const s of [-1, 1]) { c.save(); c.scale(s, 1); c.rotate(-.35); K.poly([[0, 0], [w * .45, -18], [w * .6, -6], [w * .4, 14], [0, 15]], stripe); c.restore(); }
  K.oval(0, 14, 22, 26, fur, INK);
  { const O = outfitOf(acc); if (O) COAT(c, ellPath(0, 14, 22, 26), -24, -4, 24, 42, O, false); }   // costas da roupinha
  if (!bat) { c.save(); c.translate(0, 30); c.rotate(-bob * .2); K.poly([[-6, 0], [6, 0], [4, 28], [0, 32], [-4, 28]], stripe); c.restore(); for (const s of [-1, 1]) { K.poly([[s * 4, -4], [s * 22, 4], [s * 20, 34], [s * 8, 30]], stripe); K.rect(s > 0 ? 12 : -18, 10, 6, 4, '#f7f3e6'); } }
  if (blanket) quilt(c, [[-27, 4], [27, 4], [18, 34], [-18, 34]], true);
  const peck = pose === 'crouch' ? 6 + Math.abs(Math.sin(t / (bat ? 260 : 150))) * 6 : 0;
  c.save(); c.translate(bob * 1.5, -13 + Math.abs(bob) * 2.2 + peck); c.rotate(bob * .05); const hs = age === 0 ? 1.15 : age === 1 ? 1.06 : 1; c.scale(hs, hs);
  if (bat) { K.poly([[-23, -7], [-28, -39], [-9, -24], [9, -24], [28, -39], [23, -7]], fur); }
  else K.poly([[-7, -16], [0, -44], [9, -33], [15, -17]], light);
  K.poly([[-23, -15], [-12, -25], [13, -25], [24, -12], [25, 10], [12, 20], [-14, 20], [-25, 8]], bat ? fur : light);
  ACC(c, acc, 0, -24, 19, 24, true);   // de costas a capinha da roupa aparece normal
  c.restore();
  for (const [lx, ph] of [[-8, 0], [8, Math.PI]]) { const sv = walking ? Math.sin(stepP + ph) : 0, up = Math.max(0, sv) * 5; K.stroke([[lx, 34], [lx + (walking ? Math.cos(stepP + ph) * 2 : 0), 43 - up]], 4, bat ? INK : '#8a5f52'); if (!bat) K.rect(lx - 3, 41 - up, 6, 2, '#8a5f52'); }
}


// ---------------------------------------------------------------------------
// Cabeças detalhadas (cachorro, raposa, hamster), no mesmo estilo do gato.
// Desenhadas de frente, centradas em (0, 0); `back` desenha a nuca.
// ---------------------------------------------------------------------------
function faceEyes(K, x, y, w, h, closed, mood, lidColor, iris) {
  [x, y, w, h] = eyeBox(x, y, w, h);
  if (closed) { K.rect(x, y + h / 2, w, 2, '#3b2e2a'); K.rect(x + 2, y + h / 2 - 2, w - 4, 2, '#3b2e2a'); return; }
  K.rect(x, y, w, h, '#2f2622'); if (iris) K.rect(x + 1, y + 2, w - 2, h - 4, iris);
  K.rect(x + 1, y + 1, Math.max(3, w * .4), Math.max(3, h * .35), '#fff8e6'); K.rect(x + w - 3, y + h - 4, 2, 2, '#fff8e6'); eyeExtras(K.rect, x, y, w, h);
  if (mood === 'happy') K.rect(x - 1, y + h - 4, w + 2, 5, lidColor);
  if (mood === 'sad') K.rect(x - 1, y - 1, w + 2, 4, lidColor);
}
const HEADS = {
  dog(K, { fur, closed, mood, t, back, wag, thirsty }) {
    const ear = shade(fur, -.28), hi = shade(fur, .16), muzzle = '#fbf1de', sw = Math.sin(t / (wag ? 90 : 500)) * (wag ? .12 : .04);
    for (const s of [-1, 1]) { K.poly([[s * 20, -27], [s * 34, -22], [s * (39 + sw * 10), 2], [s * 31, 13], [s * 23, 0]], ear); K.rect(s > 0 ? 30 : -33, -14, 3, 12, shade(ear, -.15)); }
    K.poly([[-23, -25], [-12, -32], [12, -32], [23, -25], [27, -9], [24, 8], [14, 15], [-14, 15], [-24, 8], [-27, -9]], fur);
    if (back) { K.rect(-10, -29, 20, 4, hi); K.rect(-18, 10, 36, 5, '#cf4b45'); return; }
    K.poly([[-13, -30], [13, -30], [17, -23], [-17, -23]], hi, null);
    K.rect(-16, -20, 7, 3, hi); K.rect(9, -20, 7, 3, hi);                       // "sobrancelhas"
    faceEyes(K, -17, -15, 9, 11, closed, mood, fur);
    faceEyes(K, 8, -15, 9, 11, closed, mood, fur);
    K.poly([[-13, -3], [13, -3], [17, 5], [12, 14], [-12, 14], [-17, 5]], muzzle, null);
    K.poly([[-6, -4], [6, -4], [7, 0], [3, 3], [-3, 3], [-7, 0]], '#2f2622', null); K.rect(-3, -3, 3, 2, '#7b6c66');
    K.stroke([[0, 3], [0, 7]], 1.6, INK); K.stroke([[-7, 7], [-3, 10], [0, 7], [3, 10], [7, 7]], 1.6, INK);
    if (!thirsty && mood === 'happy' && !closed) K.poly([[-3, 9], [3, 9], [3, 15], [0, 17], [-3, 15]], '#e98f99', INK, 1.5);
    K.rect(-26, 2, 7, 3, '#ef9fa0'); K.rect(19, 2, 7, 3, '#ef9fa0');
    K.rect(-17, 14, 34, 5, '#cf4b45'); K.oval(0, 21, 3.5, 3.5, '#f2c14e', INK);  // coleira com plaquinha
    if (thirsty && !closed) THIRST(K.rect, 0, 9, t, 1.25, [[-17, -15, 9, 11], [8, -15, 9, 11]], fur, 27, -28);   // por cima da coleira, para a língua aparecer inteira
  },
  fox(K, { fur, closed, mood, back, thirsty, t = 0 }) {
    const dark = '#3d302b', cream = '#fbf1de', hi = shade(fur, .14);
    for (const s of [-1, 1]) { K.poly([[s * 12, -28], [s * 31, -52], [s * 31, -16]], fur); if (!back) K.poly([[s * 17, -28], [s * 28, -44], [s * 28, -21]], '#f3dcc8', null); K.poly([[s * 31, -52], [s * 27, -44], [s * 31, -41]], dark, null); }
    K.poly([[-21, -31], [21, -31], [31, -18], [35, -2], [15, 9], [6, 21], [-6, 21], [-15, 9], [-35, -2], [-31, -18]], fur);
    if (back) { K.poly([[-8, -31], [8, -31], [0, -14]], shade(fur, -.1), null); return; }
    K.poly([[-14, -30], [14, -30], [0, -18]], hi, null);
    K.poly([[-35, -2], [-19, -6], [-8, 3], [0, 5], [8, 3], [19, -6], [35, -2], [15, 9], [6, 20], [-6, 20], [-15, 9]], cream, null);
    faceEyes(K, -20, -16, 9, 9, closed, mood, fur, '#b5651d');
    faceEyes(K, 11, -16, 9, 9, closed, mood, fur, '#b5651d');
    K.poly([[-5, 15], [5, 15], [0, 21]], dark, null); K.rect(-1, 15, 2, 1, '#7b6c66');
    K.stroke([[0, 21], [0, 23]], 1.4, INK); K.stroke([[-4, 24], [0, 23], [4, 24]], 1.4, INK);
    if (thirsty && !closed) THIRST(K.rect, 0, 24, t, .9, [[-20, -16, 9, 9], [11, -16, 9, 9]], fur, 30, -26);
    K.rect(-27, -3, 6, 3, '#ef9fa0'); K.rect(21, -3, 6, 3, '#ef9fa0');
  },
  hamster(K, { fur, closed, mood, t, stuffed, back, hands, thirsty }) {
    const cream = '#fdf4e4', hi = shade(fur, .22), pink = '#f4b4b4', st = stuffed || 0, cheek = 9 + 8 * st;
    for (const s of [-1, 1]) { K.oval(s * 17, -21, 8.5, 8, fur, INK); if (!back) K.oval(s * 17, -20, 4.5, 4.5, pink); }
    if (!back) for (const s of [-1, 1]) K.oval(s * (15 + st * 5), 6, cheek, cheek * .82, cream, INK);   // bochechas (fofas; enchem ao comer)
    K.oval(0, -5, 24, 20, fur, INK);
    if (back) { K.oval(0, -15, 12, 5, hi); K.rect(-2, -23, 4, 12, shade(fur, -.18)); return; }
    K.oval(0, 6, 17 + st * 4, 11, cream);                                       // máscara clara do rosto
    K.oval(0, -15, 12, 5, hi); K.rect(-2, -24, 4, 8, shade(fur, -.18));
    if (closed) { K.rect(-14, -6, 9, 2, '#3b2e2a'); K.rect(5, -6, 9, 2, '#3b2e2a'); }
    else for (const x of [-10, 10]) {                                             // olhos grandes e brilhantes
      K.oval(x, -6, 5.5, 6.2, '#231b18'); K.rect(x - 3, -10, 3, 3, '#ffffff'); K.rect(x + 1, -4, 2, 2, '#ffffff');
      if (mood === 'happy') K.rect(x - 6, -2, 12, 4, fur); if (mood === 'sad') K.rect(x - 6, -13, 12, 4, fur);
    }
    K.rect(-21, 1, 6, 3, '#f3a3a6'); K.rect(15, 1, 6, 3, '#f3a3a6');
    K.oval(0, 2 + (Math.sin(t / 70) > .5 ? .8 : 0), 3, 2.2, '#e98f99');
    K.stroke([[0, 4], [0, 6]], 1.3, INK); K.stroke([[-5, 6], [-2.5, 8.5], [0, 6], [2.5, 8.5], [5, 6]], 1.3, INK);
    if (thirsty && !closed) THIRST(K.rect, 0, 7.5, t, .7, [[-16, -12, 12, 13], [4, -12, 12, 13]], fur, 24, -20);
    for (const s of [-1, 1]) { K.stroke([[s * 6, 3], [s * 18, 0]], 1, '#b79c86'); K.stroke([[s * 6, 5], [s * 18, 6]], 1, '#b79c86'); }
    if (hands) { for (const s of [-1, 1]) K.oval(s * 5, 18, 4, 3.2, pink, INK); if (st > 0) K.rect(-3, 15, 6, 4, '#c8964f'); }
  },
};


// ---------------------------------------------------------------------------
// Hamster: desenho próprio. Corpo, cabeça, orelhas e bochechas formam uma
// silhueta única (contorno só por fora), com a cabeça grande típica do hamster.
// ---------------------------------------------------------------------------
function drawHamster(c, { fur, pose, t, distance, facing, closed, size, mood, stuffed = 0, ease = 1, jump = 0, blanket, sick, cold, acc, thirsty }) {
  const K = kit(c), cream = '#fdf4e4', pink = '#f4b4b4', hi = shade(fur, .2), dark = shade(fur, -.16);
  const walk = pose === 'walk' || pose === 'run', run = pose === 'run', air = pose === 'jump';
  const lw = pose === 'lie' || pose === 'nap' ? Math.max(0, Math.min(1, ease)) : 0, stand = pose === 'stand', eat = pose === 'crouch';
  const ph = distance / (run ? 3 : 2.4), bob = walk ? Math.abs(Math.sin(ph)) * 1.8 : 0, breathe = Math.sin(t / (pose === 'nap' ? 700 : 450)) * .6;
  const cheek = 8 + 8 * stuffed, back = facing === 'back', front = facing === 'front' || back, side = !front;
  c.translate(0, 44 / size - 44);
  // Silhueta única: primeiro todos os contornos, depois os preenchimentos por cima.
  const shapes = [];
  const E = (x, y, rx, ry, f) => shapes.push([x, y, rx, ry, f]);
  const sq = 1 - .14 * lw;                                  // deitado: corpo achata
  c.save(); c.translate(0, 44); c.scale(1 + .08 * lw, sq + breathe * .01); c.translate(0, -44 - bob);
  // patinhas (por baixo do corpo)
  const feet = side
    ? [[16, Math.sin(ph) * 5, Math.max(0, Math.cos(ph)) * 4], [-14, -Math.sin(ph) * 5, Math.max(0, -Math.cos(ph)) * 4]]
    : [[-12, 0, walk ? Math.max(0, Math.sin(ph)) * 4 : 0], [12, 0, walk ? Math.max(0, -Math.sin(ph)) * 4 : 0]];
  for (const [fx, dx, up] of feet) { if (lw > .6 || stand) continue; K.oval(fx + dx, 42 - up - (air ? 3 : 0), 7, 4, back && up > 1 ? pink : dark, INK); if (!back) K.rect(fx + dx - 4, 42 - up, 8, 2, pink); }
  if (side) {
    E(-6, 23, 30, 20, fur); E(15, stand ? -6 : 1, 26, 22, fur);
    E(3, -18, 8.5, 8, fur); E(27, -18, 8.5, 8, fur);
    E(4 - stuffed * 2, 11, cheek, cheek * .85, cream); E(27 + stuffed * 2, 11, cheek, cheek * .85, cream);
  } else {
    E(0, stand ? 20 : 25, 27, stand ? 22 : 19, fur); E(0, stand ? -10 : 0, 27, 23, fur);
    E(-18, stand ? -29 : -19, 8.5, 8, fur); E(18, stand ? -29 : -19, 8.5, 8, fur);
    if (!back) { E(-19 - stuffed * 4, stand ? 0 : 10, cheek, cheek * .85, cream); E(19 + stuffed * 4, stand ? 0 : 10, cheek, cheek * .85, cream); }
  }
  c.lineJoin = 'round';
  for (const [x, y, rx, ry] of shapes) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); }
  for (const [x, y, rx, ry, f] of shapes) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = f; c.fill(); }
  // Pelagem: costas um pouco mais escuras, barriga e rosto claros.
  const hx = side ? 15 : 0, hy = side ? (stand ? -6 : 1) : (stand ? -10 : 0);
  if (side) { K.oval(-10, 12, 20, 6, dark); K.oval(-12, 9, 10, 3, hi); K.oval(4, 31, 21, 10, cream); }
  else if (!back) K.oval(0, stand ? 26 : 31, 17, stand ? 14 : 10, cream);
  else K.oval(0, 30, 3.5, 3, hi, INK);                       // rabinho
  { const O = outfitOf(acc); if (O) { if (side) COAT(c, ellPath(-6, 23, 30, 20), -37, 21, 25, 44, O, false); else COAT(c, ellPath(0, stand ? 20 : 25, 27, stand ? 22 : 19), -28, stand ? 13 : 22, 28, 45, O, !back); } }
  if (blanket) quilt(c, [[-29, 11], [13, 11], [17, 32], [-31, 32]]);
  // Rosto
  const ex = side ? [hx - 9, hx + 9] : [-10, 10], eyeY = hy - 5;
  for (const s of [-1, 1]) K.oval((side ? hx : 0) + s * (side ? 12 : 18), hy - 19, 4.5, 4.2, back ? dark : pink);
  if (back) { K.rect(-2, hy - 21, 4, 12, dark); ACC(c, acc, hx, hy - 22, hy + 16, 24, true); c.restore(); return; }
  K.oval(hx, hy + 8, 16 + stuffed * 3, 10, cream);
  K.oval(hx, hy - 13, 11, 4.5, hi); K.rect(hx - 2, hy - 22, 4, 8, dark);
  const shut = closed || lw > .5;
  for (const x of ex) {
    if (shut) { K.rect(x - 4, eyeY, 8, 2, '#3b2e2a'); continue; }
    K.oval(x, eyeY, 5, 5.8, '#231b18'); K.rect(x - 3, eyeY - 4, 3, 3, '#ffffff'); K.rect(x + 1, eyeY + 1, 2, 2, '#ffffff');
    if (mood === 'happy' && !sick && !cold) K.rect(x - 6, eyeY + 3, 12, 4, fur);
    if (mood === 'sad' || sick) K.rect(x - 6, eyeY - 7, 12, 4, fur);
  }
  K.rect(hx - 21, hy + 2, 6, 3, '#f3a3a6'); K.rect(hx + 15, hy + 2, 6, 3, '#f3a3a6');
  K.oval(hx, hy + 3 + (Math.sin(t / 70) > .5 ? .8 : 0), 3, 2.2, '#e98f99');
  K.stroke([[hx, hy + 5], [hx, hy + 7]], 1.3, INK);
  if (sick || cold) K.stroke([[hx - 4, hy + 10], [hx, hy + 8], [hx + 4, hy + 10]], 1.3, INK);
  else K.stroke([[hx - 5, hy + 7], [hx - 2.5, hy + 9.5], [hx, hy + 7], [hx + 2.5, hy + 9.5], [hx + 5, hy + 7]], 1.3, INK);
  if (thirsty && !closed) THIRST(K.rect, Math.round(hx), Math.round(hy + 8), t, .8, ex.map(x => [Math.round(x - 6), Math.round(eyeY - 6), 12, 12]), fur, Math.round(hx + 22), Math.round(hy - 20));
  for (const s of [-1, 1]) { K.stroke([[hx + s * 6, hy + 4], [hx + s * 18, hy + 1]], 1, '#b79c86'); K.stroke([[hx + s * 6, hy + 6], [hx + s * 18, hy + 7]], 1, '#b79c86'); }
  // Mãozinhas: juntas no peito quando parado; esfregando o rosto na higiene; esticada para a bolinha.
  if (pose === 'reach') { const [px, py] = reachPath(t, [20, 30], [34, 18], [44, 34], [47, 36]); K.stroke([[22, 24], [px, py]], 7, INK); K.stroke([[22, 24], [px, py]], 4, fur); K.oval(px, py, 4.5, 3.6, pink, INK); }
  else if (pose === 'groom') { const w = Math.sin(t / 140) * 3; for (const s of [-1, 1]) K.oval(hx + s * 5 + w * s, hy + 4 - Math.abs(w), 4, 3.4, pink, INK); }
  else if (!walk && !air && lw < .5) { for (const s of [-1, 1]) K.oval(hx + s * 5, hy + 19, 4, 3.2, pink, INK); if (stuffed > 0 || eat) K.rect(hx - 3, hy + 15, 6, 4, '#c8964f'); }
  ACC(c, acc, hx, hy - 22, hy + 16, 24);
  if (pose === 'purr' || pose === 'love') { for (let i = 0; i < 3; i++) { const u = (t / 1100 + i / 3) % 1, xx = hx - 12 + i * 12, yy = -40 - u * 18; c.globalAlpha = 1 - u; K.rect(xx - 4, yy, 3, 3, '#e99a9d'); K.rect(xx + 1, yy, 3, 3, '#e99a9d'); K.rect(xx - 4, yy + 3, 8, 3, '#e99a9d'); K.rect(xx - 2, yy + 6, 4, 3, '#e99a9d'); } c.globalAlpha = 1; }
  c.restore();
}


// ---------------------------------------------------------------------------
// Acessórios da loja, desenhados no sistema de coordenadas da cabeça de cada
// espécie (acompanham todos os movimentos). top/bottom: topo e queixo; w: meia largura.
// ---------------------------------------------------------------------------
// Acessórios combinados: um por região — pescoço, cabeça e enfeite (laço/flor). Vários vêm separados por vírgula.
export const ACC_SLOT = { plumas: 'head', colar: 'neck', chapeu: 'head', gorro: 'head', festa: 'head', coroa: 'head', bone: 'head', laco: 'deco', flor: 'deco', cachecol: 'neck', gravata: 'neck', bandana: 'neck', capacete: 'head', capacete_ouro: 'head', oculos: 'deco', medalha: 'neck', roupa_branca: 'neck', roupa_vermelha: 'neck', roupa_preta: 'neck', tiara_ny: 'head', oculos_ny: 'deco' };
const SLOT_ORDER = { neck: 0, head: 1, deco: 2 };
// Detalhes de fase no rosto (chamado junto dos acessórios, que já sabem onde fica a cabeça):
// filhote ganha um tufinho de pelo no alto da cabeça; adulto (gato, raposa, coelho, hamster) ganha bigodes.
function FACE(c, cx, top, bottom, w, back) {
  if (back) return;
  const K = kit(c);
  if (AGE === 0 && SPECIES !== 'bird') {
    c.save(); c.translate(cx, top + 3);
    K.poly([[-6, 2], [-3, -6], [0, 2]], FUR, INK, 1.2); K.poly([[-1, 2], [3, -8], [6, 2]], FUR, INK, 1.2); K.rect(-6, 1, 12, 3, FUR);
    c.restore();
  }
  if (AGE === 2 && (SPECIES === 'cat' || SPECIES === 'fox' || SPECIES === 'rabbit' || SPECIES === 'hamster')) {
    const my = bottom - (bottom - top) * .3;
    c.save(); c.globalAlpha = .75;
    for (const s of [-1, 1]) for (const [dy, dy2] of [[-2, -5], [1, 1], [4, 7]]) K.stroke([[cx + s * w * .5, my + dy], [cx + s * w * 1.02, my + dy2]], 1, INK);
    c.restore();
  }
}
function ACC(c, acc, cx, top, bottom, w, back = false) { FACE(c, cx, top, bottom, w, back); ACC0(c, acc, cx, top, bottom, w, back); }
function ACC0(c, acc, cx, top, bottom, w, back = false) {
  if (!acc) return;
  if (acc.includes(',')) { for (const a of acc.split(',').filter(Boolean).sort((x, y) => (SLOT_ORDER[ACC_SLOT[x.split('|')[0]]] ?? 1) - (SLOT_ORDER[ACC_SLOT[y.split('|')[0]]] ?? 1))) ACC0(c, a, cx, top, bottom, w, back); return; }
  // Itens criados no painel: "modelo|#cor" reaproveita o desenho com outra cor.
  let tint = null; if (acc.includes('|')) [acc, tint] = acc.split('|');
  const T = d => tint || d, D = d => tint ? shade(tint, -.22) : d;
  const K = kit(c);
  w = Math.max(w, 30);   // cabeças pequenas (morcego, calopsita, hamster) também mostram bem o acessório
  c.save();
  if (acc === 'chapeu') {
    c.translate(cx + w * .12, top + 3); c.rotate(-.12);
    K.oval(0, 0, w * .62, 3.6, D('#4f4366'), INK);
    K.poly([[-w * .34, 0], [w * .34, 0], [w * .3, -16], [-w * .3, -16]], T('#5d5078'));
    K.rect(-w * .34, -5, w * .68, 4, '#d0524a');
    if (!back) K.rect(w * .12, -5, 4, 4, '#f2c14e');
  } else if (acc === 'gorro') {
    c.translate(cx + w * .08, top + 4); c.rotate(-.18);
    K.poly([[-w * .5, 0], [w * .45, 0], [w * .2, -12], [w * .62, -18], [w * .58, -14], [w * .05, -16]], T('#d23b3b'));
    K.rect(-w * .55, -3, w * 1.05, 6, '#fbf7f0'); K.oval(w * .64, -17, 4, 4, '#fbf7f0', INK);
  } else if (acc === 'festa') {                         // chapéu de festa de Ano Novo: cone listrado com pompom
    c.translate(cx + w * .1, top + 3); c.rotate(-.14);
    const b = w * .3, H = 24;
    K.poly([[-b, 0], [b, 0], [0, -H]], T('#7b5cd6'));
    c.save(); c.beginPath(); c.moveTo(-b, 0); c.lineTo(b, 0); c.lineTo(0, -H); c.closePath(); c.clip();
    for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#f6c945' : '#ff6b8b'; c.beginPath(); const y = -4 - i * 6; c.moveTo(-b, y + 2); c.lineTo(b, y - 3); c.lineTo(b, y - 6); c.lineTo(-b, y - 1); c.closePath(); c.fill(); }
    c.restore(); K.stroke([[-b, 0], [b, 0], [0, -H], [-b, 0]], 2.5, INK);
    if (!back) for (const [x, y, col] of [[-b * .35, -6, '#fff'], [b * .2, -13, '#7fd6ff']]) K.rect(x, y, 2, 2, col);
    K.oval(0, -H - 2, 4, 4, '#f6c945', INK); K.rect(-b - 1, -2, b * 2 + 2, 3, D('#5a3fb0'));
  } else if (acc === 'plumas') {                       // tiara de plumas de Carnaval
    c.translate(cx, top + 4);
    for (const [a, col] of [[-.7, '#ff6b8b'], [-.35, '#ffd75e'], [0, '#7fd6ff'], [.35, '#9cf07a'], [.7, '#c99bff']]) { c.save(); c.rotate(a); K.oval(0, -12, 3.6, 10, T(col), INK); K.rect(-.5, -19, 1, 12, 'rgba(255,255,255,.6)'); c.restore(); }
    K.rect(-w * .42, -2, w * .84, 4, D('#f2c14e')); for (let k = -2; k <= 2; k++) K.oval(k * w * .17, 0, 1.6, 1.6, '#fff8d8');
  } else if (acc === 'colar') {                        // colar havaiano de flores
    c.translate(cx, bottom - 2);
    const n = back ? 7 : 9; for (let k = 0; k < n; k++) { const u = k / (n - 1), x = (u - .5) * w * 1.6, y = back ? 0 : Math.sin(u * Math.PI) * 7; K.oval(x, y, 3.4, 3.4, T(['#ff6b8b', '#ffd75e', '#c99bff', '#ff9a4a'][k % 4]), INK); K.oval(x, y, 1.2, 1.2, '#fff8d8'); }
  } else if (acc === 'capacete' || acc === 'capacete_ouro') {   // capacete de corrida (prêmio da corrida de kart)
    const gold = acc === 'capacete_ouro';
    c.translate(cx, top + 6);
    const r = w * .52;
    c.beginPath(); c.moveTo(-r, 2); c.quadraticCurveTo(-r, -r * 1.05, 0, -r * 1.08); c.quadraticCurveTo(r, -r * 1.05, r, 2); c.closePath();
    c.fillStyle = T(gold ? '#f2c14e' : '#e8463c'); c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    c.save(); c.clip(); c.fillStyle = gold ? '#fff3c4' : '#fbf7f0'; c.fillRect(-3.5, -r * 1.2, 7, r * 1.4); c.restore();
    K.rect(-r - 1, -1, r * 2 + 2, 4, D(gold ? '#c9952a' : '#b8322b'));
    if (!back) { K.oval(r * .45, -r * .45, 3, 2, 'rgba(255,255,255,.75)'); if (gold) K.oval(-r * .5, -r * .5, 3.2, 3.2, '#fff', INK); }
  } else if (acc === 'oculos') {                   // óculos de piloto no alto da cabeça
    c.translate(cx, top + 5);
    K.rect(-w * .62, -1.5, w * 1.24, 3, '#5a4636');
    if (!back) for (const s of [-1, 1]) { K.oval(s * w * .22, 0, 6, 5, T('#7fc6e8'), INK); K.oval(s * w * .22 - 2, -2, 1.8, 1.4, 'rgba(255,255,255,.85)'); }
    else K.oval(0, 0, 4, 3, '#5a4636');
  } else if (acc === 'coroa') {
    c.translate(cx, top + 1);
    K.poly([[-w * .46, 0], [w * .46, 0], [w * .48, -15], [w * .24, -7], [0, -19], [-w * .24, -7], [-w * .48, -15]], T('#f6c945'), INK);
    K.rect(-w * .42, -4, w * .84, 3, D('#d9a521'));
    if (!back) { K.oval(0, -8, 3, 3, '#e05a6a', INK); K.oval(-w * .27, -4, 2, 2, '#5aa7e0'); K.oval(w * .27, -4, 2, 2, '#5aa7e0'); }
  } else if (acc === 'laco') {
    c.translate(cx + w * .55, top + 6); c.rotate(.25);
    K.poly([[0, 0], [-9, -6], [-9, 6]], T('#f07aa3')); K.poly([[0, 0], [9, -6], [9, 6]], T('#f07aa3'));
    K.oval(0, 0, 3, 3, D('#d95a88'), INK);
  } else if (acc === 'cachecol') {
    c.translate(cx, bottom - 2);
    K.poly([[-w * .85, -3], [w * .85, -3], [w * .8, 4], [-w * .8, 4]], T('#d0524a'));
    for (let k = -2; k <= 2; k++) K.rect(k * w * .32 - 2, -3, 3, 7, '#f6e3b4');
    if (!back) { K.poly([[w * .35, 2], [w * .55, 2], [w * .6, 15], [w * .38, 15]], T('#d0524a')); K.rect(w * .38, 13, w * .22, 3, '#f6e3b4'); }
  } else if (acc === 'bone') {                     // boné com aba
    c.translate(cx, top + 4);
    K.poly([[-w * .46, 0], [w * .46, 0], [w * .38, -9], [w * .14, -13], [-w * .14, -13], [-w * .38, -9]], T('#3f7fc9'));
    K.rect(-w * .46, -2, w * .92, 3, D('#2f63a3'));
    if (!back) { K.poly([[w * .2, -1], [w * .85, 1], [w * .8, 4], [w * .2, 2]], D('#2f63a3')); K.oval(0, -8, 3, 3, '#f2c14e', INK); }
    K.rect(-1.5, -14, 3, 2, D('#2f63a3'));
  } else if (acc === 'flor') {                     // flor presa na orelha
    c.translate(cx - w * .5, top + 5);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - .3; K.oval(Math.cos(a) * 5, Math.sin(a) * 5, 4, 4, T('#f7a8c4'), INK); }
    K.oval(0, 0, 2.6, 2.6, '#f6d34a', INK); K.poly([[2, 4], [7, 9], [5, 10], [1, 5]], '#5f9e4a');
  } else if (acc === 'medalha') {                  // medalha de 7 dias seguidos: fitinha e medalha dourada com estrela
    c.translate(cx, bottom - 1);
    if (!back) { K.poly([[-7, -3], [-2, -3], [1, 6], [-4, 6]], T('#3f7fd9'), INK); K.poly([[7, -3], [2, -3], [-1, 6], [4, 6]], T('#d94b5e'), INK);
      K.oval(0, 9, 6.2, 6.2, '#f2c14e', INK); K.oval(0, 9, 4.2, 4.2, '#ffd970');
      K.poly([[0, 5.6], [1, 8], [3.4, 8.2], [1.6, 9.7], [2.2, 12], [0, 10.7], [-2.2, 12], [-1.6, 9.7], [-3.4, 8.2], [-1, 8]], '#c98a1b'); K.rect(-2.6, 6.8, 1.2, 1.2, '#fff6c8'); }
    else K.rect(-w * .6, -2, w * 1.2, 3, T('#3f7fd9'));
  } else if (acc === 'gravata') {                  // gravatinha borboleta no pescoço
    c.translate(cx, bottom - 1);
    if (!back) { K.poly([[0, 0], [-11, -7], [-11, 7]], T('#d9455f'), INK); K.poly([[0, 0], [11, -7], [11, 7]], T('#d9455f'), INK); K.rect(-9, -1, 3, 2, '#f7a1b2'); K.rect(6, -1, 3, 2, '#f7a1b2'); K.oval(0, 0, 3, 3.2, '#f2c14e', INK); }
    else K.rect(-w * .6, -2, w * 1.2, 3, T('#d9455f'));
  } else if (acc === 'roupa_branca' || acc === 'roupa_vermelha' || acc === 'roupa_preta') {   // roupinha de Réveillon: golinha e capinha com brilhos dourados
    const [a, b, s2] = { roupa_branca: ['#fbf8f1', '#e3dccd', '#f2c14e'], roupa_vermelha: ['#d63b3b', '#a92a2c', '#f2c14e'], roupa_preta: ['#2f2c35', '#1d1b22', '#f2c14e'] }[acc];
    c.translate(cx, bottom - 3);
    if (back) { K.poly([[-w * .9, -2], [w * .9, -2], [w * 1.05, 22], [-w * 1.05, 22]], T(a), INK, 1.5); for (let k = 0; k < 7; k++) K.rect(-w * .8 + k * w * .27, 6 + (k % 2) * 7, 2, 2, s2); }
    else {
      K.poly([[-w * .95, -2], [w * .95, -2], [w * .75, 8], [w * .3, 13], [0, 9], [-w * .3, 13], [-w * .75, 8]], T(a), INK, 1.5);   // golinha
      K.poly([[-w * .6, 1], [w * .6, 1], [w * .5, 5], [-w * .5, 5]], D(b));
      K.rect(-w * .9, -3, w * 1.8, 3, s2);                                               // faixa dourada
      for (const [x, y] of [[-w * .55, 5], [w * .5, 4], [-w * .2, 8], [w * .2, 9]]) { K.rect(x - 1, y - 1, 3, 1, '#fff3b0'); K.rect(x, y - 2, 1, 3, '#fff3b0'); }   // brilhos
      K.oval(0, 8, 3, 3, s2, INK);                                                       // botãozinho dourado
    }
  } else if (acc === 'tiara_ny') {                  // tiara de Ano Novo com duas estrelinhas em molinhas
    c.translate(cx, top + 4);
    K.poly([[-w * .55, 1], [w * .55, 1], [w * .5, -3], [-w * .5, -3]], T('#f2c14e'), INK, 1.2);
    for (const sx of [-1, 1]) {
      K.stroke([[sx * w * .25, -2], [sx * w * .3, -8], [sx * w * .22, -13], [sx * w * .32, -18]], 1.4, '#8a7a6a');
      const x = sx * w * .32, y = -21; K.poly([[x, y - 6], [x + 2, y - 2], [x + 6, y - 1.5], [x + 3, y + 1.5], [x + 4, y + 6], [x, y + 3.5], [x - 4, y + 6], [x - 3, y + 1.5], [x - 6, y - 1.5], [x - 2, y - 2]], sx < 0 ? '#f2c14e' : '#dfe6ee', INK, 1.2);
    }
  } else if (acc === 'oculos_ny') {                 // óculos de festa em forma de estrela, dourados
    if (back) { c.restore(); return; }
    c.translate(cx, top + (bottom - top) * .42);
    for (const sx of [-1, 1]) { const x = sx * w * .3, y = 0; K.poly([[x, y - 8], [x + 2.6, y - 2.6], [x + 8, y - 2], [x + 4, y + 2], [x + 5.2, y + 8], [x, y + 4.8], [x - 5.2, y + 8], [x - 4, y + 2], [x - 8, y - 2], [x - 2.6, y - 2.6]], T('#f2c14e'), INK, 1.2); K.oval(x, y, 3, 3, '#3a3550'); K.rect(x - 2, y - 2, 1.5, 1.5, '#ffffff'); }
    K.rect(-w * .12, -1, w * .24, 2, T('#f2c14e'));
  } else if (acc === 'bandana') {                  // bandana triangular no pescoço
    c.translate(cx, bottom - 3);
    K.poly([[-w * .8, -2], [w * .8, -2], [w * .75, 3], [-w * .75, 3]], T('#d94f4f'));
    if (!back) { K.poly([[-w * .55, 2], [w * .55, 2], [0, 15]], T('#d94f4f'), INK); for (const [x, y] of [[-w * .25, 5], [w * .2, 6], [0, 10]]) K.oval(x, y, 1.4, 1.4, '#fbf1d8'); }
  }
  c.restore();
}
