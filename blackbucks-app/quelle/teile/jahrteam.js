// Balken «Alle Saisons» (ab Schritt 29): Was Globaladmins und ab Schritt 30 Sportverantwortliche bei einem Team in einem bestimmten Jahr ändern. Admins und Vorstand sehen das Gleiche ohne diese Buttons.
// In jeder Saison: Stats und beste Spieler ein- und ausschalten. In alten Saisons dazu Record, Name, Farbe, MVP, löschen, zurückholen und Teams dazunehmen, die es heute nicht mehr gibt.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,root,halte,pickLook,v29} from './hilfe.js';
import {draw} from '../app.js';
import {strich} from './spiele.js';
import {loadJahre,von,offen} from './jahre.js';
import {ehrungForm} from './mvp.js';

// ---- Unten beim aufgeklappten Team ----
export function werkzeug(t,d){
  const mehr=d.jetzt?'':S.jx===t.key
    ?fill(T('jt-sure'),{NAME:esc(von(t).name),JAHR:esc(d.name),TEXT:t.eigen?`Alles, was bei diesem Team für die Saison ${esc(d.name)} steht, wird gelöscht. Das lässt sich nicht rückgängig machen.`:`Record, MVP, beste Spieler und Stats dieses Teams verschwinden bei allen aus der Saison ${esc(d.name)}. Gamedays und Resultate bleiben im Archiv, und du kannst das Team hier wieder zurückholen.`})
    :`<div class="jt-mehr">${v29()?T('jt-edit'):''}${T('jt-hand')}${v29()?T('jt-weg'):''}</div>`;
  // Aus nichts lassen sich keine besten drei rechnen: Ohne Stats braucht es sie von Hand
  const sub=t.stats===false&&t.beste!==false&&!t.best.length?'Ohne Stats rechnet die App sie nicht aus. Trage sie von Hand ein.':'';
  return (v29()?fill(T('jt-sch'),{SUB:sub,WANN:d.jetzt?'Gilt ab dieser Saison, auch für die nächsten.':`Gilt nur für die Saison ${esc(d.name)}.`}):'')+mehr;
}
// ---- Unter den Teams eines alten Jahres: gelöschte zurückholen, andere dazunehmen ----
export const unten=d=>d.jetzt||!v29()?'':(d.weg||[]).map(t=>fill(T('jr-weg'),{KEY:esc(t.key),NAME:esc(t.name)})).join('')+T('jr-plus');

const jahr=()=>S.jl.find(s=>s.id===offen()),daten=()=>S.jd[offen()],team=()=>daten()?.teams.find(t=>t.key===S.jt);
// Danach stimmt auch die eigene Seite hinter dem Tacho nicht mehr, sie lädt beim nächsten Öffnen neu
const neu=async an=>{S.sai=S.saK=null;await loadJahre(an);if(an)byId(an)?.focus({preventScroll:true});};
const zeige=(...l)=>{const z=l.map(k=>byId(k)).find(Boolean);z?.scrollIntoView({block:'center'});z?.focus({preventScroll:true});};
export function bindWerkzeug(){
  const t=team();
  if(t){
    $$('#app [data-sch]').forEach(x=>{const w=x.dataset.sch,n=w==='stats'?'Stats':'Beste Spieler';x.checked=t[w]!==false;x.onchange=async()=>{
      const an=x.checked;x.disabled=true;
      try{const r=await rpc('show_season_team',{p_saison:offen(),p_team:t.key,p_was:w,p_an:an});if(r==='ok'){await neu(x.id);return toast(`${n} von ${von(t).name} ${an?'eingeschaltet':'ausgeschaltet'}.`);}toast(TXT[r]||r);}catch(e){toast(why(e));}
      x.checked=!an;x.disabled=false;};});
    if($('#jt-hand'))$('#jt-hand').onclick=()=>ehrungForm(jahr(),t);
    if($('#jt-edit'))$('#jt-edit').onclick=()=>teamForm(jahr(),t);
    if($('#jt-weg'))$('#jt-weg').onclick=e=>halte(e.currentTarget,()=>{S.jx=t.key;draw();byId('jx-no')?.focus({preventScroll:true});byId('jx')?.scrollIntoView({block:'nearest'});});
    if($('#jx-no'))$('#jx-no').onclick=()=>{S.jx=null;draw();byId('jt-weg')?.focus({preventScroll:true});};
    if($('#jx-yes'))$('#jx-yes').onclick=async e=>{e.currentTarget.disabled=true;const j=jahr();
      try{const r=await rpc('drop_season_team',{p_saison:j.id,p_team:t.key,p_weg:true});S.jx=null;if(r==='ok'){S.jt=null;await neu();zeige('jz-'+t.key,'jr-plus');}toast(r==='ok'?`${von(t).name} ist aus der Saison ${j.name} gelöscht.`:TXT[r]||r);if(r!=='ok')draw();}catch(x){toast(why(x));draw();}};
  }
  $$('#app [data-jz]').forEach(b=>b.onclick=async()=>{b.disabled=true;const j=jahr(),k=b.dataset.jz,n=daten().weg.find(t=>t.key===k)?.name;
    try{const r=await rpc('drop_season_team',{p_saison:j.id,p_team:k,p_weg:false});if(r==='ok'){await neu();zeige('jt-'+k);return toast(`${n} ist wieder in der Saison ${j.name}.`);}toast(r==='team_gibt_es'?`In dieser Saison gibt es schon ein anderes Team mit dem Namen ${n}. Gib zuerst diesem einen anderen Namen.`:TXT[r]||r);}catch(e){toast(why(e));}b.disabled=false;});
  if($('#jr-plus'))$('#jr-plus').onclick=()=>teamForm(jahr(),null);
}

