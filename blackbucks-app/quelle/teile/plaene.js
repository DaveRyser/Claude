// Trainingsordner, «Trainings» (ab Schritt 33): Trainings aus den Übungen zusammenstellen, teilen und auf dem Feld laufen lassen. Dazu Vorlagen und das Archiv mit Sternen.
// Planen dürfen Coaches und Admins. Wer einen Plan geteilt bekommt, sieht genau diesen, auch ohne Zugang zum Ordner. Das entscheidet die Datenbank.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,DAY,HM,iso,names,mine,main,head,back,root,sheet,group,v33} from './hilfe.js';
import {draw,load} from '../app.js';
import {paint} from './fotos.js';
import {starte,laeuft} from './feld.js';

export const darfPlaene=d=>(d.me.db||0)>=33&&(!!d.manages||d.me.plaene>0);
const P=()=>S.pl||(S.pl={liste:null,id:null,plan:null,alle:false,sort:'datum',auf:{},n:5});
const min=l=>l.reduce((a,x)=>a+x.m,0),M=n=>`${n} Minute${n===1?'':'n'}`,U=n=>`${n} Übung${n===1?'':'en'}`;
const tag=d=>`${DAY(d,{weekday:'short'})} ${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'long'})}`;
const weit=(d,m)=>new Date(new Date(d).getTime()+m*6e4);
const here=()=>S.view==='app'&&S.page==='ordner';
const WIDE='min(30px,6.8vw)';

export async function loadPlaene(){
  const p=P();try{const d=await rpc('plaene',{p_alle:p.alle});if(!d)return;const neu=JSON.stringify(d)!==JSON.stringify(p.liste);p.liste=d;if(neu&&here()&&S.oz?.pl&&p.id==null)draw();}catch(e){toast(why(e));}
}
async function loadPlan(id){
  const p=P();try{const d=await rpc('plan',{p_id:id});if(p.id!==id)return;if(!d){p.id=p.plan=null;toast(TXT.plan_weg);await loadPlaene();if(here())draw(true);return;}
    const neu=JSON.stringify(d)!==JSON.stringify(p.plan);p.plan=d;if(neu&&here())draw();}catch(e){toast(why(e));if(p.id===id&&!p.plan){p.id=null;if(here())draw(true);}}
}
// Von der Startseite oder der Trainingskarte direkt zum Plan
export function oeffne(id){const p=P();p.id=id;p.plan=null;p.ueb=null;S.page='ordner';S.oz={t:null,e:null,q:false,pl:true};draw(true);}

// ---- Bild einer Übung: ihr Foto, sonst ein Zeichen ----
const bild=u=>u?.bild?fill(T('pl-foto'),{PIC:u.bild}):T(u?'pl-ueb':'pl-block');
const sterne=n=>n==null?'':`<span class="pl-st" role="img" aria-label="${n} von 5 Sternen">${[1,2,3,4,5].map(i=>T(i<=n?'pl-voll':'pl-leer')).join('')}</span>`;

// ---- Liste ----
const zeile=p=>{const d=p.start,sub=[`${U(p.n)}, ${M(p.min)}`,p.teams.length?`${esc(names(p.teams))}${d&&new Date(d)>Date.now()?', '+HM(d):''}`:''].filter(Boolean).join('<br>');
  return fill(T(d?'pl-zeile':'pl-vorlage'),{ID:p.id,DOW:d?DAY(d,{weekday:'short'}):'',DAY:d?DAY(d,{day:'numeric'}):'',MON:d?DAY(d,{month:'short'}).replace('.',''):'',TITLE:esc(p.titel),SUB:sub,ST:sterne(p.sterne)});};
