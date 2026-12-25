// Resultate und Stats nach einem Gameday (ab Schritt 25). Coaches kommen vom Archiv und am Spieltag von der Gameday-Karte hierher.
// Drei Seiten hintereinander: Resultate (mehrere Spiele), Stats als Text zu einem Spiel, und die Vorschau, bevor etwas gespeichert wird.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,root,back,num,teamOf,mine,GREEN,RED,v25,v30} from './hilfe.js';
import {draw,load} from '../app.js';
import {lies,wem,zuordnen,punkte,wort,alsText,ARTEN} from './stats.js';

// ---- Anzeigen, auch für Mitglieder ----
const zahl=(n,a,b)=>`${n} ${n===1?a:b}`,kurz=k=>teamOf(k).name.replace(/^Team /,'');
// Siege, Niederlagen, Unentschieden als Satz (HTML) und als «5 – 2»
export const satz=r=>[zahl(r[0],'Sieg','Siege'),zahl(r[1],'Niederlage','Niederlagen'),r[2]&&zahl(r[2],'Unentschieden','Unentschieden')].filter(Boolean).map((x,i,l)=>`<span style="display:inline-block">${x}${i<l.length-1?',':''}</span>`).join(' '); // die Zahl bleibt beim Wort
export const strich=r=>r.slice(0,r[2]?3:2).join('\u00a0–\u00a0'); // mit festen Leerzeichen, damit es nie umbricht
export const bilanz=l=>l.reduce((r,g)=>{if(g.us!=null)r[g.us>g.them?0:g.us<g.them?1:2]++;return r;},[0,0,0]);
// eine Zeile pro Spiel: links der Tag oder die Nummer, rechts das Resultat. mitTeam: «Black gegen Lions»
export const zeile=(g,links,mitTeam)=>{const e=g.us==null?['Noch kein Resultat','']:g.us>g.them?['Sieg','s']:g.us<g.them?['Niederlage','n']:['Unentschieden',''];
  return `<div class="sp-z"><span class="sp-l">${links}</span><span class="sp-w"><b>${mitTeam?esc(kurz(g.team))+' gegen':'Gegen'} ${esc(g.vs)}</b><i class="${e[1]}">${e[0]}</i></span><b class="sp-r">${g.us==null?'':`${g.us} : ${g.them}`}</b></div>`;};
// Auf der Karte eines Gamedays: die Spiele für alle, der Button nur für Coaches, die eintragen dürfen
const mehrere=l=>l.some(g=>g.team!==l[0].team);
export const spieleText=e=>e.games?.some(g=>g.us!=null)?'Resultate: '+(mehrere(e.games)?[...new Set(e.games.map(g=>g.team))].map(k=>`${kurz(k)} ${strich(bilanz(e.games.filter(g=>g.team===k)))}`).join(', '):strich(bilanz(e.games))):'';
export function spiele(e,dunkel){
  if(!v25()||e.kind!=='gameday')return '';const l=e.games||[],n={};
  return (l.length?`<div class="sp-l1${dunkel?' sp-dunkel':''}">${l.map(g=>zeile(g,'Spiel '+(n[g.team]=(n[g.team]||0)+1),mehrere(l))).join('')}</div>`:'')+(e.res?fill(T(dunkel?'sp-auf-d':'sp-auf'),{ID:e.id,TEXT:l.length?'Resultate ändern':'Resultate eintragen'}):'');
}
export const bindSpiele=()=>$$('#app [data-res]').forEach(b=>b.onclick=()=>resultate(+b.dataset.res,null,null,b));

