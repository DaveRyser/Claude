// Reiter «Lernen»: «Meine Position» (deine Aufgabe und acht Übungen) und «Allein trainieren» (Gym, Plyos, Speed, Agilität, Ausdauer, fertige Trainings und ein eigenes).
// Die Übungen stehen nicht in der Datenbank, sondern neben der App in 3d/uebungen-de.json und -en.json (Quelle: quelle/3d/). Geladen werden sie erst hier.
// Das Bild macht teile/bild3d.js. Jedes Bild in 3D lässt sich durch ein eigenes Video ersetzen (ab Schritt 31, teile/kursmedien.js).
// Position, eigenes Training und ein angefangenes Training merkt sich nur dieses Gerät.
import {$,$$,T,byId,esc,fill,S,hush,root,toast,main,back,group,NUR_EN} from './hilfe.js';
import {draw} from '../app.js';
import {paint} from './fotos.js';
import {SP} from './sprache.js';
import {wach} from './feld.js';
import {POSFARBE} from './spielfeld.js';
import {ic} from './zeichen.js';
import {Bild,klein,ablauf,farbig,erster} from './bild3d.js';
import {ladeMedien,videoZu,darfVideo,videoKarte,bindVideos,waehlen,loeschen} from './kursmedien.js';

// ---- Die Übungen ----
let U=[],M=null,V=new Map(),da='',fehler=false;
const u=id=>V.get(id),sprache=()=>SP==='de'?'de':'en';
async function lade(){
  const l=sprache();if(da===l&&M)return true;fehler=false;
  try{const r=await fetch(`3d/uebungen-${l}.json?v=${DREID}`);if(!r.ok)throw 0;const d=await r.json();if(l!==sprache())return lade();
    ({U,M}=d);V=new Map(U.map(x=>[x.id,x]));da=l;const m=st();m.mein=m.mein.filter(id=>V.has(id));if(!M.PFADE[m.pos])m.pos='';farbig(ich);return true;
  }catch(e){fehler=true;return false;}
}
export const punkt=id=>'technik-x'+id.replace(/[^a-z]/g,''); // gleich in quelle/3d/bauen.mjs, dort wird geprüft, dass keine zwei gleich sind

// ---- Was dieses Gerät sich merkt ----
const KEY='bb-lernen',LAUF='bb-uebt';let merk=null,tr=null;
const st=()=>{if(!merk){merk={pos:'',mein:[],teil:{}};try{const a=JSON.parse(localStorage.getItem(KEY)||'{}');if(typeof a.pos==='string')merk.pos=a.pos;if(Array.isArray(a.mein))merk.mein=a.mein.filter(x=>typeof x==='string');}catch(e){}}return merk;};
const sichern=()=>{try{localStorage.setItem(KEY,JSON.stringify({pos:st().pos,mein:st().mein}));}catch(e){}};

// ---- Offene Seiten: ein Stapel. Zurück nimmt die oberste weg, die darunter ist dort, wo man war. ----
// {s: pos, allein, bereich, ueb oder plan, id, y: wie weit unten, kam: was man angetippt hat, folge: bei einer Übung die ganze Liste zum Blättern}
const L=()=>S.le,stapel=()=>L().weg||(L().weg=[]),oben=()=>stapel().at(-1);
const auf=(s,id,kam,mehr)=>{const o=oben();if(o){o.y=scrollY;o.kam=kam;}stapel().push({s,id,...mehr});draw(true);byId('back')?.focus({preventScroll:true});};
function zu(){const w=stapel();w.pop();const o=oben();if(!o)L().s=null;draw(true);if(o){scrollTo(0,o.y||0);byId(o.kam)?.focus({preventScroll:true});}else{scrollTo(0,L().y?.['']||0);byId(L().kam)?.focus({preventScroll:true});}}
// Von der Startseite vom Reiter: eine der zwei Kacheln
export function oeffne(s){Object.assign(L(),{s:'eigen',weg:[]});ladeMedien(true);auf(s);}

