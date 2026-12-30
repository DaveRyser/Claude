// Events ab Schritt 33: der Ablauf mit Zeiten, eine Abstimmung (zum Beispiel «Fährst du mit dem Bus?»), wer was gewählt hat, und die fertige Nachricht für WhatsApp.
import {angekommen} from './stimme.js';
import {$,$$,T,byId,esc,fill,aus,rpc,S,TXT,why,toast,say,datum,HM,iso,plus,mine,coachy,leitung,group,main,back,sheet,aufDeutsch,mitZahl,v33} from './hilfe.js';
import {draw,load} from '../app.js';
import {tiles} from './training.js';
import {meine} from './ref.js';
import {when} from './kalender.js';
import {POS} from './ref.js';

const tag=s=>datum(s+'T12:00Z');
const teamsOf=e=>e.teams||(e.team?[e.team]:null),ende=e=>e.last_day||iso(e.starts_at);
const siehtNamen=e=>coachy(S.data.me)||leitung(S.data)||!!e.extra?.namen;
// Die Zeilen vom Ablauf. Pfeift das Team am gleichen Tag, kommen diese Spiele von selbst dazu. Ohne eigene Zeilen gibt es keinen Ablauf.
export function zeilen(e){
  const p=e.extra?.plan||[];if(!p.length)return [];
  const ts=teamsOf(e),ref=(S.data.refs||[]).filter(r=>r.day===iso(e.starts_at)&&(!ts||ts.includes(r.team))).flatMap(r=>{const ich=meine(r);return r.games.map(g=>({z:g.at,t:'Wir refen',s:[g.name,...ich.filter(x=>x.g===g).map(x=>`Du bist ${POS[x.p-1]}`)].filter(Boolean).join('. '),ref:true}));});
  return [...p,...ref].map((x,i)=>({...x,i})).sort((a,b)=>a.z<b.z?-1:a.z>b.z?1:a.i-b.i);
}
export function abstimmung(e){
  const x=e.extra;if(!x?.frage)return '';
  const weg=e.mine===false,zu=!x.offen||weg,summe=x.zahlen.reduce((a,b)=>a+b,0)||1;
  const bis=x.bis&&tag(x.bis),sub=weg&&x.offen?'Du hast abgesagt.':!x.offen?e.member?'Die Abstimmung ist zu.':bis?`Offen bis ${bis}`:'Offen':bis?x.meine?`Ändern bis ${bis}`:`Abstimmen bis ${bis}`:x.meine?'Du kannst deine Antwort noch ändern.':'Wähle deine Antwort.';
  return fill(T('fr-box'),{FRAGE:esc(x.frage),SUB:sub,ITEMS:x.antworten.map((a,i)=>aus(fill(T('fr-w'),{ID:e.id,I:i+1,ON:x.meine===i+1&&!weg,PCT:Math.round(x.zahlen[i]/summe*100),TEXT:esc(a),N:x.zahlen[i]}),zu)).join(''),MEHR:siehtNamen(e)?fill(T('fr-mehr'),{ID:e.id}):''});
}
// Was in der offenen Karte unter dem Text steht
export const extraHtml=e=>{const z=zeilen(e);return (z.length?fill(T('ab-box'),{ROWS:z.map(r=>fill(T('ab-row'),{Z:r.z,TEXT:esc(r.t),SUB:r.s?`<small>${esc(r.s)}</small>`:'',ICON:r.ref?T('ab-ref'):''})).join('')}):'')+(e.cancelled?'':abstimmung(e));};
// Auf der geschlossenen Karte: Hier fehlt noch deine Stimme
export const offen=e=>!!(e.extra?.frage&&e.extra.offen&&!e.extra.meine&&e.mine!==false&&!e.cancelled);
export const waKnopf=e=>v33()&&e.can&&!e.cancelled?fill(T('ab-wa'),{ID:e.id}):'';

export function bindExtra(){
  $$('#app [data-fw]').forEach(b=>b.onclick=async()=>{
    const id=+b.dataset.id,n=+b.dataset.fw,e=S.data.events.find(x=>x.id===id),neu=e?.extra?.meine===n?null:n;$$(`#app [data-fw][data-id="${id}"]`).forEach(x=>x.disabled=true);
    try{await angekommen('e'+id);const r=await rpc('vote_frage',{p_id:id,p_antwort:neu});if(r!=='ok')toast(TXT[r]||r);}catch(x){toast(why(x));}
    S.shown='';await load(true);if(!S.shown&&S.view==='app')draw();byId(`fw${id}-${n}`)?.focus({preventScroll:true});
  });
  $$('#app [data-frl]').forEach(b=>b.onclick=()=>{S.page='kalender';S.cal='events';S.who={id:+b.dataset.frl,frage:true};draw(true);});
  $$('#app [data-wat]').forEach(b=>b.onclick=()=>nachricht(S.data.events.find(e=>e.id===+b.dataset.wat)));
}

