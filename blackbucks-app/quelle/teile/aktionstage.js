// Aktionstage (ab Schritt 32): An Tagen wie dem Weltkrebstag hat die Startseite eine andere Farbe, und unter dem Teamnamen steht, was für ein Tag es ist.
// Ein Tipp darauf öffnet eine kurze Seite dazu. Welche Tage es gibt, steht in der Datenbank. Sie schickt den Tag mit, sobald er da ist (me.aktion.heute).
// Ausschalten geht zweimal: im Admin für alle (me.aktion.an), im Profil unter «Benachrichtigungen» nur für sich («austage» in profiles.done, teile/reiter.js).
import {$,$$,T,byId,esc,fill,rpc,S,TXT,DAY,iso,why,say,toast,hush,submit,root,main,linked,pause,names,mine,aufDeutsch,v32} from './hilfe.js';
import {ausgeblendet} from './reiter.js';
import {draw,go,load} from '../app.js';

// Ein Test im Admin geht allem anderen vor, auch wenn die Aktionstage ausgeschaltet sind. Er gilt nur auf diesem Handy, bis er beendet ist oder die App neu startet.
export const heuteTag=()=>S.agTest||v32()&&!ausgeblendet(S.data,'tage')&&S.data.me.aktion?.heute||null;

// ---- Farben: Die Schrift ist schwarz oder weiss, je nachdem, was auf dieser Farbe besser zu lesen ist ----
const BUNT='linear-gradient(100deg,#FF7A70,#FFA63D 20%,#FFE14A 40%,#6CCB74 60%,#5DB2F5 80%,#B98AE8)';
const licht=f=>{const [r,g,b]=[1,3,5].map(i=>parseInt(f.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
export const farben=f=>{const echt=/^#[0-9a-f]{6}$/i.test(f),weiss=echt&&licht(f)<.179;return {GRUND:f==='regenbogen'?BUNT:echt?f:'#E4B009',FARBE:weiss?'#fff':'#000',AUF:weiss?'rgba(0,0,0,.26)':'rgba(255,255,255,.4)'};};
// «4. Februar». 2024 ist ein Schaltjahr, damit es auch den 29. Februar gibt.
const am=t=>`2024-${String(t.monat).padStart(2,'0')}-${String(t.tag).padStart(2,'0')}T12:00Z`,monat=(t,month='long')=>DAY(am(t),{month}),datum=t=>`${t.tag}. ${monat(t)}`;

// ---- Die Seite zu einem Tag: kurz, wofür er steht, woher das Datum kommt und was hilft ----
// Telefonnummern werden zu Links. Kurze Nummern wie 143 nur, wenn «unter», «Nummer» oder «Telefon» davor steht. Was schon ein Link ist, bleibt.
const anruf=t=>linked(t).split(/(<a .*?<\/a>)/).map((s,i)=>i%2?s:s.replace(/\b0\d{2,3}(?: \d{2,3}){2,3}\b/g,n=>`<a href="tel:${n.replace(/ /g,'')}">${n}</a>`).replace(/((?:unter|nummer|telefon) )(1\d\d)\b/gi,'$1<a href="tel:$2">$2</a>')).join('');
const test=wo=>S.agTest?fill(T('at-test'),{TEXT:wo}):'',ende=()=>{if(byId('at-ende'))byId('at-ende').onclick=()=>{const id=S.agTest.id;S.agTest=null;go('admin','tage');const b=byId('tt-'+id);b?.scrollIntoView({block:'center'});b?.focus({preventScroll:true});};};
export const tagSeite={
  html:()=>aufDeutsch(()=>{ // Den Text dazu schreibt der Verein, darum bleibt die ganze Seite deutsch
    const t=heuteTag(),teil=(TITEL,x)=>x?fill(T('at-teil'),{TITEL,TEXT:anruf(x).replace(/\n+/g,'<br>')}):'',teile=teil('Worum geht es?',t.worum)+teil('Warum dieses Datum?',t.warum)+teil('Was hilft?',t.hilft);
    return fill(T('back-t'),{...farben(t.farbe),TITLE:esc(t.name),SUB:datum(t),SIZE:t.name.length>22?28:32})+main(test('Diese Seite öffnet sich, wenn man auf den Namen des Tages tippt.')+(teile||'<p style="margin:0">Zu diesem Tag steht hier noch nichts.</p>')
      +(t.link?fill(T('at-link'),{LINK:esc(t.link),TEXT:esc('Mehr auf '+t.link.replace(/^https?:\/\/(www\.)?/,'').replace(/[/?#].*$/,''))}):'')+T('at-aus'));
  }),
  bind(){$('#back').onclick=()=>{S.tg=null;draw(true);byId('ta-tag')?.focus({preventScroll:true});};ende();}
};
// Auf der Startseite: der Name unter dem Team, und beim Testen ein Hinweis
export const testKarte=()=>S.agTest?aufDeutsch(()=>test(`So sieht die Startseite am ${datum(S.agTest)} aus. Das siehst nur du, die anderen merken nichts davon.`)):'';
export function bindTag(){if(byId('ta-tag'))byId('ta-tag').onclick=()=>{S.tg=true;draw(true);$('#back').focus({preventScroll:true});};ende();}

// ---- Admin: alle Tage ----
const da=()=>S.view==='app'&&S.page==='admin'&&S.bar==='tage',AN=on=>on?'Ein: An diesen Tagen hat die Startseite eine andere Farbe. Wer das nicht will, schaltet es im Profil für sich aus.':'Aus: Die Startseite bleibt bei allen immer gleich.';
export const wieViele=()=>S.ag?S.ag.an?S.ag.tage.filter(t=>t.an).length:'Aus':S.data.me.aktion?.an===false?'Aus':'';
export async function loadTage(){
  if(!v32())return;
  try{const d=await rpc('aktionstage');if(d)S.ag=d;}catch(e){if(da())toast(why(e));return;}
  if(da())draw();else if(byId('n-tage-count'))byId('n-tage-count').textContent=wieViele();
}
export function tageTeil(){
  if(!S.ag)return '<p style="margin:6px 2px;color:#5A5A54">Wird geladen …</p>';
  const zahl=t=>t.monat*100+t.tag,heute=+iso(Date.now()).slice(5).replace('-',''),an=S.ag.tage.filter(t=>t.an),next=an.find(t=>zahl(t)>=heute)||an[0];
  return fill(T('at'),{LISTE:S.ag.tage.map(t=>fill(T('at-row'),{...farben(t.farbe),ID:t.id,TAG:t.tag+'.',MON:monat(t,'short'),NAME:esc(t.name),SUB:!t.an?'Ausgeschaltet':!S.ag.an||t!==next?datum(t):zahl(t)===heute?'Heute':datum(t)+', als Nächstes'})).join('')||'<p class="fein" style="margin:0 2px">Noch kein Tag eingetragen.</p>'});
}
export function bindTage(){
  const w=byId('at-an');if(!w)return;
  const text=()=>{w.closest('label').querySelector('small').textContent=AN(w.checked);};w.checked=S.ag.an;text();
  w.onchange=async()=>{const on=w.checked;w.disabled=true;text();try{const r=await rpc('set_aktionstage',{p_on:on});if(r!=='ok')throw{message:TXT[r]||r};S.ag.an=on;toast(on?'Die Aktionstage sind eingeschaltet.':'Die Aktionstage sind für alle ausgeschaltet.');byId('n-tage-count').textContent=wieViele();}catch(x){w.checked=!on;text();toast(why(x));}pause(w);await load(true);};
  const tag=b=>S.ag.tage.find(t=>t.id===+(b.dataset.at||b.dataset.tt));
  byId('at-neu').onclick=()=>tagForm(null);
  $$('#app [data-at]').forEach(b=>b.onclick=()=>tagForm(tag(b)));
  $$('#app [data-tt]').forEach(b=>b.onclick=()=>{S.agTest=tag(b);go('start');});
}

// ---- Admin: einen Tag hinzufügen (t leer) oder ändern ----
const WAHL=[['#7E57C2','Violett'],['#8E24AA','Lila'],['#EC407A','Pink'],['#E53935','Rot'],['#FB8C00','Orange'],['#43A047','Grün'],['#00ACC1','Türkis'],['#1E88E5','Blau'],['regenbogen','Regenbogen']];
function tagForm(t){
  const zurueck=()=>{S.view='app';draw(true);const z=byId(t?'at-'+t.id:'at-neu')||byId('at-neu');z?.scrollIntoView({block:'center'});z?.focus({preventScroll:true});};
  const opt=(n,name,on)=>`<option value="${n}"${on?' selected':''}>${name}</option>`,leer=t?'':opt('','–',true),eigen=t&&!WAHL.some(([f])=>f===t.farbe);
  S.view='form';hush();root.innerHTML=fill(T('t-tag'),{TITLE:t?'Aktionstag ändern':'Aktionstag hinzufügen',CTA:t?'Speichern':'Hinzufügen',DELETE:t?T('del-tag'):'',TEAM:esc(names(mine(S.data.me).slice(0,1))||'Dein Team'),
    TAGE:leer+Array.from({length:31},(_,i)=>opt(i+1,i+1+'.',t?.tag===i+1)).join(''),MONATE:leer+Array.from({length:12},(_,i)=>opt(i+1,monat({monat:i+1,tag:1}),t?.monat===i+1)).join(''),
    FARBEN:WAHL.map(([f,name])=>`<label title="${name}"><input type="radio" name="agfarbe" value="${f}" aria-label="${name}"><i style="background:${farben(f).GRUND}"></i></label>`).join('')});
  scrollTo(0,0);$('#close').onclick=zurueck;
  const f=$('form').elements,wahl=byId('agwahl'),farbe=()=>{const v=f.agfarbe.value;return v==='eigen'?wahl.value.toUpperCase():v;};
  f.agname.value=t?.name||'';f.agworum.value=t?.worum||'';f.agwarum.value=t?.warum||'';f.aghilft.value=t?.hilft||'';f.aglink.value=t?.link||'';f.agan.checked=t?t.an:true;f.agfarbe.value=eigen?'eigen':t?t.farbe:WAHL[0][0];if(eigen)wahl.value=t.farbe.toLowerCase();
  // So sieht es aus: das Team und darunter der Name, auf der gewählten Farbe
  const zeig=()=>{const {GRUND,FARBE,AUF}=farben(farbe()),b=byId('ag-bild'),s=b.querySelector('span');byId('ag-eigen').hidden=f.agfarbe.value!=='eigen';b.style.background=GRUND;b.style.color=FARBE;s.style.background=AUF;s.textContent=f.agname.value.trim()||'Name des Tages';};
  f.agname.oninput=wahl.oninput=zeig;[f.agworum,f.agwarum,f.aghilft].forEach(a=>{(a.oninput=()=>{a.style.height='auto';a.style.height=a.scrollHeight+4+'px';})();}); // so hoch wie der Text
  f.agfarbe.forEach(r=>r.onchange=()=>{zeig();if(r.value==='eigen')byId('ag-eigen').scrollIntoView({block:'nearest'});});zeig();
  submit(async()=>{
    const name=f.agname.value.replace(/\s+/g,' ').trim(),l=f.aglink.value.trim();if(name.length<2)return say(TXT.tag_name);if(!f.agtag.value||!f.agmonat.value)return say(TXT.tag_datum);
    const r=await rpc('save_aktionstag',{p_id:t?.id??null,p_monat:+f.agmonat.value,p_tag:+f.agtag.value,p_name:name,p_farbe:farbe(),p_worum:f.agworum.value,p_warum:f.agwarum.value,p_hilft:f.aghilft.value,p_link:!l?null:/^https?:\/\//i.test(l)?l.replace(/^https?/i,x=>x.toLowerCase()):'https://'+l,p_an:f.agan.checked});
    if(r!=='ok')return say(TXT[r]||r);
    await loadTage();toast(t?'Gespeichert.':`${name} ist eingetragen.`);zurueck();load(true);
  });
  if(!t)return;
  const frage=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
  $('#del-t').onclick=()=>frage(true);$('#del-no').onclick=()=>frage(false);
  $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');try{const r=await rpc('remove_aktionstag',{p_id:t.id});if(r==='ok'||r==='tag_weg'){await loadTage();toast(`${t.name} ist gelöscht.`);t=null;zurueck();return load(true);}say(TXT[r]||r);}catch(x){say(why(x));}b.disabled=false;};
}
