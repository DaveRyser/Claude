// Ref-Einsätze (ab Schritt 18): Coaches planen im Reiter Training, wer an welchem Spiel welche Position pfeift.
// Das Team sieht die Einsätze auf der Startseite bei «Nächste Events». Wer eingeteilt ist, sagt dort zu oder ab.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,DAY,iso,plus,weekday,teamOf,mine,root,group,GOLD,RED,GREEN} from './hilfe.js';
// ab Schritt 19: Junioren (drei Refs) und Liga (den Head Ref stellt die Liga)
const v19=()=>(S.data?.me?.db||0)>=19;
import {draw,load,go} from '../app.js';
import {calBtn} from './ics.js';
import {refHeute} from './reiter.js';
import {punkt} from './neues.js';

export const POS=['Head Ref','Down Judge','Line Judge','Field Judge'];
// Art eines Spiels: normal vier Refs, Junioren ohne Line Judge, Liga ohne eigenen Head Ref
export const ART={normal:'4 Refs',junioren:'Junioren: 3 Refs, ohne Line Judge',liga:'Liga: Head Ref stellt die Liga'};
export const frei=(art,pos)=>!((art==='junioren'&&pos===3)||(art==='liga'&&pos===1));
const artKurz=a=>a==='junioren'?'Junioren':a==='liga'?'Liga':'';
// Was die Datenbank meldet, hier mit Worten, die zu Ref-Einsätzen passen
const RT={vorbei:'Das Spiel hat schon begonnen.',kein_coach:'Das kann nur ein Coach.',kein_profil:'Dein Konto ist gesperrt oder hat noch kein Profil.'};
const msg=r=>RT[r]||TXT[r]||r||'Das hat nicht geklappt.';

export const refs=()=>S.data?.refs||[];
const find=id=>refs().find(r=>r.id===id);
// Sa 16. Januar, wie bei den Events
const lang=s=>{const d=s+'T12:00Z';return `${DAY(d,{weekday:'short'})} ${DAY(d,{day:'numeric'})}. ${DAY(d,{month:'long'})}`;};
// meine Plätze: Spiel und Position
export const meine=r=>r.games.flatMap(g=>g.slots.map((s,i)=>s?.mine?{g,p:i+1,s}:null).filter(Boolean));
const angefangen=g=>!!g.starts_at&&new Date(g.starts_at).getTime()<=Date.now();
// Beginn des ersten Spiels, zum Sortieren zwischen den Events
export const beginn=r=>r.games[0]?.starts_at?new Date(r.games[0].starts_at).getTime():new Date(r.day+'T00:00Z').getTime();
// Startseite: die Einsätze der eigenen Teams und die, bei denen ich eingeteilt bin
export const startRefs=()=>refs().filter(r=>r.member||meine(r).length);

const zahl=(n,a,b)=>`${n} ${n===1?a:b}`;
function stand(r){
  let offen=0,warte=0,ja=0;
  for(const g of r.games)g.slots.forEach((s,i)=>{if(!frei(g.art,i+1))return;if(!s||s.answer===false)offen++;else if(s.answer==null)warte++;else ja++;});
  return {offen,warte,ja};
}

