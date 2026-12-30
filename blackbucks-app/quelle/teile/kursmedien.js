// Videos und Bilder im Grundkurs (ab Schritt 31): bei «Technik» ein Video pro Oberpunkt, bei «Material» Bilder. Ansehen dürfen sie alle.
// Hochladen und löschen können Coaches, Admins und die Verwaltung des Ordners, gleich in der Karte. Die anderen sehen diese Buttons nicht.
// Auch die Übungen bei «Meine Position» und «Allein trainieren» (teile/allein.js) haben hier ihre Videos: Eines davon ersetzt das Bild in 3D. Ihr Schlüssel ist «technik-x» und die Buchstaben der Übung.
// Videos liegen im Speicher «kurs» von Supabase, Bilder in der Datenbank. Was wohin gehört, sagt der Schlüssel der Karte (teile/kursdaten.js).
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,toast,sheet,v31} from './hilfe.js';
import {draw} from '../app.js';
import {shrink} from './fotos.js';
import {MAXSEC,RATE,RATE_GROSS} from './video.js';
import {MB,fmt,mega,klein,weg,videoInfo,arbeit,hochladen,abspielen} from './medien.js';
import {SEITEN} from './kursdaten.js';

const B='kurs',BILDER=6,MIT=['technik','material'];let kette=Promise.resolve(),laedt=0;
const TEXT={punkt_weg:'Diese Stelle im Kurs gibt es nicht mehr. Öffne die App neu.',video:'Dieses Video lässt sich nicht speichern. Versuche es nochmals.',medium_weg:'Das ist schon gelöscht.',voll:'Mehr Videos sind im Moment nicht möglich. Lösche zuerst eines, das es nicht mehr braucht.',kein_coach:'Das können nur Coaches, Admins und die Verwaltung des Ordners.',
  zu:'Dieses Gerät kann das Video nicht öffnen, andere vielleicht auch nicht. Lade es am besten mit dem Handy hoch, mit dem es gefilmt wurde.',
  lang:`Das Video ist länger als ${MAXSEC/60} Minuten. Kürze es zuerst in der Fotos-App.`,gross:`Das Video ist grösser als ${MB} MB. Kürze es zuerst in der Fotos-App.`,
  foto:'Dieses Bild lässt sich nicht verwenden. Nimm ein Foto im Format JPEG oder PNG.',bilder_voll:`Pro Oberpunkt sind ${BILDER} Bilder möglich. Lösche zuerst eines.`};
const gut=r=>{if(r.r!=='ok')throw {message:TEXT[r.r]||TXT[r.r]||r.r};return r;};
const grund=e=>why(e).replace(/^Das hat nicht geklappt: /,'');
const video=p=>/^technik-/.test(p),da=p=>(S.km?.medien||[]).filter(m=>m.punkt===p&&!!m.video===video(p)),titel=p=>Object.values(SEITEN).flat().find(t=>t[3]===p)?.[1]||'',offen=()=>S.page==='lernen'&&S.le?.s==='eigen'||MIT.includes(S.ku);

// Laden, sobald jemand den Kurs öffnet. neu: Beim Öffnen von «Technik» und «Material» schaut die App nach, ob etwas dazugekommen ist.
// Eines nach dem anderen: Nach dem Hochladen zählt immer der neueste Stand.
export const ladeMedien=neu=>{if(!v31()||!neu&&(S.km||laedt))return kette;laedt++;return kette=kette.then(holen).then(()=>{laedt--;});};
async function holen(){
  const who=S.session?.user?.id,vorher=JSON.stringify(S.km);
  try{const d=await rpc('kurs_medien');if(S.session?.user?.id===who)S.km=d||{edit:false,medien:[]};}catch(e){}
  // Läuft gerade ein Video, zeichnet die App nicht neu
  if(JSON.stringify(S.km)!==vorher&&S.view==='app'&&offen()&&!$('#app video'))draw();
}
// Beim Öffnen einer Lektion nachschauen, ob jemand etwas hochgeladen oder gelöscht hat
export const nachsehen=k=>{if(MIT.includes(k))ladeMedien(true);};

