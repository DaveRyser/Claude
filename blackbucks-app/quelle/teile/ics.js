// Termine in den eigenen Kalender: einzeln beim geöffneten Training oder Event, oder mehrere auf einmal unter Kalender → Download.
// Die Kalender-Datei (.ics) entsteht hier auf dem Handy.
// iPhone: Eine Datei direkt aus der App übernimmt das iPhone nicht, nur eine aus dem Internet. Darum legt die App die Datei kurz in den
//   eigenen Ordner im Speicher «kalender» (ab Schritt 16) und zeigt «Apple Kalender» als Link, der 10 Minuten gilt. Ein Link auf eine
//   andere Adresse öffnet das iPhone aus der App auf dem Home-Bildschirm in einem Safari-Fenster über der App. Dort zeigt es die Termine
//   mit «Alle hinzufügen», danach geht es mit «Fertig» zurück in die App. Beim nächsten Mal löscht die App die alte Datei.
// Android: Google Kalender oder eine Kalender-Datei. Computer: Kalender-Datei. Diese beiden gehen über keinen Server.
import {$$,T,byId,esc,fill,rpc,sb,S,why,toast,DAY,HM,iso,names,sheet,shut} from './hilfe.js';
import {draw} from '../app.js';

export const ios=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
export const android=()=>/Android/i.test(navigator.userAgent);

// ---- ein Termin, wie er in den Kalender kommt. Ohne Link: das iPhone zeigte ihn als Karte unter «Ort». Den Link zur Anmeldung eines Kurses gibt es in den Notizen. ----
const teamsOf=x=>x.teams||(x.team?[x.team]:[]);
const kurz=d=>`${DAY(d,{weekday:'short'})} ${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'short'})}, ${HM(d)}`;
const training=t=>({uid:'t'+t.id,title:`Training ${names(teamsOf(t))}`.trim(),place:t.place,start:t.starts_at,end:t.ends_at,
  note:`${t.closes_at?`An- und abmelden in der Blackbucks App bis ${kurz(t.closes_at)}.`:'An- und abmelden in der Blackbucks App.'}`});
// Events ohne Zeit (00:00) und solche über mehrere Tage stehen ganztägig im Kalender. Ohne Endzeit gelten 2 Stunden.
const event=e=>{const timed=HM(e.starts_at)!=='00:00',day=!timed||!!e.last_day;
  return {uid:'e'+e.id,title:e.title,place:e.place,start:e.starts_at,last:e.last_day,day,
    note:[day&&timed?`Beginn: ${HM(e.starts_at)}`:'',e.about||'',e.link?`Anmeldung: ${e.link}`:''].filter(Boolean).join('\n')};};

// Ref-Einsätze (ab Schritt 18): ein Termin pro Einsatz, vom ersten bis eine Stunde nach dem letzten eigenen Spiel. Abgesagte Plätze zählen nicht.
const POS=['Head Ref','Down Judge','Line Judge','Field Judge'];
const refEigene=r=>r.games.flatMap(g=>g.slots.map((s,i)=>s?.mine&&s.answer!==false?{g,p:i}:null).filter(Boolean));
const refTermin=r=>{const l=refEigene(r);if(!l.length||!l[0].g.starts_at)return null;
  return {uid:'r'+r.id,title:r.title?`Ref-Einsatz: ${r.title}`:'Ref-Einsatz',place:r.place,start:l[0].g.starts_at,end:new Date(new Date(l[l.length-1].g.starts_at).getTime()+36e5),
    note:[...l.map(({g,p})=>`${g.at} ${POS[p]}${g.name?` (${g.name})`:''}`),'Zu- oder absagen in der Blackbucks App.'].join('\n')};};

