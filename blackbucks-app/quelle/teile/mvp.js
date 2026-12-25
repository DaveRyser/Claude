// MVP (ab Schritt 28). Wer sich für die HV angemeldet hat, wählt auf der Karte der HV den MVP seines Teams, aber erst, wenn die Saison zu Ende ist.
// Die Wahl ist geheim: Die Datenbank merkt sich, wer gewählt hat, aber nicht wen. Darum sagt auch die App danach nicht mehr, wer es war.
// Dazu das Formular, mit dem ein Globaladmin MVP und beste Spieler von Hand einträgt, zum Beispiel für Saisons vor der App.
import {$,$$,T,byId,esc,fill,aus,rpc,S,TXT,why,say,toast,hush,submit,root,teamOf,boss,v28} from './hilfe.js';
import {draw,load,go} from '../app.js';
import {bis,loadJahre,von} from './jahre.js';

// ---- Auf der Karte der HV ----
export const kannWaehlen=e=>v28()&&!!e.wahl?.teams.length&&!e.cancelled&&e.before_start&&e.member&&(!e.signup_until||e.mine===true);
export function wahlBox(e){
  if(!v28())return '';
  // Admins: Die Wahl geht erst auf, wenn die neue Saison eingetragen ist
  if(e.neu&&boss(S.data))return T('mw-neu');
  if(!kannWaehlen(e))return '';
  // Ein Team, in dem sonst niemand in der App ist, überspringt die Wahl. Ob das so ist, weiss die App erst, wenn der Wahlzettel da ist.
  const liste=k=>S.mw?.event===e.id?S.mw.teams.find(x=>x.key===k)?.leute:null,offen=e.wahl.teams.filter(t=>!t.done&&liste(t.key)?.length!==0),fertig=e.wahl.teams.filter(t=>t.done).length,t=offen[0];
  if(!t)return fertig?fill(T('mw-fertig'),{TEXT:fertig>1?'Deine Stimmen sind abgegeben.':'Deine Stimme ist abgegeben.'}):fill(T('mw-leer'),{SAISON:esc(e.wahl.s)});
  const l=liste(t.key),p=l?.find(p=>p.id===S.mk[t.key]);
  return fill(T('mw'),{SAISON:esc(e.wahl.s),TEAM:esc(teamOf(t.key).name),BIS:bis(e.wahl.bis),TEIL:offen.length>1?' Danach kommt dein anderes Team.':'',
    LEUTE:l?fill(T('mw-wahl'),{OPTIONS:'<option value="">Person auswählen</option>'+l.map(x=>`<option value="${x.id}"${x===p?' selected':''}>${esc(x.name)}${x.number!=null?' '+x.number:''}</option>`).join('')}):'<p>Wird geladen …</p>',
    GO:l?fill(aus(T('mw-go'),!p),{TEAM:esc(t.key),TEXT:goText(p)}):''});
}
const goText=p=>p?`${esc(p.name)} wählen`:'Wähle zuerst eine Person aus';
export function bindWahl(){
  if($('#mw-neue'))$('#mw-neue').onclick=()=>go('admin','saison');
  const e=S.data.events?.find(kannWaehlen);if(!e||!byId('mw'))return;
  // Nur der Button ändert sich. Zeichnete die App hier alles neu, ginge auf dem iPhone die Auswahl gleich wieder auf.
  if($('#mk'))$('#mk').onchange=x=>{const b=byId('mw-go'),k=b.dataset.team,v=x.target.value||null;S.mk[k]=v;b.disabled=!v;b.querySelector('span').innerHTML=goText(S.mw?.teams.find(t=>t.key===k)?.leute.find(p=>p.id===v));};
  if($('#mw-go'))$('#mw-go').onclick=async x=>{
    const b=x.currentTarget,k=b.dataset.team;b.disabled=true;document.activeElement?.blur();
    try{const r=await rpc('vote_mvp',{p_team:k,p_person:S.mk[k]});toast(r==='ok'?'Danke, deine Stimme zählt.':TXT[r]||r);if(r!=='ok')S.mw=null;delete S.mk[k];S.shown='';await load(true);if(!S.shown&&S.view==='app')draw();}
    catch(y){toast(why(y));b.disabled=false;}
  };
  if(!S.mw||S.mw.event!==e.id||e.wahl.teams.some(t=>!t.done&&!S.mw.teams.some(x=>x.key===t.key)))zettel(e.id);
}
// Wer zur Wahl steht, holt die App erst, wenn jemand wählen kann
let holt=0;
async function zettel(id){
  if(Date.now()-holt<5e3)return;holt=Date.now();
  try{const d=await rpc('mvp_ballot');if(d?.event!==id)return;S.mw=d;holt=0;}catch(e){toast(why(e));return;}
  if(S.view==='app'&&['start','kalender'].includes(S.page))draw();
}