// ---- Resultate eintragen ----
// Die Kennung eines neuen Spiels macht das Handy. Geht beim Speichern die Verbindung verloren, entsteht beim zweiten Mal kein doppeltes Spiel.
const uid=()=>{if(globalThis.crypto?.randomUUID)return crypto.randomUUID();const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;return [...b].map((x,i)=>([4,6,8,10].includes(i)?'-':'')+x.toString(16).padStart(2,'0')).join('');};
const neu=()=>({id:uid(),vs:'',us:'',them:'',stats:[],alt:null}),wert=g=>[g.vs.replace(/\s+/g,' ').trim(),g.us.trim(),g.them.trim()],leer=g=>!wert(g).join('');
const geaendert=g=>g.alt?JSON.stringify(wert(g))!==g.alt:!leer(g);
// Aus Versehen auf einen Reiter getippt? F bleibt, und beim nächsten Öffnen stehen die Eingaben wieder da.
let F=null,laeuft=0;
const offen=()=>F.teams.some(k=>F.g[k].some(g=>geaendert(g)||g.text!=null)),aus=g=>{const x={id:g.id,vs:g.vs,us:String(g.us??''),them:String(g.them??''),stats:g.stats};x.alt=JSON.stringify(wert(x));return x;};
// nach: was nach dem Speichern neu geladen wird, zum Beispiel das Archiv
export async function resultate(id,team,nach,b){
  const n=++laeuft;let d;if(b)b.disabled=true;
  try{d=await rpc('event_games',{p_event:id});}catch(e){if(b)b.disabled=false;return toast(why(e));}
  if(n!==laeuft||S.view!=='app')return;
  if(!d?.teams?.length){if(b)b.disabled=false;return toast(TXT.event_weg);}
  const wer=S.session?.user?.id,vorher=F&&F.id===id&&F.wer===wer&&offen()?F:null;
  F={id,wer,titel:d.title,bestaetigt:d.checked,teams:d.teams,leute:d.people,nach,g:{},team:[team,...mine(S.data.me),d.teams[0]].find(k=>d.teams.includes(k)),sicher:false,weg:false,ohne:false,neu:false,aus:d.ohne||[]};
  for(const k of d.teams){
    const l=F.g[k]=d.games.filter(g=>g.team===k).map(aus);
    for(const v of vorher?.g[k]||[]){if(!geaendert(v)&&v.text==null)continue;const g=l.find(g=>g.id===v.id);if(g)Object.assign(g,{vs:v.vs,us:v.us,them:v.them,text:v.text});else if(!v.alt)l.push(v);}
    if(!l.length)l.push(neu());
  }
  zeig();if(vorher)say('Deine Eingaben von vorhin sind noch da. Gespeichert sind sie noch nicht.',false);
}
const spielListe=()=>F.g[F.team],feld=i=>$('form').elements[i];
const lesen=()=>{if(byId('sp-games'))spielListe().forEach((g,i)=>{if(!feld('vs-'+i))return;g.vs=feld('vs-'+i).value;g.us=feld('us-'+i).value;g.them=feld('th-'+i).value;});};
const blatt=(titel,sub,body,cta)=>{S.view='form';hush();root.innerHTML=fill(T('sp-form'),{HEAD:back(titel,esc(sub)),BODY:body,CTA:cta});};
// Zurück dorthin, wo man herkam. Wurde etwas gespeichert, zeigt die App dort den neuen Stand.
const zurueck=async()=>{const {nach,neu}=F;F=null;draw(true);if(neu)await load(true);await nach?.(neu);};
function zeig(oben=true){
  const seg=F.teams.length>1?`<div class="seg" role="group" aria-label="Team">${F.teams.map(k=>`<button type="button" id="spt-${esc(k)}" data-spt="${esc(k)}" aria-pressed="${k===F.team}">${esc(kurz(k))}</button>`).join('')}</div>`:'';
  blatt('Resultate',`${F.titel}, ${teamOf(F.team).name}`,seg+'<div id="sp-games" class="sp-games"></div>'+T('sp-add')+(F.aus.includes(F.team)?`<p class="fein" id="sp-aus">Stats sind bei ${esc(teamOf(F.team).name)} ausgeschaltet. Einschalten ${v30()?'können sie Globaladmins und Sportverantwortliche':'kann sie ein Globaladmin'} im Admin bei «Alle Saisons».</p>`:''),'Speichern');if(oben)scrollTo(0,0);
  malen();
  $$('[data-spt]').forEach(b=>b.onclick=()=>{lesen();F.team=b.dataset.spt;zeig();byId('spt-'+F.team)?.focus({preventScroll:true});});
  byId('sp-add').onclick=()=>{lesen();if(spielListe().length>=12)return say(TXT.spiele_viele);spielListe().push(neu());malen();feld('vs-'+(spielListe().length-1)).focus();};
  $('form').oninput=()=>{F.weg=F.sicher=F.ohne=false;say('');lesen();spielListe().forEach((g,i)=>{const l=byId('sps-'+i);if(l)l.hidden=!g.vs.trim();});};
  // «Weiter» auf der Tastatur springt ins nächste Feld, statt etwas halb Ausgefülltes zu speichern
  $('form').onkeydown=e=>{if(e.key!=='Enter'||e.target.tagName!=='INPUT')return;e.preventDefault();const l=$$('#sp-games input'),n=l[l.indexOf(e.target)+1];n?n.focus():e.target.blur();};
  // Der Pfeil verwirft Ungespeichertes erst beim zweiten Tippen
  $('#back').onclick=()=>{lesen();if(offen()&&!F.weg){F.weg=true;return say('Noch nicht gespeichert. Tippe nochmals auf den Pfeil, dann gehen deine Änderungen verloren.');}zurueck();};
  submit(async()=>{
    if(!await speichern())return;
    // Geschriebene Stats, die noch niemand geprüft hat, gehen nicht still verloren
    const g=F.teams.flatMap(k=>F.g[k].filter(g=>g.text!=null).map(g=>[k,F.g[k].indexOf(g)+1]))[0];
    if(g&&!F.ohne){F.ohne=true;return say(`Die Resultate sind gespeichert, die Stats von ${F.teams.length>1?teamOf(g[0]).name+', ':''}Spiel ${g[1]} noch nicht. Tippe auf «Stats fertig machen» oder nochmals auf «Speichern», um sie wegzulassen.`);}
    const {nach,bestaetigt}=F;F=null;await load();await nach?.(true);toast(!bestaetigt?'Gespeichert. Bestätige im Archiv noch, wer da war.':'Gespeichert.');
  });
}
function malen(){
  byId('sp-games').innerHTML=spielListe().map((g,i)=>fill(T('sp-g'),{N:i+1,I:i,LINK:F.aus.includes(F.team)?'':fill(T('sp-link'),{I:i,TEXT:g.text!=null?'Stats fertig machen':g.stats.length?'Stats ändern':'Stats eintragen'})})).join('');
  spielListe().forEach((g,i)=>{feld('vs-'+i).value=g.vs;feld('us-'+i).value=g.us;feld('th-'+i).value=g.them;if(byId('sps-'+i))byId('sps-'+i).hidden=!g.vs.trim();});
  $$('#sp-games [data-sps]').forEach(b=>b.onclick=async()=>{lesen();const g=spielListe()[+b.dataset.sps];b.disabled=true;let gut=false;
    try{gut=await speichern();if(gut)await abgleich();}catch(x){gut=false;say(why(x));}
    b.disabled=false;if(gut&&S.view==='form'&&byId('sp-games'))text(g);});
}
// Mehrere Coaches am selben Gameday: Was andere inzwischen eingetragen haben, kommt dazu. So steht kein Spiel doppelt da, und niemand überschreibt Stats, die er nicht gesehen hat.
async function abgleich(){
  const d=await rpc('event_games',{p_event:F.id});let n=0;if(!d)return 0;F.leute=d.people;
  for(const x of d.games){const l=F.g[x.team],g=l?.find(y=>y.id===x.id);if(g)g.stats=x.stats;else if(l){const i=l.findIndex(y=>!y.alt);l.splice(i<0?l.length:i,0,aus(x));n++;}}
  return n;
}
// Alle Teams speichern, bei denen sich etwas geändert hat. Falsch Ausgefülltes zeigt die App beim Spiel, um das es geht.
async function speichern(){
  lesen();say('');
  for(const k of F.teams)for(const [i,g] of F.g[k].entries()){
    if(leer(g))continue;const [vs,us,them]=wert(g),halt=(t,f)=>{if(F.team!==k){F.team=k;zeig();}say(`Spiel ${i+1}: ${t}`);feld(f+i)?.focus();return false;},gut=x=>/^\d{1,3}$/.test(x)&&+x<200;
    if(!vs)return halt('Wie heisst der Gegner?','vs-');
    if((us||them)&&!(gut(us)&&gut(them)))return halt(us&&them?'Die Punkte sind eine Zahl von 0 bis 199.':'Es fehlen die Punkte von einem Team.',gut(us)?'th-':'us-');
  }
  if(!F.neu&&!F.teams.some(k=>F.g[k].some(g=>g.alt||!leer(g)))){say('Trage zuerst ein Spiel ein.');return false;}
  // Wer alle Felder leert, löscht das Spiel. Hängen Stats daran, fragt die App zuerst.
  const mit=F.teams.flatMap(k=>F.g[k].filter(g=>g.alt&&leer(g)&&g.stats.length));
  if(mit.length&&!F.sicher){F.sicher=true;say('Mit dem Spiel verschwinden auch seine Stats. Tippe nochmals auf «Speichern», um es zu löschen.');return false;}
  if(F.teams.some(k=>F.g[k].some(g=>!g.alt&&!leer(g)))&&await abgleich()){if(!byId('sp-games'))return false;zeig(false);say('Inzwischen hat jemand anderes Spiele eingetragen. Sie stehen jetzt auch hier. Leere, was doppelt ist, und tippe nochmals auf «Speichern».');return false;}
  for(const k of F.teams){
    const l=F.g[k],weg=l.filter(g=>g.alt&&leer(g)).map(g=>g.id),neue=l.filter(g=>!leer(g)&&geaendert(g));
    if(weg.length||neue.length){
      const r=await rpc('save_games',{p_event:F.id,p_team:k,p_weg:weg,p_games:neue.map(g=>{const [vs,us,them]=wert(g);return {id:g.id,vs,us:us===''?null:+us,them:them===''?null:+them};})});
      if(r!=='ok'){say(TXT[r]||r);return false;}
      F.neu=true;
    }
    F.g[k]=l.filter(g=>!leer(g));F.g[k].forEach(g=>{[g.vs,g.us,g.them]=wert(g);g.alt=JSON.stringify(wert(g));});if(!F.g[k].length)F.g[k].push(neu());
  }
  F.sicher=false;return true;
}

