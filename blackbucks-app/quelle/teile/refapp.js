// Ref-App: eigener Reiter für alle. Münzwurf, Uhr mit Halbzeiten und Timeouts, Punkte, Stats, Fouls und Einstellungen.
// Der gleiche Code läuft auch als eigene App ohne Konto (refapp/). Was dort anders ist, steht in REF: hilfe.js hier, refapp/hilfe.js dort.
// Alles bleibt auf diesem Handy (localStorage), nichts geht an die Datenbank. Die Uhr rechnet mit der Uhrzeit, nicht mit Ticks:
// Sie stimmt auch, wenn das Handy kurz gesperrt war oder die App neu geladen hat.
import {$$,T,byId,esc,S,REF,toast,sheet,shut,DAY} from './hilfe.js';
import {draw} from '../app.js';
import {refTutorial} from './tutorial.js';
import {qr,teilen,refLink} from './qr.js';

const KEY=REF.key,MAXT=99*6e4+59e3;
const DEF={a:'Team A',b:'Team B',fa:REF.home,fb:'weiss',min:20,halves:2,warn:2,tos:2,toLen:60,sound:true};
const neu=(set=DEF,fouls=[])=>({v:1,set:{...set},half:1,left:set.min*6e4,run:false,t0:0,warned:false,tor:null,log:[],fouls,
  coin:{call:'a',say:'kopf',res:null,win:null,choice:null,ez:null,wahl2:null,dreh:false},tab:'uhr',stT:'a',fc:'10',q:''});
function lesen(){
  try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&x.v===1&&x.set){
    const s={...neu(),...x,set:{...DEF,...x.set}},pl=x.players||{};
    // Bis Version 22 gab es eine Spielerliste. Nummer und Name stehen jetzt direkt im Eintrag.
    for(const e of s.log)if('p' in e){const p=e.p!=null&&(pl[e.team]||[]).find(y=>y.id===e.p);if(p){if(p.nr&&!e.nr)e.nr=String(p.nr);if(p.name&&!e.nm)e.nm=p.name;}delete e.p;}
    delete s.players;return s;}}catch(e){}
  return neu();
}
let st=lesen();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){}};
const zeigt=()=>S.page==='ref'&&S.view==='app';
const neuZeichnen=oben=>{if(zeigt())draw(oben);};

// ---- Uhr ----
const rest=()=>st.run?Math.max(0,st.left-(Date.now()-st.t0)):st.left;
export const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
// Solange die Uhr oder ein Timeout läuft, meldet die App niemanden ab (app.js). Danach gelten wieder die 10 Minuten.
export const refBis=()=>Math.max(st.run?st.t0+st.left:0,st.tor?st.tor.end:0);
let tick=null;
function laufen(){if(tick||!(st.run||st.tor))return;tick=setInterval(schritt,200);}
function schritt(){
  const r=rest();
  if(st.run&&st.set.warn>0&&!st.warned&&r<=st.set.warn*6e4&&r>0){st.warned=true;save();signal('warn');}
  if(st.run&&r<=0){st.run=false;st.left=0;save();signal('ende');sperre(false);neuZeichnen();}
  if(st.tor&&Date.now()>=st.tor.end){st.tor=null;save();signal('to');neuZeichnen();}
  zeigen();
  if(!st.run&&!st.tor&&tick){clearInterval(tick);tick=null;}
}
function zeigen(){
  const t=mmss(rest());for(const i of ['ra-t','ra-big']){const e=byId(i);if(e&&e.textContent!==t)e.textContent=t;}
  const e=byId('ra-tor-t');if(e&&st.tor){const x=mmss(st.tor.end-Date.now());if(e.textContent!==x)e.textContent=x;}
}
// Ton: kurze Pieptöne, erzeugt auf dem Handy. Auf dem iPhone erst nach dem ersten Tippen auf Start.
let ac=null;
function ton(){
  try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;if(!ac)ac=new A();if(navigator.audioSession)navigator.audioSession.type='playback';if(ac.state==='suspended')ac.resume();return ac;}catch(e){return null;}
}
function piep(m){
  const c=ton();if(!c)return;let t=c.currentTime+0.03;
  for(const [f,d,p] of m){const o=c.createOscillator(),g=c.createGain();o.type='square';o.frequency.value=f;
    g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.3,t+0.01);g.gain.setValueAtTime(0.3,t+d/1000-0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+d/1000);
    o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+d/1000+0.02);t+=(d+p)/1000;}
}
const MUSTER={warn:[[1200,180,120],[1200,180,120],[1200,180,0]],ende:[[880,1000,0]],to:[[1000,250,150],[1000,250,0]]};
function signal(k){
  if(st.set.sound)piep(MUSTER[k]);
  try{navigator.vibrate?.(k==='ende'?[600,200,600]:[200,100,200]);}catch(e){}
  toast(k==='warn'?`Noch ${st.set.warn} ${st.set.warn===1?'Minute':'Minuten'}.`:k==='ende'?(st.half<st.set.halves?`Ende der ${st.half}. Halbzeit.`:'Spielende.'):'Timeout vorbei.');
  const c=byId('ra-uhr');if(c){c.classList.remove('ra-blink');void c.offsetWidth;c.classList.add('ra-blink');}
}
// Bildschirm bleibt an, solange die Uhr läuft, wo das Handy es erlaubt
let wl=null;
async function sperre(an){
  try{if(an&&!wl&&navigator.wakeLock&&document.visibilityState==='visible'){wl=await navigator.wakeLock.request('screen');wl.addEventListener('release',()=>{wl=null;});}
    else if(!an&&wl){const w=wl;wl=null;await w.release();}}catch(e){wl=null;}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(st.run)sperre(true);schritt();});
laufen();

function start(){
  if(rest()<=0)return toast('Die Zeit ist abgelaufen. Setze sie neu oder wechsle zur nächsten Halbzeit.');
  ton();st.run=true;st.t0=Date.now();save();laufen();sperre(true);neuZeichnen();
}
function stopp(){st.left=rest();st.run=false;save();sperre(false);neuZeichnen();}
function verschieben(ms){
  const war=rest()<=0,r=Math.min(MAXT,Math.max(0,rest()+ms));st.left=r;if(st.run)st.t0=Date.now();
  if(r>st.set.warn*6e4)st.warned=false;save();zeigen();
  if(st.run&&r<=0)schritt();else if(war!==(r<=0))neuZeichnen(); // am Spielende steht statt «Start» der Spielbericht
}
function setzen(){
  sheet('Zeit setzen',`${feld('Minuten und Sekunden','ra-zeit','text',mmss(rest()),'inputmode="numeric" placeholder="12:30" autocomplete="off"')}${knopf('Übernehmen','ok','gold')}`,b=>{
    if(b.dataset.k!=='ok')return;const v=b.closest('.sheet').querySelector('#ra-zeit').value.trim(),m=/^(\d{1,2})(?:[:.,](\d{1,2}))?$/.exec(v);
    if(!m||+(m[2]||0)>59)return toast('Schreib die Zeit so: 12:30');
    st.left=Math.min(MAXT,(+m[1]*60+(+(m[2]||0)))*1000);if(st.run)st.t0=Date.now();st.warned=st.left<=st.set.warn*6e4;save();neuZeichnen();});
  byId('ra-zeit')?.select();
}
function naechste(){
  if(st.half>=st.set.halves)return toast(`Das ist die letzte Halbzeit. Ein neues Spiel startest du im Setup.`);
  const los=()=>{st.half++;st.left=st.set.min*6e4;st.run=false;st.warned=false;st.tor=null;save();sperre(false);neuZeichnen();toast(`${st.half}. Halbzeit: ${mmss(st.left)} auf der Uhr.`);};
  if(rest()<=0&&!st.run)return los();
  sheet(`Zur ${st.half+1}. Halbzeit?`,`<p class="ra-st">Auf der Uhr sind noch ${mmss(rest())}. Die Uhr springt auf ${st.set.min}:00, die Timeouts beginnen neu.</p>${knopf(`Ja, ${st.half+1}. Halbzeit`,'ok','black')}`,b=>{if(b.dataset.k==='ok')los();});
}

