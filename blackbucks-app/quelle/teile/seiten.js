// Reiter Start, Info, Kontakt und Neu, das eigene Profil, und der Trainingsordner, der noch leer ist
import {$,$$,T,byId,esc,fill,aus,rpc,sb,S,TXT,why,say,toast,hush,submit,DAY,datum,iso,num,JOBS,titel,halte,names,mine,coachy,trainer,boss,list,group,main,head,root,zf,top,rank,jobName,v10,v23,v25,v28,v30,v32,v33,abschnitt,privacy,pushUhr,pause,NUR_EN} from './hilfe.js';
import {setup} from './zweifaktor.js';
import {pwReset} from './anmelden.js';
import {codeForm} from './global.js';
import {codeBox,bindCode} from './ordner.js';
import {draw,load,go,bar,darf,tabsOf} from '../app.js';
import {ausgeblendet,zeige,geordnet,aufteilen,verschiebe,verschoben,zuruecksetzen} from './reiter.js';
import {weiteres,bindWeiteres} from './weiteres.js';
import {einfach,stelle,woerter} from './einfach.js';
import {card,naechstes} from './training.js';
import {kontrolle,kontrolleBis,bindKontrolle} from './kontrolle.js';
import {card as event,bigCard,show} from './kalender.js';
import {istNeu,vorText} from './neues.js';
import {refCard,startRefs,beginn,meine} from './ref.js';
import {person,tel} from './personen.js';
import {notes,bindNotes} from './mitteilungen.js';
import {chooser,paint} from './fotos.js';
import {page,blocks,canEdit} from './bausteine.js';
import {kursStart,lektion,bindKurs,pro} from './kurs.js';
import {saison,auf} from './saison.js';
import {heuteTag,farben,tagSeite,testKarte,bindTag} from './aktionstage.js';
import {kennt,tutorial,karte,karteWeg,karteAuf,coachTutorial,adminTutorial,refTutorial} from './tutorial.js';
import {qr,teilen,refLink} from './qr.js';
import {leeren} from './ics.js';
import {SP,bindSprache} from './sprache.js';
import {state as pushState,on as pushOn,off as pushOff,test as pushTest,later as pushLater,leave,v14} from './push.js';

const first=m=>m.first_name||m.name.split(' ')[0];
// Bogen des Tachos, wie in design/lib.mjs
const arc=(r,a0,a1)=>{const p=a=>[195+r*Math.cos((a-90)*Math.PI/180),296+r*Math.sin((a-90)*Math.PI/180)].map(n=>+n.toFixed(2)),[x0,y0]=p(a0),[x1,y1]=p(a1);return `M${x0} ${y0}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1} ${y1}`;};
// Unter dem Namen steht die Bezeichnung. Wer den ganzen Grundkurs abgehakt hat, ist dazu Pro: «Pro», «Coach Pro» oder «Coach Pro, Vorstand».
const unter=m=>{const t=titel(m);return !pro()?t:t?t.replace(/^[^,]+/,'$& Pro'):'Pro';};
const hero=()=>{
  const m=S.data.me,s=S.data.stats||{total:0,mine:0},pct=s.total?Math.round(s.mine/s.total*100):0,d=r=>pct?arc(r,-135,-135+270*pct/100):'M0 0',count=s.total?`${s.mine} von ${s.total} ${s.total===1?/*@tacho*/'Training':'Trainings'}`:'Noch kein Training vorbei';
  // Ein Tipp auf den Tacho öffnet die eigene Seite. Das steht absichtlich nirgends.
  const bez=unter(m),tag=heuteTag(); // Ein langer Text rückt etwas höher, sonst berührt er auf schmalen Handys den Tacho
  return fill(T(tag?'hero-t':coachy(m)?'hero-k':'hero-m'),{...tag?{...farben(tag.farbe),TAG:esc(tag.name)}:{},TACHO:v25()?T('tacho'):'',NAME:esc(first(m)),NUM:num(m.number),PIC:m.photo||'',ROLE:bez,PT:!bez?11:bez.length>15?0:4,A:d(94),B:d(95),C:d(101),PCT:s.total?pct+'%':'–',PSIZE:s.total&&pct>=100?40:48,COUNT:count,LABEL:s.total?`Dabei: ${pct} Prozent, ${count}`:count,TEAM:mine(m).length>2?'Mehrere Teams':esc(names(mine(m))),
    ZEIT:v28()?fill(T('ta-zeit'),{TEXT:esc(abschnitt(m.saison))}):'',TIEF:v28()?'tief':''});
};
// Coach, Team Black: das Team steht dabei, wenn es sich nicht von selbst versteht
const job=(p,keys,team)=>list(keys.filter(k=>p.roles.includes(k)).map(jobName).filter(Boolean))+(team.length?`, ${names(team)}`:'');
// Hinweise ganz oben: jemand wartet auf die Freigabe, Zwei-Faktor fehlt noch, Vereinspasswort ist alt
export const hints=()=>{const d=S.data,n=d.me.code_age,a=d.me.antraege;return (a?fill(T('h-antrag'),{TITLE:a===1?'Neue Anmeldung':`${a} neue Anmeldungen`,TEXT:a===1?'Jemand wartet auf deine Freigabe.':'Sie warten auf deine Freigabe.'}):'')+(zf(d)==='einrichten'?fill(T('h-zf'),{TITLE:'Zwei-Faktor einrichten',TEXT:'Ohne Zwei-Faktor bleibt der Bereich Admin geschlossen. Das Einrichten dauert zwei Minuten.'}):'')+(top(d)&&n>=60?fill(T('h-code'),{TITLE:'Neues Vereinspasswort',TEXT:`Das jetzige gilt seit ${n} Tagen. Zeit für ein neues.`}):'');};
export function bindHints(){if($('#h-antrag'))$('#h-antrag').onclick=()=>go('admin','antraege');if($('#h-zf'))$('#h-zf').onclick=()=>setup('start');if($('#h-code'))$('#h-code').onclick=()=>codeForm('start');}
const today=d=>iso(d)===iso(Date.now());
// Abmelden: auf diesem Handy kommen danach keine Push-Nachrichten mehr für dieses Konto
export const logout=async()=>{await leave().catch(()=>{});sb.auth.signOut({scope:'local'});};
const PUSHTXT={blockiert:'Push-Nachrichten sind für diese App blockiert. Erlaube sie in den Einstellungen des Handys bei «Mitteilungen», dann schalte sie hier ein.',
  ios:'Push-Nachrichten gehen auf dem iPhone nur, wenn die App auf dem Home-Bildschirm liegt (ab iOS 16.4). Öffne sie dort und schalte sie hier ein.',
  nicht:'Auf diesem Gerät oder in diesem Browser sind keine Push-Nachrichten möglich.',warte:'Push-Nachrichten sind noch nicht eingerichtet. Das macht der Globaladmin in Supabase.',
  abgelehnt:'Ohne deine Erlaubnis kann die App keine Push-Nachrichten schicken.'};
