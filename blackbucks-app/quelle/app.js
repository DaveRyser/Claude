// Blackbucks-App: Reiter und Laden der Daten. Der Rest steht in teile/.
import {$,$$,T,byId,ready,sb,rpc,S,TXT,reset,why,say,toast,root,teams,mine,boss,rank,zf,coachy,privacy,trainer,v28,vorstand as imVorstand} from './teile/hilfe.js';
import {askCode} from './teile/zweifaktor.js';
import {show,login,newPw,join,wait,removed} from './teile/anmelden.js';
import {tutorial,due,refNeu,refTutorial} from './teile/tutorial.js';
import {training,bindCards} from './teile/training.js';
import {register as pushRegister,sync as pushSync,ask as pushAsk} from './teile/push.js';
import {bindCal} from './teile/ics.js';
import {start,kontakt,info,neu,profilTab,bindProfil} from './teile/seiten.js';
import {ordner,loadOrdner} from './teile/ordner.js';
import {kalender,bindEvents,fetchKurse} from './teile/kalender.js';
import {bindBlocks} from './teile/bausteine.js';
import {bindLate} from './teile/personen.js';
import {paint,forget} from './teile/fotos.js';
import {admin,loadFolk,loadJoin} from './teile/admin.js';
import {vorstand,loadZahlen} from './teile/vorstand.js';
import {loadNotes} from './teile/mitteilungen.js';
import {loadJahre} from './teile/jahre.js';
import {refapp,refBis} from './teile/refapp.js';
import {bindRef} from './teile/ref.js';
import {bindSpiele} from './teile/spiele.js';
import {sichtbar,geordnet,aufteilen} from './teile/reiter.js';
import {mehrAuf,mehrZu,offen as mehrOffen} from './teile/mehr.js';
import {kontrolleLaden} from './teile/kontrolle.js';
import {loadTage} from './teile/aktionstage.js';
import {pruefe,seite,bindNeu} from './teile/neues.js';
import {darfPlaene} from './teile/plaene.js';
import {feldBis} from './teile/feld.js';
import {uebtBis} from './teile/allein.js';
import {lernen} from './teile/lernen.js';
import {einfach,seite as einfachSeite,woerter} from './teile/einfach.js';
import {beimWechsel} from './teile/sprache.js';
import {gespeichert,nachtragen} from './teile/stimme.js';