// ---- Protokoll: daraus kommen Punkte, Timeouts und Stats ----
const ART={td:['Touchdown',6],xp1:['Extrapunkt 1',1],xp2:['Extrapunkt 2',2],saf:['Safety',2],int:['Interception',0],flag:['Flag Pull',0],sack:['Sack',0],to:['Timeout',0],foul:['Foul',0],coin:['Münzwurf',0]};
const punkte=t=>st.log.reduce((s,e)=>s+(e.team===t?(ART[e.k]?.[1]||0):0),0);
const toUsed=t=>st.log.filter(e=>e.k==='to'&&e.team===t&&e.half===st.half).length;
const name=t=>st.set[t]||(t==='a'?'Team A':'Team B');
const HA={a:'Home',b:'Away'};
const pers=(nr,nm)=>[nr?'#'+nr:'',nm||''].filter(Boolean).join(' ');
function eintrag(k,t,x={}){st.log.push({id:Date.now()+Math.random(),k,team:t,half:st.half,uhr:mmss(rest()),...x});save();}
function text(e){
  const pts=ART[e.k]?.[1],p=pers(e.nr,e.nm),q=pers(e.qnr,e.qnm);
  if(e.k==='foul')return `Foul gegen ${name(e.team)}: ${e.txt}${e.yds?` (${e.yds})`:''}${p?`, begangen von ${p}`:''}`;
  if(e.k==='coin')return `Münzwurf: ${e.txt==='zahl'?'Zahl':'Kopf'}, ${name(e.team)} gewinnt${e.choice?`, wählt ${WAHL[e.choice]}`:''}${e.fazit?`. ${e.fazit}`:''}`;
  return `${ART[e.k]?.[0]||e.k} ${name(e.team)}${pts?` (+${pts})`:''}${p||q?':':''}${p?' '+p:''}${q?`${p?',':''} geworfen von ${q}`:''}`;
}
// Nummer und Name aus dem Formular, aufgeräumt. Leer ist erlaubt: dann zählt es nur für das Team.
function person(f,pre){
  const nr=(f.querySelector(`#${pre}nr`)?.value||'').replace(/\D/g,'').slice(0,3),nm=(f.querySelector(`#${pre}nm`)?.value||'').replace(/\s+/g,' ').trim().slice(0,40);
  return {...(nr?{nr}:{}),...(nm?{nm}:{})};
}
// Wer diese Nummer im Team hat, steht vielleicht schon im Protokoll
function kennt(t,nr){
  if(!t||!nr)return '';
  for(let i=st.log.length-1;i>=0;i--){const e=st.log[i];if(e.team!==t)continue;if(e.nr===nr&&e.nm)return e.nm;if(e.qnr===nr&&e.qnm)return e.qnm;}
  return '';
}
const personFelder=(pre,legende,mehr='')=>`<fieldset class="ra-fs"><legend>${esc(legende)}</legend><div class="ra-g2s">${feld('Nummer',pre+'nr','text','','inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off"')}${feld('Name',pre+'nm','text','','maxlength="40" autocomplete="off" autocapitalize="words"')}</div>${mehr}</fieldset>`;
// Tippt man eine bekannte Nummer, steht der Name gleich da. Was man selbst schreibt, bleibt.
function vorschlag(f,pre,team){
  const nr=f.querySelector(`#${pre}nr`),nm=f.querySelector(`#${pre}nm`);if(!nr||!nm)return;
  nr.addEventListener('input',()=>{const v=nr.value.replace(/\D/g,'').slice(0,3);if(v!==nr.value)nr.value=v;
    if(nm.value&&nm.dataset.auto!=='1')return;const n=kennt(team(),v);nm.value=n;nm.dataset.auto=n?'1':'';});
  nm.addEventListener('input',()=>{nm.dataset.auto='';});
}
// Kleines Formular im Fenster. Enter springt ins nächste Feld, im letzten speichert es. speichern() gibt einen Fehlertext zurück oder nichts.
function formular(titel,inhalt,ok,speichern,fokus=true){
  const von=document.activeElement?.id;
  sheet(esc(titel),`<form class="ra-form" novalidate>${inhalt}<p class="ra-err" role="alert" hidden></p><button type="submit" class="ra-sk ra-sk-gold">${esc(ok)}</button></form>`);
  const f=byId('sheet')?.querySelector('form');if(!f)return null;
  const z=[...f.querySelectorAll('input:not([type=radio])')];
  z.forEach((x,i)=>{x.enterKeyHint=i<z.length-1?'next':'done';x.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&i<z.length-1){e.preventDefault();z[i+1].focus();}});});
  f.onsubmit=e=>{e.preventDefault();const err=speichern(f),m=f.querySelector('.ra-err');
    if(err){m.textContent=err;m.hidden=false;return;}
    shut();neuZeichnen();if(von)byId(von)?.focus({preventScroll:true});};
  if(fokus)z[0]?.focus();
  return f;
}
// Stat bei der Uhr: gleich ein Fenster für Nummer und Name. Bei Touchdown und XP auch, wer geworfen hat.
const FRAGE={td:'Wer hat gepunktet?',xp1:'Wer hat gepunktet?',xp2:'Wer hat gepunktet?',saf:'Wer hat die Safety gemacht?',int:'Wer hat den Ball abgefangen?',flag:'Wer hat die Flagge gezogen?',sack:'Wer hat den Sack gemacht?'};
const PASS=['td','xp1','xp2'];
function aktion(k,t){
  if(!FRAGE[k])return;
  const zeit=mmss(rest()),hz=st.half,pass=PASS.includes(k);
  const f=formular(`${ART[k][0]} ${name(t)}`,personFelder('ra-s',FRAGE[k])+(pass?personFelder('ra-q','Geworfen von','<p class="ra-hn">Leer lassen, wenn es ein Lauf war.</p>'):''),'Speichern',f=>{
    const a=person(f,'ra-s'),q=person(f,'ra-q');
    eintrag(k,t,{uhr:zeit,half:hz,...a,...(q.nr?{qnr:q.nr}:{}),...(q.nm?{qnm:q.nm}:{})});toast(`${text(st.log[st.log.length-1])}.`);
  });
  if(f){vorschlag(f,'ra-s',()=>t);vorschlag(f,'ra-q',()=>t);}
}
function timeout(t){
  if(toUsed(t)>=st.set.tos)return toast('Keine Timeouts mehr in dieser Halbzeit.');
  if(st.run){st.left=rest();st.run=false;sperre(false);}
  eintrag('to',t);st.tor={team:t,end:Date.now()+st.set.toLen*1000};save();laufen();neuZeichnen();
}
function zurueck(){
  const e=st.log.pop();if(!e)return;
  if(e.k==='to'&&st.tor&&st.tor.team===e.team)st.tor=null;
  if(e.k==='coin')st.coin={...st.coin,res:null,win:null,choice:null,ez:null,wahl2:null};
  save();toast(`Rückgängig: ${text(e)}.`);neuZeichnen();
}

