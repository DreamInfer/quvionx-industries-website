// ---------- Calculation engine. Units: mm, N, MPa unless a name says otherwise. ----------
const PI=Math.PI, G=9.81, RHO=7.85e-6; // steel density kg/mm3
const area=d=>PI/4*d*d, inert=(D,d=0)=>PI/64*(D**4-d**4);
const nf=(x,p=3)=>!isFinite(x)?'∞':Math.abs(x)>=1000?Math.round(x).toLocaleString('en-US').replace(/,/g,' '):String(+x.toPrecision(p));

// st = [largest size mm, yield Re, tensile Rm]. bw = weld correlation factor. fw/rw = tensile/yield left beside a weld.
const MATS=[
 {id:'E235N',n:'E235+N',use:'tube',st:[[999,235,340]],bw:.8,w:1},
 {id:'E355N',n:'E355+N (St52, normalised)',use:'tube',st:[[999,355,490]],bw:.9,w:1},
 {id:'E355SR',n:'E355+SR (St52 honed tube)',use:'tube',od:[160,420],st:[[999,450,580]],bw:.9,fw:490,rw:355,w:1},
 {id:'S355',n:'S355J2',use:'tube cap piston',st:[[16,355,470],[40,345,470],[63,335,470],[80,325,470],[100,315,470],[999,295,450]],bw:.9,w:1},
 {id:'S235',n:'S235JR',use:'cap piston',st:[[16,235,360],[40,225,360],[100,215,360],[999,195,350]],bw:.8,w:1},
 {id:'CM280',n:'20MnV6 chromed (Cromax 280X)',use:'rod',st:[[90,520,650],[999,440,550]],bw:1,w:1},
 {id:'C45',n:'C45E normalised',use:'rod cap piston pin',st:[[16,340,620],[100,305,580],[999,275,560]],bw:1,w:.5},
 {id:'CM482',n:'38MnVS6 induction hardened (Cromax 482)',use:'rod pin',st:[[999,580,850]],bw:1,w:.5},
 {id:'42CM',n:'42CrMo4+QT',use:'tube rod cap piston pin',st:[[40,750,1000],[95,650,900],[999,550,800]],bw:1,w:.5},
 {id:'GJS',n:'EN-GJS-500-7 ductile iron',use:'cap piston',E:169000,st:[[30,320,500],[60,300,450],[999,290,420]],bw:1,w:0},
 {id:'304',n:'1.4301 stainless (304)',use:'tube cap piston',E:200000,st:[[999,190,500]],bw:1,w:1},
 {id:'431',n:'1.4057+QT800 stainless (431)',use:'rod pin',E:215000,st:[[999,600,800]],bw:1,w:.5},
 {id:'2205',n:'1.4462 duplex stainless',use:'tube rod cap pin',E:200000,st:[[999,450,650]],bw:1,w:1},
 {id:'6082',n:'EN AW-6082 T6 aluminium',use:'tube cap piston',E:70000,st:[[999,250,290]],bw:1,fw:185,rw:125,w:.5},
 {id:'cust',n:'Own material…',use:'tube rod cap piston pin',w:1,bw:1}];
function mat(id,dim,s,role,OD=0){
 const m=MATS.find(m=>m.id===id)||MATS[0];
 if(id==='cust'){const Re=+s['c_'+role+'_re']||355,Rm=+s['c_'+role+'_rm']||490;return{n:'Own material',E:210000,Re,Rm,bw:1,fw:Rm,rw:Re,w:1}}
 const x=m.st.find(q=>dim<=q[0])||m.st.at(-1);
 return{n:m.n,E:m.E||210000,Re:m.od&&OD>m.od[0]?m.od[1]:x[1],Rm:x[2],bw:m.bw,fw:m.fw||x[2],rw:m.rw||x[1],w:m.w}}

// ISO 4395 male rod-end threads: d, pitch, short length, long length
const KK=[[10,1.25,14,22],[12,1.25,16,24],[14,1.5,18,28],[16,1.5,22,32],[18,1.5,25,36],[20,1.5,28,40],[22,1.5,30,44],[24,2,32,48],[27,2,36,54],[30,2,40,60],[33,2,45,66],[36,2,50,72],[42,2,56,84],[48,2,63,96],[56,2,75,112],[64,3,85,128],[72,3,90,128],[80,3,95,140],[90,3,106,160],[100,3,112],[110,3,112],[125,4,125],[140,4,140],[160,4,160],[180,4,180],[200,4,200],[220,4,220],[250,6,250],[280,6,280]];
const COARSE=[[6,1],[8,1.25],[10,1.5],[12,1.75],[14,2],[16,2],[18,2.5],[20,2.5],[22,2.5],[24,3],[27,3],[30,3.5],[33,3.5],[36,4],[39,4],[42,4.5],[48,5],[56,5.5],[64,6],[72,6],[80,6],[90,6],[100,6]];
const pitch=(T,d)=>(T.find(t=>t[0]>=d)||T.at(-1))[1];
const stressA=(d,P)=>area(d-.9382*P);
const CLASS={'5.6':[300,500],'8.8':[640,800],'10.9':[940,1040],'12.9':[1100,1220]};

const R=(a,b,s)=>{const o=[];for(let x=a;x<=b+1e-9;x+=s)o.push(+x.toFixed(2));return o};
const CAND={
 D:[25,32,40,50,60,63,70,80,90,100,110,125,140,150,160,180,200,220,250,280,320,360,400,450,500],
 d:[12,14,16,18,20,22,25,28,30,32,36,40,45,50,56,60,63,70,80,90,100,110,125,140,160,180,200,220,250,280,320,360],
 t:[2.5,3,3.5,4,5,6,7.5,8,10,12.5,15,17.5,20,22.5,25,30,35,40,45,50,60,70,80,100],
 gap:R(2,60,1),ts:[3,4,5,6,7,8,10,12,14,16,18,20,25,30],
 ptM:KK.map(k=>k[0]),rtM:KK.map(k=>k[0]),ptL:R(8,300,2),rtL:R(10,300,2),gtL:R(10,250,5),
 pB:R(10,350,5),capT:R(6,60,2).concat(R(65,350,5)),stop:R(0,1000,10),
 cw:R(3,60,1),rw:R(3,60,1),mw:R(3,60,1),pw:R(3,60,1),
 hbM:COARSE.map(k=>k[0]),mbM:COARSE.map(k=>k[0]),trM:COARSE.map(k=>k[0]),rbM:COARSE.map(k=>k[0]),
 mfT:R(8,250,2),rfT:R(8,250,2),
 rpD:R(8,40,2).concat(R(45,300,5)),mpD:R(8,40,2).concat(R(45,300,5)),ttD:R(12,40,2).concat(R(45,350,5)),
 rpB:R(10,350,5),mpB:R(10,350,5),ttL:R(10,350,5),rpO:R(20,700,5),mpO:R(20,700,5),
 rrW:R(2,40,1),rrH:R(1,25,.5),rrZ:R(4,120,2),footL:R(20,500,10),
 port:[4,6,8,10,12,16,20,25,32,40,50,65,80],cushL:R(5,200,5)};

// ---------- stepped column, beam finite elements ----------
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let m=i;for(let r=i+1;r<Math.min(n,i+4);r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;
  if(Math.abs(A[m][i])<1e-30)return null;if(m!==i){[A[i],A[m]]=[A[m],A[i]];[b[i],b[m]]=[b[m],b[i]]}
  for(let r=i+1;r<Math.min(n,i+4);r++){const f=A[r][i]/A[i][i];if(f){for(let c=i;c<Math.min(n,i+8);c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}}
 for(let i=n-1;i>=0;i--){let s=b[i];for(let c=i+1;c<Math.min(n,i+8);c++)s-=A[i][c]*b[c];b[i]=s/A[i][i]}return b}
// segs: {L,EI,q(N/mm)}; base 'pin'|'fix'; end 'pin'|'fix'|'free'|'sway'
function column(segs,base,end){
 segs=segs.filter(s=>s.L>.01);const per=Math.max(4,Math.ceil(16/segs.length)),el=[];segs.forEach((s,i)=>{for(let k=0;k<per;k++)el.push({L:s.L/per,EI:s.EI,q:s.q||0,i})});
 const n=2*(el.length+1),fix=new Set([0]);if(base==='fix')fix.add(1);if(end==='pin'||end==='fix')fix.add(n-2);if(end==='fix'||end==='sway')fix.add(n-1);
 if(base==='pin'&&end==='free')return{Pcr:0,second:()=>null};
 const free=[...Array(n).keys()].filter(i=>!fix.has(i)),ix={};free.forEach((f,i)=>ix[f]=i);const m=free.length;
 const Z=()=>Array.from({length:m},()=>new Float64Array(m)),K=Z(),S=Z();
 el.forEach((e,j)=>{const L=e.L,k=e.EI/L**3,g=1/(30*L),
  ke=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]],
  kg=[[36,3*L,-36,3*L],[3*L,4*L*L,-3*L,-L*L],[-36,-3*L,36,-3*L],[3*L,-L*L,-3*L,4*L*L]];
  for(let a=0;a<4;a++)for(let b=0;b<4;b++){const p=ix[2*j+a],q=ix[2*j+b];if(p>=0&&q>=0){K[p][q]+=k*ke[a][b];S[p][q]+=g*kg[a][b]}}});
 const mul=(M,x)=>M.map((r,i)=>{let s=0;for(let c=Math.max(0,i-4);c<Math.min(m,i+5);c++)s+=r[c]*x[c];return s});
 let x=free.map((f,i)=>f%2?0.01*(i%5+1):Math.sin((f+2)/n*2)),lam=0;
 for(let it=0;it<60;it++){const y=solve(K.map(r=>r.slice()),mul(S,x));if(!y)return{Pcr:0,second:()=>null};
  const Sy=mul(S,y),Ky=mul(K,y);let a=0,b=0;y.forEach((v,i)=>{a+=v*Ky[i];b+=v*Sy[i]});const l=a/b,s=Math.max(...y.map(Math.abs));x=y.map(v=>v/s);if(Math.abs(l-lam)<1e-7*l){lam=l;break}lam=l}
 // second-order bending with axial load P, end eccentricity e, side load H at the rod end
 const second=(P,e,H)=>{if(P>=lam)return null;const f=new Float64Array(n);
  el.forEach((q,j)=>{const w=q.q*q.L;f[2*j]+=w/2;f[2*j+1]+=w*q.L/12;f[2*j+2]+=w/2;f[2*j+3]-=w*q.L/12});
  f[1]+=P*e;f[n-1]-=(end==='free'?-1:1)*P*e;if(end==='free'||end==='sway')f[n-2]+=H;
  const A=K.map((r,i)=>{const o=r.slice();for(let c=Math.max(0,i-4);c<Math.min(m,i+5);c++)o[c]-=P*S[i][c];return o}),u=new Float64Array(n),v=solve(A,free.map(i=>f[i]));
  if(!v)return null;free.forEach((q,i)=>u[q]=v[i]);const M=segs.map(()=>0);let w=0;
  el.forEach((q,j)=>{const[a,b,c,d]=[u[2*j],u[2*j+1],u[2*j+2],u[2*j+3]],L=q.L;w=Math.max(w,Math.abs(c));
   M[q.i]=Math.max(M[q.i],Math.abs(q.EI*(-6*a/L**2-4*b/L+6*c/L**2-2*d/L))+q.q*L*L/12,Math.abs(q.EI*(6*a/L**2+2*b/L-6*c/L**2+4*d/L))+q.q*L*L/12)});return{M,w}};
 return{Pcr:lam,second}}
// Euler above the limit slenderness, Johnson parabola below it
function johnson(Pe,A,E,Re){if(Pe<=0)return 0;const s=Pe/A;return s<=Re/2?Pe:A*Re*(1-Re/(4*s))}

// Annular plate, clamped at radius b, free at a, pressure q: largest bending stress for thickness t
function annular(q,a,b,t,nu=.3){if(b>=a)return 0;
 const F=r=>-q/2*(a*a*(r/2*Math.log(r/a)-r/4)-r**3/8),dF=r=>-q/2*(a*a*(Math.log(r/a)/2+.25)-3*r*r/8);
 const g1=b/2,g2=1/b,h1=(1+nu)/2,h2=-(1-nu)/a**2,r1=-F(b),r2=-(dF(a)+nu*F(a)/a),D=g1*h2-g2*h1,c1=(r1*h2-g2*r2)/D,c2=(g1*r2-h1*r1)/D;
 return 6*Math.abs(dF(b)+c1/2-c2/b**2)/t**2}
// Thick tube, inner surface
function lame(p,Di,Do,closed){const k=Do*Do-Di*Di,h=p*(Do*Do+Di*Di)/k,r=-p,z=closed?p*Di*Di/k:0;
 return{h,r,z,vm:Math.sqrt(((h-r)**2+(r-z)**2+(z-h)**2)/2)}}

const TYPES={da:'Double-acting, single rod',through:'Double-acting, through rod',sa:'Single-acting, spring or load return',plunger:'Plunger (ram)',tandem:'Tandem, two pistons',tel:'Telescopic, single-acting',telda:'Telescopic, double-acting'};
const MOUNTS={MP5:['Cap eye, spherical bearing','pin','rear','pin'],MP3:['Cap eye, plain','pin','rear','pin'],MP1:['Cap clevis','pin','rear','pin'],
 MT1:['Trunnion at the head','pin','front','tr'],MT4:['Trunnion on the barrel','pin','mid','tr'],MT2:['Trunnion at the cap','pin','rear','tr'],
 MF1:['Head flange, rectangular','fix','front','fl'],MF3:['Head flange, round','fix','front','fl'],MF5:['Head flange, square','fix','front','fl'],
 MF2:['Cap flange, rectangular','fix','rear','fl'],MF4:['Cap flange, round','fix','rear','fl'],MF6:['Cap flange, square','fix','rear','fl'],
 MS2:['Side feet','fix','front','ft'],MX5:['Tapped holes in the head','fix','front','bo'],MX3:['Tie rods extended, head','fix','front','bo'],MX2:['Tie rods extended, cap','fix','rear','bo'],MX1:['Tie rods extended, both ends','fix','rear','bo']};
const RODENDS={male:['Male thread','fix','th'],female:['Female thread','fix','fe'],eye:['Screwed eye, plain','pin','th'],sph:['Screwed eye, spherical','pin','th'],fork:['Screwed clevis','pin','th'],weye:['Welded eye','pin','we'],wfork:['Welded clevis','pin','we'],wflange:['Welded flange plate','fix','we']};
const BUILD={screw:'Welded cap, screwed gland',bolt:'Welded cap, bolted head',ring:'Welded cap, retaining ring',mill:'Mill type, bolted both ends',tie:'Tie-rod',screw2:'Screwed cap and gland'};
const GUIDE={pin:'Guided, can pivot',fix:'Guided, held rigid',free:'Free, nothing guides it',sway:'Rigid, can shift sideways'};
const WTYPE={fillet:'Fillet',bevel:'Bevel, part penetration',full:'Full penetration, tested'};
const KFAC={pinpin:1,pinfix:.7,pinsway:2,fixpin:.7,fixfix:.5,fixfree:2,fixsway:1};

const DEF={name:'Cylinder 1',type:'da',mount:'MP5',re:'sph',build:'screw',guide:'pin',
 p:160,pmax:200,ptest:1.5,push:100,pull:50,eta:.9,back:0,
 D:100,d:56,di:0,stroke:500,x0:80,t:10,stages:3,ts:8,gap:4,
 mT:'E355SR',mR:'CM280',mC:'S355',mP:'S355',mN:'42CM',
 pB:50,pa:'nut',ptM:33,ptL:30,ptT:'cut',seal:.15,sealMax:.3,stop:0,gB:20,gL:50,
 rtM:42,rtL:56,rpD:50,rpB:35,rpO:110,rbN:8,rbM:16,rfT:30,
 capT:35,cwT:'bevel',cw:9,rwT:'bevel',rw:10,mwT:'fillet',mw:8,pwT:'bevel',pw:8,
 oB:0,oS:0,oT:0,oI:0,oBk:'yes',wB:0,wS:0,wT:0,wI:0,oBt:.05,oGt:.1,
 gtL:30,hbN:8,hbM:16,bc:'8.8',trN:4,trM:20,rrW:6,rrH:3,rrZ:14,
 mpD:50,mpB:35,mpO:110,eyeOff:60,mbN:8,mbM:16,mfT:30,ttD:50,ttL:40,xv:250,footL:60,
 Q:40,port:16,vmax:5,mass:500,cushL:0,angle:0,ecc:0,side:0,
 qty:10,cycles:200000,Sy:2,Sb:3,St:2,gF:1.5,Sburst:2.5,pbear:100,gbear:30,bmeth:'rod'};

// ---------- O-rings on the gland, after Luca's workbook, sheets "O-Ring Squeeze" and "O-Ring Dim." ----------
// ring section, groove depth t, groove width b, width with back-up ring b1 (width tolerance +0.25)
const ORING=[[1.5,1.2,2.1,3.5],[1.78,1.4,2.4,3.8],[2,1.6,2.6,4],[2.5,2,3.4,4.8],[2.62,2.1,3.6,5],[3,2.4,4,5.4],[3.5,2.8,4.7,6.1],[3.53,2.8,4.8,6.2],[4,3.2,5.4,6.8],[5,4.1,6.6,8.5],[5.33,4.3,7.1,9],[5.7,4.6,7.7,9.6],[6,4.9,8,10.8],[6.99,5.8,9.5,0],[7,5.8,9.5,0],[8,6.7,10.8,0],[8.5,7.2,11.5,0],[10,8.5,13.5,0]];
// allowed squeeze in %: lowest, highest for the loosest fit, highest for the tightest fit; allowed stretch on the groove in %
const OLIM={o:{lo:15,mid:20,hi:22,s0:1,s1:5},w:{lo:12,mid:16,hi:16,s0:1.2,s1:5}};
const OKEYS=['oT','oI','wT','wI'],near01=x=>+x.toFixed(2);
// r 'o' = main ring, 'w' = secondary (water) ring. A zero input means: choose a value
function oring(s,r,geo){
 const m=OLIM[r],dg=geo.tel?geo.st[0].od:geo.d,row=q=>ORING.find(x=>x[0]===q);
 const main=r==='o'?null:oring(s,'o',geo),auto=r==='o'?((geo.D-dg)/2>=5?geo.D:Math.ceil(dg+10)):Math.max(main.B+2,Math.min(geo.Do-2,s.build.startsWith('screw')&&geo.Dt?Math.ceil(geo.Dt)+2:main.B+6));
 const B=s[r+'B']||auto,room=(B-(r==='o'?dg:main.B-2*main.T))/2-2;
 let S=s[r+'S'];
 if(!S){const L=r==='o'?[7,5.33,3.53,2.62,2,1.5]:[3,2.5,2,1.5],top=r==='o'?(B>130?7:B>70?5.33:B>40?3.53:2.62):B>50?3:2.5;S=L.find(x=>x<=top&&row(x)[1]<=room)||1.5}
 const q=row(S),sq=T=>{const lo=(S-T-(s.oBt+s.oGt)/2)/S*100,hi=(S-T)/S*100;return{lo,hi,sf:Math.max(0,Math.min(lo/m.lo,m.mid/Math.max(lo,.01),m.hi/Math.max(hi,.01))+1e-9)}};
 const pick=(x,steps,ok)=>{for(const g of steps)for(const k of[0,1,-1]){const v=near01((Math.round(x/g+1e-9)+k)*g);if(ok(v))return v}return near01(x)};
 const Ta=r==='o'&&sq(q[1]).sf>=1?q[1]:pick(S*(1-(m.lo+Math.min(m.mid,m.hi))/200)-(s.oBt+s.oGt)/4,[.1,.05,.01],v=>sq(v).sf>=1),T=s[r+'T']||Ta,Gd=B-2*T;
 const str=I=>(Gd/I-1)*100,sfs=I=>{const e=str(I);return e<=0?0:Math.min(e/m.s0,m.s1/e)},Ia=pick(Gd/1.025,[.5,.1,.01],v=>sfs(v)>=1),I=s[r+'I']||Ia;
 return{B,S,T,Ta,Gd,I,Ia,...sq(T),str:str(I),sfs:sfs(I),b:s.oBk==='yes'?q[3]||0:q[2],m,room,dg}}