// ---- Reiter: Neumitglieder haben dazu Neu, Coaches dazu Ordner, Admins dazu Admin, der Vorstand dazu Vorstand ----------------
const PAGES={start,training,kalender,ref:refapp,ordner,lernen,info,kontakt,neu,vorstand,admin,profil:profilTab},nav=$('#nav');
// Ordner: ab Schritt 9 für alle mit Zugang, davor nur der leere Platz für Coaches
// Ref: die Ref-App für alle, sie braucht keine Datenbank
export const darf=d=>['start','training','kalender','ref',(('ordner'in d.me?d.me.ordner:coachy(d.me))||darfPlaene(d))&&'ordner',(d.me.db||0)>=33&&'lernen','info','kontakt',d.me.new_days!=null&&'neu',rank(d)?'admin':imVorstand(d)&&'vorstand',d.teams&&'profil'].filter(Boolean);
// Was davon zu sehen ist und in welcher Reihenfolge, stellt jede Person im Profil ein (teile/reiter.js)
export const tabsOf=d=>geordnet(d,darf(d).filter(k=>sichtbar(d,k)));
// woran man erkennt, ob sich an der Leiste etwas geändert hat
const stand=({unten,mehr})=>unten.join()+(mehr.length?'|'+mehr.join():'');
const keep=p=>{try{p?sessionStorage.setItem('bb-reiter',p):sessionStorage.removeItem('bb-reiter');}catch(e){}};
export function bar(tabs){
  document.body.classList.toggle('tabs',!!tabs);nav.hidden=!tabs;if(!tabs){mehrZu({gleich:true});return nav.dataset.on='';}
  const t=aufteilen(S.data,tabs),{unten,mehr}=t,on=stand(t),n=unten.length;
  if(nav.dataset.on!==on){
    mehrZu({gleich:true});nav.dataset.on=on;nav.className=n>8?'eng acht neun':n>7?'eng acht':n>6?'eng':'';nav.innerHTML=unten.map(k=>T('n-'+k)).join('')+(mehr.length?T('n-mehr'):'');
    nav.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{mehrZu();go(b.dataset.go);});if(byId('n-mehr'))byId('n-mehr').onclick=()=>mehrOffen()?mehrZu():mehrAuf(mehr,go);
  }
  // Steht der offene Reiter unter «Mehr», leuchtet «Mehr». Ist der Reiter «Profil» ausgeblendet, leuchtet die Seite, von der jemand ins Profil ging.
  const da=S.page==='profil'&&!tabs.includes('profil')?S.pv:S.page;
  nav.querySelectorAll('button').forEach(b=>(b.dataset.go?b.dataset.go===da:mehr.includes(da))?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
}
// den offenen Reiter zeichnen; top: wieder oben anfangen
export function draw(top){
  const tabs=tabsOf(S.data);if(!tabs.includes(S.page)&&!(S.page==='profil'&&S.data.teams))S.page='start';
  const y=S.view==='app'&&!top?scrollY:0,f=document.activeElement?.id;
  const p=einfachSeite(S.page)||PAGES[S.page];S.view=p.fest?'form':'app';S.shown=JSON.stringify(S.data);keep(S.page);seite();document.body.classList.remove('dunkel');
  document.body.classList.toggle('einfach',einfach());
  root.innerHTML=p.html();bar(tabs);if(einfach())woerter(root);p.bind();bindCards();bindEvents();bindRef();bindSpiele();bindCal();bindLate();bindProfil();bindBlocks(open);bindNeu();privacy();paint();
  scrollTo(0,y);if(f&&f!=='app')byId(f)?.focus({preventScroll:true});
}
// Einen Reiter öffnen, immer in seinem Anfangszustand: alles zugeklappt. balken: im Admin gleich diesen Balken öffnen
export function go(p,balken=null){S.page=p;S.cal='events';S.inf='info';S.nt='start';S.ku=null;S.tr=S.open=S.ask=S.rm=S.ev=S.eask=S.who=S.ga=S.oz=S.le=S.weT=S.rf=S.sa=S.saT=S.person=S.jsure=S.tg=S.pv=null;S.ja=S.jt=S.jk=S.jx=S.koAdd=S.koRm=null;S.saN=10;S.rfm=S.jm=S.kr=S.fanAlle=false;if(S.pl)Object.assign(S.pl,{id:null,plan:null,ueb:null,alle:false,auf:{},n:5});S.ssure=null;S.bar=balken;
  // im Archiv bleibt nur offen, worin noch etwas nicht gespeichert ist
  if(p==='admin'){if(!S.arDraft[S.arOpen])S.arOpen=null;S.arAdd=S.arRm=false;}
  if(p==='ref'&&refNeu())return refTutorial();draw(true);load(true);if(p==='admin'){loadFolk();loadJoin();if(S.bar==='notes')loadNotes();if(S.bar==='tage')loadTage();if(['saison','saisons'].includes(S.bar)&&v28())loadJahre();}if(p==='vorstand')loadZahlen();if(p==='info'||p==='neu')fetchKurse();if(p==='ordner'){S.ordT=S.ordQ=null;loadOrdner();}}
// Verweise innerhalb der App, zum Beispiel von «Neu im Team» zu den Refkursen
function open(k){if(k==='ref'||k==='js'){S.page='kalender';S.cal=k;S.who=null;draw(true);fetchKurse();}else if(PAGES[k]&&darf(S.data).includes(k))go(k);}

// Eine andere Sprache: die offene Seite nochmals zeichnen, an der gleichen Stelle. Gewechselt wird nur beim Anmelden und im Profil.
beimWechsel(()=>{
  if(S.view==='t-login'){const f=$('form').elements,[m,p]=[f.email.value,f.pw.value];login(m);$('form').elements.pw.value=p;$('[data-sp][aria-pressed=true]').focus({preventScroll:true});}
  else if(S.data?.me){const y=scrollY,auf=$$('#app [id^="kl-"][aria-expanded=true]').map(b=>b.id);nav.dataset.on='';draw();auf.forEach(i=>byId(i)?.click());scrollTo(0,y);}
  toast('Die App ist jetzt auf Deutsch.');
});

// Gesperrt: nur dieser Bildschirm, ohne Reiter
function blocked(){show('gesperrt',T('gesperrt'));document.body.classList.add('dunkel');$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}