const frei=t=>fill(T('pl-frei'),{ID:t.id,DOW:DAY(t.starts_at,{weekday:'short'}),DAY:DAY(t.starts_at,{day:'numeric'}),MON:DAY(t.starts_at,{month:'short'}).replace('.',''),SUB:`${esc(names(t.teams))}, ${HM(t.starts_at)}`});
// höchstens n zeigen, der Rest lässt sich aufklappen
const teil=(k,titel,l,n,leer='')=>{const auf=P().auf[k],rest=l.length-n;return l.length?group(titel,(auf?l:l.slice(0,n)).join('')+(rest>0?fill(T('pl-mehr'),{K:k,EXP:!!auf,TEXT:auf?'Weniger anzeigen':`${rest} weitere${rest===1&&k!=='vorlagen'?'s':''} anzeigen`}):'')):leer;};
export function liste(seg){
  const p=P(),d=p.liste,edit=d?.edit;
  const kopf=head('Trainingsordner',edit?T('o-plus'):'','',WIDE);
  if(!d)return kopf+main(seg+'<p style="margin:0">Wird geladen …</p>',18);
  const jetzt=Date.now(),alle=d.plaene,an=alle.filter(x=>x.start&&new Date(x.ende)>jetzt),alt=alle.filter(x=>x.start&&new Date(x.ende)<=jetzt),vor=alle.filter(x=>x.vorlage);
  // Zwischen den geplanten stehen auch die nächsten eigenen Trainings, die noch keinen Plan haben
  const eigene=S.data.manages||[],ohne=(d.frei||[]).filter(t=>t.teams.some(k=>eigene.includes(k)&&(mine(S.data.me).includes(k)||!mine(S.data.me).length))).slice(0,4);
  const plan=[...an.map(x=>({t:x.start,h:zeile(x)})),...ohne.map(x=>({t:x.starts_at,h:frei(x)}))].sort((a,b)=>new Date(a.t)-new Date(b.t)).map(x=>x.h);
  return kopf+main(seg+teil('geplant','Geplant',plan,3,`<p style="margin:0;line-height:1.5">${edit?'Noch kein Training geplant. Tippe oben auf das Plus.':'Im Moment ist kein Training mit dir geteilt.'}</p>`)
    +(edit?teil('vorlagen','Vorlagen',vor.map(zeile),3,`<p style="margin:0;font-size:14.5px;line-height:1.5;color:#5A5A54">Speicherst du ein Training ohne Datum, ist es eine Vorlage.</p>`):'')+(alt.length||d.mehr?archiv(alt,d):''),28);
}
// Das Archiv ist zu, bis jemand es öffnet. Es zeigt die laufende und die letzte Saison, Admins holen unten auch ältere.
function archiv(l,d){
  const p=P(),auf=p.auf.archiv,s=p.sort==='sterne'?(a,b)=>(b.sterne??-1)-(a.sterne??-1)||new Date(b.start)-new Date(a.start):(a,b)=>new Date(b.start)-new Date(a.start),z=[...l].sort(s);
  const inhalt=()=>{const k=z.slice(0,p.n),rest=z.length-p.n;let war=null;
    return (z.length>1?fill(T('pl-sort'),{D:p.sort==='datum',S:p.sort==='sterne'}):'')+k.map(x=>{const t=p.alle&&p.sort==='datum'&&(x.saison||'')!==war?`<h3 class="pl-sa">${x.saison?'Saison '+esc(x.saison):'Diese und letzte Saison'}</h3>`:'';war=x.saison||'';return t+zeile(x);}).join('')
      +(rest>0?fill(T('pl-mehr'),{K:'n',EXP:false,TEXT:'Mehr anzeigen'}):'')+(d.mehr&&!p.alle?fill(T('pl-mehr'),{K:'alle',EXP:false,TEXT:'Ältere Saisons'}):'')||'<p style="margin:0;line-height:1.5">Noch leer.</p>';};
  return `<section class="pl-ar">${fill(T('pl-archiv'),{N:l.length?l.length:'',EXP:!!auf,CHEV:T(auf?'ev-up':'ev-down')})}${auf?`<div>${inhalt()}</div>`:''}</section>`;
}

