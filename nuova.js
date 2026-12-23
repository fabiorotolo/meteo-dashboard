// ========================
// GRAFICA NUOVA DEL METEO (soft UI liquida)
// ========================
// I dati arrivano da meteo-dati.js; qui c'e' solo il disegno.
{
const $=i=>document.getElementById(i),TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const calm=matchMedia('(prefers-reduced-motion:reduce)'),it=(n,d=1)=>n.toFixed(d).replace('.',',').replace('-','−');
const hm=d=>d?d.toLocaleTimeString('it',{hour:'2-digit',minute:'2-digit'}):'--:--';

/* come si disegna ogni previsione: c nuvola, r pioggia, z fulmine, w neve, g brina */
const SC={sun:{c:0},partly:{c:.75},cloud:{c:1},rain:{c:1,r:1},storm:{c:1.1,r:1,z:1},snow:{c:1,w:1},ice:{c:.65,g:1}};
let sc='partly',met='t',rng='1d',fine=null; // fine = null: adesso; altrimenti la data a cui si e' tornati indietro
const RG=RANGE_HOURS,NM={'1h':'ultima ora','3h':'3 ore','6h':'6 ore','12h':'12 ore','1d':'24 ore','1w':'7 giorni','1m':'30 giorni','1y':'un anno'};
const MET={t:{n:'Temperatura',s:[['ti','--int','dentro'],['te','--ext','fuori']],u:'°',d:1,min:2},u:{n:'Umidità',s:[['ui','--int','dentro'],['ue','--ext','fuori']],u:'%',d:0,min:8},p:{n:'Pressione',s:[['p','--int','']],u:' hPa',d:1,min:3}};

let G=null,V=null,SETT=null,prev=null,AS=astri(new Date); // G: ultime 24 ore; V: periodo del grafico; AS: sole e luna
const ult=k=>G&&G[k].at(-1)||null;

const VISTE=['adesso','grafici','confronto','consumi','dati'];
/* ---- Il cuore dell'effetto: contorno unico di più forme che si fondono ----
   shapes: {x,y,w,h,r} (centro, mezza larghezza, mezza altezza, raggio); k = quanto sono "appiccicose" */
let F=new Float32Array(1),N=new Int32Array(1),X=new Float32Array(1),Y=new Float32Array(1);
const SEG=[[],[3,2],[2,1],[3,1],[1,0],[3,2,1,0],[2,0],[3,0],[0,3],[0,2],[0,3,2,1],[0,1],[1,3],[1,2],[2,3],[]];
function goo(path,shapes,k,w,h,c,pad){
  const W=Math.ceil((w+2*pad)/c)+1,H=Math.ceil((h+2*pad)/c)+1,n=W*H;
  if(F.length<n){F=new Float32Array(n);N=new Int32Array(2*n);X=new Float32Array(2*n);Y=new Float32Array(2*n)}
  N.fill(-1,0,2*n);
  for(let j=0,q=0;j<H;j++)for(let i=0;i<W;i++,q++){
    const px=i*c-pad,py=j*c-pad;let d=1e4;
    for(const s of shapes){const ax=Math.abs(px-s.x)-s.w+s.r,ay=Math.abs(py-s.y)-s.h+s.r;
      const e=Math.min(Math.max(ax,ay),0)+Math.hypot(Math.max(ax,0),Math.max(ay,0))-s.r;
      const m=k>0?Math.max(k-Math.abs(d-e),0)/k:0;d=Math.min(d,e)-m*m*k/4}
    F[q]=d}
  for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){
    const q=j*W+i,a=F[q],b=F[q+1],d=F[q+W],e=F[q+W+1],s=SEG[(a<0)*8+(b<0)*4+(e<0)*2+(d<0)];
    for(let g=0;g<s.length;g+=2){const id=x=>x==0?2*q:x==1?2*q+3:x==2?2*(q+W):2*q+1,o=s[g],f=id(o);
      N[f]=id(s[g+1]);
      X[f]=(o==0?i+a/(a-b):o==2?i+d/(d-e):o==1?i+1:i)*c-pad;
      Y[f]=(o==1?j+b/(b-e):o==3?j+a/(a-d):o==2?j+1:j)*c-pad}}
  for(let f=0;f<2*n;f++)if(N[f]>=0){const L=[];let g=f;while(g>=0&&N[g]>=0){L.push(g);const t=N[g];N[g]=-1;g=t}
    const m=L.length;if(m<3)continue;const mx=i=>(X[L[i]]+X[L[(i+1)%m]])/2,my=i=>(Y[L[i]]+Y[L[(i+1)%m]])/2;
    path.moveTo(mx(m-1),my(m-1));for(let i=0;i<m;i++)path.quadraticCurveTo(X[L[i]],Y[L[i]],mx(i),my(i));path.closePath()}
  return path}

/* ---- Schede ---- */
const stage=$('stage'),cv=$('goo'),cx=cv.getContext('2d'),PAD=40;let view='',from=null,t0=0,moving=false,shown=0;
const dpr=()=>Math.min(2,devicePixelRatio||1);
const rects=v=>[...$(v).querySelectorAll('.card')].map(e=>{const w=e.offsetWidth/2,h=e.offsetHeight/2;return{x:e.offsetLeft+w,y:e.offsetTop+h,w,h,r:Math.min(w,h,32)}});
function paint(shapes,k){
  const D=dpr(),w=stage.offsetWidth,h=stage.offsetHeight,cw=Math.round((w+2*PAD)*D),ch=Math.round((h+2*PAD)*D);
  if(cv.width!=cw||cv.height!=ch){cv.width=cw;cv.height=ch;cv.style.width=w+2*PAD+'px';cv.style.height=h+2*PAD+'px'}
  const p=new Path2D;
  if(k>0)goo(p,shapes,k,w,h,5,PAD);
  else for(const s of shapes){const x=s.x-s.w,y=s.y-s.h,X=s.x+s.w,Y=s.y+s.h,r=s.r;p.moveTo(x+r,y);p.arcTo(X,y,X,Y,r);p.arcTo(X,Y,x,Y,r);p.arcTo(x,Y,x,y,r);p.arcTo(x,y,X,y,r);p.closePath()}
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cw,ch);cx.setTransform(D,0,0,D,PAD*D,PAD*D);
  cx.fillStyle=col.bg;cx.shadowBlur=28*D;
  cx.shadowColor=col.hi;cx.shadowOffsetX=cx.shadowOffsetY=-9*D;cx.fill(p);
  cx.shadowColor=col.lo;cx.shadowOffsetX=cx.shadowOffsetY=11*D;cx.fill(p);cx.shadowColor='transparent'}
let col={};
function colors(){const e=document.createElement('i');document.body.append(e);for(const k of['bg','hi','lo']){e.style.color=`var(--${k})`;col[k]=getComputedStyle(e).color}e.remove()}
const inE=x=>x*x*(3-2*x),back=x=>{x=clamp(x);return 1+2.1*(x-1)**3+1.1*(x-1)**2};
const IN=520,HOLD=60,OUT=900;
function step(now){
  const B0=rects(view),nB=Math.max(B0.length,from?.length||0),pieno=a=>[...a,...Array(nB-a.length).fill(a.at(-1))],B=pieno(B0),w=stage.offsetWidth,h=stage.offsetHeight,t=now-t0,cX=w/2,cY=Math.min(h*.42,300);
  if(t>=IN+HOLD+OUT){moving=false;paint(B0,0);return}
  const drop=B.map((_,i)=>{const a=now/420+i*1.25,R=i?24:48,d=i?34+6*Math.sin(now/300+i):0;return{x:cX+Math.cos(a)*d,y:cY+Math.sin(a)*d,w:R+(i?0:4*Math.sin(now/170)),h:R-(i?0:4*Math.sin(now/170)),r:R-4}});
  const S=B.map((b,i)=>{let a,c,e;
    if(t<IN+HOLD){a=from?from[i]:drop[i];c=drop[i];e=inE(clamp((t-(5-i)*50)/(IN-150)))}
    else{a=drop[i];c=b;e=back((t-IN-HOLD-i*70)/(OUT-400))}
    const o={};for(const p in b)o[p]=mix(a[p],c[p],e);o.w=Math.max(4,o.w);o.h=Math.max(4,o.h);o.r=clamp(o.r,2,Math.min(o.w,o.h));return o});
  const k=46*Math.min(from?clamp(t/220):1,clamp((IN+HOLD+OUT-t)/420))+.01;
  paint(S,k);
  if(t>IN+HOLD+OUT*.6)reveal()}
function reveal(){if(!shown){shown=1;$(view).classList.add('on')}}
function go(v,force){if(v==view&&!force||moving&&!force)return;
  from=view?rects(view):null;const nv=rects(v).length;if(from)while(from.length<nv)from.push(from.at(-1));view=v;if(v=='consumi'){eT0=performance.now();setTimeout(()=>caricaConsumi(true))}if(v=='dati')setTimeout(()=>caricaDati(true));shown=0;
  document.querySelectorAll('.view').forEach(e=>e.classList.remove('on'));
  hot=null;mark($('tabs'),Math.min(3,VISTE.indexOf(v)),4);$('tabs').classList.toggle('fuori',v=='dati');[...$('tabs').querySelectorAll('button')].forEach(b=>b.setAttribute('aria-current',b.dataset.v==v));
  render();if(calm.matches){paint(rects(v),0);reveal();return}
  t0=performance.now()-(from?0:IN-100);moving=true;kick();setTimeout(()=>{reveal()},IN+HOLD+OUT)}