// ---- Bausteine ----
// Farbig ist auf dem Feld die eigene Position, wenn die Übung dafür da ist, sonst die von der Übung
const HAUPT={qb:'qb',c:'c',wr:'wr',rb:'rb',db:'cb',lb:'lb',r:'r',fl:'cb'};
const ich=x=>{const p=st().pos,alt={cb:'db',s:'db'}[p]||p,eigen=p&&(M.PFADE[p].acht.includes(x.id)||M.PFADE[p].bild===x.id||x.g===alt||x.p?.includes(alt));return [eigen?p:null,...(HAUPT[x.g]?[HAUPT[x.g]]:[]),...(x.p||[]).map(q=>HAUPT[q]).filter(Boolean)];};
const kreis=(p,g=38)=>{const t=M.PFADE[p].kurz,[f,s]=POSFARBE[p==='wr'?'weak':p];return `<svg class="mo-pkt" width="${g}" height="${g}" viewBox="-19 -19 38 38" aria-hidden="true"><circle r="17" fill="${f}" stroke="#fff" stroke-width="2.5"/><text y="5" text-anchor="middle" font-size="${t.length>1?14:16}" font-weight="850" fill="${s}">${t}</text></svg>`;};
// Das kleine Bild einer Übung: das Feld, sonst das eigene Video, sonst das ruhende Bild. Gibt es ein Video, steht das goldene Zeichen darauf.
const videoBild=v=>`<span class="mo-klein mo-kv" data-foto="${v.bild||''}">${ic('play',18)}</span>`;
const bildchen=x=>{const v=videoZu(punkt(x.id));return !v?klein(x):x.b?`<span class="mo-kv feld">${klein(x)}${ic('play',18)}</span>`:videoBild(v);};
const person=x=>{const v=videoZu(punkt(x.id));return v?videoBild(v):`<span class="mo-klein"><img src="3d/bilder/${erster(x)}.webp" width="320" height="240" alt="" decoding="async"></span>`;}; // für die fünf Kacheln
const pause=z=>z>=90?`${String(z/60).replace('.5','½')} Min.`:`${z} s`,dosis=x=>x.ath?x.ath.d[1]:`${x.m} Minuten`,menge=x=>x.ath?.pz?`${dosis(x)}, Pause ${pause(x.ath.pz).replace(/ /g,'\u00a0')}`:dosis(x),dauer=l=>l.reduce((a,id)=>a+(u(id).ath?u(id).ath.mn[1]:u(id).m),0),anzahl=n=>n===1?'1 Übung':`${n} Übungen`;
const zeile=(id,art='')=>{const x=u(id),dabei=st().mein.includes(id);return `<div class="mo-u"><button type="button" id="mu-${id}" data-moueb="${id}">${bildchen(x)}<span class="x"><b>${esc(x.n)}</b>${art?`<strong>${esc(menge(x))}</strong>`:`<span>${esc(x.k)}</span>`}</span></button>${art==='plus'?`<button type="button" class="mo-plus" id="mp-${id}" data-modazu="${id}" aria-pressed="${dabei}" aria-label="In mein Training: ${esc(x.n)}">${ic(dabei?'ok':'plus',22,3)}</button>`:''}</div>`;};
const liste=(l,art)=>`<div class="mo-l">${l.map(id=>zeile(id,art)).join('')}</div>`;
const kachel=(id,bild,titel,text)=>`<button type="button" class="mo-k" id="${id}" data-mobereich="${id.slice(3)}">${bild}<span class="x"><b>${titel}</b><span>${text}</span></span>${ic('pfeil',24,3)}</button>`;
const laedt=()=>fehler?`<p style="margin:0;line-height:1.5">Die Übungen konnten nicht geladen werden. Prüfe deine Verbindung.</p>${T('mo-nochmals')}`:'<p style="margin:0">Wird geladen …</p>';