// ---- Wer hat was gewählt? ----
export function frageSeite(e){
  const w=S.who,x=e.extra,l=w.leute?.leute;
  const teil=(t,a)=>a.length?group(mitZahl(esc(t),a.length),`<div class="chips gross">${tiles(a)}</div>`):'';
  const offene=l?.filter(p=>!p.a)||[],body=!l?'<p style="margin:0">Wird geladen …</p>':x.antworten.map((a,i)=>teil(a,l.filter(p=>p.a===i+1))).join('')+teil('Noch keine Antwort',offene)||'<p style="margin:0;line-height:1.5">Noch hat niemand abgestimmt.</p>';
  return back(esc(x.frage),e.last_day?`${esc(e.title)}, ${when(e)}`:`${esc(e.title)} am ${when(e)}`,x.frage.length>28?26:31)+main(body+(l?.some(p=>p.a)?T('fr-teilen'):''));
}
export async function bindFrage(e){
  const w=S.who,key=JSON.stringify(e.extra);
  if($('#fr-teilen'))$('#fr-teilen').onclick=()=>teilen(aufDeutsch(()=>[`*${e.extra.frage}*`,`${e.title}, ${when(e)}`,...e.extra.antworten.map((a,i)=>{const n=w.leute.leute.filter(p=>p.a===i+1);return `\n${a}: ${n.length}${n.length?'\n'+n.map(p=>p.name).join('\n'):''}`;})].join('\n')));
  if(w.key===key)return;w.key=key;
  try{w.leute=await rpc('frage_leute',{p_id:e.id})||{leute:[]};if(S.who===w&&S.view==='app'&&S.page==='kalender')draw();}catch(x){w.key=null;toast(why(x));}
}

// ---- Fertige Texte für den Gruppenchat ----
const APP=()=>location.origin+location.pathname.replace(/index\.html$/,'');
export function text(e){
  const x=e.extra||{},z=zeilen(e),heute=iso(Date.now()),U=e.signup_until;
  const l=[`*${e.title}*`,when(e),e.place];
  if(e.about)l.push('',e.about.trim());
  // Pfeift das Team, steht in der Gruppe nur «Wir refen». Wer welche Position hat, sieht jede Person bei sich in der App.
  if(z.length)l.push('','*Ablauf*',...new Set(z.map(r=>`${r.z} ${r.t}`)));
  if(x.frage&&x.offen)l.push('',`*${x.frage}*`,x.antworten.join(' / '));
  // «Melde dich bis Mi 6. Januar an und stimm ab.» Das zweite Datum steht nur da, wenn es ein anderes ist.
  const wann=d=>d===heute?'heute noch ':`bis ${tag(d)} `,an=U&&e.open,ab=x.frage&&x.offen;
  const tun=[an?`melde dich ${wann(U)}an`:'',ab?`stimm ${x.bis&&!(an&&x.bis===U)?wann(x.bis):''}ab`:''].filter(Boolean).join(' und ');
  l.push('',tun?`${tun[0].toUpperCase()+tun.slice(1)}, hier in der App:`:'Alle Infos findest du in der App:',APP());
  return l.join('\n');
}
// Zeigt den Text, zum Anpassen, Kopieren oder direkt in WhatsApp öffnen
export function teilen(t,titel='Nachricht für die Gruppe'){
  sheet(titel,T('wa-sheet'));const f=$('#wa-text');f.value=t;f.style.height='auto';f.style.height=Math.min(f.scrollHeight+4,innerHeight*.46)+'px';
  const link=()=>$('#wa-auf').href='https://wa.me/?text='+encodeURIComponent(f.value);f.oninput=link;link();
  $('#wa-kopie').onclick=async()=>{try{await navigator.clipboard.writeText(f.value);toast('Kopiert. Jetzt in der Gruppe einfügen.');}catch(e){f.focus();f.select();toast('Der Text ist markiert. Tippe auf «Kopieren».');}};
}
export const nachricht=e=>teilen(aufDeutsch(()=>text(e))); // die Gruppe liest deutsch