function mark(box,i,n){const m=box.querySelector('.mark'),o=+m.dataset.i||0;m.dataset.i=i;m.classList.toggle('r',i>o);m.classList.toggle('l',i<o);
  m.style.left=`calc(5px + (100% - 10px)*${i/n})`;m.style.right=`calc(5px + (100% - 10px)*${1-(i+1)/n})`}




/* luna: forma e nome dalla stessa fase */
let lum=AS.fase;
function luna(){lum=AS.fase;const ill=AS.illuminata;
  $('mN').textContent=ill>.985?'Piena':ill<.015?'Nuova':Math.abs(lum-.25)<.03?'Primo quarto':Math.abs(lum-.75)<.03?'Ultimo quarto':lum<.5?'Crescente':'Calante';$('mI').textContent=Math.round(ill*100)+'%';
  const k=Math.cos(lum*TAU)*26,s=lum<.5;$('moon').innerHTML=`<circle r="26" fill="var(--grid)"/><path d="M0 -26A26 26 0 0 ${s?1:0} 0 26A${Math.abs(k)} 26 0 0 ${(k>0)==s?0:1} 0 -26Z" fill="light-dark(#fff8e4,#e9e4d2)"/><g fill="#0002"><circle cx="-7" cy="-8" r="5"/><circle cx="8" cy="4" r="6"/><circle cx="-6" cy="11" r="3.5"/></g>`;
  $('mS').textContent='↑'+hm(AS.luna?.sorge);$('mT').textContent='↓'+hm(AS.luna?.tramonta);$('alba').textContent='Alba '+hm(AS.alba);$('tram').textContent='Tramonto '+hm(AS.tramonto)}
/* i colori del cielo sono tarati su alba 7:27 e tramonto 16:34: l'ora vera si riporta su quella scala, cosi' valgono tutto l'anno */
const oraCielo=d=>{const o=x=>x.getHours()+x.getMinutes()/60,h=o(d),a=o(AS.alba),t=o(AS.tramonto);return h<a?h/a*7.45:h<t?7.45+(h-a)/(t-a)*9.12:16.57+(h-t)/(24-t)*7.43};

/* ---- Cielo: tempo previsto, sole e luna al loro posto reale ---- */
const SK=[[0,[14,24,52],[44,58,104]],[6.8,[30,44,86],[112,98,138]],[8.1,[58,104,168],[250,178,130]],[10.5,[34,108,184],[124,186,230]],[14.6,[34,108,184],[124,186,230]],[16.6,[62,78,142],[255,146,92]],[18.1,[24,34,72],[70,70,120]],[24,[14,24,52],[44,58,104]]];
const sky=$('sky'),sx=sky.getContext('2d'),cur={c:0,r:0,w:0};
function drawSky(now){const D=dpr(),w=sky.clientWidth,h=sky.clientHeight,S=SC[sc];if(!w)return;
  if(sky.width!=(w*D|0)||sky.height!=(h*D|0)){sky.width=w*D|0;sky.height=h*D|0}sx.setTransform(D,0,0,D,0,0);
  const d=new Date,H=oraCielo(d);let i=1;while(SK[i][0]<H)i++;const A=SK[i-1],B=SK[i],f=(H-A[0])/(B[0]-A[0]),day=clamp(Math.min(H-7,17.6-H)),wet=Math.min(.6,cur.c*(S.z?.6:.45));
  const rgb=n=>`rgb(${A[n].map((v,j)=>Math.round(mix(mix(mix(v,B[n][j],f),[196,206,208][j],.16*day),[70,86,106][j]*mix(.5,1,day),wet))).join()})`;
  let g=sx.createLinearGradient(0,0,0,h);g.addColorStop(0,rgb(1));g.addColorStop(1,rgb(2));sx.fillStyle=g;sx.fillRect(0,0,w,h);
  if(day<1){sx.fillStyle='#fff';for(let j=0;j<30;j++){sx.globalAlpha=(1-day)*(1-Math.min(1,cur.c)*.75)*(.35+j%4*.15);sx.beginPath();sx.arc(j*97.3%w,j*53.7%(h*.8),j%3?.9:1.5,0,TAU);sx.fill()}sx.globalAlpha=1}
  const tall=h>w*.8,base=h*(tall?.77:.72),X=p=>mix(w*(tall?.4:.45),w*.94,p),Y=p=>base-Math.sin(p*Math.PI)*h*(tall?.4:.55);
  /* arcobaleno: tutto l'arco tenue, acceso fino a dove è arrivato il sole (di notte la luna) */
  const sun=(d-AS.alba)/(AS.tramonto-AS.alba),mp=AS.luna?(d-AS.luna.sorge)/(AS.luna.tramonta-AS.luna.sorge):2,go=sun>=0&&sun<=1?sun:mp>=0&&mp<=1?mp:0,RB=sx.createLinearGradient(X(0),0,X(1),0);
  ['#ff4d5a','#ff9433','#ffd93b','#4fd97f','#35b0ff','#8f62ff'].forEach((c,i)=>RB.addColorStop(i/5,c));
  const arcTo=(e,lw,st,al,dy=0)=>{sx.globalAlpha=al;sx.strokeStyle=st;sx.lineWidth=lw;sx.lineCap='round';sx.lineJoin='round';sx.beginPath();for(let k=0;k<=60;k++)sx.lineTo(X(e*k/60),Y(e*k/60)+dy);sx.stroke();sx.globalAlpha=1};
  const lw=clamp(h*.055,11,20);arcTo(1,lw+5,'#fff',.22,1.5);arcTo(1,lw+4,'#0a1a2e',.24,-.5);arcTo(1,lw,'#fff',.3);arcTo(1,lw,RB,.68);if(go>.01){arcTo(go,lw,RB,1);arcTo(go,lw*.28,'#fff',.38,-lw*.2)}
  const orb=(p,R,a,b)=>{if(p<0||p>1)return;const x=X(p),y=Y(p),l=sx.createRadialGradient(x,y,R*.6,x,y,R*3);l.addColorStop(0,b+'88');l.addColorStop(1,b+'00');sx.fillStyle=l;sx.fillRect(0,0,w,h);const o=sx.createLinearGradient(x-R,y-R,x+R,y+R);o.addColorStop(0,a);o.addColorStop(1,b);sx.fillStyle=o;sx.beginPath();sx.arc(x,y,R,0,TAU);sx.fill()};
  if(mp>=0&&mp<=1){const x=X(mp),y=Y(mp),R=17,k=Math.cos(lum*TAU),il=(1-k)/2,l=sx.createRadialGradient(x,y,R*.6,x,y,R*3);l.addColorStop(0,'#dfe7fb'+(il>.5?'88':'44'));l.addColorStop(1,'#dfe7fb00');sx.fillStyle=l;sx.fillRect(0,0,w,h);
    sx.save();sx.translate(x,y);sx.shadowColor='#0a1a2e88';sx.shadowBlur=8*D;sx.shadowOffsetY=2*D;sx.fillStyle='#56617f';sx.beginPath();sx.arc(0,0,R,0,TAU);sx.fill();sx.shadowColor='transparent';
    if(lum>=.5)sx.scale(-1,1);const m=sx.createLinearGradient(-R,-R,R,R);m.addColorStop(0,'#fffef6');m.addColorStop(1,'#dcdff0');sx.fillStyle=m;sx.beginPath();sx.arc(0,0,R,-TAU/4,TAU/4);sx.ellipse(0,0,Math.abs(k)*R,R,0,TAU/4,-TAU/4,k>0);sx.closePath();sx.fill();sx.clip();
    sx.fillStyle='#8f97b81f';for(const[a,b,c]of[[-5,-5,3.6],[6,3,4.2],[-3,7,2.6],[4,-9,2.2]]){sx.beginPath();sx.arc(a,b,c,0,TAU);sx.fill()}sx.restore()}
  orb(sun,19,'#ffe7a3','#ff8a3d');
  if(cur.c>.03){const c=Math.min(1.1,cur.c),z=Math.min(1.35,w/360,h/215)*.8,x0=w*(tall?.67:.695)+Math.sin(now/1900)*6,Yb=h*(tall?.6:.5),P=[];
    for(const[a,b,r]of[[-52,8,22],[-22,-9,30],[16,-19,36],[50,2,26],[2,12,24]])P.push({x:x0+a*z*Math.min(1,c),y:Yb+b*z*Math.min(1,c),w:r*z*c,h:r*z*c,r:r*z*c});
    const fall=cur.r,sn=false;if(fall>.05)for(let j=0;j<8;j++){const v=(now/(sn?4200:S.z?950:1500)+[0,.13,.27,.4,.52,.66,.78,.9][j]+j%2*.05)%1,R=(sn?5.5:4.5)*fall*Math.min(1,v/.12);P.push({x:x0+([0,5,2,7,3,6,1,4][j]-3.5)*14*z+(sn?6*Math.sin(now/500+j):0),y:Yb+16*z+(sn?v:v*v)*h*.5,w:R,h:R*(sn?1:1.7),r:R})}
    if(S.z){sx.fillStyle='#ffd75e';sx.beginPath();for(const[a,b]of[[8,14],[-12,52],[2,52],[-6,84],[24,42],[9,42],[20,14]])sx.lineTo(x0+a*z,Yb+b*z);sx.fill()}
    const q=sx.createLinearGradient(0,Yb-54*z,0,h*.95);q.addColorStop(0,day>.4?'#fff':'#cfd8ea');q.addColorStop(.4,S.z?'#8d9bb0':day>.4?'#d0dbe7':'#94a3c2');q.addColorStop(1,sn?'#fff':'#8fcbf8');
    sx.save();sx.shadowColor='#0b1c3555';sx.shadowBlur=14*D;sx.shadowOffsetY=6*D;sx.fillStyle=q;sx.fill(goo(new Path2D,P,11,w,h,4,40));sx.restore()}
  const star=(x,y,R,rot,al,lw)=>{sx.save();sx.globalAlpha=al;sx.translate(x,y);sx.rotate(rot);sx.strokeStyle='#fff';sx.lineWidth=lw;sx.lineCap='round';sx.beginPath();for(let k=0;k<6;k++){sx.rotate(TAU/6);sx.moveTo(0,0);sx.lineTo(R,0);sx.moveTo(R*.58,0);sx.lineTo(R*.88,R*.28);sx.moveTo(R*.58,0);sx.lineTo(R*.88,-R*.28)}sx.stroke();sx.restore()};
  /* neve: fiocchi veri, lenti, ognuno dondola e gira per conto suo; quelli lontani sono puntini */
  if(cur.w>.05){sx.fillStyle='#fff';
    for(let j=0;j<34;j++){const v=(now/(9000+j%5*1400)+j*.5698)%1,x=(j*.7549%1)*w+9*Math.sin(now/1300+j*1.7);sx.globalAlpha=cur.w*.5*Math.min(1,v/.1,(1-v)/.1);sx.beginPath();sx.arc(x,v*h,1.1+j%3*.5,0,TAU);sx.fill()}
    for(let j=0;j<15;j++){const v=(now/(5200+j%4*900)+j*.5698)%1,near=j%3,R=[8.5,6,3][near],x=w*mix(.5,.9,j*.7549%1)+(8+near*3)*Math.sin(now/900+j*2.1),y=h*mix(tall?.62:.52,tall?.84:.8,v),al=cur.w*Math.min(1,v/.12,(1-v)/.3);
      if(near<2)star(x,y,R,now/2600*(j%2?1:-1)+j,al,near?1.3:1.7);else{sx.globalAlpha=al*.95;sx.beginPath();sx.arc(x,y,R,0,TAU);sx.fill()}}
    sx.globalAlpha=1}
  /* ghiaccio: fili d'erba coperti di brina, fermi; luccicano solo le punte */
  if(S.g){const N=Math.round(clamp(w/10,34,68)),tips=[];sx.lineCap='round';
    for(let j=0;j<N;j++){const u=(j*.618034)%1,v=(j*.7549)%1,q=(j*.5698)%1,near=j>N*.45,x=w*mix(.3,1,u),edge=clamp(u/.34),H=h*(near?mix(.3,.46,v):mix(.24,.36,v))*mix(.12,1,inE(edge)),lean=(q-.42)*H*.75,W=(near?3.6:2.4)*clamp(h/230,1,1.5),tx=x+lean,ty=h-H,mx=x+lean*.18,my=h-H*.62;
      const c=sx.createLinearGradient(0,h,0,ty);[[0,'#173a44'],[.42,near?'#2f6670':'#2a5563'],[.68,near?'#8fc3cd':'#6f9fb0'],[1,near?'#ffffff':'#d5e8f2']].forEach(k=>c.addColorStop(...k));
      sx.globalAlpha=mix(.45,1,day)*(near?1:.8);sx.fillStyle=c;sx.beginPath();sx.moveTo(x-W,h+2);sx.quadraticCurveTo(mx-W*.8,my,tx,ty);sx.quadraticCurveTo(mx+W*.8,my,x+W,h+2);sx.fill();
      if(near){sx.strokeStyle='#fff';sx.lineWidth=1.1;sx.beginPath();for(let k=0;k<9;k++){const t=.55+k*.05,i=1-t,px=i*i*x+2*i*t*mx+t*t*tx,py=i*i*h+2*i*t*my+t*t*ty,d=k%2?1:-1,L=(2.2+(j+k)%3*1.3)*clamp(h/230,1,1.4);sx.moveTo(px,py);sx.lineTo(px+d*L,py-L*.7)}sx.globalAlpha*=.85;sx.stroke();tips.push([tx,ty,j])}}
    sx.fillStyle='#fff';for(const[x,y,j]of tips){const p=Math.sin(now/900+j*2.4);if(p<.35)continue;const R=(p-.35)*8.5;sx.globalAlpha=p;sx.beginPath();for(let k=0;k<8;k++){const r=k%2?R*.2:R,t=k*TAU/8;sx.lineTo(x+r*Math.cos(t),y+r*Math.sin(t))}sx.fill()}
    sx.globalAlpha=1}
  g=sx.createLinearGradient(0,h*.55,0,h);g.addColorStop(0,'#0a1a2e00');g.addColorStop(1,'#0a1a2e70');sx.fillStyle=g;sx.fillRect(0,0,w,h)}