// ---- Meine Position ----
const wahl=()=>['Offense','Defense'].map(s=>group(s,`<div class="mo-w">${Object.entries(M.PFADE).filter(([,p])=>p.seite===s).map(([k,p])=>`<button type="button" id="mw-${k}" data-moposi="${k}" aria-pressed="${k===st().pos}">${kreis(k,40)}<b>${p.n}</b></button>`).join('')}</div>`)).join('');
function position(){
  const p=st().pos;if(!p||L().wechseln)return back('Meine Position','Was spielst du? Tippe deine Position an.')+main(NUR_EN+wahl(),24);
  const P=M.PFADE[p],a=P.acht,teil=(n,l)=>`<h3>${n}</h3>${liste(l)}`;
  return back('Meine Position')+main(NUR_EN+`<button type="button" class="mo-ich" id="mo-wechsel">${kreis(p,38)}<b>${P.n}</b><span>ändern</span></button>`
    +group('Deine Aufgabe',`<div id="mo-bild"></div><ol class="mo-so">${P.so.map(([w,blick,tun])=>`<li><h3>${esc(w)}</h3><p>${ic('auge',19,2.5)}<b>${esc(blick)}</b></p><p>${ic('pfeil',19,3)}<span>${esc(tun)}</span></p></li>`).join('')}</ol><div class="mo-box an">${ic('weg',22,2.75)}<div><h3>Häufigster Fehler</h3><p>${esc(P.fehler)}</p></div></div>`)
    +group('Deine Übungen',`<div class="mo-t">${teil('Grundlagen',a.slice(0,3))}${teil('Aus dem Spiel',a.slice(3,6))}${teil('Für Fortgeschrittene',a.slice(6))}</div>`)+hinweis());
}
// Für alle, die Videos hochladen dürfen
const hinweis=()=>darfVideo()?'<p class="fein">Du kannst jedes Bild in 3D durch ein eigenes Video ersetzen: Öffne die Übung und tippe unter dem Bild auf den Button. Diesen Hinweis sehen nur Coaches, Admins und die Verwaltung des Ordners.</p>':'';

// ---- Allein trainieren ----
const plan=id=>{const a=M.ALLEIN.find(x=>x.id===id);return a?{id,n:a.plan[0],l:a.plan[1]}:{id:'mein',n:'Mein Training',l:st().mein};};
const karte=(f,sub,kn='')=>`<button type="button" class="mo-p" id="ml-${f.id}" data-moplan="${f.id}"${kn}><span class="m"><b>${dauer(f.l)}</b>Min.</span><span class="x"><b>${esc(f.n)}</b><span>${sub}</span></span>${ic('pfeil',22,2.75)}</button>`;
const meins=()=>{const f=plan('mein');return f.l.length?karte(f,`${anzahl(f.l.length)}, selber gewählt`):`<p class="fein mo-hin">${ic('plus',18,3)}<span>Mit dem Plus stellst du dir ein eigenes Training zusammen.</span></p>`;};
const weiter=()=>{const x=lauf();return x&&x.l.every(id=>V.has(id))?`<button type="button" class="mo-p gold" id="mo-weiter"><span class="m">${ic('play',26)}</span><span class="x"><b>Weitermachen</b><span>${esc(x.name)}, Übung ${x.i+1} von ${x.l.length}</span></span>${ic('pfeil',22,2.75)}</button>`:'';};
const allein=()=>back('Allein trainieren')+main(NUR_EN+weiter()+`<div class="mo-l">${M.ALLEIN.map(a=>kachel('mk-'+a.id,person(u(a.bild)),a.n,a.k)).join('')}</div>${st().mein.length?`<div id="mo-mein">${meins()}</div>`:''}`,22);
function bereich(id){
  const a=M.ALLEIN.find(x=>x.id===id),t=a.teile,j=Math.min(st().teil[id]||0,t.length-1);
  return back(a.n,`${a.k}.`)+main(group('Fertiges Training',karte(plan(id),`${anzahl(a.plan[1].length)}, bereit zum Starten`))
    +group('Einzelne Übungen',(t.length>1?`<div class="seg seg4" role="group" aria-label="Was trainieren?">${t.map(([n],i)=>`<button type="button" id="mt-${i}" data-moteil="${i}" aria-pressed="${i===j}">${n}</button>`).join('')}</div>`:'')+`<div id="mo-mein">${meins()}</div>${liste(t[j][1],'plus')}`)
    +'<p class="fein">Die Mengen sind Richtwerte. Bei Schmerzen hörst du auf.</p>'+hinweis());
}
function planSeite(id){
  const f=plan(id),mein=id==='mein',l=f.l;
  const reihe=(i,k)=>zeile(i,'menge')+(mein?`<div class="mo-tun">${[['hoch','nach oben',!k],['runter','nach unten',k===l.length-1],['x','herausnehmen',false]].map(([z,was,aus])=>`<button type="button" id="mz-${z}-${i}" data-mozug="${z}" data-i="${k}"${aus?' disabled':''} aria-label="${esc(u(i).n)} ${was}">${ic(z,21,2.5)}</button>`).join('')}</div>`:'');
  return back(esc(f.n),l.length?`${dauer(l)} Minuten, ${anzahl(l.length)}`:'')+main(l.length?T('mo-los')+`<div class="mo-l">${l.map((i,k)=>`<div class="mo-z">${reihe(i,k)}</div>`).join('')}</div>${T('mo-los').replace('id="mo-los"','id="mo-los2"')}${mein?'<p class="fein">Dein Training bleibt auf diesem Gerät.</p>':''}`:'<p style="margin:0;line-height:1.5">Noch leer. Tippe bei einer Übung auf das Plus.</p>',18);
}