// ---- Kalender-Datei nach RFC 5545 ----
const p2=n=>String(n).padStart(2,'0');
const utc=d=>{d=new Date(d);return `${d.getUTCFullYear()}${p2(d.getUTCMonth()+1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}00Z`;};
const dd=s=>s.replace(/-/g,''),plus1=s=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
const ende=x=>x.end||new Date(new Date(x.start).getTime()+2*36e5);
const txt=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m);
// höchstens 75 Bytes pro Zeile, länger wird umgebrochen
function fold(l){const enc=new TextEncoder(),out=[];let cur='',n=0;for(const ch of l){const b=enc.encode(ch).length;if(n+b>(out.length?74:75)){out.push(cur);cur='';n=0;}cur+=ch;n+=b;}out.push(cur);return out.join('\r\n ');}
export function ics(items){
  const now=utc(Date.now()),L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Blackbucks Uni Bern//Blackbucks App//DE','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Blackbucks'];
  for(const x of items){
    L.push('BEGIN:VEVENT',`UID:${x.uid}@blackbucks-app`,'DTSTAMP:'+now);
    if(x.day){const a=iso(x.start);L.push('DTSTART;VALUE=DATE:'+dd(a),'DTEND;VALUE=DATE:'+dd(plus1(x.last||a)));}
    else L.push('DTSTART:'+utc(x.start),'DTEND:'+utc(ende(x)));
    L.push('SUMMARY:'+txt(x.title));if(x.place)L.push('LOCATION:'+txt(x.place));if(x.note)L.push('DESCRIPTION:'+txt(x.note));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');return L.map(fold).join('\r\n')+'\r\n';
}
// Google Kalender (Android): öffnet einen ausgefüllten neuen Termin
export const google=x=>'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:x.title,
  dates:x.day?`${dd(iso(x.start))}/${dd(plus1(x.last||iso(x.start)))}`:`${utc(x.start)}/${utc(ende(x))}`,details:x.note||'',location:x.place||''});

