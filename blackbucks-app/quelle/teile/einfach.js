// «Einfache Sprache»: nur das Wichtigste, kurze Sätze und grosse Buttons mit Ja und Nein. Für alle, die Deutsch erst lernen oder es kurz mögen.
// Ein- und ausschalten geht im Profil und ganz unten auf der Startseite. Die Datenbank merkt es sich bei der Person (tick_step), so gilt es auf jedem Handy.
// Start, Training und Kalender sehen hier anders aus. Die übrigen Seiten bleiben: stil.css blendet Nebensächliches aus (body.einfach), und wort() ersetzt schwierige Texte.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,datum,HM,iso,plus,names,mine,coachy,trainer,list,group,main,head,num,jobName,linked,sprache} from './hilfe.js';
import {draw,load} from '../app.js';
import {naechstes} from './training.js';
import {picOf} from './bilder.js';
import {extraHtml,offen} from './ablauf.js';
import {wahlBox} from './mvp.js';
import {startRefs,refCard} from './ref.js';
import {person,late} from './personen.js';
import {notes,bindNotes} from './mitteilungen.js';
import {kontrolle,bindKontrolle} from './kontrolle.js';
import {hints,bindHints,profil} from './seiten.js';

export const einfach=d=>!!(d||S.data)?.me?.done?.includes('einfach');
export async function stelle(on){
  const setz=an=>{const m=S.data?.me;if(!m)return;const l=(m.done||[]).filter(x=>x!=='einfach');m.done=an?[...l,'einfach']:l;};
  setz(on);
  // danach nochmals: In der Zwischenzeit kann ein älterer Stand geladen worden sein
  try{const r=await rpc('tick_step',{p_key:'einfach',p_on:on});if(r!=='ok')throw{message:TXT[r]||r};setz(on);}catch(e){setz(!on);throw e;}
}