/* ---- Il ciclo gira solo quando serve: dopo pochi secondi si ferma, per non scaldare il Raspberry ---- */
let raf=0,until=0,last=0;
function kick(ms=7000){until=Math.max(until,performance.now()+ms);if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
function frame(now){const e=calm.matches?1:1-Math.exp(-Math.min(60,now-last)/260);last=now;const S=SC[sc];cur.c+=(S.c-cur.c)*e;cur.r+=((S.r||0)-cur.r)*e;cur.w+=((S.w||0)-cur.w)*e;
  if(moving)step(now);if(view=='adesso'&&shown)drawSky(calm.matches?500:now);
  if(view=='consumi'&&eM!='w'){if(!shown)eT0=now;else if(now-eT0<3200)provette(now)}
  if(view=='grafici'&&tube()){if(!shown)bT=now;else if(now-bT<3200)bars(now)}
  raf=(moving||now<until&&!calm.matches)?requestAnimationFrame(frame):live()?(setTimeout(()=>requestAnimationFrame(frame),66),1):0}
/* pioggia, neve e ghiaccio non si congelano: continuano a 15 fotogrammi al secondo invece di 60 */
const live=()=>view=='adesso'&&!calm.matches&&(SC[sc].r||SC[sc].w||SC[sc].g);


/* ---- Grafici ---- */
const smooth=p=>p.map((q,i)=>i?`C${(+p[i-1][0]+ +q[0])/2} ${p[i-1][1]} ${(+p[i-1][0]+ +q[0])/2} ${q[1]} ${q[0]} ${q[1]}`:`M${q[0]} ${q[1]}`).join('');
function vuoto(v,w,h){v.innerHTML=`<text x="${w/2}" y="${h/2}" text-anchor="middle">${carico?'Carico i dati…':'Nessun dato in questo periodo'}</text>`;geo=null}
/* raggruppa i punti in n intervalli: media, minimo e massimo di ciascuno */
function gruppi(P,da,a,n){const B=[];for(const p of P){const i=Math.min(n-1,Math.floor((p.x-da)/(a-da)*n));if(i<0)continue;const b=B.at(-1)?.i==i?B.at(-1):(B.push({i,x:0,s:0,n:0,lo:1e9,hi:-1e9}),B.at(-1));b.x+=+p.x;b.s+=p.y;b.n++;b.lo=Math.min(b.lo,p.y);b.hi=Math.max(b.hi,p.y)}
  return B.map(b=>({x:b.x/b.n,y:b.s/b.n,lo:b.lo,hi:b.hi}))}
/* spezza la linea dove mancano dati */
const tratti=(P,max)=>{const T=[];P.forEach((p,i)=>{if(!i||p.x-P[i-1].x>max)T.push([]);T.at(-1).push(p)});return T};
const estremi=P=>P.reduce((e,p)=>[!e[0]||p.y<e[0].y?p:e[0],!e[1]||p.y>e[1].y?p:e[1]],[null,null]);
function spark(svg,keys){const w=svg.clientWidth,h=svg.clientHeight;if(!w||h<8)return;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);const a1=Date.now(),a0=a1-GIORNO,D=keys.map(k=>G?gruppi(G[k[0]],a0,a1,48):[]),all=D.flat().map(p=>p.y);if(!all.length){svg.innerHTML='';return}
  const a=Math.min(...all),b=Math.max(...all)+.01;
  svg.innerHTML=D.map((d,j)=>{if(!d.length)return'';const c=`var(${keys[j][1]})`,id=svg.id+j,xy=p=>[((p.x-a0)/GIORNO*(w-8)).toFixed(1),(h-6-(p.y-a)/(b-a)*(h-12)).toFixed(1)],T=tratti(d,GIORNO/48*2.2).map(t=>t.map(xy)),e=xy(d.at(-1));
    return(keys.length<2?`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:${c}" stop-opacity=".24"/><stop offset="1" style="stop-color:${c}" stop-opacity="0"/></linearGradient>`+T.map(P=>`<path d="${smooth(P)}V${h}H${P[0][0]}Z" fill="url(#${id})"/>`).join(''):'')+T.map(P=>`<path d="${smooth(P)}" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`).join('')+`<circle cx="${e[0]}" cy="${e[1]}" r="5" fill="var(--bg)" stroke="${c}" stroke-width="3"/>`}).join('')}
