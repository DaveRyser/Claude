// Misst die Physik aller Bewegungen: rutschende Füsse, Fallbeschleunigung in der Luft, Ruckler, Teile im Boden, Gleichgewicht
import {readFileSync,readdirSync} from 'node:fs';import {registerHooks} from 'node:module';
// three.js liegt gekürzt neben der App
registerHooks({resolve:(n,k,w)=>/drei\.js$/.test(n)?{url:new URL('../../3d/drei.js',import.meta.url).href,shortCircuit:true}:w(n,k)});
const {bereit,masse,V}=await import('./haltung.js'),{bereite,haltungBei}=await import('./szene.js');

const G=Object.fromEntries(['mann','frau'].map(w=>[w,JSON.parse(readFileSync(import.meta.dirname+'/../../3d/koerper-'+w+'.json')).form]));for(const w of['mann','frau'])bereit(w,G[w]);
const HIER=import.meta.dirname+'/',APP=HIER,U=JSON.parse(readFileSync(APP+'uebungen.json')),brauch=new Set(U.flatMap(x=>Array.isArray(x.fi)?x.fi.map(f=>f[0]):[x.fi]));
const C={};for(const f of readdirSync(HIER+'clips'))if(/^(gym|athletik|football)\d\.js$/.test(f)){const M=await import('./clips/'+f);for(const k of Object.keys(M.CLIPS))if(brauch.has(k))C[k]=Object.assign(M.CLIPS[k],{datei:f});}
export {C,V,masse,haltungBei,bereite};
const TEILE=[['schenkel.X','wade.X',.1,.433],['wade.X','fuss.X',.0465,.433],['fuss.X','zehen.X',.0145,.5],['oberarm.X','unterarm.X',.028,.436],['unterarm.X','hand.X',.016,.43],['hand.X','griff.X',.006,.5]];
export function schwer(o,last=[]){const s=new V(),add=(p,m)=>{s.addScaledVector(p,m);M+=m;};let M=0;for(const [a,b,m,u] of TEILE)for(const q of'LR'){const A=o[a.replace('X',q)],B=o[b.replace('X',q)];add(A.clone().lerp(B,u),m);}
 const h=o['schenkel.L'].clone().add(o['schenkel.R']).multiplyScalar(.5),sch=o['oberarm.L'].clone().add(o['oberarm.R']).multiplyScalar(.5);add(h.clone().lerp(sch,.5),.497);add(o.kopf.clone().lerp(o.hals,-.5),.081);for(const [p,m] of last)add(p,m/75);return s.divideScalar(M);}