// ---- Eine Übung ----
const ORTE=()=>({feld:'Feld',zuhause:'Zuhause',gym:'Gym'});
const schritte=x=>`<ol class="mo-ab" id="mo-ab">${ablauf(x,M).map((s,i)=>`<li><button type="button" data-moschritt="${i}"><b>${i+1}</b><span>${esc(s)}</span></button></li>`).join('')}</ol>`;
function uebung(id){
  const x=u(id),z=x.ath,ort=ORTE(),v=videoZu(punkt(id)),anderswo=Object.entries(x.mo||{}).map(([o,t])=>`${ort[o]}: ${t}`),dabei=st().mein.includes(id);
  const zeiten=z?`<div class="mo-st">${['Neu dabei','Normal','Hart'].map((s,i)=>`<div><span>${s}</span><b>${esc(z.d[i])}</b></div>`).join('')}</div>${z.pz?`<p>Pause zwischen den Sätzen: ${pause(z.pz)}</p>`:''}`:'';
  const folge=oben().folge||[],i=folge.indexOf(id),vor=folge[i-1],nach=folge[i+1];
  return back(esc(x.n),esc(x.k),x.n.length>26?26:x.n.length>16?30:34)+main(`<section class="mo-s"><div id="mo-bild"></div>${darfVideo()?fill(T(v?'mo-video-tun':'mo-video-neu'),{P:punkt(id),ID:v?.id,A:esc(x.n)}):''}</section>`
    +group('Durchführung',`<div class="mo-d">${zeiten}${x.ta&&!x.af?'':x.s.map(s=>`<p>${esc(s)}</p>`).join('')}<p><b>Wichtig:</b> ${esc(x.a)}</p></div>`)+group('Ablauf',schritte(x))
    +group('Material',`<ul class="mo-m"><li>${ic('person',21)}<span>${x.pers===1?'1 Person':x.pers>2?`Ab ${x.pers} Personen`:'2 Personen'}</span></li><li>${ic('zeit',21)}<span>${z?z.mn[1]:x.m} Minuten</span></li><li>${ic('ort',21)}<span>${x.o.map(o=>ort[o]).join(', ')}</span></li><li>${ic('sache',21)}<span>${x.mat?.length?esc(x.mat.join(', ')):'Kein Material'}${anderswo.map(q=>`<br>${esc(q)}`).join('')}</span></li></ul>`)
    +(x.f||x.l||x.h?`<div class="mo-l">${x.f?`<div class="mo-box gut">${ic('flagge',24,2.75)}<div><h3>Für Flag angepasst</h3><p>${esc(x.f)}</p></div></div>`:''}${x.l?`<div class="mo-box">${ic('leicht',22,2.75)}<div><h3>Leichter</h3><p>${esc(x.l)}</p></div></div>`:''}${x.h?`<div class="mo-box">${ic('schwer',22,2.75)}<div><h3>Schwerer</h3><p>${esc(x.h)}</p></div></div>`:''}</div>`:'')
    +(z?`<button type="button" class="mo-in" id="mo-in" data-modazu="${id}" aria-pressed="${dabei}">${inMein(dabei)}</button>`:'')
    +(vor||nach?`<nav class="mo-bl" aria-label="Blättern">${vor?`<button type="button" data-moblatt="${vor}">${ic('pfeil',20,2.75)}<span>${esc(u(vor).n)}</span></button>`:''}${nach?`<button type="button" class="n" data-moblatt="${nach}"><span>${esc(u(nach).n)}</span>${ic('pfeil',20,2.75)}</button>`:''}</nav>`:''),26);
}
const inMein=dabei=>dabei?`${ic('ok',21,3)}<span>In deinem Training</span>`:`${ic('plus',21,3)}<span>In mein Training</span>`;
// Bild und Ablauf gehören zusammen: Die Nummer, die gerade läuft, ist auch in der Liste gold. Antippen springt dorthin.
function bildDazu(x){
  const l=byId('mo-ab'),v=videoZu(punkt(x.id)),b=new Bild(byId('mo-bild'),x,M,{video:v?videoKarte(v,esc(x.n)):null,melde:i=>$$('#mo-ab [data-moschritt]').forEach(k=>k.toggleAttribute('data-an',+k.dataset.moschritt===i))});
  l.onclick=e=>{const k=e.target.closest('[data-moschritt]');if(!k)return;b.zeigSchritt(+k.dataset.moschritt);const r=byId('mo-bild').getBoundingClientRect();if(r.top<0||r.top>innerHeight-300)byId('mo-bild').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});};
  bindVideos();paint();
}