function compute(s,opt={}){
 const C=[],I=[],W=[],p=s.pmax*.1,pw=s.p*.1,tel=s.type==='tel'||s.type==='telda',da=['da','through','tandem','telda'].includes(s.type),plg=s.type==='plunger';
 const mt=MOUNTS[s.mount],re=RODENDS[s.re],bd=s.build,D=s.D,t=s.t,Do=D+2*t,N=Math.max(1e4,s.cycles);
 const add=(id,grp,part,name,val,lim,unit,by,f,o={})=>{let u=val/lim;if(!(u>=0))u=99;C.push({id,grp,part,name,val,lim,unit,by,f,u,sf:1/u,S:1,...o})};
 // data for the calculation sheet: kind of sheet, required safety factor, values
 const X=(id,k,S,v)=>{const c=C.findLast(c=>c.id===id);if(c){c.k=k;c.S=S;c.sf=S/c.u;c.v=v}};
 // --- stages / rod ---
 let st=[],d=s.d,bad='';
 if(tel){let b=D;for(let i=0;i<s.stages;i++){const od=b-2*s.gap,last=i===s.stages-1,id=last?0:od-2*s.ts;st.push({od,id,bore:b});b=id}d=st.at(-1).od;if(d<12)bad='The last stage has no room left. Use a larger bore, fewer stages or thinner sleeves.'}
 else if(d>=D)bad='The rod is as large as the bore. Choose a smaller rod or a larger bore.';
 const di=tel?0:Math.min(s.di,d-2);
 if(!bad&&plg&&D<d+2)bad='The barrel needs a little clearance around the plunger. Choose a larger bore.';
 const mT=mat(s.mT,t,s,'tube',Do),mR=mat(s.mR,d,s,'rod'),mC=mat(s.mC,s.capT,s,'cap'),mP=mat(s.mP,s.pB,s,'piston'),mN=mat(s.mN,s.rpD,s,'pin');
 const A=area(D),a=area(d),Ann=A-a;
 // --- areas ---
 let Ae,Ar,AeMin;
 if(tel){const ex=st.map(q=>s.type==='tel'?area(q.od):area(q.bore)),rt=st.map(q=>area(q.bore)-area(q.od));Ae=ex[0];AeMin=ex.at(-1);Ar=s.type==='telda'?Math.min(...rt):0;st.forEach((q,i)=>{q.A=ex[i];q.R=rt[i]})}
 else{Ae=AeMin=s.type==='through'?Ann:plg?a:s.type==='tandem'?2*A-a:A;Ar=s.type==='tandem'?2*Ann:da?Ann:0}
 const F1=p*Ae,F2=p*Ar,Fm=Math.max(F1,F2),Fr=pw*(Ae+Ar),PA=p*A; // push, pull, larger, fatigue range, end-cap force
 const FeEnd=tel?p*AeMin:F1; // thrust the last stage can pass on
 const geo={tel,st,d,di,Do,A,a,Ann,Ae,Ar,F1,F2,mt,re,da,plg};
 geo.Lt=(tel?s.stroke/s.stages:s.stroke)*(s.type==='tandem'?2:1)+s.pB*(s.type==='tandem'?2:1)+(s.type==='tandem'?s.gL:0)+s.gL+s.stop;
 geo.rear=s.capT+(mt[3]==='pin'?s.eyeOff:0);
 geo.closed=geo.rear+geo.Lt+s.x0;geo.open=geo.closed+s.stroke;
 if(bad)return{C,I,W,bad,geo,s};
 if(tel&&mt[2]==='mid'&&s.xv>geo.Lt)W.push('The trunnion position is beyond the end of the barrel.');
 // ---------- force ----------
 const Wp=(pw*AeMin-(da?s.back*.1*Ar:0))*s.eta,Wr=(pw*Ar-(da?s.back*.1*Ae:0))*s.eta;
 const szF=plg?'d':'D';
 if(s.push>0)add('push','Force','piston','Push force reaches the load',s.push,Wp/1e3,'kN',szF,`F = p·A·η = ${nf(pw)} × ${nf(AeMin)} × ${s.eta} = ${nf(Wp/1e3)} kN${tel?' (smallest stage)':''}`,{min:1});
 X('push','force',1,{p:pw,A:AeMin,eta:s.eta,L:s.push*1e3,pb:da?s.back*.1:0,Ab:Ar,dir:1});
 if(s.pull>0&&da)add('pull','Force','piston','Pull force reaches the load',s.pull,Math.max(Wr/1e3,.001),'kN',tel?'gap':'D',`F = p·A(annulus)·η = ${nf(pw)} × ${nf(Ar)} × ${s.eta} = ${nf(Wr/1e3)} kN`,{min:1});
 X('pull','force',1,{p:pw,A:Ar,eta:s.eta,L:s.pull*1e3,pb:da?s.back*.1:0,Ab:Ae,dir:-1});
 if(s.pull>0&&!da)W.push('This cylinder type cannot pull, so the pull load is ignored.');
 // ---------- barrel ----------
 const closed=bd!=='tie',sg=lame(p,D,Do,closed);
 add('wall','Pressure','tube','Barrel wall stress',sg.vm,mT.Re/s.Sy,'MPa','t',`Lamé at the bore: hoop ${nf(sg.h)}, radial ${nf(sg.r)}, axial ${nf(sg.z)} MPa. Von Mises ${nf(sg.vm)} MPa against Re/S = ${mT.Re}/${s.Sy}${closed?'':'. Tie rods carry the axial force'}`);
 X('wall','wall',s.Sy,{p,D,Do,Re:mT.Re,cl:closed});
 const lt=lame(p*s.ptest,D,Do,closed);
 add('test','Pressure','tube',`Barrel at test pressure, ${nf(s.pmax*s.ptest)} bar`,lt.vm,mT.Re/1.05,'MPa','t',`Von Mises at ${s.ptest} × pmax = ${nf(lt.vm)} MPa, must stay below Re/1.05 = ${nf(mT.Re/1.05)} MPa`);
 X('test','wall',1.05,{p:p*s.ptest,D,Do,Re:mT.Re,cl:closed});
 const pb=2/Math.sqrt(3)*mT.Re*Math.log(Do/D)*(2-mT.Re/mT.Rm);
 add('burst','Pressure','tube','Burst pressure',s.pmax*s.Sburst,pb*10,'bar','t',`Faupel: p = 2/√3·Re·ln(Do/Di)·(2 − Re/Rm) = ${nf(pb*10)} bar, needs ${s.Sburst} × ${s.pmax} bar`,{min:1});
 X('burst','burst',s.Sburst,{p,D,Do,Re:mT.Re,Rm:mT.Rm});
 const rad=(q,m)=>D/2/m.E*(q.h-.3*(q.r+q.z)),bul=rad(sg,mT);geo.bulge=bul;
 if(!plg&&s.type!=='tel')add('bulge','Pressure','tube','Bulging: seal gap under pressure',s.seal+bul,s.sealMax,'mm','t',`Bore radius grows u = r/E·(σh − ν(σr + σz)) = ${nf(bul)} mm. Seal gap ${s.seal} + ${nf(bul)} = ${nf(s.seal+bul)} mm`);
 X('bulge','bulge',1,{p,D,Do,E:mT.E,cl:closed,g0:s.seal,gmax:s.sealMax});
 const ps=s.pmax*A/Ann;
 if(s.type==='da'&&lame(ps*.1,D,Do,closed).vm>mT.Re)W.push(`If the rod-side port is ever blocked while pushing, rod-side pressure climbs to ${nf(ps)} bar and the barrel would yield. Fit a relief valve on that side.`);
 if(tel)st.slice(0,-1).forEach((q,i)=>{const l=lame(p,q.id,q.od,false),m=mat(s.mR,s.ts,s,'rod');add('sl'+i,'Pressure','rod',`Stage ${i+1} sleeve wall`,l.vm,m.Re/s.Sy,'MPa','ts',`Ø${nf(q.od)}/${nf(q.id)}: von Mises ${nf(l.vm)} MPa against ${m.Re}/${s.Sy}`);X('sl'+i,'wall',s.Sy,{p,D:q.id,Do:q.od,Re:m.Re,cl:false})});
 const kt=1.2375,cs=kt*p*(D/2)**2/s.capT**2;
 add('cap','Pressure','cap','End cap bending',cs,mC.Re/s.Sy,'MPa','capT',`Flat plate, supported edge: σ = 1.24·p·r²/h² = 1.24 × ${nf(p)} × ${nf(D/2)}² / ${s.capT}² = ${nf(cs)} MPa. Holes for ports are not included`);
 X('cap','cap',s.Sy,{p,D,h:s.capT,Re:mC.Re});
 if(di>0){const q=p*2*d*d/(d*d-di*di);add('hol','Pressure','rod','Hollow rod under outside pressure',da||plg?q:0,mR.Re/s.Sy,'MPa','d',`Hoop at the inner wall: σ = 2p·d²/(d² − di²) = ${nf(q)} MPa`);X('hol','hollow',s.Sy,{p:da||plg?p:0,d,di,Re:mR.Re})}
 // ---------- column ----------
 const Lrod=(tel?0:s.stroke)+s.x0,base=mt[1],end=s.guide,cosA=Math.cos(s.angle*PI/180);
 const tubeSeg=L=>({L,EI:mT.E*inert(Do,D),q:(area(Do)-A)*RHO*G*cosA+A*.9e-6*G*cosA,W:1e99});
 const segs=[];if(mt[2]==='rear')segs.push(tubeSeg(geo.rear+geo.Lt));if(mt[2]==='mid')segs.push(tubeSeg(Math.max(1,geo.Lt-s.xv)));
 if(tel)st.forEach((q,i)=>segs.push({L:s.stroke/s.stages+(i===st.length-1?s.x0:0),EI:mR.E*inert(q.od,q.id),q:(area(q.od)-area(q.id)*.9)*RHO*G*cosA,A:area(q.od)-area(q.id),z:inert(q.od,q.id)/(q.od/2),r:1}));
 else segs.push({L:Lrod,EI:mR.E*inert(d,di),q:(a-area(di))*RHO*G*cosA,A:a-area(di),z:inert(d,di)/(d/2),r:1});
 const L=segs.reduce((q,x)=>q+x.L,0),K=KFAC[base+end],An=a-area(di),szB=tel?'D':'d';geo.L=L;geo.K=K;
 if(opt.quick){}
 else if(!K){add('buck','Buckling','rod','Buckling',99,1,'','',`A pivoting mount with a free rod end is a mechanism: nothing holds it straight. Guide the rod end or use a fixed mount`)}
 else{
  const Pe=PI**2*mR.E*inert(d,di)/(K*L)**2,Pj=johnson(Pe,An,mR.E,mR.Re),lam=K*L/Math.sqrt(inert(d,di)/An);
  const c=column(segs,base,end),Ps=johnson(c.Pcr,An,mR.E,mR.Re);
  const rodF=`Rod alone over the whole length: L = ${nf(L,4)} mm, K = ${K}, slenderness ${nf(lam)}. Critical load ${nf(Pj/1e3)} kN (${Pe/An<=mR.Re/2?'Euler':'Johnson'})`,
   stF=`Barrel and ${tel?'stages':'rod'} as a stepped column over ${nf(L,4)} mm: critical load ${nf(Ps/1e3)} kN. Clearance in the bearings is not included`;
  const FB=tel?FeEnd:F1;geo.Pcr=s.bmeth==='rod'?Pj:Ps;geo.Pj=Pj;geo.Ps=Ps;geo.lam=lam;geo.FB=FB;
  const main=(s.bmeth==='rod')?[Pj,rodF]:[Ps,stF];
  add('buck','Buckling','rod','Buckling at full stroke',FB/1e3*s.Sb,main[0]/1e3,'kN',szB,`${main[1]}. Push ${nf(FB/1e3)} kN × safety ${s.Sb} = ${nf(FB*s.Sb/1e3)} kN. Actual safety ${nf(main[0]/FB)}`,{min:1});
 X('buck','buck',s.Sb,{F:FB,L,K,d,di,E:mR.E,Re:mR.Re,base,end,step:s.bmeth!=='rod',Fe:s.bmeth==='rod'?Pe:c.Pcr});
  I.push(['Critical load, rod only',nf(Pj/1e3),'kN'],['Critical load, barrel and rod',nf(Ps/1e3),'kN'],['Buckling length K·L',nf(K*L,4),'mm'],['Slenderness',nf(lam),'']);
  // Second-order rod stress. Load, weight and side load are all multiplied by the buckling factor and the
  // stress must stay below yield. Lying flat adds a bow of L/1000. See bench.js for the catalogue comparison.
  const nu=Math.max(s.Sb,s.Sy),e=s.ecc+L*cosA/1000,EIr=mR.E*inert(d,di),qr=An*RHO*G*cosA,zr=inert(d,di)/(d/2);
  const sg2=(s.bmeth==='rod'&&!tel?[{L:L/2,EI:EIr,q:qr,A:An,z:zr,r:1},{L:L/2,EI:EIr,q:qr,A:An,z:zr,r:1}]:segs).map(q=>({...q,q:q.q*nu}));
  const c2=column(sg2,base,end),so=c2.second(FB*nu,e,s.side*1e3*nu);let vm=1e9,wm=0,wg=sg2.at(-1),Mg=0;
  if(so){vm=0;sg2.forEach((q,i)=>{const x=FB*nu/q.A+so.M[i]/q.z;if(q.r&&x>vm){vm=x;wg=q;Mg=so.M[i]}});wm=so.w}
  add('bend','Buckling','rod',`Rod stress with sag, at ${nu} times the load`,vm,mR.Re,'MPa',tel?'ts':szB,so?`Load${cosA>.01?', own weight':''}${s.side?`, ${s.side} kN side load`:''} times ${nu}, ${nf(e)} mm offset or bow, amplified by the axial load: ${nf(vm)} MPa against yield ${mR.Re} MPa`:`${nu} times the push force is above the critical load`);
 X('bend','bend',nu,{F:FB,nu,e,A:wg.A,W:wg.z,M:so?Mg:Infinity,Re:mR.Re,L,w:qr,side:s.side*1e3,base,end});
  if(opt.x){ // real safety factor: multiply all loads until the stress reaches yield
   const g=k=>{const q=column(sg2.map(q=>({...q,q:q.q/nu*k})),base,end).second(FB*k,e,s.side*1e3*k);return q?Math.max(...sg2.map((x,i)=>x.r?FB*k/x.A+q.M[i]/x.z:0)):1e9};let lo=0,hi=200;for(let i=0;i<18;i++){const m=(lo+hi)/2;g(m)<=mR.Re?lo=m:hi=m}
   const q=C.at(-1);q.sf=lo;q.v.SF=lo}
 }
 if(F2>0)add('rodt','Buckling','rod','Rod tension when pulling',F2/An,mR.Re/s.Sy,'MPa',szB,`σ = F/A = ${nf(F2/1e3)} kN / ${nf(An)} mm² = ${nf(F2/An)} MPa`);
 X('rodt','tension',s.Sy,{F:F2,d,di,Re:mR.Re});
 // ---------- guides ----------
 if(!plg&&!tel){const lg=Math.max(5,s.pB/2+s.stop+s.gL/2),w=(a-area(di))*RHO*G*cosA*Lrod,H=s.side*1e3,Rg=H*(Lrod+lg)/lg+(end==='free'||end==='sway'?w*(Lrod/2+lg)/lg:w/2),pr=Rg/(d*s.gB);
  add('guide','Buckling','gland','Gland guide ring pressure',pr,s.gbear,'MPa','stop',`Side reaction ${nf(Rg/1e3)} kN over Ø${d} × ${s.gB} mm = ${nf(pr)} MPa. Guide distance ${nf(lg)} mm`);X('guide','guide',1,{H,L:Lrod,lg,Rw:Rg-H*(Lrod+lg)/lg,d,b:s.gB,plim:s.gbear})}
 // ---------- threads ----------
 const inT=(d,L)=>.875*PI*d*Math.min(L,d*1.5),exT=(d,P,L)=>.75*PI*(d-1.0825*P)*Math.min(L,d*1.5);
 const fatT=(dM,Nc)=>.85*(150/Math.min(Math.max(dM,6),40)+45)*Math.max(1,(2e6/Nc)**(1/3));
 const thread=(id,part,nm,M,T,Len,F,Fc,mE,mI,kM,kL,phi)=>{const P=pitch(T,M),As=stressA(M,P),sf=mE.Re/s.St;
  add(id+'T','Threads',part,`${nm} M${M}×${P}: tension`,F/As,sf,'MPa',kM,`As = π/4·(d − 0.938P)² = ${nf(As)} mm². σ = ${nf(F/1e3)} kN / As = ${nf(F/As)} MPa against Re/S = ${mE.Re}/${s.St}`);X(id+'T','thrT',s.St,{F,M,P,Re:mE.Re});
  const sa=phi*Fc/2/As,sl=fatT(M,N);add(id+'F','Threads',part,`${nm}: fatigue`,sa,sl,'MPa',kM,`Stress amplitude ${nf(sa)} MPa for ${nf(N)} cycles. Limit ${nf(sl)} MPa from 0.85·(150/d + 45)${phi<1?`. Preloaded: ${phi*100}% of the load change reaches the thread`:', no help from preload assumed'}`);X(id+'F','thrF',1,{dF:Fc,n:1,phi,M,P,N});
  if(kL){const e=exT(M,P,Len),i=inT(M,Len),te=F/e/(.577*mE.Re/s.St),ti=F/i/(.577*mI.Re/s.St),w=te>ti;
   add(id+'S','Threads',part,`${nm}: thread length ${Len} mm`,w?F/e:F/i,.577*(w?mE:mI).Re/s.St,'MPa',kL,`Shear of the ${w?'rod':'nut or eye'} thread: ${nf(F/1e3)} kN / ${nf(w?e:i)} mm². Length counts up to 1.5·d`);X(id+'S','thrS',s.St,{F,M,P,Le:Math.min(Len,M*1.5),ext:w,Re:(w?mE:mI).Re})}
  return{As,P}};
 const nut={Re:640},psn=!plg&&!tel;
 if(psn){
  if(s.pa==='weld'){}
  else{const F=Math.max(p*Ann*(da?1:0),p*area(s.ptM)),q=thread('pt','piston','Piston thread',s.ptM,KK,s.ptL,F,F*pw/p,mR,s.pa==='nut'?nut:mP,'ptM','ptL',1);
   const seat=area(d)-area(s.ptM+2),sb=seat>0?PA/seat:1e9;add('seat','Threads','piston','Shoulder under the piston',sb,Math.min(mR.Re,mP.Re)/1.2,'MPa','d',`Ring between rod Ø${d} and thread M${s.ptM}: ${nf(Math.max(seat,0))} mm² carries ${nf(PA/1e3)} kN`);X('seat','seat',1.2,{F:PA,d,M:s.ptM,Re:Math.min(mR.Re,mP.Re)});
   const Fv=Math.min(1.3*F,.7*mR.Re*q.As),d2=s.ptM-.6495*q.P,Tq=Fv*(.159*q.P+.577*d2*.14+.14*s.ptM*1.25/2)/1e3;
   I.push(['Piston thread preload',nf(Fv/1e3),'kN'],['Piston thread torque, µ = 0.14',nf(Tq),'N·m']);
   if(s.ptM>d-3)W.push('The piston thread leaves no shoulder on the rod.')}
  const b=Math.min(d/2,s.pa==='nut'?.75*s.ptM:d/2),pbn=annular(p,D/2,b,s.pB);
  add('pist','Pressure','piston','Piston thickness',pbn,mP.Re/s.Sy,'MPa','pB',`Ring plate held at Ø${nf(2*b)}: bending ${nf(pbn)} MPa for ${s.pB} mm. Seal grooves are not subtracted`);X('pist','piston',s.Sy,{p,D,db:2*b,h:s.pB,Mb:pbn*s.pB**2/6,Re:mP.Re})}
 if(re[2]==='th'){const F=Math.max(F2,.15*F1),Fc=Math.max(Fr*F2/(F1+F2||1),.15*F1);thread('rt','rodend','Rod end thread',s.rtM,KK,s.rtL,F,Fc,mR,s.re==='male'?mC:mP,'rtM','rtL',1);
  const As=stressA(s.rtM,pitch(KK,s.rtM));add('rtC','Threads','rodend','Rod end thread: push',FeEnd/As,mR.Re/1.2,'MPa','rtM',`All the push through the thread core: ${nf(FeEnd/1e3)} kN / ${nf(As)} mm²`);
 X('rtC','thrT',1.2,{F:FeEnd,M:s.rtM,P:pitch(KK,s.rtM),Re:mR.Re,push:1});
  add('rtd','Threads','rodend','Rod end thread fits the rod',s.rtM,d,'mm',szB,`M${s.rtM} on a Ø${nf(d)} rod`,{min:0});X('rtd','fit',1,{M:s.rtM,d})
  const k=KK.find(q=>q[0]>=s.rtM);if(k)I.push([`ISO 4395 length for M${k[0]}×${k[1]}`,k[2]+(k[3]?' or '+k[3]:''),'mm'])}
 if(re[2]==='fe'){const An2=area(d)-area(s.rtM),F=Math.max(F2,.15*F1),P=pitch(KK,s.rtM);
  add('feN','Threads','rodend','Wall around the female thread',FeEnd/Math.max(An2,1),mR.Re/s.St,'MPa',szB,`${nf(FeEnd/1e3)} kN / (rod − M${s.rtM}) = ${nf(FeEnd/Math.max(An2,1))} MPa`);
 X('feN','ring',s.St,{F:FeEnd,Do:d,Dt:s.rtM,Re:mR.Re,rod:1});
  add('feT','Threads','rodend',`Screw M${s.rtM}×${P}, class ${s.bc}: tension`,F/stressA(s.rtM,P),CLASS[s.bc][0]/s.St,'MPa','rtM',`${nf(F/1e3)} kN / ${nf(stressA(s.rtM,P))} mm²`);
 X('feT','thrT',s.St,{F,M:s.rtM,P,Re:CLASS[s.bc][0]});
  add('feS','Threads','rodend',`Female thread length ${s.rtL} mm`,F/inT(s.rtM,s.rtL),.577*mR.Re/s.St,'MPa','rtL',`Shear in the rod: ${nf(F/1e3)} kN / ${nf(inT(s.rtM,s.rtL))} mm²`);X('feS','thrS',s.St,{F,M:s.rtM,P,Le:Math.min(s.rtL,1.5*s.rtM),ext:false,Re:mR.Re})}
 // ---------- gland and head ----------
 const bolts=(id,grp,part,nm,n,M,F,Fc,kM)=>{const P=pitch(COARSE,M),As=stressA(M,P),q=CLASS[s.bc],sf=q[0]/s.St,sg=F/n/As;
  add(id,grp,part,`${nm}: ${n} × M${M}, class ${s.bc}`,sg,sf,'MPa',kM,`${nf(F/1e3)} kN / (${n} × ${nf(As)} mm²) = ${nf(sg)} MPa against ${q[0]}/${s.St}`);X(id,'bolt',s.St,{F,n,M,P,Re:q[0]});
  const sa=.25*Fc/n/2/As,sl=fatT(M,N);add(id+'F',grp,part,`${nm}: fatigue`,sa,sl,'MPa',kM,`Preloaded, 25% of the load change reaches the bolt: amplitude ${nf(sa)} MPa, limit ${nf(sl)} MPa`);X(id+'F','thrF',1,{dF:Fc,n,phi:.25,M,P,N});
  const Fv=Math.min(1.5*F/n,.7*q[0]*As);I.push([`${nm}: preload each`,nf(Fv/1e3),'kN'],[`${nm}: torque each, µ = 0.14`,nf(Fv*(.159*P+.577*(M-.65*P)*.14+.14*M*1.25/2)/1e3),'N·m'])};
 if(bd==='screw'||bd==='screw2'){const P=D<50?1.5:D<=160?2:3,Dt=Math.ceil(D+2*P),e=exT(Dt,P,s.gtL),i=inT(Dt,s.gtL),ue=PA/e/(.577*mC.Re),ui=PA/i/(.577*mT.Re),w=ue>ui,An=area(Do)-area(Dt),v=PA/Math.max(An,.01);
  geo.Dt=Dt;add('gl','Threads','gland',`${bd==='screw2'?'Cap and gland':'Gland'} thread M${Dt}×${P}: length ${s.gtL} mm`,w?PA/e:PA/i,.577*(w?mC:mT).Re/s.St,'MPa','gtL',`Piston pushed against the gland: ${nf(PA/1e3)} kN. Shear area in the ${w?'gland':'barrel'} ${nf(w?e:i)} mm²`);X('gl','thrS',s.St,{F:PA,M:Dt,P,Le:s.gtL,ext:w,Re:(w?mC:mT).Re,gland:1});
  add('gn','Threads','tube','Barrel left behind the gland thread',v,mT.Re/s.Sy,'MPa','t',`${nf(PA/1e3)} kN / ring Ø${Do}–Ø${Dt} (${nf(Math.max(An,0))} mm²) = ${nf(v)} MPa`);X('gn','ring',s.Sy,{F:PA,Do,Dt,Re:mT.Re})}
 if(bd==='bolt'||bd==='mill')bolts('hb','Threads','gland',bd==='mill'?'Head and cap bolts':'Head bolts',s.hbN,s.hbM,PA,pw*A,'hbM');
 if(bd==='tie'){bolts('tr','Threads','gland','Tie rods',s.trN,s.trM,PA,pw*A,'trM')}
 if(bd==='ring'){const w=PA/(PI*D*s.rrW),b=PA/(PI*(D+s.rrH)*s.rrH),z=PA/(PI*(D+2*s.rrH)*s.rrZ),n=PA/Math.max(area(Do)-area(D+2*s.rrH),.01);
  add('r1','Threads','gland','Retaining ring shear',w,.577*mN.Re/s.St,'MPa','rrW',`${nf(PA/1e3)} kN / (π·D·w) = ${nf(w)} MPa. The ring uses the pin material`);X('r1','rshear',s.St,{F:PA,D,w:s.rrW,Re:mN.Re});
  add('r2','Threads','gland','Ring groove contact pressure',b,mT.Re/1.2,'MPa','rrH',`${nf(PA/1e3)} kN / (π·(D + h)·h) = ${nf(b)} MPa`);X('r2','groove',1.2,{F:PA,D,h:s.rrH,Re:mT.Re});
  add('r3','Threads','tube','Barrel edge beyond the groove: shear',z,.577*mT.Re/s.St,'MPa','rrZ',`${nf(PA/1e3)} kN / (π·Ø${nf(D+2*s.rrH)} × ${s.rrZ}) = ${nf(z)} MPa`);X('r3','rshear',s.St,{F:PA,D:D+2*s.rrH,w:s.rrZ,Re:mT.Re,edge:1});
  add('r4','Threads','tube','Barrel left behind the groove',n,mT.Re/s.Sy,'MPa','t',`Net ring Ø${Do}–Ø${nf(D+2*s.rrH)}: ${nf(n)} MPa`);X('r4','ring',s.Sy,{F:PA,Do,Dt:D+2*s.rrH,Re:mT.Re})}
 // ---------- welds ----------
 const weld=(id,part,nm,type,F,Fc,len,sz,full,m1,m2,k,note='')=>{const m=m1.fw/m1.bw<m2.fw/m2.bw?m1:m2,pen=type==='bevel',a=type==='full'?full:pen?Math.max(Math.min(sz,full)-2,.1):sz,A=a*len;
  if(m1.w===0||m2.w===0)W.push(`${nm}: ductile iron cannot take a load-bearing weld. Choose steel or another construction.`);else if(m1.w<1||m2.w<1)W.push(`${nm}: one of the materials needs preheating and a qualified weld procedure, or loses strength beside the weld.`);
  const by=type==='full'?'':k,nmS=`${nm}, ${type==='full'?'full penetration':type==='bevel'?`bevel ${sz} mm deep`:`fillet a = ${sz} mm`}`;
  if(type==='full'){const r=Math.min(m1.rw,m2.rw);add(id,'Welds',part,nmS,s.gF*F/A,r,'MPa',by,`σ = ${s.gF} × ${nf(F/1e3)} kN / (${nf(len)} × ${nf(a)} mm) = ${nf(s.gF*F/A)} MPa against yield beside the weld${note}`);X(id,'weld',s.gF,{F,a,l:len,gF:s.gF,Re:r,type,part})}
  else{const v=s.gF*Math.SQRT2*F/A,l=m.fw/(m.bw*1.25);add(id,'Welds',part,nmS,v,l,'MPa',by,`EN 1993-1-8: √(σ⊥² + 3τ⊥²) = √2·γF·F/(a·l) = ${nf(v)} MPa, throat ${nf(a)} mm × ${nf(len)} mm. Limit fu/(βw·γM2) = ${m.fw}/(${m.bw} × 1.25)${pen?'. 2 mm is taken off the bevel depth':''}${note}`);X(id,'weld',s.gF*1.25,{F,a,l:len,gF:s.gF,fu:m.fw,bw:m.bw,type,part})}
  const cat=type==='full'?71:36,fr=cat*(2e6/Math.min(N,5e6))**(1/3)/1.35,r=Fc/A;
  add(id+'F','Welds',part,`${nm}: fatigue`,r,fr,'MPa',by,`Stress range ${nf(r)} MPa for ${nf(N)} cycles. EN 1993-1-9 category ${cat}: limit ${nf(fr)} MPa with γMf = 1.35`);X(id+'F','weldF',1.35,{dF:Fc,a,l:len,cat,N:Math.min(N,5e6),type,part})};
 const wl=PI*(s.cwT==='fillet'?Do:Do-t);
 if(['screw','bolt','ring'].includes(bd))weld('cw','cap','Cap to barrel weld',s.cwT,PA,pw*A,wl,s.cw,t,mT,mC,'cw');
 if(bd==='mill')weld('cw','cap','Flange to barrel welds',s.cwT,PA,pw*A,wl,s.cw,t,mT,mC,'cw');
 if(bd==='bolt')weld('hw','gland','Head flange to barrel weld',s.cwT,PA,pw*A,wl,s.cw,t,mT,mC,'cw');
 if(psn&&s.pa==='weld'){const F=Math.max(da?p*Ann:0,.15*PA);weld('pw','piston','Piston to rod weld',s.pwT,F,F*pw/p,PI*(s.pwT==='bevel'?d-Math.min(s.pw,d/2):d),s.pw,d/4,mR,mP,'pw')}
 if(re[2]==='we'){const F=Math.max(FeEnd,F2);weld('rw','rodend',`${re[0]} to rod weld`,s.rwT,F,tel?pw*AeMin:Fr,PI*(s.rwT==='bevel'?d-Math.min(s.rw,d/2):d),s.rw,d/4,mR,mC,'rw')}
 // ---------- pins, eyes ----------
 const pin=(pre,part,F,dp,b,O,m,kd,kb,ko)=>{const M=F/8*(2*b+4),sb=32*M/(PI*dp**3),mp=mat(s.mN,dp,s,'pin');
  add(pre+'v','Mounting',part,'Pin shear',F/2/area(dp),.577*mp.Re/s.Sy,'MPa',kd,`Two shear planes: ${nf(F/1e3)} kN / (2 × ${nf(area(dp))} mm²)`);X(pre+'v','pinv',s.Sy,{F,dp,Re:mp.Re});
  add(pre+'b','Mounting',part,'Pin bending',sb,mp.Re/s.Sy,'MPa',kd,`M = F/8·(b + 2a + 4c) = ${nf(M/1e3)} N·m, with outer plates of half the eye width and 1 mm gaps`);X(pre+'b','pinb',s.Sy,{F,dp,b,Re:mp.Re});
  add(pre+'p','Mounting',part,'Pin contact pressure',F/dp/b,s.pbear,'MPa',kb,`${nf(F/1e3)} kN / (${dp} × ${b} mm)`);X(pre+'p','pinp',1,{F,dp,b,plim:s.pbear});
  add(pre+'o','Mounting',part,'Eye tear-out',O>dp?F/((O-dp)*b):1e9,.577*m.Re/s.Sy,'MPa',ko,`Shear beside the hole: ${nf(F/1e3)} kN / (2 × ${nf((O-dp)/2)} × ${b} mm)`);X(pre+'o','eye',s.Sy,{F,dp,O,b,Re:m.Re})};
 const lbl=(from,t)=>C.slice(from).forEach(c=>c.name=t+': '+c.name.toLowerCase());
 if(re[1]==='pin'){const n=C.length;pin('rp','rodend',Math.max(FeEnd,F2),s.rpD,s.rpB,s.rpO,mC,'rpD','rpB','rpO');lbl(n,'Rod end')}
 if(s.re==='wflange'){const F=Math.max(F2,.15*F1);bolts('rb','Mounting','rodend','Rod flange bolts',s.rbN,s.rbM,F,pw*Ar,'rbM');const ar=1.25*s.rbM+5,sg=6*Math.max(F2,.15*F1)*ar/(PI*d*s.rfT**2);add('rf','Mounting','rodend','Rod flange thickness',sg,mC.Re/s.Sy,'MPa','rfT',`Bending at the rod: 6·F·e/(π·d·h²), e = ${nf(ar)} mm, gives ${nf(sg)} MPa`);X('rf','plate',s.Sy,{F:Math.max(F2,.15*F1),e:ar,Do:d,h:s.rfT,Re:mC.Re})}
 // ---------- cylinder mounting ----------
 const kind=mt[3];
 if(kind==='pin'){const n=C.length;pin('mp','mount',Fm,s.mpD,s.mpB,s.mpO,mC,'mpD','mpB','mpO');lbl(n,'Cap mount');
  if(bd!=='tie')weld('mw','mount','Mount to cap weld',s.mwT,Fm,Fr,2*(s.mpB+s.mpO),s.mw,s.mpB*s.mpO/2/(s.mpB+s.mpO),mC,mC,'mw')}
 if(kind==='fl'){const F=Fm,ar=1.25*s.mbM+5;bolts('mb','Mounting','mount','Mounting bolts',s.mbN,s.mbM,F,Fr,'mbM');const sg=6*F*ar/(PI*Do*s.mfT**2);add('mf','Mounting','mount','Mounting flange thickness',sg,mC.Re/s.Sy,'MPa','mfT',`Bending at the barrel: 6·F·e/(π·Do·h²), e = ${nf(ar)} mm, gives ${nf(sg)} MPa`);X('mf','plate',s.Sy,{F,e:ar,Do,h:s.mfT,Re:mC.Re});
  if(bd!=='tie')weld('mw','mount','Mounting flange weld',s.mwT,F,Fr,PI*Do*(s.mwT==='fillet'?2:1),s.mw,s.mfT,mT,mC,'mw',s.mwT==='fillet'?'. One fillet on each side':'')}
 if(kind==='bo')bolts('mb','Mounting','mount',s.mount==='MX5'?'Mounting screws':'Extended tie rods',s.mbN,s.mbM,Fm,Fr,'mbM');
 if(kind==='tr'){const f=Fm/2,M=f*s.ttL/2,sb=32*M/(PI*s.ttD**3);
  add('tv','Mounting','mount','Trunnion: bending and shear',Math.sqrt(sb*sb+3*(f/area(s.ttD))**2),mC.Re/s.Sy,'MPa','ttD',`Half the force on each side at mid-length: bending ${nf(sb)}, shear ${nf(f/area(s.ttD))} MPa`);
 X('tv','trun',s.Sy,{F:Fm,dt:s.ttD,L:s.ttL,Re:mC.Re});
  add('tp','Mounting','mount','Trunnion contact pressure',f/(s.ttD*s.ttL),s.pbear,'MPa','ttL',`${nf(f/1e3)} kN / (${s.ttD} × ${s.ttL} mm)`);
 X('tp','trunp',1,{F:Fm,dt:s.ttD,L:s.ttL,plim:s.pbear});
  if(bd!=='tie'||s.mount==='MT4')weld('mw','mount','Trunnion ring to barrel weld',s.mwT,Fm,Fr,2*PI*Do,s.mw,t,mT,mC,'mw','. Ring welded on both sides')}
 if(kind==='ft'){const h=Do/2+15,span=Math.max(geo.Lt*.7,s.footL),P=pitch(COARSE,s.mbM),As=stressA(s.mbM,P),v=Fm/s.mbN/As,T=Fm*h/span/(s.mbN/2)/As,q=Math.sqrt(T*T+3*v*v);
  add('fb','Mounting','mount',`Foot bolts: ${s.mbN} × M${s.mbM}, class ${s.bc}`,q,CLASS[s.bc][0]/s.St,'MPa','mbM',`Shear ${nf(v)} and tilting tension ${nf(T)} MPa. Shear keys would take the shear off the bolts`);
 X('fb','foot',s.St,{F:Fm,n:s.mbN,M:s.mbM,P,h,Ls:span,Re:CLASS[s.bc][0]});
  if(bd!=='tie')weld('mw','mount','Foot welds',s.mwT,Fm*Math.hypot(1,2*h/span),Fr*Math.hypot(1,2*h/span),4*2*s.footL,s.mw,12,mT,mC,'mw','. Four feet welded on both sides, tilting included')}
 // ---------- O-rings ----------
 for(const[r,nm]of[['o','Main O-ring'],['w','Secondary (water) O-ring']]){const o=oring(s,r,geo),m=o.m,pc=x=>nf(x);geo[r+'r']=o;
  add(r+'sq','O-rings','gland',`${nm}: squeeze`,o.hi,m.hi,'%',r+'T',`Groove depth ${nf(o.T,4)} mm for a ${o.S} mm ring gives ${pc(o.lo)} to ${pc(o.hi)} % squeeze`,{u:o.sf>0?1/o.sf:99,txt:`<b>${pc(o.lo)} to ${pc(o.hi)}</b> of ${m.lo} to ${m.hi} %`,tv:`${pc(o.lo)} to ${pc(o.hi)} %`,tl:`${m.lo} to ${m.hi} %`});
  X(r+'sq','osq',1,{Bmin:o.B,tB:s.oBt,Gmax:o.Gd,tG:s.oGt,S:o.S,qlo:m.lo,qmid:m.mid,qhi:m.hi,wd:o.b,bk:s.oBk==='yes',r});
  add(r+'st','O-rings','gland',`${nm}: initial squeeze (stretch)`,-o.str,-m.s1,'%',r+'I',`Ring inside diameter ${nf(o.I,4)} mm on a groove of ${nf(o.Gd,4)} mm`,{u:o.sfs>0?1/o.sfs:99,txt:`<b>${o.str>0?'−':''}${pc(Math.abs(o.str))}</b> of −${m.s1} to −${m.s0} %`,tv:`${o.str>0?'−':''}${pc(Math.abs(o.str))} %`,tl:`−${m.s1} to −${m.s0} %`});
  X(r+'st','ost',1,{Gmax:o.Gd,Id:o.I,s0:m.s0,s1:m.s1,S:o.S,given:!!s[r+'I']});
  if(o.room+2<=o.T)W.push(`The ${r==='o'?'main':'secondary'} O-ring groove is too deep for this place on the gland. Choose a thinner ring or a larger seat bore.`);
  if(s.oBk==='yes'&&!o.b)W.push(`The table has no groove width with back-up ring for a ${o.S} mm O-ring.`);
  if(s[r+'B']&&o.B>=Do)W.push(`The ${r==='o'?'main':'secondary'} O-ring seat bore is larger than the barrel.`)}
 // ---------- motion ----------
 const Q=s.Q*1e6/60,v1=Q/Ae,v2=Ar?Q/Ar:0,vol=tel?st.reduce((q,x)=>q+x.A*s.stroke/s.stages,0):Ae*s.stroke,vr=tel&&Ar?st.reduce((q,x)=>q+x.R*s.stroke/s.stages,0):Ar*s.stroke,vp=Q/area(s.port)/1e3;
 add('port','Motion','tube',`Oil speed in the port, DN ${s.port}`,vp,s.vmax,'m/s','port',`v = Q/A = ${s.Q} l/min through Ø${s.port} mm = ${nf(vp)} m/s`);
 X('port','port',1,{Q:s.Q,dp:s.port,vmax:s.vmax});
 if(s.cushL>0&&s.type==='da'){const ds=d+(D-d)*.3,Ac=A-area(ds),E=.5*s.mass*(v1/1e3)**2*1e3+pw*A*s.cushL,pc=E/(Ac*s.cushL),lim=mT.Re/1.5/(lame(1,D,Do,closed).vm);
  add('cush','Motion','gland','End cushion pressure',pc*10,lim*10,'bar','cushL',`Energy ${nf(E/1e3)} J (moving mass and drive pressure) over ${s.cushL} mm. Cushion sleeve assumed Ø${nf(ds)} mm`);X('cush','cush',1.5,{m:s.mass,v:v1/1e3,p:pw,A,Lc:s.cushL,Ac,plim:lim})}
 geo.perf=[['Push force at working pressure',nf(pw*Ae/1e3),'kN'],...(tel?[['Push force, last stage',nf(pw*AeMin/1e3),'kN']]:[]),...(da?[['Pull force at working pressure',nf(pw*Ar/1e3),'kN'],['Area ratio',nf(Ae/Ar),'']]:[]),
  ['Pressure needed for the push load',nf(s.push*1e3/AeMin/s.eta*10),'bar'],...(da?[['Pressure needed for the pull load',nf(s.pull*1e3/Ar/s.eta*10),'bar']]:[]),
  ['Speed out'+(tel?', first stage':''),nf(v1),'mm/s'],...(da?[['Speed in'+(tel?', smallest area':''),nf(v2),'mm/s']]:[]),['Time out',nf(vol/Q),'s'],...(da?[['Time in',nf(vr/Q),'s']]:[]),
  ['Oil volume out',nf(vol/1e6),'l'],...(da?[['Oil volume in',nf(vr/1e6),'l']]:[]),['Hydraulic power',nf(pw*Q/1e6),'kW'],
  ['Bore growth on diameter at max pressure',nf(2*bul),'mm'],['Give of the oil column at working pressure',nf(pw*s.stroke/1400),'mm']];
 for(const[r,nm]of[['o','Main O-ring'],['w','Secondary O-ring']]){const o=geo[r+'r'];geo.perf.push([`${nm}, inside Ø × section${s[r+'I']?'':' (suggested)'}`,`${nf(o.I,4)} × ${o.S}`,'mm'],[`${nm} groove, Ø × depth × width`,`${nf(o.Gd,4)} × ${nf(o.T,4)} × ${o.b||'no value'}`,'mm'])}
 const steel=(area(Do)-A)*geo.Lt+area(Do)*s.capT+(area(D)-a)*(s.gL+(plg||tel?0:s.pB*(s.type==='tandem'?2:1)))+(tel?st.reduce((q,x)=>q+(area(x.od)-area(x.id))*(geo.Lt),0):(a-area(di))*(geo.Lt+s.x0+(s.type==='through'?s.stroke+s.x0:0)));
 geo.kg=steel*RHO;
 geo.perf.push(['Length closed, mount to rod end',nf(geo.closed,4),'mm'],['Length open',nf(geo.open,4),'mm'],['Weight without fittings, about',nf(steel*RHO),'kg']);
 if(Fm>0&&s.type==='through'&&mt[2]==='rear')W.push('A through rod leaves no room for a mount on the cap end. Choose a head, barrel or foot mounting.');
 if((s.mount[1]==='X')&&s.mount!=='MX5'&&bd!=='tie')W.push('Extended tie-rod mountings need the tie-rod construction.');
 if(bd==='tie'&&s.stroke>1500)W.push('Long tie-rod cylinders need intermediate supports for the tie rods.');
 if(N>5e6)W.push('Above 5 million cycles the weld and thread limits stay at their 5 million value. Check the design by test.');
 return{C,I,W:[...new Set(W)],geo,s,bad:''}}