// ---- Fouls: Liste nach Strafe, wie im Regelbuch der Refs ----
const KAT=[['10','10 Yds'],['5l','5 + LOD'],['5','5 Yds'],['lt','LOD / TO']];
const FOULS=[
  ['10','Loss of 10 Yards mit LOD oder AFD','Pass interference','Passbehinderung','10 Yards','Basic Spot',33],
  ['10','Loss of 10 Yards mit LOD oder AFD','Illegal contact','Illegaler Kontakt','10 Yards','Basic Spot',38],
  ['10','Loss of 10 Yards mit LOD oder AFD','Game interference','Spielbehinderung','10 Yards','Basic Spot',38],
  ['10','Loss of 10 Yards','Unsportsmanlike acts','Unsportliches Verhalten','10 Yards','Dead Ball',27],
  ['5l','Loss of 5 Yards mit LOD','Illegal kick by runner','Illegaler Kick durch Ballträger','5 Yards','Spot Foul',19],
  ['5l','Loss of 5 Yards mit LOD','Illegal run, Illegal run play','Illegaler Lauf / Laufspielzug','5 Yards','Scrimmage Line',19],
  ['5l','Loss of 5 Yards mit LOD','Illegal hand-off','Illegale Ballübergabe','5 Yards','Spot Foul',19],
  ['5l','Loss of 5 Yards mit LOD','Illegal forward pass','Illegaler Vorwärtspass','5 Yards','Spot Foul',35],
  ['5l','Loss of 5 Yards mit LOD','Illegal backward pass','Illegaler Rückwärtspass','5 Yards','Spot Foul',35],
  ['5l','Loss of 5 Yards mit LOD','Backward pass batted forward by passing team','Rückwärtspass vom werfenden Team nach vorne geschlagen','5 Yards','Spot Foul',19],
  ['5l','Loss of 5 Yards mit LOD','Jumping or Diving','Springen oder Hechten','5 Yards','Spot Foul',51],
  ['5l','Loss of 5 Yards mit LOD','Flag guarding','Flagge schützen','5 Yards','Spot Foul',52],
  ['5','Loss of 5 Yards','Illegal snap','Illegaler Snap','5 Yards','Dead Ball',19],
  ['5','Loss of 5 Yards','Delay of game','Spielverzögerung','5 Yards','Dead Ball',21],
  ['5','Loss of 5 Yards','Encroachment, false start','Übertritt, Fehlstart','5 Yards','Dead Ball',19],
  ['5','Loss of 5 Yards','Illegal Shift, illegal motion','Illegaler Shift, illegale Bewegung','5 Yards','Scrimmage Line',19],
  ['5','Loss of 5 Yards','Offside, disconcerting signals, illegal blitzer signal','Offside, störende Signale, illegales Blitzer-Signal','5 Yards','Dead Ball',18],
  ['5','Loss of 5 Yards','Illegal blitz','Illegaler Blitz','5 Yards','Scrimmage Line',18],
  ['5','Loss of 5 Yards','Shielding','Abschirmen','5 Yards','Basic Spot',43],
  ['5','Loss of 5 Yards','Illegal flag pull','Illegales Flaggenziehen','5 Yards','Basic Spot',52],
  ['5','Loss of 5 Yards','Illegal kicking a pass','Illegales Kicken eines Passes','5 Yards','Basic Spot',19],
  ['5','Loss of 5 Yards','Illegal participation','Illegale Teilnahme','5 Yards','Scrimmage Line',22],
  ['5','Loss of 5 Yards','Side line interference','Behinderung von der Seitenlinie','5 Yards','Scrimmage Line',27],
  ['5','Loss of 5 Yards','Charged timeout without a timeout left','Timeout ohne verbleibendes Timeout','5 Yards','Dead Ball',21],
  ['5','Loss of 5 Yards','Illegal Substitution','Illegale Auswechslung','5 Yards','Scrimmage Line',22],
  ['lt','Loss of Down','Delay of pass','Passverzögerung','Keine Yards','Scrimmage Line',21],
  ['lt','Loss of Down','Illegal touching','Illegale Ballberührung','Keine Yards','Scrimmage Line',19],
  ['lt','Charged Timeout','Player wearing illegal equipment not leaving field','Spieler mit unerlaubter Ausrüstung verlässt das Feld nicht','Keine Yards','Dead Ball',3],
  ['lt','Charged Timeout','Player with missing mandatory equipment not leaving field','Spieler mit fehlender Pflichtausrüstung verlässt das Feld nicht','Keine Yards','Dead Ball',3],
  ['lt','Charged Timeout','Player with bleeding wound not leaving field','Spieler mit blutender Wunde verlässt das Feld nicht','Keine Yards','Dead Ball',3],
  ['lt','Charged Timeout','Failed Coach\'s challenge','Erfolglose Coach\'s Challenge','Keine Yards','Dead Ball',3],
].map(([kat,ab,en,de,yds,spot,sig],i)=>({id:'s'+i,kat,ab,en,de,yds,spot,sig}));
const alle=()=>[...FOULS,...st.fouls.map(f=>({...f,ab:'Eigene Fouls',eigen:true}))];
const klein=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function foulListe(){
  const q=klein(st.q.trim()),l=q?alle().filter(f=>klein(f.en+' '+f.de).includes(q)):alle().filter(f=>f.kat===st.fc);
  if(!l.length)return `<p class="ra-st">${q?'Kein Foul gefunden.':'Hier gibt es noch keine Fouls.'}</p>`;
  let ab='',h='';
  for(const f of l){const kopf=q?KAT.find(k=>k[0]===f.kat)[1]+(f.eigen?', eigenes':''):f.ab;if(kopf!==ab){ab=kopf;h+=`<h3 class="ra-fh">${esc(ab)}</h3>`;}
    h+=`<button type="button" class="ra-foul" data-foul="${esc(f.id)}"><span><b>${esc(f.en)}</b><small>${esc(f.de)}</small></span><em><b>${esc(f.yds)}</b><small>${esc([f.spot,f.sig!==''&&f.sig!=null?'Signal '+f.sig:''].filter(Boolean).join(' · '))}</small></em></button>`;}
  return h;
}
// Foul: zuerst das Team, gegen das es geht, dann wer es begangen hat
function foul(id){
  const f=alle().find(x=>x.id===id);if(!f)return;
  const zeit=mmss(rest()),hz=st.half,gegen=g=>g.querySelector('[name=ra-ft]:checked')?.value;
  const teams=`<fieldset class="ra-fs"><legend>Foul gegen</legend><div class="seg">${['a','b'].map(t=>`<label><input type="radio" name="ra-ft" id="ra-ft-${t}" value="${t}"><span>${esc(name(t))}</span></label>`).join('')}</div></fieldset>`;
  const g=formular(f.en,`<p class="ra-st">${esc(f.de)}<br><b>${esc(f.yds)}</b>${f.spot?` · ${esc(f.spot)}`:''}${f.sig!==''&&f.sig!=null?` · Signal ${esc(f.sig)}`:''}</p>${teams}${personFelder('ra-f','Wer hat das Foul begangen?')}`,'Foul notieren',g=>{
    const t=gegen(g);if(t!=='a'&&t!=='b')return 'Wähle zuerst das Team, gegen das das Foul geht.';
    eintrag('foul',t,{uhr:zeit,half:hz,txt:f.en,yds:f.yds,...person(g,'ra-f')});toast(`${text(st.log[st.log.length-1])}.`);
  },false);
  if(!g)return;
  vorschlag(g,'ra-f',()=>gegen(g));
  g.querySelectorAll('[name=ra-ft]').forEach(r=>r.onchange=()=>{g.querySelector('.ra-err').hidden=true;g.querySelector('#ra-fnr').dispatchEvent(new Event('input'));});
  if(f.eigen){g.insertAdjacentHTML('beforeend',knopf('Eigenes Foul löschen','weg','rot'));
    g.querySelector('[data-k=weg]').onclick=()=>{shut();st.fouls=st.fouls.filter(x=>x.id!==f.id);save();neuZeichnen();toast('Eigenes Foul gelöscht.');};}
}
function eigenesFoul(){
  sheet('Eigenes Foul',`${feld('Name (Englisch)','ra-fen','text','','maxlength="80" autocomplete="off"')}${feld('Deutsch (freiwillig)','ra-fde','text','','maxlength="80" autocomplete="off"')}
    <div class="ra-sin"><label for="ra-fkat">Strafe</label><select id="ra-fkat">${KAT.map(([k,l])=>`<option value="${k}"${k===st.fc?' selected':''}>${l}</option>`).join('')}</select></div>
    ${feld('Spot (freiwillig)','ra-fspot','text','','maxlength="40" autocomplete="off" placeholder="Basic Spot"')}${feld('Signal (freiwillig)','ra-fsig','text','','inputmode="numeric" maxlength="3" autocomplete="off"')}${knopf('Speichern','ok','gold')}`,b=>{
    if(b.dataset.k!=='ok')return;const s=b.closest('.sheet'),v=i=>s.querySelector('#'+i).value.trim(),en=v('ra-fen');
    if(en.length<2)return toast('Gib dem Foul einen Namen.');
    const kat=v('ra-fkat'),yds={'10':'10 Yards','5l':'5 Yards','5':'5 Yards','lt':'Keine Yards'}[kat]||'';
    st.fouls.push({id:'e'+Date.now(),kat,en,de:v('ra-fde'),yds,spot:v('ra-fspot'),sig:v('ra-fsig').replace(/\D/g,'')});st.fc=kat;st.q='';save();neuZeichnen();toast('Eigenes Foul gespeichert.');});
  byId('ra-fen')?.focus();
}

