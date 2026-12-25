// Balken «Saison» (ab Schritt 28): wo wir gerade stehen und die Abschnitte mit ihren Daten. Eintragen und ändern können alle Admins.
// Balken «Alle Saisons»: die Jahre mit Teams und Stats. Was vor der laufenden Saison liegt, bearbeiten nur Globaladmins und ab Schritt 30 Sportverantwortliche. Admins und Vorstand sehen das Gleiche ohne Buttons.
import {$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,sheet,root,DAY,iso,weekday,PHASE,abschnitt,chef,v30} from './hilfe.js';
import {draw,load} from '../app.js';
import {jahre,bindJahre,loadJahre} from './jahre.js';

const noon=s=>s+'T12:00Z',lang=s=>`${DAY(noon(s),{day:'numeric'})}. ${DAY(noon(s),{month:'long',year:'numeric'})}`,tag=t=>lang(iso(t));
const FELD=[['ab','off'],['pre','pre'],['saison','saison'],['pause','pause'],['weiter','weiter'],['playoffs','playoffs']];
const wert=(s,f)=>f==='ab'?iso(s.ab):s[f];
const geplant=()=>S.jl.slice(0,Math.max(0,S.jl.findIndex(s=>s.jetzt))),laeuft=()=>S.jl.find(s=>s.jetzt);
// 2026 → 2027. Hat die laufende Saison einen anderen Namen, das nächste Jahr, das noch frei ist.
const naechstes=()=>{const j=Math.max(...S.jl.map(s=>/^\d{4}$/.test(s.name)?+s.name:0));return String(j?j+1:+iso(Date.now()).slice(0,4)+1);};