// smallest catalogue size that satisfies every check tied to one dimension
const keysOf=r=>[...new Set(r.C.map(c=>c.by).filter(Boolean))];
// a plunger's barrel follows the plunger
function withSize(s,k,v){const o={...s,[k]:v};if(s.type==='plunger'&&k==='d')o.D=CAND.D.find(x=>x>=v*1.05)||v+20;return o}
function needed(s,key){if(OKEYS.includes(key)){const r=compute(s,{quick:1});return r.bad?null:r.geo[key[0]+'r'][key[1]+'a']}
 const L=CAND[key],ok=v=>{const r=compute(withSize(s,key,v),{quick:key!=='D'&&key!=='d'});return!r.bad&&r.C.every(c=>c.by!==key||c.u<=1)};
 let lo=0,hi=L.length-1;if(key==='d'&&s.type!=='plunger'){while(hi>=0&&L[hi]>=s.D)hi--;if(hi<0)return null}
 if(key==='D'){while(lo<hi&&compute({...s,D:L[lo]},{quick:1}).bad)lo++}
 if(!ok(L[hi])){for(;lo<hi;lo++)if(ok(L[lo]))return L[lo];return null}while(lo<hi){const m=(lo+hi)>>1;ok(L[m])?hi=m:lo=m+1}return L[lo]}
const ORDER=['D','d','gap','ts','t','capT','pB','stop','ptM','rtM','ptL','rtL','gtL','hbM','trM','rrW','rrH','rrZ','rpB','rpD','rpO','mpB','mpD','mpO','ttL','ttD','mbM','mfT','rbM','rfT','cw','rw','mw','pw','footL','port','cushL'];
const WT={cw:'cwT',rw:'rwT',mw:'mwT',pw:'pwT'};
const up=(k,v)=>CAND[k].find(x=>x>=v)||v;
// practical minimum sizes used by auto-size, on top of the strength checks
function floor(k,s){return k==='pB'?up(k,.4*s.D):k==='gtL'?up(k,.2*s.D):k==='ptL'?up(k,.8*s.ptM):k==='rtL'?(s.re==='female'?up(k,s.rtM):(KK.find(q=>q[0]>=s.rtM)||[0,0,0])[2]):0}
function autosize(s0){let s={...s0};const big=(k)=>{const i=CAND[k].findIndex(v=>v>s[k]);if(i<0)return false;s[k]=CAND[k][i];return true};
 if(s.type==='plunger')s.D=CAND.D.find(v=>v>=s.d*1.05)||s.D;
 for(let pass=0;pass<14;pass++){const before=JSON.stringify(s);
  for(const k of ORDER){let r=compute(s,{quick:k!=='D'&&k!=='d'});if(r.bad){big('D');r=compute(s,{quick:k!=='D'&&k!=='d'})}
   if(!r.C.some(c=>c.by===k))continue;let v=needed(s,k);
   if(k==='D'&&v==null&&/^tel/.test(s.type)){big('ts');continue}
   if(k==='D'&&v!=null&&pass>0)v=Math.max(v,s.D);
   if(k==='d'){if(v==null){big('D');continue}if(pass>0)v=Math.max(v,s.d)}
   if(k==='t'&&v!=null&&pass>0)v=Math.max(v,s.t);
   if(WT[k]){const lim0=k==='cw'?s.t:k==='rw'||k==='pw'?r.geo.d/4:r.geo.mt[3]==='pin'?s.mpB/2:r.geo.mt[3]==='fl'?s.mfT:12,T=WT[k],lim=()=>s[T]==='fillet'?Math.min(lim0,12):lim0;
    while((v==null||v>lim())&&s[T]!=='full'){s[T]=s[T]==='fillet'?'bevel':'full';if(s[T]==='full')break;v=needed(s,k)}if(s[T]==='full')continue}
   if(v!=null&&pass>3)v=Math.max(v,s[k]); // stop two sizes chasing each other
   if(v!=null)s=withSize(s,k,Math.max(v,floor(k,s)));else if(k==='t'||k==='gap'||k==='ts')big('D')}
  // full-penetration welds can only be fixed by more wall or more rod
  const r=compute(s);r.C.filter(c=>c.u>1&&!c.by).forEach(c=>{if(/^(cw|hw)/.test(c.id))big('t');if(/^(rw|pw)/.test(c.id))big('d');if(/^mw/.test(c.id))big(r.geo.mt[3]==='pin'?'mpB':r.geo.mt[3]==='fl'?'mfT':r.geo.mt[3]==='ft'?'footL':'t')});
  if(JSON.stringify(s)===before)break}
 {const r=compute(s,{quick:1});if(!r.bad)for(const k of OKEYS)if(s[k]&&r.C.some(c=>c.by===k&&c.u>1))s[k]=0} // back to automatic when a typed value fails
 return s}
function maxStroke(s){let lo=0,hi=20000;const ok=x=>{const r=compute({...s,stroke:x});return!r.bad&&r.C.filter(c=>c.id==='buck'||c.id==='bend').every(c=>c.u<=1)};if(!ok(1))return 0;for(let i=0;i<14;i++){const m=(lo+hi)/2;ok(m)?lo=m:hi=m}return Math.floor(lo/5)*5}

// ---------- Price estimate ----------
// Shop prices read on 2026-12-29, net, small quantities:
//  tube and rod per metre, eyes: hydraulikdichtungen24.de; seal kits: partao.com (17 % VAT removed)
// Hourly rates: clean-invoice.com and makerverse.com, 2026. Everything marked 'est' is Claude's own estimate.
const TUBEP=[[100,110,150.84],[100,115,188.64],[100,120,255.84],[100,125,315.84],[100,130,357.84],[100,140,507.84],[40,50,77.34],[40,55,106.29],[40,60,128.64],[45,55,78.84],[45,60,122.64],[50,60,83.34],[50,65,123.54],[50,70,151.74],[55,65,92.04],[55,70,122.34],[55,75,149.34],[60,70,90.24],[60,75,131.34],[60,80,174.84],[63,73,99.54],[63,75,109.14],[63,78,129.84],[63,83,177.54],[65,75,100.74],[65,80,140.64],[70,80,102.84],[70,85,149.34],[70,90,183.84],[75,85,109.44],[75,90,161.34],[80,100,207.54],[80,105,247.44],[80,110,330.84],[80,90,113.94],[80,95,150.54],[85,100,163.44],[85,105,223.14],[90,100,139.44],[90,105,177.24],[90,110,232.74],[90,115,289.74],[90,120,355.74],[95,110,191.34],[95,115,234.24]];
// price per metre = a + b × kg/m + c × bore, least-squares fit of the list above, within 12 % of every entry
const TFIT=[29.466,7.985,.0425];
const RODP=[[18,32.94],[20,36.54],[22,40.74],[25,45.81],[28,51.63],[30,55.95],[32,61.47],[35,69.48],[36,72.57],[38,79.14],[40,83.94],[42,91.14],[45,102.3],[50,122.67],[55,144.87],[56,150.48],[60,169.74],[63,185.16],[65,195.6],[70,223.38],[75,255.36],[80,287.55],[85,324.15],[90,361.38],[95,390.69],[100,432.54],[105,492.09],[110,523.59],[120,613.44],[125,696.54]];
const EYEP={thread:[[20,20.49],[25,23.14],[30,27.68],[35,33.55],[40,44.95],[50,71.2],[60,125.86],[70,186.75],[80,220.45],[90,299.68]],rod:[[20,10.71],[25,12.62],[30,16.86],[35,21.08],[40,27.51],[45,33.9],[50,46.59],[60,68.82],[70,92.17],[80,144.6]],cap:[[20,13.45],[25,16.88],[30,21.26],[35,23.6],[40,33.48],[45,45.54],[50,59.31],[60,97.97],[70,148.88],[80,191.17]]};
// between two listed sizes: straight line; outside the list: grows with the power e of the size
function curve(T,x,e){const a=T[0],b=T.at(-1);if(x<=a[0])return[a[1]*(x/a[0])**e,x===a[0]];if(x>=b[0])return[b[1]*(x/b[0])**e,x===b[0]];const i=T.findIndex(q=>q[0]>=x),p=T[i-1],q=T[i];return[p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0]),q[0]===x]}
// [key, label, unit, default, source]
const RATES=[
 ['Hourly rates',[['cnc','CNC turning','€/h',90,'60 to 125'],['mill','CNC milling and drilling','€/h',90,'70 to 120'],['saw','Sawing','€/h',60,''],['weld','Welding','€/h',77,'66 to 88'],['asm','Assembly','€/h',70,''],['test','Pressure testing','€/h',70,''],['paint','Painting','€/h',68,'59 to 78'],['pack','Packing','€/h',55,''],['office','Order preparation, CNC programs','€/h',75,'']]],
 ['Steel and other bar',[['S355','S355 bar','€/kg',2.5,'1.20 to 5.00'],['S235','S235 bar','€/kg',2.4,''],['C45','C45 bar','€/kg',2.6,''],['42CM','42CrMo4 bar','€/kg',3.2,'from 1.70'],['GJS','Ductile iron bar','€/kg',4,''],['304','1.4301 bar','€/kg',7,''],['2205','1.4462 bar','€/kg',10,''],['6082','6082 bar','€/kg',8,''],['cust','Own material','€/kg',3,''],['sleeve','Chromed sleeve, telescopic','€/kg',14,'']]],
 ['Extras',[['disc','Your discount on shop prices','%',0,''],['time','Machining time, 100 = as estimated','%',100,''],['coat','Paint material','€/m²',10,''],['wire','Weld wire and gas','€/kg',6,''],['scrap','Scrap and rework','%',3,''],['ovh','Purchasing and stock, on material and parts','%',8,''],['margin','Margin on cost','%',20,'']]]];