// ---- aufs Handy geben ----
// Android und Computer: als Datei herunterladen. Android öffnet sie mit der Kalender-App.
function give(items,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics(items)],{type:'text/calendar;charset=utf-8'}));a.download=name+'.ics';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);
  toast(android()?'Heruntergeladen. Öffne die Datei, dann übernimmt dein Kalender die Termine.':'Die Kalender-Datei ist heruntergeladen.');
}
// iPhone: die Datei in den eigenen Ordner legen und einen Link holen, der 10 Minuten gilt. Ältere Dateien kommen vorher weg.
export const v16=()=>(S.data?.me?.db||0)>=16;
const KAL='kalender',MIN10=600;
const rnd=()=>crypto.randomUUID?crypto.randomUUID():[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
// Den eigenen Ordner leeren: vor jeder neuen Datei, und wenn jemand das Konto löscht
export async function leeren(){
  const me=S.session?.user?.id;if(!me||!v16())return;const box=sb.storage.from(KAL);
  try{const {data}=await box.list(me,{limit:100});const alt=(data||[]).filter(f=>f.id).map(f=>me+'/'+f.name);if(alt.length)await box.remove(alt);}catch(e){}
}
async function ablegen(items){
  const me=S.session?.user?.id;if(!me)throw new Error('ohne Anmeldung');
  const box=sb.storage.from(KAL);await leeren();
  const name=`${me}/${rnd()}.ics`,up=await box.upload(name,new TextEncoder().encode(ics(items)),{contentType:'text/calendar',cacheControl:'0',upsert:false});
  if(up.error)throw up.error;
  const {data,error}=await box.createSignedUrl(name,MIN10);if(error)throw error;
  return data.signedUrl;
}
// iPhone: Auswahl «Apple Kalender». Zuerst «Wird vorbereitet …», dann ein Link. Der Tipp darauf öffnet die Termine, das Fenster hier schliesst sich.
let lauf=0;
function apple(items){
  if(!v16())return sheet('In meinen Kalender',T('cal-a-db'));
  const n=++lauf,sub=items.length>1?`Öffnet die ${items.length} Termine in deinem Kalender`:'Öffnet den Termin in deinem Kalender';
  sheet('In meinen Kalender',T('cal-a-0'),b=>{if(b.dataset.k==='nochmals')apple(items);});
  const setze=h=>{const r=byId('cal-apple');if(!r||n!==lauf)return null;const fokus=document.activeElement===r||document.activeElement?.dataset.close;r.outerHTML=h;const neu=byId('cal-apple');if(fokus)neu.focus({preventScroll:true});return neu;};
  ablegen(items).then(url=>{const a=setze(fill(T('cal-a-1'),{HREF:esc(url),SUB:sub})),t0=Date.now();
      // nach 9 Minuten wäre der Link bald abgelaufen: dann eine neue Datei bereitlegen
      if(a)a.onclick=e=>{e.stopPropagation();if(Date.now()-t0>54e4){e.preventDefault();return apple(items);}setTimeout(()=>{if(byId('cal-apple')===a)shut();},700);};})
    .catch(()=>setze(T('cal-a-2')));
}
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'Termin';
// ein Termin: beim geöffneten Training oder Event
function one(x){
  if(ios())return apple([x]);
  if(!android())return give([x],slug(x.title));
  sheet('In meinen Kalender',T('cal-g')+T('cal-f'),b=>{if(b.dataset.k==='google')window.open(google(x),'_blank','noopener');else if(b.dataset.k==='datei')give([x],slug(x.title));});
}
const find=k=>{const id=+k.slice(1);if(k[0]==='t'){const t=[...(S.data.trainings||[]),S.data.next].find(t=>t?.id===id);return t&&training(t);}
  if(k[0]==='r'){const r=(S.data.refs||[]).find(r=>r.id===id);return r&&refTermin(r);}
  const e=(S.data.events||[]).find(e=>e.id===id)||(S.kurse?.courses||[]).find(c=>c.id===id);return e&&event(e);};
export function bindCal(){$$('#app [data-ical]').forEach(b=>b.onclick=()=>{const x=find(b.dataset.ical);if(x)one(x);else toast('Diesen Termin gibt es nicht mehr.');});}
export const calBtn=key=>fill(T('cal-btn'),{KEY:key});

// ---- Kalender-Abo (ab Schritt 17): ein geheimer Link pro Person. Die Funktion «kalender» gibt dazu die Termine heraus. ----
// Ab Schritt 22 kommen die Termine direkt aus der Datenbank (public.kalender), weil Supabase den Kalender bei der Funktion nicht durchliess.
// Der Link trägt dann den öffentlichen Schlüssel der App mit, den ein Kalender sonst nicht mitschicken kann.
// iPhone: webcal-Link, das iPhone fragt «Abonnieren?». Sonst: Google Kalender im Browser, oder den Link kopieren.
export const v17=()=>(S.data?.me?.db||0)>=17;
const v22=()=>(S.data?.me?.db||0)>=22;
const aboUrl=t=>v22()?`${CONFIG.url}/rest/v1/rpc/kalender?t=${t}&apikey=${encodeURIComponent(CONFIG.key)}`:`${CONFIG.url}/functions/v1/kalender/${t}.ics`;
let aboLauf=0;
async function abo(neu){
  const n=++aboLauf;sheet('Kalender abonnieren',T('abo-0'),b=>{if(b.dataset.k==='nochmals')abo(neu);});
  let t=null;try{t=await rpc('abo_link',{p_neu:!!neu});}catch(e){}
  if(n!==aboLauf||!byId('abo-row'))return;
  if(!t||!/^[0-9a-f]{64}$/.test(t)){byId('abo-row').outerHTML=T('abo-err');return;}
  const https=aboUrl(t),webcal=https.replace(/^https?:/,'webcal:');
  const body=(ios()?fill(T('abo-apple'),{WEBCAL:esc(webcal)}):fill(T('abo-google'),{GOOGLE:esc('https://calendar.google.com/calendar/r?cid='+encodeURIComponent(webcal))}))
    +fill(T('abo-copy'),{SUB:ios()?'Für andere Kalender-Apps':'Für Samsung Kalender und andere Kalender-Apps'})
    +fill(T('abo-foot'),{HINT:android()?'Die App Google Kalender kann selbst nicht abonnieren. Tippe auf «Google Kalender», oder füge den Link am Computer bei calendar.google.com unter «Andere Kalender», «Per URL» ein. ':''});
  sheet(neu?'Neuer Link ist bereit':'Kalender abonnieren',body,async b=>{
    if(b.dataset.k==='kopieren'){try{await navigator.clipboard.writeText(https);toast('Link kopiert.');}catch(e){toast('Das Kopieren hat nicht geklappt.');}}
  });
  const a=byId('abo-link');if(a)a.onclick=e=>{e.stopPropagation();setTimeout(()=>{if(byId('abo-link')===a)shut();},700);};
  byId('abo-neu').onclick=e=>{e.stopPropagation();sheet('Neuen Link machen',T('abo-neu-ok'),b=>{if(b.dataset.k==='neu')abo(true);});};
}

// ---- Kalender → Download: alle kommenden Termine, angewählt. Abwählen, was man nicht will, dann mit einem Button ----
const heute=()=>iso(Date.now());
function lists(){
  const tr=(S.dl.trainings||[]).filter(t=>t.member!==false&&t.status!=='abgesagt'&&t.before_start!==false).map(t=>({k:'t'+t.id,x:training(t),
    a:`Training ${esc(names(teamsOf(t)))}`,b:`${DAY(t.starts_at,{weekday:'short'})} ${DAY(t.starts_at,{day:'numeric'})}. ${DAY(t.starts_at,{month:'short'})}, ${HM(t.starts_at)} bis ${HM(t.ends_at)}, ${esc(t.place)}`}));
  const ev=(S.data.events||[]).filter(e=>e.member!==false&&!e.cancelled&&(e.last_day||iso(e.starts_at))>=heute()).map(e=>({k:'e'+e.id,x:event(e),a:esc(e.title),b:esc(when(e)+', '+e.place)}));
  const ku=(S.kurse?.courses||[]).filter(c=>iso(c.starts_at)>=heute()).map(c=>({k:'e'+c.id,x:event(c),a:esc(c.title),b:esc(when(c)+', '+c.place)}));
  const rf=(S.data.refs||[]).map(r=>[r,refTermin(r)]).filter(x=>x[1]).map(([r,x])=>({k:'r'+r.id,x,a:esc(x.title),
    b:`${DAY(x.start,{weekday:'short'})} ${DAY(x.start,{day:'numeric'})}. ${DAY(x.start,{month:'short'})}, ab ${HM(x.start)}${r.place?', '+esc(r.place):''}`}));
  return [['t','Trainings',tr],['e','Events',ev],['r','Ref-Einsätze',rf],['k','Refkurse',ku]].filter(g=>g[2].length);
}
const when=e=>{const a=e.starts_at,t=HM(a)==='00:00'?'':`, ${HM(a)}`;return e.last_day?`${DAY(a,{day:'numeric'})}. ${DAY(a,{month:'short'})} bis ${DAY(e.last_day+'T12:00Z',{day:'numeric'})}. ${DAY(e.last_day+'T12:00Z',{month:'short'})}${t}`:`${DAY(a,{weekday:'short'})} ${DAY(a,{day:'numeric'})}. ${DAY(a,{month:'short'})}${t}`;};
export function download(){
  if(!S.dl?.trainings)return `<p style="margin:0">Wird geladen …</p>`;
  const gs=lists(),off=S.dl.off,n=gs.reduce((s,g)=>s+g[2].filter(i=>!off.has(i.k)).length,0);
  if(!gs.length)return (v17()?T('dl-abo'):'')+fill(T('soon-kalender'),{TEXT:'Im Moment steht nichts an, was du in deinen Kalender übernehmen kannst.'});
  return (v17()?T('dl-abo'):'')+T('dl-intro')+(android()?T('dl-android'):ios()?T('dl-ios'):'')+gs.map(([g,name,l])=>{const all=l.every(i=>!off.has(i.k));
    return `<section aria-labelledby="dlh-${g}" style="display:flex;flex-direction:column;gap:8px">${fill(T('dl-head'),{G:g,NAME:name,N:l.length,ALL:all?'Alle abwählen':'Alle auswählen',ON:all?'true':'false'})}${l.map(i=>fill(T('dl-row-'+(off.has(i.k)?0:1)),{K:i.k,A:i.a,B:i.b})).join('')}</section>`;}).join('')
    +fill(T('dl-save-'+(n?1:0)),{LABEL:n===1?'1 Termin in den Kalender':`${n} Termine in den Kalender`});
}
export async function loadDownload(){
  S.dl??={off:new Set()};if(S.dl.busy)return;S.dl.busy=true;
  try{const d=await rpc('overview_more',{how_many:60});S.dl.trainings=d?.trainings||[];}catch(e){S.dl.trainings=[];toast(why(e));}
  S.dl.busy=false;if(S.view==='app'&&S.page==='kalender'&&S.cal==='download')draw();
}
export function bindDownload(){
  if(!S.dl?.trainings)return;
  if(byId('abo-go'))byId('abo-go').onclick=()=>abo(false);
  $$('#app [data-dl]').forEach(c=>c.onchange=()=>{c.checked?S.dl.off.delete(c.dataset.dl):S.dl.off.add(c.dataset.dl);draw();byId('dl-'+c.dataset.dl)?.focus({preventScroll:true});});
  $$('#app [data-dlall]').forEach(b=>b.onclick=()=>{const g=lists().find(x=>x[0]===b.dataset.dlall);if(!g)return;const all=g[2].every(i=>!S.dl.off.has(i.k));g[2].forEach(i=>all?S.dl.off.add(i.k):S.dl.off.delete(i.k));draw();byId('dla-'+g[0])?.focus({preventScroll:true});});
  if(byId('dl-go'))byId('dl-go').onclick=()=>{const l=lists().flatMap(g=>g[2]).filter(i=>!S.dl.off.has(i.k)).map(i=>i.x);if(!l.length)return;if(ios())apple(l);else give(l,'Blackbucks-Termine');};
}