// Was ausser der Erinnerung ans Training noch kommt: im Profil und auf der Karte am Start gleich. Bei einer neuen Anmeldung bekommen alle Admins eine Nachricht.
const pushMehr=()=>((S.data.me.db||0)>=18?'Dazu kommen Nachrichten zu Events und Ref-Einsätzen.':'Dazu kommen Nachrichten zu Events.')+(rank(S.data)&&v23()?' Als Admin erfährst du auch, wenn sich jemand neu anmeldet.':'')+(SP==='de'?'':' Die Nachrichten selbst kommen auf Deutsch.');
// Im Profil: Push-Nachrichten auf diesem Handy
async function bindPush(){
  const on=byId('push-on'),tb=byId('push-test');if(!on)return;tb.hidden=true;
  const show=st=>{if(!byId('p-push'))return;byId('push-sw').hidden=!['an','aus','blockiert'].includes(st);on.checked=st==='an';on.disabled=st==='blockiert';
    byId('kn-push').textContent=st==='an'?'Ein':['aus','blockiert'].includes(st)?'Aus':'';
    byId('push-sub').textContent=st==='an'?`Ein: Um ${pushUhr()} erinnert dich die App auf diesem Handy, wenn du dich für ein Training noch nicht angemeldet hast. ${pushMehr()}`:'Aus: Keine Push-Nachrichten auf diesem Handy.';
    const i=byId('push-info');i.textContent=PUSHTXT[st]||'';i.hidden=!i.textContent;tb.hidden=st!=='an';};
  show(await pushState());
  on.onchange=async()=>{const want=on.checked;on.disabled=true;let r;try{r=want?await pushOn():await pushOff();}catch(x){r=why(x);}
    toast(r==='ok'?(want?'Push-Nachrichten sind eingeschaltet.':'Push-Nachrichten sind ausgeschaltet.'):PUSHTXT[r]||TXT[r]||r);const st=await pushState();show(st);if(st!=='blockiert')pause(on);};
  tb.onclick=async()=>{tb.disabled=true;try{const r=await pushTest();toast(r==='ok'?'Die Testnachricht kommt in etwa einer Minute.':TXT[r]||r);}catch(x){toast(why(x));}tb.disabled=false;};
}
// Im Profil: welche Reiter es unten gibt und in welcher Reihenfolge. Wirkt sofort, die Leiste darunter zeigt es gleich. Die Regeln dazu stehen in teile/reiter.js
const tage=n=>n===0?'nur noch heute':n===1?'noch 1 Tag lang':`noch ${n} Tage lang`;
// Diese fünf lassen sich ausblenden. Der Satz steht unter dem Namen, wenn es etwas zu sagen gibt.
const REITER={
  ref:on=>on?'':'Tippst du bei einem Ref-Einsatz auf «Ref-App öffnen», ist er an diesem Tag wieder da.',
  ordner:on=>on?'':'Die Übungen bleiben da.',
  lernen:on=>on?'':'Rund um eine Filmstudy ist er trotzdem da, 4 Tage vorher bis 4 Tage nachher.',
  neu:on=>on?`Ist ${tage(S.data?.me?.new_days)} da.`:`Du kannst ihn ${tage(S.data?.me?.new_days)} wieder einschalten. Den Grundkurs findest du auch unter «${v33()?'Lernen':'Info'}».`,
  profil:on=>on?'':'Dein Bild auf dem Start öffnet es weiterhin.'};
