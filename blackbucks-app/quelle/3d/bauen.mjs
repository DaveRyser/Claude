// Baut, was neben der App im Ordner 3d/ liegt und erst beim Öffnen von «Meine Position» und «Allein trainieren» geladen wird:
//  uebungen-de.json, uebungen-en.json: die Übungen (uebungen.json, mehr.json, englisch.txt)
//  film.js: die Menschen und ihre Bewegungen, nur die, die eine Übung braucht
// Die übrigen Dateien in ../3d ändern sich nie von selbst: drei.js (three.js, MIT, gekürzt mit drei-quelle.js), koerper-*.json (die zwei Körper, aus dem offenen Modell von MakeHuman, CC0) und bilder/ (ein ruhendes Bild pro Bewegung).
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {build} from 'esbuild';
const HIER=import.meta.dirname+'/',CLIPS=['football1','football2','football3','football4','football5','football6','gym1','gym2','gym3','gym4','gym5','gym6','athletik1','athletik2','athletik3'];
export const filme=x=>Array.isArray(x.fi)?x.fi.map(f=>f[0]):[x.fi];
export const uebungen=()=>({U:JSON.parse(fs.readFileSync(HIER+'uebungen.json')),M:JSON.parse(fs.readFileSync(HIER+'mehr.json'))});
export const englisch=()=>new Map(fs.readFileSync(HIER+'englisch.txt','utf8').split('\n').filter(z=>z.trim()&&!z.startsWith('#')).map(z=>{const t=z.split(' ¦¦ ');if(t.length!==2||t.some(x=>!x.trim()))throw new Error('3d/englisch.txt: '+z.slice(0,80));return t;}));

// Alles, was ein Mensch liest, geht durch f. Was für das Programm da steht (id, Bewegung, Wege auf dem Feld), bleibt.
export function texte({U,M},f){
  const l=a=>a.map(f);
  const feld=b=>({...b,...b.sp&&{sp:b.sp.map(p=>p.n.length>3?{...p,id:p.id||p.n,n:f(p.n)}:p)},...b.ruf&&{ruf:b.ruf.map(r=>({...r,text:f(r.text)}))},...b.raum&&{raum:b.raum.map(r=>r.map((x,i)=>i===4&&x?f(x):x))},...b.m&&{m:b.m.map(r=>r.map((x,i)=>i===4&&x?f(x):x))},...b.ding&&{ding:b.ding.map(d=>d[0]==='text'?d.map((x,i)=>i===3?f(x):x):d)}});
  const eine=x=>{const o={...x,s:l(x.s)};for(const k of ['n','k','a','l','h','f'])if(x[k])o[k]=f(x[k]);
    if(x.mat)o.mat=l(x.mat);if(x.mo)o.mo=Object.fromEntries(Object.entries(x.mo).map(([k,v])=>[k,f(v)]));if(x.af)o.af=x.af.map(([w,t,...r])=>[w,f(t),...r]);
    if(Array.isArray(x.fi))o.fi=x.fi.map(([w,t,...r])=>[w,f(t),...r]);if(x.ath)o.ath={...x.ath,d:l(x.ath.d)};if(x.b)o.b=feld(x.b);return o;};
  const tab=(o,g)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,g(v)]));
  return {U:U.map(eine),M:{PFADE:tab(M.PFADE,p=>({...p,n:f(p.n),fehler:f(p.fehler),so:p.so.map(l)})),
    ALLEIN:M.ALLEIN.map(a=>({...a,n:f(a.n),k:f(a.k),plan:[f(a.plan[0]),a.plan[1]],teile:a.teile.map(([n,t])=>[n&&f(n),t])})),
    LEHRE:tab(M.LEHRE,f),TECHNIK:tab(M.TECHNIK,f),TAKT:tab(M.TAKT,f),PHASEN:tab(M.PHASEN,v=>v.map(([t,s])=>[t,f(s)]))}};
}
// Der Schlüssel, unter dem das Video einer Übung in der Datenbank steht (teile/kursmedien.js): «technik-x» und die Buchstaben der Übung
export const punkt=id=>'technik-x'+id.replace(/[^a-z]/g,'');