const RDEF=Object.fromEntries(RATES.flatMap(g=>g[1].map(r=>[r[0],r[3]])));
const CATS=['Raw material','Tube and bar cutting','Machine setup','Machining','Welding','Bought parts','Assembly','Testing','Painting','Packing','Order preparation','Scrap and rework','Purchasing and stock'];
// one cylinder's price at quantity n. rates = values that differ from RDEF
function cost(s,rates={},n=s.qty){
 const r={...RDEF,...rates},c=compute(s,{quick:1}),g=c.geo;if(c.bad)return{bad:c.bad};
 n=Math.max(1,Math.round(n));const ov=s.ov||{},L=[],D=s.D,Do=g.Do,d=g.d,tel=g.tel,tan=s.type==='tandem',thr=s.type==='through',plg=s.type==='plunger',bd=s.build,kind=g.mt[3],hd=['bolt','mill','tie'].includes(bd),hT=hd?Math.max(14,Do*.14):0,flO=Do+(hd?s.hbM*4:0),hours=r.time/100;
 const dens=id=>id==='6082'?2.7e-6:id==='GJS'?7.2e-6:7.85e-6,kgOf=(v,id)=>v*dens(id),disc=1-r.disc/100;let part='',seq={};
 const id=k=>{const b=part+'|'+k;seq[b]=(seq[b]||0)+1;return b+(seq[b]>1?'|'+seq[b]:'')};
 const buy=(cat,name,eur,basis,src)=>{const i=id(name),o=ov[i]||{};L.push({id:i,part,cat,name,basis,src,m:o.e??eur,own:o.e!=null})};
 const op=(cat,rate,name,setup,run,basis)=>{const i=id(name),o=ov[i]||{},su=o.s??setup,ru=o.r??run;L.push({id:i,part,cat,name,basis,src:'est',su,ru,set:su/n*r[rate]/60,run:ru*r[rate]/60,own:o.s!=null||o.r!=null})};
 const turn=(setup,cm3,cm2,extra,kg,basis,name='CNC turning')=>op('Machining','cnc',name,setup,(3+kg/15+cm3/120+cm2/80+extra)*hours,basis);
 const saw=(cm2,k=1)=>op('Tube and bar cutting','saw','Sawing',5,k*(1.5+cm2/35),`${nf(cm2)} cm² cut${k>1?`, ${k} pieces`:''}`);
 // a round part cut from bar: outside diameter, length, finished volume, extra minutes, pieces
 const round=(m,O,H,fin,extra,k=1,setup=40)=>{const o=O+4,h=H+5,V=area(o)*h,kg=kgOf(V,m)*k,p=r[m]??r.cust;buy('Raw material','Bar',kg*p,`Ø${nf(o)} × ${nf(h)} mm, ${nf(kg)} kg${k>1?` for ${k}`:''}`,'est');saw(area(o)/100,k);turn(setup,k*Math.max(0,V-fin)/1e3,k*(2*area(O)+PI*O*H)/100,k*extra+(k-1)*3,kg,`${nf(k*Math.max(0,V-fin)/1e3)} cm³ removed`)};
 const drill=(holes,name='Drilling and milling',more=0,txt)=>op('Machining','mill',name,25,(3+holes*1.2+more)*hours,txt||`${holes} ${holes===1?'hole':'holes'}`);
 const weld=(name,len,sec,k=1)=>{const kg=len*sec*7.85e-6*k;buy('Welding','Wire and gas, '+low1(name),kg*r.wire,`${nf(kg)} kg`,'est');op('Welding','weld',name,15,4+kg*45,`${nf(len/10*k)} cm weld, ${nf(kg)} kg filler`)},low1=x=>x[0].toLowerCase()+x.slice(1);
 const sect=(T,a,t)=>T==='full'?.7*t*t+2*t:T==='bevel'?.7*(a+2)**2+2*(a+2):1.2*a*a;
 // barrel
 part='Barrel';const Lb=g.Lt+5,kgT=kgOf((area(Do)-area(D))*Lb,s.mT),kgm=(area(Do)-area(D))*7.85e-3,hit=TUBEP.find(q=>q[0]===D&&q[1]===Do),tf={E235N:.95,E355N:.95,'42CM':1.8,'304':3.5,'2205':5,'6082':2}[s.mT]||1,inR=D>=40&&D<=100&&s.t>=5&&s.t<=20,pm=(hit?hit[2]:Math.max(20,TFIT[0]+TFIT[1]*kgm+TFIT[2]*D))*tf*disc;
 buy('Raw material','Honed tube',pm*Lb/1e3,`Ø${D}/${Do} × ${nf(Lb,4)} mm at ${nf(pm)} €/m`,hit&&tf===1?'shop':inR&&tf===1?'near':'est');
 saw((area(Do)-area(D))/100);turn(35,area(Do)*.004+(bd.startsWith('screw')?PI*D*3*s.gtL/1e3*(bd==='screw2'?2:1):5),PI*D*40/100,4+(bd.startsWith('screw')?3:bd==='ring'?2:0),kgT,'Both ends, seats'+(bd.startsWith('screw')?' and gland thread':bd==='ring'?' and ring groove':''));
 const ports=g.da?2*(tan?2:1):1;drill(ports,'Port drilling',ports);
 buy('Bought parts','Port bosses',ports*(3+.15*s.port),`${ports} × DN ${s.port}`,'est');weld('Port welding',PI*(s.port+16),20,ports);
 if(bd==='bolt'||bd==='mill'){part='Barrel flanges';const k=bd==='mill'?2:1;round(s.mC,flO,hT,(area(flO)-area(Do))*hT,3,k);drill(s.hbN*k);weld('Flange welding',PI*Do,sect(s.cwT,s.cw,s.t),k)}
 // cap
 part='End cap';const capO=hd&&bd!=='bolt'?flO:Do;round(s.mC,capO,s.capT,area(capO)*s.capT-(thr?area(d)*s.capT:0),2+(thr?6:0));if(bd==='mill')drill(s.hbN);if(bd==='tie')drill(s.trN+1);
 if(['screw','bolt','ring'].includes(bd))weld('Cap to barrel weld',PI*Do,sect(s.cwT,s.cw,s.t));
 // gland(s)
 part=tel?'Glands':'Gland';const gls=tel?g.st.map(q=>[q.bore,q.od]):[[D,d]];if(tan)gls.push([D,d]);
 gls.forEach(([B,q],i)=>{const O=i===0?(hd?flO:Math.max(B,bd==='screw'||bd==='screw2'?(g.Dt||B):B)+6):B+4,H=s.gL+(hd?hT:10);round(tel&&i?'S355':s.mC,O,H,area(B)*s.gL-area(q)*H+(hd?area(flO)*hT:0),8)});
 if(hd)drill(bd==='tie'?s.trN:s.hbN);
 // moving parts
 if(tel){part='Sleeves';g.st.slice(0,-1).forEach((q,i)=>{const kg=(area(q.od)-area(q.id))*(g.Lt+15)*7.85e-6;buy('Raw material','Chromed sleeve',kg*r.sleeve,`Ø${nf(q.od)}/${nf(q.id)} × ${nf(g.Lt+15,4)} mm, ${nf(kg)} kg`,'est');saw((area(q.od)-area(q.id))/100);turn(35,20,PI*q.od*60/100,7,kg,'Both ends, threads and grooves')})}
 part=plg?'Plunger':'Rod';const Lr=g.Lt+s.x0+(thr?s.stroke+s.x0:0)+(s.re==='male'?s.rtL:0)+10,[rp,rhit]=curve(RODP,d,2),rf={C45:.85,CM482:1.5,'42CM':1.6,'431':2.2,'2205':2.8}[s.mR]||1,hol=g.di>0?1.25:1,rpm=rp*rf*hol*disc,kgR=(area(d)-area(g.di||0))*Lr*7.85e-6;
 buy('Raw material',g.di>0?'Chromed hollow bar':'Chromed bar',rpm*Lr/1e3,`Ø${nf(d)} × ${nf(Lr,4)} mm at ${nf(rpm)} €/m`,rf*hol===1&&rhit?'shop':rf*hol===1&&d>=18&&d<=125?'near':'est');saw(area(d)/100);
 const ps=!plg&&!tel,pth=ps&&s.pa!=='weld',re3=g.re[2],v1=pth?Math.max(0,area(d)-area(s.ptM))*s.ptL:0,v2=s.re==='male'||re3==='th'?Math.max(0,area(d)-area(s.rtM))*s.rtL:0;
 turn(35,(v1+v2)/1e3,PI*d*60/100,(pth?3:1)+(re3==='th'||s.re==='male'?3:s.re==='female'?6:1)+(tan||thr?3:0),kgR,`${nf((v1+v2)/1e3)} cm³ removed`+(pth?', piston thread':'')+(re3!=='we'?', rod end thread':''));
 if(pth||re3!=='we')drill(1,'Milling the key flats',1,'Flats for a spanner');
 if(ps){part=tan?'Pistons':'Piston';const k=tan?2:1;round(s.mP,D,s.pB,(area(D)-area(d*.8))*s.pB,7,k);if(s.pa==='weld'){part='Piston to rod';weld('Piston weld',PI*d,sect(s.pwT,s.pw,d/4),k)}
  if(s.pa==='nut'){part=tan?'Pistons':'Piston';buy('Bought parts','Lock nut',k*(1+.0006*s.ptM**2.6),`${k} × M${s.ptM}`,'est')}}
 // rod end
 part='Rod end';const eye=(T,x,f,name)=>{const z=T.find(q=>q[0]>=x)?.[0]||x,[p,h]=curve(T,z,2.2);buy('Bought parts',name,p*f*disc,`Pin Ø${x} mm${z>x?`, next size sold is Ø${z}`:''}`,f===1&&h?'shop':'est')};
 if(s.re==='sph'||s.re==='eye')eye(EYEP.thread,s.rpD,s.re==='eye'?.8:1,s.re==='sph'?'Spherical rod eye, threaded':'Plain rod eye, threaded');if(s.re==='fork')eye(EYEP.thread,s.rpD,1.6,'Rod clevis, threaded');
 if(s.re==='weye')eye(EYEP.rod,s.rpD,1,'Rod eye, weld-on');if(s.re==='wfork')eye(EYEP.rod,s.rpD,1.8,'Rod clevis, weld-on');
 if(s.re==='wflange'){const O=d+s.rbM*5.6;round('S355',O,s.rfT,area(O)*s.rfT,2);drill(s.rbN)}
 if(re3==='we')weld('Rod end weld',PI*d,sect(s.rwT,s.rw,d/4));
 // mounting
 part='Mounting';if(kind==='pin')eye(EYEP.cap,s.mpD,s.mount==='MP5'?1:s.mount==='MP3'?.8:1.8,s.mount==='MP5'?'Spherical cap eye, weld-on':s.mount==='MP3'?'Plain cap eye, weld-on':'Cap clevis, weld-on');
 let ml=0,mt=12;if(kind==='pin'){ml=PI*s.mpO*.7;mt=s.mpB/2}
 if(kind==='tr'){const O=Do+Math.max(12,s.ttD*.36),w=s.ttD*1.5;round('S355',O,w,(area(O)-area(Do))*w,4);round('C45',s.ttD,s.ttL+15,area(s.ttD)*(s.ttL+15),2,2,25);weld('Trunnion pin welds',PI*s.ttD,sect('bevel',s.ttD/6,0),2);if(bd!=='tie')ml=2*PI*Do}
 if(kind==='fl'){const O=Do+s.mbM*6.4;round('S355',O,s.mfT,(area(O)-area(Do))*s.mfT,3);drill(s.mbN);if(bd!=='tie'){ml=PI*Do;mt=s.mfT}}
 if(kind==='ft'){const kg=4*s.footL*60*25*7.85e-6;buy('Raw material','Foot plates',kg*r.S355,`4 × ${s.footL} × 60 × 25 mm, ${nf(kg)} kg`,'est');saw(4*15,4);drill(s.mbN,'Drilling and milling',8);if(bd!=='tie')ml=8*s.footL}
 if(ml&&s.mwT)weld('Mounting weld',ml,sect(s.mwT,s.mw,mt));
 // bolts, seals
 part='Bolts and rings';const screwP=(M,f=1)=>(.3+.0003*M**3)*f*({'5.6':.8,'8.8':1,'10.9':1.25,'12.9':1.5}[s.bc]);
 if(bd==='bolt'||bd==='mill'){const k=bd==='mill'?2:1;buy('Bought parts','Head bolts',k*s.hbN*screwP(s.hbM),`${k*s.hbN} × M${s.hbM}, class ${s.bc}`,'est')}
 if(bd==='tie'){const l=g.Lt+s.capT+hT+s.trM*3,kg=s.trN*area(s.trM)*l*7.85e-6;buy('Raw material','Tie rod bar',kg*r['42CM'],`${s.trN} × M${s.trM} × ${nf(l,4)} mm, ${nf(kg)} kg`,'est');turn(25,0,0,s.trN*3,kg,'Threads on both ends','Tie rod threading');buy('Bought parts','Tie rod nuts',2*s.trN*screwP(s.trM,.4),`${2*s.trN} × M${s.trM}`,'est')}
 if(bd==='ring')buy('Bought parts','Retaining ring',2+.12*D,`Ø${D} mm`,'est');
 part='Seals';const kits=tel?s.stages:tan?2:1;buy('Bought parts','Seal kit',(tel?g.st.reduce((q,x)=>q+.7*x.bore,0):.7*D*(tan?1.7:thr?1.3:plg?.55:1))*disc,`${tel?`${kits} stages`:`Ø${D} / Ø${nf(d)}`}: piston, rod, wiper, guides, O-rings`,!tel&&!tan&&!thr&&!plg&&D>=60&&D<=100?'near':'est');
 // finishing
 const steel=g.kg,len=g.closed/1e3,m2=PI*Do*g.closed/1e6*1.3,vol=area(D)*s.stroke/1e6;
 part='Whole cylinder';op('Assembly','asm','Cleaning and deburring',0,4+steel/20,`About ${nf(steel)} kg`);
 op('Assembly','asm','Assembly',10,(12+D/10+steel/10)*(tan?1.6:1)*(thr?1.2:1)+(tel?12*s.stages:0)+(hd?(bd==='tie'?s.trN:s.hbN*(bd==='mill'?2:1))*.8:0),'Seals, piston, gland, tightening');
 op('Testing','test','Pressure and leak test',10,8+4*vol/Math.max(1,s.Q)+steel/40,`${nf(vol)} l oil, ${nf(s.pmax*s.ptest)} bar`);
 buy('Painting','Paint',m2*r.coat,`${nf(m2)} m²`,'est');op('Painting','paint','Masking and painting',10,6+m2*12,`${nf(m2)} m², primer and finish`);
 buy('Packing','Packing material',4+4*len+.06*steel,`${nf(len)} m, ${nf(steel)} kg`,'est');op('Packing','pack','Packing',0,5+steel/20,'Protect, label, pack');
 part='Order';op('Order preparation','office','Drawings, CNC programs, planning',120,0,`Once per order of ${n}`);
 const cat=Object.fromEntries(CATS.map(k=>[k,0]));for(const q of L){if(q.m!=null){q.eur=q.m;cat[q.cat]+=q.m}else{q.eur=q.set+q.run;if(q.cat==='Order preparation')cat[q.cat]+=q.eur;else{cat['Machine setup']+=q.set;cat[q.cat]+=q.run}}}
 const base=L.reduce((q,x)=>q+x.eur,0),mb=L.reduce((q,x)=>q+(x.m||0),0);cat['Scrap and rework']=base*r.scrap/100;cat['Purchasing and stock']=mb*r.ovh/100;
 const total=base+cat['Scrap and rework']+cat['Purchasing and stock'],mar=total*r.margin/100;
 return{L,cat,cost:total,margin:mar,price:total+mar,n,steel}}

// ---------- Calculation sheets: one picture and one set of formulas for every kind of check ----------
// In a formula, $x is a symbol (shown as its name, then as its value), [a;b] is a fraction.
const SYM={F:['F','force','N'],p:['p','pressure','MPa'],A:['A','area','mm²'],eta:['η','force efficiency',''],L:['L','length','mm'],pb:['p_r','return pressure','MPa'],Ab:['A_r','return side area','mm²'],
 D:['D','bore','mm'],Do:['D_o','outside diameter','mm'],d:['d','rod diameter','mm'],di:['d_i','hole diameter','mm'],Re:['R_e','yield strength','MPa'],Rm:['R_m','tensile strength','MPa'],E:['E','stiffness of the material','MPa'],
 sh:['σ_h','hoop stress','MPa'],sr:['σ_r','radial stress','MPa'],sz:['σ_a','axial stress','MPa'],sv:['σ_v','combined stress','MPa'],s:['σ','stress','MPa'],t:['τ','shear stress','MPa'],
 g0:['g_0','seal gap without pressure','mm'],gmax:['g_max','largest gap allowed','mm'],u:['u','growth of the bore radius','mm'],g:['g','seal gap under pressure','mm'],h:['h','thickness','mm'],r:['r','radius','mm'],
 K:['K','end condition factor',''],I:['I','second moment of area','mm⁴'],i:['i','radius of gyration','mm'],lam:['λ','slenderness',''],lg0:['λ_g','limit between the two formulas',''],Fcr:['F_cr','critical load','N'],Fe:['F_e','elastic critical load','N'],
 nu:['ν','load multiplier',''],e:['e','offset or lever','mm'],W:['W','section modulus','mm³'],M:['M','thread size','mm'],Mm:['M_b','bending moment','N·mm'],Mb:['m_b','bending moment per mm of edge','N'],P:['P','thread pitch','mm'],As:['A_s','stress area of the thread','mm²'],
 dF:['ΔF','force change per cycle','N'],n:['n','number of bolts',''],phi:['Φ','share of the load change in the thread',''],N:['N','load cycles',''],sa:['σ_A','stress amplitude','MPa'],sl:['σ_lim','allowed amplitude','MPa'],dm:['d_c','thread size used, 6 to 40','mm'],
 D1:['D_1','core diameter of the nut thread','mm'],Le:['L_e','thread length that counts','mm'],At:['A_τ','shear area','mm²'],db:['d_b','diameter where the piston is held','mm'],Dt:['D_t','diameter cut away','mm'],w:['w','width','mm'],
 a:['a','weld throat','mm'],l:['l','weld length','mm'],gF:['γ_F','load factor',''],fu:['f_u','tensile strength beside the weld','MPa'],bw:['β_w','weld factor of the steel',''],sp:['σ_⊥','stress across the throat','MPa'],tp:['τ_⊥','shear in the throat','MPa'],cat:['Δσ_C','fatigue class at 2 million cycles','MPa'],ds:['Δσ','stress range','MPa'],
 dp:['d_p','pin diameter','mm'],b:['b','width','mm'],O:['d_e','eye outside diameter','mm'],q:['q','contact pressure','MPa'],plim:['q_lim','allowed pressure','MPa'],R:['R','side force on the guide','N'],H:['H','side load at the rod end','N'],lg:['l_g','distance between the guides','mm'],Rw:['R_w','part from own weight','N'],
 f:['F_1','force on one trunnion','N'],dt:['d_t','trunnion diameter','mm'],Ls:['L_s','distance between the feet','mm'],st:['σ_t','bolt tension from tilting','MPa'],Q:['Q','oil flow','l/min'],v:['v','speed','m/s'],vmax:['v_max','allowed speed','m/s'],m:['m','moving mass','kg'],Lc:['L_c','cushion length','mm'],Ac:['A_c','cushion area','mm²'],pc:['p_c','cushion pressure','MPa'],Bmin:['D_s','smallest seat bore','mm'],tB:['T_D','tolerance of the seat bore','mm'],Gmax:['d_g','largest groove diameter','mm'],tG:['T_d','tolerance of the groove diameter','mm'],S:['d_2','O-ring section','mm'],t1:['t_min','smallest groove depth','mm'],t2:['t_max','largest groove depth','mm'],clo:['C_min','smallest squeeze','%'],chi:['C_max','largest squeeze','%'],qlo:['C_1','smallest squeeze allowed','%'],qmid:['C_2','most allowed for the smallest squeeze','%'],qhi:['C_3','largest squeeze allowed','%'],Id:['d_1','O-ring inside diameter','mm'],est:['C_0','initial squeeze, minus means stretched','%'],s0:['S_1','smallest stretch','%'],s1:['S_2','largest stretch','%'],LF:['F_load','load to move','N'],SF:['SF','safety factor','']};
