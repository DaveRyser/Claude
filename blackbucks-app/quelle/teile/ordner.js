// Trainingsordner: Inhaltsverzeichnis, Themen und Übungen mit Video, Bild, Ablauf und Material, wie der Dave-Drill in der Vorschau.
// Lesen dürfen Coaches, Admins mit dem Code aus der Authenticator-App und Mitglieder, die ihn bei «Kontakt» freigeschaltet haben.
// Bearbeiten dürfen Coaches und Admins. Ab Schritt 11 warten ihre neuen Übungen auf die Prüfung durch die Verwaltung des Ordners,
// erst nach der Freigabe stehen sie im Ordner. Videos liegen im Speicher «ordner» von Supabase, Bilder in der Datenbank.
import {$,$$,T,byId,esc,fill,rpc,sb,S,TXT,why,say,toast,hush,submit,main,head,back,root,sheet,v9,v11} from './hilfe.js';
import {draw,load,go} from '../app.js';
import {paint,shrink} from './fotos.js';
import {ausgeblendet,zeige} from './reiter.js';
import {shrinkVideo,needShrink,recType,plays,MAXSEC,RATE} from './video.js';

const B='ordner',MB=50,busy=new Set(),failed=new Set(),TYP={mov:'video/quicktime',mp4:'video/mp4',m4v:'video/x-m4v',webm:'video/webm'};
const fmt=s=>s==null?'':`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
const themen=()=>S.ord?.themen||[],thema=id=>themen().find(t=>t.id===id),kids=id=>themen().filter(t=>t.parent===id);
const total=t=>t.n+kids(t.id).reduce((a,k)=>a+k.n,0),many=n=>n===1?'Übung':'Übungen';
const size=t=>t.length>26?26:t.length>18?30:34,cut=(s,n=80)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
const para=s=>esc(s).split(/\n{2,}/).map(p=>`<p style="margin:0;font-size:16px;line-height:1.55">${p.replace(/\n/g,'<br>')}</p>`).join('');
// z: offene Seite. t Thema, e Übung, q die Prüfung (dann ist e eine Übung, die noch geprüft wird)
const z=()=>S.oz||(S.oz={t:null,e:null,q:false}),cur=()=>((z().q?S.ordQ:S.ordT?.[z().t])||[]).find(e=>e.id===z().e);
// Verwaltung: Themen ordnen, alle Übungen ändern und freigeben. Ohne Schritt 11 darf das, wer bearbeiten darf.
const pruef=()=>v11()&&'chef'in(S.ord||{}),chef=()=>!!(pruef()?S.ord.chef:S.ord?.edit);
const am=d=>new Date(d).toLocaleDateString('de-CH',{day:'numeric',month:'long'});
const here=()=>S.page==='ordner'&&S.view==='app';
// «Trainingsordner» ist ein langes Wort: die Schrift passt sich der Breite an, auch mit dem Plus daneben
// mit «New» und Plus daneben: so gross, wie es neben den beiden Buttons Platz hat (das Wort ist etwa 9,3 Mal so breit wie die Schrift hoch)
const WIDE='min(30px,6.8vw)',WIDE2='min(30px,calc((100vw - 158px) / 9.4))';
// Zeilen aus einem Textfeld, ohne Nummern oder Striche am Anfang
const lines=s=>String(s||'').split('\n').map(x=>x.trim().replace(/^(\d{1,2}[.)]|[-•–*])\s*/,'').trim()).filter(Boolean);
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const TEXT={titel:'Gib einen Titel ein (2 bis 60 Zeichen).',name:'Gib einen Namen ein (2 bis 60 Zeichen).',thema_weg:'Dieses Thema gibt es nicht mehr.',eintrag_weg:'Diese Übung gibt es nicht mehr.',
  hat_kapitel:'Ein Thema mit Kapiteln kann selbst kein Kapitel sein.',video:'Der Link zum Video stimmt nicht. Er muss mit https:// beginnen.',zu_viel:'Zu viel auf einmal: höchstens 30 Schritte und 20 Materialien, je eine Zeile.',
  zu_viele:'Der Ordner ist voll. Lösche zuerst etwas.',text_lang:'Der Text ist zu lang.',foto:'Dieses Bild lässt sich nicht verwenden. Nimm ein Foto im Format JPEG oder PNG.',kein_coach:'Das können nur Coaches und Admins.',
  keine_verwaltung:'Das kann nur die Verwaltung des Ordners.',zu_viele_offen:'Du hast schon 30 Übungen in der Prüfung. Warte, bis sie geprüft sind.'};
const msg=r=>TEXT[r]||TXT[r]||r;

// ---- Daten ----
export async function loadOrdner(){
  if(!v9()||busy.has('o'))return;busy.add('o');failed.delete('o');
  try{S.ord=await rpc('ordner');}catch(e){failed.add('o');toast(why(e));}
  busy.delete('o');if(here())draw();
}
async function loadThema(t){
  if(busy.has(t))return;busy.add(t);
  failed.delete(t);try{(S.ordT||(S.ordT={}))[t]=await rpc('ordner_thema',{p_id:t})||[];}catch(e){failed.add(t);toast(why(e));}
  busy.delete(t);if(here())draw();
}
// Übungen, die noch geprüft werden: für die Verwaltung alle, für Coaches die eigenen
async function loadQ(){
  if(busy.has('q'))return;busy.add('q');failed.delete('q');
  try{S.ordQ=await rpc('ordner_offen')||[];}catch(e){failed.add('q');toast(why(e));}
  busy.delete('q');if(here())draw();
}
// Videos im Speicher löschen, die niemand mehr braucht. Klappt das nicht, bleibt die Datei liegen, die App läuft weiter.
const drop=l=>l?.length&&sb.storage.from(B).remove(l).catch(()=>{});

// ---- Seiten ----
const row=t=>{const n=total(t),k=kids(t.id);return fill(T('o-row'),{ID:t.id,N:n,L:many(n),NAME:esc(t.name),SUB:esc(cut(k.length?k.map(x=>x.name).join(', '):t.info?t.info.match(/^[^.!?]*[.!?]?/)[0]:n?'':'Noch leer'))});};
const erow=e=>fill(T(e.video?'o-erow-v':'o-erow-t'),{ID:e.id,PIC:e.bild||'',NAME:esc(e.titel),SUB:esc(cut(e.schritte.length?e.schritte.slice(0,3).join(', '):e.kurz||'',64)),
  BADGE:e.video?fill(T('o-badge'),{T:e.video.startsWith('https://')?'Link':fmt(e.dauer)||'Video'}):''});
const list=h=>`<div style="display:flex;flex-direction:column;gap:10px">${h}</div>`;
function toc(){
  const o=S.ord,top=themen().filter(t=>t.parent==null),rows=top.map(row).join(''),n=o.offen||0;
  const code=o.edit?fill(T('o-code'),{CODE:o.code?o.code.replace(/(\d{3})(\d{3})/,'$1 $2'):'–'}):'';
  // Rotes Feld «New»: es warten Übungen von Coaches auf die Prüfung
  const neu=pruef()&&chef()&&n?fill(T('o-new'),{N:n,LABEL:`${n} neue ${many(n)} prüfen`}):'',plus=o.edit?T('o-plus'):'';
  return head('Trainingsordner',neu&&plus?`<div style="display:flex;gap:8px">${neu}${plus}</div>`:neu||plus,o.edit?'':'Zum Trainieren für dich. Neue Übungen schlagen die Coaches vor.',neu?WIDE2:WIDE)
    +main(code+(rows?list(rows):`<p style="margin:0;line-height:1.5">${chef()?'Noch leer. Tippe oben auf das Plus und erstelle das erste Thema.':'Hier stehen bald Übungen.'}</p>`),18);
}
function topic(t){
  const k=kids(t.id),l=S.ordT?.[t.id],edit=S.ord.edit;
  const body=(t.info?`<div style="display:flex;flex-direction:column;gap:10px">${para(t.info)}</div>`:'')
    +(k.length?list(k.map((c,i)=>fill(T('o-row'),{ID:c.id,N:c.n,L:many(c.n),NAME:esc(c.name),SUB:`Kapitel ${i+1}`})).join('')):'')
    +(l?l.length?list(l.map(erow).join('')):k.length?'':`<p style="margin:0;line-height:1.5">${edit?'Noch keine Übungen. Tippe oben auf das Plus.':'Hier stehen bald Übungen.'}</p>`:failed.has(t.id)?T('o-again'):'<p style="margin:0">Wird geladen …</p>');
  return back(esc(t.name),t.parent?esc(thema(t.parent)?.name||''):'',size(t.name),edit?chef()?`<div style="display:flex;gap:8px">${T('o-pen')}${T('o-plus')}</div>`:T('o-plus'):'')+main(body,22);
}
function entry(e,q){
  const v=e.video,media=v?v.startsWith('https://')?fill(T('o-vlink'),{HREF:esc(v),PIC:e.bild||'',LABEL:'Video ansehen'}):fill(T('o-video'),{PIC:e.bild||'',LABEL:`Video ${fmt(e.dauer)}`.trim()})
    :e.bild?fill(T('o-bild'),{PIC:e.bild}):'';
  const sec=(t,b)=>fill(T('o-sec'),{TITLE:t,BODY:b});
  const mat=e.material.map(m=>{const x=/^(\d{1,3})\s*(?:x|×)?\s+(.+)$/i.exec(m);return fill(T('o-mat'),{N:x?x[1]:'',TEXT:esc(x?x[2]:m)});}).join('');
  // In der Prüfung: oben, dass sie noch nicht im Ordner steht, unten Freigeben und Ändern für die Verwaltung, Löschen für alle
  const info=q?fill(T('o-qinfo'),{TITLE:'Wird geprüft',TEXT:esc(chef()?`Von ${e.von||'einem Coach'} am ${am(e.am)} eingereicht. Sie steht erst im Ordner, wenn du sie freigibst.`
    :`Eingereicht am ${am(e.am)}. Sie steht im Ordner, sobald die Verwaltung des Ordners sie freigibt. Ändern kannst du sie nicht mehr, nur noch löschen.`)}):'';
  return back(esc(e.titel),esc(thema(e.thema)?.name||''),size(e.titel),!q&&chef()?T('o-pen'):'')+main(info+media
    +(e.kurz?sec('Kurzbeschrieb',para(e.kurz)):'')+(e.text?sec('Durchführung',para(e.text)):'')
    +(e.schritte.length?sec('Ablauf',`<ol style="margin:0;padding:0;display:flex;flex-direction:column;gap:10px">${e.schritte.map((s,i)=>{const m=/^([^:]{2,60}):\s+([\s\S]+)$/.exec(s);return m?fill(T('o-step2'),{N:i+1,TITLE:esc(m[1]),BODY:esc(m[2])}):fill(T('o-step'),{N:i+1,TEXT:esc(s)});}).join('')}</ol>`):'')
    +(mat?sec('Material',`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:8px">${mat}</div>`):'')
    +(q?(chef()?T('o-qact'):'')+T('o-del'):''),26);
}
// Liste der Übungen in der Prüfung
const qrow=e=>{const t=thema(e.thema),w=t?(t.parent!=null?`${thema(t.parent)?.name||''}: `:'')+t.name:'';
  return fill(T(e.video?'o-qrow-v':'o-qrow-t'),{ID:e.id,PIC:e.bild||'',NAME:esc(e.titel),SUB:esc((chef()?`Von ${e.von||'einem Coach'}, ${am(e.am)}`:`Eingereicht am ${am(e.am)}`)+(w?`, ${w}`:'')),
    BADGE:e.video?fill(T('o-badge'),{T:e.video.startsWith('https://')?'Link':fmt(e.dauer)||'Video'}):''});};
