// Blackbucks-App: Reiter und Laden der Daten. Der Rest steht in teile/.
import {$,$$,T,byId,ready,sb,rpc,S,reset,why,say,root,teams,mine,boss,rank,zf,coachy,privacy} from './teile/hilfe.js';
import {askCode} from './teile/zweifaktor.js';
import {show,login,newPw,join} from './teile/anmelden.js';
import {tutorial,due} from './teile/tutorial.js';
import {training,bindCards} from './teile/training.js';
import {start,kontakt,info,neu,bindProfil} from './teile/seiten.js';
import {ordner,loadOrdner} from './teile/ordner.js';
import {kalender,bindEvents,fetchKurse} from './teile/kalender.js';
import {bindBlocks} from './teile/bausteine.js';
import {bindLate} from './teile/personen.js';
import {paint,forget} from './teile/fotos.js';
import {admin,loadFolk} from './teile/admin.js';
import {loadNotes} from './teile/mitteilungen.js';

// ---- Reiter: Mitglieder 5, Neumitglieder dazu Neu, Coaches dazu Ordner, Admins dazu Admin ----------------
const PAGES={start,training,kalender,ordner,info,kontakt,neu,admin},nav=$('#nav');
// Ordner: ab Schritt 9 für alle mit Zugang, davor nur der leere Platz für Coaches
export const tabsOf=d=>['start','training','kalender',('ordner'in d.me?d.me.ordner:coachy(d.me))&&'ordner','info','kontakt',d.me.new_days!=null&&'neu',rank(d)&&'admin'].filter(Boolean);
const keep=p=>{try{p?sessionStorage.setItem('bb-reiter',p):sessionStorage.removeItem('bb-reiter');}catch(e){}};
export function bar(tabs){
  const on=tabs&&tabs.join();document.body.classList.toggle('tabs',!!tabs);nav.hidden=!tabs;if(!tabs)return nav.dataset.on='';
  if(nav.dataset.on!==on){nav.dataset.on=on;nav.className=tabs.length>7?'eng acht':tabs.length>6?'eng':'';nav.innerHTML=tabs.map(k=>T('n-'+k)).join('');nav.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));}
  nav.querySelectorAll('[data-go]').forEach(b=>b.dataset.go===S.page?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
}
// den offenen Reiter zeichnen; top: wieder oben anfangen
export function draw(top){
  const tabs=tabsOf(S.data);if(!tabs.includes(S.page))S.page='start';
  const y=S.view==='app'&&!top?scrollY:0,f=document.activeElement?.id;
  S.view='app';S.shown=JSON.stringify(S.data);keep(S.page);document.body.classList.remove('dunkel');
  root.innerHTML=PAGES[S.page].html();bar(tabs);PAGES[S.page].bind();bindCards();bindEvents();bindLate();bindProfil();bindBlocks(open);privacy();paint();
  scrollTo(0,y);if(f&&f!=='app')byId(f)?.focus({preventScroll:true});
}
export function go(p){S.page=p;S.cal='events';S.inf='info';S.open=S.ask=S.rm=S.ev=S.eask=S.who=S.ga=S.oz=null;draw(true);load(true);if(p==='admin'){loadFolk();if(S.bar==='notes')loadNotes();}if(p==='info'||p==='neu')fetchKurse();if(p==='ordner'){S.ordT=S.ordQ=null;loadOrdner();}}
// Verweise innerhalb der App, zum Beispiel von «Neu im Team» zu den Refkursen
function open(k){if(k==='ref'||k==='js'){S.page='kalender';S.cal=k;S.who=null;draw(true);fetchKurse();}else if(PAGES[k]&&tabsOf(S.data).includes(k))go(k);}

// Gesperrt: nur dieser Bildschirm, ohne Reiter
function blocked(){show('gesperrt',T('gesperrt'));document.body.classList.add('dunkel');$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}