// ---- Startseite: Karte, aufgeklappt mit allen Spielen und Positionen ----
export function refCard(r){
  const open=S.rf===r.id,my=meine(r),n=my.length,nein=my.filter(x=>x.s.answer===false).length,ja=my.filter(x=>x.s.answer===true).length,offen=n-ja-nein;
  const col=!n?'#000':offen?GOLD:nein===n?RED:GREEN;
  const hint=!n?zahl(r.games.length,'Spiel','Spiele'):offen?`Du pfeifst ${zahl(n,'Spiel','Spiele')}: Sag zu oder ab`:nein===n?'Du hast abgesagt':nein?`Du pfeifst ${zahl(ja,'Spiel','Spiele')}, ${nein} abgesagt`:`Du pfeifst ${zahl(n,'Spiel','Spiele')}, zugesagt`;
  const ort=[mine(S.data.me).length>1||!r.member?teamOf(r.team).name:'',r.place].filter(Boolean).join(' · ')||teamOf(r.team).name;
  let body='';
  if(open){
    const spiele=r.games.map(g=>{
      const rows=POS.map((p,i)=>{const s=g.slots[i];
        if(!frei(g.art,i+1))return g.art==='liga'?fill(T('rf-r'),{POS:p,WHO:'<span class="rf-liga">Liga</span>'}):'';
        if(s?.mine){const zu=angefangen(g);
          const vote=zu?'':fill(T('rf-vote'),{S:g.id,P:i+1,POS:p,AT:g.at,Y:s.answer===true,N:s.answer===false});
          return fill(T('rf-du'),{POS:p,WHO:'Du'+(zu?' '+icon(s):''),VOTE:vote});}
        return fill(T('rf-r'),{POS:p,WHO:s?`${esc(s.name)} ${icon(s)}`:'<span class="rf-off">offen</span>'});}).join('');
      const name=[g.name,artKurz(g.art)].filter(Boolean).join(' · ');
      return fill(T('rf-game'),{AT:esc(g.at),NAME:name?` <span>${esc(name)}</span>`:'',ROWS:rows});}).join('');
    const cal=n>nein?`<div>${calBtn('r'+r.id)}</div>`:'';
    body=fill(T('rf-open'),{BODY:spiele+cal+T('rf-app')+(r.can?fill(T('rf-acts'),{ID:r.id}):'')});
  }
  return fill(T('rf-card'),{ID:r.id,TITLE:esc(r.title||'Ref-Einsatz'),PLACE:esc(ort),TEAM:'',TIME:`${lang(r.day)}${r.games[0]?`, ab ${esc(r.games[0].at)}`:''}`,
    COL:col,HINT:fill(T('ev-hint'),{TEXT:hint,FG:n&&offen?RED:'inherit'}),PIC:punkt('r'+r.id,fill(T('pic-img'),{W:68,PIC:'',SRC:'ref-einsatz'})),CHEV:T(open?'ev-up':'ev-down'),EXP:open,BODY:body});
}
const icon=s=>T(s.answer===true?'rf-ja':s.answer===false?'rf-nein':'rf-warte');

// ---- Reiter Training → Ref-Einsätze: die Einsätze des gewählten Teams ----
export function refList(team){
  S.rfTeam=team;
  const l=refs().filter(r=>r.team===team);
  const rows=l.map(r=>{const c=stand(r),d=r.day+'T12:00Z',ort=r.place?` · ${esc(r.place)}`:'';
    const pill=c.offen?fill(T('rf-pill-rot'),{TEXT:`${zahl(c.offen,'Position','Positionen')} offen`}):c.warte?fill(T('rf-pill-gold'),{TEXT:`${c.warte} noch ohne Antwort`}):fill(T('rf-pill-gruen'),{TEXT:'Alle haben zugesagt'});
    return fill(T('rf-row'),{ID:r.id,TILE:fill(T('tile-'+teamOf(r.team).look),{DOW:DAY(d,{weekday:'short'}),DAY:DAY(d,{day:'numeric'}),MON:DAY(d,{month:'short'})}),
      TITLE:esc(r.title||'Ref-Einsatz'),SUB:`<span style="display:block">${zahl(r.games.length,'Spiel','Spiele')}${r.games[0]?` · ab ${esc(r.games[0].at)}`:''}${ort}</span>${pill}`});}).join('');
  return T('rf-neu')+(rows?group('Geplant',rows):`<p style="margin:4px 2px;line-height:1.5">Für ${esc(teamOf(team).name)} ist noch kein Ref-Einsatz geplant.</p>`);
}