const mm2=d=>PI*d*d/4,cyc=v=>v.N<2e6?'·³√[2·10⁶;$N]':'',cy=v=>Math.max(1,(2e6/v.N)**(1/3));
const lameF=v=>[['sh','$p·[$Do²+$D²;$Do²−$D²]',v=>v.p*(v.Do**2+v.D**2)/(v.Do**2-v.D**2)],['sr','−$p',v=>-v.p],['sz',v.cl?'[$p·$D²;$Do²−$D²]':'0',v=>v.cl?v.p*v.D**2/(v.Do**2-v.D**2):0]];
const asF=['As','[π;4]·($M−0.938·$P)²',v=>PI/4*(v.M-.9382*v.P)**2];
const SF=(x,f)=>['SF',x,f];
// each kind: t title, m method, f(v) formulas in order, res = the value shown in the list, sy = names that differ on this sheet
const KIND={
 osq:{t:'O-ring squeeze',m:'Section and groove depth, at both ends of the tolerances',res:'chi',f:()=>[['t1','[$Bmin−$Gmax;2]',v=>(v.Bmin-v.Gmax)/2],['t2','[($Bmin+$tB)−($Gmax−$tG);2]',v=>(v.Bmin+v.tB-v.Gmax+v.tG)/2],['clo','[$S−$t2;$S]·100',v=>(v.S-v.t2)/v.S*100],['chi','[$S−$t1;$S]·100',v=>(v.S-v.t1)/v.S*100],SF('smallest of [$clo;$qlo], [$qmid;$clo], [$qhi;$chi]',v=>Math.min(v.clo/v.qlo,v.qmid/v.clo,v.qhi/v.chi))],n:v=>`Groove width ${v.wd?`${v.wd} mm +0.25 mm ${v.bk?'with':'without'} back-up ring`:'is not in the table for this ring with a back-up ring'}. Limits and widths come from your O-ring sheet. The ring gets slightly thinner when stretched; that is not included.`},
 ost:{t:'Initial squeeze (stretch on the groove)',m:'Groove diameter against the free ring',res:'est',f:()=>[['est','(1−[$Gmax;$Id])·100',v=>(1-v.Gmax/v.Id)*100],SF('smallest of [−$est;$s0], [$s1;−$est]',v=>v.est>=0?0:Math.min(-v.est/v.s0,v.s1/-v.est))],n:v=>`Minus means the ring is stretched, as in your sheet. Allowed: −${v.s1} to −${v.s0} %.${v.given?'':' The inside diameter is a suggestion. Pick the nearest size your supplier has and type it in.'}`},
 force:{t:'Force from pressure',m:'Pressure times area, reduced by seal friction',res:'F',sy:{F:['F','force the cylinder delivers','N'],L:['F_load','load to move','N']},f:v=>[v.pb?['F','($p·$A−$pb·$Ab)·$eta',v=>(v.p*v.A-v.pb*v.Ab)*v.eta]:['F','$p·$A·$eta',v=>v.p*v.A*v.eta],SF('[$F;$L]',v=>v.F/v.L)]},
 wall:{t:'Thick tube under inside pressure',m:'Lamé stresses at the inner wall, combined by von Mises',res:'sv',sy:{D:['D_i','inside diameter','mm']},f:v=>[...lameF(v),['sv','√(½·(($sh−$sr)²+($sr−$sz)²+($sz−$sh)²))',v=>Math.sqrt(((v.sh-v.sr)**2+(v.sr-v.sz)**2+(v.sz-v.sh)**2)/2)],SF('[$Re;$sv]',v=>v.Re/v.sv)],n:v=>v.cl?'':'The tube carries no axial force here, so σa is zero.'},
 burst:{t:'Bursting of the barrel',m:'Faupel burst formula',res:'g',sy:{g:['p_b','burst pressure','MPa']},f:()=>[['g','[2;√3]·$Re·ln([$Do;$D])·(2−[$Re;$Rm])',v=>2/Math.sqrt(3)*v.Re*Math.log(v.Do/v.D)*(2-v.Re/v.Rm)],SF('[$g;$p]',v=>v.g/v.p)]},
 bulge:{t:'Bulging of the barrel',m:'Elastic growth of a thick tube (Lamé, Hooke)',res:'g',f:v=>[...lameF(v),['u','[$D;2·$E]·($sh−0.3·($sr+$sz))',v=>v.D/2/v.E*(v.sh-.3*(v.sr+v.sz))],['g','$g0+$u',v=>v.g0+v.u],SF('[$gmax;$g]',v=>v.gmax/v.g)],n:()=>'The bore grows under pressure, and the gap the seal must bridge grows with it. Growth is drawn much larger than real.'},
 cap:{t:'Bending of the end cap',m:'Round flat plate, supported at its edge',res:'s',sy:{h:['h','cap thickness','mm']},f:()=>[['r','[$D;2]',v=>v.D/2],['s','1.2375·[$p·$r²;$h²]',v=>1.2375*v.p*v.r**2/v.h**2],SF('[$Re;$s]',v=>v.Re/v.s)],n:()=>'Holes for ports are not included.'},
 hollow:{t:'Hollow rod with pressure outside',m:'Lamé hoop stress at the inner wall',res:'s',f:()=>[['s','[2·$p·$d²;$d²−$di²]',v=>2*v.p*v.d**2/(v.d**2-v.di**2)],SF('[$Re;$s]',v=>v.Re/v.s)]},
 buck:{t:'Buckling',res:'Fcr',sy:{F:['F','push force on the rod','N'],L:['L','length between the supports, full stroke','mm']},
  f:v=>{const o=[['I',v.di?'[π·($d⁴−$di⁴);64]':'[π·$d⁴;64]',v=>PI/64*(v.d**4-v.di**4)],['A',v.di?'[π·($d²−$di²);4]':'[π·$d²;4]',v=>mm2(v.d)-mm2(v.di)]];
   const short=v.Fe/(mm2(v.d)-mm2(v.di))>v.Re/2;
   if(v.step)return[...o,...(short?[['Fcr','$A·$Re·(1−[$A·$Re;4·$Fe])',v=>v.A*v.Re*(1-v.A*v.Re/4/v.Fe)]]:[['Fcr','$Fe',v=>v.Fe]]),SF('[$Fcr;$F]',v=>v.Fcr/v.F)];
   return[...o,['i','√([$I;$A])',v=>Math.sqrt(v.I/v.A)],['lam','[$K·$L;$i]',v=>v.K*v.L/v.i],['lg0','π·√([2·$E;$Re])',v=>PI*Math.sqrt(2*v.E/v.Re)],
    short?['Fcr','$A·$Re·(1−[$Re·$lam²;4·π²·$E])',v=>v.A*v.Re*(1-v.Re*v.lam**2/(4*PI*PI*v.E))]:['Fcr','[π²·$E·$I;($K·$L)²]',v=>PI**2*v.E*v.I/(v.K*v.L)**2],SF('[$Fcr;$F]',v=>v.Fcr/v.F)]}},
 bend:{t:'Rod bending with sag and offset load',m:'Second-order beam calculation: the axial load makes the sag worse',res:'s',sy:{F:['F','push force','N'],M:['M_b','largest bending moment, from the beam calculation','N·mm'],A:['A','cross-section','mm²'],e:['e','offset, with L/1000 bow when lying flat','mm']},f:()=>[['s','[$nu·$F;$A]+[$M;$W]',v=>v.nu*v.F/v.A+v.M/v.W],SF('Loads × SF until $s = $Re',v=>v.SF)],n:v=>`Load${v.side?', side load':''} and own weight are multiplied by ν = ${nf(v.nu)} together, because bending grows faster than the load. The stress must then stay below yield.`},
 tension:{t:'Rod in tension',m:'Pull force over the cross-section',res:'s',sy:{F:['F','pull force','N']},f:v=>[['A',v.di?'[π·($d²−$di²);4]':'[π·$d²;4]',v=>mm2(v.d)-mm2(v.di)],['s','[$F;$A]',v=>v.F/v.A],SF('[$Re;$s]',v=>v.Re/v.s)]},
 guide:{t:'Pressure on the gland guide ring',m:'Lever between the gland and the piston',res:'q',sy:{L:['L','rod outside the gland','mm'],b:['b','guide ring width','mm']},f:()=>[['R','$H·[$L+$lg;$lg]+$Rw',v=>v.H*(v.L+v.lg)/v.lg+v.Rw],['q','[$R;$d·$b]',v=>v.R/v.d/v.b],SF('[$plim;$q]',v=>v.plim/v.q)]},
 thrT:{t:'Thread: tension or push',m:'Force over the stress area of the thread',res:'s',f:()=>[asF,['s','[$F;$As]',v=>v.F/v.As],SF('[$Re;$s]',v=>v.Re/v.s)]},
 thrF:{t:'Thread: fatigue',m:'Alternating stress against the endurance limit of rolled threads (VDI 2230)',res:'sa',f:v=>[asF,['sa',v.n>1?'$phi·[$dF;2·$n·$As]':'$phi·[$dF;2·$As]',v=>v.phi*v.dF/2/v.n/v.As],['dm','$M, between 6 and 40',v=>Math.min(Math.max(v.M,6),40)],['sl','0.85·([150;$dm]+45)'+cyc(v),v=>.85*(150/v.dm+45)*cy(v)],SF('[$sl;$sa]',v=>v.sl/v.sa)],n:v=>v.phi<1?'The bolts must be tightened to the listed preload, or far more of the load change reaches them.':'No help from preload is assumed. Cut threads are weaker than rolled ones.'},
 thrS:{t:'Thread length: stripping',m:'Shear of the weaker thread over the engaged length (FED-STD-H28)',res:'t',f:v=>[...(v.ext?[['D1','$M−1.0825·$P',v=>v.M-1.0825*v.P],['At','0.75·π·$D1·$Le',v=>.75*PI*v.D1*v.Le]]:[['At','0.875·π·$M·$Le',v=>.875*PI*v.M*v.Le]]),['t','[$F;$At]',v=>v.F/v.At],SF('[0.577·$Re;$t]',v=>.577*v.Re/v.t)],n:v=>`The ${v.ext?'outside':'inside'} thread strips first. No more than 1.5 × the thread size counts as length.`},
 seat:{t:'Shoulder under the piston',m:'Contact pressure on the ring between rod and thread',res:'s',f:()=>[['A','[π;4]·($d²−($M+2)²)',v=>PI/4*(v.d**2-(v.M+2)**2)],['s','[$F;$A]',v=>v.F/v.A],SF('[$Re;$s]',v=>v.Re/v.s)]},
 piston:{t:'Bending of the piston',m:'Ring plate held at the rod, free at the outside',res:'s',sy:{h:['h','piston length','mm']},f:()=>[['s','[6·$Mb;$h²]',v=>6*v.Mb/v.h**2],SF('[$Re;$s]',v=>v.Re/v.s)],n:()=>'The moment comes from the exact plate equation. Seal grooves are not subtracted.'},
 ring:{t:'Material left behind the thread or groove',m:'Force over the ring that remains',res:'s',f:()=>[['A','[π;4]·($Do²−$Dt²)',v=>PI/4*(v.Do**2-v.Dt**2)],['s','[$F;$A]',v=>v.F/v.A],SF('[$Re;$s]',v=>v.Re/v.s)]},
 bolt:{t:'Bolts in tension',m:'Force shared by all bolts',res:'s',f:()=>[asF,['s','[$F;$n·$As]',v=>v.F/v.n/v.As],SF('[$Re;$s]',v=>v.Re/v.s)]},
 rshear:{t:'Shear around the bore',m:'Force over the cylinder-shaped shear area',res:'t',f:()=>[['At','π·$D·$w',v=>PI*v.D*v.w],['t','[$F;$At]',v=>v.F/v.At],SF('[0.577·$Re;$t]',v=>.577*v.Re/v.t)]},
 groove:{t:'Contact pressure in the ring groove',m:'Force over the groove shoulder',res:'s',sy:{h:['h','groove depth','mm']},f:()=>[['A','π·($D+$h)·$h',v=>PI*(v.D+v.h)*v.h],['s','[$F;$A]',v=>v.F/v.A],SF('[$Re;$s]',v=>v.Re/v.s)]},
 weld:{t:'Weld strength',res:'sv',f:v=>v.type==='full'?[['A','$a·$l',v=>v.a*v.l],['sv','$gF·[$F;$A]',v=>v.gF*v.F/v.A],SF('[$gF·$Re;$sv]',v=>v.gF*v.Re/v.sv)]:[['A','$a·$l',v=>v.a*v.l],['sp','[$gF·$F;√2·$A]',v=>v.gF*v.F/Math.SQRT2/v.A],['tp','[$gF·$F;√2·$A]',v=>v.gF*v.F/Math.SQRT2/v.A],['sv','√($sp²+3·$tp²)',v=>Math.sqrt(v.sp**2+3*v.tp**2)],SF('[$gF·$fu;$bw·$sv]',v=>v.gF*v.fu/v.bw/v.sv)],n:v=>v.type==='full'?'A full-penetration weld is as strong as the steel beside it, if it is tested.':(v.type==='bevel'?'The throat is the bevel depth less 2 mm. ':'')+'The safety factor needed is the load factor times 1.25 from EN 1993-1-8.'},
 weldF:{t:'Weld fatigue',m:'Stress range against the EN 1993-1-9 fatigue class',res:'ds',f:v=>[['A','$a·$l',v=>v.a*v.l],['ds','[$dF;$A]',v=>v.dF/v.A],SF('[$cat;$ds]·³√[2·10⁶;$N]',v=>v.cat/v.ds*(2e6/v.N)**(1/3))],n:v=>v.type==='full'?'Class 71: tested full-penetration butt weld.':'Class 36: the crack starts at the weld root, where it cannot be seen.'},
 pinv:{t:'Pin in shear',m:'Two shear planes',res:'t',f:()=>[['A','[π·$dp²;4]',v=>mm2(v.dp)],['t','[$F;2·$A]',v=>v.F/2/v.A],SF('[0.577·$Re;$t]',v=>.577*v.Re/v.t)]},
 pinb:{t:'Pin in bending',m:'Beam loaded by the eye, held by two plates (EN 1993-1-8)',res:'s',sy:{b:['b','eye width','mm']},f:()=>[['Mm','[$F;8]·(2·$b+4)',v=>v.F/8*(2*v.b+4)],['s','[32·$Mm;π·$dp³]',v=>32*v.Mm/PI/v.dp**3],SF('[$Re;$s]',v=>v.Re/v.s)],n:()=>'Outer plates are taken as half the eye width, with 1 mm gaps.'},
 pinp:{t:'Contact pressure between pin and eye',m:'Force over the projected area',res:'q',sy:{b:['b','eye width','mm']},f:()=>[['q','[$F;$dp·$b]',v=>v.F/v.dp/v.b],SF('[$plim;$q]',v=>v.plim/v.q)]},
 eye:{t:'Tear-out of the eye',m:'Shear on both sides of the hole',res:'t',sy:{b:['b','eye width','mm']},f:()=>[['At','($O−$dp)·$b',v=>(v.O-v.dp)*v.b],['t','[$F;$At]',v=>v.F/v.At],SF('[0.577·$Re;$t]',v=>.577*v.Re/v.t)]},
 plate:{t:'Bending of the flange',m:'Lever from the bolts to the tube or rod',res:'s',sy:{Do:['D_o','diameter where the flange is held','mm'],h:['h','flange thickness','mm']},f:()=>[['s','[6·$F·$e;π·$Do·$h²]',v=>6*v.F*v.e/PI/v.Do/v.h**2],SF('[$Re;$s]',v=>v.Re/v.s)]},
 trun:{t:'Trunnion in bending and shear',m:'Half the force on each side, at mid-length',res:'sv',sy:{L:['L','trunnion length','mm']},f:()=>[['f','[$F;2]',v=>v.F/2],['Mm','$f·[$L;2]',v=>v.f*v.L/2],['s','[32·$Mm;π·$dt³]',v=>32*v.Mm/PI/v.dt**3],['t','[4·$f;π·$dt²]',v=>4*v.f/PI/v.dt**2],['sv','√($s²+3·$t²)',v=>Math.sqrt(v.s**2+3*v.t**2)],SF('[$Re;$sv]',v=>v.Re/v.sv)]},
 trunp:{t:'Contact pressure on the trunnion',m:'Force over the projected area',res:'q',sy:{L:['L','trunnion length','mm']},f:()=>[['q','[$F;2·$dt·$L]',v=>v.F/2/v.dt/v.L],SF('[$plim;$q]',v=>v.plim/v.q)]},
 foot:{t:'Foot bolts',m:'Shear, and tension because the force acts above the feet',res:'sv',sy:{h:['h','height of the axis above the base','mm']},f:()=>[asF,['t','[$F;$n·$As]',v=>v.F/v.n/v.As],['st','[2·$F·$h;$Ls·$n·$As]',v=>2*v.F*v.h/v.Ls/v.n/v.As],['sv','√($st²+3·$t²)',v=>Math.sqrt(v.st**2+3*v.t**2)],SF('[$Re;$sv]',v=>v.Re/v.sv)]},
 fit:{t:'Thread fits on the rod',m:'The thread must not be larger than the rod',res:'M',f:()=>[SF('[$d;$M]',v=>v.d/v.M)]},
 port:{t:'Oil speed in the port',m:'Flow over the port area',res:'v',sy:{dp:['d_p','port bore','mm']},f:()=>[['A','[π·$dp²;4]',v=>mm2(v.dp)],['v','[1000·$Q;60·$A]',v=>1000*v.Q/60/v.A],SF('[$vmax;$v]',v=>v.vmax/v.v)]},
 cush:{t:'End cushioning',m:'Energy of the moving mass and the drive pressure, stopped over the cushion length',res:'pc',k:10,f:()=>[['pc','[500·$m·$v²+$p·$A·$Lc;$Ac·$Lc]',v=>(500*v.m*v.v**2+v.p*v.A*v.Lc)/v.Ac/v.Lc],SF('1.5·[$plim;$pc]',v=>1.5*v.plim/v.pc)],n:()=>'The allowed pressure keeps the barrel at two thirds of yield.'}};
