// Alle Tutorials. Sie laufen gleich ab (folge), nie zwei gleichzeitig, und jede Person sieht sie von selbst nur einmal:
//  Mitglied  gleich nach der Anmeldung
//  Coach     Karte auf der Startseite
//  Admin     Karte auf der Startseite, erst nach der Karte für Coaches und wenn Zwei-Faktor bestätigt ist
//  Ref-App   beim ersten Öffnen des Reiters Ref
// Am Anfang wählt man kurz (drei Folien, das Wichtigste) oder lang (alle). Mit «Einfache Sprache» gibt es für Mitglieder ein eigenes, noch einfacheres (tute-).
// Danach stehen alle, die zu jemandem passen, im Profil bei «Dein Konto». Welche Folien es gibt, steht in den Listen, die Texte und Bilder in vorlagen-tutorials.mjs, die der Ref-App in vorlagen.mjs.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,hush,root,pushUhr,boss,chef,num,names,mine,abschnitt,v23,v25,v26,v27,v28,v29,v30,v32,v33} from './hilfe.js';
import {bar,draw,load,tabsOf} from '../app.js';
import {ausgeblendet,zeige} from './reiter.js';
import {einfach,stelle} from './einfach.js';
import {SP} from './sprache.js';

const KEY='bb-tutorial';
// Wurde die App mitten im Tutorial geschlossen, beginnt es beim nächsten Öffnen nochmals
export const due=()=>{try{return localStorage.getItem(KEY)===S.session?.user?.id;}catch(e){return false;}};
// eine Folie zeigen; tab ist der Reiter, um den es geht (unten hervorgehoben, aber nicht antippbar)
// Steht er unter «Mehr» (teile/mehr.js), leuchtet «Mehr», und die erste Folie dazu sagt es. In der Ref-App nicht: Die hat man dann ja schon gefunden.
let gesagt=new Set(),sag=true;
const show=(h,tab)=>{
  root.innerHTML=h;S.page=tab;bar(tabsOf(S.data));$('#nav').inert=true;scrollTo(0,0);
  if(sag&&byId('n-mehr')&&!byId('n-'+tab)&&!gesagt.has(tab)){gesagt.add(tab);root.querySelector('h1+p')?.append(` «${T('n-'+tab).match(/<span>(.+?)<\/span>/)[1]}» steht unter «Mehr».`);}
};
export function end(){document.body.classList.remove('dunkel');$('#nav').inert=false;try{localStorage.removeItem(KEY);}catch(e){}}