// ---- Formular: ohne r ein neuer Einsatz für das gewählte Team, mit r einen bestehenden ändern ----
let laeuft=0;
export async function refForm(r,team){
  team=r?r.team:team||S.team||mine(S.data.me)[0];
  const n=++laeuft;let leute;
  try{leute=await rpc('ref_leute',{p_team:team});}catch(e){return toast(why(e));}
  if(n!==laeuft)return;
  if(!Array.isArray(leute))return toast(TXT.kein_coach);
  const today=iso(Date.now());
  const F={games:r?r.games.map(g=>({id:g.id,at:g.at,name:g.name,art:g.art||'normal',slots:g.slots.map(s=>s?.uid||null),was:g.slots.map(s=>s?.uid||null),ans:g.slots.map(s=>s?s.answer:null),names:g.slots.map(s=>s?.name||'')}))
    :[{id:null,at:'',name:'',art:'normal',slots:[null,null,null,null],was:[],ans:[],names:[]}]};
  S.view='form';hush();
  root.innerHTML=fill(T('rf-edit'),{TITLE:r?'Ref-Einsatz ändern':'Ref-Einsatz erstellen',SUB:T('rf-sub'),TEAM:fill(T('e-lock'),{NAME:esc(teamOf(team).name)}),CTA:r?'Speichern':'Veröffentlichen',DELETE:r?T('rf-del'):''});
  scrollTo(0,0);
  const f=$('form').elements;
  f.day.min=today;f.day.value=r?r.day:'';f.rtitle.value=r?.title||'';f.rplace.value=r?.place||'';
  // wer das Team gewechselt hat, bleibt an seinem Platz wählbar
  const opts=(g,i)=>{const cur=g.slots[i],l=cur&&!leute.some(p=>p.id===cur)?[{id:cur,name:g.names[i]||'Nicht mehr im Team',number:null},...leute]:leute;
    return '<option value="">Offen</option>'+l.map(p=>`<option value="${esc(p.id)}"${p.id===cur?' selected':''}>${esc(p.name)}${p.number!=null?' '+p.number:''}</option>`).join('');};
  const state=(g,i)=>{if(!g.slots[i]||g.slots[i]!==g.was[i])return g.slots[i]&&r?fill(T('rf-st'),{FG:'#5A5A54',TEXT:'Neu eingeteilt: bekommt eine Push-Nachricht'}):'';
    const a=g.ans[i];return fill(T('rf-st'),a===true?{FG:GREEN,TEXT:'Hat zugesagt'}:a===false?{FG:RED,TEXT:'Hat abgesagt. Teile jemand anderen ein.'}:{FG:'#5A5A54',TEXT:'Noch keine Antwort'});};
  const read=()=>F.games.forEach((g,gi)=>{if(!f['at-'+gi])return;g.at=f['at-'+gi].value;g.name=f['nm-'+gi].value;if(f['art-'+gi])g.art=f['art-'+gi].value;
    g.slots=POS.map((p,i)=>frei(g.art,i+1)&&f[`sl-${gi}-${i}`]?f[`sl-${gi}-${i}`].value||null:null);});
  const paint=()=>{
    byId('rf-games').innerHTML=F.games.map((g,gi)=>fill(T('rf-gb'),{N:gi+1,I:gi,DEL:F.games.length>1?fill(T('rf-gdel'),{I:gi}):'',
      ART:v19()?fill(T('rf-art'),{I:gi,OPTIONS:Object.entries(ART).map(([k,l])=>`<option value="${k}"${k===g.art?' selected':''}>${esc(l)}</option>`).join('')}):'',
      SLOTS:POS.map((p,i)=>frei(g.art,i+1)?fill(T('rf-sl'),{POS:p,I:gi,P:i,OPTIONS:opts(g,i),STATE:state(g,i)}):g.art==='liga'?fill(T('rf-sl-liga'),{POS:p}):'').join('')})).join('');
    F.games.forEach((g,gi)=>{f['at-'+gi].value=g.at;f['nm-'+gi].value=g.name;});
    $$('#rf-games [id^="art-"]').forEach(x=>x.onchange=()=>{read();paint();x.id&&byId(x.id)?.focus();});
    $$('#rf-games [data-gdel]').forEach(b=>b.onclick=()=>{read();F.games.splice(+b.dataset.gdel,1);paint();byId('rf-add').focus();});
    $$('#rf-games select[id^="sl-"]').forEach(s=>s.onchange=()=>{const m=/^sl-(\d+)-(\d)$/.exec(s.id);read();const box=s.closest('.rf-sl'),g=F.games[+m[1]];
      const neu=state(g,+m[2]),alt=box.querySelector(':scope>p');if(alt)alt.remove();if(neu)box.insertAdjacentHTML('beforeend',neu);});
  };
  paint();
  byId('rf-add').onclick=()=>{read();if(F.games.length>=12)return say(TXT.ref_zu_viele);
    const last=F.games[F.games.length-1]?.at,at=/^\d\d:\d\d$/.test(last||'')?`${String(Math.min(23,+last.slice(0,2)+1)).padStart(2,'0')}${last.slice(2)}`:'';
    F.games.push({id:null,at,name:'',art:F.games[F.games.length-1]?.art||'normal',slots:[null,null,null,null],was:[],ans:[],names:[]});paint();f['at-'+(F.games.length-1)].focus();};
  const set=(i,x)=>{const el=$(i);if(el.textContent!==x)el.textContent=x;el.hidden=!x;};
  const answers=r?r.games.reduce((s,g)=>s+g.slots.filter(x=>x&&x.answer!=null).length,0):0;
  const upd=()=>{const d=f.day.value;set('#h-day',d?`${weekday(d)}${d===today?', heute':d===plus(today,1)?', morgen':''}`:'');
    set('#h-moved',r&&d&&d!==r.day?`Neues Datum: Alle Eingeteilten bekommen eine Push-Nachricht${answers?' und sagen nochmals zu oder ab':''}.`:'');};
  f.day.oninput=f.day.onchange=upd;upd();
  $('#close').onclick=()=>draw(true);
  submit(async()=>{
    read();const d=f.day.value;
    if(!d)return say(TXT.fehlt_datum);
    if(d<today)return say(TXT.vergangen);
    if(F.games.some(g=>!/^\d\d:\d\d$/.test(g.at)))return say(TXT.ref_zeit);
    const seen=new Set();for(const g of F.games)for(const u of g.slots)if(u){const k=g.at+'|'+u;if(seen.has(k))return say(TXT.ref_doppelt);seen.add(k);}
    const res=await rpc('ref_save',{p_id:r?.id??null,p_team:team,p_day:d,p_title:f.rtitle.value.trim(),p_place:f.rplace.value.trim(),
      p_games:F.games.map(g=>({id:g.id,at:g.at,name:g.name.trim(),...(v19()?{art:g.art}:{}),slots:g.slots.map((u,i)=>frei(g.art,i+1)?u:null)}))});
    if(res?.r!=='ok')return say(msg(res?.r));
    // neu: danach die Liste im Training. Geändert: zurück, woher man kam.
    if(!r){S.page='training';S.trTab='ref';}if(S.team&&S.page==='training')S.team=team;
    await load();toast(r?'Gespeichert.':'Ref-Einsatz veröffentlicht.');
  });
  if(r){
    const box=v=>{byId('rf-del-t').hidden=v;byId('rf-del-box').hidden=!v;byId(v?'rf-del-no':'rf-del-t').focus();if(v)byId('rf-del-box').scrollIntoView({block:'center'});};
    byId('rf-del-t').onclick=()=>box(true);byId('rf-del-no').onclick=()=>box(false);
    byId('rf-del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;say('');
      try{const x=await rpc('ref_remove',{p_id:r.id});if(x!=='ok')say(msg(x));else{S.rf=null;await load();toast('Ref-Einsatz gelöscht.');}}catch(x){say(why(x));}b.disabled=false;};
  }
}