// ---- Ein Plan ----
function teile(d){
  let s=0;return d.teile.map((x,i)=>{const z=d.start?HM(weit(d.start,s)):'';s+=x.m;return fill(T(x.u?'pl-teil':'pl-teil0'),{I:i,M:x.m,TITLE:esc(x.t),SUB:[z,x.n&&esc(x.n)].filter(Boolean).join(', '),BILD:bild(x.u)});}).join('');
}
export function seite(uebung){
  const p=P(),d=p.plan;if(!d)return back('Training')+main('<p style="margin:0">Wird geladen …</p>');
  if(p.ueb!=null&&d.teile[p.ueb]?.u)return uebung(d.teile[p.ueb].u);p.ueb=null;
  const s=min(d.teile),dauer=d.start?Math.round((new Date(d.ende)-new Date(d.start))/6e4):0,war=d.start&&new Date(d.start)<=Date.now(),vorbei=d.start&&new Date(d.ende)<Date.now();
  const sub=d.vorlage?'Vorlage':`${tag(d.start)}, ${HM(d.start)} bis ${HM(d.ende)}<br>${esc(names(d.teams))}${d.place?', '+esc(d.place):''}`;
  const knopf=d.vorlage?T('pl-nehmen'):d.teile.length&&!vorbei?fill(T('pl-start'),{TEXT:laeuft(d.id)?'Weiter':'Starten'}):'';
  return back(esc(d.titel),sub,d.titel.length>18?28:33,d.edit?T('o-pen'):'')+main(
    (war&&d.edit?fill(T('pl-werten'),{TEXT:d.sterne==null?'Wie war das Training?':d.sterne===1?'1 Stern':`${d.sterne} Sterne`,ITEMS:[1,2,3,4,5].map(n=>fill(T('pl-stern'),{N:n,ON:d.sterne>=n,LABEL:n===1?'1 Stern':n+' Sterne'})).join('')}):d.sterne!=null?`<p style="margin:0">${sterne(d.sterne)}</p>`:'')
    +(d.teile.length?`<section style="display:flex;flex-direction:column;gap:10px"><div class="pl-sum"><b>${M(s)}</b><span>${dauer?dauer>s?`${dauer-s} sind noch frei`:dauer<s?`${s-dauer} zu viel`:'passt genau':U(d.teile.length)}</span></div>${teile(d)}</section>`:`<p style="margin:0;line-height:1.5">Noch leer. ${d.edit?'Tippe oben auf den Stift und füge Übungen hinzu.':''}</p>`)
    +knopf+(d.edit&&!d.vorlage?leute(d):'')+(d.edit&&!d.vorlage?T('pl-kopie'):''),24);
}
// Teilen: Diese Personen sehen genau dieses Training und können es auch starten, zum Beispiel wenn der Coach nicht da ist
const leute=d=>group('Geteilt mit',(d.leute.length?`<div class="chips gross">${d.leute.map(x=>fill(T('pl-person'),{ID:x.id,NR:x.number??'–',NAME:esc(x.name)})).join('')}</div>`:'<p style="margin:0;font-size:14.5px;line-height:1.5;color:#5A5A54">Wer hier steht, sieht dieses Training im Ordner und kann es starten.</p>')+T('pl-dazu'));