const TITEL=()=>({pos:'Meine Position',allein:'Allein trainieren'});
export const eigen={
  html(){
    const o=oben();if(!M||da!==sprache()){return back(TITEL()[stapel()[0].s])+main(laedt());}
    return o.s==='pos'?position():o.s==='allein'?allein():o.s==='bereich'?bereich(o.id):o.s==='plan'?planSeite(o.id):uebung(o.id);
  },
  bind(){
    const o=oben();$('#back').onclick=()=>{if(L().wechseln){L().wechseln=false;return draw(true);}zu();};
    if(!M||da!==sprache()){if(byId('mo-nochmals'))byId('mo-nochmals').onclick=()=>{fehler=false;draw();};if(!fehler)lade().then(()=>{if(S.view==='app'&&S.page==='lernen'&&S.le?.s==='eigen'&&oben()===o)draw(true);});return;}
    // Die Namen beginnen mit «mo», denn die App verbindet nach jedem Zeichnen auch alle anderen Buttons (data-schritt, data-zug …)
    const je=(name,f)=>$$(`#app [data-${name}]`).forEach(b=>b.onclick=()=>f(b.dataset[name],b));
    je('moueb',(id,b)=>auf('ueb',id,b.id,{folge:[...new Set($$('#app [data-moueb]').map(q=>q.dataset.moueb))]}));
    je('moblatt',id=>{oben().id=id;draw(true);byId('back').focus({preventScroll:true});});
    je('mobereich',(id,b)=>auf('bereich',id,b.id));je('moplan',(id,b)=>auf('plan',id,b.id));
    je('moposi',k=>{st().pos=k;L().wechseln=false;sichern();farbig(ich);draw(true);byId('back').focus({preventScroll:true});});
    if(byId('mo-wechsel'))byId('mo-wechsel').onclick=()=>{L().wechseln=true;draw(true);byId('back').focus({preventScroll:true});};
    je('moteil',i=>{st().teil[o.id]=+i;draw();});
    je('modazu',id=>{const m=st(),drin=m.mein.includes(id);m.mein=drin?m.mein.filter(x=>x!==id):[...m.mein,id];sichern();
      $$(`#app [data-modazu="${id}"]`).forEach(b=>{b.setAttribute('aria-pressed',!drin);b.innerHTML=b.id==='mo-in'?inMein(!drin):ic(drin?'plus':'ok',22,3);});
      const k=byId('mo-mein');if(k){k.innerHTML=meins();const b=k.querySelector('[data-moplan]');if(b)b.onclick=()=>auf('plan','mein',b.id);}
      toast(drin?'Herausgenommen.':'In deinem Training.');});
    je('mozug',(w,b)=>{const l=[...st().mein],i=+b.dataset.i,[id]=l.splice(i,1),z=w==='hoch'?i-1:i+1;if(w!=='x')l.splice(z,0,id);st().mein=l;sichern();draw();
      const n=w==='x'?byId('mu-'+(l[i]||l.at(-1))):[byId(b.id),byId('mu-'+id)].find(e=>e&&!e.disabled);(n||byId('back')).focus({preventScroll:true});});
    for(const k of ['mo-los','mo-los2'])if(byId(k))byId(k).onclick=()=>{const f=plan(o.id);starte(f.l,f.n);};
    if(byId('mo-weiter'))byId('mo-weiter').onclick=()=>{tr=lauf();zeige();};
    je('kmhoch',p=>waehlen(p,u(o.id).n));je('kmweg',id=>loeschen(+id,'mo-frage-weg'));
    if(o.s==='pos'&&byId('mo-bild'))new Bild(byId('mo-bild'),u(M.PFADE[st().pos].bild),M,{schlicht:true,art:'feld'});else if(o.s==='ueb')bildDazu(u(o.id));
  }};