// ---- Daten laden. quiet: im Hintergrund, zeichnet nur neu, wenn sich etwas geändert hat ----
const LIVE=['start','training','kalender','kontakt','neu'];
export async function load(quiet){
  const who=S.session?.user?.id,ep=S.epoch,gone=()=>S.session?.user?.id!==who||ep!==S.epoch;
  try{
    const team=()=>rpc('overview_team',{p_team:S.team,how_many:S.many});
    let d=await(S.team?team():S.many>5?rpc('overview_more',{how_many:S.many}):rpc('overview'));if(gone())return;
    // Verrät die Datenbank nicht, ob eine Authenticator-App eingerichtet ist, fragt die App Supabase selbst
    if(d?.me&&'aal'in d.me&&d.me.mfa==null&&rank(d)){try{const {data:a}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();S.factor=a?.nextLevel==='aal2';}catch(e){}}
    if(!boss(d))S.team=null;
    else{
      const keys=(d.teams||teams()).map(t=>t.key),old=S.team;
      if(!keys.includes(S.team))S.team=mine(d.me)[0]||keys[0];
      // die erste Liste enthält alle eigenen Teams, Admins sehen aber immer eines allein
      if(old?old!==S.team:mine(d.me).length!==1){d=await team();if(gone())return;}
    }
    const tabs=S.data?.me&&tabsOf(S.data).join(),first=!S.data?.me;S.data=d;
    if(!d.me){if(S.view!=='t-join')join();return;}
    if(d.me.blocked){if(S.view!=='gesperrt')blocked();return;}
    if(S.view==='gesperrt')return draw(true);
    if(first)fetchKurse(true);
    if(!quiet&&due())return tutorial();
    if(!quiet&&zf(d)==='code'&&!S.skip&&S.view!=='zf')return askCode();
    if(quiet){
      if(S.view!=='app')return;
      if(LIVE.includes(S.page)?S.shown===JSON.stringify(d):tabs===tabsOf(d).join())return paint();
    }
    draw(!quiet);if(S.page==='admin'&&!S.folk)loadFolk();
  }catch(e){if(!quiet){show('err',T('t-err'));say(why(e));$('#again').onclick=()=>load();$('#out').onclick=()=>sb.auth.signOut({scope:'local'});}}
}

if(!ready)show('setup',T('t-setup'));
else{
  // die Anzeige bleibt aktuell, auch wenn andere etwas antippen
  setInterval(()=>{if(S.session&&(S.view==='app'||S.view==='gesperrt')&&!document.hidden)load(true);},8000);
  // Der Browser behält die Seite bis zu 10 Minuten, und auf dem Home-Bildschirm gibt es kein Neuladen. Darum prüft die App
  // beim Öffnen selbst: Zur neuesten Version liegt eine Datei stand-….txt auf dem Server. Fehlt die zu dieser Seite, ist sie alt.
  const fresh=async first=>{
    try{
      const r=await fetch(`stand-${document.documentElement.dataset.stand}.txt`,{method:'HEAD',cache:'no-store'});
      const busy=S.ask!=null||S.rm||Object.keys({...S.drafts,...S.arDraft}).length||$$('#app input').some(i=>i.type!=='radio'&&i.value);
      if(r.status!==404||busy||!(S.view==='app'||first))return;
      if(Date.now()-(+sessionStorage.getItem('bb-neu')||0)<6e4)return;
      sessionStorage.setItem('bb-neu',Date.now());await fetch(location.href,{cache:'reload'});location.reload();
    }catch(x){}
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(S.session&&S.view==='app'){load(true);if(S.page!=='start')fetchKurse(true);}fresh();});
  fresh(true);
  try{S.page=sessionStorage.getItem('bb-reiter')||'start';}catch(e){}
  sb.auth.onAuthStateChange((ev,s)=>{const was=S.session?.user?.id;S.session=s;setTimeout(()=>{if(!s){if(was){keep();forget();}const p=was?'start':S.page;document.body.classList.remove('dunkel');reset();S.page=p;login();}else if(S.hold)return;else if(ev==='PASSWORD_RECOVERY'){S.epoch++;newPw();}else if(was!==s.user.id)load();},0);});
}