let hot=null,geo=null,carico=true;const tube=()=>view!='confronto'&&rng=='1w'&&met=='u',pour=()=>{if(tube()){bT=performance.now();kick(3300)}};
/* minima e massima di ogni giorno di calendario, solo valori misurati */
function giorniProvette(keys){const f=fine||new Date;return Array.from({length:7},(_,i)=>{const d=new Date(f.getFullYear(),f.getMonth(),f.getDate()-6+i),e=new Date(f.getFullYear(),f.getMonth(),f.getDate()-5+i);
  return{d,r:keys.map(k=>{const q=(V?V.s[k]:[]).filter(p=>p.x>=d&&p.x<e).map(p=>p.y);return q.length?[Math.min(...q),Math.max(...q)]:null})}})}
/* 7 giorni: una provetta al giorno. Livello chiaro = massima, livello scuro = minima; si riempie, ondeggia e si ferma */
let bT=0,bK='',bD=[];
function bars(now){const v=$('chart'),w=v.clientWidth,h=v.clientHeight,M=MET[met],K=[...M.s].reverse(),m=(v.classList.remove('in'),K.length),dec=met=='t'?1:0,un=met=='p'?' hPa':M.u,slim=w<420&&m>1;if(!w||h<40)return;v.setAttribute('viewBox',`0 0 ${w} ${h}`);
  bD=giorniProvette(K.map(k=>k[0]));if(!bD.some(d=>d.r.some(Boolean)))return vuoto(v,w,h);
  const all=bD.flatMap(d=>d.r.filter(Boolean).flat()),mn=Math.min(...all),mx=Math.max(...all),sp=mx-mn||1,A=mn-sp*.28,B=mx+sp*.12,top=slim?8:30,bot=h-(slim?30:54),H=bot-top,col=w/7,gap=m>1?Math.min(8,col*.08):0,bw=Math.min(46,col*(m>1?.38:.62)),t=calm.matches?9e3:now-bT,sel=hot??6,lev=q=>(q-A)/(B-A),fs=m>1&&col<105?14:16,
    CO=j=>K[j][1]=='--ext'?['#86c8f7','#2f8fe0','#14568f']:['#ffa873','#ff6a2b','#c9420c'];
  let o=`<defs><linearGradient id="tb"><stop style="stop-color:var(--lo)"/><stop offset=".45" style="stop-color:var(--grid)"/><stop offset="1" style="stop-color:var(--hi)"/></linearGradient>${K.map((_,j)=>`<linearGradient id="lq${j}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${CO(j)[0]}"/><stop offset="1" stop-color="${CO(j)[1]}"/></linearGradient>`).join('')}</defs>`;
  bD.forEach((d,i)=>{const u=Math.max(0,t-i*70)/1000,g=1-Math.exp(-4.2*u)*Math.cos(7*u),amp=5*Math.exp(-1.5*u),on=i==sel,cx=col*(i+.5);
    d.r.forEach((q0,j)=>{const x=cx-(m*bw+(m-1)*gap)/2+j*(bw+gap),
      liq=(q,ph)=>{const y=bot-H*clamp(lev(q)*g,0,1);let p=`M${x} ${bot+2}`;for(let k=0;k<=8;k++)p+=`L${x+bw*k/8} ${y+amp*Math.sin(u*9+k*.75+ph)+1.2*Math.sin(k*.8+i)}`;return p+`L${x+bw} ${bot+2}Z`};
      o+=`<clipPath id="k${i}${j}"><rect x="${x}" y="${top}" width="${bw}" height="${H}" rx="${bw/2}"/></clipPath><rect x="${x}" y="${top}" width="${bw}" height="${H}" rx="${bw/2}" fill="url(#tb)" opacity=".75"/>`;if(!q0)return;const[lo,hi]=q0;o+=`<g clip-path="url(#k${i}${j})"><path d="${liq(hi,0)}" fill="url(#lq${j})"/><path d="${liq(lo,1.6)}" fill="${CO(j)[2]}" opacity=".62"/><rect x="${x+bw*.2}" y="${bot-H*lev(hi)*Math.min(1,g)+12}" width="${bw>30?4:3}" height="${Math.max(0,H*lev(hi)*Math.min(1,g)-bw/2-8)}" rx="2" fill="#fff" opacity=".38"/></g>`;
      if(!slim)o+=`<text class="v" style="fill:var(${K[j][1]});font-size:${fs}px" x="${x+bw/2}" y="${top-10}" text-anchor="middle">${it(hi,dec)}</text><text style="font-size:14px" x="${x+bw/2}" y="${bot+19}" text-anchor="middle">${it(lo,dec)}</text>`});
    o+=`<text x="${cx}" y="${h-10}" text-anchor="middle" class="d${on?' v':''}" ${on?'style="fill:var(--ink)"':''}>${i==6&&!fine?'oggi':d.d.toLocaleDateString('it',{weekday:'short'})}</text>${on?`<circle cx="${cx}" cy="${h-3}" r="2.6" fill="#ff6a2b"/>`:''}`});
  const ya=bot-H*lev((q=>q.reduce((a,b)=>a+b,0)/(q.length||1))(bD.filter(d=>d.r[0]).map(d=>d.r[0][1])));o+=`<path d="M4 ${ya}H${w-4}" stroke="var(${K[0][1]})" stroke-opacity=".75" stroke-width="1.5" stroke-dasharray="6 6"/>`;
  v.innerHTML=o;geo={bar:1};const d=bD[sel];$('cT').textContent=M.n;
  $('cR').innerHTML=(sel==6&&!fine?'oggi':d.d.toLocaleDateString('it',{weekday:'short',day:'numeric'}))+K.map((k,j)=>` &nbsp;<b class="d" style="--c:var(${k[1]});white-space:nowrap">${k[2]} ${d.r[j]?it(d.r[j][0],dec)+'–'+it(d.r[j][1],dec)+un:'--'}</b>`).join('')}

function chart(){if(tube())return bars(performance.now());const M=MET[met];testo('cT',M.n);
  const q=linee($('chart'),{S:M.s.map(k=>({P:V?V.s[k[0]]:[],c:k[1]})),r:rng,a:V?V.a:Date.now(),min:M.min,d:M.d,umid:met=='u'});if(q)testata(q)}
/* linee nel tempo, comune a Grafici e Consumi. C: S serie {P punti, c colore}, r periodo, a fine, min escursione minima, d decimali,
   umid limita a 0-100, zero parte da 0, soloPrima segna minimo e massimo della prima serie. Ritorna i punti mostrati in alto */