const CASES={fixfree:['Euler case 1: one end fixed, one end free',v=>1-Math.cos(PI*v/2)],pinpin:['Euler case 2: both ends pivot',v=>Math.sin(PI*v)],fixpin:['Euler case 3: one end fixed, one end pivots',v=>{const k=4.4934;return(k*(1-Math.cos(k*v))+Math.sin(k*v)-k*v)/6.28}],pinfix:['Euler case 3: one end fixed, one end pivots',v=>CASES.fixpin[1](1-v)],fixfix:['Euler case 4: both ends fixed',v=>(1-Math.cos(2*PI*v))/2],fixsway:['Fixed end, other end stays parallel but shifts sideways',v=>(1-Math.cos(PI*v))/2],pinsway:['Pivoting end, other end stays parallel but shifts sideways',v=>Math.sin(PI*v/2)]};
function buckType(v){const short=v.Fe/(mm2(v.d)-mm2(v.di))>v.Re/2;return CASES[v.base+v.end][0]+'. '+(short?'Short column, buckling together with yielding, so the Johnson formula applies':'Slender column, elastic buckling, so the Euler formula applies')+(v.step?'':short?' (λ is below λ<sub>g</sub>)':' (λ is not below λ<sub>g</sub>)')}
// fills in every result, in order
function evalSheet(c){const v={...c.v},k=KIND[c.k],f=k.f(v);for(const[n,,g]of f)v[n]=g(v);return{v,f,k}}
// ---------- pictures, 320 x 190 ----------
const pic=(()=>{
 const T=(x,y,t,a='middle',c='var(--ink)')=>`<text x="${x}" y="${y}" text-anchor="${a}" style="fill:${c}">${t.replace(/_(\w+)/g,'<tspan dy="3" font-size="11">$1</tspan>')}</text>`;
 const B=(x,y,w,h,f='var(--steel)',o='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="var(--ink)" ${o}/>`;
 const P=(d,c='var(--ink)',w=1.2,f='none',o='')=>`<path d="${d}" fill="${f}" stroke="${c}" stroke-width="${w}" ${o}/>`;
 const C=(x,y,r,f='var(--steel)',o='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="var(--ink)" ${o}/>`;
 const arr=(x1,y1,x2,y2,c='var(--press)',w=2)=>{const a=Math.atan2(y2-y1,x2-x1),h=5+w*2,p=s=>`${(x2-h*Math.cos(a+s)).toFixed(1)} ${(y2-h*Math.sin(a+s)).toFixed(1)}`,q=h*.7;return P(`M${x1} ${y1}L${(x2-q*Math.cos(a)).toFixed(1)} ${(y2-q*Math.sin(a)).toFixed(1)}`,c,w)+`<path d="M${x2} ${y2}L${p(.45)}L${p(-.45)}z" fill="${c}"/>`};
 const big=(x1,y,x2,t)=>arr(x1,y,x2,y,'var(--ret)',5)+(t?T((x1+x2)/2,y-11,t,'middle','var(--ret)'):'');
 const dim=(x1,y1,x2,y2,t)=>{const v=x1===x2,m='var(--soft)';return P(v?`M${x1-4} ${y1}h8M${x1-4} ${y2}h8M${x1} ${y1}V${y2}`:`M${x1} ${y1-4}v8M${x2} ${y1-4}v8M${x1} ${y1}H${x2}`,m,1)+(v?T(x1+8,(y1+y2)/2+5,t,'start'):T((x1+x2)/2,y1-6,t))};
 const RED='color-mix(in srgb,var(--press) 60%,var(--sheet))',S='var(--steel)',S2='var(--steel2)',ax=(y=95)=>P(`M8 ${y}H312`,'var(--soft)',.8,'none','stroke-dasharray="14 4 3 4"');
 const crack=(d)=>P(d,'var(--bad)',2.6);
 const bolt=(x,y1,y2,r=9)=>B(x-r*1.7,y1-12,r*3.4,12,'var(--dark)')+B(x-r,y1,r*2,y2-y1,S2)+Array.from({length:Math.floor((y2-y1)*.6/6)},(_,i)=>P(`M${x-r} ${y2-4-i*6}l${r*2} -3`,'var(--ink)',.8)).join('');
 const teeth=(x0,x1,y,s,h=9)=>{let d=`M${x0} ${y}`;for(let x=x0;x<x1-1;x+=14)d+=`l7 ${s*h}l7 ${-s*h}`;return d};
 const weldEnd=(v,fat)=>{const cap=v.part==='cap'||v.part==='gland',full=v.type==='full',bev=v.type==='bevel';
  // joint seen from the side: tube or rod wall on the left, plate on the right
  let o=B(175,20,60,150,S)+B(20,70,155,50,S2);const w='var(--dark)';
  if(v.type==='fillet')o+=P('M175 70L145 70L175 40z','var(--ink)',1.2,w)+(fat?crack('M175 70l-10 -14'):P('M175 70L160 55','var(--press)',2)+T(150,48,'a','end','var(--press)'));
  if(bev)o+=P('M175 70L145 70L175 102z','var(--ink)',1.2,w)+(fat?crack('M175 102l-12 -18'):P('M178 70V102','var(--press)',2.4)+T(184,92,'a + 2','start','var(--press)'));
  if(full)o+=P('M175 70L140 70L168 120L175 120z','var(--ink)',1.2,w)+(fat?crack('M140 70l3 22'):P('M129 70V120','var(--press)',2)+T(122,100,'a','end','var(--press)'));
  return o+big(100,150,30,fat?'ΔF':'F')+big(240,95,300,fat?'ΔF':'F')+T(248,34,cap?'cap':v.part==='rodend'?'rod end':v.part==='piston'?'piston':'mounting','start')+T(24,62,v.part==='cap'||v.part==='gland'||v.part==='mount'?'barrel or eye':'rod','start')};
 const RB='#2b2f33';
 const G={
 osq:v=>B(20,20,280,34)+P('M20 66H128V130H212V66H300V165H20z','var(--ink)',1.2,S2)+`<rect x="136" y="54" width="68" height="76" rx="30" fill="${RB}"/>`+(v.bk?B(206,58,6,72,'var(--sheet)'):'')+arr(170,34,170,53)+arr(170,152,170,132)+dim(240,54,240,130,'t')+dim(128,184,212,184,'')+T(222,184,'b','start')+T(34,42,'seat bore D_s','start')+T(34,152,'gland, groove d_g','start')+`<circle cx="74" cy="98" r="24" fill="none" stroke="var(--soft)" stroke-dasharray="4 3"/>`+T(74,103,'d_2')+arr(20,60,46,60,'var(--press)',2)+T(20,184,v.r==='o'?'oil side':'water side','start','var(--press)'),
 ost:()=>`<circle cx="90" cy="95" r="58" fill="none" stroke="${RB}" stroke-width="13"/>`+dim(39,95,141,95,'d_1')+T(90,178,'free ring')+C(230,95,60,S2)+`<circle cx="230" cy="95" r="66" fill="none" stroke="${RB}" stroke-width="11"/>`+[0,90,180,270].map(a=>{const c=Math.cos(a*PI/180),s=Math.sin(a*PI/180);return arr(230+38*c,95+38*s,230+59*c,95+59*s)}).join('')+T(230,100,'d_g')+T(230,184,'on the groove'),
 force:v=>B(20,40,190,8)+B(20,142,190,8)+B(10,40,12,110)+(v.dir>0?B(22,48,78,94,RED,'stroke="none"'):B(118,48,92,94,RED,'stroke="none"'))+B(100,48,18,94,S2)+B(118,80,130,30,S2)+B(200,48,10,32)+B(200,110,10,32)+(v.dir>0?[62,95,128].map(y=>arr(60,y,98,y)).join('')+T(40,100,'p')+big(252,95,308,'F')+P('M99 48V142','var(--ret)',3)+T(110,72,'A','middle','var(--ret)'):[60,130].map(y=>arr(160,y,120,y)).join('')+T(172,66,'p')+big(308,95,252,'F')+P('M119 48V80M119 110V142','var(--ret)',3)+T(110,72,'A','middle','var(--ret)')),
 wall:v=>C(110,95,76)+C(110,95,54,RED)+[0,60,120,180,240,300].map(a=>{const c=Math.cos(a*PI/180),s=Math.sin(a*PI/180);return arr(110+22*c,95+22*s,110+51*c,95+51*s)}).join('')+T(110,100,'p')+arr(154,33,184,60,'var(--ret)',2.6)+arr(154,157,184,130,'var(--ret)',2.6)+T(188,46,'σ_h','start','var(--ret)')+arr(212,95,186,95,'var(--ret)',2)+T(216,100,'σ_r','start','var(--ret)')+P('M56 95V182M164 95V182M34 95V20M186 95V20','var(--soft)',.8,'none','stroke-dasharray="3 3"')+dim(56,184,164,184,'D_i')+dim(34,18,186,18,'D_o')+(v.cl?T(200,168,'σ_a along tube','start'):''),
 burst:v=>C(120,95,72)+C(120,95,52,RED)+[30,90,150,210,270,330].map(a=>{const c=Math.cos(a*PI/180),s=Math.sin(a*PI/180);return arr(120+20*c,95+20*s,120+49*c,95+49*s)}).join('')+crack('M168 74l8 5l-3 6l10 2l4 5')+arr(180,96,210,130,'var(--bad)',2)+T(120,100,'p_b')+T(200,150,'wall tears','start'),
 bulge:()=>{const w='M40 48C110 48 110 26 160 26S210 48 290 48',q='M40 142C110 142 110 164 160 164S210 142 290 142';return P(w+'V38C210 38 210 16 160 16S110 38 40 38z','var(--ink)',1.2,S)+P(q+'V152C210 152 210 174 160 174S110 152 40 152z','var(--ink)',1.2,S)+P(w+'V142C210 142 210 164 160 164S110 142 40 142z','none',0,RED)+P('M40 48H290M40 142H290','var(--soft)',1,'none','stroke-dasharray="5 4"')+B(136,50,46,90,S2)+B(150,46,18,10,'var(--ink)')+B(150,134,18,10,'var(--ink)')+arr(90,95,90,60)+arr(90,95,90,130)+T(76,100,'p')+dim(210,29,210,48,'u')+T(190,100,'piston','start')},
 cap:()=>P('M60 30H78V160H60C38 160 38 30 60 30z','var(--ink)',1.2,'none','stroke-dasharray="5 4"')+B(60,30,22,130)+B(82,30,170,14)+B(82,146,170,14)+B(82,44,170,102,RED,'stroke="none"')+[62,84,106,128].map(y=>arr(130,y,86,y)).join('')+T(145,100,'p')+dim(60,178,82,178,'h')+dim(226,44,226,146,'D'),
 hollow:()=>C(120,95,58)+C(120,95,26,'var(--sheet)')+[0,45,90,135,180,225,270,315].map(a=>{const c=Math.cos(a*PI/180),s=Math.sin(a*PI/180);return arr(120+86*c,95+86*s,120+61*c,95+61*s)}).join('')+T(214,60,'p')+dim(94,95,146,95,'d_i')+dim(230,37,230,153,'d'),
 buck:v=>{const sh=CASES[v.base+v.end][1],x0=40,x1=260,Y=100,a=v.end==='free'||v.end==='sway'?-46:-38,pt=t=>`${(x0+(x1-x0)*t).toFixed(1)} ${(Y+a*sh(t)).toFixed(1)}`;const ye=Y+a*sh(1);
  const pin=(x,y)=>P(`M${x} ${y}l-9 18h18z`,'var(--ink)',1.2,S2)+C(x,y,4.5,'var(--sheet)')+P(`M${x-14} ${y+18}h28`,'var(--ink)',2),wall=(x,d)=>P(`M${x} ${Y-30}V${Y+30}`,'var(--ink)',3)+[-24,-12,0,12,24].map(k=>P(`M${x} ${Y+k}l${d*9} 7`,'var(--ink)',1)).join('');
  let o=P(`M${x0} ${Y}H${x1}`,'var(--soft)',1.2,'none','stroke-dasharray="6 4"')+P('M'+Array.from({length:41},(_,i)=>pt(i/40)).join('L'),'var(--dark)',9)+P('M'+Array.from({length:41},(_,i)=>pt(i/40)).join('L'),'var(--steel2)',5);
  o+=v.base==='pin'?pin(x0,Y):wall(x0,-1);o+=v.end==='pin'?pin(x1,Y):v.end==='fix'?wall(x1,1):v.end==='sway'?P(`M${x1} ${ye-22}V${ye+22}`,'var(--ink)',3)+arr(x1+14,ye+18,x1+14,ye-18,'var(--soft)',1.4):'';
  return o+big(316,ye,x1+(v.end==='fix'?14:8),'')+T(300,ye-13,'F','middle','var(--ret)')+dim(x0,162,x1,162,'L')+T(150,184,`K·L = ${v.K} · L`)},
 bend:v=>{const f=v.end==='free'||v.end==='sway';return P('M30 80H290','var(--soft)',1,'none','stroke-dasharray="6 4"')+P(f?'M30 80Q190 82 280 128':'M30 80Q160 140 285 80','var(--dark)',10)+P(f?'M30 80Q190 82 280 128':'M30 80Q160 140 285 80','var(--steel2)',6)+[80,120,160,200,240].map(x=>arr(x,40,x,64,'var(--soft)',1.4)).join('')+T(160,32,'own weight')+big(318,f?128:80,292,'')+T(304,f?115:68,'F','middle','var(--ret)')+(f?'':dim(160,80,160,108,'e + sag'))+(v.base==='fix'?P('M30 62v36','var(--ink)',3):P('M30 80l-8 16h16z','var(--ink)',1.2,S2)+C(30,80,4,'var(--sheet)'))+(v.end==='pin'?P('M282 80l-8 16h16z','var(--ink)',1.2,S2)+C(282,80,4,'var(--sheet)'):v.end==='fix'?P('M284 62v36','var(--ink)',3):'')+T(160,170,'The push force increases the sag')},
 tension:()=>B(80,65,160,60,S2)+P('M160 55V135','var(--press)',2,'none','stroke-dasharray="6 3"')+big(76,95,20,'F')+big(244,95,300,'F')+dim(215,65,215,125,'d')+T(160,152,'A','middle','var(--press)'),
 guide:()=>B(20,40,150,10)+B(20,140,150,10)+B(60,50,22,90,S2)+B(82,78,220,34,S2)+B(135,50,35,28)+B(135,112,35,28)+B(143,72,18,6,'var(--ink)')+B(143,112,18,6,'var(--ink)')+arr(298,30,298,74,'var(--ret)',4)+T(286,44,'H','end','var(--ret)')+arr(152,168,152,120)+T(162,172,'R','start','var(--press)')+dim(71,28,152,28,'l_g')+dim(170,62,298,62,'L'),
 thrT:v=>bolt(110,40,150,22)+(v.push?arr(110,10,110,26,'var(--ret)',5):arr(110,152,110,186,'var(--ret)',5)+arr(110,27,110,2,'var(--ret)',5))+T(140,v.push?18:180,'F','start','var(--ret)')+P('M78 112H142','var(--press)',2,'none','stroke-dasharray="6 3"')+C(235,95,34,S2)+C(235,95,28,RED)+T(235,100,'A_s')+dim(201,150,269,150,'M'),
 thrF:()=>bolt(80,40,150,18)+crack('M62 100l12 3l8 -3')+arr(80,152,80,182,'var(--ret)',4)+T(100,180,'ΔF','start','var(--ret)')+P('M150 150H305M150 150V40','var(--ink)',1.2)+P('M150 95C165 45 175 45 190 95S215 145 230 95S255 45 270 95S290 140 300 112','var(--press)',2)+P('M150 95H300','var(--soft)',1,'none','stroke-dasharray="4 3"')+dim(181,57,181,95,'σ_A')+T(228,172,'time'),
 thrS:v=>{const d=teeth(60,242,95,1,18);return P('M60 40H242V95'+'M60 95V40','var(--ink)',1.2)+P(d.replace('M60 95','M60 40H242V95H60V40M60 95'),'var(--ink)',0,'none')+`<path d="${teeth(60,242,86,1,18)}V40H60z" fill="${S}" stroke="var(--ink)"/><path d="${teeth(60,242,92,1,18)}V150H60z" fill="${S2}" stroke="var(--ink)"/>`+P(v.ext?'M60 108H242':'M60 88H242','var(--press)',2.2,'none','stroke-dasharray="7 3"')+big(248,62,304,'F')+big(54,132,12,'F')+dim(60,178,242,178,'L_e')+T(150,60,v.gland?'barrel':'nut, piston or eye')+T(150,142,v.gland?'gland':'rod or screw')},
 seat:()=>B(130,55,150,80,S2)+B(60,75,70,40,S2)+B(80,20,50,55)+B(80,115,50,55)+P('M130 55V75M130 115V135','var(--press)',5)+big(20,95,56,'F')+dim(262,55,262,135,'d')+T(94,100,'M')+T(105,45,'piston')+T(210,100,'rod'),
 piston:()=>B(100,20,34,58)+B(100,112,34,58)+B(134,78,160,34,S2)+B(134,68,10,54,S2)+[30,48,66,124,142,160].map(y=>arr(60,y,97,y)).join('')+T(48,100,'p')+P('M134 20C150 30 152 60 144 68M134 170C150 160 152 130 144 122','var(--bad)',1.6,'none','stroke-dasharray="5 3"')+dim(100,184,134,184,'h')+dim(210,78,210,112,'d_b')+dim(180,20,180,170,'D'),
 ring:v=>C(120,95,72,RED)+C(120,95,50,v.rod?'var(--sheet)':S2)+dim(70,95,170,95,'D_t')+P('M48 95V20M192 95V20','var(--soft)',.8,'none','stroke-dasharray="3 3"')+dim(48,18,192,18,v.rod?'d':'D_o')+T(208,100,'A','start','var(--press)')+T(208,150,'F acts along','start')+T(208,166,'the axis','start'),
 bolt:v=>{const n=Math.min(v.n,24);return C(110,95,78)+C(110,95,40,RED)+Array.from({length:n},(_,i)=>{const a=2*PI*i/n;return C((110+59*Math.cos(a)).toFixed(1),(95+59*Math.sin(a)).toFixed(1),Math.min(10,150/n),'var(--dark)')}).join('')+T(110,100,'p·A')+B(230,60,14,70)+B(244,60,14,70)+bolt(244,0,0,0).slice(0,0)+B(222,88,44,14,S2)+B(212,82,10,26,'var(--dark)')+B(266,82,10,26,'var(--dark)')+arr(258,140,300,140,'var(--ret)',4)+arr(230,140,196,140,'var(--ret)',4)+T(246,164,`n = ${v.n}, M${v.M}`)},
 rshear:v=>B(20,30,280,30)+B(20,130,280,30)+B(110,60,90,70,S2)+(v.edge?B(205,44,20,16,'var(--dark)')+B(205,130,20,16,'var(--dark)')+P('M225 44H300M225 146H300','var(--press)',2.4,'none','stroke-dasharray="6 3"')+dim(225,22,300,22,'w'):B(200,46,28,24,'var(--dark)')+B(200,120,28,24,'var(--dark)')+P('M200 60H228M200 130H228','var(--press)',2.6)+dim(200,24,228,24,'w'))+big(40,95,104,'F')+T(155,100,'gland')+dim(262,60,262,130,'D'),
 groove:()=>B(20,30,280,36)+B(20,124,280,36)+B(90,66,110,58,S2)+B(200,48,26,30,'var(--dark)')+B(200,112,26,30,'var(--dark)')+P('M226 48V66M226 124V142','var(--press)',5)+big(30,95,84,'F')+dim(244,48,244,66,'h')+T(145,100,'gland'),
 weld:v=>weldEnd(v,false),weldF:v=>weldEnd(v,true),
 pinv:()=>B(60,20,40,80)+B(180,20,40,80)+B(102,70,76,90,S2)+B(44,72,192,26,'var(--dark)')+P('M101 66V104M179 66V104','var(--press)',3)+big(0,0,0,'').slice(0,0)+arr(140,150,140,184,'var(--ret)',5)+arr(80,18,80,2,'var(--ret)',4)+arr(200,18,200,2,'var(--ret)',4)+T(152,182,'F','start','var(--ret)')+T(94,14,'F/2','start','var(--ret)')+dim(250,72,250,98,'d_p'),
 pinb:()=>B(60,20,40,60)+B(180,20,40,60)+B(102,100,76,60,S2)+P('M44 82Q140 112 236 82','var(--dark)',20)+arr(140,150,140,184,'var(--ret)',5)+arr(80,18,80,2,'var(--ret)',4)+arr(200,18,200,2,'var(--ret)',4)+T(152,182,'F','start','var(--ret)')+dim(102,134,178,134,'b')+T(258,100,'M_b','middle','var(--press)')+P('M238 104q14 12 6 30','var(--press)',2),
 pinp:()=>P('M200 30H130A65 65 0 0 0 130 160H200z','var(--ink)',1.2,S)+C(130,95,30,'var(--dark)')+[-50,-25,0,25,50].map(a=>{const c=Math.cos(PI+a*PI/180),s=Math.sin(PI+a*PI/180);return arr(130+16*c,95+16*s,130+38*c,95+38*s)}).join('')+big(206,95,290,'F')+T(52,100,'q','middle','var(--press)')+dim(130,176,160,176,'')+T(180,178,'d_p, width b','start'),
 eye:()=>P('M220 30H130A65 65 0 0 0 130 160H220z','var(--ink)',1.2,S)+C(130,95,27,'var(--sheet)')+P('M130 68H72M130 122H72','var(--press)',2.6,'none','stroke-dasharray="7 3"')+arr(104,95,40,95,'var(--ret)',5)+T(34,84,'F','middle','var(--ret)')+big(226,95,296,'F')+dim(200,30,200,160,'d_e')+dim(150,68,150,122,'d_p'),
 plate:()=>B(20,72,130,46,S2)+B(150,20,26,150)+P('M176 20C190 40 190 60 176 72M176 170C190 150 190 130 176 118','var(--bad)',1.6,'none','stroke-dasharray="5 3"')+B(138,30,50,14,'var(--dark)')+B(138,146,50,14,'var(--dark)')+big(28,95,84,'F')+dim(204,37,204,72,'e')+dim(150,186,176,186,'h')+dim(120,72,120,118,'D_o'),
 trun:()=>C(130,95,48)+C(130,95,34,'var(--sheet)')+B(178,81,56,28,S2)+B(26,81,56,28,S2)+arr(206,150,206,112,'var(--ret)',4)+arr(54,150,54,112,'var(--ret)',4)+T(216,146,'F_1','start','var(--ret)')+P('M130 60v70M95 95h70','var(--soft)',.8)+C(130,95,7,'var(--ret)')+T(142,90,'F','start','var(--ret)')+dim(178,68,234,68,'L')+dim(246,81,246,109,'d_t')+P('M178 78v34M82 78v34','var(--press)',3),
 trunp:()=>C(130,95,48)+C(130,95,34,'var(--sheet)')+B(178,81,56,28,S2)+B(26,81,56,28,S2)+[186,198,210,222].map(x=>arr(x,138,x,111)).join('')+[36,48,60,72].map(x=>arr(x,138,x,111)).join('')+T(206,158,'q','middle','var(--press)')+dim(178,68,234,68,'L')+dim(246,81,246,109,'d_t'),
 foot:()=>B(50,45,200,70,S2)+B(60,115,40,18)+B(200,115,40,18)+B(66,105,10,50,'var(--dark)')+B(218,105,10,50,'var(--dark)')+P('M20 133H290','var(--ink)',3)+ax(80)+big(254,80,308,'F')+arr(71,155,71,184)+T(82,182,'σ_t','start','var(--press)')+arr(230,142,262,142)+T(268,148,'τ','start','var(--press)')+dim(150,80,150,133,'h')+dim(71,26,223,26,'L_s'),
 fit:()=>B(120,45,160,100,S2)+B(40,65,80,60,S2)+Array.from({length:9},(_,i)=>P(`M${46+i*8} 65l4 60`,'var(--ink)',.8)).join('')+dim(80,65,80,125,'M')+dim(230,45,230,145,'d'),
 port:()=>B(20,110,280,24)+B(130,40,60,70,S)+B(145,40,30,94,RED,'stroke="none"')+B(20,134,280,40,RED,'stroke="none"')+arr(160,10,160,60,'var(--press)',4)+arr(160,70,160,125,'var(--press)',4)+T(178,28,'Q','start','var(--press)')+arr(175,154,240,154)+dim(145,98,175,98,'')+T(196,92,'d_p','start'),
 cush:()=>B(20,30,230,12)+B(20,148,230,12)+B(238,42,12,34)+B(238,114,12,34)+B(110,42,26,106,S2)+B(136,68,60,54,S2)+B(196,80,116,30,S2)+B(136,42,102,26,RED,'stroke="none"')+B(136,122,102,26,RED,'stroke="none"')+B(22,42,88,106,'color-mix(in srgb,var(--press) 25%,var(--sheet))','stroke="none"')+T(190,60,'p_c')+T(64,82,'p')+arr(46,100,100,100,'var(--ret)',5)+T(70,122,'m, v','middle','var(--ret)')+dim(136,180,238,180,'L_c')};
 return(k,v)=>`<svg viewBox="0 0 320 190" class="pic" role="img" aria-label="${KIND[k].t}">${G[k](v)}</svg>`})();
// ---------- formula text ----------
const symH=(k,sy)=>{const s=(sy&&sy[k])||SYM[k]||[k,'',''];return`<i>${s[0].replace(/_(.+)/,'<sub>$1</sub>')}</i>`};
function formula(x,rep){let o=x.replace(/\$([A-Za-z]\w*)/g,(_,k)=>rep(k));for(let i=0;i<4;i++)o=o.replace(/\[([^\[\];]*);([^\[\];]*)\]/g,'<span class="fr"><span>$1</span><span>$2</span></span>');return o}
const num=x=>!isFinite(x)?'∞':x<0?`(−${nf(-x,4)})`:nf(x,4);
function sheet(c){if(!c.k||!KIND[c.k])return'';const{v,f,k}=evalSheet(c),sy=k.sy||{},used=new Set();
 const line=([n,x,g])=>{for(const m of x.matchAll(/\$([A-Za-z]\w*)/g))if(!f.some(q=>q[0]===m[1]))used.add(m[1]);const u=(sy[n]||SYM[n]||['','',''])[2],gen=formula(x,q=>symH(q,sy)),sub=formula(x,q=>num(v[q])),has=/\$/.test(x)&&c.k+n!=='bendSF';
  return`<div class="fl${n==='SF'?' sf':''}"><span>${symH(n,sy)} = ${gen}</span>${has?`<span>= ${sub}</span>`:''}<b>= ${n==='SF'?nf(c.sf):num(v[n]).replace(/[()]/g,'')} ${u}</b></div>`};
 const lines=f.map(line).join('');if(c.k==='bend')['L','w'].forEach(()=>0);
 const type=c.k==='buck'?`<p class="ty"><b>Buckling type.</b> ${buckType(v)}.${v.step?' F<sub>e</sub> comes from a beam model of barrel and rod together.':''}</p>`:c.k==='weld'?`<p class="ty"><b>${WTYPE[v.type]} weld.</b> ${v.type==='full'?'Checked against yield':'EN 1993-1-8, stresses in the throat'}.</p>`:`<p class="ty">${k.m}.</p>`;
 const nt=k.n?k.n(v):'';
 return`<div class="sheet">${pic(c.k,v)}<div><h4>${k.t}</h4>${type}${lines}<p class="need ${c.sf>=c.S*.9999?'':'bad'}">Safety factor ${nf(c.sf)}, needs at least ${nf(c.S)}</p></div><div class="sy">${[...used].map(q=>{const z=sy[q]||SYM[q];return`<span>${symH(q,sy)} ${z[1]}: <b>${num(v[q]).replace(/[()]/g,'')}${z[2]?' '+z[2]:''}</b></span>`}).join('')}</div>${nt?`<p class="nt">${nt}</p>`:''}</div>`}

{
const $=i=>document.getElementById(i),esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// ---------- palette symbols ----------
const cyl='<path d="M22 8h44v18H22z"/><path d="M42 8v18M46 8v18M46 17h38"/>';
const IC={
 da:cyl+'<path d="M28 26v6M60 26v6"/>',through:'<path d="M26 8h44v18H26zM46 8v18M50 8v18M50 17h40M46 17H6"/><path d="M31 26v6M65 26v6"/>',sa:'<path d="M22 8h44v18H22zM36 8v18M40 8v18M40 17h44M28 26v6"/><path d="M41 23l4-11 4 11 4-11 4 11 4-11 4 11"/>',
 plunger:'<path d="M22 8h44v18H22zM30 12h56v10H30zM26 26v6"/>',tandem:'<path d="M8 8h64v18H8zM40 8v18M20 8v18M23 8v18M54 8v18M57 8v18M23 17h17M57 17h32M12 26v6M44 26v6"/>',
 tel:'<path d="M10 6h34v22H10zM18 9h42v16H18zM26 13h60v8H26zM14 28v5"/>',telda:'<path d="M10 6h34v22H10zM18 9h42v16H18zM26 13h60v8H26zM14 28v5M40 28v5"/>'};
const body='<path d="M30 9h36v16H30zM66 17h22"/>',M=x=>body+x,mI={
 MP5:M('<path d="M30 17h-6"/><circle cx="17" cy="17" r="7"/><circle cx="17" cy="17" r="3.5"/>'),MP3:M('<path d="M30 17h-6"/><circle cx="17" cy="17" r="7"/>'),MP1:M('<path d="M30 11H14v4h16M30 19H14v4h16"/><path d="M19 8v18" stroke-dasharray="3 2"/>'),
 MT1:M('<path d="M58 9V3h6v6M58 25v6h6v-6"/>'),MT4:M('<path d="M45 9V3h6v6M45 25v6h6v-6"/>'),MT2:M('<path d="M32 9V3h6v6M32 25v6h6v-6"/>'),
 MF1:M('<path d="M61 3h5v28h-5z"/>'),MF3:M('<path d="M61 3h5v28h-5z"/><circle cx="82" cy="8" r="5"/>'),MF5:M('<path d="M61 3h5v28h-5z"/><path d="M77 3h10v10H77z"/>'),
 MF2:M('<path d="M30 3h5v28h-5z"/>'),MF4:M('<path d="M30 3h5v28h-5z"/><circle cx="14" cy="8" r="5"/>'),MF6:M('<path d="M30 3h5v28h-5z"/><path d="M9 3h10v10H9z"/>'),
 MS2:M('<path d="M32 25v5h8v-5M56 25v5h8v-5M22 30h52"/>'),MX5:M('<path d="M66 12h-7M66 22h-7M61 10v4M61 20v4"/>'),MX3:M('<path d="M30 12h48M30 22h48"/>'),MX2:M('<path d="M66 12H18M66 22H18"/>'),MX1:M('<path d="M78 12H18M78 22H18"/>')};
const rod='<path d="M4 9h46v16H4z"/>',rI={male:rod+'<path d="M50 12h30v10H50M56 12v10M62 12v10M68 12v10M74 12v10"/>',female:rod+'<path d="M50 13H24v8h26M30 13v8M36 13v8M42 13v8"/>',eye:rod+'<path d="M50 12h12M50 22h12"/><circle cx="74" cy="17" r="12"/><circle cx="74" cy="17" r="5"/>',sph:rod+'<path d="M50 12h12M50 22h12"/><circle cx="74" cy="17" r="12"/><circle cx="74" cy="17" r="8"/><circle cx="74" cy="17" r="4"/>',fork:rod+'<path d="M50 12h8M50 22h8M88 5H58v24h30M88 12H68v10h20M88 5v7M88 22v7M79 2v30"/>',
 weye:rod+'<path d="M50 9l6 5M50 25l6-5" stroke-width="4"/><circle cx="70" cy="17" r="14"/><circle cx="70" cy="17" r="5"/>',wfork:rod+'<path d="M50 9l6-4M50 25l6 4" stroke-width="4"/><path d="M88 5H56v24h32M88 12H68v10h20M88 5v7M88 22v7"/>',wflange:rod+'<path d="M50 9l5-4M50 25l5 4" stroke-width="4"/><path d="M55 2h9v30h-9z"/>'};
const bI={screw:'<path d="M8 6h80M8 28h80M8 6v22M52 11h34v12H52zM56 6v5M62 6v5M68 6v5M74 6v5M80 6v5M56 23v5M62 23v5M68 23v5M74 23v5M80 23v5"/>',bolt:'<path d="M8 9h62M8 25h62M8 9v16M64 2h6v30h-6zM70 2h7v30h-7zM60 5h22M60 29h22"/>',ring:'<path d="M8 6h80M8 28h80M8 6v22M50 11h26v12H50z"/><path d="M78 6v6M78 28v-6" stroke-width="5"/>',mill:'<path d="M20 9h56M20 25h56M8 2h6v30H8zM14 2h6v30h-6zM76 2h6v30h-6zM82 2h6v30h-6z"/>',tie:'<path d="M10 4h12v26H10zM74 4h12v26H74zM22 10h52M22 24h52M4 7h88M4 27h88"/>',screw2:'<path d="M20 6h56M20 28h56M8 11h24v12H8zM64 11h24v12H64zM22 6v5M28 6v5M68 6v5M74 6v5M22 23v5M28 23v5M68 23v5M74 23v5"/>'};
const mName=k=>MOUNTS[k][0]+', '+k;
// ---------- fields ----------
// [key, label, unit, kind] kind: undefined number, 'm' material, object = choices; last item: when shown
const ps=s=>!['plunger','tel','telda'].includes(s.type),tl=s=>s.type.startsWith('tel'),kn=s=>MOUNTS[s.mount][3],dub=s=>['da','through','tandem','telda'].includes(s.type),wm=s=>RODENDS[s.re][2]==='we',piv=s=>RODENDS[s.re][1]==='pin';
const OSEL=[['0','Automatic'],...ORING.map(q=>[String(q[0]),q[0]+' mm'])],ent=k=>Array.isArray(k)?k:Object.entries(k);
const GR=[
 ['duty','Duty',[['p','Working pressure','bar'],['pmax','Highest pressure','bar'],['push','Push load','kN'],['pull','Pull load','kN',0,dub],['stroke','Stroke','mm'],['cycles','Load cycles',''],['eta','Force efficiency',''],['back','Return pressure','bar',0,dub],['side','Side load at rod end','kN'],['ecc','Load offset from axis','mm'],['angle','Angle, 0 = lying flat','°']]],
 ['size','Bore and rod',[['D','Bore','mm'],['d','Rod diameter','mm',0,s=>!tl(s)],['di','Hole through the rod','mm',0,s=>!tl(s)],['stages','Moving stages','',{2:'2',3:'3',4:'4',5:'5'},tl],['ts','Sleeve wall','mm',0,tl],['gap','Gap around each sleeve','mm',0,tl],['mR','Rod material','','m rod'],['x0','Rod end to gland, closed','mm'],['guide','Rod end is','',GUIDE]]],
 ['barrel','Barrel and cap',[['mT','Barrel material','','m tube'],['t','Wall thickness','mm'],['seal','Seal gap, no pressure','mm',0,s=>s.type!=='plunger'&&s.type!=='tel'],['sealMax','Seal gap limit','mm',0,s=>s.type!=='plunger'&&s.type!=='tel'],['mC','Cap and gland material','','m cap'],['capT','End cap thickness','mm'],['port','Port bore','mm']]],
 ['piston','Piston',[['pB','Piston length','mm'],['mP','Piston material','','m piston'],['pa','Piston held by','',{nut:'Nut on the rod thread',screw:'Screwed onto the rod',weld:'Welded'},ps],['ptM','Piston thread M','mm',0,s=>ps(s)&&s.pa!=='weld'],['ptL','Thread length','mm',0,s=>ps(s)&&s.pa!=='weld'],['stop','Stop tube','mm',0,s=>!tl(s)]]],
 ['gland','Gland and head',[['gL','Gland length inside','mm'],['gB','Guide ring width','mm',0,ps],['gtL','Gland thread length','mm',0,s=>s.build.startsWith('screw')],['hbN','Head bolts, number','',0,s=>['bolt','mill'].includes(s.build)],['hbM','Head bolt M','mm',0,s=>['bolt','mill'].includes(s.build)],['trN','Tie rods, number','',0,s=>s.build==='tie'],['trM','Tie rod M','mm',0,s=>s.build==='tie'],['rrW','Retaining ring width','mm',0,s=>s.build==='ring'],['rrH','Groove depth','mm',0,s=>s.build==='ring'],['rrZ','Edge beyond groove','mm',0,s=>s.build==='ring'],['bc','Bolt class','',{'5.6':'5.6','8.8':'8.8','10.9':'10.9','12.9':'12.9'}]]],
 ['oring','O-rings on the gland',[['oS','Main: ring section','',OSEL],['oT','Main: groove depth','mm'],['oI','Main: ring inside Ø','mm'],['oB','Main: seat bore','mm'],['wS','Secondary: ring section','',OSEL],['wT','Secondary: groove depth','mm'],['wI','Secondary: ring inside Ø','mm'],['wB','Secondary: seat bore','mm'],['oBk','Back-up ring','',{yes:'Yes',no:'No'}],['oBt','Seat bore tolerance, plus','mm'],['oGt','Groove Ø tolerance, minus','mm']]],
 ['rodend','Rod end',[['rtM','Rod end thread M','mm',0,s=>!wm(s)],['rtL','Thread length','mm',0,s=>!wm(s)],['rpD','Pin diameter','mm',0,piv],['rpB','Eye width','mm',0,piv],['rpO','Eye outside diameter','mm',0,piv],['rbN','Flange bolts, number','',0,s=>s.re==='wflange'],['rbM','Flange bolt M','mm',0,s=>s.re==='wflange'],['rfT','Flange thickness','mm',0,s=>s.re==='wflange'],['mN','Pin material','','m pin',s=>piv(s)||kn(s)==='pin'||s.build==='ring']]],
 ['mount','Mounting',[['mpD','Pin diameter','mm',0,s=>kn(s)==='pin'],['mpB','Eye width','mm',0,s=>kn(s)==='pin'],['mpO','Eye outside diameter','mm',0,s=>kn(s)==='pin'],['eyeOff','Pin to cap face','mm',0,s=>kn(s)==='pin'],['ttD','Trunnion diameter','mm',0,s=>kn(s)==='tr'],['ttL','Trunnion length','mm',0,s=>kn(s)==='tr'],['xv','Trunnion from barrel start','mm',0,s=>s.mount==='MT4'],['mbN','Mounting bolts, number','',0,s=>['fl','bo','ft'].includes(kn(s))],['mbM','Mounting bolt M','mm',0,s=>['fl','bo','ft'].includes(kn(s))],['mfT','Flange thickness','mm',0,s=>kn(s)==='fl'],['footL','Foot length','mm',0,s=>kn(s)==='ft']]],
 ['welds','Welds',[['cwT','Cap to barrel','',WTYPE,s=>['screw','bolt','ring','mill'].includes(s.build)],['cw','Size (throat or depth)','mm',0,s=>s.cwT!=='full'&&['screw','bolt','ring','mill'].includes(s.build)],['mwT','Mount to cylinder','',WTYPE,s=>kn(s)!=='bo'&&s.build!=='tie'],['mw','Size (throat or depth)','mm',0,s=>s.mwT!=='full'&&kn(s)!=='bo'&&s.build!=='tie'],['rwT','Rod end to rod','',WTYPE,wm],['rw','Size (throat or depth)','mm',0,s=>wm(s)&&s.rwT!=='full'],['pwT','Piston to rod','',WTYPE,s=>ps(s)&&s.pa==='weld'],['pw','Size (throat or depth)','mm',0,s=>ps(s)&&s.pa==='weld'&&s.pwT!=='full']]],
 ['motion','Oil flow and cushioning',[['Q','Pump flow','l/min'],['vmax','Port speed limit','m/s'],['mass','Moving mass','kg',0,s=>s.type==='da'],['cushL','Cushion length, 0 = none','mm',0,s=>s.type==='da']]],
 ['safe','Safety factors and limits',[['Sy','Yield, parts',''],['St','Yield, threads and bolts',''],['Sb','Buckling',''],['bmeth','Buckling method','',{rod:'Rod alone (cautious)',step:'Barrel and rod together'}],['gF','Weld load factor',''],['Sburst','Burst pressure',''],['ptest','Test pressure ratio',''],['pbear','Pin contact limit','MPa'],['gbear','Guide ring limit','MPa']]]];
const LABEL={};GR.forEach(g=>g[2].forEach(f=>LABEL[f[0]]=[f[1],f[2]]));for(const k in LABEL)LABEL[k]=[LABEL[k][0].replace(/ M$/,''),LABEL[k][1]];Object.assign(LABEL,{ptL:['Piston thread length','mm'],rtL:['Rod thread length','mm'],rpD:['Rod end pin','mm'],rpB:['Rod end eye width','mm'],rpO:['Rod end eye','mm'],mpD:['Mount pin','mm'],mpB:['Mount eye width','mm'],mpO:['Mount eye','mm'],cw:['Cap weld size','mm'],mw:['Mount weld size','mm'],rw:['Rod end weld size','mm'],pw:['Piston weld size','mm'],oT:['Main groove depth','mm'],oI:['Main ring inside Ø','mm'],wT:['Secondary groove depth','mm'],wI:['Secondary ring inside Ø','mm']});
const PARTG={tube:'barrel',cap:'barrel',piston:'piston',rod:'size',rodend:'rodend',gland:'gland',mount:'mount'};
const MKEYS={mT:'tube',mR:'rod',mC:'cap',mP:'piston',mN:'pin'};
const LIM={p:[1,1000],pmax:[1,1200],push:[0,1e5],pull:[0,1e5],stroke:[1,20000],cycles:[1e4,1e9],eta:[.3,1],angle:[-90,90],D:[8,1000],d:[4,900],di:[0,800],t:[1,200],hbN:[3,60],trN:[4,24],mbN:[2,60],rbN:[3,60],Sy:[1,10],St:[1,10],Sb:[1,10],gF:[1,5],Sburst:[1,10],ptest:[1,3],gap:[1,80],back:[0,400],side:[0,1000],ecc:[0,200],seal:[0,2],x0:[0,5000],stop:[0,5000],cushL:[0,500],mass:[0,1e6],qty:[1,1e5],xv:[0,20000],oT:[0,20],wT:[0,20],oI:[0,1000],wI:[0,1000],oB:[0,1000],wB:[0,1000],oBt:[0,1],oGt:[0,1]};
// ---------- state ----------
const KEY='hydcyl-v1';let S={list:[autosize({...DEF})],i:0,rates:{}},filt='All',undo=[],redo=[],R,need={},posn=60,openG=new Set(['duty','size']),openC=new Set(['buck']),msg='';
const cur=()=>S.list[S.i];
const clean=o=>{const s={...DEF};for(const k in DEF)if(o&&typeof o[k]===typeof DEF[k]&&(typeof DEF[k]!=='number'||isFinite(o[k])))s[k]=o[k];['tube','rod','cap','piston','pin'].forEach(r=>['re','rm'].forEach(x=>{const k='c_'+r+'_'+x;if(o&&isFinite(o[k])&&o[k])s[k]=+o[k]}));
 for(const[k,m]of[['type',TYPES],['mount',MOUNTS],['re',RODENDS],['build',BUILD],['guide',GUIDE],['bc',CLASS],['oBk',{yes:1,no:1}],['cwT',WTYPE],['mwT',WTYPE],['rwT',WTYPE],['pwT',WTYPE]])if(!(s[k]in m))s[k]=DEF[k];for(const k in MKEYS)if(!MATS.some(m=>m.id===s[k]))s[k]=DEF[k];
 for(const k in s)if(typeof s[k]==='number'){const l=LIM[k]||[.1,5000];s[k]=Math.min(l[1],Math.max(l[0],s[k]))}for(const k of['oS','wS'])if(!OSEL.some(q=>+q[0]===s[k]))s[k]=0;s.stages=Math.min(5,Math.max(2,Math.round(s.stages)));s.name=String(s.name).slice(0,60);s.qty=Math.round(s.qty);const ov={};for(const[k,v]of Object.entries(o?.ov||{}).slice(0,300)){const q={};for(const x of['e','s','r'])if(Number.isFinite(v?.[x])&&v[x]>=0&&v[x]<=1e6)q[x]=v[x];if(Object.keys(q).length)ov[k]=q}if(Object.keys(ov).length)s.ov=ov;return s};
const cleanR=o=>{const r={};for(const k in RDEF)if(Number.isFinite(o?.[k])&&o[k]>=0&&o[k]<=1e4&&o[k]!==RDEF[k])r[k]=o[k];return r};
const load=o=>{if(o&&Array.isArray(o.list)&&o.list.length){S={list:o.list.slice(0,50).map(clean),i:Math.min(Math.max(o.i|0,0),o.list.length-1),rates:cleanR(o.rates)};return true}return false};
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
let lastKey='',lastT=0;
const change=(fn,tag='')=>{const now=Date.now(),j=JSON.stringify(S);if(!(tag&&tag===lastKey&&now-lastT<1500)){undo.push(j);if(undo.length>100)undo.shift()}lastKey=tag;lastT=now;redo=[];fn();draw()};
// ---------- render ----------
let palSig='',inSig='';
function pal(s){const sig=[s.type,s.mount,s.re,s.build].join();if(sig===palSig)return;palSig=sig;const act=document.activeElement?.id;
 const sec=(t,key,obj,ic,nm,dis)=>`<h2>${t}</h2><div class="tiles">${Object.keys(obj).map(k=>`<button id="${key}-${k}" data-k="${key}" data-v="${k}" aria-pressed="${s[key]===k}"${dis&&dis(k)?' disabled':''}><svg viewBox="0 0 94 34" aria-hidden="true">${ic[k]}</svg>${nm(k)}</button>`).join('')}</div>`;
 $('pal').innerHTML=sec('Cylinder type','type',TYPES,IC,k=>TYPES[k])+sec('Mounting','mount',MOUNTS,mI,mName,k=>s.type==='through'&&MOUNTS[k][2]==='rear')+sec('Rod end','re',RODENDS,rI,k=>RODENDS[k][0])+sec('Construction','build',BUILD,bI,k=>BUILD[k]);if(act)$(act)?.focus()}
function field(s,[k,l,u,kind]){const id='f-'+k,un=u?` <small>${u}</small>`:'';
 if(typeof kind==='string'){const role=kind.slice(2),opts=MATS.filter(m=>m.use.split(' ').includes(role)),cu=s[k]==='cust';
  return`<div class="f w"><label for="${id}">${l}</label><select id="${id}" data-f="${k}">${opts.map(m=>`<option value="${m.id}"${s[k]===m.id?' selected':''}>${m.n}</option>`).join('')}</select></div>${cu?`<div class="f"><label for="f-c_${role}_re">Yield Re <small>MPa</small></label><input id="f-c_${role}_re" data-f="c_${role}_re" type="number" min="50" max="2500" value="${s['c_'+role+'_re']||355}"></div><div class="f"><label for="f-c_${role}_rm">Tensile Rm <small>MPa</small></label><input id="f-c_${role}_rm" data-f="c_${role}_rm" type="number" min="60" max="3000" value="${s['c_'+role+'_rm']||490}"></div>`:''}`}
 if(kind)return`<div class="f"><label for="${id}">${l}</label><select id="${id}" data-f="${k}">${ent(kind).map(([v,n])=>`<option value="${v}"${String(s[k])===v?' selected':''}>${n}</option>`).join('')}</select></div>`;
 const lim=LIM[k]||[.1,5000],st=CAND[k],inp=`<input id="${id}" data-f="${k}" type="number" step="any" min="${lim[0]}" max="${lim[1]}" value="${s[k]}">`;
 return`<div class="f"><label for="${id}">${l}${un}</label><div class="num${st?' s':''}">${st?`<button data-st="${k}" data-dir="-1" aria-label="${l}, smaller standard size">−</button>${inp}<button data-st="${k}" data-dir="1" aria-label="${l}, larger standard size">+</button>`:inp}</div></div>`}
function insp(s){const vis=f=>!f[4]||f[4](s),custom=Object.keys(MKEYS).filter(k=>s[k]==='cust').join();
 const sig=S.i+GR.map(g=>g[2].filter(vis).map(f=>f[0]).join()).join('|')+custom+s.mR+s.type+s.mount+s.re;
 if(sig!==inSig){inSig=sig;const a=document.activeElement?.id;
  $('insp').innerHTML=`<div class="f w"><label for="f-name">Cylinder name</label><input id="f-name" data-f="name" maxlength="60" value="${esc(s.name)}"></div>`+GR.map(([id,t,fs])=>{const v=fs.filter(vis);return v.length?`<details id="g-${id}"${openG.has(id)?' open':''}><summary>${t}</summary>${tl(s)&&id==='size'?'<p class="note">The last stage diameter follows from the bore, sleeves and gaps.</p>':''}${id==='oring'?'<p class="note">Leave a value at 0 to have it chosen for you. The results show the value used.</p>':''}${v.map(f=>field(s,f)).join('')}</details>`:''}).join('');
  if(a?.startsWith('f-'))$(a)?.focus()}
 else for(const e of $('insp').querySelectorAll('[data-f]'))if(e!==document.activeElement&&s[e.dataset.f]!==undefined&&String(s[e.dataset.f])!==e.value)e.value=s[e.dataset.f]}
const fmtU=c=>c.val>1e8?'beyond what it can carry':c.txt?c.txt:c.min?`needs <b>${nf(c.val)}</b>, has <b>${nf(c.lim)}</b> ${c.unit}`:`<b>${nf(c.val)}</b> of ${nf(c.lim)} ${c.unit}`;
const low=k=>{const l=(LABEL[k]||[k])[0];return l[0].toLowerCase()+l.slice(1)};
const same=(k,v)=>`${k.endsWith('M')?'M':''}${v}${LABEL[k]?.[1]&&!k.endsWith('M')?'\u00a0'+LABEL[k][1]:''}`;
const detail=c=>sheet(c)||`<p>${c.f}.</p>`;
const GROUPS=['Force','Pressure','Buckling','Threads','Welds','O-rings','Mounting','Motion'];
function results(s){
 const bad=R.C.filter(c=>c.u>1);
 const v=$('verdict');v.className=R.bad||bad.length?'no':'yes';
 const big=(l,x,u)=>`<div>${l}<b>${x} ${u}</b></div>`,bk=R.C.find(c=>c.id==='buck');
 v.innerHTML=R.bad?`<strong>Not possible yet</strong><span>${R.bad}</span>`:`<strong>${bad.length?`${bad.length} of ${R.C.length} checks fail`:`All ${R.C.length} checks pass`}</strong>`+big('Push',nf(s.p*.1*R.geo.AeMin2/1e3),'kN')+(R.geo.Ar?big('Pull',nf(s.p*.1*R.geo.Ar/1e3),'kN'):'')+(R.geo.Pcr?big('Buckling safety factor',nf(R.geo.Pcr/R.geo.FB),''):'')+big('Longest stroke',maxS>=19990?'20 000+':nf(maxS,4),'mm')+(msg?`<span>${msg}</span>`:'');
 $('filt').innerHTML=['All',...GROUPS,'Data'].map(g=>{const n=bad.filter(c=>g==='All'||c.grp===g).length;return`<button id="q-${g}" data-q="${g}" aria-pressed="${filt===g}">${g==='Data'?'Performance':g==='Pressure'?'Pressure and bulging':g} ${n?`<i>${n}</i>`:''}</button>`}).join('');
 const rows=R.C.filter(c=>filt==='All'||c.grp===filt);if(filt==='All')rows.sort((a,b)=>(b.u>1)-(a.u>1));const allOpen=rows.length&&rows.every(c=>openC.has(c.id));
 const row=c=>{const n=need[c.by],no=c.u>1;let fx='';
  if(OKEYS.includes(c.by)&&!no)fx='';
  else if(c.by&&n==null&&no)fx='<span class="smallest">No standard size passes. Change material or type</span>';
  else if(c.by&&n!=null)fx=n===s[c.by]?'<span class="smallest">Smallest that passes</span>':`<button class="fix" data-fix="${c.by}" id="x-${c.id}" title="Smallest standard size that passes: ${LABEL[c.by]?.[0]||c.by}">${no?`Set ${low(c.by)} to`:`${(LABEL[c.by]||[c.by])[0]} could be`} ${same(c.by,n)}</button>`;
  return`<details class="c${no?' no':''}" data-c="${c.id}"${openC.has(c.id)?' open':''}><summary><span class="nm">${c.name}</span><span class="v">${c.id==='buck'&&c.lim===1?'unstable':fmtU(c)}</span><span><div class="bar"><i style="width:${Math.min(100,c.u*100)}%"></i></div><span class="sfv">SF <b>${c.id==='buck'&&c.lim===1?'0':c.sf>999?'over 999':nf(c.sf)}</b>, needs ${nf(c.S)}</span></span>${fx||'<span></span>'}</summary>${openC.has(c.id)?detail(c):''}</details>`};
 const dl=a=>`<dl>${a.map(([k,x,u])=>`<div><dt>${k}</dt><dd>${x} ${u}</dd></div>`).join('')}</dl>`;
 $('list').innerHTML=(filt==='Data'?(R.geo.perf?dl(R.geo.perf)+dl(R.I):''):(R.W.map(w=>`<p class="warn">${w}</p>`).join('')+(rows.length?`<div class="lh"><span>Click a calculation to see its picture and formulas. SF is the safety factor.</span><button id="all" class="fix" data-open="${allOpen?0:1}">${allOpen?'Close all':'Open all'}</button></div>`:'')+rows.map(row).join('')+(rows.length?'':'<p class="note" style="margin-top:12px">Nothing to check here for this design.</p>')))+
 `<p class="note" style="margin-top:14px">For design work and comparison. Material values are typical minimums; check them against your supplier's certificate, and have a qualified engineer approve a cylinder before it is built.</p>`}
let maxS=0;
function draw(){const s=cur();R=compute(s,{x:1});R.geo.AeMin2=R.geo.tel?area(R.geo.d):R.geo.Ae;need={};if(!R.bad)for(const k of keysOf(R))need[k]=needed(s,k);maxS=R.bad?0:maxStroke(s);
 $('tabs').innerHTML=S.list.map((c,i)=>`<button role="tab" id="t-${i}" data-t="${i}" aria-selected="${i===S.i}">${esc(c.name)||'Unnamed'}</button>`).join('')+'<button id="add" aria-label="Add a cylinder">+ Add</button>';
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;$('del').disabled=S.list.length<2;
 pal(s);insp(s);results(s);drawing();store();if(!$('cost').hidden)pricing()}
// ---------- drawing ----------
function drawing(){const sv=$('dwg'),W=sv.clientWidth,H=sv.clientHeight;if(!W)return;const s=cur(),g=R.geo;
 $('posv').textContent=`${Math.round(posn/100*s.stroke)} mm`;
 if(R.bad){sv.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle">${W>560?R.bad:'These sizes do not fit together'}</text>`;return}
 const worst={};R.C.forEach(c=>{if(c.u>1)worst[c.part]=1});const n=g.tel?s.stages:1,Sd=Math.min(s.stroke/n,(g.tel?2.2:3)*s.D),short=Sd<s.stroke/n-1,f=posn/100;
 const D=s.D,Do=g.Do,tan=s.type==='tandem',kind=g.mt[3],front=g.mt[2]==='front'&&kind!=='ft',Lc=Sd+s.pB+s.gL+Math.min(s.stop,D),Lt=tan?2*Lc:Lc,hd=['bolt','mill','tie'].includes(s.build),hT=hd?Math.max(14,Do*.14):6,flO=Do+(hd?s.hbM*4:0);
 const x0=Math.max(s.x0,s.re==='male'?s.rtL+10:g.re[1]==='pin'?s.rpO*.8:30),eo=kind==='pin'?s.eyeOff:s.mount==='MX2'||s.mount==='MX1'?s.trM*2.5:0;
 const thr=s.type==='through',xl=-s.capT-(kind==='pin'?eo+s.mpO/2:eo)-(thr?Sd+x0:0),xr=Lt+hT+x0+(g.tel?Sd*n:Sd)+(g.re[1]==='pin'?s.rpO/2:s.re==='male'?0:s.rfT);
 const Rm=Math.max(Do/2+(kind==='tr'?s.ttL:kind==='fl'?s.mbM*3.2:kind==='ft'?25:0),flO/2,g.re[1]==='pin'?s.rpO/2:0,kind==='pin'?s.mpO/2:0),k=Math.min((W-36)/(xr-xl),(H-96)/(2*Rm)),cx=(W-(xr-xl)*k)/2-xl*k,cy=(H-14)/2+4;
 const X=x=>cx+x*k,B=(x,w,r0,r1,fill,o='')=>{const h=(r1-r0)*k,a=`x="${X(x).toFixed(1)}" width="${Math.max(.5,w*k).toFixed(1)}" height="${Math.max(.5,h).toFixed(1)}" fill="${fill}" ${o}`;return r0>0?`<rect y="${(cy-r1*k).toFixed(1)}" ${a}/><rect y="${(cy+r0*k).toFixed(1)}" ${a}/>`:`<rect y="${(cy-r1*k).toFixed(1)}" x="${X(x).toFixed(1)}" width="${Math.max(.5,w*k).toFixed(1)}" height="${(2*r1*k).toFixed(1)}" fill="${fill}" ${o}/>`};
 const G2=(p,h)=>`<g data-g="${PARTG[p]}" stroke="var(--ink)" stroke-width="1.1" class="${worst[p]?'bad':''}"><title>${LABEL2[p]}: click to edit</title>${h}</g>`;
 const C=(x,r,fill)=>`<circle cx="${X(x)}" cy="${cy}" r="${r*k}" fill="${fill}"/>`;
 const eye=(x,O,d,dir,fork,sph)=>`<path d="M${X(x)} ${cy-O/2*k}A${O/2*k} ${O/2*k} 0 0 ${dir>0?1:0} ${X(x)} ${cy+O/2*k}" fill="var(--steel)"/>`+B(dir>0?x-O*.55:x,O*.55,0,O/2,'var(--steel)','stroke="none"')+`<path d="M${X(x)} ${cy-O/2*k}H${X(x-dir*O*.55)}V${cy+O/2*k}H${X(x)}" fill="none"/>`+(sph?C(x,O*.36,'var(--steel2)'):'')+C(x,d/2,'var(--sheet)')+(fork?`<path d="M${X(x+dir*O*.5)} ${cy-O*.0*k}H${X(x-dir*O*.35)}" stroke-dasharray="5 3"/>`:'');
 const tri=(x,r,dir)=>{const q=Math.max(5,s.cw*k);return[-1,1].map(m=>`<path d="M${X(x)} ${cy+m*r*k}h${dir*q}l${-dir*q} ${m*q}z" fill="var(--ink)" stroke="none"/>`).join('')};
 let o='<defs><pattern id="hat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--steel)"/><path d="M0 0v6" stroke="var(--dark)" stroke-width="1.4"/></pattern><linearGradient id="rod" x2="0" y2="1"><stop stop-color="var(--dark)"/><stop offset=".3" stop-color="var(--steel2)"/><stop offset="1" stop-color="var(--dark)"/></linearGradient></defs>';
 const hat='url(#hat)',press='color-mix(in srgb,var(--press) 75%,var(--sheet))',red='stroke="none"';
 o+=`<path d="M${X(xl)-8} ${cy}H${X(xr)+8}" stroke="var(--soft)" stroke-dasharray="14 4 3 4" stroke-width=".8"/>`;
 // mount behind body
 const mx=g.mt[2]==='rear'?(kind==='fl'?-s.capT:-s.capT/2-s.ttD/2):s.mount==='MT4'?Math.min(s.xv/g.Lt,1)*Lt-s.ttD/2:kind==='tr'?Lt-s.ttD:Lt+hT-s.mfT;
 let m='';
 if(kind==='pin')m=eye(-s.capT-eo,s.mpO,s.mpD,-1,s.mount==='MP1',s.mount==='MP5')+(eo>s.mpO*.55?B(-s.capT-eo+s.mpO*.55,eo-s.mpO*.55,0,s.mpO*.42,'var(--steel)'):'');
 if(kind==='tr')m=B(mx,s.ttD,Do/2,Do/2+s.ttL,'var(--steel2)')+B(mx-s.ttD*.25,s.ttD*1.5,Do/2,Do/2+Math.max(6,s.ttD*.18),'var(--steel)');
 if(kind==='fl')m=B(mx,s.mfT,Do/2,Do/2+s.mbM*3.2,hat)+B(mx-s.mbM*.5,s.mfT+s.mbM,Do/2+s.mbM*1.2,Do/2+s.mbM*2.2,'var(--dark)');
 if(kind==='ft'){const y=cy+Do/2*k;m=[Lt*.05,Lt*.95-Math.min(s.footL,Lt*.3)].map(x=>`<rect x="${X(x)}" y="${y}" width="${Math.min(s.footL,Lt*.3)*k}" height="${25*k}" fill="var(--steel)"/>`).join('')+`<path d="M${X(-20)} ${y+25*k}H${X(Lt+20)}" stroke-width="2"/>`}
 if(kind==='bo'){const ex=s.mbM*2.2;m=(s.mount!=='MX2'?B(Lt+hT,ex,Do/2-s.mbM*1.1,Do/2-s.mbM*.1,'var(--dark)'):'')+(s.mount==='MX2'||s.mount==='MX1'?B(-s.capT-ex,ex,Do/2-s.mbM*1.1,Do/2-s.mbM*.1,'var(--dark)'):'')}
 o+=G2('mount',m);
 // moving parts
 const units=tan?[0,Lc]:[0];let tip=0,mv='';
 if(g.tel){let ext=0;o+=B(0,Lt,0,D/2,press,red);g.st.forEach((q,i)=>{ext+=Math.min(1,Math.max(0,f*n-i))*Sd;const x=4+ext+i*3,Ls=Lt+hT+6+i*6-x+ext-ext+(Sd+s.pB*0);const L1=Lt+hT+8+i*8-4-i*3;if(q.id){mv+=B(x,L1,q.id/2,q.od/2,'var(--steel2)')+B(x,L1,0,q.id/2,press,red)}else{tip=Lt+hT+x0+ext;mv+=B(x,tip-x,0,q.od/2,'url(#rod)')}})}
 else units.forEach((u,i)=>{const x=u+f*Sd;if(s.type==='plunger')o+=B(u,Lt,0,D/2,press,red);else{o+=B(u,f*Sd,0,D/2,press,red)+B(x+s.pB,u+Lc-x-s.pB,0,D/2,'var(--ret)',`fill-opacity="${s.type==='sa'?.18:.6}" stroke="none"`)}
  if(s.type==='sa'){let z='';const a=x+s.pB,b=u+Lc-s.gL,m2=(D+g.d)/4,h=(D-g.d)/4*.8;for(const sg of[-1,1]){z+=`M${X(a)} ${cy+sg*m2*k}`;for(let j=1;j<=12;j++)z+=`L${X(a+(b-a)*j/12)} ${cy+(sg*m2+(j%2?h:-h))*k}`}o+=`<path d="${z}" fill="none" stroke="var(--ink)"/>`}
  const end=i===units.length-1?Lt+hT+x0+f*Sd:Lc+f*Sd;tip=Math.max(tip,end);mv+=G2('rod',B(thr?x-Sd-x0-s.capT:x+(s.type==='plunger'?0:s.pB*.5),end-(thr?x-Sd-x0-s.capT:x+(s.type==='plunger'?0:s.pB*.5)),0,g.d/2,'url(#rod)')+(g.di?`<path d="M${X(x+s.pB)} ${cy-g.di/2*k}H${X(end)}M${X(x+s.pB)} ${cy+g.di/2*k}H${X(end)}" stroke-dasharray="6 4" fill="none"/>`:''));
  if(s.type!=='plunger')mv+=G2('piston',(s.pa!=='weld'&&!thr?B(x,s.pB*.5,0,s.ptM/2,'var(--steel2)'):'')+B(x,s.pB,g.d/2,D/2-.5,'var(--steel2)')+B(x+s.pB*.35,s.pB*.3,D/2-D*.05,D/2,'var(--ink)')+(s.pa==='nut'&&!thr?B(x-s.ptL*.6,s.ptL*.6,0,s.ptM*.8,'var(--dark)'):''))});
 if(g.tel)mv=G2('rod',mv);
 // rod end
 let re='';const T=tip;if(g.re[1]==='pin'){re=eye(T,s.rpO,s.rpD,1,/fork/.test(s.re),s.re==='sph')}if(s.re==='male')re=B(T-s.rtL,s.rtL,0,s.rtM/2,'var(--steel2)')+Array.from({length:7},(_,i)=>`<path d="M${X(T-s.rtL*(i+1)/8)} ${cy-s.rtM/2*k}v${s.rtM*k}" stroke-width=".7"/>`).join('');
 if(s.re==='male')mv+=`<rect x="${X(T-s.rtL)}" y="${cy-g.d/2*k-1}" width="${s.rtL*k+2}" height="${g.d*k+2}" fill="var(--sheet)"/>`;
 if(s.re==='female')re=`<path d="M${X(T)} ${cy-s.rtM/2*k}H${X(T-s.rtL)}V${cy+s.rtM/2*k}H${X(T)}" stroke-dasharray="5 3" fill="none"/>`;
 if(s.re==='wflange')re=B(T,s.rfT,0,g.d/2+s.rbM*2.8,'var(--steel)');if(wm(s))re+=tri(g.re[1]==='pin'?T-s.rpO*.55:T,g.d/2,-1);
 // fixed parts
 const cap=thr?B(-s.capT,s.capT,g.d/2,Do/2,hat):B(-s.capT,s.capT,0,Do/2,hat),wd=s.build!=='tie'&&s.build!=='screw2'?tri(0,Do/2,1):'';
 const port=(x,c)=>`<rect x="${X(x)-s.port*k/2}" y="${cy-(Do/2+10)*k}" width="${s.port*k}" height="${(s.t+10)*k}" fill="${c}"/>`;
 let ports='';units.forEach(u=>{ports+=port(u+s.port*.9,'var(--press)');if(dub(s))ports+=port(u+Lc-s.gL-s.port*.8,'var(--ret)')});
 let gl=B(Lt-s.gL,s.gL+hT,g.tel?g.st[0].od/2:g.d/2,D/2,'var(--steel2)');if(tan)gl+=B(Lc-s.gL,s.gL,g.d/2,D/2,'var(--steel2)');
 if(hd)gl+=B(Lt,hT,D/2,flO/2,hat)+(s.build!=='tie'?B(Lt-hT,hT,Do/2,flO/2,hat)+B(Lt-hT-s.hbM*.6,2*hT+s.hbM*1.2,Do/2+s.hbM*.5,Do/2+s.hbM*1.5,'var(--dark)'):'');
 if(s.build==='mill')gl+=B(-s.capT,hT,Do/2,flO/2,hat);if(s.build==='tie')gl+=B(-s.capT-s.trM*.8,Lt+s.capT+hT+s.trM*1.6,Do/2+2,Do/2+2+s.trM,'var(--dark)')+B(-s.capT,s.capT,Do/2,flO/2,hat);
 if(s.build==='ring')gl+=B(Lt+hT-s.rrW-2,s.rrW,D/2-s.rrH,D/2+s.rrH,'var(--ink)');if(s.build.startsWith('screw'))gl+=Array.from({length:7},(_,i)=>B(Lt-s.gtL*i/7,.4,D/2,D/2+3,'var(--ink)')).join('');
 {const o1=g.or,o2=g.wr,dr=(q,x)=>B(x,Math.max(q.S,3/k),Math.min(q.Gd/2,D/2-3/k),D/2,'var(--ink)');gl+=dr(o1,Lt-s.gL*.82)+(hd?B(Lt+hT*.3,Math.max(o2.S,3/k),D/2+hT*.1,D/2+hT*.1+Math.max(o2.S*.8,3/k),'var(--ink)'):dr(o2,Lt+hT-Math.max(o2.S,3/k)*1.3))}
 o+=mv+G2('rodend',re)+G2('tube',B(0,Lt+(hd?0:hT),D/2,Do/2,hat)+ports)+G2('cap',cap+wd)+G2('gland',gl);
 // dimensions
 const dim=(a,b,y,t,g3)=>`<g data-g="${g3}" stroke="var(--soft)" stroke-width="1"><path d="M${a} ${y-5}v10M${b} ${y-5}v10M${a} ${y}H${b}" fill="none"/><text x="${Math.min((a+b)/2,W-90)}" y="${y-5}" text-anchor="middle" stroke="none">${t}</text></g>`;
 const yb=H-10;o+=dim(X(tip-(g.tel?f*n:f)*Sd),X(tip-(g.tel?f*n:f)*Sd+(g.tel?n:1)*Sd),yb,`Stroke ${s.stroke}${short?' (drawn shorter)':''}`,'duty');
 o+=`<text x="${12}" y="20">Bore Ø${s.D}, wall ${s.t}, ${g.tel?`last stage Ø${nf(g.d)}`:`rod Ø${s.d}`}</text><text x="${W-12}" y="20" text-anchor="end">Open length ${nf(g.open,4)} mm</text>`;
 sv.innerHTML=o}
const LABEL2={tube:'Barrel',cap:'End cap',piston:'Piston',rod:'Rod',rodend:'Rod end',gland:'Gland',mount:'Mounting'};
// ---------- events ----------
document.addEventListener('click',e=>{const b=e.target.closest('button,[data-g]');if(!b)return;const q=b.dataset,s=cur();
 if(q.k)change(()=>{s[q.k]=q.v;if(q.k==='re')s.guide=RODENDS[q.v][1];if(q.k==='type'&&q.v==='through'&&MOUNTS[s.mount][2]==='rear')s.mount='MT4';if(q.k==='type'&&q.v==='plunger'&&s.D<s.d+4)s.D=up('D',s.d*1.05);if(/^MX[123]$/.test(s.mount))s.build='tie';msg=''});
 else if(q.st)change(()=>{const L=CAND[q.st],v=s[q.st];const x=q.dir>0?L.find(z=>z>v):L.findLast(z=>z<v);if(x!==undefined)s[q.st]=x;msg=''},q.st);
 else if(q.fix){e.preventDefault();change(()=>{S.list[S.i]=withSize(s,q.fix,need[q.fix]);msg=''})}
 else if(b.id==='all'){R.C.filter(c=>filt==='All'||c.grp===filt).forEach(c=>q.open==='1'?openC.add(c.id):openC.delete(c.id));results(s);$('all').focus()}
 else if(q.ovx){change(()=>{delete s.ov[q.ovx];if(!Object.keys(s.ov).length)delete s.ov})}
 else if(q.q){filt=q.q;results(s);$('q-'+q.q).focus()}
 else if(q.t){S.i=+q.t;msg='';inSig='';draw()}
 else if(q.g){openG.add(q.g);const d=$('g-'+q.g);if(d){d.open=true;d.scrollIntoView({block:'nearest'});d.querySelector('input,select')?.focus({preventScroll:true})}}
 else({add(){change(()=>{let n=S.list.length+1;while(S.list.some(c=>c.name==='Cylinder '+n))n++;S.list.push(autosize({...DEF,name:'Cylinder '+n}));S.i=S.list.length-1;inSig=''})},
  copy(){change(()=>{S.list.splice(S.i+1,0,{...s,name:(s.name+' copy').slice(0,60)});S.i++;inSig=''})},del(){if(S.list.length>1)change(()=>{S.list.splice(S.i,1);S.i=Math.max(0,S.i-1);inSig=''})},
  auto(){change(()=>{const n=autosize(s),c=Object.keys(n).filter(k=>n[k]!==s[k]).length;S.list[S.i]=n;const r=compute(n);msg=r.bad||r.C.some(x=>x.u>1)?'Auto-size could not solve everything. Raise the pressure, shorten the stroke or change a material.':c?`Auto-size changed ${c} ${c===1?'value':'values'}.`:'Every size is already the smallest that passes.'})},
  undo(){if(undo.length){redo.push(JSON.stringify(S));load(JSON.parse(undo.pop()));inSig='';msg='';lastKey='';draw()}},redo(){if(redo.length){undo.push(JSON.stringify(S));load(JSON.parse(redo.pop()));inSig='';msg='';lastKey='';draw()}},
  save(){saveFile('hydraulic-cylinders.json',JSON.stringify(S,null,1),'application/json')},open(){$('file').click()},report(){report()},price(){$('cost').hidden=false;pricing();$('closeCost').focus()},closeCost(){$('cost').hidden=true;$('price').focus()},printCost(){window.print()},csv(){csv()},ovAll(){change(()=>{delete s.ov})},rAll(){change(()=>{S.rates={}})},closeRep(){$('rep').hidden=true;$('report').focus()},printRep(){window.print()},
  dlRep(){saveFile('hydraulic-cylinder-report.html','<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Cylinder report</title><style>body{font:14px/1.4 Arial,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%;margin:6px 0 18px}td,th{text-align:left;padding:4px 8px 4px 0;border-bottom:1px solid #ccc;vertical-align:top}.sheet{break-inside:avoid}'+repCss()+'</style>'+$('repBody').innerHTML+'</html>','text/html')}}[b.id]||(()=>{}))()});
$('insp').addEventListener('input',e=>{const k=e.target.dataset.f,s=cur();if(!k)return;let v=e.target.value;
 if(e.target.type==='number'){if(v===''||!e.target.checkValidity())return;v=+v}else if(typeof DEF[k]==='number')v=+v;change(()=>{s[k]=v;msg=''},k)});
$('insp').addEventListener('focusout',e=>{const k=e.target.dataset?.f;if(k&&e.target.type==='number'&&!e.target.checkValidity()||k&&e.target.value==='')e.target.value=cur()[k]??e.target.value});
$('insp').addEventListener('toggle',e=>{const i=e.target.id?.slice(2);if(i)e.target.open?openG.add(i):openG.delete(i)},true);
$('list').addEventListener('toggle',e=>{const t=e.target,i=t.dataset?.c;if(!i)return;if(t.open){openC.add(i);if(!t.children[1]){const c=R.C.find(c=>c.id===i);if(c)t.insertAdjacentHTML('beforeend',detail(c))}}else openC.delete(i)},true);
$('pos').addEventListener('input',e=>{posn=+e.target.value;drawing()});
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!/INPUT/.test(e.target.tagName)){if(e.key==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}if(e.key==='y'){e.preventDefault();$('redo').click()}}if(e.key==='Escape')$('rep').hidden=$('cost').hidden=true});
$('file').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;let o;try{o=JSON.parse(await f.text())}catch{}const p=JSON.stringify(S);if(load(o)){undo.push(p);inSig='';msg='File opened.'}else msg='That file is not a saved cylinder project.';draw()});
let dl=null;const online=!!window.claude?.use;if(online)window.claude.use('downloads').then(d=>dl=d).catch(()=>{});
async function saveFile(filename,data,type){
 if(online){if(!dl){msg='Saving files is not available in this view.';draw();return}try{await dl.save({filename,data})}catch{msg='The file was not saved.';draw()}return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)}
