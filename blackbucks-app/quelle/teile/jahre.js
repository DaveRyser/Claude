// Übersicht pro Saison (ab Schritt 28): das Jahr aufklappen, dann ein Team, dann MVP, die besten drei und alle Stats.
// Die gleiche Übersicht steht bei «Teams» hinter dem Tacho für alle, dazu im Admin und im Vorstand im Balken «Alle Saisons». Dort haben Globaladmins und Sportverantwortliche zusätzlich die Buttons aus teile/jahrteam.js.
// Zuerst stehen nur drei Saisons da, die laufende und die zwei davor. Alle zeigt die Seite «Mehr» (teile/halle.js), im Admin und im Vorstand der Link darunter.
import {$,$$,T,byId,esc,fill,aus,rpc,S,why,toast,halte,teamOf,datum,HM} from './hilfe.js';
import {draw} from '../app.js';
import {satz,strich,zeile} from './spiele.js';
import {ARTEN,beste} from './stats.js';
import {werkzeug,unten,bindWerkzeug} from './jahrteam.js';

// Mit Unentschieden sind es drei Zahlen, die stehen etwas kleiner
export const record=r=>r[2]?`<span class="d3">${strich(r)}</span>`:strich(r);
// Der Pfeil steht nie allein auf einer Zeile, er bleibt beim letzten Wort (ausser das ist sehr lang)
export const mitPfeil=(name,pfeil)=>{const w=name.split(' '),l=w.pop();return esc(w.join(' '))+` <span${l.length>14?'':' style="white-space:nowrap"'}>${esc(l)}&nbsp;${pfeil}</span>`;};
export const tag=d=>datum(d+'T12:00Z','short','');
// Bis wann: 3. Dezember, 19:00. Hat die HV noch keine Zeit, ist schon am Abend davor Schluss.
export const bis=t=>{const nacht=HM(t)==='00:00',d=nacht?new Date(new Date(t)-6e4):t;return datum(d,'long','').replace(' ','\u00a0')+(nacht?'':', '+HM(d));};
const NAME={td:'Touchdowns',int:'Interceptions'};
// So hiess das Team in diesem Jahr, und das war seine Farbe (ab Schritt 29, vorher wie heute)
export const von=t=>({name:t.name??teamOf(t.key).name,look:t.look??teamOf(t.key).look});
const kurzel=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
export const nummer=p=>`<b class="nr" data-foto="${esc(p.photo||'')}">${p.number??esc(kurzel(p.name))}</b>`;

// ---- Laden: zuerst die Liste der Saisons, dann die offene. Eine andere kommt erst beim Aufklappen. ----
const wo=()=>S.view==='app'&&(S.page==='start'&&['teams','mehr'].includes(S.sa)||['saison','saisons'].includes(S.bar)&&['admin','vorstand'].includes(S.page));
// Hinter dem Tacho ist die laufende Saison gleich offen, sonst ist alles zu
export const offen=()=>S.ja??(S.page==='start'&&S.sa==='teams'?S.jl?.find(s=>s.jetzt)?.id:0)??0;
let runde=0,neu=false; // neu: Das Team ist eben aufgegangen, dann wächst das Podest einmal in die Höhe
// an: die Kennung von etwas, das beim Neuzeichnen an seinem Ort bleibt, auch wenn darüber etwas verschwindet
export async function loadJahre(an){
  const n=++runde;
  try{
    const l=await rpc('seasons');if(n!==runde||!l)return;S.jl=l;
    const id=offen(),d=id?await rpc('season',{p_id:id}):null;if(n!==runde)return;S.jd=d?{[id]:d}:{};if(id&&!d)S.ja=null;
  }catch(e){if(n===runde)toast(why(e));return;}
  if(wo())byId(an)?halte(byId(an),draw):draw();
}
async function holeJahr(id){
  const n=runde;if(S.jw===id)return;S.jw=id;
  try{const d=await rpc('season',{p_id:id});if(n===runde){if(d)S.jd[id]=d;else{S.ja=0;loadJahre();}}}catch(e){S.ja=0;toast(why(e));}
  S.jw=null;if(wo())draw();
}