function linee(v,C){const w=v.clientWidth,h=v.clientHeight,M=C,rng=C.r;if(!w||h<40)return null;v.setAttribute('viewBox',`0 0 ${w} ${h}`);v.classList.add('in');
  const T=RG[rng],a1=C.a,a0=a1-T*ORA,L=54,R=w-20,top=32,bot=h-34,long=T>=720,gr=T>24,n=long?150:280,cT=(a1-a0)/n,max=T<=24?MAX_GAP_MS:Math.max(MAX_GAP_MS,rng=='1y'?3*ORA:0,cT*2.2);
  const P=C.S.map(k=>k.P.filter(p=>p.x>=a0&&p.x<=a1)),D=P.map(p=>gr?gruppi(p,a0,a1,n):p.map(q=>({x:+q.x,y:q.y,lo:q.y,hi:q.y})));
  if(!P.some(p=>p.length)){vuoto(v,w,h);return[]}
  const ys=P.flat().map(p=>p.y);let a=C.zero?Math.min(0,...ys):Math.min(...ys),b=Math.max(...ys),giu=0;if(b-a<M.min){const c=(a+b)/2;a=c-M.min/2;b=c+M.min/2}const raw=(b-a)/4,p10=10**Math.floor(Math.log10(raw)),st=[1,2,5,10].find(x=>x*p10>=raw*.999)*p10;{const lo=a;a=Math.floor(a/st)*st;b=Math.ceil(b/st)*st;if(C.umid){a=Math.max(0,a);b=Math.min(100,b)}giu=C.zero?0:Math.max(0,26-(lo-a)/(b-a)*(bot-top))}
  const x=t=>L+(R-L)*(t-a0)/(a1-a0),y=q=>bot-giu-(q-a)/(b-a)*(bot-giu-top),xy=p=>[x(p.x).toFixed(1),y(p.y).toFixed(1)];let o='';
  for(let q=a;q<=b+st/9;q+=st)o+=`<path d="M${L} ${y(q)}H${R}" stroke="var(--grid)" stroke-opacity=".7"/><text x="${L-8}" y="${y(q)+5}" text-anchor="end">${it(q,st<1?1:0)}</text>`;
  if(T<=24){const sm={1:15,3:30,6:60,12:120,24:240}[T]*(w<420?2:1),d0=new Date(a1);d0.setHours(0,0,0,0);for(let m=-1440;m<1440;m+=sm){const t=+d0+m*6e4,X=x(t);if(X>=L+14&&X<=w-32)o+=`<text x="${X}" y="${h-12}" text-anchor="middle">${hm(new Date(t))}</text>`}}
  else{const cnt=w<420?3:5;for(let j=0;j<=cnt;j++){const t=new Date(a0+(a1-a0)*j/cnt),s=t.toLocaleDateString('it',T<=168?{weekday:'short',day:'numeric'}:T<=720?{day:'numeric',month:'short'}:{month:'short',year:'2-digit'});o+=`<text x="${L+(R-L)*j/cnt}" y="${h-12}" text-anchor="${j==0?'start':j==cnt?'end':'middle'}">${s}</text>`}}
  let tx='';const pos=[];
  D.forEach((d,j)=>{if(!d.length)return;const c=`var(${C.S[j].c})`,TT=tratti(d,max);
    if(long||C.zero&&gr)for(const t of TT)o+=`<path d="M${t.map(p=>x(p.x).toFixed(1)+' '+y(p.hi).toFixed(1)).join('L')}L${t.map(p=>x(p.x).toFixed(1)+' '+y(p.lo).toFixed(1)).reverse().join('L')}Z" fill="${c}" opacity=".22"/>`;
    else if(C.S.length<2||C.zero&&!j){o+=`<linearGradient id="ar" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${bot}"><stop style="stop-color:${c}" stop-opacity=".26"/><stop offset="1" style="stop-color:${c}" stop-opacity="0"/></linearGradient>`;for(const t of TT)if(t.length>1)o+=`<path d="${smooth(t.map(xy))}V${bot}H${x(t[0].x)}Z" fill="url(#ar)"/>`}
    for(const t of TT){const s=smooth(t.map(xy));if(t.length<2){o+=`<circle cx="${x(t[0].x)}" cy="${y(t[0].y)}" r="2.5" fill="${c}"/>`;continue}if(!long&&!(C.zero&&(j||gr)))o+=`<path d="${s}" transform="translate(2 5)" fill="none" stroke="#000" stroke-opacity=".09" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;o+=`<path d="${s}" fill="none" stroke="${c}" stroke-width="${gr?2.5:C.zero&&j?2.5:3.5}" stroke-linejoin="round" stroke-linecap="round"/>`}
    /* buchi: raccordo stimato, tratteggiato, come nei grafici di prima */
    if(T<=24)for(const t of raccordiBuchi(P[j],''))o+=`<path d="M${t.x.map((q,i)=>x(q).toFixed(1)+' '+y(t.y[i]).toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="3 6" opacity=".75"/>`;
    else TT.forEach((t,i)=>{if(i)o+=`<path d="${smooth([xy(TT[i-1].at(-1)),xy(t[0])])}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="3 6" opacity=".75"/>`});
    if(C.soloPrima&&j)return;const[mi,ma]=estremi(P[j]);for(const[q,dy]of[[ma,-9],[mi,20]]){const X=x(q.x),Y=y(q.y),lx=clamp(X,L+29,R-29),hit=v=>pos.some(p=>Math.abs(p[0]-lx)<46&&Math.abs(p[1]-v)<18);let ly=clamp(Y+dy,14,bot-3);if(hit(ly))ly=[Y-9,Y+20,Y+34,Y-26,Y+48].find(v=>v>=14&&v<=bot-3&&!hit(v))??ly;pos.push([lx,ly]);
      tx+=`<circle cx="${X}" cy="${Y}" r="5.5" fill="var(--bg)" stroke="${c}" stroke-width="3"/><text class="v" style="fill:${c}" x="${lx}" y="${ly}" text-anchor="middle">${it(q.y,M.d)}</text>`}});
  o+=tx;const vic=hot==null?null:D.map(d=>{let m=null;for(const p of d)if(!m||Math.abs(p.x-hot)<Math.abs(m.x-hot))m=p;return m&&Math.abs(m.x-hot)<=max?m:null});
  if(vic){o+=`<path d="M${x(hot)} ${top-6}V${bot}" stroke="var(--ink)" stroke-width="1.5"/>`+vic.map((p,j)=>p?`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="6.5" fill="var(--bg)" stroke="var(${C.S[j].c})" stroke-width="3"/>`:'').join('')}
  v.innerHTML=o;geo={L,R,a0,a1};return vic||P.map(p=>p.at(-1))}
function testata(q){const M=MET[met],T=RG[rng],a1=V?V.a:Date.now();
  const quando=hot!=null?new Date(hot).toLocaleString('it',T<=24?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):!fine?NM[rng]+(rng=='1y'?', medie orarie':''):T<=24?'fino a '+new Date(a1).toLocaleString('it',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):[a1-T*ORA,a1].map(t=>new Date(t).toLocaleDateString('it',{day:'numeric',month:'short'})).join(' – ');
  $('cR').innerHTML=quando+M.s.map((s,j)=>` &nbsp;<b class="d" style="--c:var(${s[1]})">${s[2]&&s[2]+' '}${q[j]?it(q[j].y,M.d)+M.u:'--'}</b>`).join('')}
const cv2=$('chart'),pick=e=>{if(!geo)return;const r=cv2.getBoundingClientRect();if(geo.bar){if(e.type=='pointerdown'){hot=clamp(Math.floor((e.clientX-r.left)/r.width*7),0,6);chart()}return}hot=geo.a0+clamp((e.clientX-r.left-geo.L)/(geo.R-geo.L))*(geo.a1-geo.a0);chart()};
cv2.onpointerdown=pick;cv2.onpointermove=e=>{if(e.pointerType=='mouse'||e.pressure)pick(e)};cv2.onpointerleave=cv2.onpointerup=()=>{if(geo?.bar)return;hot=null;chart()};

/* ---- Confronto: gli stessi orari in giorni diversi ---- */
const scelti=new Set([0,1]);let lato='i';
const giornoFa=n=>{const d=new Date;return new Date(d.getFullYear(),d.getMonth(),d.getDate()-n)};
const nomeGiorno=n=>n?giornoFa(n).toLocaleDateString('it',{weekday:'short'}):'oggi';
function confronto(){const v=$('chart2'),w=v.clientWidth,h=v.clientHeight,M=MET[met],k=met=='p'?'p':met=='t'?'t'+lato:'u'+lato;
  testo('kT',M.n+(met=='p'?'':lato=='i'?' dentro':' fuori'));$('lati').classList.toggle('no',met=='p');mark($('lati'),lato=='i'?0:1,2);
  $('giorni').querySelectorAll('button').forEach((b,i)=>{b.setAttribute('aria-pressed',scelti.has(6-i));testo2(b.firstElementChild,nomeGiorno(6-i))});
  if(!w||h<40)return;v.setAttribute('viewBox',`0 0 ${w} ${h}`);v.classList.add('in');
  const tutti=SETT?SETT[k]:[],G7=[0,1,2,3,4,5,6].map(g=>{const a=giornoFa(g),b=giornoFa(g-1);return tutti.filter(p=>p.x>=a&&p.x<b).map(p=>({x:p.x.getHours()+p.x.getMinutes()/60+p.x.getSeconds()/3600,y:p.y,t:p.x}))}),n=[...scelti].sort((a,b)=>b-a),D=n.map(g=>({g,P:G7[g]})),pieni=D.filter(d=>d.P.length);
  if(!pieni.length){vuoto(v,w,h);$('kR').textContent='';return}
  const L=54,R=w-20,top=32,bot=h-34,ys=pieni.flatMap(d=>d.P.map(p=>p.y));let a=Math.min(...ys),b=Math.max(...ys),giu=0;if(b-a<M.min){const c=(a+b)/2;a=c-M.min/2;b=c+M.min/2}
  const raw=(b-a)/4,p10=10**Math.floor(Math.log10(raw)),st=[1,2,5,10].find(x=>x*p10>=raw*.999)*p10,lo=a;a=Math.floor(a/st)*st;b=Math.ceil(b/st)*st;if(met=='u'){a=Math.max(0,a);b=Math.min(100,b)}giu=Math.max(0,26-(lo-a)/(b-a)*(bot-top));
  const x=q=>L+(R-L)*q/24,y=q=>bot-giu-(q-a)/(b-a)*(bot-giu-top),xy=p=>[x(p.x).toFixed(1),y(p.y).toFixed(1)];let o='',tx='';const pos=[];
  for(let q=a;q<=b+st/9;q+=st)o+=`<path d="M${L} ${y(q)}H${R}" stroke="var(--grid)" stroke-opacity=".7"/><text x="${L-8}" y="${y(q)+5}" text-anchor="end">${it(q,st<1?1:0)}</text>`;
  for(let q=0;q<=24;q+=w<420?6:3)o+=`<text x="${x(q)}" y="${h-12}" text-anchor="${q==24?'end':q?'middle':'start'}">${q}h</text>`;
  /* i giorni piu' vecchi stanno sotto, oggi sopra e piu' spesso */
  for(const{g,P}of pieni){const c=`var(--g${g})`,oggi=!g;let s='';
    for(const t of tratti(P,.25)){const m=smooth(t.map(xy));s+=t.length<2?`<circle cx="${x(t[0].x)}" cy="${y(t[0].y)}" r="2.5" fill="${c}"/>`:(oggi?`<path d="${m}" transform="translate(2 5)" fill="none" stroke="#000" stroke-opacity=".09" stroke-width="6" stroke-linecap="round"/>`:'')+`<path d="${m}" fill="none" stroke="${c}" stroke-width="${oggi?4:2.5}" stroke-linejoin="round" stroke-linecap="round"/>`}
    for(const t of raccordiBuchi(P.map(p=>({x:p.t,y:p.y})),''))s+=`<path d="M${t.x.map((q,i)=>x((q-giornoFa(g))/ORA).toFixed(1)+' '+y(t.y[i]).toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="3 6" opacity=".7"/>`;
    o+=s}
  /* minima e massima: di ogni giorno fino a 3 giorni, altrimenti solo di oggi (o del piu' recente) */
  const segna=pieni.length<=3?[...pieni].reverse():[pieni.at(-1)],bolli=segna.flatMap(d=>estremi(d.P)).map(q=>[x(q.x),y(q.y)]);
  for(const{g,P}of segna){const c=`var(--g${g})`,[mi,ma]=estremi(P);for(const[q,dy]of[[ma,-9],[mi,20]]){const X=x(q.x),Y=y(q.y),lx=clamp(X,L+29,R-29),hit=v=>pos.some(p=>Math.abs(p[0]-lx)<46&&Math.abs(p[1]-v)<18)||bolli.some(p=>Math.abs(p[0]-lx)<26&&Math.abs(p[1]-v+5)<12);let ly=clamp(Y+dy,14,bot-3);if(hit(ly))ly=[Y-9,Y+20,Y+34,Y-26,Y+48,Y-43].find(v=>v>=14&&v<=bot-3&&!hit(v))??ly;pos.push([lx,ly]);
    tx+=`<circle cx="${X}" cy="${Y}" r="5" fill="var(--bg)" stroke="${c}" stroke-width="3"/><text class="v" style="fill:${c}" x="${lx}" y="${ly}" text-anchor="middle">${it(q.y,M.d)}</text>`}}
  o+=tx;
  /* in alto: i valori alla stessa ora. Senza toccare, l'ora di adesso */
  const adesso=new Date,H=hot??adesso.getHours()+adesso.getMinutes()/60,vic=[0,1,2,3,4,5,6].map(g=>{let m=null;for(const p of G7[g])if(!m||Math.abs(p.x-H)<Math.abs(m.x-H))m=p;return{g,p:m&&Math.abs(m.x-H)<=.34?m:null}});
  o+=`<path d="M${x(H)} ${top-6}V${bot}" stroke="var(--ink)" stroke-opacity="${hot==null?.3:1}" stroke-width="1.5"${hot==null?' stroke-dasharray="2 5"':''}/>`;if(hot!=null)for(const{g,p}of vic)if(p&&scelti.has(g))o+=`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="6" fill="var(--bg)" stroke="var(--g${g})" stroke-width="3"/>`;
  v.innerHTML=o;const mi=Math.min(1439,Math.round(H*60));
  testo('kR',`alle ${String(mi/60|0).padStart(2,'0')}:${String(mi%60).padStart(2,'0')}`);
  $('giorni').querySelectorAll('button').forEach((e,i)=>testo2(e.lastElementChild,(p=>p?it(p.y,w<420&&met=='p'?0:M.d)+(met=='p'?'':M.u):'--')(vic[6-i].p)))}
const testo2=(e,t)=>{if(e.textContent!=t)e.textContent=t};
const cv3=$('chart2'),pick2=e=>{const r=cv3.getBoundingClientRect();hot=clamp((e.clientX-r.left-54)/(r.width-74))*24;confronto()};
cv3.onpointerdown=pick2;cv3.onpointermove=e=>{if(e.pointerType=='mouse'||e.pressure)pick2(e)};cv3.onpointerleave=cv3.onpointerup=()=>{hot=null;confronto()};

/* ---- Consumi: adesso (W o Wh), ultimi 7 giorni, ultimi 6 mesi ---- */
let eM='g',eR='1d',eU='w',eFine=null,EV=null,eGiorni=[],eMesi=null,eSel=null,eT0=0,eStato='',eGiro=0;
const VOCI=[['altro','Utenze','--v1'],['clima','Clima','--v2'],['prese','Prese','--v3']],euro=n=>it(n,2)+' €';
const versa=()=>{eT0=performance.now();kick(3300)};
function consumi(){const n=ENERGIA.ultimo(),r=ENERGIA.riepilogo(new Date);
  testo('eW',n&&n.casa!=null?it(n.casa,0)+' W':'--');testo('eO',r?euro(r.oggi.totale):'--');testo('eOk',r?it(r.oggi.kwh)+' kWh':'');testo('eMe',r?euro(r.mese.totale):'--');testo('eMk',r?it(r.mese.kwh)+' kWh':'');
  document.querySelectorAll('[data-e]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.e==eM));
  $('eRanges').hidden=$('eLati').hidden=eM!='w';$('eVoci').hidden=$('eTot').hidden=eM=='w';$('eInd').hidden=$('eAv').hidden=eM=='m';$('eAv').disabled=!eFine;
  if(eM=='w'){const k=Object.keys(RG);mark($('eRanges'),k.indexOf(eR),8);$('eRanges').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.r==eR));mark($('eLati'),eU=='w'?0:1,2);
    testo('eT',(eU=='w'?'Potenza':'Consumo ogni 5 min')+(eR=='1y'?', medie orarie':''));const S=[['casa','casa','--ink'],['altro','utenze','--v1'],['clima','clima','--v2'],['prese','prese','--v3']];
    const q=linee($('chart3'),{S:S.map(x=>({P:EV?EV.s[x[0]+(eU=='w'?'_w':'_wh_delta')]:[],c:x[2]})),r:eR,a:EV?EV.a:Date.now(),min:eU=='w'?100:10,d:0,zero:1,soloPrima:1});
    if(q)$('eRr').innerHTML=(hot!=null?new Date(hot).toLocaleString('it',RG[eR]<=24?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):eFine?'fino a '+eFine.toLocaleString('it',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'')+S.map((x,j)=>` &nbsp;<b class="d" style="--c:var(${x[2]})">${x[1]} ${q[j]?it(q[j].y,0):'--'}</b>`).join('');return}
  const c=r&&(eM=='g'?r.oggi:r.mese);$('eVoci').innerHTML=[...VOCI,['fissi','Fissi','--mut']].map(v=>`<span><small class="d" style="--c:var(${v[2]})">${v[1]}</small><b>${c?euro(c[v[0]]):'--'}</b></span>`).join('');
  testo('eT',eM=='g'?(eFine?'7 giorni':'Ultimi 7 giorni'):'Ultimi 6 mesi');provette()}
function provette(now=performance.now()){const v=$('chart3'),w=v.clientWidth,h=v.clientHeight;v.classList.remove('in');geo=null;if(!w||h<40)return;v.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const D=eM=='g'?eGiorni:eMesi||[],pieni=D.filter(d=>d.kwh!=null);testo('eTot1',pieni.length?it(pieni.reduce((a,d)=>a+d.kwh,0))+' kWh':'--');testo('eTot2',pieni.length?euro(pieni.reduce((a,d)=>a+d.costo,0)):'');
  if(!pieni.length){v.innerHTML=`<text x="${w/2}" y="${h/2}" text-anchor="middle">${eStato||'Nessun dato in questo periodo'}</text>`;testo('eRr','');return}
  const mx=Math.max(...pieni.map(d=>d.kwh))*1.08||1,top=30,bot=h-54,H=bot-top,col=w/D.length,bw=Math.min(54,col*.62),t=calm.matches?9e3:now-eT0,sel=eSel??D.length-1,d1=mx>=100?0:1;
  let o=`<defs><linearGradient id="tb3"><stop style="stop-color:var(--lo)"/><stop offset=".45" style="stop-color:var(--grid)"/><stop offset="1" style="stop-color:var(--hi)"/></linearGradient>${VOCI.map((_,j)=>`<linearGradient id="le${j}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${['#ffa873','#86c8f7','#7fdcaa'][j]}"/><stop offset="1" stop-color="${['#ff6a2b','#2f8fe0','#1f9d66'][j]}"/></linearGradient>`).join('')}</defs>`;
  D.forEach((d,i)=>{const cx=col*(i+.5),x=cx-bw/2,on=i==sel,u=Math.max(0,t-i*70)/1000,g=1-Math.exp(-4.2*u)*Math.cos(7*u),amp=5*Math.exp(-1.5*u);
    o+=`<clipPath id="ke${i}"><rect x="${x}" y="${top}" width="${bw}" height="${H}" rx="${bw/2}"/></clipPath><rect x="${x}" y="${top}" width="${bw}" height="${H}" rx="${bw/2}" fill="url(#tb3)" opacity=".75"/>`;
    if(d.kwh!=null){const liv=d.voci?VOCI.map((q,j)=>[j,VOCI.slice(0,j+1).reduce((a,q)=>a+d.voci[q[0]],0)]).reverse():[[0,d.kwh]];
      o+=`<g clip-path="url(#ke${i})">`+liv.map(([j,q])=>{const y=bot-H*clamp(q/mx*g,0,1);let p=`M${x} ${bot+2}`;for(let k=0;k<=8;k++)p+=`L${x+bw*k/8} ${y+amp*Math.sin(u*9+k*.75+j)+1.2*Math.sin(k*.8+i)}`;return`<path d="${p}L${x+bw} ${bot+2}Z" fill="url(#le${j})"/>`}).join('')+`<rect x="${x+bw*.2}" y="${bot-H*d.kwh/mx*Math.min(1,g)+12}" width="4" height="${Math.max(0,H*d.kwh/mx*Math.min(1,g)-bw/2-8)}" rx="2" fill="#fff" opacity=".38"/></g><text class="v" style="fill:var(--ink)" x="${cx}" y="${top-10}" text-anchor="middle">${it(d.kwh,d1)}</text><text x="${cx}" y="${bot+19}" text-anchor="middle">${w<420?it(d.costo,eM=='g'?2:0)+'€':euro(d.costo)}</text>`}
    o+=`<text x="${cx}" y="${h-10}" text-anchor="middle" class="${on?'v':''}" ${on?'style="fill:var(--ink)"':''}>${d.nome}</text>${on?`<circle cx="${cx}" cy="${h-3}" r="2.6" fill="#ff6a2b"/>`:''}`});
  const ya=bot-H*pieni.reduce((a,d)=>a+d.kwh,0)/pieni.length/mx;o+=`<path d="M4 ${ya}H${w-4}" stroke="var(--ink)" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="6 6"/>`;v.innerHTML=o;
  const d=D[sel];testo('eRr',eStato&&eM=='m'?eStato:d.kwh==null?d.lungo+': nessun dato':`${d.lungo}: ${it(d.kwh)} kWh, ${euro(d.costo)}`)}
async function caricaConsumi(muto){if(!ENERGIA.chiave){cassaforteForm();return}
  const io=++eGiro;try{await ENERGIA.aggiorna();if(io!=eGiro)return;const a=eFine||new Date;
    if(eM=='w'){const T=RG[eR],da=a-T*ORA;let f=null;if(!ENERGIA.copre(da)&&!muto){EV=null;carico=true;render();avviso(eR=='1y'?'Carico un anno di dati…':'Carico i dati…')}
      f=await ENERGIA.periodo(da,+a,eR=='1y');if(io!=eGiro)return;EV={a:+a,s:ENERGIA.serie(f)};avviso(f.mancano?'Alcuni dati di questo periodo non sono arrivati.':'')}
    else{const g=await ENERGIA.giorni(a);if(io!=eGiro)return;eGiorni=g.map((d,i)=>({...d,nome:i==6&&!eFine?'oggi':d.data.toLocaleDateString('it',{weekday:'short'}),lungo:i==6&&!eFine?'oggi':d.data.toLocaleDateString('it',{weekday:'short',day:'numeric',month:'short'})}));avviso('')}
    carico=false;render();
    if(eM=='m'){const nome=d=>d.toLocaleDateString('it',{month:'short'});if(!eMesi)eStato='Carico i mesi…';render();
      const m=await ENERGIA.mesi((d,n,t)=>{if(io!=eGiro)return;eStato=eMesi?'':`Carico ${d.toLocaleDateString('it',{month:'long'})}…`;if(!eMesi)render()});if(io!=eGiro)return;
      const primo=!eMesi;eMesi=m.map(d=>({...d,nome:nome(d.data),lungo:d.data.toLocaleDateString('it',{month:'long'})+(d.concluso?'':', fino a oggi')}));eStato='';if(primo)versa();render()}}
  catch(e){if(io==eGiro){carico=false;eStato='';render();avviso('Consumi non raggiungibili. Riprovo da solo tra poco.')}}}

/* ---- Dati: tabella delle letture grezze ---- */
const COL=[['Ora',null],['Dentro °',2,'ti'],['Umid. %',1,'ui'],['hPa',1,'p'],['CPU °',1,'cpu'],['Fuori °',2,'te'],['Umid. %',1,'ue']];
let dR='1d',RIGHE=null,dVis=200,dOrd=[0,-1],dFil={},dCol=null,dGiro=0,dMedie=false;
const dIn=x=>dMedie||RG[dR]>24?x.toLocaleString('it',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).replace(',',''):hm(x);
async function caricaDati(muto){const io=++dGiro,ora=Date.now(),da=ora-RG[dR]*ORA;dMedie=dR=='1y';
  try{let f=BASE;if(RG[dR]>168){if(!muto){RIGHE=null;render();avviso(dMedie?'Carico un anno di dati…':'Carico i dati…')}f=await finestra(da,ora,dMedie);if(io!=dGiro)return;avviso(f.mancano?'Alcuni dati di questo periodo non sono arrivati.':'')}else if(!BASE.ok.int&&!BASE.ok.ext)return;
    RIGHE=righe(f,da,ora);render()}catch(e){if(io==dGiro)avviso('Dati non raggiungibili. Riprovo da solo tra poco.')}}
/* una riga per lettura interna, con la lettura esterna entro 2,5 minuti (meta' intervallo), come nella pagina di prima */
function righe(f,da,a){const num=(r,k)=>{const v=parseFloat(r['field'+k]);return Number.isFinite(v)?v:null},E=f.ext.filter(e=>e.time>=da-150000);let j=0;const out=[];
  for(const x of f.int){if(x.time<da||x.time>a)continue;while(j<E.length-1&&Math.abs(E[j+1].time-x.time)<Math.abs(E[j].time-x.time))j++;const e=E[j]&&Math.abs(E[j].time-x.time)<150000?E[j].raw:null,I=INTERNAL_FIELDS,X=EXTERNAL_FIELDS;
    out.push([x.time,num(x.raw,I.temp),num(x.raw,I.hum),num(x.raw,I.press),num(x.raw,I.cpu),e?num(e,X.temp):null,e?num(e,X.hum):null])}return out}
function filtrate(){if(!RIGHE)return[];const K=Object.entries(dFil);let r=RIGHE.filter(x=>K.every(([k,f])=>k==0?dIn(x[0]).includes(f.t):x[k]!=null&&(f.da==null||x[k]>=f.da)&&(f.a==null||x[k]<=f.a)));
  const[c,v]=dOrd;return r.slice().sort((a,b)=>a[c]==null?1:b[c]==null?-1:(a[c]-b[c])*v)}
function tabella(){const k=Object.keys(RG);mark($('dRanges'),k.indexOf(dR),8);$('dRanges').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.r==dR));
  const r=filtrate(),fil=Object.keys(dFil).length;testo('dN',RIGHE?r.length.toLocaleString('it')+(fil?' di '+RIGHE.length.toLocaleString('it'):'')+' righe':'Carico…');testo('dN2',dMedie?'medie orarie':fil?'filtro attivo':'letture grezze');
  $('dTesta').innerHTML=COL.map((c,i)=>`<th aria-sort="${dOrd[0]==i?dOrd[1]>0?'ascending':'descending':'none'}"><button data-c="${i}" class="${i&&i<5?'i':i?'e':''} ${i&&i!=4&&i!=3?'d':''}">${c[0]}${dFil[i]?' •':''}${dOrd[0]==i?dOrd[1]>0?' ↑':' ↓':''}</button></th>`).join('');
  $('dCorpo').innerHTML=r.slice(0,dVis).map(x=>'<tr>'+x.map((v,i)=>`<td>${i?v==null?'--':it(v,COL[i][1]):dIn(v)}</td>`).join('')+'</tr>').join('');$('dAltre').hidden=r.length<=dVis}
