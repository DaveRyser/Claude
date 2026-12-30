// Kalender: Events nach Monat, «Wer kommt?» und Kurse. Die Karten stehen auch auf der Startseite. Die Formulare sind in formulare.js.
import {stimme} from './stimme.js';
import {v33,halte,$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,DAY,TAG,datum,HM,iso,JOBS,RED,GREEN,GOLD,teams,teamOf,names,mine,boss,coachy,leitung,list,group,main,head,back,sheet,linked,mitZahl} from './hilfe.js';
import {draw,load} from '../app.js';
import {edit as training,manages,tiles,months} from './training.js';
import {person,late} from './personen.js';
import {eventForm,courseForm,pageForm,JS} from './formulare.js';
import {page,blocks,canEdit,editPage} from './bausteine.js';
import {pic} from './bilder.js';
import {anfang} from './sprache.js';
import {tidy} from './fotos.js';
import {spiele,spieleText} from './spiele.js';
import {calBtn,download,loadDownload,bindDownload} from './ics.js';
import {wahlBox,bindWahl} from './mvp.js';
import {punkt} from './neues.js';
import {filmOeffnen} from './lernen.js';
import {extraHtml,abstimmung,offen,waKnopf,bindExtra,frageSeite,bindFrage} from './ablauf.js';
import {fan,bindFan} from './fan.js';

// So 21. März, 09:30 oder 10. bis 11. April, 09:00. Steht die Zeit noch nicht fest (00:00), nur das Datum.
const hm=d=>HM(d)==='00:00'?'':', '+HM(d);
const noon=s=>s+'T12:00Z',long=d=>datum(d);
export const when=e=>{const a=e.starts_at,b=e.last_day&&noon(e.last_day),M=d=>DAY(d,{month:'long'});return (b?/*@tage*/`${TAG(a)}${M(a)===M(b)?'':' '+M(a)} bis ${datum(b,'long','')}`:long(a))+hm(a);};
const until=e=>(e.signup_until===iso(Date.now())?'heute':long(noon(e.signup_until)))+(e.signup_until===iso(e.starts_at)?hm(e.starts_at):'');
const many=()=>leitung(S.data)||mine(S.data.me).length>1; // mehrere Teams im Blick: dann steht das Team auf der Karte
// Bild eines Events: eigenes Foto oder eines der Bilder der App, passend zu Verein oder Team
export {pic};
// Mitglieder sehen nur, wer dabei ist. Wer abgesagt oder nicht geantwortet hat, sehen Coaches, Admins und Vorstand (ab Schritt 30 schickt die Datenbank es den anderen gar nicht).
const siehtAlle=()=>coachy(S.data.me)||leitung(S.data);