// ---- Record, Name und Farbe in diesem Jahr. Ohne t kommt ein Team dazu, das es heute nicht gibt. ----
const ZAHL=['rs','rn','ru'];
function teamForm(s,t){
  const zurueck=k=>{S.view='app';draw(true);const z=byId(k?'jt-'+k:t?'jt-edit':'jr-plus')||byId('jr-'+s.id);z?.scrollIntoView({block:'center'});z?.focus({preventScroll:true});};
  const {name,look}=t?von(t):{name:'',look:'verein'},auto=t?.auto?.some(Boolean)?` Im Moment sind das <span style="white-space:nowrap">${strich(t.auto)}</span>.`:'';
  S.view='form';hush();root.innerHTML=fill(T('t-jahrteam'),{TITLE:t?'Team bearbeiten':'Team hinzufügen',SUB:t?`Gilt nur für die Saison ${esc(s.name)}.`:`Ein Team, das es heute nicht mehr gibt. Es steht nur in der Saison ${esc(s.name)}.`,LOOKS:pickLook(look),
    HILFE:t&&!t.eigen?`Lässt du alle drei leer, zählt die App die eingetragenen Resultate.${auto}`:'Weisst du ihn nicht mehr, lass alle drei leer.',CTA:t?'Speichern':'Hinzufügen'});scrollTo(0,0);$('#close').onclick=()=>zurueck();
  const f=$('form').elements;f.tname.value=name;if(t?.fest)ZAHL.forEach((k,i)=>f[k].value=t.rec[i]);
  submit(async()=>{
    const n=f.tname.value.replace(/\s+/g,' ').trim(),z=ZAHL.map(k=>f[k].value.trim());
    if(n.length<2)return say(TXT.teamname);if(z.some(x=>x&&!/^\d{1,2}$/.test(x)))return say(TXT.record_falsch);
    const [a,b,c]=z.map(x=>x===''?null:+x),r=await rpc('save_season_team',{p_saison:s.id,p_team:t?.key??null,p_name:n,p_look:f.look.value,p_s:a,p_n:b,p_u:c});
    if(r!=='ok')return say(r==='team_gibt_es'?`In der Saison ${s.name} gibt es schon ein Team mit diesem Namen.`:TXT[r]||r);
    await neu();toast(t?'Gespeichert.':`${n} ist in der Saison ${s.name}.`);
    // das neue Team ist gleich offen, dann geht es mit dem MVP weiter
    if(!t)S.jt=daten()?.teams.find(x=>x.eigen&&x.name===n)?.key||null;zurueck(S.jt);
  });
}