function filtro(c){dCol=c;$('dFil').hidden=c==null;if(c==null)return;const f=dFil[c]||{};testo('dFt',c?['','Temperatura dentro','Umidità dentro','Pressione','CPU','Temperatura fuori','Umidità fuori'][c]:'Data e ora');$('dF0').hidden=!!c;$('dF1').hidden=!c;$('dTx').value=f.t||'';$('dDa').value=f.da??'';$('dA').value=f.a??''}

/* ---- Testi ---- */
const testo=(id,t)=>{const e=$(id);if(e.textContent!=t)e.textContent=t};
const val=(k,d,u)=>{const p=ult(k);return p?it(p.y,d)+u:'--'};
const mm=(k,d,u)=>{if(!G||!G[k].length)return'--';const[a,b]=estremi(G[k]);return it(a.y,d)+'–'+it(b.y,d)+u};
const vecchio=k=>{const p=ult(k);return p&&Date.now()-p.x>20*60000?', fermo dalle '+hm(p.x):''};
function render(){luna();
  testo('tE',val('te',1,'°'));testo('uE',val('ue',0,'%'));testo('tI',val('ti',1,'°'));testo('uI',val('ui',0,'%'));testo('lE','Fuori'+vecchio('te'));testo('lI','Dentro'+vecchio('ti'));
  if(G){testo('sum',prev?prev.summary:'Previsione non disponibile');testo('det',prev?prev.detail:'')}
  const dp=prev?.dp3h;$('pr').innerHTML=val('p',1,'')+' <small>hPa</small>';testo('dp',dp==null?'':(dp>.8?'↑ ':dp<-.8?'↓ ':'→ ')+(dp>0?'+':'')+it(dp)+' in 3 ore');
  testo('gP',val('p',1,''));testo('gT',val('te',1,'°'));testo('gT2',val('ti',1,'°'));testo('gU',val('ue',0,'%'));testo('gU2',val('ui',0,'%'));
  testo('pm',mm('p',1,''));testo('fTi',mm('ti',1,'°'));testo('fTe',mm('te',1,'°'));testo('fUi',mm('ui',0,'%'));testo('fUe',mm('ue',0,'%'));
  spark($('sP'),[['p','--int']]);spark($('sT'),MET.t.s);spark($('sU'),MET.u.s);testo('kP',val('p',1,''));testo('kT1',val('te',1,'°'));testo('kT2',val('ti',1,'°'));testo('kU1',val('ue',0,'%'));testo('kU2',val('ui',0,'%'));if(view=='confronto')confronto();else if(view=='consumi')consumi();else if(view=='dati')tabella();else chart();
  document.querySelectorAll('.sel[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m==met));
  const k=Object.keys(RG);mark($('ranges'),k.indexOf(rng),8);$('ranges').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.r==rng));$('av').disabled=!fine}

