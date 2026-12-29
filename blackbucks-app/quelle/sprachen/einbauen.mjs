// Drei Sprachen. Im Programm und in den Vorlagen steht alles auf Deutsch, Englisch und Französisch stehen in den Listen daneben (app.txt, lernen.txt, kurs.txt).
// Beim Bauen bekommt jeder Text im Programm, den es in den Listen gibt, ein t(…) darum (teile/sprache.js). Fehlt er dort, bleibt er, wie er ist: deutsch.
// Die Quelle selbst muss dafür niemand anfassen. Nur zwei Zeichen gibt es, direkt vor einem Text:
//  /*de*/        dieser Text bleibt deutsch, zum Beispiel weil ihn die Datenbank so kennt
//  /*@liste*/    gleicher deutscher Text, anderer Sinn: In der Liste steht er als «Dabei@liste»
import fs from 'node:fs';import path from 'node:path';import * as acorn from 'acorn';import {ancestor} from 'acorn-walk';
import {MODULE,ART,STELLE,norm,jederText} from './regeln.mjs';
export {MODULE,ART,STELLE,norm};

const HIER=import.meta.dirname+'/',ORT=/ (aria-label|placeholder|title|alt)="/g;
// Französisch: vor ? ! : ; und innen bei « » steht ein fester Abstand, damit dort keine Zeile umbricht
const FEST=s=>s.replace(/ (?=[?!:;»])/g,'\u00a0').replace(/« /g,'«\u00a0');
// ---- Die Listen: eine Zeile pro Text, «Deutsch ¦¦ Englisch ¦¦ Französisch». Ohne Französisch gilt das Englische. ⏎ ist eine neue Zeile. ----
export function listen(dateien=['app.txt','lernen.txt']){
  const W=new Map();
  for(const f of dateien)fs.readFileSync(HIER+f,'utf8').split('\n').forEach((z,i)=>{
    if(!z.trim()||z.startsWith('#'))return;const t=z.split(' ¦¦ ').map(x=>x.trim().replaceAll('⏎','\n')),wo=`${f}:${i+1}`;
    if(t.length<2||t.length>3||t.some(x=>!x))throw new Error(`${wo}: «Deutsch ¦¦ Englisch ¦¦ Französisch» erwartet: ${z.slice(0,80)}`);
    const k=norm(t[0]),alt=W.get(k),neu={en:t[1],fr:t[2]?FEST(t[2]):t[1],wo};
    if(alt&&f!=='app.txt'){if(alt.en!==neu.en)alt.lernen=neu.en;return;}
    if(alt&&(alt.en!==neu.en||alt.fr!==neu.fr))throw new Error(`${wo}: «${t[0]}» steht schon anders in ${alt.wo}`);
    W.set(k,neu);});
  return W;
}