// ---- Stats: pro Person, direkt aus dem Protokoll. Gleiche Nummer ist die gleiche Person, ohne Nummer zählt der Name. ----
const ZAEHL=[['td','TD'],['xp1','XP 1'],['xp2','XP 2'],['saf','Safety'],['int','INT'],['flag','Flag Pull'],['sack','Sack']],KURZ=Object.fromEntries(ZAEHL);
function leute(t){
  const m=new Map(),ohne={c:{},w:{},f:0,pts:0,n:0};
  const zu=(nr,nm)=>{const k=nr?'#'+nr:nm?'n:'+klein(nm):'';if(!k)return ohne;let p=m.get(k);if(!p)m.set(k,p={nr:nr||'',nm:'',c:{},w:{},f:0,pts:0,n:0});if(nm)p.nm=nm;return p;};
  for(const e of st.log){
    if(e.team!==t)continue;
    if(KURZ[e.k]){const p=zu(e.nr,e.nm);p.c[e.k]=(p.c[e.k]||0)+1;p.pts+=ART[e.k][1];p.n++;}
    else if(e.k==='foul'){const p=zu(e.nr,e.nm);p.f++;p.n++;}
    if(PASS.includes(e.k)&&(e.qnr||e.qnm)){const p=zu(e.qnr,e.qnm);p.w[e.k]=(p.w[e.k]||0)+1;p.n++;}
  }
  const l=[...m.values()].sort((x,y)=>y.pts-x.pts||y.n-x.n||(+x.nr||999)-(+y.nr||999)||klein(x.nm).localeCompare(klein(y.nm)));
  return {l,ohne:ohne.n?ohne:null};
}
function zeilen(p){
  const z=o=>ZAEHL.filter(([k])=>o[k]).map(([k,n])=>`${o[k]} ${n}`).join(' · ');
  const a=z(p.c),w=z(p.w);
  return [a?a+(p.pts?`, ${p.pts} ${p.pts===1?'Punkt':'Punkte'}`:''):'',w?'Geworfen: '+w:'',p.f?(p.f===1?'1 Foul':`${p.f} Fouls`):''].filter(Boolean);
}
function bericht(){
  const d=new Date(),z=[`Spielbericht vom ${DAY(d,{weekday:'short'})} ${DAY(d,{day:'numeric'})}.${DAY(d,{month:'numeric'})}.${DAY(d,{year:'numeric'})}`,`${name('a')} (Home) ${punkte('a')} : ${punkte('b')} ${name('b')} (Away)`];
  for(let h=1;h<=Math.max(st.half,...st.log.map(e=>e.half));h++){const l=st.log.filter(e=>e.half===h);if(!l.length)continue;z.push('',`${h}. Halbzeit`,...l.map(e=>`${e.uhr} ${text(e)}`));}
  for(const t of ['a','b']){const {l,ohne}=leute(t);if(!l.length&&!ohne)continue;
    z.push('',`Stats ${name(t)} (${HA[t]})`,...l.map(p=>`${pers(p.nr,p.nm)}: ${zeilen(p).join('; ')}`),...(ohne?[`Ohne Nummer und Name: ${zeilen(ohne).join('; ')}`]:[]));}
  return z.join('\n');
}
async function kopieren(){
  const txt=bericht();
  try{await navigator.clipboard.writeText(txt);toast('Spielbericht kopiert.');}
  catch(e){sheet('Spielbericht',`<div class="ra-sin"><label for="ra-ber">Markieren und kopieren</label><textarea id="ra-ber" rows="10" readonly>${esc(txt)}</textarea></div>`);byId('ra-ber')?.select();}
}