/* ---- Dati ---- */
const avviso=t=>{$('msg').hidden=!t;$('msg').textContent=t||''};
let giro=0,ok=true;
/* prepara il periodo del grafico: dalla memoria se basta, altrimenti lo scarica */
async function periodo(muto){const io=++giro,T=RG[rng],a=fine?+fine:Date.now(),da=a-T*ORA-(rng=='1w'?0:0),base=T<=168&&da>=Date.now()-8*GIORNO;
  const usa=f=>{if(io!=giro)return;V={a,s:serieDaFeeds(f,rng=='1y')};carico=false;render()};
  if(base){if(BASE.ok.int||BASE.ok.ext)usa(BASE);return}
  if(!muto){V=null;carico=true;render();avviso(rng=='1y'?'Carico un anno di dati…':'Carico i dati…')}
  try{const f=await finestra(da,a,rng=='1y');if(io!=giro)return;usa(f);avviso(f.mancano?'Alcuni dati di questo periodo non sono arrivati.':'')}
  catch(e){if(io==giro){carico=false;render();avviso('Dati non raggiungibili. Riprovo da solo tra poco.')}}}
async function aggiorna(){if(ACCESSO_RICHIESTE.some(i=>!ACCESSO_CHIAVI[i]))return;
  ok=await aggiornaBase();const ora=new Date;currentEndTime=ora;AS=astri(ora);
  if(BASE.ok.int||BASE.ok.ext){const g={int:filterByRange(BASE.int,24,ora),ext:filterByRange(BASE.ext,24,ora)};G=serieDaFeeds(g);SETT=serieDaFeeds(BASE);prev=computeForecast(g.int,g.ext);
    const nuovo=prev&&SC[prev.icon]?prev.icon:'cloud',cambia=nuovo!=sc;sc=nuovo;
    const c=g.int.at(-1);if(c){const t=parseFloat(c.raw['field'+INTERNAL_FIELDS.cpu]);testo('lastD','Dati delle '+hm(c.time));testo('cpu',isValid(t,LIMITS.cpu)?'CPU '+it(t)+'°':'')}
    if(cambia)kick()}
  if(!ok)avviso('Dati non raggiungibili. Riprovo da solo tra poco.');else if(RG[rng]<=168)avviso('');
  if(!G)testo('sum','Dati non disponibili');
  if(!fine)await periodo(true);else render();
  if(view=='consumi'&&!eFine)caricaConsumi(true);if(view=='dati')caricaDati(true);
  if(view=='adesso'&&!moving&&!raf)drawSky(performance.now())}