// ---- Im Formular: Ablauf und Abstimmung ----
export const formTeil=()=>v33()?T('ab-form'):'';
export function bindForm(e,f){
  if(!$('#ab-rows'))return null;
  const x=e?.extra||{},rows=$('#ab-rows'),ans=$('#fr-rows');
  const zeile=(z='',t='',fokus)=>{
    if(rows.children.length>=20)return toast('Mehr als 20 Zeilen sind nicht möglich.');
    rows.insertAdjacentHTML('beforeend',T('ab-frow'));const r=rows.lastElementChild,[a,b]=r.querySelectorAll('input');a.value=z;b.value=t;
    r.querySelector('button').onclick=()=>{r.remove();stand();$('#ab-neu').focus();};stand();if(fokus)(z?b:a).focus();
  };
  const antwort=(t='',fokus)=>{
    if(ans.children.length>=6)return toast('Mehr als 6 Antworten sind nicht möglich.');
    ans.insertAdjacentHTML('beforeend',T('fr-frow'));const r=ans.lastElementChild,i=r.querySelector('input');i.value=t;r.querySelector('button').onclick=()=>{r.remove();stand();$('#fr-neu').focus();};stand();if(fokus)i.focus();
  };
  // unter zwei Antworten gibt es nichts zu wählen, darum lassen sich die letzten zwei nicht entfernen
  const stand=()=>{$('#ab-neu span').textContent=rows.children.length?'Zeile hinzufügen':'Ablauf hinzufügen';[...ans.children].forEach((r,i)=>{r.querySelector('input').setAttribute('aria-label',`Antwort ${i+1}`);r.querySelector('button').hidden=ans.children.length<3;});};
  (x.plan||[]).forEach(r=>zeile(r.z,r.t));(x.frage?x.antworten:[/*de*/'Ja',/*de*/'Nein']).forEach(a=>antwort(a));stand();
  $('#ab-neu').onclick=()=>{if(rows.children.length)return zeile('','',true);zeile('','',false);if(f.time.value)zeile(f.time.value,'Beginn');rows.querySelector('input').focus();};
  $('#fr-neu').onclick=()=>antwort('',true);
  f.fron.checked=!!x.frage;f.frage.value=x.frage||'';f.frbis.value=x.bis||'';f.frnamen.checked=!!x.namen;
  const box=()=>{$('#fr-box').hidden=!f.fron.checked;const d=f.day.value,n=$('#fr-neuefrage');n.hidden=!(x.frage&&f.frage.value.trim()!==x.frage&&x.zahlen.some(Boolean));if(f.fron.checked&&!f.frbis.value&&d&&!x.frage){const h=iso(Date.now()),u=plus(d,-2);f.frbis.value=u<h?(d<h?'':d):u;}f.frbis.max=(f.multi.checked&&f.last.value)||d;};
  f.fron.addEventListener('change',()=>{box();if(f.fron.checked&&!f.frage.value)f.frage.focus();});$('form').addEventListener('input',box);box();
  return {
    // liest beides aus dem Formular. Etwas fehlt: gibt den Hinweis zurück, statt zu speichern
    lesen(){
      const plan=[...rows.children].map(r=>[...r.querySelectorAll('input')].map(i=>i.value.trim())).filter(r=>r[0]||r[1]);
      if(plan.some(r=>!r[0]||!r[1]))return {fehler:'Fülle beim Ablauf in jeder Zeile Zeit und Text aus.'};
      const on=f.fron.checked,a=[...ans.querySelectorAll('input')].map(i=>i.value.trim()).filter(Boolean),fr=f.frage.value.trim();
      if(on&&fr.length<2)return {fehler:'Gib bei der Abstimmung eine Frage ein.'};if(on&&(a.length<2||new Set(a.map(y=>y.toLowerCase())).size<a.length))return {fehler:TXT.antworten};
      const d=f.day.value,letzter=f.multi.checked&&f.last.value||d;if(on&&f.frbis.value>letzter)return {fehler:'«Abstimmen bis» darf nicht nach dem Event liegen.'};
      return {p_plan:plan.map(([z,t])=>({z,t})),p_frage:on?fr:null,p_antworten:on?a:[],p_bis:on&&f.frbis.value||null,p_namen:on&&f.frnamen.checked};
    },
    async speichern(id){
      const d=this.lesen(),leer=!d.p_plan.length&&!d.p_frage;if(leer&&!e?.extra)return 'ok';
      return rpc('save_ablauf',{p_id:id,...d});
    }};
}