// Was auf jeder Karte gleich ist, ob klein oder gross
// die Teams eines Events. Leer heisst ganzer Verein. Vor Schritt 10 gibt es nur eines.
export const teamsOf=e=>e.teams||(e.team?[e.team]:null);
function parts(e,big){
  const ts=teamsOf(e),key=ts?.find(k=>mine(S.data.me).includes(k))??e.team,sign=!!e.signup_until,vote=sign&&e.member,off=e.cancelled,v=off||!vote||e.mine==null?2:+e.mine,who=e.can||!e.member;
  const res=spieleText(e),hint=off?['abgesagt',big?'#FF9C94':RED]:res?[esc(res)]:!sign?null:who&&!big?[`${e.yes} dabei`]:e.open?[v===2?`Anmelden bis ${until(e)}`:`Ändern bis ${until(e)}`]:v===2&&vote&&e.before_start?['Anmeldung vorbei']:null;
  // Lange Wörter wie «Trainingsweekend» brauchen eine Stelle, an der sie getrennt werden dürfen, sonst liegt der Pfeil daneben auf dem Wort
  return {ID:e.id,TITLE:esc(e.title).replace(/(Trainings|Vereins|Mitglieder|Helfer|Sommer|Winter|Saison)(?=[a-zäöü]{5})/g,'$1&shy;'),PLACE:esc(e.place),TIME:when(e),COL:off?RED:!sign?'#000':[RED,GREEN,GOLD][v],
    TEAM:many()&&ts?fill(T('ev-team'),{NAME:esc(names(ts))}):'',HINT:(hint?fill(T('ev-hint'),{TEXT:hint[0],FG:hint[1]||(big?'#D4D4CE':'inherit')}):'')+(offen(e)?fill(T('ev-hint'),{TEXT:'Abstimmung offen',FG:big?'#FF9C94':RED}):''),
    VOTE:vote?fill(T(`${big?'gb':'g'}-${v}-${e.open?0:1}`),{ID:e.id}):'',late:vote&&!off&&!e.open&&e.before_start&&!e.can?late(key,`${e.title} am ${long(e.starts_at)}`):'',vote};
}
export function card(e){
  const o=parts(e),open=S.ev===e.id,sign=!!e.signup_until;
  const acts=e.can&&S.eask!==e.id?['ev-edit',e.cancelled?'ev-undo':e.before_start&&'ev-cancel'].filter(Boolean).map(k=>fill(T(k),o)).join(''):'';
  const closes=!sign||e.cancelled||!e.before_start?'':e.open?e.can||!e.member?`Die Anmeldung ist offen bis ${until(e)}.`:'':'Die Anmeldung ist geschlossen.';
  const txt=[e.about&&`<div class="ev-t">${linked(e.about)}</div>`,closes&&`<p>${closes}</p>`].filter(Boolean).join('')||(sign?'':'<p>Mehr Infos gibt es noch nicht.</p>');
  // In meinen Kalender: solange das Event nicht abgesagt und nicht vorbei ist
  const cal=!e.cancelled&&(e.last_day||iso(e.starts_at))>=iso(Date.now())?`<div style="margin-top:${sign?8:2}px">${calBtn('e'+e.id)}</div>`:'';
  const body=open?fill(T('ev-open'),{TEXT:txt+extraHtml(e),NUMS:sign&&!e.cancelled?fill(T(siehtAlle()?'ev-nums':'ev-wer'),{ID:e.id,YES:e.yes,NO:e.no,WAIT:e.wait}):'',CAL:(e.cancelled?'':spiele(e))+cal+waKnopf(e),ACTS:S.eask===e.id?fill(T('ev-sure'),o):acts&&fill(T('ev-row'),{ACTS:acts})}):'';
  return fill(T('ev-'+(o.vote?1:0)),{...o,PIC:punkt('e'+e.id,pic(e,68)),CHEV:T(open?'ev-up':'ev-down'),EXP:open,BODY:o.late+wahlBox(e)+body+(e.film&&!e.cancelled&&(e.member||e.can)?fill(T('ev-film'),{ID:e.id}):'')});
}
// Die grosse Karte auf dem Start klappt nicht auf, sie führt in den Kalender. Nur die Frage zeigt sie, gleich nach der Zusage (answer).
export const bigCard=e=>{const o=parts(e,true);return fill(T('ev-big'),{...o,PIC:punkt('e'+e.id,pic(e,104)),BODY:(o.late&&`<div class="hell">${o.late}</div>`)+(e.cancelled?'':(S.ev===e.id&&e.extra?.frage?`<div class="ab-gross">${abstimmung(e)}</div>`:'')+spiele(e,true))});};

