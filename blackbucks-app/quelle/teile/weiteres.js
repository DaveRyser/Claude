// Info, «Weiteres» (ab Schritt 33): Dokumente, Links und kurze Texte vom Verein. Admins und Vorstand pflegen die Liste hier selber, mit dem Stift oben.
// PDF liegen im Speicher «dokumente» von Supabase. Ansehen dürfen sie alle freigegebenen Mitglieder. Der Link zu einer Datei gilt eine Stunde.
// Interna des Vereins gehören nie in diese Datei: Sie ist öffentlich.
import {$,$$,T,byId,esc,fill,aus,rpc,S,TXT,why,say,toast,hush,submit,main,head,back,root,sb,group} from './hilfe.js';
import {draw} from '../app.js';
import {prose} from './bausteine.js';
import {weg,uuid} from './medien.js';

const B='dokumente',PDFMB=20,STUNDE=36e5;let links={am:0,l:{}};
const here=()=>S.view==='app'&&S.page==='info'&&S.inf==='weiteres';
export async function loadWeiteres(){
  const who=S.session?.user?.id;
  try{
    const d=await rpc('weiteres');if(!d||S.session?.user?.id!==who)return;
    // Die Links zu den PDF kommen im Voraus. Nur so öffnet sie das iPhone gleich beim Antippen.
    const l=d.liste.map(x=>x.datei).filter(Boolean),alt=links.wer!==who||Date.now()-links.am>STUNDE*.75;
    if(l.length&&(alt||l.some(x=>!links.l[x]))){const {data}=await sb.storage.from(B).createSignedUrls(l,3600);links={am:Date.now(),wer:who,l:Object.fromEntries((data||[]).filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]))};S.we=null;}
    const neu=JSON.stringify(d)!==JSON.stringify(S.we);S.we=d;if(neu&&here())draw();
  }catch(e){toast(why(e));}
}
// Das Zeichen links passt zum Titel, sonst zur Art
const ZEICHEN=[[/statut|regel|reglement/i,'regeln'],[/protokoll|\bhv\b|versammlung/i,'protokoll'],[/beitrag|geld|kosten|spesen|konto/i,'geld'],[/versicher|unfall/i,'schutz'],[/umgang|fair|verhalten|respekt/i,'umgang'],[/anlauf|hilfe|vertrauen/i,'hilfe'],[/jersey|trikot|shop|kleid|hoodie/i,'kleider'],[/programm|termin|kalender/i,'termin']];
const zeichen=x=>T('we-i-'+(ZEICHEN.find(([r])=>r.test(x.titel))?.[1]||x.art)),ART={pdf:'PDF',link:'Link',text:'Text'};
const zeile=x=>{const u=x.art==='pdf'?links.l[x.datei]:x.art==='link'?x.link:'',o={ID:x.id,PANEL:zeichen(x),TITLE:esc(x.titel),SUB:x.leer?'Noch leer. Das sehen nur Admins und Vorstand.':esc(x.info||(x.art==='text'?'':x.art==='pdf'?'PDF':'Öffnet eine Website'))};
  return !x.leer&&/^https?:\/\//.test(u||'')?fill(T('we-link'),{...o,HREF:esc(u)}):fill(T('we-row'),o);};
export function weiteres(kopf){
  const d=S.we;if(S.weT!=null){const x=d?.liste.find(y=>y.id===S.weT);if(x)return back(esc(x.titel),esc(x.info),x.titel.length>18?28:33)+main(`<div class="prosa we-t">${prose(x.text)}</div>`);S.weT=null;}
  const teil=k=>(d?.liste||[]).filter(x=>x.gruppe===k).map(zeile).join('');
  return head('Info',d?.edit?T('stift').replace('id="stift"','id="we-stift"'):'')+main(kopf+(!d?'<p style="margin:0">Wird geladen …</p>':(teil('dok')?group('Dokumente',teil('dok')):'')+(teil('info')?group('Gut zu wissen',teil('info')):'')||'<p style="margin:0;line-height:1.5">Hier stehen bald Dokumente und Links vom Verein.</p>'),24);
}
export function bindWeiteres(){
  if(S.weT!=null){$('#back').onclick=()=>{const id=S.weT;S.weT=null;draw(true);byId('we'+id)?.focus();};return;}
  loadWeiteres();
  if($('#we-stift'))$('#we-stift').onclick=seite;
  $$('#app button[data-we]').forEach(b=>b.onclick=()=>{const x=S.we.liste.find(y=>y.id===+b.dataset.we);if(x.leer)return formular(x);if(x.art==='text'){S.weT=x.id;draw(true);}else{toast('Die Datei wird geladen. Tippe gleich nochmals.');links.am=0;loadWeiteres();}});
}

// ---- Bearbeiten: ordnen, ändern, hinzufügen ----
function seite(){
  S.view='form';hush();const d=S.we,gr={dok:'Dokumente',info:'Gut zu wissen'};
  root.innerHTML=fill(T('we-page'),{TITLE:'Info: Weiteres',ITEMS:Object.entries(gr).map(([k,t])=>{const l=d.liste.filter(x=>x.gruppe===k);return l.length?group(t,l.map((x,i)=>aus(fill(T('we-block'),{ID:x.id,TITLE:esc(x.titel),SUB:x.leer?'Noch leer':ART[x.art]}),!i)).join('')):'';}).join('')});scrollTo(0,0);
  $('#fertig').onclick=()=>draw(true);$('#dazu').onclick=()=>formular(null);
  $$('[data-wep]').forEach(b=>b.onclick=()=>formular(d.liste.find(x=>x.id===+b.dataset.wep)));
  $$('[data-weh]').forEach(b=>b.onclick=async()=>{const id=b.dataset.weh,y=scrollY;$$('[data-weh]').forEach(x=>x.disabled=true);try{const r=await rpc('move_dokument',{p_id:+id});if(r!=='ok')toast(TXT[r]||r);await loadWeiteres();}catch(e){toast(why(e));}seite();scrollTo(0,y);$(`[data-weh="${id}"]`)?.focus();});
}
function formular(x){
  const vonSeite=!!$('#fertig'),neu=!x;let datei=null;S.view='form';hush();
  root.innerHTML=fill(T('t-dok'),{TITLE:neu?'Hinzufügen':'Ändern',DEL:neu?'':T('we-del')});scrollTo(0,0);
  const f=$('form').elements,zurueck=()=>vonSeite?seite():draw(true);f.titel.value=x?.titel||'';f.info.value=x?.info||'';f.link.value=x?.link||'';f.text.value=x?.text||'';f.art.value=x?.art||'pdf';f.gruppe.value=x?.gruppe||'dok';
  const zeig=()=>{for(const k of ['pdf','link','text'])$('#we-'+k).hidden=f.art.value!==k;$('#we-name').textContent=datei?`${datei.name}, ${(datei.size/1048576).toFixed(1).replace('.',',')} MB`:x?.datei?'Es ist schon ein PDF da. Wählst du ein neues, ersetzt es das alte.':`Höchstens ${PDFMB} MB. Alle Mitglieder sehen es.`;};
  zeig();$('form').addEventListener('change',zeig);$('#close').onclick=zurueck;
  $('#we-waehl').onclick=()=>$('#we-datei').click();
  $('#we-datei').onchange=()=>{const d=$('#we-datei').files[0];if(!d)return;say('');if(!(d.type==='application/pdf'||/\.pdf$/i.test(d.name)))return say('Das ist kein PDF.');if(d.size>PDFMB*1048576)return say(`Das PDF ist grösser als ${PDFMB} MB.`);datei=d;zeig();};
  submit(async()=>{
    const art=f.art.value,l=f.link.value.trim();let name=null;
    if(f.titel.value.trim().length<2)return say(TXT.titel);
    if(art==='pdf'&&!datei&&!x?.datei)return say('Wähle zuerst ein PDF.');
    if(art==='link'&&!l)return say(TXT.link);if(art==='text'&&!f.text.value.trim())return say('Das Textfeld ist noch leer.');
    if(art==='pdf'&&datei){name=`${uuid()}.pdf`;const {error}=await sb.storage.from(B).upload(name,await datei.arrayBuffer(),{contentType:'application/pdf',upsert:false});if(error)return say('Das PDF liess sich nicht hochladen. Prüfe deine Internetverbindung und versuche es nochmals.');}
    let r;try{r=await rpc('save_dokument',{p_id:x?.id??null,p_gruppe:f.gruppe.value,p_titel:f.titel.value,p_info:f.info.value,p_art:art,p_datei:name,p_link:l&&!/^https?:\/\//i.test(l)?'https://'+l:l,p_text:f.text.value});}catch(e){if(name)weg(B,[name]);throw e;}
    if(r.r!=='ok'){if(name)weg(B,[name]);return say(TXT[r.r]||r.r);}
    weg(B,r.weg);await loadWeiteres();zurueck();toast('Gespeichert.');
  });
  if(!neu){
    const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
    $('#del-1').onclick=async e=>{const n=e.currentTarget;n.disabled=true;try{const r=await rpc('remove_dokument',{p_id:x.id});if(r.r==='ok')weg(B,r.weg);else if(r.r!=='dokument_weg'){n.disabled=false;return say(TXT[r.r]||r.r);}await loadWeiteres();zurueck();toast('Gelöscht.');}catch(y){n.disabled=false;say(why(y));}};
  }
}