// ---- In der Karte: das Video steht über dem Text, Bilder darunter ----
export const hinweis=k=>MIT.includes(k)&&S.km?.edit?T('km-hinweis'):'';
export function karteMit(H,TEXT,p){
  const l=da(p),darf=!!S.km?.edit;let OBEN='',UNTEN='';
  if(video(p)){const m=l[0];
    if(m)OBEN=videoKarte(m,titel(p));
    if(darf)OBEN+=fill(T(m?'km-tun':'km-neu-video'),{ID:m?.id,P:p,A:titel(p)});
  }else{
    if(l.length)UNTEN=`<div class="km-bilder${l.length>1?' zwei':''}">${l.map((m,i)=>`<div>${fill(T('km-bild'),{ID:m.id,PIC:m.bild,W:m.b,HH:m.h,A:`${titel(p)}, Bild ${i+1}`})}${darf?fill(T('km-bild-weg'),{ID:m.id,A:`${titel(p)}, Bild ${i+1}`}):''}</div>`).join('')}</div>`;
    if(darf&&l.length<BILDER)UNTEN+=fill(T('km-neu-bild'),{P:p,LABEL:l.length?'Weitere Bilder hochladen':'Bilder hochladen',A:titel(p)});
  }
  return fill(T('km-karte'),{H,B:TEXT,OBEN,UNTEN});
}
// Für die Übungen: ihr Video, falls es eines gibt, und ob diese Person es ändern darf
export const videoZu=p=>da(p)[0],darfVideo=()=>v31()&&!!S.km?.edit;
export const videoKarte=(m,A)=>fill(T('km-video'),{ID:m.id,PIC:m.bild||'',W:m.b,HH:m.h,LABEL:`Video ${fmt(m.dauer)}`.trim(),A});
export const bindVideos=()=>$$('#app [data-kmv]').forEach(b=>b.onclick=()=>{const m=S.km.medien.find(x=>x.id===+b.dataset.kmv);if(m)abspielen(B,m.video,b,b.id,`aspect-ratio:${m.b}/${m.h};max-height:440px`);});
export function bindMedien(){
  ladeMedien();bindVideos();
  $$('#app [data-kmhoch]').forEach(b=>b.onclick=()=>waehlen(b.dataset.kmhoch));
  $$('#app [data-kmweg]').forEach(b=>b.onclick=()=>loeschen(+b.dataset.kmweg));
}