// ---- Ein Text im Programm: Zeichen und eingesetzte Werte der Reihe nach, dazu die Auszeichnung (<b>, aria-label="…") ----
// Gibt die Stücke zurück, die ein Mensch liest: [{von,bis}] als Nummern der Teile. teile: {s,e,t} Text aus der Quelle oder {s,e,x:true} ein Wert.
function stuecke(teile){
  const aus=[];let da=[],tag=false,attr=false;
  const zu=()=>{if(da.length)aus.push(da);da=[];};
  for(const p of teile){
    if(p.x){if(!tag||attr)da.push(p);continue;}
    let i=0;const t=p.t;
    while(i<t.length){
      if(attr){const j=t.indexOf('"',i);if(j<0){da.push({s:p.s+i,e:p.s+t.length,t:t.slice(i)});break;}if(j>i)da.push({s:p.s+i,e:p.s+j,t:t.slice(i,j)});zu();attr=false;i=j+1;continue;}
      ORT.lastIndex=i;const m=ORT.exec(t),a=m?m.index:-1;
      if(tag){const j=t.indexOf('>',i);if(a>=0&&(j<0||a<j)){attr=true;i=a+m[0].length;continue;}if(j<0)break;tag=false;i=j+1;continue;}
      let j=i;while((j=t.indexOf('<',j))>=0&&!/[a-zA-Z/!]/.test(t[j+1]||'a'))j++; // «<» allein ist kein Tag
      const ende=Math.min(j<0?t.length:j,a<0?t.length:a);
      if(ende>i)da.push({s:p.s+i,e:p.s+ende,t:t.slice(i,ende)});
      if(ende===a&&a>=0&&a!==j){zu();attr=true;i=a+m[0].length;}
      else if(j>=0&&ende===j){zu();tag=true;i=j+1;}
      else i=t.length;
    }
  }
  zu();return aus;
}
const koch=r=>(0,eval)('`'+r.replace(/(?<!\\)`/g,'\\`')+'`'),WORT=/[A-Za-zÄÖÜäöüß]{2,}/;
const schluessel=l=>{let n=0;return l.map(p=>p.x?'%'+ ++n:p.k??(p.k=koch(p.t))).join('');};
const suche=(W,k,ort)=>{const s=norm(k);for(const o of ort)if(W.has(s+'@'+o))return s+'@'+o;return W.has(s)?s:null;};
// das ganze Stück, oder alles daran, was Wörter hat: Vor oder nach dem Text darf ein Wert ohne Leerschlag stehen, zum Beispiel ein Icon
function treffer(W,l,ort){
  const ganz=suche(W,schluessel(l),ort);if(ganz)return [{l,k:ganz}];
  const n=l.length;for(let len=n-1;len>0;len--)for(let i=0;i+len<=n;i++){
    const m=l.slice(i,i+len);if(!m.some(p=>!p.x&&WORT.test(p.t)))continue;const k=suche(W,schluessel(m),ort);if(!k)continue;
    const links=l.slice(0,i),rechts=l.slice(i+len),rest=x=>!x.some(p=>!p.x&&WORT.test(koch(p.t)))?[]:treffer(W,x,ort);
    const a=rest(links),b=rest(rechts);if(a&&b)return [...a,{l:m,k},...b];
  }
  return null;
}
// Hier steht ein Text nicht für Menschen, sondern für das Programm
const FREMD=new Set(['T','rpc','$','$$','byId','RegExp','fetch','Symbol']),PRUEFT=new Set(['includes','startsWith','endsWith','indexOf','split','replace','replaceAll','match','test','getItem','setItem','removeItem','closest','matches','querySelector','querySelectorAll','addEventListener','getAttribute','setAttribute','hasAttribute','has','get','toggle','add','remove']);
const fuerProgramm=(n,eltern)=>{
  const p=eltern.at(-2);if(!p)return false;
  if(/^(Import|Export)/.test(p.type)&&p.source===n)return true;
  if(p.type==='Property'&&p.key===n&&!p.computed)return true;
  if(p.type==='MemberExpression'&&p.property===n)return true;
  if(p.type==='BinaryExpression'&&/^([!=]==?|in|instanceof)$/.test(p.operator))return true;
  if(p.type==='SwitchCase')return true;
  if(p.type==='CallExpression'&&p.arguments.includes(n)){const c=p.callee;if(c.type==='Identifier'&&FREMD.has(c.name))return true;if(c.type==='MemberExpression'&&!c.computed&&PRUEFT.has(c.property.name)&&p.arguments[0]===n)return true;}
  return p.type==='ExpressionStatement';
};
// Aus einem Text wird t(deutsch, englisch, französisch, Werte …), bei «Lernen» l(deutsch, englisch, Werte …). melde bekommt jeden Text, gefunden oder nicht.
export function einbauen(quelle,datei,W,{melde=()=>{},art='app'}={}){
  const ort=[],f=art==='lernen'?'_l':'_t',q=JSON.stringify,rest=k=>{const w=W.get(k);return art==='lernen'?q(w.lernen??w.en):q(w.en)+','+q(w.fr);};
  const ast=acorn.parse(quelle,{ecmaVersion:'latest',sourceType:'module',locations:true}),neu=[];let benutzt=false; // neu: [von, bis, Text]
  const zeichen=n=>/\/\*(de|@\w+)\*\/$/.exec(quelle.slice(Math.max(0,n.start-24),n.start))?.[1];
  const nimm=(n,teile,schreib)=>{
    const z=zeichen(n);if(z==='de')return;const wo=z?[z.slice(1),...ort]:ort;
    for(const l of stuecke(teile)){
      // Leerschläge am Rand bleiben ausserhalb
      const m=l.map(p=>({...p})),a=m[0],b=m.at(-1);if(!a.x){const r=/^(\s|\\n)*/.exec(a.t)[0].length;a.s+=r;a.t=a.t.slice(r);}if(!b.x){const r=/(\s|\\n)*$/.exec(b.t)[0].length;b.e-=r;b.t=b.t.slice(0,b.t.length-r);}
      const x=m.filter(p=>p.x||p.t);if(!x.some(p=>!p.x&&WORT.test(koch(p.t))))continue;
      const t=treffer(W,x,wo),text=schluessel(x);melde({datei,zeile:n.loc.start.line,text,k:t?.map(y=>y.k),n});
      if(t)for(const y of t){benutzt=true;schreib(y);}
    }
  };
  ancestor(ast,{
    Literal(n,_,eltern){
      if(typeof n.value!=='string'||!WORT.test(n.value)||fuerProgramm(n,eltern))return;
      const roh=quelle.slice(n.start+1,n.end-1),z=quelle[n.start],aus=[];
      nimm(n,[{s:n.start+1,e:n.end-1,t:roh}],y=>aus.push([y.l[0].s,y.l.at(-1).e,y]));
      if(!aus.length)return;
      let o='',i=n.start+1;const stueck=(a,b)=>{if(b>a)o+=(o?'+':'')+z+quelle.slice(a,b)+z;};
      for(const [s,e,y] of aus){stueck(i,s);o+=(o?'+':'')+`${f}(${z+quelle.slice(s,e)+z},${rest(y.k)})`;i=e;}
      stueck(i,n.end-1);neu.push([n.start,n.end,aus.length===1&&aus[0][0]===n.start+1&&aus[0][1]===n.end-1?o:`(${o})`]);
    },
    TemplateLiteral(n,_,eltern){
      if(eltern.at(-2)?.type==='TaggedTemplateExpression'||fuerProgramm(n,eltern))return;
      const teile=[];n.quasis.forEach((q,i)=>{if(q.end>q.start)teile.push({s:q.start,e:q.end,t:quelle.slice(q.start,q.end)});const x=n.expressions[i];if(x)teile.push({x:true,s:q.end,e:n.quasis[i+1].start});});
      nimm(n,teile,y=>{
        // aus «Noch ${n} Plätze» wird «${_t("Noch %1 Plätze","%1 spots left","Encore %1 places",(n))}». Die eingesetzten Werte selbst bleiben unberührt, darin kann weiterer Text stehen.
        let erst=true;const kopf='${'+f+'('+q(schluessel(y.l))+','+rest(y.k);
        for(const p of y.l){const v=erst?kopf:'';erst=false;if(p.x){neu.push([p.s,p.s+2,v+',(']);neu.push([p.e-1,p.e,')']);}else neu.push([p.s,p.e,v]);}
        neu.push([y.l.at(-1).e,y.l.at(-1).e,')}']);
      });
    }});
  if(!benutzt)return quelle;
  // von hinten nach vorne einsetzen. Am gleichen Ort zuerst, was später dazukam.
  let o=quelle;for(const [i,[a,b,t]] of neu.map((x,i)=>[i,x]).sort((x,y)=>y[1][0]-x[1][0]||y[1][1]-x[1][1]||y[0]-x[0]))o=o.slice(0,a)+t+o.slice(b);
  return o;
}

// ---- Die Vorlagen: Die App übersetzt sie erst, wenn sie eine braucht. Hier entsteht das Wörterbuch dafür, {Deutsch: [Englisch, Französisch]}. ----
export const texte=h=>{const aus=[],x=h.replace(/<svg[\s\S]*?<\/svg>/g,'');for(const m of x.matchAll(/ (?:aria-label|placeholder|title|alt)="([^"]*)"/g))aus.push(m[1]);for(const m of ('>'+x+'<').matchAll(/>([^<]*)</g))aus.push(m[1]);return aus.map(norm).filter(s=>WORT.test(s.replace(/%%\w+%%|&[a-z#0-9]+;/g,' ')));};
export function woerterbuch(tpl,W,melde=()=>{}){
  const o={};
  for(const [id,h] of Object.entries(tpl)){const a=ART(id);if(!a)continue;
    for(const s of texte(h)){
      const alle=[...STELLE(id).map(x=>s+'@'+x),s].filter(x=>W.has(x)),k=alle[0];
      if(k)for(const x of alle){const w=W.get(x);o[x]=[w.en,w.fr,...w.lernen?[w.lernen]:[]];}
      // Die Zeilen zum Ordnen der Reiter: aus «%1 nach oben» und «Kalender» wird «Kalender nach oben»
      else if(/^rl-/.test(id)){const m=/^(\S+) (nach oben|nach unten|zeigen)$/.exec(s),a=m&&W.get(m[1]),b=m&&W.get('%1 '+m[2]);if(a&&b){o[s]=[b.en.replace('%1',a.en),b.fr.replace('%1',a.fr)];melde({id,text:s,k:s});continue;}}
      melde({id,text:s,k});}}
  return o;
}
// ---- Der Grundkurs: für jeden Text darin der englische, der Reihe nach, oder 0. Die App setzt sie beim Öffnen ein (teile/sprache.js). ----
export function kurs(daten){
  const E=new Map(fs.readFileSync(HIER+'kurs.txt','utf8').split('\n').filter(z=>z.trim()&&!z.startsWith('#')).map((z,i)=>{const t=z.split(' ¦¦ ');if(t.length!==2)throw new Error('kurs.txt: '+z.slice(0,80));return t.map(x=>x.trim().replaceAll('⏎','\n'));})),aus=[],fehlt=new Set(),da=new Set();
  jederText(daten,s=>{const e=E.get(s.trim());aus.push(e??0);if(e!=null)da.add(s.trim());else if(/[a-zäöü]{3,} |[A-ZÄÖÜ][a-zäöü]{2,}/.test(s))fehlt.add(s);});
  return {aus,fehlt:[...fehlt],alt:[...E.keys()].filter(k=>!da.has(k))};
}
