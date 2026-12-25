// Hall of Fame und Ehrenmitglieder (ab Schritt 30). Alle Mitglieder sehen sie auf der Seite «Unsere Geschichte», zusammen mit allen Saisons:
// Tacho antippen, dann «Teams», dann ganz unten «Mehr». Eintragen kann sie nur ein Globaladmin, im Admin im Balken «Hall of Fame».
// Wer in der App ist, steht mit Name und Foto aus dem Profil da, alle anderen mit dem Namen von hier. Ein eigenes Foto geht bei beiden.
import {$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,root,main,group,iso,v30} from './hilfe.js';
import {draw} from '../app.js';
import {chooser,paint} from './fotos.js';
import {jahre,bindJahre,nummer} from './jahre.js';

const ART=[['fame','Hall of Fame'],['ehren','Ehrenmitglieder']],von=k=>(S.hl||[]).filter(h=>h.art===k),warten='<p style="margin:0">Wird geladen …</p>';
const wo=()=>S.view==='app'&&(S.page==='start'&&S.sa==='mehr'||S.page==='admin'&&S.bar==='halle');
export async function loadHalle(){
  if(!v30())return;
  try{const d=await rpc('hall_list');if(d)S.hl=d;}catch(e){if(wo())toast(why(e));return;}
  if(wo())draw();else if(byId('n-halle-count'))byId('n-halle-count').textContent=S.hl.length;
}

// ---- Die Seite für alle ----
const eintrag=(h,k)=>fill(T(k),{BILD:nummer(h),NAME:esc(h.name),JAHR:h.jahr?`<em>${h.jahr}</em>`:'',INFO:h.info?`<p>${esc(h.info)}</p>`:''});
export const geschichte={
  html(){
    const f=von('fame'),e=von('ehren');
    return fill(T('back-k'),{TITLE:'Unsere Geschichte',SUB:'',SIZE:32,ACTION:''})+main((v30()?fill(T('hf'),{INHALT:!S.hl?warten:f.map(h=>eintrag(h,'hf-p')).join('')||T('hf-leer')})
      +group('Ehrenmitglieder',!S.hl?warten:e.map(h=>eintrag(h,'eh-p')).join('')||'<p class="fein">Noch ist niemand eingetragen.</p>'):'')+group('Alle Saisons',jahre(false,true)));
  },
  bind(){$('#back').onclick=()=>{S.sa='teams';S.ja=S.jt=S.jk=null;draw(true);byId('sa-mehr')?.scrollIntoView({block:'center'});byId('sa-mehr')?.focus({preventScroll:true});};bindJahre();if(v30()&&!S.hl)loadHalle();}
};

// ---- Admin: der Balken für den Globaladmin ----
export const halleTeil=()=>`<div class="zs-l"><p class="fein" style="margin:0 2px">Alle Mitglieder sehen das hinter dem Tacho: «Teams», dann ganz unten «Mehr».</p>${T('hf-neu')}${!S.hl?warten:ART.map(([k,name])=>{const l=von(k);
  return `<h3 class="gh" style="margin:8px 2px 0">${name}: ${l.length}</h3>`+(l.map(h=>fill(T('hf-row'),{ID:h.id,BILD:nummer(h),NAME:esc(h.name),SUB:esc([h.jahr,h.info].filter(Boolean).join(', '))||'Ohne Text'})).join('')||`<p class="fein" style="margin:0 2px">Noch niemand.</p>`);}).join('')}</div>`;