// ---- Stats zu einem Spiel: selbst schreiben oder den Spielbericht einfügen ----
const kopf=g=>`Spiel ${spielListe().indexOf(g)+1}: ${kurz(F.team)} ${g.us!==''?`${g.us} : ${g.them}`:'gegen'} ${g.vs}`;
function text(g,was){
  blatt('Stats',kopf(g),T('sp-text'),'Prüfen');scrollTo(0,0);const f=byId('sp-t');f.value=was??g.text??alsText(g.stats,F.leute);f.oninput=()=>{if(f.value.trim()===alsText(g.stats,F.leute))delete g.text;else g.text=f.value;};
  $('#back').onclick=()=>zeig();
  submit(async()=>{
    // Heisst jemand mit dieser Nummer wirklich so, ist es ein Name und keine Art, zum Beispiel der Nachname Sack
    const r=lies(f.value,(nr,w)=>F.leute.some(p=>p.number===nr&&p.name.toLowerCase().split(/[\s-]+/).includes(w.toLowerCase())));
    if(!f.value.trim()&&!g.stats.length)return say('Schreib zuerst die Stats oder füge den Spielbericht ein.');
    if(f.value.trim()&&!f.value.includes('#')&&!r.bericht)return say('Schreib vor jede Nummer ein #, zum Beispiel: #7 Muster 2 TD, 1 INT');
    pruefen(g,r,f.value);
  });
}
// Beim Spielbericht: Welches Team sind wir? Zuerst nach dem Namen des Gegners, dann nach unserem, nach dem Resultat und nach den Leuten. Sonst fragt die App.
function seite(g,r){
  const b=r.bericht,klein=s=>s.toLowerCase(),sie=klein(g.vs.trim()),wir=[klein(kurz(F.team)),'blackbucks'];
  const x=s=>klein(s).includes(sie)||sie.includes(klein(s)),n=s=>wir.some(w=>klein(s).includes(w)),X=x(b.a),Y=x(b.b),A=n(b.a),B=n(b.b);if(X!==Y)return X?'b':'a';if(A!==B)return A?'a':'b';
  if(g.us!==''&&b.pa!=null&&b.pa!==b.pb){if(+g.us===b.pa&&+g.them===b.pb)return 'a';if(+g.us===b.pb&&+g.them===b.pa)return 'b';}
  const z=k=>r[k].leute.filter(p=>wem(p,wahl()).wer).length,a=z('a'),c=z('b');return a===c?null:a>c?'a':'b';
}
// Bei zwei Teams am selben Gameday kommen zuerst die Leute dieses Teams in Frage, dann alle
const wahl=()=>{const l=F.leute.filter(p=>p.teams.includes(F.team)||p.there);return l.length?l:F.leute;};
const GRUND={name:p=>`«${esc(p.name)}» passt nicht zur Nummer ${p.nr}. Wer ist das?`,nummer:p=>`Die Nummer ${p.nr} hat hier niemand. Wer ist das?`,mehrere:p=>p.nr!=null?`Die Nummer ${p.nr} gibt es mehrmals. Wer ist das?`:'Das passt auf mehrere. Wer ist das?',niemand:()=>'Diesen Namen kennt die App nicht. Wer ist das?'};
function pruefen(g,r,roh){
  let s=r.bericht?seite(g,r):'a',resu=null;const gewaehlt=new Map(),zu={};
  const zeichnen=()=>{
    const e=s&&r[s],b=r.bericht,ihr=b&&s&&b.pa!=null?(s==='a'?[b.pa,b.pb]:[b.pb,b.pa]):null,da=g.us!=='',anders=ihr&&da&&(+g.us!==ihr[0]||+g.them!==ihr[1]);
    if(ihr&&resu===null)resu=!da;
    const leute=wahl(),l=e?zu[s]||=zuordnen(e.leute,leute):[];
    const zeigbar=l.filter(x=>ARTEN.some(([k])=>x.p.s[k])),karten=zeigbar.map((x,i)=>{
      x.i=i;const w=x.jetzt=x.wer||gewaehlt.get(x.p),m=w&&w!=='weg'&&F.leute.find(p=>p.id===w);
      const vor=leute.filter(p=>x.zuerst?.includes(p.id)),rest=leute.filter(p=>!x.zuerst?.includes(p.id)),o=p=>`<option value="${esc(p.id)}"${p.id===w?' selected':''}>${esc(p.name)}${p.number!=null?' '+p.number:''}</option>`;
      const frage=x.grund?fill(T('sp-frage'),{I:i,TEXT:GRUND[x.grund](x.p),COL:w?'#5A5A54':RED,OPTIONS:`<option value="">Bitte wählen</option>${vor.map(o).join('')}${rest.map(o).join('')}<option value="weg"${w==='weg'?' selected':''}>Niemand, weglassen</option>`}):'';
      return fill(T('sp-p'),{NR:x.p.nr??'–',NAME:esc(m?m.name:x.p.name||'Ohne Namen'),FRAGE:frage,CHIPS:ARTEN.filter(([k])=>x.p.s[k]).map(([k])=>`<span${w==='weg'?' class="aus"':''}>${wort(k,x.p.s[k])}</span>`).join(''),NOTE:m&&!m.there?T('sp-neu'):''});
    }).join('');
    const unklar=[...r.unklar.map(t=>`«${esc(t)}»`),...(e?e.leute.flatMap(p=>p.unklar.map(t=>`«${esc(t)}» bei ${esc([p.nr!=null?'#'+p.nr:'',p.name].filter(Boolean).join(' '))}`)):[])];
    const ohne=e?e.ohne.flatMap(p=>ARTEN.filter(([k])=>p.s[k]).map(([k])=>wort(k,p.s[k]))):[],wurf=e?.leute.some(p=>Object.keys(p.w).length);
    const total=e?[...e.leute,...e.ohne].reduce((n,p)=>n+punkte(p.s),0):0,soll=ihr&&(resu||!da)?ihr[0]:da?+g.us:null,hat=zeigbar.length+ohne.length>0;
    byId('sp-check').innerHTML=(b?fill(T('sp-seite'),{A:esc(b.a),B:esc(b.b),PA:s==='a',PB:s==='b'}):'')
      +(e?(karten||`<p class="fein">${b?'Für dieses Team stehen keine Stats pro Person im Spielbericht.':'Hier ist nichts, was die App zählen kann.'}</p>`)
        +(g.stats.length&&!zeigbar.length?fill(T('sp-rot'),{TEXT:'<b>Achtung:</b> Beim Speichern löscht die App die bisherigen Stats dieses Spiels.'}):'')
        +(unklar.length?fill(T('sp-rot'),{TEXT:`<b>Nicht verstanden:</b> ${unklar.slice(0,12).join(', ')}${unklar.length>12?' und mehr':''}`}):'')
        +(ohne.length?fill(T('sp-rot'),{TEXT:`<b>Ohne Nummer und Name:</b> ${ohne.join(', ')}. Das zählt bei niemandem.`}):'')
        +(anders?fill(T('sp-resu'),{TEXT:`Resultat aus dem Spielbericht übernehmen: ${ihr[0]} : ${ihr[1]}`,SUB:`Eingetragen ist ${g.us} : ${g.them}.`}):ihr&&!da?`<p class="fein">Das Resultat ${ihr[0]} : ${ihr[1]} kommt aus dem Spielbericht.</p>`:'')
        +(hat?`<p class="sp-total" style="color:${soll==null?'#5A5A54':soll===total?GREEN:RED}">Ergibt ${zahl(total,'Punkt','Punkte')}${soll==null?'':soll===total?', passt zum Resultat':`, im Resultat stehen ${soll}`}.</p>`:'')
        +(wurf?'<p class="fein">Geworfene TD und XP zählt die App nicht.</p>':''):'<p class="fein">Wähle, welches Team ihr seid. Dann zeigt die App eure Stats.</p>')+T('sp-text-weg');
    $$('#sp-check [data-seite]').forEach(x=>x.onclick=()=>{s=x.dataset.seite;resu=null;gewaehlt.clear();zeichnen();byId('sps-'+s)?.focus({preventScroll:true});});
    $$('#sp-check select').forEach(x=>x.onchange=()=>{const p=zeigbar[+x.dataset.i].p;if(x.value)gewaehlt.set(p,x.value);else gewaehlt.delete(p);say('');zeichnen();byId(x.id)?.focus({preventScroll:true});});
    const h=byId('sp-resu');if(h){h.checked=!!resu;h.onchange=()=>{resu=h.checked;zeichnen();byId('sp-resu').focus({preventScroll:true});};}
    byId('sp-zur').onclick=()=>text(g,roh);
    zeichnen.stand={zeigbar,ihr:ihr&&(resu||!da)?ihr:null};
  };
  blatt('Stimmt das so?',kopf(g),'<div id="sp-check" class="sp-games"></div>','Speichern');scrollTo(0,0);zeichnen();
  $('#back').onclick=()=>text(g,roh);
  submit(async()=>{
    if(!s)return say('Wähle zuerst oben, welches Team ihr seid.');
    const {zeigbar,ihr}=zeichnen.stand,offen=zeigbar.find(x=>!x.jetzt);
    if(offen){byId('sp-w-'+offen.i)?.focus();return say(`Wähle bei ${[offen.p.nr!=null?'#'+offen.p.nr:'',offen.p.name].filter(Boolean).join(' ')} noch aus, wer das ist.`);}
    const m=new Map();for(const x of zeigbar){if(x.jetzt==='weg')continue;const z=m.get(x.jetzt)||{id:x.jetzt};for(const [k] of ARTEN)z[k]=(z[k]||0)+(x.p.s[k]||0);m.set(x.jetzt,z);}
    const stats=[...m.values()];if(stats.some(z=>ARTEN.some(([k])=>z[k]>99)))return say(TXT.stats_falsch);
    if(!stats.length&&!ihr&&!g.stats.length)return say('Hier gibt es nichts zu speichern. Tippe auf «Text ändern».');
    const r=await rpc('save_game_stats',{p_game:g.id,p_stats:stats,p_wir:ihr?ihr[0]:null,p_sie:ihr?ihr[1]:null});if(r!=='ok')return say(TXT[r]||r);
    const alte=g.stats.length;F.neu=true;delete g.text;g.stats=stats;if(ihr){g.us=String(ihr[0]);g.them=String(ihr[1]);g.alt=JSON.stringify(wert(g));}F.leute.forEach(p=>{if(m.has(p.id))p.there=true;});
    if(S.view==='form')zeig();else load(true); // inzwischen auf einen anderen Reiter getippt
    toast(stats.length?'Stats gespeichert.':alte?'Stats gelöscht.':'Resultat übernommen.');
  });
}