const qtitle=n=>chef()?'Übungen prüfen':n===1?'Prüfung deiner Übung':'Prüfung deiner Übungen';
function queue(){
  const l=S.ordQ,c=chef(),title=qtitle(l?.length);
  const intro=c?'Hier stehen die Übungen der Coaches. Schau sie an, ändere sie, wenn nötig, und gib sie frei. Erst dann stehen sie im Ordner.'
    :'Die Verwaltung des Ordners schaut diese Übungen an und gibt sie frei. Erst dann stehen sie im Ordner. Ändern kannst du sie nicht mehr, nur noch löschen.';
  const body=!l?failed.has('q')?T('o-again'):'<p style="margin:0">Wird geladen …</p>'
    :`<p style="margin:0;font-size:16px;line-height:1.5">${intro}</p>`+(l.length?list(l.map(qrow).join('')):`<p style="margin:0;line-height:1.5;font-weight:700">${c?'Alles geprüft. Neue Übungen von Coaches erscheinen hier.':'Alle deine Übungen sind geprüft.'}</p>`);
  return back(title,'Trainingsordner',size(title))+main(body,18);
}
const openQ=()=>{const p=z();p.q=true;p.e=null;S.ordQ=null;failed.delete('q');draw(true);};
// Plus: neue Übung, neues Thema. Coaches sehen darunter ihre Übungen in der Prüfung.
function plus(){
  const n=S.ord.offen||0,c=!pruef()||chef();
  const body=c?T('o-neu'):fill(T('o-neu-c'),{BLOCK:n?fill(T('o-qblock'),{TITLE:qtitle(n),SUB:n===1?'1 Übung wartet auf die Freigabe':`${n} Übungen warten auf die Freigabe`}):''});
  sheet(c?'Was möchtest du hinzufügen?':'Was möchtest du tun?',body,b=>b.dataset.on==='uebung'?entryForm(null):b.dataset.on==='pruefung'?openQ():topicForm(null));
}
// Freigeben: danach steht die Übung im Ordner. Warten noch andere, geht es zurück zur Liste, sonst zur Übung im Ordner.
async function approve(ev){
  const e=cur(),b=ev.currentTarget;if(!e)return;b.disabled=true;
  try{
    const r=await rpc('approve_eintrag',{p_id:e.id});
    if(r!=='ok'&&r!=='eintrag_weg'){b.disabled=false;return toast(msg(r));}
    delete S.ordT?.[e.thema];S.ordQ=null;await loadOrdner();
    const p=z();toast(r==='ok'?`Freigegeben. ${e.titel} steht jetzt im Ordner.`:TEXT.eintrag_weg);
    if(r==='ok'&&!S.ord?.offen)Object.assign(p,{q:false,t:e.thema,e:e.id});else p.e=null;
    draw(true);
  }catch(x){b.disabled=false;toast(why(x));}
}
export const ordner={
  html(){
    if(!v9())return head('Trainingsordner','','',WIDE)+main(T('soon-ordner'));
    if(!S.ord)return head('Trainingsordner','','',WIDE)+main(failed.has('o')?T('o-again'):'<p style="margin:0">Wird geladen …</p>');
    const p=z();
    if(p.q&&pruef()){if(!S.ordQ)return queue();if(p.e!=null){const e=cur();if(e)return entry(e,true);p.e=null;}return queue();}
    p.q=false;
    if(p.e!=null){const e=cur();if(e)return entry(e);if(S.ordT?.[p.t])p.e=null;}
    if(p.t!=null){const t=thema(p.t);if(t)return topic(t);p.t=p.e=null;}
    return toc();
  },
  bind(){
    if(!v9())return;
    if($('#o-again'))$('#o-again').onclick=()=>{failed.clear();draw();};
    if(!S.ord){if(!failed.has('o'))loadOrdner();return;}
    const p=z();
    if(p.q){if(!S.ordQ&&!failed.has('q'))loadQ();}
    else if(p.t!=null&&!S.ordT?.[p.t]&&thema(p.t)&&!failed.has(p.t))loadThema(p.t);
    if($('#back'))$('#back').onclick=()=>{if(p.e!=null)p.e=null;else if(p.q)p.q=false;else p.t=thema(p.t)?.parent??null;draw(true);};
    $$('#app [data-ot]').forEach(b=>b.onclick=()=>{p.t=+b.dataset.ot;p.e=null;draw(true);});
    $$('#app [data-oe]').forEach(b=>b.onclick=()=>{p.e=+b.dataset.oe;draw(true);});
    $$('#app [data-oq]').forEach(b=>b.onclick=()=>{p.e=+b.dataset.oq;draw(true);});
    if($('#o-new'))$('#o-new').onclick=openQ;
    if($('#o-plus'))$('#o-plus').onclick=plus;
    if($('#oq-ok'))$('#oq-ok').onclick=approve;
    if($('#oq-edit'))$('#oq-edit').onclick=()=>entryForm(cur());
    if(p.q&&p.e!=null&&$('#del-t')){const e=cur();delBind(async()=>{const r=await rpc('remove_eintrag',{p_id:e.id});if(r.r!=='ok'&&r.r!=='eintrag_weg')return toast(msg(r.r));
      drop(r.weg);S.ordQ=null;await loadOrdner();toast(`${e.titel} gelöscht.`);p.e=null;if(!S.ord?.offen)p.q=false;draw(true);},toast);}
    if($('#o-pen'))$('#o-pen').onclick=()=>p.e!=null?entryForm(cur()):topicForm(thema(p.t));
    if($('#o-share'))$('#o-share').onclick=share;
    if($('#o-newcode'))$('#o-newcode').onclick=async e=>{e.currentTarget.disabled=true;try{const c=await rpc('new_ordner_code');if(c){S.ord.code=c;draw();toast(`Neuer Code: ${c}. Der alte gilt nicht mehr.`);}}catch(x){toast(why(x));}};
    if($('#o-play')?.tagName==='BUTTON')$('#o-play').onclick=play;
  }};