// ---- Zeichnen ----
const gleich=(a,b)=>a.i!=null||b.i!=null?a.i===b.i:a.name===b.name;
const banner=m=>fill(T('mv'),{TITLE:'MVP',NAME:esc(m.name),SUB:m.art==='wahl'?'Vom Team gewählt':'',SQ:nummer(m)});
// Die besten drei auf dem Podest. Sind mehr als drei dabei, weil Platz 3 gleichauf ist, stehen die übrigen darunter.
function podest(l,mvp,hand){
  const auf=l.slice(0,3),rest=l.slice(3),p=(x,platz)=>`<div class="p${platz}">${nummer(x)}${mvp.some(m=>gleich(m,x))?'<em>MVP</em>':''}<span>${esc(x.name)}</span><i><b>${platz}</b>${hand?'':`<small>${x.n} ${x.n===1?'Punkt':'Punkte'}</small>`}</i></div>`;
  return `<div class="pod${neu?' neu':''}">${[1,0,2].map(i=>auf[i]?p(auf[i],auf[i].platz):'<div></div>').join('')}</div>`
    +(rest.length?`<p class="fein">Gleich viele Punkte wie Platz 3: ${rest.map(x=>esc(x.name)+(mvp.some(m=>gleich(m,x))?' (<b>MVP</b>)':'')).join(', ')}.</p>`:'')
    +(hand?'':'<p class="fein klein">So zählt es: TD 6, INT 3, XP\u00a02, Safety und Sack 2, XP\u00a01 und Flag Pull 1.</p>');
}
// Jede Art zum Aufklappen. Hat niemand Stats, oder sind sie bei diesem Team ausgeschaltet, stehen nur die Spiele da.
function stats(t){
  const l=t.leute,look=esc(von(t).look),reihe=(k,name,n,body)=>{const on=S.jk===k&&n>0;return fill(aus(T('kat'),!n),{KEY:k,NAME:name,N:n,EXP:on,CHEV:n?T(on?'ev-up':'ev-down'):'',BODY:on?`<div class="kat-l">${body()}</div>`:''});};
  return `<div class="kat">${l.length?ARTEN.map(([k,,name])=>{const a=l.filter(p=>p[k]>0).sort((x,y)=>y[k]-x[k]||x.name.localeCompare(y.name,'de')),max=a[0]?.[k]||1;
    return reihe(k,NAME[k]||name,a.reduce((n,p)=>n+p[k],0),()=>a.map(p=>fill(T('v-team'),{NAME:esc(p.name),LOOK:look,N:p[k],W:Math.max(4,Math.round(p[k]/max*100))})).join(''));}).join(''):''}${
    t.games.length||l.length?reihe('spiele','Spiele',t.games.length,()=>t.games.map(g=>zeile(g,tag(g.day))).join('')):''}</div>`;
}
// S, N und U auf den kleinen Feldern: Sieg, Niederlage, Unentschieden
export const BST={S:/*@form*/'S',N:/*@form*/'N',U:/*@form*/'U'};
const form=l=>l.length?`<span class="sa-f" role="img" aria-label="Letzte Spiele: ${l.map(c=>({S:'Sieg',N:'Niederlage',U:'Unentschieden'})[c]).join(', ')}">${l.map(c=>`<i class="${c}">${BST[c]}</i>`).join('')}</span>`:'';
// g: der Globaladmin im Balken «Alle Saisons». Er sieht jedes Team, auch wo noch nichts steht, und bearbeitet es.
function team(t,d,g){
  const {name,look}=von(t),hand=t.best.length>0,drei=t.beste===false?[]:hand?t.best:beste(t.leute),spiele=t.fest||t.rec.some(Boolean),da=t.mvp.length||drei.length||t.leute.length||t.games.length;
  if(!da&&!spiele&&!t.zeigen&&!g&&!d.jetzt&&!d.wahl)return ''; // in einer alten Saison nur Teams, bei denen etwas steht, oder die gerade ihren MVP wählen
  const kann=da||d.wahl||g,on=kann&&S.jt===t.key,letzte=d.jetzt?t.games.slice(0,5).reverse().map(g=>g.us>g.them?'S':g.us<g.them?'N':'U'):[];
  const wahl=d.wahl&&!t.mvp.length&&!t.eigen?`<p class="jt-w">Die Wahl des MVP läuft bis zur HV am ${bis(d.wahl)}.${!t.da?'':t.da[0]===1?` 1 von ${t.da[1]} hat gewählt.`:` ${t.da[0]} von ${t.da[1]} haben gewählt.`}</p>`:'';
  const body=on?`<div class="jt-i">${wahl}${t.mvp.map(m=>banner(m)).join('')}${drei.length?`<div class="jt-d"><h3>Die besten drei</h3>${podest(drei,t.mvp,hand)}</div>`:''}${t.leute.length||t.games.length?stats(t):drei.length||t.mvp.length||spiele||wahl?'':'<p class="fein">Für diese Saison ist noch nichts eingetragen.</p>'}${g?werkzeug(t,d):''}</div>`:'';
  return fill(T(kann?'jt':'sa-team0'),{KEY:esc(t.key),LOOK:esc(look),TITLE:kann?mitPfeil(name,T(on?'ev-up':'ev-down')):esc(name),SUB:spiele?satz(t.rec):d.jetzt?'Noch keine Spiele':'Keine Spiele eingetragen',V:record(t.rec),X:form(letzte),EXP:on,BODY:body});
}
const DREI=3,gelaufen=()=>S.jl?S.jl.slice(Math.max(0,S.jl.findIndex(s=>s.jetzt))):[];
export const aeltere=()=>Math.max(0,gelaufen().length-DREI);
// g: mit den Buttons zum Bearbeiten. alle: ohne die Grenze von drei. Ist eine ältere Saison offen, stehen auch alle da.
export function jahre(g,alle){
  if(!S.jl)return '<p style="margin:0">Wird geladen …</p>';
  const on=offen(),l=gelaufen(),mehr=S.jm||l.findIndex(s=>s.id===on)>=DREI,n=aeltere();
  const link=alle||!n||S.page==='start'?'':fill(T('jr-mehr'),{TEXT:mehr?'Weniger anzeigen':n===1?'1 ältere Saison anzeigen':`${n} ältere Saisons anzeigen`,AUF:mehr});
  return `<div class="jr-l">${(alle||mehr?l:l.slice(0,DREI)).map(s=>{const auf=s.id===on,d=S.jd[s.id];
    return fill(T('jr'),{ID:s.id,NAME:esc(s.name),SUB:s.jetzt?'<i>läuft</i>':'',EXP:auf,CHEV:T(auf?'jr-auf':'jr-zu'),
      BODY:auf?`<div class="jr-i">${d?d.teams.map(t=>team(t,d,g)).join('')||'<p class="fein">Für diese Saison ist nichts eingetragen.</p>':'<p style="margin:0">Wird geladen …</p>'}${g&&d&&!s.jetzt?unten(d)+fill(T('zs-alt'),{ID:s.id,NAME:esc(s.name)}):''}</div>`:''});}).join('')}</div>${link}`;
}
export function bindJahre(g){
  $$('#app [data-jr]').forEach(b=>b.onclick=()=>halte(b,()=>{const id=+b.dataset.jr;S.ja=offen()===id?0:id;S.jt=S.jk=S.jx=null;draw();}));
  $$('#app [data-jt]').forEach(b=>b.onclick=()=>halte(b,()=>{const k=b.dataset.jt;S.jt=S.jt===k?null:k;S.jk=S.jx=null;neu=true;draw();neu=false;}));
  $$('#app [data-jk]').forEach(b=>b.onclick=()=>halte(b,()=>{const k=b.dataset.jk;S.jk=S.jk===k?null:k;draw();}));
  if($('#jr-mehr'))$('#jr-mehr').onclick=e=>halte(e.currentTarget,()=>{const zu=$('#jr-mehr').getAttribute('aria-expanded')==='true';if(zu&&gelaufen().findIndex(s=>s.id===offen())>=DREI){S.ja=0;S.jt=S.jk=S.jx=null;}S.jm=!zu;draw();});
  if(g)bindWerkzeug();
  const id=offen();if(id&&S.jl&&!S.jd[id])holeJahr(id);
}
// Auf der eigenen Seite: Wer einmal MVP war, sieht das zuoberst
export const meinMvp=l=>(l||[]).map(m=>fill(T('mv'),{TITLE:`MVP der Saison ${esc(m.s)}`,NAME:esc(m.name??teamOf(m.team).name),SUB:'',SQ:''})).join('');