// ---- Hochladen und löschen ----
// Nach dem eigenen Hochladen oder Löschen zeichnet die App immer neu, auch wenn gerade ein Video offen ist
const frisch=async()=>{await ladeMedien(true);if($('#app video'))draw();};
const still=()=>$$('#app video').forEach(v=>v.pause());
// Mit Tastatur oder Vorlesen geht es danach in der gleichen Karte weiter. Steht ein Fenster offen, hat das den Vortritt.
const fokus=p=>byId('sheet')||byId('km-h-'+p)?.focus({preventScroll:true});
const meldung=(t,x)=>sheet(t,fill(T('km-meldung'),{TEXT:esc(x)}));
// Das Feld für Dateien liegt neben der Seite. So bleibt es da, auch wenn die App sie neu zeichnet, solange man in den Fotos wählt.
function dateien(v,nimm){
  still();const i=byId('km-datei')||document.body.appendChild(Object.assign(document.createElement('input'),{type:'file',id:'km-datei',hidden:true}));
  i.accept=v?'video/mp4,video/quicktime,video/x-m4v,video/webm,video/*':'image/*';i.multiple=!v;i.value='';
  i.onchange=()=>{const l=[...i.files];if(l.length)nimm(l);};i.click();
}
// Ein Video wählen und hochladen. ziel sagt, wie es heisst, ob es ein anderes ersetzt, wie es gespeichert wird, ob es eine Bildschirmaufnahme ist (gross) und wo es danach weitergeht. So braucht es auch «Hudl» (teile/lernen.js).
export const videoWahl=ziel=>dateien(true,l=>fragen(ziel,l[0]));
export const waehlen=(p,name=titel(p))=>video(p)?videoWahl({titel:name,alt:da(p).length,speichern:async(neu,i)=>{const r=await rpc('save_kurs_medium',{p_punkt:p,p_video:neu,p_dauer:i.dauer,p_data:i.poster,p_b:i.b,p_h:i.h});return r.r==='bilder_voll'?{r:'voll'}:r;},frisch,fokus:()=>fokus(p)}):dateien(false,l=>bilder(p,l));
const geht=i=>i.zu?TEXT.zu:i.dauer>MAXSEC?TEXT.lang:'';
// Zuerst zeigen, was gewählt ist. Erst der Tipp auf «Hochladen» startet, und nur nach einem Tipp darf das Handy das Video mit Ton abspielen.
function fragen(ziel,file){
  const kl=klein(file);if(!kl&&file.size>MB*1048576)return meldung('Zu gross',TEXT.gross);
  const info=videoInfo(file),alt=ziel.alt;let trotz=false;
  sheet(`Video: ${ziel.titel}`,fill(T('km-frage'),{NAME:esc(file.name),SUB:mega(file.size),TEXT:(alt?'Es ersetzt das bisherige Video. ':'')+(kl?'Die App macht es zuerst kleiner. Das dauert so lange wie das Video, lass die App dabei offen.':'Das Hochladen dauert einen Moment, lass die App dabei offen.')}),b=>b.dataset.km&&hoch(ziel,file,info,trotz));
  const e=byId('km-info');info.then(i=>{
    if(!e.isConnected)return;const x=geht(i),los=byId('km-los');
    if(i.dauer!=null)e.textContent=`${fmt(i.dauer)}, ${mega(file.size)}${kl&&!x?`, wird etwa ${mega(Math.max(1e5,i.dauer*(ziel.gross?RATE_GROSS:RATE)))}`:''}`;
    if(x)byId('km-text').textContent=x;
    // Was dieses Gerät nicht öffnen kann, geht erst nach dieser Warnung. Vielleicht irrt es sich.
    if(i.zu){trotz=true;los.textContent='Trotzdem hochladen';}else if(x)los.remove();
  });
}
async function hoch(ziel,file,info,trotz){
  const kl=klein(file),job=arbeit(kl&&file,null,ziel.gross);let neu=null;if(!kl)job.up();
  try{
    const i=await info,x=i.zu&&trotz?'':geht(i);if(x)throw {message:x};job.dauer=i.dauer;
    neu=await hochladen(B,file,job);
    const r=gut(await ziel.speichern(neu,i));
    neu=null;weg(B,r.weg);await ziel.frisch();toast('Gespeichert. Alle Mitglieder sehen das Video jetzt.');
  }catch(e){if(neu)weg(B,[neu]);job.close();if(e?.name==='AbortError')toast('Abgebrochen. Es ist nichts gespeichert.');else meldung('Das hat nicht geklappt',grund(e));}
  finally{job.close();}
  ziel.fokus?.();
}
async function bilder(p,l){
  const frei=BILDER-da(p).length,zuviel=l.length>frei,job=arbeit();l=l.slice(0,frei);let n=0,fehler=zuviel?`Pro Oberpunkt sind ${BILDER} Bilder möglich. Die übrigen sind nicht gespeichert.`:'';
  job.up(l.length===1?'Bild wird hochgeladen':'Bilder werden hochgeladen');
  try{
    for(const [i,f] of l.entries()){
      job.stand((i+.5)/l.length,`${i+1} von ${l.length}`);let r;
      try{r=await shrink(f,1200,260000);}catch(e){fehler=TEXT.foto;continue;}
      gut(await rpc('save_kurs_medium',{p_punkt:p,p_video:null,p_dauer:null,p_data:r.data,p_b:r.w,p_h:r.h}));n++;
    }
  }catch(e){fehler=grund(e);}
  if(n)await frisch();job.close();fokus(p);
  if(fehler)meldung(n?`${n===1?'Ein Bild':n+' Bilder'} gespeichert`:'Das hat nicht geklappt',fehler);else toast(n===1?'Bild gespeichert.':`${n} Bilder gespeichert.`);
}
// danach: die Frage bei einer Übung, dort kommt das Bild in 3D zurück
export function loeschen(id,frage='km-frage-weg'){
  const m=S.km.medien.find(x=>x.id===id);if(!m)return;still();
  sheet(m.video?'Video löschen?':'Bild löschen?',T(frage),async b=>{
    if(!b.dataset.km)return;
    try{const r=await rpc('remove_kurs_medium',{p_id:id});if(r.r!=='medium_weg')weg(B,gut(r).weg);await frisch();toast('Gelöscht.');}catch(e){toast(why(e));}
  });
}