// ---- Antippen: Karte auf- und zuklappen, zu- und absagen, ändern, Ref-App ----
export function bindRef(){
  $$('#app [data-rf]').forEach(b=>b.onclick=()=>{const id=+b.dataset.rf;S.rf=S.rf===id?null:id;draw();});
  $$('#app [data-ra]').forEach(b=>b.onclick=()=>answer(+b.dataset.s,+b.dataset.p,b.dataset.ra==='1',b));
  $$('#app [data-re]').forEach(b=>b.onclick=()=>{const r=find(+b.dataset.re);if(r)refForm(r);else toast(TXT.ref_weg);});
  if(byId('rf-neu'))byId('rf-neu').onclick=()=>refForm(null,S.rfTeam||S.team);
  // Wer den Reiter Ref ausgeblendet hat, bekommt ihn damit für heute zurück
  $$('#app [data-rapp]').forEach(b=>b.onclick=()=>{refHeute();go('ref');});
}
async function answer(s,p,yes,b){
  if(b.getAttribute('aria-pressed')==='true')return;
  b.disabled=true;
  try{const r=await rpc('ref_answer',{p_spiel:s,p_pos:p,p_yes:yes});toast(r==='ok'?(yes?'Zugesagt.':'Abgesagt. Der Coach bekommt eine Push-Nachricht.'):msg(r));}catch(e){toast(why(e));}
  S.shown='';await load(true);if(!S.shown&&S.view==='app')draw();
}