const warten='<p style="margin:6px 2px 10px">Wird geladen …</p>';
export function saisonTeil(admin){
  if(!S.jl)return warten;
  const s=laeuft(),plan=geplant(),i=FELD.findIndex(([,p])=>p===s.phase);
  const zeit=s.phasen?FELD.map(([f,p],n)=>`<div class="${n<i?'war':n===i?'ist':''}"${n===i?' aria-current="step"':''}><i></i><span>${PHASE[p]}</span><b>${wert(s,f)?lang(wert(s,f)):'noch offen'}</b></div>`).join('')
    :`<p>Seit ${tag(s.ab)}. Für diese Saison sind keine Abschnitte eingetragen.</p>`;
  return `<div class="zs-l">${fill(T('zs'),{TITLE:s.phase?esc(abschnitt(s)):'Saison '+esc(s.name),ZEIT:zeit})}${
    admin?plan.map(p=>fill(T('zs-plan'),{ID:p.id,NAME:esc(p.name),AB:tag(p.ab)})).join('')
      +(s.phase==='playoffs'&&!plan.length?fill(T('zs-ende'),{NAME:esc(s.name),NEU:naechstes()}):'')+(plan.length?'':T('zs-neu'))+fill(T('zs-aendern'),{NAME:esc(s.name)})
      :plan.map(p=>`<p class="fein">Die Saison ${esc(p.name)} beginnt am ${tag(p.ab)}.</p>`).join('')}</div>`;
}
export const alleTeil=()=>!S.jl?warten:`<div class="zs-l">${jahre(chef(S.data))}${chef(S.data)?T('zs-frueher'):`<p class="fein" style="margin:0 2px">${v30()?'Alte Saisons bearbeiten nur Globaladmins und Sportverantwortliche.':'Alte Saisons bearbeitet nur ein Globaladmin.'}</p>`}</div>`;
export function bindSaisons(){
  if(!S.jl)return;
  if($('#s-neu'))$('#s-neu').onclick=()=>seasonForm(null);
  if($('#s-edit'))$('#s-edit').onclick=()=>seasonForm(laeuft());
  if($('#s-frueher'))$('#s-frueher').onclick=()=>seasonForm(null,true);
  document.querySelectorAll('#app [data-plan]').forEach(b=>b.onclick=()=>seasonForm(S.jl.find(s=>s.id===+b.dataset.plan)));
  if(S.bar==='saisons')bindJahre(chef(S.data));
}
// ---- Eintragen und ändern: das Jahr und sechs Startdaten. Leer heisst «noch offen». ----
// frueher: eine Saison von vor der laufenden, zum Beispiel um ihren MVP nachzutragen. Von ihr braucht es nur den Start.
function seasonForm(s,frueher){
  const alt=laeuft(),erster=iso(alt.ab),vorbei=!!frueher||!!s&&!s.jetzt&&s.ab<alt.ab;
  // zurück an die Stelle, von der man kam, oder zu der Saison, die eben dazugekommen ist
  const zurueck=id=>{S.view='app';draw(true);const z=byId(id||(vorbei?s?'s-alt':'s-frueher':!s?'s-neu':s.jetzt?'s-edit':'s-plan'));(S.bar==='saisons'&&z||byId('b-'+S.bar))?.scrollIntoView({block:S.bar==='saisons'?'center':'start'});z?.focus({preventScroll:true});};
  S.view='form';hush();root.innerHTML=fill(T('t-saison'),{TITLE:s?`Saison ${esc(s.name)}`:vorbei?'Frühere Saison':'Neue Saison',CTA:s?'Speichern':'Saison eintragen',FRAGE:vorbei?'Wann hat sie begonnen?':'Wann beginnt was?',HILFE:vorbei?'Alles ab diesem Tag zählt zu dieser Saison, bis die nächste beginnt. In der Übersicht kannst du danach bei jedem Team den MVP und die besten Spieler eintragen.':T('hilfe-saison'),
    DELETE:s?.weg?fill(T('del-saison'),{WAS:vorbei?'Der MVP und die besten Spieler, die für diese Saison eingetragen sind, werden mitgelöscht. Trainings, Spiele und Stats bleiben.':'Was seit ihrem Start war, zählt danach wieder zur Saison davor. Trainings, Spiele und Stats bleiben.'}):''});scrollTo(0,0);$('#close').onclick=()=>zurueck();
  const f=$('form').elements;f.jahr.value=s?s.name:vorbei?Math.min(...S.jl.map(s=>/^\d{4}$/.test(s.name)?+s.name:9999),+iso(alt.ab).slice(0,4)+1)-1:naechstes();
  if(s)for(const [k] of FELD)f[k].value=wert(s,k)||'';
  if(vorbei)for(const [k] of FELD)if(k!=='ab')f[k].closest('.sf>div').hidden=!f[k].value;
  const davor=()=>!s&&f.ab.value&&f.ab.value<erster; // auch wenn jemand sie über «Neue Saison» einträgt
  const falsch=()=>vorbei&&!s&&!davor()?`Die Saison ${alt.name} hat am ${lang(erster)} begonnen. Eine frühere Saison beginnt vor diesem Tag.`:'';
  const upd=()=>{
    for(const [k] of FELD)byId('h-'+k).textContent=f[k].value?weekday(f[k].value):'noch offen';
    const n=f.jahr.value.trim(),heute=iso(Date.now()),ab=f.ab.value,war=s&&iso(s.ab);
    const w=byId('h-was');w.textContent=!ab?'':falsch()||(davor()?`Die Saison ${n} kommt zu den früheren Saisons. An der Saison ${alt.name} ändert sich nichts.`:ab>heute?`Bis dahin läuft die Saison ${s?.jetzt?'davor':alt.name}. Am ${lang(ab)} beginnt die Saison ${n} von selbst, und alles zählt neu.`:s?ab===war?'':`Dann zählt alles ab dem ${lang(ab)} zur Saison ${n}.`:`Ab dem ${lang(ab)} zählt alles zur Saison ${n}. Die Saison ${alt.name} ist damit zu Ende.`);w.hidden=!w.textContent;
  };
  $('form').oninput=upd;upd();
  const sichern=async()=>{
    const n=f.jahr.value.trim(),v=k=>f[k].value||null,b=$('form [type=submit]');b.disabled=true;say('');
    try{
      const r=await rpc('save_season',{p_id:s?.id??null,p_name:n,p_ab:v('ab'),p_pre:v('pre'),p_saison:v('saison'),p_pause:v('pause'),p_weiter:v('weiter'),p_playoffs:v('playoffs')});
      if(r!=='ok')return say(TXT[r]||r);
      const ab=f.ab.value,war=davor();S.sai=S.saK=S.stats=S.zahlen=null;await loadJahre();const neu=war&&S.jl.find(x=>x.name===n)?.id;if(neu){S.ja=neu;S.bar='saisons';}await load(true);toast(s?'Gespeichert.':war?`Die Saison ${n} ist eingetragen.`:ab>iso(Date.now())?`Eingetragen. Die Saison ${n} beginnt am ${lang(ab)}.`:`Die Saison ${n} läuft.`);zurueck(neu&&'jr-'+neu);
    }catch(x){say(why(x));}finally{b.disabled=false;}
  };
  submit(async()=>{
    const n=f.jahr.value.trim(),d=FELD.map(([k])=>f[k].value);
    // Eine Saison mit eigenem Namen aus Schritt 27 kann ihn behalten oder ein Jahr bekommen
    if(!/^\d{4}$/.test(n)&&n!==s?.name)return say(TXT.saison_jahr);if(!d[0])return say(vorbei?'Trage ein, wann die Saison begonnen hat.':TXT.saison_start);if(falsch())return say(falsch());
    if(davor()&&!chef(S.data))return say(v30()?'Eine frühere Saison tragen nur Globaladmins und Sportverantwortliche ein.':'Eine frühere Saison trägt nur ein Globaladmin ein.');
    const l=d.filter(Boolean);if(l.some((x,i)=>i&&x<=l[i-1]))return say(TXT.saison_folge);
    // Beginnt sie sofort, stehen alle wieder auf 0. Das fragt die App nochmals nach.
    if(!s&&!davor()&&d[0]<=iso(Date.now()))return sheet(`Saison ${esc(n)} beginnen?`,fill(T('zs-sure'),{NAME:esc(n),ALT:esc(alt.name),AB:lang(d[0])}),b=>b.id==='s-yes'&&sichern());
    await sichern();
  });
  if($('#del-t')){
    const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
    $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');
      try{const r=await rpc('remove_season',{p_id:s.id});if(r!=='ok')say(TXT[r]||r);else{S.sai=S.saK=S.stats=S.zahlen=null;S.ja=null;await loadJahre();await load(true);toast(`Die Saison ${s.name} ist gelöscht.`);s=null;zurueck();return;}}catch(x){say(why(x));}b.disabled=false;};
  }
}