// WhatsApp öffnet sich mit dem Bericht als Text, dort wählt man, wer ihn bekommt
const perWhatsApp=()=>`<a class="ra-go ra-wa" id="ra-wa" href="https://wa.me/?text=${encodeURIComponent(bericht())}" target="_blank" rel="noopener">${T('ri-wa')}<span>Über WhatsApp teilen</span></a>`;

// ---- Münzwurf ----
const WAHL={angriff:'Angriff',verteidigung:'Verteidigung',seite:'Seite'};
let grad=0,wirft=false;
function werfen(){
  if(wirft)return;wirft=true;
  const res=crypto.getRandomValues(new Uint8Array(1))[0]<128?'kopf':'zahl',c=byId('ra-coin'),jetzt=(((grad%360)+360)%360)===180?'zahl':'kopf';
  grad+=1800+(res===jetzt?0:180);
  const fertig=()=>{wirft=false;const win=res===st.coin.say?st.coin.call:(st.coin.call==='a'?'b':'a');st.coin={...st.coin,res,win,choice:null,ez:null,wahl2:null};
    eintrag('coin',win,{txt:res});neuZeichnen();};
  if(!c||matchMedia('(prefers-reduced-motion: reduce)').matches)return fertig();
  c.style.transform=`rotateY(${grad}deg)`;setTimeout(fertig,1600);
}
function wahl(v){if(st.coin.choice!==v){st.coin.ez=null;st.coin.wahl2=null;}st.coin.choice=v;const e=[...st.log].reverse().find(x=>x.k==='coin');if(e)e.choice=v;fazit();save();neuZeichnen();}

// ---- Seitenwahl: Wählt der Gewinner Angriff oder Verteidigung, wählt das andere Team die Endzone, die es in der 1. Halbzeit verteidigt ----
// Die zwei Enden heissen 1 und 2. Ohne Drehen ist Ende 1 links. «Feld drehen» dreht nur das Bild, damit es zu deinem Platz am Feld passt.
const FARBEN=[['gelb','Gelb','#E4B009'],['weiss','Weiss','#FFFFFF'],['schwarz','Schwarz','#161616'],['rot','Rot','#D2302A'],['blau','Blau','#2563C9'],['gruen','Grün','#46B556'],['orange','Orange','#F07C1B'],['violett','Violett','#7B4BC4']];
const farbe=t=>(FARBEN.find(f=>f[0]===st.set['f'+t])||FARBEN.find(f=>f[0]===DEF['f'+t]))[2];
const hell=h=>{const n=parseInt(h.slice(1),16);return ((n>>16)*299+(n>>8&255)*587+(n&255)*114)/1000>150;};
// Wer wählt die Endzone, wer greift an? Bei «Angriff» oder «Verteidigung» wählt das andere Team die Endzone.
// Bei «Seite» wählt der Gewinner die Endzone, und das andere Team danach Angriff oder Verteidigung.
function lage(){
  const c=st.coin;if(!c.win||!WAHL[c.choice])return null;
  const los=c.win==='a'?'b':'a',seite=c.choice==='seite',waehler=seite?c.win:los,ander=waehler==='a'?'b':'a';
  const off=seite?(c.wahl2==='angriff'?los:c.wahl2==='verteidigung'?c.win:null):c.choice==='angriff'?c.win:los;
  const li=c.dreh?2:1,wer=n=>c.ez==null?null:n===c.ez?waehler:ander,rechts=c.ez!=null&&off!=null&&wer(li)===off;
  return {los,seite,waehler,off,li,re:3-li,wer,rechts,fertig:c.ez!=null&&off!=null};
}
const richtung=l=>`${name(l.off)} greift in der 1. Halbzeit von ${l.rechts?'links nach rechts':'rechts nach links'} an`;
function seitenwahl(){
  const c=st.coin,l=lage();if(!l)return '';
  // Querformat: Ende 1 ist links, mit «Feld drehen» rechts. Masse wie echt: 10 Yards Endzone, 50 Yards Feld, 25 Yards breit.
  const ez=(n,pos)=>{const t=l.wer(n);
    if(!t)return `<button type="button" class="ra-ez" id="ra-ez-${pos}" data-ez="${n}" aria-label="Endzone ${pos} verteidigen"><span>Endzone</span></button>`;
    const h=farbe(t);
    return `<button type="button" class="ra-ez ra-ez-on" id="ra-ez-${pos}" data-ez="${n}" aria-pressed="${t===l.waehler}" aria-label="Endzone ${pos}: ${esc(name(t))} verteidigt hier" style="background:${h};color:${hell(h)?'#000':'#fff'}"><span>${esc(name(t))}</span></button>`;};
  // Ball auf der 5-Yard-Linie des Teams im Angriff, ein Pfeil, der nach vorne breiter wird, die Spitze kurz vor der Endzone des Gegners
  let pfeil='';
  if(l.fertig){
    const h=farbe(l.off),rand=hell(h)?'#000':'#fff',x1=l.rechts?50:450,x2=l.rechts?485:15,d=l.rechts?1:-1,L=Math.abs(x2-x1),sp=u=>x1+d*u;
    const pts=[[26,-5],[L-44,-11],[L-44,-26],[L,0],[L-44,26],[L-44,11],[26,5]].map(([u,v])=>`${sp(u)},${125+v}`).join(' ');
    pfeil=`<g><polygon points="${pts}" fill="${h}" stroke="${rand}" stroke-width="3" stroke-linejoin="round" opacity=".95"/>
      <g transform="translate(${x1} 125)"><ellipse rx="21" ry="13" fill="#7A3E17" stroke="#fff" stroke-width="3"/><line x1="-8" x2="8" y1="0" y2="0" stroke="#fff" stroke-width="2.5"/>${[-4,0,4].map(v=>`<line x1="${v}" x2="${v}" y1="-4" y2="4" stroke="#fff" stroke-width="2"/>`).join('')}</g>
      <g transform="translate(${x1} 84)"><rect x="-52" y="-19" width="104" height="34" rx="17" fill="#000" stroke="${h}" stroke-width="3"/><text x="0" y="7" text-anchor="middle" class="ra-start">Offense</text></g></g>`;
  }
  const x=yd=>yd*10,linien=[5,10,15,20,30,35,40,45].map(yd=>`<line y1="0" y2="250" x1="${x(yd)}" x2="${x(yd)}" class="${yd===5||yd===45?'ra-l5':'ra-l'}"/>`).join('');
  const wahl2=l.seite&&c.ez!=null?`<h2>Wahl von ${esc(name(l.los))}</h2>${seg('wahl2',[['angriff','Angriff'],['verteidigung','Verteidigung']],c.wahl2,'Wahl von '+name(l.los),'ra-col')}`:'';
  const unten=l.fertig?`<p class="ra-fazit">${esc(richtung(l))}.</p>`:c.ez==null?'<p class="ra-st">Tippe auf eine Endzone.</p>':'';
  return `<section class="ra-box ra-seite" aria-live="polite"><h2>${esc(name(l.waehler))} wählt die Endzone, die es in der 1. Halbzeit verteidigt:</h2>
    <button type="button" class="ra-dreh" id="ra-dreh">${T('ri-dreh')}<span>Feld drehen</span></button>
    <div class="ra-feld" role="group" aria-label="Spielfeld von oben">${ez(l.li,'links')}<svg class="ra-turf" viewBox="0 0 500 250" aria-hidden="true">${[0,1,2,3,4,5,6,7,8,9].map(i=>`<rect y="0" x="${x(i*5)}" height="250" width="${x(5)}" class="${i%2?'ra-r2':'ra-r1'}"/>`).join('')}${linien}<line y1="0" y2="250" x1="${x(25)}" x2="${x(25)}" class="ra-l25"/>${pfeil}</svg>${ez(l.re,'rechts')}</div>
    ${wahl2}${unten}<button type="button" class="ra-link" id="ra-nochmal">Nochmals werfen</button></section>`;
}
// Ins Protokoll und in den Spielbericht, so wie das Feld gerade auf dem Handy steht
function fazit(){
  const c=st.coin,e=[...st.log].reverse().find(x=>x.k==='coin'),l=lage();if(!e)return;
  if(!l||!l.fertig){delete e.fazit;return;}
  e.fazit=(l.seite?`${name(l.los)} wählt ${WAHL[c.wahl2]}. `:'')+richtung(l);
}
function endzone(n){st.coin.ez=n==='2'||n===2?2:1;fazit();save();neuZeichnen();}
function wahl2(v){st.coin.wahl2=v==='verteidigung'?'verteidigung':'angriff';fazit();save();neuZeichnen();}