// ---- Daten laden. quiet: im Hintergrund, zeichnet nur neu, wenn sich etwas geändert hat ----
const LIVE=['start','training','kalender','kontakt','neu'],LIVEV=['app','gesperrt','wartet'];
// Damit die Anzeige aktuell bleibt, auch wenn andere etwas antippen: alle 20 Sekunden, solange jemand die App braucht. Hat zwei Minuten lang niemand getippt, einmal pro Minute.
// Was jemand selbst tut und das Öffnen der App laden immer sofort. Die Tests bauen die App mit kürzeren Zeiten.
const [TAKT,LEISE]=CONFIG.takt||[2e4,6e4],WACH=12e4;let geladen=0,getippt=Date.now();
export async function load(quiet){
  geladen=Date.now();
  const who=S.session?.user?.id,ep=S.epoch,gone=()=>S.session?.user?.id!==who||ep!==S.epoch;
  const schon=gespeichert();
  try{
    const team=()=>rpc('overview_team',{p_team:S.team,how_many:S.many});
    let d=await(S.team?team():S.many>5?rpc('overview_more',{how_many:S.many}):rpc('overview'));if(gone())return;
    // Verrät die Datenbank nicht, ob eine Authenticator-App eingerichtet ist, fragt die App Supabase selbst
    if(d?.me&&'aal'in d.me&&d.me.mfa==null&&rank(d)){try{const {data:a}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();S.factor=a?.nextLevel==='aal2';}catch(e){}}
    if(!trainer(d))S.team=null;
    else{
      const keys=(d.teams||teams()).map(t=>t.key),old=S.team;
      if(!keys.includes(S.team))S.team=mine(d.me)[0]||keys[0];
      // die erste Liste enthält alle eigenen Teams, Admins sehen aber immer eines allein
      if(old?old!==S.team:mine(d.me).length!==1){d=await team();if(gone())return;}
    }
    // Coaches: Trainings der letzten 24 Stunden, die noch niemand bestätigt hat, für die Startseite
    if(d.me&&!d.me.blocked){const ko=await kontrolleLaden(d,gone);if(gone())return;if(ko)d.ko=ko;}
    const first=!S.data?.me;nachtragen(d,schon);S.data=d;
    if(!d.me){
      // ab Schritt 23: Das Konto gibt es nicht mehr (abgelehnt), oder die Person wartet auf die Freigabe
      if(d.antrag?.weg)return removed();
      if(d.antrag){if(S.view!=='wartet')wait();return;}
      if(S.view!=='t-join')join();return;
    }
    if(d.me.blocked){if(S.view!=='gesperrt')blocked();return;}
    if(S.view==='gesperrt')return draw(true);
    if(S.view==='wartet')quiet=false; // eben freigegeben: weiter mit dem Tutorial
    pruefe();
    if(first){fetchKurse(true);pushSync();pushAsk().then(a=>{if(a&&!S.pushAsk){S.pushAsk=true;if(S.view==='app'&&S.page==='start')draw();}});}
    if(!quiet&&due())return tutorial();
    if(!quiet&&zf(d)==='code'&&!S.skip&&S.view!=='zf')return askCode();
    if(quiet){
      if(S.view!=='app')return;
      if(S.page==='admin'&&S.ant&&d.me.antraege!=null&&d.me.antraege!==S.ant.length)loadJoin();
      // Verglichen wird mit dem, was unten steht. So geht ein Reiter, der nur für heute da war, um Mitternacht von selbst weg.
      // Ist gerade eine Auswahlliste offen oder ein Video, wartet das Neuzeichnen, sonst ginge es einem unter dem Finger zu.
      if(nav.dataset.on===stand(aufteilen(d,tabsOf(d)))&&(!LIVE.includes(S.page)||S.shown===JSON.stringify(d)||document.activeElement?.closest?.('#app select')||$('#app video')))return paint();
    }
    draw(!quiet);if(S.page==='admin'){if(!S.folk)loadFolk();if(!S.ant)loadJoin();}if(S.page==='vorstand'&&!S.zahlen)loadZahlen();
  }catch(e){if(!quiet){show('err',T('t-err'));say(why(e));$('#again').onclick=()=>load();$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}}
}

