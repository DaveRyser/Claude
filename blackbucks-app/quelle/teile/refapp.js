// Ref-App: eigener Reiter für alle. Münzwurf, Uhr mit Halbzeiten und Timeouts, Punkte, Stats, Fouls und Einstellungen.
// Alles bleibt auf diesem Handy (localStorage), nichts geht an die Datenbank. Die Uhr rechnet mit der Uhrzeit, nicht mit Ticks:
// Sie stimmt auch, wenn das Handy kurz gesperrt war oder die App neu geladen hat.
import {$$,T,byId,esc,S,toast,sheet,DAY} from './hilfe.js';
import {draw} from '../app.js';

const KEY='bb-ref',MAXT=99*6e4+59e3;
const DEF={a:'Team A',b:'Team B',min:20,halves:2,warn:2,tos:2,toLen:60,sound:true};
const neu=(set=DEF,players={a:[],b:[]},fouls=[])=>({v:1,set:{...set},half:1,left:set.min*6e4,run:false,t0:0,warned:false,tor:null,log:[],players,fouls,
  coin:{call:'a',say:'kopf',res:null,win:null,choice:null},tab:'uhr',stT:'a',fc:'10',q:''});
function lesen(){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&x.v===1&&x.set)return {...neu(),...x,set:{...DEF,...x.set},players:{a:[],b:[],...x.players}};}catch(e){}return neu();}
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
  if(rest()<=0)return toast('Die Zeit ist abgelaufen. Setz sie neu oder wechsle zur nächsten Halbzeit.');
  ton();st.run=true;st.t0=Date.now();save();laufen();sperre(true);neuZeichnen();
}
function stopp(){st.left=rest();st.run=false;save();sperre(false);neuZeichnen();}
function verschieben(ms){
  const r=Math.min(MAXT,Math.max(0,rest()+ms));st.left=r;if(st.run)st.t0=Date.now();
  if(r>st.set.warn*6e4)st.warned=false;save();zeigen();
  if(st.run&&r<=0)schritt();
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
const wer=(t,id)=>{const p=id&&st.players[t].find(x=>x.id===id);return p?`${p.nr?'#'+p.nr+' ':''}${p.name}`.trim():'';};
function eintrag(k,t,x={}){st.log.push({id:Date.now()+Math.random(),k,team:t,half:st.half,uhr:mmss(rest()),...x});save();}
function text(e){
  const p=wer(e.team,e.p),pts=ART[e.k]?.[1];
  if(e.k==='foul')return `Foul gegen ${name(e.team)}: ${e.txt}${e.yds?` (${e.yds})`:''}`;
  if(e.k==='coin')return `Münzwurf: ${e.txt==='zahl'?'Zahl':'Kopf'}, ${name(e.team)} gewinnt${e.choice?`, wählt ${WAHL[e.choice]}`:''}`;
  return `${ART[e.k]?.[0]||e.k} ${name(e.team)}${p?`, ${p}`:''}${pts?` (+${pts})`:''}`;
}
function aktion(k,t){
  const pl=st.players[t],fertig=p=>{eintrag(k,t,{p:p||null});toast(`${text(st.log[st.log.length-1])}.`);neuZeichnen();};
  if(!pl.length)return fertig(null);
  sheet(esc(`${ART[k][0]} ${name(t)}: Wer?`),pl.map(p=>knopf(`${p.nr?'#'+p.nr+' ':''}${p.name}`,'p'+p.id,'line')).join('')+knopf('Team (ohne Spieler)','team','line'),b=>{
    const k2=b.dataset.k;if(!k2)return;fertig(k2==='team'?null:+k2.slice(1));});
}
function timeout(t){
  if(toUsed(t)>=st.set.tos)return toast('Keine Timeouts mehr in dieser Halbzeit.');
  if(st.run){st.left=rest();st.run=false;sperre(false);}
  eintrag('to',t);st.tor={team:t,end:Date.now()+st.set.toLen*1000};save();laufen();neuZeichnen();
}
function zurueck(){
  const e=st.log.pop();if(!e)return;
  if(e.k==='to'&&st.tor&&st.tor.team===e.team)st.tor=null;
  if(e.k==='coin')st.coin={...st.coin,res:null,win:null,choice:null};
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
  ['5l','Loss of 5 Yards mit LOD','Backward pass batted forward by passing team','Rückwärtspass vom passenden Team nach vorne geschlagen','5 Yards','Spot Foul',19],
  ['5l','Loss of 5 Yards mit LOD','Jumping or Diving','Springen oder Hechten','5 Yards','Spot Foul',51],
  ['5l','Loss of 5 Yards mit LOD','Flag guarding','Flagge schützen','5 Yards','Spot Foul',52],
  ['5','Loss of 5 Yards','Illegal snap','Illegaler Snap','5 Yards','Dead Ball',19],
  ['5','Loss of 5 Yards','Delay of game','Spielverzögerung','5 Yards','Dead Ball',21],
  ['5','Loss of 5 Yards','Encroachment, false start','Übertritt, Fehlstart','5 Yards','Dead Ball',19],
  ['5','Loss of 5 Yards','Illegal Shift, illegal motion','Illegale Formation / Bewegung','5 Yards','Scrimmage Line',19],
  ['5','Loss of 5 Yards','Offside, disconcerting signals, illegal blitzer signal','Offside, störende Signale, illegales Blitzer-Signal','5 Yards','Dead Ball',18],
  ['5','Loss of 5 Yards','Illegal blitz','Illegaler Blitz','5 Yards','Scrimmage Line',18],
  ['5','Loss of 5 Yards','Shielding','Abschirmen','5 Yards','Basic Spot',43],
  ['5','Loss of 5 Yards','Illegal flag pull','Illegaler Flaggenzug','5 Yards','Basic Spot',52],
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
function foul(id){
  const f=alle().find(x=>x.id===id);if(!f)return;
  sheet(esc(f.en),`<p class="ra-st">${esc(f.de)}<br><b>${esc(f.yds)}</b>${f.spot?` · ${esc(f.spot)}`:''}${f.sig!==''&&f.sig!=null?` · Signal ${esc(f.sig)}`:''}</p>${knopf(`Foul gegen ${name('a')}`,'a','black')}${knopf(`Foul gegen ${name('b')}`,'b','gold')}${f.eigen?knopf('Eigenes Foul löschen','weg','rot'):''}`,b=>{
    const k=b.dataset.k;if(k==='a'||k==='b'){eintrag('foul',k,{txt:f.en,yds:f.yds});toast(`Foul gegen ${name(k)} notiert.`);neuZeichnen();}
    else if(k==='weg'){st.fouls=st.fouls.filter(x=>x.id!==f.id);save();neuZeichnen();toast('Eigenes Foul gelöscht.');}});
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

// ---- Stats: pro Spieler, und das Team ohne Spieler ----
const ZAEHL=[['td','TD'],['xp1','XP 1'],['xp2','XP 2'],['saf','Safety'],['int','INT'],['flag','Flag Pull'],['sack','Sack']];
function statText(t,id){
  const l=st.log.filter(e=>e.team===t&&(e.p||null)===(id||null));
  const s=ZAEHL.map(([k,n])=>[n,l.filter(e=>e.k===k).length]).filter(x=>x[1]).map(([n,c])=>`${c} ${n}`);
  const pts=l.reduce((a,e)=>a+(ART[e.k]?.[1]||0),0);
  return s.length?s.join(' · ')+(pts?`, ${pts} Punkte`:''):'Noch keine Stats';
}
function spieler(t){
  sheet(esc(`Spieler ${name(t)}`),`<div class="ra-g2s">${feld('Nummer','ra-pnr','text','','inputmode="numeric" maxlength="3" autocomplete="off"')}${feld('Name','ra-pname','text','','maxlength="40" autocomplete="off"')}</div>${knopf('Hinzufügen','ok','gold')}`,b=>{
    if(b.dataset.k!=='ok')return;const s=b.closest('.sheet'),nr=s.querySelector('#ra-pnr').value.replace(/\D/g,'').slice(0,3),nm=s.querySelector('#ra-pname').value.trim().slice(0,40);
    if(!nr&&!nm)return toast('Gib eine Nummer oder einen Namen ein.');
    st.players[t].push({id:Date.now(),nr,name:nm});save();neuZeichnen();toast('Spieler hinzugefügt.');});
  byId('ra-pnr')?.focus();
}
function kader(t){
  sheet(esc(`Kaderliste ${name(t)}`),`<div class="ra-sin"><label for="ra-kl">Eine Person pro Zeile, zuerst die Nummer</label><textarea id="ra-kl" rows="8" placeholder="7 Lea Muster&#10;12 Nico Beispiel"></textarea></div>${knopf('Übernehmen','ok','gold')}`,b=>{
    if(b.dataset.k!=='ok')return;const l=b.closest('.sheet').querySelector('#ra-kl').value.split(/\r?\n/).map(z=>/^\s*#?(\d{1,3})?[\s,.;:-]*(.*?)\s*$/.exec(z)).filter(m=>m&&(m[1]||m[2]));
    l.forEach((m,i)=>st.players[t].push({id:Date.now()+i,nr:m[1]||'',name:(m[2]||'').slice(0,40)}));save();neuZeichnen();toast(l.length===1?'1 Spieler übernommen.':`${l.length} Spieler übernommen.`);});
  byId('ra-kl')?.focus();
}
function einSpieler(t,id){
  const p=st.players[t].find(x=>x.id===id);if(!p)return;
  sheet(esc(wer(t,id)||'Spieler'),`<p class="ra-st">${esc(statText(t,id))}</p>${knopf('Spieler löschen','weg','rot')}`,b=>{
    if(b.dataset.k!=='weg')return;st.players[t]=st.players[t].filter(x=>x.id!==id);save();neuZeichnen();toast('Spieler gelöscht. Seine Einträge im Protokoll bleiben.');});
}
function bericht(){
  const z=[`Spielbericht vom ${DAY(Date.now(),{weekday:'short'})} ${DAY(Date.now(),{day:'numeric'})}.${DAY(Date.now(),{month:'numeric'})}.${DAY(Date.now(),{year:'numeric'})}`,`${name('a')} ${punkte('a')} : ${punkte('b')} ${name('b')}`];
  for(let h=1;h<=Math.max(st.half,...st.log.map(e=>e.half));h++){const l=st.log.filter(e=>e.half===h);if(!l.length)continue;z.push('',`${h}. Halbzeit`,...l.map(e=>`${e.uhr} ${text(e)}`));}
  const s=['a','b'].flatMap(t=>[null,...st.players[t].map(p=>p.id)].map(id=>[t,id,statText(t,id)]).filter(x=>x[2]!=='Noch keine Stats').map(([t,id,s])=>`${name(t)}, ${id?wer(t,id):'Team'}: ${s}`));
  if(s.length)z.push('','Stats',...s);
  return z.join('\n');
}
async function kopieren(){
  const txt=bericht();
  try{await navigator.clipboard.writeText(txt);toast('Spielbericht kopiert.');}
  catch(e){sheet('Spielbericht',`<div class="ra-sin"><label for="ra-ber">Markieren und kopieren</label><textarea id="ra-ber" rows="10" readonly>${esc(txt)}</textarea></div>`);byId('ra-ber')?.select();}
}

// ---- Münzwurf ----
const WAHL={angriff:'Angriff',verteidigung:'Verteidigung',seite:'Seite'};
let grad=0,wirft=false;
function werfen(){
  if(wirft)return;wirft=true;
  const res=crypto.getRandomValues(new Uint8Array(1))[0]<128?'kopf':'zahl',c=byId('ra-coin'),jetzt=(((grad%360)+360)%360)===180?'zahl':'kopf';
  grad+=1800+(res===jetzt?0:180);
  const fertig=()=>{wirft=false;const win=res===st.coin.say?st.coin.call:(st.coin.call==='a'?'b':'a');st.coin={...st.coin,res,win,choice:null};
    eintrag('coin',win,{txt:res});neuZeichnen();};
  if(!c||matchMedia('(prefers-reduced-motion: reduce)').matches)return fertig();
  c.style.transform=`rotateY(${grad}deg)`;setTimeout(fertig,1600);
}
function wahl(v){st.coin.choice=v;const e=[...st.log].reverse().find(x=>x.k==='coin');if(e)e.choice=v;save();neuZeichnen();}

// ---- Setup ----
const zahlIn=(v,a,b,d)=>{const n=parseInt(String(v).replace(/\D/g,''),10);return Number.isFinite(n)?Math.min(b,Math.max(a,n)):d;};
function lies(){
  const v=i=>byId(i)?.value??'',s=st.set;
  return {a:v('ra-na').trim().slice(0,30)||'Team A',b:v('ra-nb').trim().slice(0,30)||'Team B',min:zahlIn(v('ra-min'),1,60,s.min),halves:zahlIn(v('ra-hz'),1,4,s.halves),
    warn:zahlIn(v('ra-warn'),0,10,s.warn),tos:zahlIn(v('ra-tos'),0,5,s.tos),toLen:zahlIn(v('ra-tol'),10,300,s.toLen),sound:!!byId('ra-ton')?.checked};
}
function frage(titel,txt,ok,los,art='black'){sheet(titel,`<p class="ra-st">${txt}</p>${knopf(ok,'ok',art)}`,b=>{if(b.dataset.k==='ok')los();});}

// ---- Bausteine ----
const knopf=(l,k,art)=>`<button type="button" class="ra-sk ra-sk-${art}" data-k="${esc(k)}">${esc(l)}</button>`;
const feld=(l,i,type,v,x='')=>`<div class="ra-sin"><label for="${i}">${esc(l)}</label><input id="${i}" type="${type}" value="${esc(v)}" ${x}></div>`;
const seg=(n,items,on,label)=>`<div class="ra-seg" role="group" aria-label="${esc(label)}">${items.map(([v,l])=>`<button type="button" id="ra-${n}-${v}" data-${n}="${v}" aria-pressed="${v===on}">${l}</button>`).join('')}</div>`;
const ein=(l,i,v,x)=>`<div class="ra-in"><label for="${i}">${l}</label><input id="${i}" value="${esc(v)}" autocomplete="off" ${x}></div>`;

const SEITE={
  uhr(){
    const warn=st.set.warn?` · Warnung bei ${st.set.warn}:00`:'';
    const to=['a','b'].map(t=>{const u=toUsed(t),n=st.set.tos,frei=Math.max(0,n-u);
      return `<div class="ra-to"><p><span>${esc(name(t))}</span><i role="img" aria-label="${frei} von ${n} Timeouts übrig">${'●'.repeat(frei)}${'○'.repeat(n-frei)}</i></p><button type="button" class="ra-b" id="ra-to-${t}" data-to="${t}"${frei?'':' disabled'}>Timeout</button></div>`;}).join('');
    const pt=['a','b'].map(t=>`<div class="ra-pt"><p class="ra-pn">${esc(name(t))} · ${punkte(t)}</p><button type="button" class="ra-td ra-td-${t}" id="ra-td-${t}" data-k="td" data-t="${t}">Touchdown<small>+6</small></button>
      <div class="ra-g3">${[['xp1','XP 1','+1'],['xp2','XP 2','+2'],['saf','Safety','+2']].map(([k,l,s])=>`<button type="button" class="ra-b ra-s" id="ra-${k}-${t}" data-k="${k}" data-t="${t}">${l}<small>${s}</small></button>`).join('')}</div>
      <div class="ra-g3">${[['int','INT'],['flag','Flag Pull'],['sack','Sack']].map(([k,l])=>`<button type="button" class="ra-b ra-s" id="ra-${k}-${t}" data-k="${k}" data-t="${t}">${l}</button>`).join('')}</div></div>`).join('');
    return `<section class="ra-box ra-clock" aria-label="Uhr"><div class="ra-big" id="ra-big">${mmss(rest())}</div><p class="ra-sub">${st.half}. Halbzeit von ${st.set.halves}${warn}</p>
      ${st.run?'<button type="button" class="ra-go ra-stop" id="ra-stop">Stopp</button>':'<button type="button" class="ra-go" id="ra-start">Start</button>'}
      <div class="ra-g4">${[[-60,'−1:00','Eine Minute weniger'],[-10,'−0:10','10 Sekunden weniger'],[10,'+0:10','10 Sekunden mehr'],[60,'+1:00','Eine Minute mehr']].map(([d,l,a])=>`<button type="button" class="ra-b" data-dt="${d}" aria-label="${a}">${l}</button>`).join('')}</div>
      <div class="ra-g2"><button type="button" class="ra-b" id="ra-set">Zeit setzen</button><button type="button" class="ra-b" id="ra-next">Nächste Halbzeit</button></div></section>
      <section class="ra-box"><h2>Timeouts</h2><div class="ra-g2">${to}</div></section>
      <section class="ra-box"><h2>Punkte und Stats</h2><div class="ra-g2">${pt}</div><button type="button" class="ra-b" id="ra-undo"${st.log.length?'':' disabled'}>${T('ri-undo')}Letzten Eintrag rückgängig</button></section>`;
  },
  coin(){
    const c=st.coin,win=c.win?esc(name(c.win)):'',seite=c.res||c.say;grad=seite==='zahl'?180:0;
    return `<section class="ra-box"><h2>Wer ruft?</h2>${seg('call',[['a',esc(name('a'))],['b',esc(name('b'))]],c.call,'Wer ruft?')}<h2>Ansage</h2>${seg('say',[['kopf','Kopf'],['zahl','Zahl']],c.say,'Ansage')}
      <div class="ra-coin-w"><div class="ra-coin" id="ra-coin" style="transform:rotateY(${grad}deg)" aria-hidden="true"><div class="ra-f">${T('ra-kopf')}<b>Kopf</b></div><div class="ra-f ra-zahl"><b>Zahl</b></div></div></div>
      <button type="button" class="ra-go" id="ra-wirf">Münze werfen</button></section>
      ${c.res?`<section class="ra-box ra-res" aria-live="polite"><p class="ra-rk">${c.res==='kopf'?'Kopf':'Zahl'}</p><p>${win} gewinnt den Münzwurf</p><h2>Wahl von ${win}</h2>${seg('wahl',Object.entries(WAHL),c.choice,'Wahl')}<button type="button" class="ra-link" id="ra-nochmal">Nochmals werfen</button></section>`:''}`;
  },
  stats(){
    const t=st.stT,pl=st.players[t];
    const kacheln=`<div class="ra-p ra-p0"><b>Team (ohne Spieler)</b><span>${esc(statText(t,null))}</span></div>`+pl.map(p=>`<button type="button" class="ra-p" data-pl="${p.id}"><b>${esc(wer(t,p.id))}</b><span>${esc(statText(t,p.id))}</span></button>`).join('');
    const log=st.log.length?`<ol class="ra-log">${[...st.log].reverse().map(e=>`<li><time>${e.half}. HZ ${esc(e.uhr)}</time><span>${esc(text(e))}</span></li>`).join('')}</ol>`:'<p class="ra-st">Noch keine Einträge.</p>';
    return `<section class="ra-box"><h2>Stats</h2>${seg('stt',[['a',`${esc(name('a'))} · ${punkte('a')}`],['b',`${esc(name('b'))} · ${punkte('b')}`]],t,'Team')}<div class="ra-pl">${kacheln}</div>
      <div class="ra-g2"><button type="button" class="ra-b" id="ra-padd">${T('ri-user')}Spieler</button><button type="button" class="ra-b" id="ra-kader">${T('ri-list')}Kaderliste</button></div></section>
      <section class="ra-box"><h2>Spielprotokoll</h2>${log}<button type="button" class="ra-b" id="ra-copy">${T('ri-copy')}Spielbericht kopieren</button></section>`;
  },
  fouls(){
    return `<section class="ra-box"><h2>Fouls</h2>${seg('fc',KAT,st.q.trim()?'':st.fc,'Strafe')}<div class="ra-q">${T('ri-search')}<input id="ra-q" type="search" value="${esc(st.q)}" placeholder="Foul suchen …" aria-label="Foul suchen" autocomplete="off" enterkeyhint="search"></div>
      <div class="ra-fl" id="ra-fl">${foulListe()}</div><button type="button" class="ra-b" id="ra-fneu">${T('ri-plus')}Eigenes Foul</button></section>`;
  },
  setup(){
    const s=st.set;
    return `<section class="ra-box"><h2>Teams</h2>${ein('Team A','ra-na',s.a,'maxlength="30"')}${ein('Team B','ra-nb',s.b,'maxlength="30"')}</section>
      <section class="ra-box"><h2>Spielzeit</h2><div class="ra-g2">${ein('Minuten pro Halbzeit','ra-min',s.min,'inputmode="numeric" maxlength="2"')}${ein('Anzahl Halbzeiten','ra-hz',s.halves,'inputmode="numeric" maxlength="1"')}
      ${ein('Warnung bei (Minuten, 0 = aus)','ra-warn',s.warn,'inputmode="numeric" maxlength="2"')}${ein('Timeouts pro Halbzeit','ra-tos',s.tos,'inputmode="numeric" maxlength="1"')}
      ${ein('Timeout-Dauer (Sekunden)','ra-tol',s.toLen,'inputmode="numeric" maxlength="3"')}</div>
      <label class="sw ra-sw"><span>Ton bei Warnung und Spielende</span><input type="checkbox" role="switch" id="ra-ton"${s.sound?' checked':''}><i></i></label>
      <button type="button" class="ra-go" id="ra-save">Speichern</button><button type="button" class="ra-b" id="ra-neustart">Uhr mit diesen Werten neu starten</button></section>
      <section class="ra-box"><h2>Neues Spiel</h2><p class="ra-st">Die Daten der Ref-App bleiben nur auf diesem Handy gespeichert.</p>
      <button type="button" class="ra-b" id="ra-neu">Neues Spiel (Teams und Spieler behalten)</button><button type="button" class="ra-b" id="ra-fstd">Foul-Liste auf Standard</button><button type="button" class="ra-b ra-red" id="ra-alles">Alles zurücksetzen</button></section>`;
  },
};

export const refapp={
  html(){
    if(!SEITE[st.tab])st.tab='uhr';
    const tabs=[['coin','Münzwurf'],['uhr','Uhr'],['stats','Stats'],['fouls','Fouls'],['setup','Setup']].map(([k,l])=>`<button type="button" id="rt-${k}" data-rt="${k}" aria-pressed="${st.tab===k}">${T('ri-'+k)}<span>${l}</span></button>`).join('');
    const pa=punkte('a'),pb=punkte('b');
    const top=`<header class="ra-top"><h1 class="ra-h1">Ref-App</h1><div class="ra-sb" role="group" aria-label="Spielstand: ${esc(name('a'))} ${pa}, ${esc(name('b'))} ${pb}"><div class="ra-tm"><b class="ra-pa">${pa}</b><span>${esc(name('a'))}</span></div>
      <div class="ra-mini" id="ra-uhr"><b id="ra-t">${mmss(rest())}</b><small>${st.half}. Halbzeit</small></div><div class="ra-tm ra-tb"><span>${esc(name('b'))}</span><b class="ra-pb">${pb}</b></div></div>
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
    on('ra-wirf',werfen);on('ra-nochmal',()=>{st.coin={...st.coin,res:null,win:null,choice:null};save();draw();});
    // Stats
    $$('#app [data-stt]').forEach(b=>b.onclick=()=>{st.stT=b.dataset.stt;save();draw();});
    $$('#app [data-pl]').forEach(b=>b.onclick=()=>einSpieler(st.stT,+b.dataset.pl));
    on('ra-padd',()=>spieler(st.stT));on('ra-kader',()=>kader(st.stT));on('ra-copy',kopieren);
    // Fouls
    $$('#app [data-fc]').forEach(b=>b.onclick=()=>{st.fc=b.dataset.fc;st.q='';save();draw();});
    const q=byId('ra-q');if(q)q.oninput=()=>{st.q=q.value;save();byId('ra-fl').innerHTML=foulListe();bindFouls();$$('#app [data-fc]').forEach(b=>b.setAttribute('aria-pressed',String(!st.q.trim()&&b.dataset.fc===st.fc)));};
    const bindFouls=()=>$$('#app [data-foul]').forEach(b=>b.onclick=()=>foul(b.dataset.foul));bindFouls();
    on('ra-fneu',eigenesFoul);
    // Setup
    on('ra-save',()=>{st.set=lies();if(!st.run&&st.left>st.set.min*6e4)st.left=st.set.min*6e4;save();draw();toast('Gespeichert.');});
    on('ra-neustart',()=>frage('Uhr neu starten?',`Die Uhr springt auf ${lies().min}:00, die laufende Zeit ist weg. Punkte und Protokoll bleiben.`,'Ja, neu starten',()=>{st.set=lies();st.left=st.set.min*6e4;st.run=false;st.warned=false;save();sperre(false);draw();toast('Die Uhr ist bereit.');}));
    on('ra-neu',()=>frage('Neues Spiel?','Punkte, Uhr, Timeouts und Protokoll beginnen neu. Teams, Spieler und eigene Fouls bleiben.','Ja, neues Spiel',()=>{const s=lies();st=neu(s,st.players,st.fouls);save();sperre(false);draw(true);toast('Neues Spiel. Viel Erfolg!');}));
    on('ra-fstd',()=>frage('Foul-Liste auf Standard?','Deine eigenen Fouls verschwinden. Die Standard-Liste bleibt.','Ja, eigene Fouls löschen',()=>{st.fouls=[];save();draw();toast('Foul-Liste ist wieder Standard.');},'rot'));
    on('ra-alles',()=>frage('Alles zurücksetzen?','Teams, Spieler, eigene Fouls, Einstellungen, Punkte und Protokoll: Alles auf diesem Handy ist danach weg.','Ja, alles zurücksetzen',()=>{st=neu();try{localStorage.removeItem(KEY);}catch(e){}save();sperre(false);draw(true);toast('Alles zurückgesetzt.');},'rot'));
    laufen();zeigen();
  }};
