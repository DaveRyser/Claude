// Alle Tutorials. Sie laufen gleich ab (folge), nie zwei gleichzeitig, und jede Person sieht sie von selbst nur einmal:
//  Mitglied  gleich nach der Anmeldung
//  Coach     Karte auf der Startseite
//  Admin     Karte auf der Startseite, erst nach der Karte für Coaches und wenn Zwei-Faktor bestätigt ist
//  Ref-App   beim ersten Öffnen des Reiters Ref
// Danach stehen alle, die zu jemandem passen, im Profil bei «Dein Konto». Welche Folien es gibt, steht in den Listen, die Texte und Bilder in vorlagen.mjs.
import {$,T,esc,fill,rpc,S,TXT,why,toast,hush,root,pushUhr,boss,chef,v23,v25,v26,v27,v28,v29,v30,v32} from './hilfe.js';
import {bar,draw,load,tabsOf} from '../app.js';
import {ausgeblendet,zeige} from './reiter.js';

const KEY='bb-tutorial';
// Wurde die App mitten im Tutorial geschlossen, beginnt es beim nächsten Öffnen nochmals
export const due=()=>{try{return localStorage.getItem(KEY)===S.session?.user?.id;}catch(e){return false;}};
// eine Folie zeigen; tab ist der Reiter, um den es geht (unten hervorgehoben, aber nicht antippbar)
const show=(h,tab)=>{root.innerHTML=h;S.page=tab;bar(tabsOf(S.data));$('#nav').inert=true;scrollTo(0,0);};
export function end(){document.body.classList.remove('dunkel');$('#nav').inert=false;try{localStorage.removeItem(KEY);}catch(e){}}

const ZAHL=['null','einem','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn','elf'];
const leiste=(n,N)=>`<div role="img" aria-label="Schritt ${n} von ${N}" class="schritte" style="grid-template-columns:repeat(${N},minmax(0,1fr))">${Array.from({length:N},(_,i)=>`<i${i<n?' class="an"':''}></i>`).join('')}</div>`;
// Begrüssung, dann die Folien der Reihe nach. pre: Anfang der Vorlagen, tab: Reiter der Begrüssung, txt: was in den Texten einzusetzen ist
function folge(pre,ids,tab,done,txt={},gruss){
  S.view='tut';hush();document.body.classList.add('dunkel');const N=ids.length;
  const los=fokus=>{$('#tut-weg').onclick=done;if(fokus)$('#tut-go').focus({preventScroll:true});};
  const step=n=>{const h=fill(T(pre+ids[n-1]),{...txt,SCHRITT:leiste(n,N),WEITER:n<N?'Weiter':'Los geht’s'});show(h,h.match(/data-tab="(\w+)"/)[1]);$('#tut-go').onclick=n<N?()=>step(n+1):done;los(true);};
  const first=()=>{show(fill(T(pre+'0'),{...txt,N:ZAHL[N],...gruss?.html()}),tab);gruss?.bind(first);$('#tut-go').onclick=()=>step(1);los(!gruss);};
  first();
}
const zu=()=>{$('#tut-go').disabled=$('#tut-weg').disabled=true;};

// ---- Für alle ----
export function tutorial(from){
  const back=from||'start',m=S.data.me;let neu=m.new_days!=null;
  const can='fresh'in m&&(m.fresh||m.new_days!=null); // sich selbst als neu eintragen geht in der ersten Woche
  const done=async()=>{
    const was=m.new_days!=null;zu();
    if(neu!==was)try{const r=await rpc('be_new',{p_on:neu});if(r!=='ok')toast(TXT[r]||r);else if(neu&&ausgeblendet(S.data,'neu'))await zeige('neu',true);}catch(e){toast(why(e));}
    end();S.page=neu&&!was?'neu':back;await load();
  };
  folge('tut-',['start','training','kalender','ref','info','kontakt','profil'],'start',done,{TACHO:v25()?' Tippst du darauf, siehst du deine Saison und die Resultate aller Teams.':''},{
    html:()=>({NAME:esc(m.first_name||m.name.split(' ')[0]),NEU:can?T('tut-neu-'+(neu?1:0)):''}),
    bind:again=>{if($('#bin-neu'))$('#bin-neu').onclick=()=>{neu=!neu;again();$('#bin-neu').focus();};}});
}

// ---- Was jemand schon gesehen hat, merkt sich die Datenbank bei der Person (tick_step), also gilt es auf jedem Handy ----
const merkt=m=>Array.isArray(m?.done);
export const kennt=k=>!!S.data?.me?.done?.includes(k);
export async function gesehen(k){const m=S.data?.me;if(!m||kennt(k))return;m.done=[...(m.done||[]),k];await rpc('tick_step',{p_key:k,p_on:true}).catch(()=>{});}