// Video abspielen: ein Link aus dem Speicher, der eine Stunde gilt
async function play(){
  const e=cur(),b=byId('o-play');b.disabled=true;
  const {data,error}=await sb.storage.from(B).createSignedUrl(e.video,3600);
  if(error||!data?.signedUrl){b.disabled=false;return toast('Das Video lässt sich gerade nicht laden. Versuche es nochmals.');}
  const v=document.createElement('video');v.id='o-vid';v.controls=true;v.autoplay=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.src=data.signedUrl;
  v.style.cssText='display:block;width:100%;aspect-ratio:16/10;border-radius:18px;background:#000';b.replaceWith(v);v.play().catch(()=>{});
}
async function share(){
  const c=S.ord.code,t=`Code für den Trainingsordner der Blackbucks: ${c}. In der App bei «Kontakt» ganz unten eingeben.`;
  try{if(navigator.share){await navigator.share({text:t});return;}}catch(e){if(e.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(t);toast('Kopiert. Jetzt im Chat einfügen.');}catch(e){toast(`Der Code ist ${c}.`);}
}

// ---- Kontakt: Mitglieder schalten den Ordner mit dem Code frei ----
export const codeBox=()=>v9()&&!S.data.me.ordner?T('k-code'):'';
export function bindCode(){
  const f=byId('oc');if(!f)return;
  f.onsubmit=async e=>{
    e.preventDefault();const b=f.querySelector('[type=submit]'),c=byId('ocode').value.replace(/\s/g,'');say('');
    if(!/^\d{6}$/.test(c))return say('Der Code hat 6 Ziffern.');b.disabled=true;
    try{const r=await rpc('open_ordner',{p_code:c});
      // Wer den Reiter früher ausgeblendet hat und jetzt den Code eingibt, will ihn wieder sehen
      if(r==='ok'){await load(true);if(ausgeblendet(S.data,'ordner'))await zeige('ordner',true).catch(()=>{});toast('Der Trainingsordner ist offen.');return go('ordner');}
      say(r==='code_falsch'?'Der Code stimmt nicht. Frag deinen Coach nach dem aktuellen.':TXT[r]||r);}catch(x){say(why(x));}
    b.disabled=false;
  };
}

// ---- Formulare für Coaches und Admins ----
const back2=to=>{S.view='app';if(to)Object.assign(z(),to);draw(true);};
const options=(l,on)=>l.map(([v,t])=>`<option value="${v}"${v===on?' selected':''}>${esc(t)}</option>`).join('');
const delBind=(run,bad=say)=>{
  const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
  $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
  $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await run();}catch(x){bad(why(x));b.disabled=false;}finally{if(b.isConnected)b.disabled=false;}};
};
function topicForm(t){
  const top=themen().filter(x=>x.parent==null&&x.id!==t?.id),p=z(),at=thema(p.t),k=t?kids(t.id):[],n=t?total(t):0;
  const parent=t?t.parent:at?(at.parent??at.id):null;
  S.view='form';hush();root.innerHTML=fill(T('o-thema'),{TITLE:t?'Thema ändern':'Neues Thema',OPTIONS:options(top.map(x=>[String(x.id),x.name]),String(parent??'')),
    DEL:t?fill(T('o-tdel'),{TEXT:k.length||n?`Mit ${k.length?`${k.length} Kapitel${k.length===1?'':'n'} und `:''}${n} ${many(n)}.`:'Es ist noch leer.'}):''});scrollTo(0,0);
  const f=$('form').elements,art=()=>f.art.value,show=()=>{byId('o-in').hidden=art()!=='kap';};
  f.art.value=parent!=null&&top.length&&!k.length?'kap':'top';if(k.length||!top.length)$$('[name=art]').forEach(r=>{if(r.value==='kap')r.disabled=true;});
  f.oname.value=t?.name||'';f.oinfo.value=t?.info||'';show();$$('[name=art]').forEach(r=>r.onchange=show);
  $('#close').onclick=()=>back2();
  submit(async x=>{
    const name=x.oname.trim(),kap=art()==='kap';if(name.length<2)return say(TEXT.name);
    const r=await rpc('save_thema',{p_id:t?.id??null,p_parent:kap?+x.parent:null,p_name:name,p_info:x.oinfo});if(r.r!=='ok')return say(msg(r.r));
    await loadOrdner();toast(t?'Gespeichert.':`${name} erstellt.`);back2({t:r.id,e:null});
  });
  if(t)delBind(async()=>{const r=await rpc('remove_thema',{p_id:t.id});if(r.r!=='ok'&&r.r!=='thema_weg')return say(msg(r.r));drop(r.weg);await loadOrdner();toast(`${t.name} gelöscht.`);back2({t:t.parent,e:null});});
}
// Länge und ein Vorschaubild aus einem Video. Gelingt das nicht, geht es ohne.
function videoInfo(file){
  return new Promise(ok=>{
    const v=document.createElement('video'),u=URL.createObjectURL(file);let done=false;
    const end=(d,src)=>{if(done)return;done=true;URL.revokeObjectURL(u);ok({dauer:d,poster:src});};
    v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';
    v.onloadedmetadata=()=>{const d=isFinite(v.duration)?Math.round(v.duration):null;v.onseeked=()=>{try{const k=Math.min(1,640/(v.videoWidth||640)),c=document.createElement('canvas');
      c.width=Math.round((v.videoWidth||640)*k);c.height=Math.round((v.videoHeight||360)*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);end(d,c.toDataURL('image/jpeg',.8).slice(23));}catch(e){end(d,null);}};
      v.currentTime=Math.min(1,(v.duration||4)/4);};
    v.onerror=()=>end(null,null);setTimeout(()=>end(null,null),10000);v.src=u;
  });
}
async function upload(file,over){
  const ext=over?.ext||(file.name.split('.').pop()||'').toLowerCase(),typ=over?.type||(Object.values(TYP).includes(file.type)?file.type:TYP[ext]);
  if(!typ)throw {message:'Dieses Videoformat wird nicht unterstützt. Nimm ein Video im Format MP4 oder MOV.'};
  const name=`${uuid()}.${Object.keys(TYP).find(k=>TYP[k]===typ)}`;
  const {error}=await sb.storage.from(B).upload(name,await file.arrayBuffer(),{contentType:typ,upsert:false});
  if(error){const s=+(error.statusCode||error.status);throw {message:s===413?`Das Video ist grösser als ${MB} MB. Kürze es oder nimm es in 1080p auf.`:s===415?'Dieses Videoformat wird nicht unterstützt. Nimm MP4 oder MOV.'
    :s===403?'Das Video liess sich nicht hochladen. Entweder ist der Speicher für Videos voll, oder du darfst hier nichts hochladen. Frag den Globaladmin.':'Das Video liess sich nicht hochladen. Prüfe deine Internetverbindung und versuche es nochmals.'};}
  return name;
}
// Solange das Video kleiner wird und hochlädt: ein Fenster über allem, mit Vorschau, Fortschritt und «Abbrechen»
function working(file,dauer){
  const o=document.createElement('div'),stop=new AbortController();o.innerHTML=T('o-busy');document.body.append(o);root.inert=$('#nav').inert=true;
  const p=byId('ob-p'),bar=byId('ob-bar');let closed=false;
  byId('ob-stop').onclick=()=>stop.abort();byId('ob-stop').focus();
  const tick=f=>{if(closed)return;bar.style.width=Math.round(f*100)+'%';const rest=dauer?Math.max(0,Math.round(dauer*(1-f))):null;p.textContent=`${Math.round(f*100)} Prozent${rest?`, noch etwa ${rest} Sekunde${rest===1?'':'n'}`:''}`;};
  const done=shrinkVideo(file,{show:(v,c)=>byId('ob-v').append(v,c),tick,signal:stop.signal});
  return {done,
    up(){if(closed)return;byId('ob-t').textContent='Video wird hochgeladen';byId('ob-v').hidden=true;byId('ob-stop').hidden=true;bar.style.width='100%';p.textContent='Fast fertig …';byId('ob-x').textContent='Lass die App offen, bis es fertig ist.';},
    // schliessen hält auch ein Verkleinern an, das noch läuft, zum Beispiel nach einem Fehler beim Bild
    close(){if(closed)return;closed=true;stop.abort();o.remove();root.inert=$('#nav').inert=false;}};
}
function entryForm(e){
  const p=z(),q=!!(p.q&&e),start=e?.thema??(thema(p.t)?p.t:null),opts=themen().filter(t=>t.parent==null).flatMap(t=>[[String(t.id),t.name],...kids(t.id).map(k=>[String(k.id),`${t.name}: ${k.name}`])]);
  if(!opts.length)return toast(chef()?'Erstelle zuerst ein Thema.':'Es gibt noch kein Thema. Die Themen legt die Verwaltung des Ordners an.');
  const hint=!e&&pruef()&&!chef()?'Wie im Ordner: kurz beschreiben, dann der Ablauf Schritt für Schritt. Danach prüft die Verwaltung des Ordners die Übung und gibt sie frei.'
    :q?'Diese Übung wird noch geprüft. Nach dem Speichern kannst du sie freigeben.':'Wie im Ordner: kurz beschreiben, dann der Ablauf Schritt für Schritt.';
  S.view='form';hush();root.innerHTML=fill(T('o-eintrag'),{TITLE:e?'Übung ändern':'Neue Übung',HINT:hint,OPTIONS:options(opts,String(start??opts[0][0])),DEL:e?T('o-del'):''});scrollTo(0,0);
  const f=$('form').elements,vid={path:e?.video&&!e.video.startsWith('https://')?e.video:null,link:e?.video?.startsWith('https://')?e.video:'',dauer:e?.dauer??null,file:null,poster:null},pic={id:e?.bild||null,data:null,src:null};
  f.otitel.value=e?.titel||'';f.okurz.value=e?.kurz||'';f.otext.value=e?.text||'';f.oschritte.value=(e?.schritte||[]).join('\n');f.omaterial.value=(e?.material||[]).join('\n');f.ovlink.value=vid.link;
  if(vid.link)byId('o-vlinkbox').hidden=false;
  const can=!!recType(),mb=n=>n.toFixed(1).replace('.',','),small=f=>can&&needShrink(f);
  byId('o-vhint').textContent=can?`Die App verkleinert das Video beim Speichern auf etwa 1 MB pro 10 Sekunden. Das dauert so lange wie das Video. Höchstens ${MAXSEC/60} Minuten, längere lädst du besser auf Hudl hoch und fügst den Link ein.`
    :`Höchstens ${MB} MB, das sind etwa 30 Sekunden in 1080p. Längere Videos lädst du besser auf Hudl hoch und fügst den Link ein.`;
  const showV=()=>{const n=vid.file?{NAME:esc(vid.file.name),SUB:`${vid.dauer!=null?fmt(vid.dauer)+', ':''}${mb(vid.file.size/1048576)} MB, ${small(vid.file)?`wird beim Speichern verkleinert${vid.dauer?`, auf etwa ${mb(Math.max(.1,vid.dauer*RATE/1048576))} MB`:''}`:'wird beim Speichern hochgeladen'}`}:vid.path?{NAME:'Video',SUB:`${vid.dauer!=null?fmt(vid.dauer)+', ':''}hochgeladen`}:null;
    byId('o-vid-now').innerHTML=n?fill(T('o-now'),{...n,ID:'o-vrm',LABEL:'Video entfernen'}):'';
    if(byId('o-vrm'))byId('o-vrm').onclick=()=>{vid.file=null;vid.path=null;vid.dauer=null;vid.poster=null;showV();};};
  const showP=()=>{const box=byId('o-pic-now');box.innerHTML=pic.src||pic.id?T('o-pnow'):'';if(!box.innerHTML)return;
    const i=byId('o-pimg');if(pic.src)i.src=pic.src;else{i.replaceWith(Object.assign(document.createElement('div'),{id:'o-pimg',className:'ganz',style:'flex:1;min-width:0;height:180px;position:relative;border-radius:14px;background:#fff;box-shadow:inset 0 0 0 2px #F1F1EE;overflow:hidden'}));byId('o-pimg').dataset.foto=pic.id;paint();}
    byId('o-prm').onclick=()=>{pic.id=null;pic.data=null;pic.src=null;showP();};};
  showV();showP();
  byId('o-vpick').onclick=()=>byId('o-vfile').click();byId('o-ppick').onclick=()=>byId('o-pfile').click();
  byId('o-vlinkbtn').onclick=()=>{byId('o-vlinkbox').hidden=false;byId('ovlink').focus();};
  byId('o-vfile').onchange=async ev=>{const file=ev.target.files[0];ev.target.value='';if(!file)return;say('');
    if(!small(file)&&file.size>MB*1048576)return say(`Das Video ist grösser als ${MB} MB. Kürze es oder lade es auf Hudl hoch und füge den Link ein.`);
    vid.file=file;vid.path=null;vid.dauer=null;vid.poster=null;showV();const i=await videoInfo(file);if(vid.file!==file)return;vid.dauer=i.dauer;vid.poster=i.poster;
    if(small(file)&&i.dauer>MAXSEC){vid.file=null;vid.dauer=vid.poster=null;showV();return say(`Das Video ist länger als ${MAXSEC/60} Minuten. Kürze es in der Fotos-App oder lade es auf Hudl hoch und füge den Link ein.`);}
    showV();};
  byId('o-pfile').onchange=async ev=>{const file=ev.target.files[0];ev.target.value='';if(!file)return;say('');
    try{const r=await shrink(file,1400,380000);pic.data=r.data;pic.src=r.src;pic.id=null;showP();}catch(x){say(TEXT.foto);}};
  $('#close').onclick=()=>back2();
  submit(async x=>{
    const titel=x.otitel.trim(),link=x.ovlink.trim(),th=+x.thema;let neu=null;
    if(titel.length<2)return say(TEXT.titel);if(x.okurz.trim().length>600)return say('Der Kurzbeschrieb ist zu lang, höchstens 600 Zeichen.');
    if(link&&!/^https:\/\/\S+$/.test(link))return say(TEXT.video);
    // Das Verkleinern startet gleich beim Antippen: nur dann darf das Handy das Video mit Ton abspielen
    const file=vid.file,job=file&&small(file)?working(file,vid.dauer):null;
    try{
      let bild=pic.id;
      if(pic.data){const r=await rpc('add_ordner_photo',{p_data:pic.data});if(r.r!=='ok')return say(msg(r.r));bild=pic.id=r.id;pic.data=null;}
      else if(file&&!bild&&vid.poster){const r=await rpc('add_ordner_photo',{p_data:vid.poster});if(r.r==='ok')bild=pic.id=r.id;}
      if(file){
        let up=file,over=null;
        if(job){
          try{const r=await job.done;if(r.blob.size>4096&&r.blob.size<file.size&&await plays(r.blob)){up=r.blob;over=r;}}
          catch(x){if(x?.name==='AbortError')return say('Abgebrochen. Das Video ist noch nicht gespeichert.');}
          if(up===file&&file.size>MB*1048576)return say(`Das Video liess sich auf diesem Handy nicht verkleinern und ist grösser als ${MB} MB. Kürze es in der Fotos-App oder lade es auf Hudl hoch und füge den Link ein.`);
          job.up();
        }else say('Das Video wird hochgeladen. Das kann eine Minute dauern …',false);
        neu=await upload(up,over);
      }
      const video=neu||(link&&!vid.file?link:vid.path),dauer=video&&!video.startsWith('https://')?vid.dauer:null;
      const r=await rpc('save_eintrag',{p_id:e?.id??null,p_thema:th,p_titel:titel,p_kurz:x.okurz,p_text:x.otext,p_schritte:lines(x.oschritte),p_material:lines(x.omaterial),p_video:video||null,p_dauer:dauer,p_bild:bild});
      if(r.r!=='ok'){drop(neu&&[neu]);return say(msg(r.r));}
      drop(r.weg);vid.file=null;vid.path=neu||vid.path;
      for(const k of new Set([th,e?.thema]))if(k!=null)delete S.ordT?.[k];
      job?.close();
      // Wartet die Übung auf die Prüfung, geht es zur Liste der Prüfung, sonst zur Übung im Ordner
      if(r.frei===false){S.ordQ=null;await loadOrdner();toast(e?'Gespeichert. Jetzt kannst du sie freigeben.':'Danke! Die Verwaltung des Ordners prüft die Übung, dann steht sie im Ordner.');return back2({q:true,e:e?r.id:null});}
      await loadOrdner();await loadThema(th);toast('Gespeichert.');back2({q:false,t:th,e:r.id});
    }finally{job?.close();}
  });
  if(e)delBind(async()=>{const r=await rpc('remove_eintrag',{p_id:e.id});if(r.r!=='ok'&&r.r!=='eintrag_weg')return say(msg(r.r));drop(r.weg);
    if(q){S.ordQ=null;await loadOrdner();toast(`${e.titel} gelöscht.`);return back2({q:!!S.ord?.offen,e:null});}
    delete S.ordT?.[e.thema];await loadOrdner();await loadThema(e.thema);toast(`${e.titel} gelöscht.`);back2({t:e.thema,e:null});});
}