const leiste=(n,N)=>`<div role="img" aria-label="Schritt ${n} von ${N}" class="schritte" style="grid-template-columns:repeat(${N},minmax(0,1fr))">${Array.from({length:N},(_,i)=>`<i${i<n?' class="an"':''}></i>`).join('')}</div>`;
// Begrüssung mit der Wahl, dann die Folien der Reihe nach. pre: Anfang der Vorlagen, tab: Reiter der Begrüssung, txt: was in den Texten einzusetzen ist
// gruss: was auf der Begrüssung noch zu wählen ist. einfach() sagt, ob statt kurz oder lang das Tutorial in einfacher Sprache kommt.
function folge(pre,{kurz,lang},tab,done,txt={},gruss){
  S.view='tut';S.tut=pre;hush();document.body.classList.add('dunkel');let art='kurz';
  const los=fokus=>{$('#tut-weg').onclick=done;if(fokus)$('#tut-go').focus({preventScroll:true});};
  const step=(ids,n,p)=>{const N=ids.length,h=fill(T(p+ids[n-1]),{...txt,SCHRITT:leiste(n,N),WEITER:n<N?'Weiter':'Los geht’s'});show(h,h.match(/data-tab="(\w+)"/)[1]);$('#tut-go').onclick=n<N?()=>step(ids,n+1,p):done;los(true);};
  const first=()=>{
    const e=!!gruss?.einfach();gesagt.clear();sag=pre!=='tutr-';
    show(fill(T(pre+'0'),{...txt,WAHL:e?'':fill(T('tut-wahl'),{K:kurz.length,L:lang.length,KURZ:art==='kurz',LANG:art==='lang'}),...gruss?.html()}),tab);gruss?.bind(first);
    $$('#app [data-tw]').forEach(b=>{b.onclick=()=>{art=b.dataset.tw;first();$('#tw-'+art).focus({preventScroll:true});};b.onkeydown=x=>{if(/^Arrow/.test(x.key)){x.preventDefault();$('#tw-'+(art==='kurz'?'lang':'kurz')).click();}};b.tabIndex=b.dataset.tw===art?0:-1;});
    $('#tut-go').onclick=()=>e?step(['training','kalender','kontakt'],1,'tute-'):step(art==='kurz'?kurz:lang,1,pre);los(!gruss);
  };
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
  // Auf der Folie zur Startseite steht der eigene Name, die Nummer und das Team, wie danach in der App
  const NAME=esc(m.first_name||m.name.split(' ')[0]),kopf={NAME,NUM:num(m.number),TEAM:mine(m).length>2?'Mehrere Teams':esc(names(mine(m))),ZEIT:v28()?fill(T('ta-zeit'),{TEXT:esc(abschnitt(m.saison))}):'',TIEF:v28()?'tief':'',DE:SP==='de',EN:SP==='en',FR:SP==='fr'};
  folge('tut-',{kurz:['training','kalender','profil'],lang:['start','training','kalender','info','kontakt','ref',v33()&&'lernen','profil'].filter(Boolean)},'start',done,{...kopf,TACHO:v25()?' Tippst du auf den Tacho, siehst du deine Saison und die Resultate aller Teams.':'',
    KALENDER:v33()?'«Be a Fan» zeigt dir Resultate und Gamedays aller Teams. ':'Refkurse und J+S findest du unter «Kurse». ',INFO:v33()?'Dokumente und Links findest du unter «Weiteres».':'Der «Grundkurs» erklärt dir Regeln, Routen, Offense und Defense.',INFOBILD:T(v33()?'tut-info-neu':'tut-info-alt')},{
    einfach,html:()=>({GRUSS:einfach()?'Das ist die App vom Verein.':'Wir zeigen dir die App. Wie viel möchtest du sehen?',NEU:(merkt(m)?T('tut-ei-'+(einfach()?1:0)):'')+(can&&!einfach()?T('tut-neu-'+(neu?1:0)):'')}),
    bind:again=>{if($('#bin-neu'))$('#bin-neu').onclick=()=>{neu=!neu;again();$('#bin-neu').focus();};
      if($('#tut-ei'))$('#tut-ei').onclick=async e=>{e.currentTarget.disabled=true;try{await stelle(!einfach());}catch(x){toast(why(x));}if(S.view==='tut'){again();$('#tut-ei').focus();}};}});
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
  folge('tutc-',{kurz:['planen','wer','best'],lang:['planen','wer','statt','best','praesenz',db>=25&&'resultate',db>=18&&'ref','events','ordner',v33()&&'plaene',v33()&&'film'].filter(Boolean)},'start',fertig(COACH,from||'start'),{PUSH1:push?` Um ${pushUhr()} erinnert eine Push-Nachricht alle, die noch fehlen.`:'',
    PUSH6:push&&!v33()?' Mit einer Push-Nachricht erinnerst du alle zu der Zeit, die du wählst.':'',MEHR:v33()?' Dazu gehören ein Ablauf, eine Abstimmung und die fertige Nachricht für WhatsApp.':'',PUSHBILD:v33()?T('tutc-wa'):push?T('tutc-push'):'',PFEIL:T(v33()?'ev-up':'ev-down'),WER:v28()?'Resultate und Stats sehen alle Mitglieder.':'Resultate sehen alle, Stats nur die Person selbst und die Coaches.'});
}
export function adminTutorial(from){
  folge('tuta-',{kurz:[v23()&&'neue','leute','mitteilung'].filter(Boolean),lang:[v23()&&'neue','leute','teams','mitteilung',v32()&&'tage','archiv',v28()?'jahr':v27()&&'saison','inhalte',S.data.me.role==='globaladmin'&&'global',v29()&&chef(S.data)&&'alt',S.data.me.role==='globaladmin'&&v30()&&'halle'].filter(Boolean)},'admin',fertig(ADMIN,from||'start'),{
    ROLLEN:v27()?' Höchstens 2 Personen sind Admin.':'',WEITERES:v33()?' Statuten, Protokolle und Links kommen unter «Info» zu «Weiteres», mit dem Stift oben.':' Bei Info und Neu gibt es dafür oben auch einen Stift.',
    OHNETEAM:v30()?' Steht dort «Noch offen», teilst du die Person danach bei «Mitglieder» einem Team zu.':'',NURDU:v30()?'du':'nur du',AUCHSPV:v30()?' Das können nur Globaladmins und Sportverantwortliche.':'',
    GEBEN:v27()?' Hier nimmst du auch einen zweiten Globaladmin dazu oder übergibst deine Rolle.':v26()?' Hier übergibst du auch deine Rolle.':'',GEBENBILD:T(v27()?'tuta-zwei':v26()?'tuta-geben':'tuta-ban')});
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
  folge('tutr-',{kurz:['muenze','uhr','punkte'],lang:['muenze','uhr','punkte','fouls','stats','setup']},'ref',()=>{$('#nav').inert=false;S.page=from||'ref';draw(true);$('.ra-tabs [aria-pressed=true]')?.focus({preventScroll:true});});
}
