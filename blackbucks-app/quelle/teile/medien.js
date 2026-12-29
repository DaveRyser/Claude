// Videos hochladen und abspielen, gleich im Trainingsordner (teile/ordner.js) und im Grundkurs (teile/kursmedien.js). Kleiner macht sie teile/video.js.
// box ist der Speicher bei Supabase, «ordner» oder «kurs». Wer dort was darf, entscheidet die Datenbank.
import {$,$$,T,byId,root,sb,toast} from './hilfe.js';
import {shrinkVideo,needShrink,recType,plays} from './video.js';

const TYP={mov:'video/quicktime',mp4:'video/mp4',m4v:'video/x-m4v',webm:'video/webm'};
export const MB=50;
export const fmt=s=>s==null?'':`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`,mega=n=>(n/1048576).toFixed(1).replace('.',',')+' MB';
export const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
// Kann dieses Handy Videos kleiner machen, und lohnt es sich bei diesem?
export const kann=()=>!!recType(),klein=f=>kann()&&needShrink(f);
// Videos im Speicher löschen, die niemand mehr braucht. Klappt das nicht, bleibt die Datei liegen, die App läuft weiter.
export const weg=(box,l)=>l?.length&&sb.storage.from(box).remove(l).catch(()=>{});

// Länge, Masse und ein Vorschaubild aus einem Video. Gelingt etwas davon nicht, zum Beispiel im Stromsparmodus, geht es ohne.
// zu: Das Gerät kann die Datei nicht öffnen. Sie ist beschädigt, kein Video oder in einem Format, das es nicht kennt.
export function videoInfo(file){
  return new Promise(ok=>{
    const v=document.createElement('video'),u=URL.createObjectURL(file);let done=false,offen=false,d=null;
    const end=(src,zu=false)=>{if(done)return;done=true;URL.revokeObjectURL(u);ok({dauer:d,poster:src,zu,b:v.videoWidth||16,h:v.videoHeight||9});};
    v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
    v.onloadedmetadata=()=>{offen=true;d=isFinite(v.duration)?Math.round(v.duration):null;v.onseeked=()=>{try{const k=Math.min(1,640/(v.videoWidth||640)),c=document.createElement('canvas');
      c.width=Math.round((v.videoWidth||640)*k);c.height=Math.round((v.videoHeight||360)*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);end(c.toDataURL('image/jpeg',.8).slice(23));}catch(e){end(null);}};
      v.currentTime=Math.min(1,(v.duration||4)/4);};
    v.onerror=()=>end(null,!offen);setTimeout(()=>end(null),10000);v.src=u;
  });
}
async function upload(box,file,over){
  const ext=over?.ext||(file.name.split('.').pop()||'').toLowerCase(),typ=over?.type||(Object.values(TYP).includes(file.type)?file.type:TYP[ext]);
  if(!typ)throw {message:'Dieses Videoformat wird nicht unterstützt. Nimm ein Video im Format MP4 oder MOV.'};
  const name=`${uuid()}.${Object.keys(TYP).find(k=>TYP[k]===typ)}`;
  const {error}=await sb.storage.from(box).upload(name,await file.arrayBuffer(),{contentType:typ,upsert:false});
  if(error){const s=+(error.statusCode||error.status);throw {message:s===413?`Das Video ist grösser als ${MB} MB. Kürze es oder nimm es in 1080p auf.`:s===415?'Dieses Videoformat wird nicht unterstützt. Nimm MP4 oder MOV.'
    :s===403?'Das Video liess sich nicht hochladen. Entweder ist der Speicher für Videos voll, oder du darfst hier nichts hochladen. Frag den Globaladmin.':'Das Video liess sich nicht hochladen. Prüfe deine Internetverbindung und versuche es nochmals.'};}
  return name;
}

// Solange etwas kleiner wird und hochlädt: ein Fenster über allem, mit Vorschau, Fortschritt und «Abbrechen».
// Mit file wird zuerst das Video kleiner. Das muss gleich beim Antippen starten, nur dann darf das Handy es mit Ton abspielen. gross: Bildschirmaufnahme, bleibt schärfer.
export function arbeit(file,dauer,gross){
  const o=document.createElement('div'),stop=new AbortController();o.innerHTML=T('o-busy');document.body.append(o);root.inert=$('#nav').inert=true;
  const p=byId('ob-p'),bar=byId('ob-bar'),j={dauer};let closed=false;
  byId('ob-stop').onclick=()=>stop.abort();byId('ob-stop').focus();
  const tick=f=>{if(closed)return;bar.style.width=Math.round(f*100)+'%';const rest=j.dauer?Math.max(0,Math.round(j.dauer*(1-f))):null;p.textContent=`${Math.round(f*100)} Prozent${rest?`, noch etwa ${rest} Sekunde${rest===1?'':'n'}`:''}`;};
  if(file){j.done=shrinkVideo(file,{show:(v,c)=>byId('ob-v').append(v,c),tick,signal:stop.signal,gross});j.done.catch(()=>{});} // was schiefging, sagt «hochladen»
  return Object.assign(j,{
    up(titel='Video wird hochgeladen'){if(closed)return;byId('ob-t').textContent=titel;byId('ob-v').hidden=true;byId('ob-stop').hidden=true;j.stand(1,'Fast fertig …');byId('ob-x').textContent='Lass die App offen, bis es fertig ist.';},
    stand(f,text){if(closed)return;bar.style.width=Math.round(f*100)+'%';p.textContent=text;},
    // schliessen hält auch ein Verkleinern an, das noch läuft, zum Beispiel nach einem Fehler beim Bild
    close(){if(closed)return;closed=true;stop.abort();o.remove();root.inert=$('#nav').inert=false;}});
}
// Das Video hochladen, wenn möglich die kleine Kopie. Zurück kommt sein Name im Speicher. Bei «Abbrechen» kommt der Fehler AbortError.
// sonst: was man bei einem zu grossen Video noch tun kann, ausser es zu kürzen
export async function hochladen(box,file,job,sonst=''){
  let up=file,over=null;
  if(job?.done){
    try{const r=await job.done;if(r.blob.size>4096&&r.blob.size<file.size&&await plays(r.blob)){up=r.blob;over=r;}}
    catch(x){if(x?.name==='AbortError')throw x;}
    if(up===file&&file.size>MB*1048576)throw {message:`Das Video liess sich auf diesem Handy nicht verkleinern und ist grösser als ${MB} MB. Kürze es in der Fotos-App${sonst}.`};
    job.up();
  }
  return upload(box,up,over);
}
// Video abspielen: ein Link aus dem Speicher, der eine Stunde gilt. Das Video kommt an den Platz des Buttons. Es läuft immer nur eines.
export async function abspielen(box,pfad,b,id,stil='aspect-ratio:16/10'){
  b.disabled=true;
  const {data,error}=await sb.storage.from(box).createSignedUrl(pfad,3600);
  if(error||!data?.signedUrl){b.disabled=false;return toast('Das Video lässt sich gerade nicht laden. Versuche es nochmals.');}
  const v=document.createElement('video');v.controls=true;v.autoplay=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.src=data.signedUrl;v.id=id;
  v.onplay=()=>$$('#app video').forEach(x=>x!==v&&x.pause());
  v.style.cssText=`display:block;width:100%;${stil};border-radius:18px;background:#000`;b.replaceWith(v);v.play().catch(()=>{});
}