export async function bau3d(out){
  const daten=uebungen(),{U,M}=daten,E=englisch(),V=new Map(U.map(x=>[x.id,x])),brauch=new Set(U.flatMap(filme)),fehlt=new Set();
  // ---- Stimmt alles? ----
  const pruef=(gut,was)=>{if(!gut)throw new Error('3d/: '+was);};
  for(const id of [...Object.values(M.PFADE).flatMap(p=>[...p.acht,p.bild]),...M.ALLEIN.flatMap(a=>[a.bild,...a.plan[1],...a.teile.flatMap(t=>t[1])])])pruef(V.has(id),`Die Übung ${id} fehlt`);
  pruef(new Set(U.map(x=>punkt(x.id))).size===U.length&&U.every(x=>/^technik-[a-z]{2,20}$/.test(punkt(x.id))),'Zwei Übungen haben den gleichen Schlüssel für das Video, oder er ist zu lang');
  const de=texte(daten,t=>t),en=texte(daten,t=>{const e=E.get(t);if(e)return e;if(/[A-Za-zÄÖÜäöü]{4,}/.test(t))fehlt.add(t);return t;});
  pruef(!fehlt.size,'In englisch.txt fehlt: '+[...fehlt].join(' | '));
  // ---- Bewegungen: Jede wird erst gerechnet, wenn jemand sie ansieht. Aus «name: {…}» wird «get name(){return {…};}» ----
  const da=new Set(),teile=CLIPS.map(f=>{
    const x=fs.readFileSync(`${HIER}clips/${f}.js`,'utf8'),i=x.indexOf('export const CLIPS = {'),vor=x.slice(0,i).replace(/^import .*hilfe\.js';\n/m,''),rumpf=x.slice(i+'export const CLIPS = {'.length,x.lastIndexOf('};')),st=[...rumpf.matchAll(/^  ('[\w-]+'|[\w]+): /gm)];let aus='';
    st.forEach((m,k)=>{const n=m[1].replace(/'/g,'');if(!brauch.has(n))return;pruef(!da.has(n),'doppelt: '+n);da.add(n);
      const b=k+1<st.length?st[k+1].index:rumpf.length;let w=rumpf.slice(m.index+m[0].length,b).replace(/\n  \/\/[^\n]*(?=\n|$)/g,'').trim();if(w.endsWith(','))w=w.slice(0,-1);
      aus+=`  get ${m[1]}(){return ${/^gym[123]$/.test(f)?`Object.assign(${w},{halle:1})`:w};},\n`;});
    return `const ${f}=(()=>{${vor}\nreturn {\n${aus}};})();`;});
  for(const n of brauch){pruef(da.has(n),'Die Bewegung fehlt: '+n);pruef(fs.existsSync(`${HIER}../../3d/bilder/${n}.webp`),'Das ruhende Bild fehlt: '+n);}
  const js=(await build({entryPoints:[HIER+'film.js'],bundle:true,minify:true,write:false,format:'esm',charset:'utf8',target:'safari15',legalComments:'none',plugins:[{name:'3d',setup(b){
    b.onResolve({filter:/^\.\.?\/drei\.js$/},()=>({path:'./drei.js',external:true}));
    b.onResolve({filter:/clips-faul\.js$/},()=>({path:'clips',namespace:'clips'}));
    b.onLoad({filter:/.*/,namespace:'clips'},()=>({resolveDir:HIER,loader:'js',contents:`import {lauf,gang,kreis,lauflang,spiegel,gehen,TUCK,E,H,B,FANG,TIEF,BRUST,OHR,ZWEI,MED} from './clips/hilfe.js';\n${teile.join('\n')}\nexport const CLIPS={};for(const t of [${CLIPS}])Object.defineProperties(CLIPS,Object.getOwnPropertyDescriptors(t));`}));
  }}]})).outputFiles[0].text;
  fs.mkdirSync(out,{recursive:true});const dateien={'film.js':js,'uebungen-de.json':JSON.stringify(de),'uebungen-en.json':JSON.stringify(en)};
  for(const [n,t] of Object.entries(dateien))fs.writeFileSync(path.join(out,n),t);
  // Ein ruhendes Bild, das keine Übung mehr braucht, soll nicht liegen bleiben
  const uebrig=fs.readdirSync(HIER+'../../3d/bilder').filter(f=>!brauch.has(f.replace('.webp','')));pruef(!uebrig.length,'Nicht mehr gebraucht: '+uebrig.join(', '));
  return createHash('sha256').update(Object.values(dateien).join()).digest('hex').slice(0,8);
}