// ---- Setup ----
const zahlIn=(v,a,b,d)=>{const n=parseInt(String(v).replace(/\D/g,''),10);return Number.isFinite(n)?Math.min(b,Math.max(a,n)):d;};
function lies(){
  const v=i=>byId(i)?.value??'',s=st.set;
  const f=t=>{const k=document.querySelector(`[name=ra-f${t}]:checked`)?.value;return FARBEN.some(x=>x[0]===k)?k:s['f'+t]||DEF['f'+t];};
  return {a:v('ra-na').trim().slice(0,30)||'Team A',b:v('ra-nb').trim().slice(0,30)||'Team B',fa:f('a'),fb:f('b'),min:zahlIn(v('ra-min'),1,60,s.min),halves:zahlIn(v('ra-hz'),1,4,s.halves),
    warn:zahlIn(v('ra-warn'),0,10,s.warn),tos:zahlIn(v('ra-tos'),0,5,s.tos),toLen:zahlIn(v('ra-tol'),10,300,s.toLen),sound:!!byId('ra-ton')?.checked};
}
// Neues Spiel: Uhr, Punkte, Timeouts, Stats, Fouls und Münzwurf beginnen neu. Einstellungen und eigene Fouls bleiben, die Teamnamen nur auf Wunsch.
function spielNeu(set){
  const s=set&&set.min?set:st.set;
  sheet('Neues Spiel?',`<p class="ra-st">Uhr, Punkte, Timeouts, Stats, Fouls, Münzwurf, Teamnamen und Farben beginnen neu. Deine Einstellungen und eigenen Fouls bleiben.</p>${knopf('Ja, alles zurücksetzen','alles','gold')}${knopf('Zurücksetzen, Teams behalten','teams','line')}`,b=>{
    const k=b.dataset.k;if(k!=='alles'&&k!=='teams')return;
    const tab=st.tab;st=neu(k==='alles'?{...s,a:DEF.a,b:DEF.b,fa:DEF.fa,fb:DEF.fb}:s,st.fouls);st.tab=tab;grad=0;save();sperre(false);draw(true);
    toast(k==='alles'?'Neues Spiel. Die Teamnamen trägst du im Setup ein.':'Neues Spiel mit den gleichen Teams.');});
}
function frage(titel,txt,ok,los,art='black'){sheet(titel,`<p class="ra-st">${txt}</p>${knopf(ok,'ok',art)}`,b=>{if(b.dataset.k==='ok')los();});}

// ---- Bausteine ----
const knopf=(l,k,art)=>`<button type="button" class="ra-sk ra-sk-${art}" data-k="${esc(k)}">${esc(l)}</button>`;
const feld=(l,i,type,v,x='')=>`<div class="ra-sin"><label for="${i}">${esc(l)}</label><input id="${i}" type="${type}" value="${esc(v)}" ${x}></div>`;
const seg=(n,items,on,label,cls='')=>`<div class="ra-seg${cls?' '+cls:''}" role="group" aria-label="${esc(label)}">${items.map(([v,l])=>`<button type="button" id="ra-${n}-${v}" data-${n}="${v}" aria-pressed="${v===on}">${l}</button>`).join('')}</div>`;
const ein=(l,i,v,x)=>`<div class="ra-in"><label for="${i}">${l}</label><input id="${i}" value="${esc(v)}" autocomplete="off" ${x}></div>`;
// Trikotfarbe: färbt bei der Seitenwahl die Endzonen
const farbwahl=t=>{const on=st.set['f'+t]||DEF['f'+t];return `<fieldset class="ra-fw"><legend>Farbe ${t==='a'?'Home':'Away'}</legend><div>${FARBEN.map(([k,l,h])=>`<label title="${l}"><input type="radio" name="ra-f${t}" value="${k}"${k===on?' checked':''} aria-label="${l}"><span style="background:${h}"></span></label>`).join('')}</div></fieldset>`;};