/* ---- Comandi ---- */
$('ranges').insertAdjacentHTML('beforeend',Object.keys(RG).map(r=>`<button data-r="${r}" aria-label="${NM[r]}">${{'1d':'1g','1w':'7g','1m':'1m','1y':'1a'}[r]||r}</button>`).join(''));
function tick(){const d=new Date;testo('clock',hm(d));testo('date',d.toLocaleDateString('it',{weekday:'long',day:'numeric',month:'long'}))}
tick();setInterval(()=>{const a=$('clock').textContent;tick();if(a!=$('clock').textContent&&view=='adesso'&&!moving&&!raf)drawSky(performance.now())},1000);
const cambiaPeriodo=()=>{hot=null;pour();periodo()};
$('ranges').onclick=e=>{const r=e.target.dataset.r;if(r){rng=r;fine=null;cambiaPeriodo()}};
$('ind').onclick=()=>{fine=new Date((fine?+fine:Date.now())-RG[rng]*ORA);cambiaPeriodo()};
$('av').onclick=()=>{const f=+fine+RG[rng]*ORA;fine=f>=Date.now()-60000?null:new Date(f);cambiaPeriodo()};
$('stage').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;met=b.dataset.m;hot=null;if(view=='adesso')go('grafici');else{pour();render()}};
$('tabs').onclick=e=>{const v=e.target.dataset.v;if(v&&!moving)go(v)};
const menu=o=>{$('menu').hidden=!o;$('more').setAttribute('aria-expanded',o)};$('more').onclick=e=>{e.stopPropagation();menu($('menu').hidden)};document.addEventListener('click',()=>menu(false));
$('giorni').innerHTML=[6,5,4,3,2,1,0].map(g=>`<button data-g="${g}" style="--c:var(--g${g})"><span></span><b></b></button>`).join('');
$('giorni').onclick=e=>{const b=e.target.closest('[data-g]');if(!b)return;const g=+b.dataset.g;if(scelti.has(g)){if(scelti.size>1)scelti.delete(g)}else scelti.add(g);confronto()};
$('lati').onclick=e=>{const l=e.target.dataset.l;if(l){lato=l;confronto()}};
/* Consumi */
$('eRanges').insertAdjacentHTML('beforeend',$('ranges').innerHTML.replace(/<i.*?<\/i>/,''));
document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{eM=b.dataset.e;eFine=null;eSel=null;hot=null;if(eM!='w')versa();render();caricaConsumi()});
$('eRanges').onclick=e=>{const r=e.target.dataset.r;if(r){eR=r;eFine=null;hot=null;caricaConsumi()}};
$('eLati').onclick=e=>{const u=e.target.dataset.u;if(u){eU=u;render()}};
const eSposta=n=>{const passo=(eM=='w'?RG[eR]*ORA:7*GIORNO)*n,f=(eFine?+eFine:Date.now())+passo;eFine=f>=Date.now()-60000?null:new Date(f);eSel=null;hot=null;if(eM!='w')versa();caricaConsumi()};$('eInd').onclick=()=>eSposta(-1);$('eAv').onclick=()=>eSposta(1);
const cv4=$('chart3'),pick3=e=>{const r=cv4.getBoundingClientRect();if(eM!='w'){const D=eM=='g'?eGiorni:eMesi;if(e.type=='pointerdown'&&D?.length){eSel=clamp(Math.floor((e.clientX-r.left)/r.width*D.length),0,D.length-1);provette()}return}if(!geo)return;hot=geo.a0+clamp((e.clientX-r.left-geo.L)/(geo.R-geo.L))*(geo.a1-geo.a0);consumi()};
cv4.onpointerdown=pick3;cv4.onpointermove=e=>{if(e.pointerType=='mouse'||e.pressure)pick3(e)};cv4.onpointerleave=cv4.onpointerup=()=>{if(eM!='w'||hot==null)return;hot=null;consumi()};
/* Dati */
$('dRanges').insertAdjacentHTML('beforeend',$('ranges').innerHTML.replace(/<i.*?<\/i>/,''));
$('dRanges').onclick=e=>{const r=e.target.dataset.r;if(r){dR=r;dVis=200;$('dScorri').scrollTop=0;caricaDati()}};$('dAltre').onclick=()=>{dVis+=300;tabella()};
$('dTesta').onclick=e=>{const b=e.target.closest('[data-c]');if(b)filtro(+b.dataset.c)};
const applica=()=>{const n=x=>{const v=parseFloat(x.replace(',','.'));return Number.isFinite(v)?v:null},c=dCol;if(!c){const t=$('dTx').value.trim();if(t)dFil[0]={t};else delete dFil[0]}else{const da=n($('dDa').value),a=n($('dA').value);if(da==null&&a==null)delete dFil[c];else dFil[c]={da,a}}dVis=200;$('dScorri').scrollTop=0;tabella()};
$('dFil').onsubmit=e=>{e.preventDefault();applica();filtro(null)};$('dTogli').onclick=()=>{delete dFil[dCol];filtro(null);tabella()};$('dSu').onclick=()=>{dOrd=[dCol,1];applica();filtro(null)};$('dGiu').onclick=()=>{dOrd=[dCol,-1];applica();filtro(null)};$('dFil').onclick=e=>{if(e.target==$('dFil'))filtro(null)};
addEventListener('keydown',e=>{if(e.key=='Escape'){filtro(null);menu(false)}});
$('mDati').onclick=()=>{if(!moving)go('dati')};
$('esci').onclick=()=>cassaforteEsci();
const redo=()=>{colors();if(!view)return;render();if(!moving)paint(rects(view),0);kick(300)};
const ro=new ResizeObserver(redo);ro.observe(stage);matchMedia('(prefers-color-scheme:dark)').addEventListener('change',redo);
colors();go(VISTE.includes(location.hash.slice(1))?location.hash.slice(1):'adesso');document.fonts?.ready.then(()=>view&&render());
aggiorna();setInterval(aggiorna,120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)aggiorna()});
}