const MEHR=on=>on?'Ein: Unten stehen höchstens 6 Reiter. Sind es mehr, kommen die übrigen unter «Mehr».':'Aus: Alle Reiter stehen unten nebeneinander, dafür kleiner.';
function reiterListe(){
  const d=S.data,l=geordnet(d,darf(d)),erster=aufteilen(d,tabsOf(d)).mehr[0];
  return l.map((k,i)=>(k===erster?T('rl-mehr'):'')+aus(aus(fill(T('rl-'+k),{SW:REITER[k]?T('rl-s-'+k):'',SUB:REITER[k]?.(!ausgeblendet(d,k))}),i<2),i===l.length-1)).join('');
}
// Im Profil: «Einfache Sprache» (teile/einfach.js). Wirkt sofort, auch auf die Leiste unten.
const EINFACH=on=>on?'Ein: kurze Sätze, grosse Buttons, nur das Wichtigste.':'Weniger Text, kurze Sätze und nur das Wichtigste.';
function bindEinfach(){
  const c=byId('p-ei');if(!c)return;c.checked=einfach();if(c.checked)woerter(root);
  c.onchange=async()=>{const on=c.checked;c.disabled=true;try{await stelle(on);toast(on?'Einfache Sprache ist ein.':'Einfache Sprache ist aus.');}catch(e){c.checked=!on;toast(why(e));}c.closest('label').querySelector('small').textContent=EINFACH(c.checked);if(c.checked)woerter(root);document.body.classList.toggle('einfach',c.checked);bar(tabsOf(S.data));pause(c);};
}
const reiterBox=()=>Array.isArray(S.data.me.done)?fill(T('p-reiter'),{ROWS:reiterListe()}):'';
// Im Profil: «Meine Stats» auf der eigenen Seite zeigen oder nicht. Die Seite ist versteckt, darum steht der Schalter erst da,
// wenn jemand sie gefunden hat (saison in profiles.done), und bei Admins immer.
const STATS=on=>on?'Ein: Hinter dem Tacho auf der Startseite siehst du deine TD, XP, INT, Flag Pulls, Sacks und Safetys.':'Aus: Hinter dem Tacho stehen keine Stats. Record, Gamedays und Spiele bleiben.';
const statsBox=()=>v25()&&Array.isArray(S.data.me.done)&&(boss(S.data)||kennt('saison'))?fill(T('p-stats'),{SUB:STATS(!ausgeblendet(S.data,'stats'))}):'';
// Aktionstage, unter «Benachrichtigungen»: für sich selbst ein- oder ausschalten. Hat ein Admin sie für alle ausgeschaltet, steht hier nichts.
const TAGE=on=>on?'Ein: An Tagen wie dem Weltkrebstag hat deine Startseite eine andere Farbe.':'Aus: Deine Startseite bleibt immer gleich.';
const tageBox=()=>v32()&&Array.isArray(S.data.me.done)&&S.data.me.aktion?.an?T('p-tage'):'';
// Ein Schalter, der bei der Person etwas aus- oder einblendet und gleich speichert
function schalter(id,k,text,dazu){
  const w=byId(id);if(!w)return;
  const zeig=()=>{dazu?.(w.checked);w.closest('label').querySelector('small').textContent=text(w.checked);};
  w.checked=!ausgeblendet(S.data,k);zeig();
  w.onchange=async()=>{const on=w.checked;w.disabled=true;zeig();try{await zeige(k,on);}catch(x){w.checked=!on;zeig();toast(why(x));}pause(w);await load(true);};
}
// Was unter dem Button «Speichern» steckt, rückt ins Bild. Der Balken darüber bleibt dabei zu sehen.
const rutsch=top=>scrollBy({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),verdeckt=e=>e.getBoundingClientRect().bottom-$('.cta').getBoundingClientRect().top;
function insBild(k){
  const over=verdeckt(byId('kb-'+k));if(over>0)rutsch(Math.min(over,byId('kl-'+k).getBoundingClientRect().top-60));
}
function bindReiter(){
  const box=byId('rl');if(!box)return;
  // Liste und Leiste neu zeichnen. Der angetippte Pfeil bleibt dabei unter dem Finger.
  const zeig=()=>{
    if(box.isConnected)box.innerHTML=reiterListe();if(S.data?.me&&['form','app'].includes(S.view))bar(tabsOf(S.data));if(!box.isConnected)return;
    byId('rl-w').hidden=!verschoben(S.data);
    box.querySelectorAll('[data-rt]').forEach(w=>{const k=w.dataset.rt;w.checked=!ausgeblendet(S.data,k);w.closest('.rl-r').classList.toggle('aus',!w.checked);
      w.onchange=async()=>{const fertig=zeige(k,w.checked);halte(w,zeig);const n=byId('rt-'+k),over=verdeckt(n.closest('.rl-r'))+8;n.focus({preventScroll:true});pause(n);if(over>8)rutsch(over);try{await fertig;}catch(x){zeig();toast(why(x));}await load(true);};});
    for(const [q,um] of [['rh',-1],['rr',1]])box.querySelectorAll(`[data-${q}]`).forEach(b=>b.onclick=()=>{
      halte(b,()=>{verschiebe(b.dataset[q],um,geordnet(S.data,darf(S.data)),schief);zeig();});
      const n=byId(b.id);(n.disabled?byId(b.id.replace(/^rl-./,um<0?'rl-r':'rl-h')):n).focus({preventScroll:true});});
  };
  const schief=e=>{zeig();toast(why(e));};
  zeig();byId('rl-normal').onclick=()=>{zuruecksetzen(schief);zeig();byId('kl-reiter').focus({preventScroll:true});};
  const m=byId('mehr-an'),text=()=>{m.checked=!ausgeblendet(S.data,'mehr');m.closest('label').querySelector('small').textContent=MEHR(m.checked);};
  text();m.onchange=async()=>{const fertig=zeige('mehr',m.checked);text();zeig();try{await fertig;}catch(x){text();zeig();toast(why(x));}pause(m);await load(true);};
}
// Balken zum Aufklappen, wie im Admin: immer nur einer ist offen. Der angetippte Balken bleibt unter dem Finger, und was aufgeht, rückt ins Bild.
function bindFalten(){
  const all=$$('#app [data-klapp]'),y=b=>b.getBoundingClientRect().top;
  all.forEach(b=>b.onclick=()=>{
    const on=b.getAttribute('aria-expanded')!=='true',was=y(b);
    all.forEach(x=>{const o=on&&x===b;x.setAttribute('aria-expanded',o);byId('kb-'+x.dataset.klapp).hidden=!o;});scrollBy(0,y(b)-was);if(on)insBild(b.dataset.klapp);
  });
}
// Ein neues Event, das nicht unter den nächsten drei steht: Diese Zeile führt zu ihm in den Kalender. Hat man es dort gesehen, ist sie weg.
const neuImKalender=l=>{const n=l.filter(e=>istNeu('e'+e.id));return n.length?fill(T('ev-neu'),{ID:n[0].id,TEXT:n.length===1?`Neu im Kalender: ${esc(n[0].title)}`:`Neu im Kalender: ${n.length} Events`}):'';};
export const start={
  html(){
    if(S.tg&&heuteTag())return tagSeite.html();
    if(S.sa&&v25())return saison.html();
    const d=S.data,t=naechstes(d),my=mine(d.me),ev=(d.events||[]).filter(e=>e.member),g=ev.find(e=>e.kind==='gameday'&&!e.cancelled);
    // Kommt ein Gameday vor dem nächsten Training, steht er gross zuoberst
    const erst=g&&(!t||new Date(g.starts_at)<new Date(t.starts_at))?g:t;
    // Coaches: Nach dem Training nimmt «Anwesenheit kontrollieren» diesen Platz ein. Ist in dieser Zeit schon Anmeldeschluss fürs nächste Training
    // oder beginnt der Gameday, stehen beide da. Ein Gameday, der Platz macht, steht unten bei «Nächste Events».
    const ko=kontrolle(),platz=!ko||erst&&new Date(erst.closes_at||erst.starts_at)<kontrolleBis(),big=platz&&erst===g?g:null,more=ev.filter(e=>e!==big);
    const body=!platz?'':big?group(today(big.starts_at)?'Heute':'Als Nächstes',bigCard(big)):t?group(today(t.starts_at)?'Heute':'Nächstes Training',card(t)):`<p style="margin:0;line-height:1.5">${my.length?'Im Moment ist kein Training geplant.':'Du bist noch in keinem Team. Ein Admin teilt dich ein.'}</p>`;
    // Coaches und Spielervertretung des eigenen Teams. Wer beides ist, steht bei den Coaches.
    const tm=p=>my.length>1?p.teams.filter(k=>my.includes(k)):[],near=d.coaches||[];
    const coaches=near.filter(p=>p.roles.includes('coach')).map(p=>person(p,job(p,['coach','spielervertretung'],tm(p)))).join('');
    const reps=near.filter(p=>p.roles.includes('spielervertretung')&&!p.roles.includes('coach')).map(p=>person(p,job(p,['spielervertretung'],tm(p)))).join('');
    // Nächste Events: höchstens drei, nach Datum. Ref-Einsätze (ab Schritt 18), bei denen ich noch zu- oder absagen muss, gehen vor.
    // Alle Events stehen im Kalender, die Ref-Einsätze aber nur hier. Darum gibt es für die weiteren einen Link.
    const alle=[...more.map(e=>({t:new Date(e.starts_at).getTime(),e,h:()=>event(e)})),...startRefs().map(r=>({t:beginn(r),ref:true,k:'r'+r.id,frage:meine(r).some(x=>x.s.answer==null),h:()=>refCard(r)}))].sort((a,b)=>a.t-b.t);
    const drei=[...alle.filter(x=>x.frage),...alle.filter(x=>!x.frage)].slice(0,3),rest=alle.filter(x=>x.ref&&!drei.includes(x));
    const next=alle.filter(x=>drei.includes(x)||S.rfm&&rest.includes(x)).map(x=>x.h()).join('')+(rest.length?fill(T('rf-rest'),{TEXT:S.rfm?'Weniger anzeigen':vorText(...rest.map(x=>x.k))+(rest.length===1?'1 weiterer Ref-Einsatz':`${rest.length} weitere Ref-Einsätze`)}):'')+neuImKalender(more.filter(e=>!drei.some(x=>x.e===e)));
    return hero()+main(testKarte()+notes()+hints()+(karte()?T('h-'+karte()):S.pushAsk?fill(T('h-push'),{UHR:pushUhr(),MEHR:pushMehr()}):'')+body.replace('<section','<section id="naechstes"')+ko+(next?group('Nächste Events',next):'')+(coaches?group('Deine Coaches',coaches):'')+(reps?group('Spielervertretung',reps):''));
  },
  bind(){if(S.tg&&heuteTag())return tagSeite.bind();if(S.sa&&v25())return saison.bind();bindTag();if(byId('tacho'))byId('tacho').onclick=auf;$('#me').onclick=profil;if($('#rf-rest'))$('#rf-rest').onclick=()=>{S.rfm=!S.rfm;draw();};if($('#ev-neu'))$('#ev-neu').onclick=e=>{const id=+e.currentTarget.dataset.zu;go('kalender');show(id);};bindHints();bindNotes();
    if($('#hp-on'))$('#hp-on').onclick=async e=>{e.currentTarget.disabled=true;let r;try{r=await pushOn();}catch(x){r=why(x);}S.pushAsk=false;draw();toast(r==='ok'?'Push-Nachrichten sind eingeschaltet.':PUSHTXT[r]||TXT[r]||r);};
    if($('#hp-x'))$('#hp-x').onclick=()=>{pushLater();S.pushAsk=false;draw();};
    if($('#hc-go'))$('#hc-go').onclick=karteAuf;
    if($('#hc-x'))$('#hc-x').onclick=()=>{karteWeg();draw();};
    bindKontrolle();}};

// Kontakte kommen von selbst aus den Rollen. Coaches und Spielervertretung stehen bei ihrem Team auf der Startseite.
// Vorstand: alle mit dem Haken Vorstand, darunter ihre Ämter im Vorstand. Verantwortliche: alle anderen Aufgaben, auch eigene Rollen.
// Wer beides hat, steht in beiden Gruppen. Ein Amt ohne den Haken Vorstand zählt bei den Verantwortlichen. Sportverantwortliche gehören ab Schritt 30 immer zum Vorstand.
// Admins stehen nicht bei Kontakt. Ab Schritt 15 schickt die Datenbank einen Globaladmin mit (global), als Ansprechperson für die App.
const AMT=['praesidium','co_praesidium','finanzen','sport'],JOB=['material','hudl','js'],GA='globaladmin';
const own=(p,keys)=>keys.filter(k=>p.roles.includes(k)),order=(l,of,keys)=>l.map((p,i)=>[p,i,keys.indexOf(of(p)[0])+1||99]).sort((a,b)=>a[2]-b[2]||a[1]-b[1]).map(x=>x[0]);
function parts(){
  const l=S.data.contacts||[],keys=[...AMT,...JOB,...(S.data.jobs||[]).filter(j=>j.contact).map(j=>j.key)];
  const imV=p=>p.roles.includes('vorstand')||v30()&&p.roles.includes('sport'),amt=p=>own(p,AMT),jobs=p=>[...own(p,keys).filter(k=>!AMT.includes(k)||!imV(p)),...p.global?[GA]:[]],name=k=>k===GA?'Globaladmin (App)':jobName(k);
  const vor=order(l.filter(imV),amt,AMT),ver=order(l.filter(p=>jobs(p).length),jobs,[...keys,GA]).map(p=>person(p,list(jobs(p).map(name))));
  return (vor.length?group('Vorstand',vor.map(p=>person(p,list(amt(p).map(jobName)))).join('')):'')+(ver.length?group('Verantwortliche',ver.join('')):'');
}
// Unter «Dein Konto»: Handynummer, WhatsApp ein und aus, Nummer ganz löschen
// Ab Schritt 15 steht ein Globaladmin als Ansprechperson für die App bei Kontakt: für ihn wirken Nummer und WhatsApp wie mit einer Rolle
const listed=()=>!!S.data.contacts?.some(p=>p.me&&p.global);
const hasRole=m=>!!m.roles?.some(r=>r!=='ordner_verwaltung'&&(r!=='admin'||m.role!=='globaladmin'))||listed();
const waText=on=>!hasRole(S.data.me)?'Wirkt erst mit einer Rolle, zum Beispiel als Coach. Dann erscheint bei deinem Namen ein WhatsApp-Button, damit man dir direkt schreiben kann.':on?'Ein: Bei deinem Namen steht ein WhatsApp-Button, bei Kontakt und auf der Startseite. So kann man dir direkt schreiben.':'Aus: Kein WhatsApp-Button bei deinem Namen. Über die App kann dir niemand auf WhatsApp schreiben.';
function telBox(){
  const m=S.data.me;if(!v10())return '';if(!m.phone)return T('k-notel');
  // Im Profil steht die Nummer schon im Feld darüber, bei Kontakt (ältere Datenbank) steht sie hier
  const head=S.view==='form'?'':`<span style="font-size:14.5px;font-weight:700;color:#6B6B66">Deine Handynummer</span><span style="margin-top:2px;font-size:19px;font-weight:800">${esc(tel(m.phone))}</span>`;
  return fill(T('k-tel'),{HEAD:head,SUB:waText(m.wa_on)});
}
function bindTel(after){
  const w=byId('k-wa');if(!w)return;w.checked=!!S.data.me.wa_on;
  w.onchange=async()=>{const on=w.checked;w.disabled=true;try{const r=await rpc('set_whatsapp',{p_on:on});if(r!=='ok'){w.checked=!on;toast(TXT[r]||r);}else{toast(on?'WhatsApp ist eingeschaltet.':'WhatsApp ist ausgeschaltet.');const t=w.closest('label')?.querySelector('small');if(t)t.textContent=waText(on);}}catch(x){w.checked=!on;toast(why(x));}pause(w);await load(true);};
  const box=v=>{byId('k-delbox').hidden=!v;byId('k-del').hidden=v;byId(v?'k-delno':'k-del').focus({preventScroll:true});if(v)byId('k-delbox').scrollIntoView({block:'center'});};
  byId('k-del').onclick=()=>box(true);byId('k-delno').onclick=()=>box(false);
  byId('k-delyes').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await rpc('remove_phone');if(r!=='ok'){toast(TXT[r]||r);b.disabled=false;return;}toast('Deine Handynummer ist gelöscht.');after?.();await load(true);}catch(x){toast(why(x));b.disabled=false;}};
}
// Ganz unten zum Aufklappen: die Spielervertretung aller Teams (ab Schritt 30). Die Datenbank schickt sie nur an die Spielervertreter selbst und an Admins,
// alle anderen haben ihre eigenen auf der Startseite.
const vertreter=()=>{const l=S.data.reps;return !l?'':`<div style="display:flex;flex-direction:column;gap:10px">${fill(T('bar-'+(S.kr?1:0)),{KEY:'reps',TITLE:'Spielervertretung',N:l.length})}${!S.kr?'':`<p class="fein" style="margin:0 2px">Von allen Teams. Das sehen nur die Spielervertretung und die Admins.</p>${l.map(p=>person(p,names(p.teams)||'Noch kein Team')).join('')||'<p style="margin:0 2px">Noch hat niemand diese Rolle.</p>'}`}</div>`;};
export const kontakt={
  html(){
    const d=S.data,m=d.me,info=[names(mine(m))||'Noch kein Team',titel(m)].filter(Boolean).join(', '),all=d.contacts?parts():'';
    return head('Kontakt')+main(fill(T('k-me'),{NAME:esc(m.name),INFO:esc(info),NUM:num(m.number),PIC:m.photo||'',EDIT:d.teams?T('k-edit'):''})+(d.contacts&&!all?`<p style="margin:0;font-size:15.5px;line-height:1.5;color:#5A5A54">Vorstand und Verantwortliche erscheinen hier, sobald ein Admin ihnen eine Rolle gibt.</p>`:'')+all+codeBox()+(d.teams?'':fill(T('k-konto'),{TEL:telBox()}))+vertreter());
  },
  bind(){
    if($('#profil'))$('#profil').onclick=profil;bindCode();bindTel();
    if($('#b-reps'))$('#b-reps').onclick=e=>{halte(e.currentTarget,()=>{S.kr=!S.kr;draw();});if(S.kr&&byId('b-reps').getBoundingClientRect().top>innerHeight*.55)scrollBy({top:innerHeight*.35,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};
    if($('#tut'))$('#tut').onclick=()=>tutorial('kontakt');if($('#out'))$('#out').onclick=logout;if($('#pw-neu'))$('#pw-neu').onclick=e=>pwReset(e.currentTarget);
  }};

// Das Profil ist ein eigener Reiter. Wer es mit dem Bild auf dem Start oder bei «Kontakt» öffnet, kommt mit dem Pfeil dorthin zurück (S.pv).
export function profil(){if(!S.data.teams)return toast('Dafür braucht die Datenbank noch den Text von Schritt 6.');if(S.page!=='profil')S.pv=S.page;S.page='profil';hush();draw(true);}
const zurueck=()=>{if(S.pv){S.page=S.pv;S.pv=null;}},falte=(KEY,TITLE,BODY)=>BODY?fill(T('falte'),{KEY,TITLE,BODY}):'';
// fest: Es ist ein Formular. Solange es offen ist, zeichnet das Nachladen im Hintergrund nichts neu, sonst wäre weg, was jemand gerade eintippt.
export const profilTab={fest:true,
 html(){
  const m=S.data.me,job=hasRole(m);
  // Oben Foto, Name und Nummern, der Rest zum Aufklappen: Handynummer mit WhatsApp, Reiter, Benachrichtigungen (Push-Nachrichten und Aktionstage) und Dein Konto
  return fill(T('t-profil'),{KOPF:S.pv?fill(T(coachy(m)?'p-auf-k':'p-auf-m'),{TITLE:'Profil',SUB:'',SIZE:36,ACTION:''}):head('Profil'),NUM:num(m.number),PIC:m.photo||'',EINFACH:Array.isArray(m.done)?fill(T('p-einfach'),{SUB:EINFACH(einfach())}):'',FALTEN:falte('tel','Anrufe und WhatsApp',fill(T('p-num'),{TEL:m.phone&&v10()?telBox():'',SHOW:job?'Ein: Deine Nummer steht bei deinem Namen, man kann dich anrufen. Aus: Sie steht nicht in der App, der WhatsApp-Button funktioniert trotzdem.':'Wirkt erst mit einer Rolle, zum Beispiel als Coach. Dann steht deine Nummer bei deinem Namen, und man kann dich anrufen.'}))
    +falte('reiter','Reiter',reiterBox())+falte('stats','Meine Stats',statsBox())+falte('push','Benachrichti&shy;gungen',(v14()?T('p-push'):'')+tageBox())+falte('refqr','Ref-App für alle',fill(T('p-refqr'),{QR:qr(refLink()),LINK:esc(refLink()),ZEIGE:esc(refLink().replace(/^https?:\/\//,'').replace(/\/$/,''))}))+falte('konto','Dein Konto',fill(T('p-konto'),{GLOBAL:m.role==='globaladmin'?' <b>Du bist Globaladmin.</b> Übergib die Rolle vorher im Admin, sonst hat sie danach vielleicht niemand mehr.':'',TUTS:(trainer(S.data)?T('l-tutc'):'')+(boss(S.data)&&v10()?T('l-tuta'):'')+T('l-tutr')}))});
 },
 bind(){
  const m=S.data.me,neu=!!S.data.events,f1=first(m);
  const f=$('form').elements;f.pfirst.value=f1;f.plast.value=m.name.slice(f1.length).trim();f.pnumber.value=m.number??'';f.pphone.value=m.phone?tel(m.phone):'';f.pshow.checked=m.phone?m.show_phone:true;
  if(!neu){$('#foto-teil').hidden=$('#tel-teil').hidden=$('#f-tel').hidden=true;$('#alt').hidden=false;}
  // Foto: own = neu gewählt, gone = entfernt
  let own=false,gone=false;const has=()=>own||m.photo&&!gone;
  const face=()=>{$('#foto-text').textContent=has()?'Dein Foto sehen alle Mitglieder statt der Nummer.':'Ohne Foto erscheint deine Trikotnummer.';$('#own span').textContent=has()?'Anderes Foto':'Foto wählen';$('#foto-weg').hidden=!has();};
  const box=$('#tile [data-foto]'),cut=chooser(c=>{own=true;const n=box.querySelector('canvas')||box.appendChild(Object.assign(document.createElement('canvas'),{width:348,height:348,className:'foto'}));n.getContext('2d').drawImage(c,0,0,348,348);face();});
  $('#no-foto').onclick=()=>{own=false;gone=true;box.dataset.foto='';box.querySelectorAll('.foto').forEach(n=>n.remove());cut.clear();face();$('#own').focus();};
  face();
  // Die Sprache gilt auf diesem Handy, und die App zeichnet die Seite danach neu. Was im Formular noch nicht gespeichert ist, wäre dann weg.
  const stand=()=>[own,gone,f.pfirst.value,f.plast.value,f.pnumber.value,f.pphone.value,f.pshow.checked].join('|'),anfangs=stand();
  bindSprache(()=>stand()===anfangs||(toast('Speichere zuerst, was du geändert hast.'),false));byId('spr-t').hidden=SP==='de';
  const von=S.pv||'profil';$('#tut').onclick=()=>tutorial(von);if($('#tut-coach'))$('#tut-coach').onclick=()=>coachTutorial(von);if($('#tut-admin'))$('#tut-admin').onclick=()=>adminTutorial(von);$('#tut-ref').onclick=()=>refTutorial(von);$('#out').onclick=logout;$('#pw-neu').onclick=e=>pwReset(e.currentTarget);bindFalten();bindReiter();schalter('stats-an','stats',STATS,on=>{byId('kn-stats').textContent=on?'Ein':'Aus';});schalter('tage-an','tage',TAGE);bindPush();$('#rq-teilen').onclick=()=>teilen('Ref-App',refLink(),toast);
  bindEinfach();bindTel(()=>{byId('p-tel').innerHTML='';f.pphone.value='';});
  if($('#close'))$('#close').onclick=()=>{zurueck();draw(true);};
  submit(async()=>{
    const a=f.pfirst.value.trim().replace(/\s+/g,' '),b=f.plast.value.trim().replace(/\s+/g,' '),n=(a+' '+b).trim(),z=f.pnumber.value.trim();if(!a||n.length<2||n.length>40)return say(TXT.name);if(z&&!/^\d{1,2}$/.test(z))return say(TXT.number);
    const r=neu?await rpc('save_me',{p_first:a,p_last:b,p_number:z?+z:null,p_phone:f.pphone.value,p_show:f.pshow.checked,p_photo:own?cut.data():gone?'':null}):await rpc('update_me',{my_name:n,my_number:z?+z:null});
    if(r!=='ok')return say(TXT[r]||r);zurueck();await load();toast('Gespeichert.');
  });
  const ask=v=>{$('#sure').hidden=!v;$('#del').hidden=v;$(v?'#no-del':'#del').focus({preventScroll:true});if(v)$('#sure').scrollIntoView({block:'center'});};
  $('#del').onclick=()=>ask(true);$('#no-del').onclick=()=>ask(false);
  $('#yes-del').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await leeren();const r=await rpc('delete_me');if(r==='gesperrt')return load();await sb.auth.signOut({scope:'local'});toast('Konto gelöscht.');}catch(x){say(why(x));b.disabled=false;}};
 }};
export const bindProfil=()=>$$('#app [data-profil]').forEach(b=>b.onclick=profil);
// Seiten aus Bausteinen. Der Stift ist nur für Admins da.
const pen=k=>canEdit()?T('stift').replace('<button ',`<button data-k="${k}" `):'';
const stand=k=>{const d=S.kurse?.updated?.[k];return d?fill(T('stand'),{TEXT:`Stand ${datum(d,'long','')} ${DAY(d,{year:'numeric'})}`}):'';};
export const info={
  html(){
    if(S.ku)return lektion();
    // Ab Schritt 33 steht der Grundkurs im Reiter «Lernen», hier kommt dafür «Weiteres» dazu (teile/weiteres.js)
    const k=S.inf==='kurs'&&v33()?'info':S.inf,seg=v33()?fill(T('i-seg33'),{A:k==='info',B:k==='verband',C:k==='weiteres'}):fill(T('i-seg'),{A:k==='info',B:k==='verband',C:k==='kurs'});if(k==='weiteres')return weiteres(seg);if(k==='kurs')return head('Info')+main(seg+kursStart());
    const b=page(k).blocks.length;
    return head('Info',pen(k))+main(seg+(b?blocks(k)+stand(k):S.kurse?fill(T('soon-info'),{TEXT:canEdit()?'Tippe oben auf den Stift und schreib das Wichtigste auf.':'Hier steht bald alles Wichtige vom Verein.'}):'<p style="margin:0">Wird geladen …</p>'));
  },
  bind(){$$('#app [data-inf]').forEach(b=>b.onclick=()=>{S.inf=b.dataset.inf;draw(true);byId('seg-'+S.inf)?.focus({preventScroll:true});});S.inf==='weiteres'?bindWeiteres():bindKurs();}};
// Neumitglieder haben diesen Reiter 60 Tage lang: Erste Schritte und Grundkurs (teile/kurs.js). Den Kurs gibt es für alle auch unter «Info», dort bleibt er.
export const neu={
  html(){
    if(S.ku)return lektion();
    const n=S.data.me.new_days,kurs=S.nt==='kurs',seg=fill(T('neu-seg'),{A:!kurs,B:kurs}),kopf=head('Neu im Team',kurs?'':pen('neu'),'Alles für deine ersten 60 Tage');
    if(kurs)return kopf+main(seg+NUR_EN+kursStart()+fill(T('ku-bleibt'),{WO:v33()?'Lernen':'Info'}));
    return kopf+main(seg+fill(T('neu-tage'),{N:n||'Heute',TEXT:n===0?'ist dieser Reiter zum letzten Mal da':n===1?'Tag bleibt dieser Reiter noch da':'Tage bleibt dieser Reiter noch da',PCT:Math.max(8,Math.min(100,(60-n)/60*100))})+blocks('neu')+T('ku-los'));
  },
  bind(){
    const zu=k=>{S.nt=k;draw(true);byId('seg-'+k)?.focus({preventScroll:true});};$$('#app [data-nt]').forEach(b=>b.onclick=()=>zu(b.dataset.nt));if(byId('ku-los'))byId('ku-los').onclick=()=>zu('kurs');bindKurs();
  }};
export const ordner={html:()=>head('Trainingsordner')+main(T('soon-ordner')),bind(){}};