// ---- Karten ----
const noon=s=>s+'T12:00Z',lang=d=>datum(d,'long','long');
const wann=d=>{const h=iso(Date.now()),t=iso(d);return t===h?`Heute, ${lang(d)}`:t===plus(h,1)?`Morgen, ${lang(d)}`:lang(d);};
// was das für ein Termin ist, in einem Satz
const WAS={gameday:'Wir spielen gegen andere Teams.',film:'Wir schauen zusammen ein Video und lernen.',hv:'Das ist die Versammlung vom Verein.',weekend:'Wir sind ein ganzes Wochenende zusammen.',training:'Wir trainieren.',playoffs:'Das sind die wichtigsten Spiele der Saison.',home:'Wir spielen hier bei uns.',bowls:'Das ist ein grosses Turnier.'};
function karte(x){
  const antwort=x.off?'<p class="q nein">Das findet nicht statt.</p>':!x.frage?'':`<p class="q ${x.mine==null?'':x.mine?'ja':'nein'}">${x.mine!=null?x.mine?'Du kommst.':'Du kommst nicht.':x.offen?'Kommst du?':'Du hast nicht geantwortet.'}</p>`
    +(x.offen?fill(T('ei-wahl-'+x.art),{ID:x.id,JA:x.mine===true,NEIN:x.mine===false})+`<p class="s">${x.mine==null?`Antworte bis ${x.schluss}.`:`Du kannst das bis ${x.schluss} ändern.`}</p>`:x.spaet||'');
  return fill(T('ei-karte'),{ID:x.art+x.id,CLS:x.off?'aus':x.frage?x.mine==null?/*de*/'offen':x.mine?'ja':'nein':'',TITLE:esc(x.titel),WAS:x.was?`<p>${x.was}</p>`:'',WANN:x.wann,ZEIT:x.zeit,ORT:esc(x.ort),TEAM:x.team?`<p>${esc(x.team)}</p>`:'',PIC:x.pic||'',SRC:x.src,BODY:antwort+(x.mehr||'')});
}
const bisWann=(tag,uhr)=>`${iso(tag)===iso(Date.now())?'heute':lang(tag)}${uhr?`, ${uhr} Uhr`:''}`;
export function training(t){
  const ts=t.teams||[t.team||S.data.me.team],off=t.status==='abgesagt';
  return karte({art:'v',id:t.id,titel:'Training',was:'',wann:wann(t.starts_at),zeit:`${HM(t.starts_at)} bis ${HM(t.ends_at)} Uhr`,ort:t.place,team:mine(S.data.me).length>1||t.member===false?names(ts):'',src:'training',off,frage:t.member!==false,mine:t.mine,offen:t.open,
    schluss:bisWann(t.closes_at||t.starts_at,t.closes_at?HM(t.closes_at):'12:00'),spaet:t.before_start?late(ts.find(k=>mine(S.data.me).includes(k))||ts[0],`Training am ${lang(t.starts_at)}`):'',mehr:t.plan&&!off?fill(T('tr-plan'),{ID:t.plan.id,TITLE:'Übungen ansehen'}):''});
}
export function event(e){
  const src=picOf(e),k=src.replace(/-.*/,''),ts=e.teams||(e.team?[e.team]:null),auf=S.ev===e.id,extra=auf||offen(e)?extraHtml(e):'',info=[e.about?`<div class="ev-t">${linked(e.about)}</div>`:'',extra].join('');
  const hat=!!(e.about||extraHtml(e)),ende=e.last_day&&e.last_day!==iso(e.starts_at)?`<br>bis ${lang(noon(e.last_day))}`:'',uhr=HM(e.starts_at);
  return karte({art:'g',id:e.id,titel:e.title,was:WAS[k]||'',wann:wann(e.starts_at)+ende,zeit:uhr==='00:00'?'':`${uhr} Uhr`,ort:e.place,team:mine(S.data.me).length>1&&ts?names(ts):'',src,pic:e.photo||'',off:e.cancelled,frage:!!e.signup_until&&e.member,mine:e.mine,offen:e.open,
    schluss:e.signup_until?bisWann(noon(e.signup_until),e.signup_until===iso(e.starts_at)?uhr:''):'',spaet:e.before_start?late(ts?.find(x=>mine(S.data.me).includes(x))??e.team,`${e.title} am ${lang(e.starts_at)}`):'',
    mehr:(e.cancelled?'':wahlBox(e))+(auf||offen(e)?info:'')+(hat&&!offen(e)?fill(T('ei-mehr'),{ID:e.id,EXP:auf,TEXT:auf?'Weniger':'Mehr dazu'}):'')+(e.film&&!e.cancelled&&e.member?fill(T('ev-film'),{ID:e.id}):'')});
}

// ---- Seiten ----
const nichts=t=>`<p class="ei-n">${t}</p>`;
export const start={
  html(){
    const d=S.data,m=d.me,my=mine(m),t=naechstes(d),ev=(d.events||[]).filter(e=>e.member).slice(0,3),refs=startRefs();
    const leute=(d.coaches||[]).filter(p=>!p.me).map(p=>person(p,list(p.roles.filter(k=>['coach','spielervertretung'].includes(k)).map(jobName).filter(Boolean)))).join('');
    return head(`Hallo ${esc(m.first_name||m.name.split(' ')[0])}`,fill(T('ei-ich'),{NUM:num(m.number),PIC:m.photo||''}),esc(names(my)||'Du bist noch in keinem Team.'))
      +main(notes()+hints()+(coachy(m)?kontrolle():'')+group('Nächstes Training',t?training(t):nichts('Im Moment gibt es kein Training.'))+(refs.length?group('Du leitest ein Spiel',refs.map(refCard).join('')):'')+(ev.length?group('Nächste Termine',ev.map(event).join('')):'')+(leute?group('Hast du Fragen?',leute):'')+T('ei-aus'));
  },
  bind(){$('#me').onclick=profil;bindNotes();bindHints();if(coachy(S.data.me))bindKontrolle();$('#ei-aus').onclick=async e=>{e.currentTarget.disabled=true;try{await stelle(false);toast('Einfache Sprache ist aus.');}catch(x){toast(why(x));}draw(true);};}};