const KG={langhantel:80,trapbar:90,kurzhantel:14,kettlebell:18,stange:0,szstange:25};
export const last=(c,o)=>(c.ding||[]).flatMap(([n,x={}])=>x.an&&KG[n]?x.an==='LR'?[[o['stab.L'].clone().lerp(o['stab.R'],.5),KG[n]]]:[[o['stab.'+x.an],KG[n]]]:[]);
// Aufruf: node 3d/messen.mjs
if(process.argv[1]?.endsWith('messen.mjs')){const R=[];for(const [n,c0] of Object.entries(C)){const c=bereite(c0,n),l=c.leute[0],T=c.T,N=Math.round(T/.02),H=[];for(let i=0;i<=N;i++)H.push(haltungBei(l,i*T/N));const dt=T/N,b=c.laufband||0,f=masse[l.wer].f;
 const P=H.map(h=>schwer(h.ort,last(c,h.ort)));
 // Füsse
 const y0=masse[l.wer].J['zehen.L'].y;let rutsch=0,luft=[],an=null;const boden=H.map(h=>Math.min(h.ort['zehen.L'].y,h.ort['zehen.R'].y)-y0);
 const oben=H.map(h=>(h.k.fl[4]||0)>.012&&(h.k.fr[4]||0)>.012);
 for(let i=1;i<=N;i++)for(const q of'LR'){const a=H[i-1].ort['zehen.'+q],e=H[i].ort['zehen.'+q],k=q==='L'?'fl':'fr';if(H[i].ort['zehen.'+q].y-y0<.004&&H[i-1].ort['zehen.'+q].y-y0<.004){const v=Math.hypot(e.x-a.x+(c.quer?b*dt:0),e.z-a.z+(c.quer?0:b*dt))/dt;if(v>.25)rutsch+=v*dt;}}
 for(let i=0;i<=N;i++){if(oben[i]&&an==null)an=i;if((!oben[i]||i===N)&&an!=null){if(i-an>3){const d=(i-an)*dt;let g=[];for(let j=an+2;j<i-2;j++)g.push((P[j+1].y-2*P[j].y+P[j-1].y)/dt/dt);luft.push([+(an*dt).toFixed(2),+d.toFixed(2),'g '+(g.reduce((a,b)=>a+b,0)/g.length).toFixed(1),'h '+(Math.max(...P.slice(an,i+1).map(p=>p.y))-P[an].y).toFixed(2)]);}an=null;}}
 let am=0,wo=0,stoss=0;for(const p of['becken','kopf','griff.L','griff.R','wade.L','wade.R'])for(let i=2;i<N-2;i++){const a=H[i+1].ort[p].clone().add(H[i-1].ort[p]).addScaledVector(H[i].ort[p],-2).length()/dt/dt;if(a>am){am=a;wo=p+'@'+(i*dt).toFixed(2);}}
 let tief=0;H.forEach(h=>{for(const k of['wade.L','wade.R','unterarm.L','unterarm.R','griff.L','griff.R','kopf'])tief=Math.max(tief,.028-h.ort[k].y);});
 // Gleichgewicht, nur wer steht: Abstand des Schwerpunkts vor oder hinter den Füssen
 let aus=0,wann=0;for(let i=1;i<N;i++){const h=H[i],F=['L','R'].filter(q=>(h.k[q==='L'?'fl':'fr'][4]||0)<.01);if(!F.length||h.ort.becken.y<.45*f)continue;const p=P[i].clone(),a=P[i+1].clone().add(P[i-1]).addScaledVector(P[i],-2).divideScalar(dt*dt);p.addScaledVector(a,-P[i].y/9.81);const pts=F.flatMap(q=>{const z=h.ort['zehen.'+q],k=h.ort['fuss.'+q],d=z.clone().sub(k).setY(0).normalize();return[z.clone().addScaledVector(d,.07),k.clone().addScaledVector(d,-.06)];});const zs=pts.map(q=>q.z),xs=pts.map(q=>q.x),d=Math.max(p.z-Math.max(...zs),Math.min(...zs)-p.z,p.x-Math.max(...xs)-.04,Math.min(...xs)-.04-p.x);if(d>aus){aus=d;wann=i*dt;}}
 R.push({n,datei:c0.datei,rutsch,luft,am,wo,aus,wann,rund:!!c.rund,tief});}
 console.log('RUTSCHEN');R.filter(r=>r.rutsch>.03).sort((a,b)=>b.rutsch-a.rutsch).forEach(r=>console.log(r.n,r.datei,r.rutsch.toFixed(2)+' m'));
 console.log('LUFT');R.filter(r=>r.luft.length).forEach(r=>console.log(r.n,JSON.stringify(r.luft)));
 console.log('STOSS');R.sort((a,b)=>b.am-a.am).slice(0,30).forEach(r=>console.log(r.n,r.am.toFixed(0),r.wo));
 console.log('IM BODEN');R.filter(r=>r.tief>.005).forEach(r=>console.log(r.n,(r.tief*100).toFixed(1)));
 console.log('GLEICHGEWICHT');R.filter(r=>r.aus>.03).sort((a,b)=>b.aus-a.aus).forEach(r=>console.log(r.n,(r.aus*100).toFixed(0)+' cm',r.wann.toFixed(2)));console.log(R.length);}
