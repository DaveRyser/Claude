// Die eigene Seite (ab Schritt 25): Record, Gamedays, Ref-Einsätze, Trainings und Stats, dazu alle Teams. Man kommt nur mit einem Tipp auf den Tacho hierher.
// Eigene Stats sieht sonst niemand ausser den Coaches des Teams. Record und Resultate der Teams sehen alle.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,DAY,num,names,mine,main,group,halte,teams,teamOf,GREEN,v27} from './hilfe.js';
import {draw} from '../app.js';
import {satz,strich,zeile} from './spiele.js';
import {ARTEN} from './stats.js';
import {ausgeblendet} from './reiter.js';
import {gesehen} from './tutorial.js';

// Was sich an den Resultaten von heute geändert hat, lädt die Seite von selbst nach
const stand=()=>JSON.stringify([(S.data.events||[]).map(e=>e.games||0),S.data.stats,S.data.me.saison?.name,mine(S.data.me)]);
async function holen(){
  const k=S.saK=stand();
  try{const d=await rpc('my_season');if(S.saK===k&&d)S.sai=d;}catch(e){S.saK=null;if(S.sa){if(!S.sai&&S.view==='app'){S.sa=null;draw(true);}toast(why(e));}return;} // ohne Verbindung zurück auf den Start
  if(S.sa&&S.view==='app'&&S.page==='start')draw();
}
// Wer einmal hier war, bekommt im Profil den Schalter für «Meine Stats»
export function auf(){S.sa='ich';S.saK=S.saT=null;gesehen('saison');draw(true);$('#sa-zu')?.focus({preventScroll:true});}
const tag=d=>{const x=d+'T12:00Z';return `${DAY(x,{day:'numeric'})}. ${DAY(x,{month:'short'})}`;};
// Spiele nach Datum, ältere Saisons mit ihrem Namen darüber (vor Schritt 27 war das immer das Jahr)
const liste=(l,jahr,mit)=>{let y=String(jahr);return l.map(g=>{const j=g.s||g.day.slice(0,4),h=j===y?'':`<h3 class="gh">Saison ${esc(y=j)}</h3>`;return h+zeile(g,tag(g.day),mit);}).join('');};
// Mit Unentschieden sind es drei Zahlen, die stehen etwas kleiner
const record=r=>r[2]?`<span class="d3">${strich(r)}</span>`:strich(r);
const karte=(TITLE,SUB,V,X='')=>fill(T('sa-k'),{TITLE,SUB,V,X});
// Gelb ist eine Kachel, wenn niemand im Team mehr hat (ab Schritt 27). Wer in mehreren Teams spielt, wird in jedem Team einzeln verglichen,
// nur mit den Spielen dieses Teams. Welches Team es ist, steht neben «Meine Stats», und in den Kacheln, wenn es nicht überall die gleichen sind.
const kurz=k=>teamOf(k).name.replace(/^Team /,'');
function meineStats(m){
  const top=m.top||{},an=teams().map(t=>t.key).filter(k=>Object.values(top).some(l=>l.includes(k))),klein=new Set(Object.values(top).map(l=>[...l].sort().join())).size>1;
  const kachel=([k,name])=>{const l=top[k]||[];return `<div class="sa-t${l.length?' top':m.stats[k]?' an':''}"><b>${m.stats[k]}</b><span>${name}</span>${l.length&&klein?`<small>${esc(an.filter(k=>l.includes(k)).map(kurz).join(', '))}</small>`:l.length?'<small class="nur">Leader</small>':''}</div>`;};
  const text=an.length>2?`Leader in ${an.length} Teams`:an.length?'Leader von '+names(an):'';
  return group('Meine Stats'+(text?fill(T('sa-top'),{TEXT:esc(text)}):''),`<div class="sa-s">${ARTEN.slice(0,3).map(kachel).join('')}</div><div class="sa-s">${ARTEN.slice(3).map(kachel).join('')}</div>`);
}
function ich(d){
  const m=d.me,s=S.data.stats||{total:0,mine:0},pct=s.total?Math.round(s.mine/s.total*100):0,n=m.rec.reduce((a,b)=>a+b,0);
  return `<div class="sa-l">${karte('Mein Record',n?satz(m.rec):'Noch keine Spiele',record(m.rec))}${karte('Gamedays','Alle Saisons: '+m.days_all,m.days)}${karte('Ref-Einsätze','Alle Saisons: '+m.refs_all,m.refs)}${karte('Trainings',s.total?`${v27()?'Diese Saison':'Letzte 12 Monate'}: ${s.mine} von ${s.total}`:v27()?'Diese Saison noch keines vorbei':'Noch keines vorbei',s.total?pct+'%':'–')}</div>`
    +(ausgeblendet(S.data,'stats')?'':meineStats(m))
    +group('Meine Spiele',m.games.length?`<div>${liste(m.games.slice(0,S.saN),d.year,new Set(m.games.map(g=>g.team)).size>1)}</div>${m.games.length>S.saN?T('f-more'):''}`:'<p class="fein">Hier stehen deine Spiele, sobald ein Coach die Resultate einträgt und bestätigt, dass du da warst.</p>');
}
// Der Pfeil steht nie allein auf einer Zeile, er bleibt beim letzten Wort (ausser das ist sehr lang)
const mitPfeil=(name,pfeil)=>{const w=name.split(' '),l=w.pop();return esc(w.join(' '))+` <span${l.length>14?'':' style="white-space:nowrap"'}>${esc(l)}&nbsp;${pfeil}</span>`;};
// Pro Team eine Karte mit der Bilanz. Ein Tipp darauf klappt die Spiele auf, immer nur bei einem Team.
function alle(d){
  const form=t=>t.form?`<span class="sa-f" role="img" aria-label="Letzte Spiele: ${[...t.form].map(c=>({S:'Sieg',N:'Niederlage',U:'Unentschieden'})[c]).join(', ')}">${[...t.form].map(c=>`<i class="${c}">${c}</i>`).join('')}</span>`:'';
  return `<div class="sa-l">${d.teams.map(t=>{
    const l=d.games.filter(g=>g.team===t.key),on=l.length>0&&S.saT===t.key;
    return fill(T(l.length?'sa-team':'sa-team0'),{KEY:esc(t.key),LOOK:esc(teamOf(t.key).look),TITLE:l.length?mitPfeil(teamOf(t.key).name,T(on?'ev-up':'ev-down')):esc(teamOf(t.key).name),SUB:t.rec.some(Boolean)?satz(t.rec):l.length?'Diese Saison noch keine Spiele':'Noch keine Spiele',V:record(t.rec),X:form(t),
      EXP:on,BODY:on?`<div class="sa-sp">${liste(l.slice(0,S.saN),d.year)}${l.length>S.saN?T('f-more'):''}</div>`:''});}).join('')}</div>`
    +(d.games.length?'':'<p class="fein">Noch sind keine Resultate eingetragen.</p>');
}
export const saison={
  html(){
    const m=S.data.me,d=S.sai,seg=`<div class="seg" role="group" aria-label="Ansicht"><button type="button" id="sa-ich" data-sa="ich" aria-pressed="${S.sa==='ich'}">Ich</button><button type="button" id="sa-teams" data-sa="teams" aria-pressed="${S.sa==='teams'}">Teams</button></div>`;
    return fill(T('sa-kopf'),{NAME:esc(m.name),SIZE:m.name.length>20?22:28,SUB:esc([mine(m).length>2?'Mehrere Teams':names(mine(m)),d&&'Saison\u00a0'+d.year].filter(Boolean).join(', ')),NUM:m.number==null?'':num(m.number)})+main(seg+(d?S.sa==='ich'?ich(d):alle(d):'<p style="margin:0">Wird geladen …</p>'),20);
  },
  bind(){
    if(S.saK!==stand())holen();
    byId('sa-zu').onclick=()=>{S.sa=null;draw(true);byId('tacho')?.focus({preventScroll:true});};
    $$('#app [data-sa]').forEach(b=>b.onclick=()=>{S.sa=b.dataset.sa;S.saN=10;S.saT=null;draw();byId('sa-'+S.sa)?.focus({preventScroll:true});});
    $$('#app [data-sat]').forEach(b=>b.onclick=()=>halte(b,()=>{const k=b.dataset.sat;S.saT=S.saT===k?null:k;S.saN=10;draw();}));
    if($('#more'))$('#more').onclick=()=>{S.saN+=20;draw();};
  }};