const trainings={
  html(){const l=S.data.trainings.filter(t=>t.member!==false);return head('Training')+main((l.map(training).join('')||nichts('Im Moment gibt es kein Training.'))+(S.data.total>S.data.trainings.length?T('ei-mehr-tr'):''),14);},
  bind(){if($('#ei-mehr-tr'))$('#ei-mehr-tr').onclick=e=>{e.currentTarget.disabled=true;S.many+=10;load(true);};}};
const termine={
  html(){const l=(S.data.events||[]).filter(e=>e.member),n=S.eiN||6;return head('Kalender')+main((l.slice(0,n).map(event).join('')||nichts('Im Moment gibt es keinen Termin.'))+(l.length>n?T('ei-mehr-ev'):''),14);},
  bind(){if($('#ei-mehr-ev'))$('#ei-mehr-ev').onclick=()=>{S.eiN=(S.eiN||6)+10;draw();};}};
// Die Seite in einfacher Sprache, wenn es eine gibt. Coaches behalten «Training» mit allem, was es zum Planen braucht. Auf Unterseiten geht es wie gewohnt weiter.
export const seite=p=>!einfach()?null:p==='start'?start:p==='training'&&!trainer(S.data)?trainings:p==='kalender'&&!S.who&&S.cal==='events'&&!trainer(S.data)?termine:null;

// ---- Wörter: schwierige Texte auf den übrigen Seiten, ganz oder mit einem Muster ----
// Links, wie der Text sonst heisst, rechts in einfacher Sprache. %1 steht für alles, was dort eingesetzt ist, zum Beispiel ein Datum.
const WORT=new Map([['Profil bearbeiten','Meine Daten ändern'],['Verantwortliche','Diese Personen helfen dir'],['Vorstand','Vorstand (leitet den Verein)'],['Doch anders? Schreib dem Coach','Schreib dem Coach'],['Benachrichtigungen','Nachrichten auf dem Handy'],['Anrufe und WhatsApp','Telefon und WhatsApp'],['Ablauf','So läuft der Tag'],['Abstimmung','Eine Frage an dich'],['Anwesenheit kontrollieren','Wer war da?'],
  ['Du hast abgesagt.','Du kommst nicht. Darum kannst du nicht antworten.'],['Die Abstimmung ist zu.','Du kannst nicht mehr antworten.'],['Abstimmen','Tippe auf deine Antwort'],['Ändern','Du kannst das ändern'],['Einsatz abgesagt','Das findet nicht statt.']]);
const MUSTER=[['Mitteilung vom %1','Nachricht vom %1'],['1 weitere Mitteilung','Mehr Nachrichten: 1'],['%1 weitere Mitteilungen','Mehr Nachrichten: %1'],['Abstimmen bis %1','Antworte bis %1'],['Ändern bis %1','Du kannst das bis %1 ändern'],
  ['Du pfeifst %1: Sag zu oder ab','Du leitest %1. Kommst du?'],['Du pfeifst %1, zugesagt','Du leitest %1. Du kommst.']]
  .map(([a,b])=>[new RegExp('^'+a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/(jusqu’)?%1/,(m,j)=>j?'jusqu’((?:au|à) .+)':'(.+)')+'$'),b.replace(/(jusqu’)?%1/,(m,j)=>(j||'')+'$1')]);
export function wort(s){
  const t=s.replace(/\u00ad/g,'').trim();if(!t)return s;if(WORT.has(t))return s.replace(s.trim(),()=>WORT.get(t));
  for(const [r,w] of MUSTER)if(r.test(t))return t.replace(r,w);return s;
}
export function woerter(el){const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode,x=wort(n.data);if(x!==n.data)n.data=x;}}
sprache.wort=t=>einfach()?wort(t):t;