const repCss=()=>{const c=[...document.styleSheets].find(s=>!s.href).ownerNode.textContent;return':root{--ink:#14171a;--soft:#5a6168;--line:#d5d9dc;--sheet:#fbfbf9;--press:#e0352b;--ret:#2f7fd6;--steel:#b9c0c6;--steel2:#dfe3e6;--dark:#7b858d;--bad:#c4161c;--ok:#1b7a3d}'+c.slice(c.indexOf('/*S*/'),c.indexOf('/*E*/'))};
function report(){const s=cur(),vis=f=>!f[4]||f[4](s),show=f=>{const v=s[f[0]];return typeof f[3]==='string'?MATS.find(m=>m.id===v).n:f[3]?ent(f[3]).find(q=>q[0]===String(v))[1]:v+' '+f[2]};
 $('rep').innerHTML=`<div class="bar2"><button id="closeRep">Close</button><button id="dlRep">Save report</button>${online?'':'<button id="printRep">Print</button>'}</div><div id="repBody"><h2>${esc(s.name)}</h2><p>${TYPES[s.type]}. ${mName(s.mount)}. ${RODENDS[s.re][0]}. ${BUILD[s.build]}. ${new Date().toLocaleDateString()}.</p><h3>Checks</h3>${R.bad?`<p>${R.bad}</p>`:''}<div class="scroll"><table><tr><th>Check</th><th>Value</th><th>Limit</th><th>Safety factor</th><th>Needed</th></tr>${R.C.map(c=>`<tr><td>${c.name}</td><td>${c.val>1e8?'beyond limit':c.tv||nf(c.val)+' '+c.unit}</td><td>${c.tl||nf(c.lim)+' '+c.unit}</td><td>${c.sf>999?'over 999':nf(c.sf)}${c.u>1?' FAILS':''}</td><td>${nf(c.S)}</td></tr>`).join('')}</table></div>${R.W.length?`<h3>Notes</h3><ul>${R.W.map(w=>`<li>${w}</li>`).join('')}</ul>`:''}<h3>Calculations</h3>${R.C.map(c=>`<h4 class="rn">${c.name}</h4>${detail(c)}`).join('')}<h3>Performance and assembly</h3><table>${[...(R.geo.perf||[]),...R.I].map(([a,b,c])=>`<tr><td>${a}</td><td>${b} ${c}</td></tr>`).join('')}</table><h3>Inputs</h3><table>${GR.map(g=>g[2].filter(vis).map(f=>`<tr><td>${g[1]}</td><td>${f[1]}</td><td>${show(f)}</td></tr>`).join('')).join('')}</table></div>`;$('rep').hidden=false;$('closeRep').focus()}