export function bindHalle(){
  $('#hf-neu').onclick=()=>halleForm(null);
  document.querySelectorAll('#app [data-hf]').forEach(b=>b.onclick=()=>halleForm(S.hl.find(h=>h.id===+b.dataset.hf)));
}
// Neu (h leer) oder ändern. Zu wem ein Eintrag gehört, steht danach fest.
function halleForm(h){
  const zurueck=()=>{S.view='app';draw(true);const z=byId(h?'hf-'+h.id:'hf-neu')||byId('hf-neu');z?.scrollIntoView({block:'center'});z?.focus({preventScroll:true});};
  const leute=S.folk||[],opt=p=>`<option value="${p.id}">${esc(p.name)}</option>`;
  S.view='form';hush();root.innerHTML=fill(T('t-halle'),{TITLE:h?'Eintrag ändern':'Person hinzufügen',CTA:h?'Speichern':'Hinzufügen',DELETE:h?T('del-halle'):'',
    WER:h?h.konto?fill(T('e-person'),{NAME:esc(h.name)}):'':fill(T('hf-wer'),{OPTIONS:`<option value="">Wähle eine Person</option><option value="name">Jemand, der nicht in der App ist</option>${leute.length?`<optgroup label="Mitglieder">${leute.map(opt).join('')}</optgroup>`:''}`})});
  scrollTo(0,0);$('#close').onclick=zurueck;
  const f=$('form').elements,wer=()=>leute.find(p=>p.id===f.hwer?.value),fremd=()=>h?!h.konto:f.hwer.value==='name';
  f.art.value=h?.art||'fame';f.hname.value=h&&!h.konto?h.name:'';f.hjahr.value=h?h.jahr??'':iso(Date.now()).slice(0,4);f.hinfo.value=h?.info||'';
  // Foto: neu = eben gewählt, weg = das eigene Foto entfernt. Ohne eigenes Foto gilt das aus dem Profil, sonst die Anfangsbuchstaben.
  let neu=false,weg=false;const eigenes=()=>neu||!!h?.eigen&&!weg,box=byId('hf-bild');
  const zeig=()=>{
    const p=h?.konto?{name:h.name,number:h.number,photo:leute.find(x=>x.id===h.user)?.photo}:wer()||{name:f.hname.value.trim()||'?'};
    box.innerHTML=nummer({...p,photo:h?.eigen&&!weg&&!neu?h.photo:neu?'':p.photo});if(neu){const c=byId('cut'),n=Object.assign(document.createElement('canvas'),{width:c.width,height:c.height,className:'foto'});n.getContext('2d').drawImage(c,0,0);box.firstElementChild.append(n);}
    byId('foto-text').textContent=eigenes()?'Dieses Foto gilt nur hier.':fremd()||!p.photo?'Ohne Foto stehen hier die Nummer oder die Anfangsbuchstaben.':'Ohne eigenes Foto erscheint das aus dem Profil.';
    $('#own span').textContent=eigenes()?'Anderes Foto':'Foto wählen';byId('foto-weg').hidden=!eigenes();paint();
  };
  const cut=chooser(()=>{neu=true;zeig();});
  byId('no-foto').onclick=()=>{neu=false;weg=true;cut.clear();zeig();$('#own').focus();};
  const person=()=>{byId('hn-box').hidden=!fremd();zeig();};person();f.hname.oninput=()=>!eigenes()&&zeig();
  if(f.hwer)f.hwer.onchange=()=>{person();if(fremd())f.hname.focus();};
  submit(async()=>{
    const n=f.hname.value.replace(/\s+/g,' ').trim(),j=f.hjahr.value.trim(),p=wer();
    if(!h&&!f.hwer.value)return say('Wähle zuerst eine Person.');if(fremd()&&(n.length<2||n.length>40))return say('Schreib den Namen aus (2 bis 40 Zeichen).');if(j&&!/^\d{4}$/.test(j))return say(TXT.hall_jahr);
    const r=await rpc('save_hall',{p_id:h?.id??null,p_art:f.art.value,p_user:p?.id??null,p_name:fremd()?n:null,p_jahr:j?+j:null,p_info:f.hinfo.value.trim(),p_photo:neu?cut.data():weg?'':null});
    if(r!=='ok')return say(r==='name'?'Schreib den Namen aus (2 bis 40 Zeichen).':TXT[r]||r);
    await loadHalle();toast(h?'Gespeichert.':`${p?.name||n} ist eingetragen.`);zurueck();
  });
  if(h){
    const frage=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
    $('#del-t').onclick=()=>frage(true);$('#del-no').onclick=()=>frage(false);
    $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');try{const r=await rpc('remove_hall',{p_id:h.id});if(r==='ok'||r==='hall_weg'){await loadHalle();toast(`${h.name} ist entfernt.`);h=null;return zurueck();}say(TXT[r]||r);}catch(x){say(why(x));}b.disabled=false;};
  }
}