const SEITE={
  uhr(){
    const warn=st.set.warn?` · Warnung bei ${st.set.warn}:00`:'';
    const to=['a','b'].map(t=>{const u=toUsed(t),n=st.set.tos,frei=Math.max(0,n-u);
      return `<div class="ra-to"><p><span>${esc(name(t))}</span><i role="img" aria-label="${frei} von ${n} Timeouts übrig">${'●'.repeat(frei)}${'○'.repeat(n-frei)}</i></p><button type="button" class="ra-b" id="ra-to-${t}" data-to="${t}"${frei?'':' disabled'}>Timeout</button></div>`;}).join('');
    const pt=['a','b'].map(t=>`<div class="ra-pt"><p class="ra-pn">${esc(name(t))} · ${punkte(t)}</p><button type="button" class="ra-td ra-td-${t}" id="ra-td-${t}" data-k="td" data-t="${t}">Touchdown<small>+6</small></button>
      <div class="ra-g3">${[['xp1','XP 1','+1'],['xp2','XP 2','+2'],['saf','Safety','+2']].map(([k,l,s])=>`<button type="button" class="ra-b ra-s" id="ra-${k}-${t}" data-k="${k}" data-t="${t}">${l}<small>${s}</small></button>`).join('')}</div>
      <div class="ra-g3">${[['int','INT'],['flag','Flag Pull'],['sack','Sack']].map(([k,l])=>`<button type="button" class="ra-b ra-s" id="ra-${k}-${t}" data-k="${k}" data-t="${t}">${l}</button>`).join('')}</div></div>`).join('');
    return `<section class="ra-box ra-clock" aria-label="Uhr"><div class="ra-big" id="ra-big">${mmss(rest())}</div><p class="ra-sub">${st.half}. Halbzeit von ${st.set.halves}${warn}</p>
      ${st.run?'<button type="button" class="ra-go ra-stop" id="ra-stop">Stopp</button>':st.half>=st.set.halves&&rest()<=0&&st.log.length?perWhatsApp():'<button type="button" class="ra-go" id="ra-start">Start</button>'}
      <div class="ra-g4">${[[-60,'−1:00','Eine Minute weniger'],[-10,'−0:10','10 Sekunden weniger'],[10,'+0:10','10 Sekunden mehr'],[60,'+1:00','Eine Minute mehr']].map(([d,l,a])=>`<button type="button" class="ra-b" data-dt="${d}" aria-label="${a}">${l}</button>`).join('')}</div>
      <div class="ra-g2"><button type="button" class="ra-b" id="ra-set">Zeit setzen</button><button type="button" class="ra-b" id="ra-next">Nächste Halbzeit</button></div></section>
      <section class="ra-box"><h2>Timeouts</h2><div class="ra-g2">${to}</div></section>
      <section class="ra-box"><h2>Punkte und Stats</h2><div class="ra-g2">${pt}</div><button type="button" class="ra-b" id="ra-undo"${st.log.length?'':' disabled'}>${T('ri-undo')}Letzten Eintrag rückgängig</button></section>`;
  },
  coin(){
    const c=st.coin,win=c.win?esc(name(c.win)):'',seite=c.res||c.say,sw=c.res?seitenwahl():'';grad=seite==='zahl'?180:0;
    return `<section class="ra-box"><h2>Wer ruft?</h2>${seg('call',[['a',esc(name('a'))],['b',esc(name('b'))]],c.call,'Wer ruft?')}<h2>Ansage</h2>${seg('say',[['kopf','Kopf'],['zahl','Zahl']],c.say,'Ansage')}
      <div class="ra-coin-w"><div class="ra-coin" id="ra-coin" style="transform:rotateY(${grad}deg)" aria-hidden="true"><div class="ra-f">${T('ra-kopf')}<b>Kopf</b></div><div class="ra-f ra-zahl"><b>Zahl</b></div></div></div>
      <button type="button" class="ra-go" id="ra-wirf">Münze werfen</button></section>
      ${c.res?`<section class="ra-box ra-res" aria-live="polite"><p class="ra-rk">${c.res==='kopf'?'Kopf':'Zahl'}</p><p>${win} gewinnt den Münzwurf</p><h2>Wahl von ${win}</h2>${seg('wahl',Object.entries(WAHL),c.choice,'Wahl','ra-col')}${sw?'':'<button type="button" class="ra-link" id="ra-nochmal">Nochmals werfen</button>'}</section>${sw}`:''}
      <button type="button" class="ra-b" id="ra-spiel">${T('ri-neu')}Neues Spiel</button>`;
  },
  stats(){
    const t=st.stT,{l,ohne}=leute(t);
    const kacheln=l.length?`<div class="ra-pl">${l.map(p=>`<div class="ra-p"><b>${esc(pers(p.nr,p.nm))}</b>${zeilen(p).map(z=>`<span>${esc(z)}</span>`).join('')}</div>`).join('')}</div>`
      :`<p class="ra-st">${ohne?'Noch niemand mit Nummer oder Name.':`Noch keine Stats für ${esc(name(t))}.`} Tippe bei der Uhr auf Touchdown, XP, Safety, INT, Flag Pull oder Sack und gib Nummer und Name ein.</p>`;
    const rest=ohne?`<p class="ra-st">Ohne Nummer und Name: ${esc(zeilen(ohne).join(' · '))}</p>`:'';
    const log=st.log.length?`<ol class="ra-log">${[...st.log].reverse().map(e=>`<li><time>${e.half}. HZ ${esc(e.uhr)}</time><span>${esc(text(e))}</span></li>`).join('')}</ol>`:'<p class="ra-st">Noch keine Einträge.</p>';
    return `<section class="ra-box"><h2>Stats</h2>${seg('stt',[['a',`${esc(name('a'))} · ${punkte('a')}`],['b',`${esc(name('b'))} · ${punkte('b')}`]],t,'Team')}${kacheln}${rest}</section>
      <section class="ra-box"><h2>Spielprotokoll</h2>${log}${perWhatsApp()}<button type="button" class="ra-b" id="ra-copy">${T('ri-copy')}Spielbericht kopieren</button></section>`;
  },
  fouls(){
    return `<section class="ra-box"><h2>Fouls</h2>${seg('fc',KAT,st.q.trim()?'':st.fc,'Strafe')}<div class="ra-q">${T('ri-search')}<input id="ra-q" type="search" value="${esc(st.q)}" placeholder="Foul suchen …" aria-label="Foul suchen" autocomplete="off" enterkeyhint="search"></div>
      <div class="ra-fl" id="ra-fl">${foulListe()}</div><button type="button" class="ra-b" id="ra-fneu">${T('ri-plus')}Eigenes Foul</button></section>`;
  },
  setup(){
    const s=st.set;
    return `<section class="ra-box"><h2>Teams</h2>${ein('Home-Team','ra-na',s.a,'maxlength="30"')}${farbwahl('a')}${ein('Away-Team','ra-nb',s.b,'maxlength="30"')}${farbwahl('b')}</section>
      <section class="ra-box"><h2>Spielzeit</h2><div class="ra-g2">${ein('Minuten pro Halbzeit','ra-min',s.min,'inputmode="numeric" maxlength="2"')}${ein('Anzahl Halbzeiten','ra-hz',s.halves,'inputmode="numeric" maxlength="1"')}
      ${ein('Warnung bei (Minuten, 0 = aus)','ra-warn',s.warn,'inputmode="numeric" maxlength="2"')}${ein('Timeouts pro Halbzeit','ra-tos',s.tos,'inputmode="numeric" maxlength="1"')}
      ${ein('Timeout-Dauer (Sekunden)','ra-tol',s.toLen,'inputmode="numeric" maxlength="3"')}</div>
      <label class="sw ra-sw"><span>Ton bei Warnung und Spielende</span><input type="checkbox" role="switch" id="ra-ton"${s.sound?' checked':''}><i></i></label>
      <button type="button" class="ra-go" id="ra-save">Speichern</button><button type="button" class="ra-b" id="ra-neustart">Uhr mit diesen Werten neu starten</button></section>
      <section class="ra-box"><h2>Neues Spiel</h2><p class="ra-st">Die Daten der Ref-App bleiben nur auf diesem Handy gespeichert.</p>
      <button type="button" class="ra-b" id="ra-neu">${T('ri-neu')}Neues Spiel</button><button type="button" class="ra-b" id="ra-fstd">Foul-Liste auf Standard</button><button type="button" class="ra-b ra-red" id="ra-alles">Alles zurücksetzen</button></section>
      ${REF.alle?`<section class="ra-box"><h2>App weitergeben</h2><p class="ra-st">Andere Refs scannen den Code, dann ist die App offen.</p><div class="ra-qr">${qr(refLink())}</div><button type="button" class="ra-b" id="ra-teilen">${T('ri-teilen')}Link weitergeben</button></section>${navigator.standalone||matchMedia('(display-mode: standalone)').matches?'':`
      <section class="ra-box"><h2>Auf den Home-Bildschirm</h2><p class="ra-st"><b>iPhone:</b> Tippe in Safari auf «Teilen», dann auf «Zum Home-Bildschirm».<br><b>Android:</b> Tippe in Chrome auf die drei Punkte, dann auf «App installieren» oder «Zum Startbildschirm hinzufügen».<br>Öffne sie dort einmal mit Internet. Danach geht sie auch ohne.</p></section>`}`:''}
      <button type="button" class="ra-link" id="ra-tut">Tutorial ansehen</button>${REF.fuss?`<p class="ra-sub">${esc(REF.fuss)}</p>`:''}`;
  },
};