// ---- Von Hand eintragen, nur bei Saisons, die vorbei sind ----
const PLATZ=[['MVP',0],['Platz 1',1],['Platz 2',2],['Platz 3',3]];
export function ehrungForm(s,t){
  const zurueck=()=>{S.view='app';draw(true);byId('jt-'+t.key)?.scrollIntoView({block:'center'});byId('jt-hand')?.focus({preventScroll:true});};
  const wahl=t.mvp.filter(m=>m.art==='wahl'),laeuft=t.eigen?null:S.jd[s.id]?.wahl,leute=S.folk||[],name=von(t).name,im=leute.filter(p=>p.teams.includes(t.key)&&!p.blocked),rest=leute.filter(p=>!im.includes(p)&&!p.blocked);
  const opt=(p,on)=>`<option value="${p.id}"${p.id===on?' selected':''}>${esc(p.name)}</option>`,war=n=>n?t.best.find(b=>b.platz===n):t.mvp[0];
  const feld=([L,n])=>{const w=war(n);return fill(T('eh-feld'),{N:n,LABEL:L,NAME:w&&!w.id?esc(w.name):'',
    OPTIONS:`<option value="">Niemand</option><option value="name"${w&&!w.id?' selected':''}>Jemand, der nicht in der App ist</option>`+(im.length?`<optgroup label="${esc(name)}">${im.map(p=>opt(p,w?.id)).join('')}</optgroup>`:'')+(rest.length?`<optgroup label="Andere">${rest.map(p=>opt(p,w?.id)).join('')}</optgroup>`:'')});};
  const fest=wahl.length?`Das Team hat ${wahl.map(m=>esc(m.name)).join(' und ')} zum MVP gewählt. Das lässt sich nicht ändern.`:laeuft?`Den MVP wählt das Team bis zur HV am ${bis(laeuft)}. Wählen zu wenige, kannst du ihn danach hier eintragen.`:'';
  S.view='form';hush();root.innerHTML=fill(T('t-ehrung'),{SUB:esc(`${name}, Saison ${s.name}`),ZU:t.beste===false?'<p class="eh-fest">«Beste Spieler» ist bei diesem Team ausgeschaltet. Platz 1 bis 3 sieht erst jemand, wenn du sie wieder einschaltest.</p>':'',FELDER:(fest?`<p class="eh-fest">${fest}</p>`:feld(PLATZ[0]))+PLATZ.slice(1).map(feld).join('')});scrollTo(0,0);$('#close').onclick=zurueck;
  $$('#app select').forEach(x=>{const b=byId('nb-'+x.dataset.platz),zu=()=>b.hidden=x.value!=='name';zu();x.onchange=()=>{if(!zu())byId('n-'+x.dataset.platz).focus();};});
  submit(async()=>{
    const l=$$('#app select').map(x=>({platz:+x.dataset.platz,v:x.value,name:byId('n-'+x.dataset.platz).value.trim()})).filter(x=>x.v).map(x=>x.v==='name'?{platz:x.platz,name:x.name}:{platz:x.platz,id:x.v});
    if(l.some(x=>'name'in x&&(x.name.length<2||x.name.length>40)))return say('Schreib den Namen aus (2 bis 40 Zeichen).');
    const r=await rpc('save_awards',{p_saison:s.id,p_team:t.key,p_liste:l});if(r!=='ok')return say(r==='name'?'Schreib den Namen aus (2 bis 40 Zeichen).':TXT[r]||r);
    S.sai=S.saK=null;await loadJahre();toast('Gespeichert.');zurueck();
  });
}