// ---- Die Anmeldung gilt nur, solange die App benutzt wird. Nach 10 Minuten ohne Tippen, oder wenn die App 10 Minuten zu war, ist man abgemeldet. ----
// Supabase kann das im Gratis-Plan nicht selbst, darum macht es die App: Sie merkt sich, wann zuletzt jemand etwas getan hat.
// Die Tests bauen die App mit einer längeren Zeit, damit niemand mitten im Test abgemeldet wird. Online gelten 10 Minuten.
const IDLE=CONFIG.idle||10*6e4,LAST='bb-zuletzt';let mem=0,ending=false;
export const seen=()=>{mem=Date.now();try{localStorage.setItem(LAST,String(mem));}catch(e){}};
// gilt, was gespeichert ist. Nur ohne Speicher im Browser zählt, was die offene Seite selbst weiss.
// Läuft die Uhr der Ref-App, zählt das als Benutzung, bis 10 Minuten nach dem Ende der Halbzeit (teile/refapp.js)
const stamp=()=>{let t=null;try{t=localStorage.getItem(LAST);}catch(e){}return t!=null?+t||0:mem;},idle=()=>Date.now()-Math.max(stamp(),refBis(),feldBis(),uebtBis())>IDLE;
const touch=()=>{if(Date.now()-stamp()>1e4)seen();};
async function expire(){
  if(ending||!S.session)return;ending=true;S.idleOut=S.session.user?.email||'';
  try{await sb.auth.signOut({scope:'local'});}catch(e){}finally{ending=false;}
}
// läuft ein Video hoch, zählt das als Benutzung
const check=()=>{if(!S.session||document.hidden)return;if($('.busy'))return touch();if(idle())expire();};

if(!ready)show('setup',T('t-setup'));
else{
  // nur was jemand selbst tut: tippen, wischen, schreiben. Was die App selbst scrollt, zählt nicht.
  for(const k of ['pointerdown','keydown','touchstart','wheel','input'])addEventListener(k,e=>{if(e.isTrusted){getippt=Date.now();touch();}},{capture:true,passive:true});
  // Wer mit einem Link aus einer E-Mail kommt, ist gerade erst angekommen
  if(/access_token|refresh_token|[?&](code|token_hash)=/.test(location.hash+location.search))seen();
  setInterval(check,15000);pushRegister();
  addEventListener('pagehide',()=>{if(S.session)seen();});
  setInterval(()=>{const jetzt=Date.now();if(S.session&&LIVEV.includes(S.view)&&!document.hidden&&jetzt-geladen>=(jetzt-getippt<WACH?TAKT:LEISE))load(true);},1000);
  // Der Browser behält die Seite bis zu 10 Minuten, und auf dem Home-Bildschirm gibt es kein Neuladen. Darum prüft die App
  // beim Öffnen selbst: Zur neuesten Version liegt eine Datei stand-….txt auf dem Server. Fehlt die zu dieser Seite, ist sie alt.
  const fresh=async first=>{
    try{
      const r=await fetch(`stand-${document.documentElement.dataset.stand}.txt`,{method:'HEAD',cache:'no-store'});
      const busy=S.ask!=null||S.rm||Object.keys({...S.drafts,...S.arDraft,...S.koDraft}).length||$$('#app input').some(i=>i.type!=='radio'&&i.value)||refBis()>Date.now()||['feld','uebt'].includes(S.view);
      if(r.status!==404||busy||$('.busy')||!(LIVEV.includes(S.view)||first))return;
      if(Date.now()-(+sessionStorage.getItem('bb-neu')||0)<6e4)return;
      sessionStorage.setItem('bb-neu',Date.now());await fetch(location.href,{cache:'reload'});location.reload();
    }catch(x){}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(S.session)seen();return;}if(S.session&&idle()){expire();return;}getippt=Date.now();if(S.session){seen();if(LIVEV.includes(S.view))load(true);if(S.view==='app'&&S.page!=='start')fetchKurse(true);}fresh();});
  fresh(true);
  try{S.page=sessionStorage.getItem('bb-reiter')||'start';}catch(e){}
  sb.auth.onAuthStateChange((ev,s)=>{
    // Die erste Anmeldung dieser Seite: Wurde die App zu lange nicht benutzt, zuerst abmelden. Sonst gilt das Öffnen als Benutzung.
    // Supabase meldet beim Öffnen manchmal zuerst SIGNED_IN, dann INITIAL_SESSION. Darum zählt hier jedes Ereignis.
    const was=S.session?.user?.id;
    if(s&&!was){if(idle()&&ev!=='PASSWORD_RECOVERY'){S.session=s;expire();return;}seen();}
    S.session=s;setTimeout(()=>{if(!s){if(was){keep();forget();}const p=was?'start':S.page,m=S.idleOut,weg=S.weg;S.idleOut=S.weg=null;document.body.classList.remove('dunkel');reset();S.page=p;login(m??'',m!=null);if(weg)say(TXT.konto_weg);}else if(S.hold)return;else if(ev==='PASSWORD_RECOVERY'){S.epoch++;newPw();}else if(was!==s.user.id)load();},0);});
}