const find=id=>S.data.events?.find(e=>e.id===id);
export function bindEvents(){
  $$('#app [data-ev]').forEach(b=>b.onclick=()=>halte(b,()=>{const id=+b.dataset.ev;S.ev=S.ev===id?null:id;S.eask=null;draw();}));
  $$('#app [data-g]').forEach(b=>b.onclick=()=>answer(b,+b.dataset.id,b.dataset.g==='1'));
  $$('#app [data-wer]').forEach(b=>b.onclick=()=>{S.page='kalender';S.cal='events';S.who={id:+b.dataset.wer};draw(true);});
  if($('#big'))$('#big').onclick=()=>{S.page='kalender';S.cal='events';S.ev=+$('#big').dataset.big;draw(true);show(S.ev);};
  $$('#app [data-eact]').forEach(b=>b.onclick=()=>{const id=+b.dataset.id,k=b.dataset.eact;
    if(k==='fragen'){S.eask=id;draw();byId('ez'+id)?.focus();}
    else if(k==='zurueck'){S.eask=null;draw();byId('en'+id)?.focus();}
    else if(k==='aendern')eventForm(find(id));
    else{b.disabled=true;cancel(id,k==='absagen');}});
  bindWahl();bindExtra();
  $$('#app [data-evf]').forEach(b=>b.onclick=()=>filmOeffnen(+b.dataset.evf));
}
export const show=id=>byId('e'+id)?.scrollIntoView({block:'center'});
// Zu- oder absagen. Hat das Event eine Frage, die diese Person noch nicht beantwortet hat, klappt die Karte nach der Zusage von selbst auf. Nach einer Absage bleibt alles, wie es ist.
async function answer(b,id,c){
  const fertig=stimme('e'+id,c),e=find(id),auf=c&&e&&offen(e)&&S.ev!==id&&S.view==='app';
  if(auf){halte(b,()=>{S.ev=id;S.eask=null;draw();});zurFrage(id);}
  // hat das Speichern nicht geklappt, geht die Karte wieder zu
  if(!await fertig&&auf&&S.ev===id){S.ev=null;if(S.view==='app')draw();}
}
// Steckt die Frage unten hinter den Reitern, rückt sie ins Bild. Die Karte bleibt dabei von oben an zu sehen.
function zurFrage(id){
  const f=byId(`fw${id}-1`)?.closest('.ab');if(!f)return;
  const tief=f.getBoundingClientRect().bottom+14-$('#nav').getBoundingClientRect().top,oben=f.closest('article').getBoundingClientRect().top-14;
  if(tief>0)scrollBy({top:Math.min(tief,Math.max(0,oben)),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
async function cancel(id,on){
  try{const r=await rpc('cancel_event',{p_id:id,p_on:on});toast(r==='ok'?on?/*de*/'Abgesagt. Alle sehen es in der App.':/*de*/'Absage zurückgenommen.':TXT[r]||r);}catch(e){toast(why(e));}
  S.eask=null;S.shown='';await load(true);if(!S.shown&&S.view==='app')draw();
}

// ---- Seiten ----------------------------------------------------------------------------------
// Events erstellen: Coaches für ihre Teams, Admins und Vorstand für alle
const planen=()=>manages().length>0||leitung(S.data);
function events(){
  const l=S.data.events;
  return l.length?months(l,card):fill(T('soon-kalender'),{TEXT:planen()?'Tippe oben auf das Plus, um das erste zu erstellen.':'Hier stehen bald Gamedays und andere Events.'});
}
function people(e){
  const l=S.who.list?.filter(p=>siehtAlle()||p.coming===true),part=(t,a)=>a.length?group(mitZahl(t,a.length),`<div class="chips gross">${tiles(a)}</div>`):'';
  return back('Wer kommt?',e.last_day?`${esc(e.title)}, ${when(e)}`:`${esc(e.title)} am ${when(e)}`)+main(l?part(/*@liste*/'Dabei',l.filter(p=>p.coming===true))+part(/*@liste*/'Nicht dabei',l.filter(p=>p.coming===false))+part('Noch keine Antwort',l.filter(p=>p.coming==null))||'<p style="margin:0;line-height:1.5">Noch hat sich niemand angemeldet.</p>':'<p style="margin:0">Wird geladen …</p>');
}
async function fetchPeople(e){
  const w=S.who,key=[e.yes,e.no,e.wait].join();if(w.key===key)return;w.key=key;
  try{w.list=await rpc('event_people',{p_event:e.id});if(S.who===w&&S.view==='app'&&S.page==='kalender')draw();}catch(x){w.key=null;toast(why(x));}
}
const jsPage=()=>({...JS,...S.kurse?.pages?.js}),txt=t=>t?fill(T('k-text'),{TEXT:linked(t)}):'';
const admin=(...l)=>leitung(S.data)?`<div style="display:flex;flex-wrap:wrap;gap:0 24px;margin:-10px 0">${l.join('')}</div>`:'';
function ref(){
  const p=page('ref'),need=+p.need||0,bars=teams().filter(t=>need&&Number.isInteger(p.have?.[t.key])).map(t=>fill(T('k-bar'),{NAME:esc(t.name),A:p.have[t.key],B:need,PCT:Math.max(8,Math.min(100,p.have[t.key]/need*100))})).join('');
  const l=(S.kurse.courses||[]).map(c=>fill(T('k-kurs'),{TITLE:esc(c.title),PLACE:esc(c.place),TIME:when(c),LINK:esc(c.link),ACTS:leitung(S.data)?fill(T('k-kact'),{ID:c.id}):''})).join('');
  return back('Refkurse')+main(blocks('ref')+(bars?fill(T('k-quote'),{RULE:linked(anfang(p.rule||'')),BARS:bars}):'')+(l?group('Nächste Kurse',l+fill(T('k-tip'),{TEXT:'Tippe auf einen Kurs, dann öffnet sich die Anmeldung im Browser.'})):'')+admin(canEdit()?T('k-seite'):'',fill(T('k-change'),{LABEL:'Refquote ändern'})));
}
function js(){
  const p=jsPage(),pts=(p.points||[]).filter(a=>a[0]||a[1]),l=(S.data.contacts||[]).filter(c=>c.roles.includes('js'));
  return back('J+S im Flagfootball','',31)+main(txt(anfang(p.text))+(pts.length?fill(T('k-points'),{ITEMS:pts.map(([A,B])=>fill(T('k-point'),{A:esc(anfang(A)),B:linked(anfang(B))})).join('')}):'')+admin(fill(T('k-change'),{LABEL:'Text ändern'}))+(l.length?group('Fragen zu J+S',l.map(c=>person(c,JOBS.js)).join('')):''));
}
// Kurse und alle Seiten holen. quiet: gleich nach dem Start im Hintergrund, damit sie beim Antippen schon da sind.
export async function fetchKurse(quiet){
  const old=JSON.stringify(S.kurse);
  try{const d=await rpc('courses');if(!d||!S.data)return;if(!S.kurse?.pages)tidy(S.data,d);S.kurse=d;}catch(e){S.kurse??={};if(!quiet)toast(why(e));}
  if(S.view==='app'&&old!==JSON.stringify(S.kurse)&&(S.page==='info'||S.page==='neu'||S.page==='kalender'&&!S.who&&S.cal!=='events'))draw();
}
export const kalender={
  html(){
    if(!S.data.events)return head('Kalender')+main(boss(S.data)?T('k-alt'):fill(T('soon-kalender'),{TEXT:'Hier stehen bald Gamedays und andere Events.'}));
    const e=S.who&&find(S.who.id);if(S.who?.frage&&e?.extra?.frage)return frageSeite(e);if(e?.signup_until&&!S.who.frage)return people(e);S.who=null;
    if(S.cal==='ref'||S.cal==='js')return S.kurse?.pages?S.cal==='ref'?ref():js():(S.cal==='ref'?back('Refkurse'):back('J+S im Flagfootball','',31))+main('<p style="margin:0">Wird geladen …</p>');
    return head('Kalender',planen()?T('k-plus'):'')+main(fill(T('k-seg'),{E:S.cal==='events',K:S.cal==='kurse',FAN:v33()?fill(T('k-seg-fan'),{F:S.cal==='fan'}):'',DL:fill(T('k-seg-dl'),{D:S.cal==='download'})})+(S.cal==='events'?events():S.cal==='fan'?fan():S.cal==='download'?download():T('k-picks')));
  },
  bind(){
    if(!S.data.events)return;
    if(S.who)S.who.frage?bindFrage(find(S.who.id)):fetchPeople(find(S.who.id));
    if(S.cal==='fan'&&!S.who)bindFan();
    $$('#app [data-cal]').forEach(b=>b.onclick=()=>{S.cal=b.dataset.cal;draw(true);if(!['events','fan'].includes(S.cal))fetchKurse();if(S.cal==='download')loadDownload();byId('seg-'+S.cal)?.focus({preventScroll:true});});
    if(S.cal==='download'){if(!S.dl?.trainings)loadDownload();bindDownload();}
    if($('#back'))$('#back').onclick=()=>{const id=S.who?.id;if(id){S.who=null;S.ev=id;}else S.cal='kurse';draw(true);if(id)show(id);};
    if($('#plus'))$('#plus').onclick=()=>sheet('Was möchtest du erstellen?',[manages().length&&'training','event',leitung(S.data)&&'kurs'].filter(Boolean).map(k=>fill(T('neu-'+k),{SUB:leitung(S.data)?'HV, Trainingsweekend, Gameday':'Gameday, Teamessen und mehr'})).join(''),b=>({training,event:eventForm,kurs:courseForm})[b.dataset.neu]());
    $$('#app [data-kurs]').forEach(b=>b.onclick=()=>courseForm(S.kurse.courses.find(c=>c.id===+b.dataset.kurs)));
    if($('#seite'))$('#seite').onclick=()=>pageForm(S.cal,S.cal==='ref'?page('ref'):jsPage());
    if($('#bauen'))$('#bauen').onclick=()=>editPage('ref','kalender');
  }};