// ---------- pricing page ----------
const eur=x=>x.toLocaleString('en-GB',{style:'currency',currency:'EUR',maximumFractionDigits:x<1000?2:0,minimumFractionDigits:x<1000?2:0}),SRC={shop:'Shop price',near:'From shop prices',est:'Estimate'},r1=x=>+x.toFixed(x<10?2:1);
function pricing(){const s=cur(),el=$('cost'),act=document.activeElement?.id,top=el.scrollTop,sx=el.querySelector('.lines')?.scrollLeft,c=cost(s,S.rates);
 const head=`<div class="bar2"><button id="closeCost">Close</button>${c.bad?'':`<button id="csv">Save for Excel</button>${online?'':'<button id="printCost">Print</button>'}`}</div><h2>Price estimate: ${esc(s.name)||'Unnamed'}</h2>`;
 if(c.bad){el.innerHTML=head+`<p>${c.bad}</p>`;return}
 const inp=(id,v,own,attr,lab)=>`<input id="${id}" type="number" min="0" step="any" value="${v}" class="${own?'own':''}" aria-label="${lab}" ${attr}>`,ow=s.ov||{},qs=[...new Set([1,5,10,25,50,100,s.qty])].sort((a,b)=>a-b),max=Math.max(...Object.values(c.cat)),nOwn=c.L.filter(l=>l.own).length;
 let last='';const rows=c.L.map((l,i)=>{const o=ow[l.id]||{},h=l.part!==last?`<tr class="pt"><td colspan="5">${l.part}</td><td class="n">${eur(c.L.filter(x=>x.part===l.part).reduce((q,x)=>q+x.eur,0))}</td></tr>`:'';last=l.part;const k=esc(l.id),nm=l.part+', '+l.name;
  return h+`<tr><td>${l.name}<small>${l.basis}</small></td><td>${l.own?`<button class="undo1" data-ovx="${k}">Undo my value</button>`:SRC[l.src]}</td>${l.m!=null?`<td></td><td></td><td class="i">${inp('v-'+i+'e',r1(l.m),l.own,`data-ov="${k}" data-x="e"`,nm+', price in euro')}</td>`:`<td class="i">${inp('v-'+i+'s',r1(l.su),o.s!=null,`data-ov="${k}" data-x="s"`,nm+', setup minutes')}</td><td class="i">${inp('v-'+i+'r',r1(l.ru),o.r!=null,`data-ov="${k}" data-x="r"`,nm+', minutes per cylinder')}</td><td></td>`}<td class="n">${eur(l.eur)}</td></tr>`}).join('');
 el.innerHTML=head+`<p class="note">A budget estimate without VAT and transport. Mating pins, valves and hoses are not included.</p><div class="big"><div>Price per cylinder<b>${eur(c.price)}</b></div><div>Your cost<b>${eur(c.cost)}</b></div><div>Margin<b>${eur(c.margin)}</b></div><div>Whole order<b>${eur(c.price*c.n)}</b></div><label for="c-qty">Order size<input id="c-qty" type="number" min="1" max="100000" step="1" value="${s.qty}"></label></div>
 <div class="cg"><div><h3>Where the cost goes</h3>${Object.entries(c.cat).filter(q=>q[1]>0).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="sh"><span>${k}</span><i style="width:${v/max*100}%"></i><b>${eur(v)}, ${Math.round(v/c.cost*100)}%</b></div>`).join('')}
 <h3>Price by order size</h3><div class="scroll"><table><tr><th>Cylinders</th><th class="n">Cost each</th><th class="n">Price each</th><th class="n">Whole order</th></tr>${qs.map(n=>{const x=cost(s,S.rates,n);return`<tr${n===s.qty?' class="cur"':''}><td>${n}</td><td class="n">${eur(x.cost)}</td><td class="n">${eur(x.price)}</td><td class="n">${eur(x.price*n)}</td></tr>`}).join('')}</table></div>
 <h3>Every part and step</h3><p class="note">Type your own price or minutes in any box. Your values stay the same when you change the cylinder.${nOwn?` <button id="ovAll" class="undo1">Undo all ${nOwn} of my values</button>`:''}</p><div class="scroll lines"><table><tr><th>Item</th><th>Based on</th><th>Setup, min per order</th><th>Minutes each</th><th>Price each, €</th><th class="n">Per cylinder</th></tr>${rows}</table></div></div>
 <aside><h3>Rates</h3><p class="note">Used for all your cylinders. The range below a rate is what was found online in December 2026. A rate without a range is an estimate, so put in your own.${Object.keys(S.rates).length?' <button id="rAll" class="undo1">Back to the first rates</button>':''}</p>${RATES.map(([t,rs])=>`<h3>${t}</h3>${rs.map(([k,l,u,d,f])=>`<label for="r-${k}"><span>${l}, ${u}${f?`<small>Found: ${f}</small>`:''}</span>${inp('r-'+k,S.rates[k]??d,S.rates[k]!=null,`max="10000" data-rate="${k}"`,l)}</label>`).join('')}`).join('')}
 <h3>Where the prices come from</h3><p class="note">Tube, rod and eyes: <a href="https://www.hydraulikdichtungen24.de/kolbenstangen-und-rohre/zylinderrohre_1" target="_blank" rel="noopener">hydraulikdichtungen24.de</a>. Seal kits: <a href="https://partao.com/unbranded-gkg0080050-363-seal-kit-for-80-50.html" target="_blank" rel="noopener">partao.com</a>. Bar: <a href="https://stahlshop.de/Rundstahl_S355_J2_45_mm" target="_blank" rel="noopener">stahlshop.de</a>, <a href="https://www.getyoursteel.de/stahl/42crmos4" target="_blank" rel="noopener">getyoursteel.de</a>. Hourly rates: <a href="https://www.clean-invoice.com/kostenindex" target="_blank" rel="noopener">clean-invoice.com</a>, <a href="https://www.makerverse.com/resources/cnc-manufacturing-costs-calculation/" target="_blank" rel="noopener">makerverse.com</a>. These are net shop prices for small quantities. Machine minutes are estimated from the size of each part.</p></aside></div>`;
 el.scrollTop=top;const li=el.querySelector('.lines');if(sx)li.scrollLeft=sx;if(act)$(act)?.focus({preventScroll:true})}
$('cost').addEventListener('change',e=>{const t=e.target,q=t.dataset,s=cur();if(t.type!=='number')return;if(t.value===''||!t.checkValidity()){pricing();return}const v=+t.value;
 change(()=>{if(t.id==='c-qty')s.qty=v;else if(q.rate){if(v===RDEF[q.rate])delete S.rates[q.rate];else S.rates[q.rate]=v}else if(q.ov){s.ov={...s.ov,[q.ov]:{...s.ov?.[q.ov],[q.x]:v}}}})});
function csv(){const s=cur(),c=cost(s,S.rates),dec=(1.5).toLocaleString(navigator.language)[1],n=x=>x==null?'':x.toFixed(2).replace('.',dec),t=x=>{x=String(x);if(/^[=+\-@]/.test(x))x="'"+x;return'"'+x.replace(/"/g,'""')+'"'},row=a=>a.join(dec===','?';':',');
 const o=[row([t('Cylinder'),t(s.name)]),row([t('Order size'),c.n]),'',row(['Part','Item','Details','Category','Based on','Setup min per order','Minutes each','Price each EUR','Per cylinder EUR'].map(t)),...c.L.map(l=>row([t(l.part),t(l.name),t(l.basis),t(l.cat),t(l.own?'Own value':SRC[l.src]),n(l.su),n(l.ru),n(l.m),n(l.eur)])),'',...['Scrap and rework','Purchasing and stock'].map(k=>row([t(k),'','','','','','','',n(c.cat[k])])),...[['Cost per cylinder',c.cost],['Margin',c.margin],['Price per cylinder',c.price],['Whole order',c.price*c.n]].map(([k,v])=>row([t(k),'','','','','','','',n(v)]))];
 saveFile('cylinder-price.csv','\ufeff'+o.join('\r\n'),'text/csv')}
const ro=new ResizeObserver(drawing);ro.observe($('dwg'));
const start=d=>{let o=d;if(!o)try{o=JSON.parse(localStorage.getItem(KEY))}catch{}load(o);inSig='';draw()};
const hot=window.claude?.hot;hot?.snapshot?.(()=>S);start(hot?.data);hot?.ready?.(d=>{if(d?.list)start(d)});
}