const senden=(d,x={})=>rpc('save_plan',{p_id:d.id??null,p_titel:d.titel,p_training:d.training??null,p_teile:d.teile.map(t=>({u:t.u?.id??t.u??null,t:t.t,m:t.m,n:t.n||''})),p_leute:(d.leute||[]).map(l=>l.id),...x});
async function teileMit(d,l){
  try{const r=await senden(d,{p_leute:l});if(r.r!=='ok')toast(TXT[r.r]||r.r);}catch(e){toast(why(e));}await loadPlan(d.id);
}
export function bindPlaene(){
  const p=P(),d=p.plan;
  if(p.id==null){
    loadPlaene();
    $$('#app [data-pl]').forEach(b=>b.onclick=()=>{p.id=+b.dataset.pl;p.plan=null;p.ueb=null;draw(true);});
    $$('#app [data-plf]').forEach(b=>b.onclick=()=>formular(null,+b.dataset.plf));
    $$('#app [data-plm]').forEach(b=>b.onclick=()=>{const k=b.dataset.plm;if(k==='n')p.n+=10;else if(k==='alle'){p.alle=true;loadPlaene();}else p.auf[k]=!p.auf[k];draw();$(`[data-plm="${k}"]`)?.focus({preventScroll:true});});
    $$('#app [data-pls]').forEach(b=>b.onclick=()=>{p.sort=b.dataset.pls;draw();$(`[data-pls="${p.sort}"]`)?.focus({preventScroll:true});});
    if($('#pl-archiv'))$('#pl-archiv').onclick=()=>{p.auf.archiv=!p.auf.archiv;p.n=5;draw();$('#pl-archiv').focus({preventScroll:true});};
    if($('#o-plus'))$('#o-plus').onclick=()=>formular(null);
    return;
  }
  if(!d||d.id!==p.id){loadPlan(p.id);return;}
  if(p.ueb!=null)return;
  $$('#app [data-plu]').forEach(b=>b.onclick=()=>{p.ueb=+b.dataset.plu;draw(true);});
  if($('#o-pen'))$('#o-pen').onclick=()=>formular(d);
  if($('#pl-start'))$('#pl-start').onclick=()=>starte(d);
  if($('#pl-nehmen'))$('#pl-nehmen').onclick=()=>formular({...d,id:null,training:null,vorlage:false,leute:[]});
  if($('#pl-kopie'))$('#pl-kopie').onclick=async e=>{e.currentTarget.disabled=true;try{const r=await senden({...d,id:null},{p_training:null,p_leute:[]});toast(r.r==='ok'?'Als Vorlage gespeichert.':TXT[r.r]||r.r);}catch(x){toast(why(x));}if($('#pl-kopie'))$('#pl-kopie').disabled=false;};
  $$('#app [data-ste]').forEach(b=>b.onclick=async()=>{const n=+b.dataset.ste,neu=d.sterne===n?n-1:n;try{const r=await rpc('rate_plan',{p_id:d.id,p_sterne:neu});if(r!=='ok')toast(TXT[r]||r);else d.sterne=neu;}catch(e){toast(why(e));}draw();$(`[data-ste="${n}"]`)?.focus({preventScroll:true});});
  $$('#app [data-plw]').forEach(b=>b.onclick=()=>teileMit(d,d.leute.map(l=>l.id).filter(i=>i!==b.dataset.plw)));
  if($('#pl-dazu'))$('#pl-dazu').onclick=async e=>{
    const b=e.currentTarget;b.disabled=true;let l;try{l=await rpc('plan_namen')||[];}catch(x){return toast(why(x));}finally{b.disabled=false;}
    const da=d.leute.map(x=>x.id);l=l.filter(x=>!da.includes(x.id));
    sheet('Mit wem teilen?',T('pl-suche'),x=>teileMit(d,[...da,x.dataset.id]));
    const zeig=()=>{const q=$('#pl-q').value.trim().toLowerCase(),t=l.filter(x=>x.name.toLowerCase().includes(q)||String(x.number??'')===q);$('#pl-namen').innerHTML=t.slice(0,40).map(x=>fill(T('pl-name'),{ID:x.id,NR:x.number??'–',NAME:esc(x.name)})).join('')||'<p style="margin:4px;font-size:15px">Niemand gefunden.</p>';};
    $('#pl-q').oninput=zeig;zeig();
  };
}