export const refapp={
  html(){
    if(!SEITE[st.tab])st.tab='uhr';
    const tabs=[['coin','Münzwurf'],['uhr','Uhr'],['stats','Stats'],['fouls','Fouls'],['setup','Setup']].map(([k,l])=>`<button type="button" id="rt-${k}" data-rt="${k}" aria-pressed="${st.tab===k}">${T('ri-'+k)}<span>${l}</span></button>`).join('');
    const pa=punkte('a'),pb=punkte('b');
    const top=`<header class="ra-top"><h1 class="ra-h1">Ref-App</h1><div class="ra-sb" role="group" aria-label="Spielstand: ${esc(name('a'))} (Home) ${pa}, ${esc(name('b'))} (Away) ${pb}"><div class="ra-tm"><b class="ra-pa">${pa}</b><span class="ra-tn"><span>${esc(name('a'))}</span><small>Home</small></span></div>
      <div class="ra-mini" id="ra-uhr"><b id="ra-t">${mmss(rest())}</b><small>${st.half}. Halbzeit</small></div><div class="ra-tm ra-tb"><span class="ra-tn"><span>${esc(name('b'))}</span><small>Away</small></span><b class="ra-pb">${pb}</b></div></div>
      <nav class="ra-tabs" aria-label="Teile der Ref-App">${tabs}</nav></header>`;
    const tor=st.tor?`<div class="ra-tor" role="status"><span>Timeout ${esc(name(st.tor.team))}</span><b id="ra-tor-t">${mmss(st.tor.end-Date.now())}</b><button type="button" id="ra-tor-x">Beenden</button></div>`:'';
    return `<div class="ra">${top}${tor}<main class="ra-main">${SEITE[st.tab]()}</main></div>`;
  },
  bind(){
    document.body.classList.add('dunkel');
    const on=(i,f)=>{const e=byId(i);if(e)e.onclick=f;};
    $$('#app [data-rt]').forEach(b=>b.onclick=()=>{if(st.tab===b.dataset.rt)return;st.tab=b.dataset.rt;save();draw(true);byId('rt-'+st.tab)?.focus({preventScroll:true});});
    on('ra-tor-x',()=>{st.tor=null;save();draw();});
    // Uhr
    on('ra-start',start);on('ra-stop',stopp);on('ra-set',setzen);on('ra-next',naechste);on('ra-undo',zurueck);
    $$('#app [data-dt]').forEach(b=>b.onclick=()=>verschieben(+b.dataset.dt*1000));
    $$('#app [data-to]').forEach(b=>b.onclick=()=>timeout(b.dataset.to));
    $$('#app [data-k][data-t]').forEach(b=>b.onclick=()=>aktion(b.dataset.k,b.dataset.t));
    // Münzwurf
    $$('#app [data-call]').forEach(b=>b.onclick=()=>{st.coin.call=b.dataset.call;save();draw();});
    $$('#app [data-say]').forEach(b=>b.onclick=()=>{st.coin.say=b.dataset.say;save();draw();});
    $$('#app [data-wahl]').forEach(b=>b.onclick=()=>wahl(b.dataset.wahl));
    on('ra-wirf',werfen);on('ra-spiel',spielNeu);on('ra-nochmal',()=>{st.coin={...st.coin,res:null,win:null,choice:null,ez:null,wahl2:null};save();draw();});
    $$('#app [data-wahl2]').forEach(b=>b.onclick=()=>wahl2(b.dataset.wahl2));
    $$('#app [data-ez]').forEach(b=>b.onclick=()=>endzone(b.dataset.ez));on('ra-dreh',()=>{st.coin.dreh=!st.coin.dreh;fazit();save();neuZeichnen();byId('ra-dreh')?.focus({preventScroll:true});});
    // Stats
    $$('#app [data-stt]').forEach(b=>b.onclick=()=>{st.stT=b.dataset.stt;save();draw();});
    on('ra-copy',kopieren);
    // Fouls
    $$('#app [data-fc]').forEach(b=>b.onclick=()=>{st.fc=b.dataset.fc;st.q='';save();draw();});
    const q=byId('ra-q');if(q)q.oninput=()=>{st.q=q.value;save();byId('ra-fl').innerHTML=foulListe();bindFouls();$$('#app [data-fc]').forEach(b=>b.setAttribute('aria-pressed',String(!st.q.trim()&&b.dataset.fc===st.fc)));};
    const bindFouls=()=>$$('#app [data-foul]').forEach(b=>b.onclick=()=>foul(b.dataset.foul));bindFouls();
    on('ra-fneu',eigenesFoul);
    // Setup
    on('ra-save',()=>{st.set=lies();if(!st.run&&st.left>st.set.min*6e4)st.left=st.set.min*6e4;save();draw();toast('Gespeichert.');});
    on('ra-neustart',()=>frage('Uhr neu starten?',`Die Uhr springt auf ${lies().min}:00, die laufende Zeit ist weg. Punkte und Protokoll bleiben.`,'Ja, neu starten',()=>{st.set=lies();st.left=st.set.min*6e4;st.run=false;st.warned=false;save();sperre(false);draw();toast('Die Uhr ist bereit.');}));
    on('ra-neu',()=>spielNeu(lies()));on('ra-tut',()=>refTutorial());on('ra-teilen',()=>teilen('Ref-App',refLink(),toast));
    on('ra-fstd',()=>frage('Foul-Liste auf Standard?','Deine eigenen Fouls verschwinden. Die Standard-Liste bleibt.','Ja, eigene Fouls löschen',()=>{st.fouls=[];save();draw();toast('Foul-Liste ist wieder Standard.');},'rot'));
    on('ra-alles',()=>frage('Alles zurücksetzen?','Teams, eigene Fouls, Einstellungen, Punkte, Stats und Protokoll: Alles auf diesem Handy ist danach weg.','Ja, alles zurücksetzen',()=>{st=neu();try{localStorage.removeItem(KEY);}catch(e){}save();sperre(false);draw(true);toast('Alles zurückgesetzt.');},'rot'));
    laufen();zeigen();
  }};