// ---- Ein Training: Übung für Übung, mit Sätzen, Uhr und Pausen. Es überlebt auch, wenn das Handy die App zwischendurch neu lädt. ----
let uhr=null;
const DREI=108e5,halte=()=>{try{tr?localStorage.setItem(LAUF,JSON.stringify(tr)):localStorage.removeItem(LAUF);}catch(e){}};
const lauf=()=>{if(tr)return tr;try{const x=JSON.parse(localStorage.getItem(LAUF)||'null');return x&&x.wer===S.session?.user?.id&&Date.now()-x.beginn<DREI&&x.i<x.l.length?x:null;}catch(e){return null;}};
// Solange die Uhr läuft, meldet die App niemanden ab (app.js)
export const uebtBis=()=>{const x=lauf();return x&&x.phase!=='bereit'?Math.min(x.beginn+DREI,x.bis):0;};
// «3 × 10» sind drei Sätze, «6 Läufe» mit Pause dazwischen sechs. Die Angaben stehen in den Übungen, auf Deutsch oder Englisch.
const saetze=x=>{const d=dosis(x);let m=/^(\d+)\s*×\s*(.+)$/.exec(d);if(m)return [+m[1],m[2]];
  m=/^(\d+)(?:-| )(mal|times?|Läufe|runs|Starts|starts|Runden|rounds)( .+)?$/.exec(d);if(!m||!(x.ath?.pz>=30)||+m[1]>14)return [1,d];
  return [+m[1],(/^(mal|time)/.test(m[2])?'Einmal':/^(L|run)/.test(m[2])?'Ein Lauf':/^s/i.test(m[2])?'Ein Start':'Eine Runde')+(m[3]||'')];};