// ---- Coaches und Admins: Karte auf der Startseite, bis sie das Tutorial angesehen, übersprungen oder die Karte geschlossen haben ----
const COACH='tutcoach',ADMIN='tutadmin',coach=m=>m?.role==='coach'||(m?.roles||[]).includes('coach');
const neuFuer=k=>{const m=S.data?.me;return !!m&&(m.db||0)>=13&&merkt(m)&&!kennt(k);};
export const karte=()=>neuFuer(COACH)&&coach(S.data.me)?'coach':neuFuer(ADMIN)&&boss(S.data)?'admin':null;
export const karteWeg=()=>gesehen(karte()==='admin'?ADMIN:COACH);
export const karteAuf=()=>(karte()==='admin'?adminTutorial:coachTutorial)('start');
// zuerst merken, dann laden: sonst stünde die Karte nochmals da
const fertig=(k,back)=>async()=>{zu();await gesehen(k);end();S.page=back;await load();};
export function coachTutorial(from){
  const db=S.data.me.db||0,push=db>=14;
  folge('tutc-',['planen','wer','statt','best','praesenz',db>=25&&'resultate',db>=18&&'ref','events','ordner'].filter(Boolean),'start',fertig(COACH,from||'start'),{PUSH1:push?` Wer Push-Nachrichten eingeschaltet hat, bekommt um ${pushUhr()} eine Erinnerung.`:'',
    PUSH6:push?' Mit einer Push-Nachricht erinnerst du alle zu der Zeit, die du wählst.':'',PUSHBILD:push?T('tutc-push'):'',WER:v28()?'Resultate und Stats sehen alle Mitglieder.':'Resultate sehen alle, Stats nur die Person selbst und die Coaches.'});
}
export function adminTutorial(from){
  folge('tuta-',[v23()&&'neue','leute','teams','mitteilung',v32()&&'tage','archiv',v28()?'jahr':v27()&&'saison','inhalte',S.data.me.role==='globaladmin'&&'global',v29()&&chef(S.data)&&'alt',S.data.me.role==='globaladmin'&&v30()&&'halle'].filter(Boolean),'admin',fertig(ADMIN,from||'start'),{
    ROLLEN:v27()?'mit der Rolle Vorstand schreibt sie Mitteilungen und plant Events, mit der Rolle Admin sieht sie auch diesen Bereich. Mehr als 2 Admins sind nicht möglich.'+(v30()?' Die Rolle «Sportverantwortlich» hat die gleichen Rechte. Vergeben kann sie nur ein Globaladmin.':''):'mit der Rolle Admin sieht sie auch diesen Bereich.',
    OHNETEAM:v30()?' Wer sein Team noch nicht kennt, hat «Noch offen» gewählt. Teile die Person danach bei «Mitglieder» ein.':'',NURDU:v30()?'du':'nur du',AUCHSPV:v30()?' Das können nur Globaladmins und Sportverantwortliche.':'',
    GEBEN:v27()?' Es kann zwei Globaladmins geben: Hier nimmst du jemanden dazu oder übergibst deine Rolle.':v26()?' Gibst du die Aufgabe ab, übergibst du hier den Globaladmin.':'',GEBENBILD:T(v27()?'tuta-zwei':v26()?'tuta-geben':'tuta-ban')});
}

// ---- Ref-App: einmal, wenn jemand den Reiter Ref zum ersten Mal öffnet. Danach ganz unten im Setup der Ref-App und im Profil. ----
// Das Handy merkt es sich auch, falls gerade keine Verbindung da ist. Bis Version 27 stand dort «1» und nichts in der Datenbank, das zieht hier nach.
const REFT='bb-reftut',REF='tutref',wer=()=>S.session?.user?.id||'1';
export const refNeu=()=>{
  if(kennt(REF))return false;let l;try{l=localStorage.getItem(REFT);}catch(e){return false;}
  if(l!=='1'&&l!==wer())return true;if(merkt(S.data?.me))gesehen(REF);return false;
};
export function refTutorial(from){
  try{localStorage.setItem(REFT,wer());}catch(e){}if(merkt(S.data?.me))gesehen(REF);
  folge('tutr-',['muenze','uhr','punkte','fouls','stats','setup'],'ref',()=>{$('#nav').inert=false;S.page=from||'ref';draw(true);$('.ra-tabs [aria-pressed=true]')?.focus({preventScroll:true});});
}