// ---- Zusammenstellen ----
export async function formular(d,training){
  const p=P(),neu=d?.id==null;if(!p.liste){await loadPlaene();if(!p.liste)return;}
  const frei=p.liste.frei||[],ei=S.data.manages||[],mein=t=>t.teams.some(k=>mine(S.data.me).includes(k))?0:t.teams.some(k=>ei.includes(k))?1:2;
  const wahl=[...frei].sort((a,b)=>mein(a)-mein(b)||new Date(a.starts_at)-new Date(b.starts_at)),jetzig=d?.training?{id:d.training,teams:d.teams,starts_at:d.start,ends_at:d.ende}:null;
  const T_=t=>`${tag(t.starts_at)}, ${HM(t.starts_at)}, ${names(t.teams)}`,alle=[...jetzig?[jetzig]:[],...wahl];
  // Ist das Training gelöscht, behält der Plan sein Datum
  const ohne=d&&!neu&&d.start&&!d.training?`${tag(d.start)}, Training gelöscht`:'Ohne Datum, als Vorlage';
  S.view='form';hush();root.innerHTML=fill(T('t-plan'),{TITLE:neu?'Training planen':'Training ändern',OPTIONS:`<option value="">${esc(ohne)}</option>`+alle.map(t=>`<option value="${t.id}">${esc(T_(t))}</option>`).join(''),DEL:neu?'':T('pl-del')});scrollTo(0,0);
  const f=$('form').elements,box=$('#pl-rows');f.ptitel.value=d?.titel||'';f.ptraining.value=String(training??d?.training??(d?.vorlage||d&&!neu?'':wahl[0]?.id)??'');
  const stand=()=>{
    const t=alle.find(x=>String(x.id)===f.ptraining.value),start=t?.starts_at,dauer=t?Math.round((new Date(t.ends_at)-new Date(start))/6e4):0;let s=0;
    [...box.children].forEach((r,i,a)=>{const m=+r.querySelector('[name=m]').value||0;r.querySelector('.z').textContent=start?HM(weit(start,s)):'';s+=m;r.querySelector('.hoch').disabled=!i;r.querySelector('.runter').disabled=i===a.length-1;});
    $('#pl-summe').textContent=dauer?`${s} von ${M(dauer)}`:M(s);$('#pl-rest').textContent=!dauer?'':dauer>s?`${dauer-s} sind noch frei`:dauer<s?`${s-dauer} zu viel`:'passt genau';
    $('#pl-bar').style.width=dauer?Math.min(100,s/dauer*100)+'%':'0%';$('#pl-bar').style.background=dauer&&s>dauer?'#C2231B':'';$('#pl-balken').hidden=!dauer;
  };
  const reihe=(x,fokus)=>{
    if(box.children.length>=25)return toast('Mehr als 25 Teile sind nicht möglich.');
    box.insertAdjacentHTML('beforeend',fill(T(x.u?'pl-frow':'pl-frow0'),{TITLE:esc(x.t||''),BILD:bild(x.u)}));const r=box.lastElementChild;r.teil=x;r.querySelector('[name=m]').value=x.m;if(!x.u)r.querySelector('[name=t]').value=x.t||'';
    r.querySelector('.weg').onclick=()=>{r.remove();stand();$('#pl-neu').focus();};
    const tausch=(b,k)=>{const n=k<0?r.previousElementSibling:r.nextElementSibling;if(!n)return;k<0?n.before(r):n.after(r);stand();(b.disabled?r.querySelector(k<0?'.runter':'.hoch'):b).focus({preventScroll:true});r.scrollIntoView({block:'nearest'});};
    r.querySelector('.hoch').onclick=e=>tausch(e.currentTarget,-1);r.querySelector('.runter').onclick=e=>tausch(e.currentTarget,1);
    stand();paint();if(fokus)r.querySelector(x.u?'[name=m]':'[name=t]').focus();
  };
  (d?.teile||[]).forEach(x=>reihe(x));stand();$('form').addEventListener('input',stand);f.ptraining.onchange=stand;
  $('#pl-neu').onclick=()=>auswahl(u=>reihe({u,t:u.titel,m:10,n:''}));$('#pl-block').onclick=()=>reihe({u:null,t:'',m:5,n:''},true);
  $('#close').onclick=()=>{S.view='app';draw(true);};
  const lesen=()=>[...box.children].map(r=>({u:r.teil.u||null,t:(r.teil.u?r.teil.t:r.querySelector('[name=t]').value).trim(),m:Math.round(+r.querySelector('[name=m]').value),n:r.teil.n||''}));
  submit(async()=>{
    const titel=f.ptitel.value.trim(),l=lesen();if(titel.length<2)return say(TXT.titel);if(l.some(x=>!x.t))return say('Gib jedem eigenen Block einen Titel.');if(l.some(x=>!(x.m>=1&&x.m<=180)))return say('Jeder Teil dauert 1 bis 180 Minuten.');
    const r=await senden({id:neu?null:d.id,titel,teile:l,leute:d?.leute||[]},{p_training:f.ptraining.value?+f.ptraining.value:null});if(r.r!=='ok')return say(TXT[r.r]||r.r);
    S.view='app';p.id=r.id;p.plan=null;p.liste=null;await load(true);draw(true);toast('Gespeichert.');
  });
  if(!neu){
    const zeig=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>zeig(true);$('#del-no').onclick=()=>zeig(false);
    $('#del-1').onclick=async e=>{e.currentTarget.disabled=true;try{const r=await rpc('remove_plan',{p_id:d.id});if(r!=='ok'&&r!=='plan_weg'){say(TXT[r]||r);return;}S.view='app';p.id=p.plan=p.liste=null;await load(true);draw(true);toast('Gelöscht.');}catch(x){say(why(x));}finally{if($('#del-1'))$('#del-1').disabled=false;}};
  }
}
// Eine Übung aus dem Ordner wählen: zuerst das Thema, dann die Übung. Das Fenster bleibt offen, damit man gleich mehrere nehmen kann.
async function auswahl(nimm){
  sheet('Übung wählen','<div id="pl-aus"><p style="margin:4px">Wird geladen …</p></div>');const box=$('#pl-aus');let n=0;
  try{if(!S.ord)S.ord=await rpc('ordner');}catch(e){box.innerHTML=`<p style="margin:4px">${esc(why(e))}</p>`;return;}
  const th=S.ord?.themen||[],kids=id=>th.filter(t=>t.parent===id),q=t=>t.n+kids(t.id).reduce((a,k)=>a+k.n,0);
  const themen=()=>{box.innerHTML=th.filter(t=>t.parent==null&&q(t)).flatMap(t=>[...t.n||!kids(t.id).length?[t]:[],...kids(t.id).filter(k=>k.n)]).map(t=>{const o=th.find(x=>x.id===t.parent);return fill(T('pl-thema'),{ID:t.id,NAME:esc(o?`${o.name}: ${t.name}`:t.name),N:U(t.n)});}).join('')||'<p style="margin:4px;line-height:1.5">Im Ordner stehen noch keine Übungen.</p>';
    $$('#pl-aus [data-th]').forEach(b=>b.onclick=e=>{e.stopPropagation();uebungen(+b.dataset.th);});};
  const uebungen=async id=>{
    let l=S.ordT?.[id];if(!l){box.innerHTML='<p style="margin:4px">Wird geladen …</p>';try{l=(S.ordT||(S.ordT={}))[id]=await rpc('ordner_thema',{p_id:id})||[];}catch(e){toast(why(e));return themen();}if(!box.isConnected)return;}
    box.innerHTML=T('pl-zurueck')+l.map(u=>fill(T('pl-wahl'),{ID:u.id,NAME:esc(u.titel),BILD:bild(u)})).join('');paint();
    $('#pl-zurueck').onclick=e=>{e.stopPropagation();themen();};
    $$('#pl-aus [data-ue]').forEach(b=>b.onclick=e=>{e.stopPropagation();const u=l.find(x=>x.id===+b.dataset.ue);nimm(u);n++;b.classList.add('da');toast(`${u.titel} ist dabei.`);});
    box.closest('#sheet').querySelector('[data-close]').focus({preventScroll:true});
  };
  themen();
}