const sekunden=t=>{let m=/(\d+)\s*s\b/.exec(t);if(m)return +m[1];m=/(\d+)\s*(Minuten|minutes)/.exec(t);return m?+m[1]*60:0;},mmss=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
function starte(l,name){tr={l:[...l],name,i:0,satz:0,phase:'bereit',bis:0,beginn:Date.now(),wer:S.session?.user?.id};zeige();}
// behalten: Der Stand bleibt, unter «Allein trainieren» geht es weiter
function schluss(behalten){
  clearInterval(uhr);wach(false);if(!behalten)tr=null;else if(tr.phase==='laeuft')tr.phase='bereit';halte();tr=null;
  document.body.classList.remove('feld');S.view='app';draw(true);byId('back')?.focus({preventScroll:true});
}
function zeige(){
  clearInterval(uhr);S.view='uebt';hush();document.body.classList.add('feld');document.body.classList.remove('tabs');$('#nav').hidden=true;wach(true);const l=tr.l;
  if(tr.i>=l.length){
    const m=Math.max(1,Math.round((Date.now()-tr.beginn)/6e4));tr=null;halte();root.innerHTML=fill(T('mo-fertig'),{TEXT:`${anzahl(l.length)} in ${m===1?'1 Minute':`${m} Minuten`}`});
    scrollTo(0,0);byId('mo-ende').onclick=byId('close').onclick=()=>schluss();return byId('mo-ende').focus({preventScroll:true});
  }
  const x=u(l[tr.i]),danach=l[tr.i+1];
  root.innerHTML=fill(T('uebt'),{NR:tr.i+1,N:l.length,TITLE:esc(x.n),SIZE:x.n.length>26?26:x.n.length>16?30:34,ABLAUF:schritte(x),DANACH:danach?`<p>Danach: ${esc(u(danach).n)}</p>`:''});
  bildDazu(x);scrollTo(0,0);byId('mo-vor').onclick=naechste;byId('close').onclick=()=>{schluss(true);toast('Angehalten. Unter «Allein trainieren» machst du weiter.');};
  stand();
}
const naechste=()=>{Object.assign(tr,{i:tr.i+1,satz:0,phase:'bereit',bis:0});zeige();byId('mo-tun')?.focus({preventScroll:true});};
// Uhr, Satz und der Button unten. Nur das ändert sich von Satz zu Satz, Bild und Video laufen weiter.
function stand(){
  clearInterval(uhr);halte();
  const x=u(tr.l[tr.i]),[n,roh]=saetze(x),was=/^\d+$/.test(roh)?`${roh}-mal`:roh,sek=sekunden(was),pz=x.ath?.pz||0,ruhe=tr.phase==='pause',zaehlt=tr.phase!=='bereit',rest=()=>Math.max(0,Math.ceil((tr.bis-Date.now())/1000)),nurZeit=/^\d+ (s|Minuten|minutes)$/.test(was);
  byId('mo-stand').innerHTML=fill(T('uebt-stand'),{UHR:zaehlt?mmss(rest()):sek?mmss(sek):esc(was),WORT:zaehlt||sek?'':' wort',
    WAS:ruhe?`Pause, danach Satz ${tr.satz+1} von ${n}`:n>1?`Satz ${tr.satz+1} von ${n}`+(sek&&!nurZeit?`, ${esc(was)}`:''):tr.phase==='laeuft'?'Los!':'Bereit?',
    PUNKTE:n>1?`<div class="mo-pk" aria-hidden="true">${Array.from({length:n},(_,i)=>`<i${i<tr.satz?' class="an"':''}></i>`).join('')}</div>`:''});
  const b=byId('mo-tun');b.innerHTML=ruhe?'Pause überspringen':tr.phase==='laeuft'?'Fertig':sek?`${ic('play',22)}<span>Los</span>`:n>1?'Satz fertig':'Fertig';
  const bereit=()=>{tr.phase='bereit';tr.bis=0;stand();},fertig=()=>{tr.satz++;if(tr.satz>=n)return naechste();if(!pz)return bereit();tr.phase='pause';tr.bis=Date.now()+pz*1000;stand();};
  // Nach dem Tippen ist die Uhr zu sehen, auch wenn jemand unten beim Ablauf war. Wer doppelt tippt, überspringt nicht gleich die Pause.
  const seit=Date.now();b.onclick=()=>{if(Date.now()-seit<400)return;if(scrollY>40)scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});if(ruhe)bereit();else if(sek&&tr.phase==='bereit'){tr.phase='laeuft';tr.bis=Date.now()+sek*1000;stand();}else fertig();};
  if(zaehlt)uhr=setInterval(()=>{const e=byId('mo-uhr');if(!e||S.view!=='uebt')return clearInterval(uhr);const r=rest();if(e.textContent!==mmss(r))e.textContent=mmss(r);if(!r)ruhe?bereit():fertig();},250);
}
document.addEventListener('visibilitychange',()=>{if(S.view==='uebt'&&!document.hidden)wach(true);});
