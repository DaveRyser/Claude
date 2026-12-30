// Reiter «Lernen» (ab Schritt 33): Grundkurs, Filmstudy mit den Notizen der Coaches, Hudl erklärt und Übungen für jede Position. Dazu «Meine Position» und «Allein trainieren» (teile/allein.js).
// Den Grundkurs zeichnet teile/kurs.js. Eine Filmstudy ist ein Event mit dem Bild «Filmstudy» oder mit «Film» im Titel. Wer was sieht und ändern darf, entscheidet die Datenbank.
// Die Videos der Spiele liegen bei Hudl, hier steht nur der Link. Wer etwas angeschaut hat, sehen Coaches nur als Zahl.
import {$,$$,T,byId,esc,fill,rpc,S,TXT,why,say,toast,hush,submit,DAY,HM,iso,names,teamOf,mine,main,head,back,root,sheet,group,NUR_EN} from './hilfe.js';
import {draw} from '../app.js';
import {kursStart,lektion,bindKurs,teile,stand,weiterMit,bindFilm,bindFalten,neuerStand} from './kurs.js';
import {SCHAUEN,HUDL} from './kursdaten.js';
import {videoWahl} from './kursmedien.js';
import {abspielen,weg,fmt} from './medien.js';
import {entry} from './ordner.js';
import {bindSchau} from './schau.js';
import {blocks,canEdit} from './bausteine.js';
import {when,fetchKurse} from './kalender.js';
import {eigen,oeffne} from './allein.js';

// s: die offene Seite, von: woher man kam, y: wie weit unten man dort war
const L=()=>S.le||(S.le={s:null,id:null,seg:null,pos:'alle',n:4,auf:false,alt:false,art:matchMedia('(pointer:coarse)').matches?'handy':'laptop',y:{}});
const ELTERN={kurs:null,film:null,ueb:null,termin:'film',schauen:'film',hudl:'film',hilfe:'film'};
const here=()=>S.view==='app'&&S.page==='lernen';
export async function loadLernen(){
  const who=S.session?.user?.id;
  try{const d=await rpc('lernen');if(!d||S.session?.user?.id!==who)return;const neu=JSON.stringify(d)!==JSON.stringify(S.lern);S.lern=d;if(neu&&here()&&!S.ku&&S.le?.s!=='eigen'&&!$('#app video'))draw();}catch(e){toast(why(e));}
}
function zu(s,x={}){const l=L();l.y[l.s||'']=scrollY;Object.assign(l,{s},x);if(s==='schauen')neuerStand();draw(true);byId('back')?.focus({preventScroll:true});}
function zurueck(){const l=L(),b=l.kam;l.s=ELTERN[l.s]??null;draw(true);scrollTo(0,l.y[l.s||'']||0);byId(b)?.focus({preventScroll:true});}
// Von der Karte im Kalender oder auf der Startseite direkt zur Filmstudy
export function filmOeffnen(id){S.page='lernen';S.ku=null;Object.assign(L(),{s:'termin',id,seg:null,y:{}});draw(true);}

// ---- Termine ----
const tagVon=f=>iso(f.starts_at),bisTag=f=>f.last_day||tagVon(f);
const meine=()=>{const h=iso(Date.now()),l=(S.lern?.filme||[]).filter(f=>f.member||f.can);return [...l.filter(f=>bisTag(f)>=h).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)),...l.filter(f=>bisTag(f)<h).sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at))];};
// 24 Stunden nach dem Beginn kommt eine Filmstudy ins Archiv. Dauert sie mehrere Tage, zählt der letzte, und ohne Uhrzeit der ganze Tag.
const vorbei=f=>new Date(f.starts_at).getTime()+Date.parse(bisTag(f))-Date.parse(tagVon(f))+(HM(f.starts_at)==='00:00'?2:1)*864e5<Date.now();
const notiz=f=>['o','d','a'].reduce((n,k)=>n+(f.notizen[k]?.length||0),0),fertig=f=>!!(f.link||notiz(f));
const teams=f=>f.teams?names(f.teams):'Ganzer Verein';
const zeile=f=>fill(T('fi-termin'),{ID:f.id,DOW:DAY(f.starts_at,{weekday:'short'}),DAY:DAY(f.starts_at,{day:'numeric'}),MON:DAY(f.starts_at,{month:'short'}),TITLE:esc(f.title),SUB:`${esc(teams(f))}, ${HM(f.starts_at)}`,
  STAND:f.can?`<em>${fertig(f)?`${f.n} von ${f.von} haben es angeschaut`:'Noch nicht vorbereitet'}</em>`:f.da?'<em class="ok">Angeschaut</em>':fertig(f)?`<em>${f.link?notiz(f)?'Video und Notizen sind da':'Das Video ist da':'Notizen sind da'}</em>`:''});

// ---- Start ----
const POS=[['alle','Alle'],['qb','QB'],['receiver','Receiver'],['defense','Defense']];
function start(){
  const d=S.lern,l=L(),s=stand(),heute=iso(Date.now());
  // Rund um einen Termin (4 Tage vorher bis 4 Tage nachher) steht die Filmstudy zuoberst
  const nah=x=>Math.abs(new Date(x+'T12:00Z')-new Date(heute+'T12:00Z'))/864e5<=4,f=S.data.me.film&&d?meine().find(x=>x.member&&(nah(tagVon(x))||nah(bisTag(x)))):null;
  const u=(d?.uebungen||[]).filter(x=>l.pos==='alle'||x.fuer.includes('alle')||x.fuer.includes(l.pos)),rest=u.length-l.n;
  return head('Lernen')+main(NUR_EN+(f?fill(T('le-bald'),{ID:f.id,TITLE:esc(f.title),SUB:f.da?`${when(f)}, angeschaut`:when(f)}):'')
    +(s.merkt?fill(T('le-stand'),{N:s.n,VON:s.von,PCT:s.n?Math.max(8,Math.round(s.n/s.von*100)):0,WEITER:s.weiter?fill(T('le-weiter'),{KEY:s.weiter[0],TEXT:s.n?`Weiter mit ${weiterMit(s.weiter)}`:'Kurs beginnen'}):''}):'')
    +`<div class="karten">${T('le-kurs')}${T('le-film')}${T('le-mo')}${T('le-al')}</div>`
    +(d&&(d.uebungen.length||d.edit)?group('Übungen für dich',(d.uebungen.length?fill(T('le-pos'),{ROWS:POS.map(([k,t])=>`<button type="button" id="lp-${k}" data-lp="${k}" aria-pressed="${l.pos===k}">${t}</button>`).join('')}):'')
      +(u.slice(0,l.n).map(x=>fill(T('le-ueb'),{ID:x.id,TITLE:esc(x.titel),SUB:esc(kurz(x)),BILD:x.bild?fill(T('pl-foto'),{PIC:x.bild}):T('pl-ueb')})).join('')||`<p style="margin:0;font-size:15px;line-height:1.5;color:#5A5A54">${d.uebungen.length?'Für diese Position gibt es noch keine Übung.':'Öffne im Ordner eine Übung und wähle dort, für wen sie hier steht.'}</p>`)
      +(rest>0?T('le-mehr'):'')):''),26);
}
const kurz=x=>{const t=x.material.length?x.material.slice(0,3).join(', '):(x.kurz||'').match(/^[^.!?]*[.!?]?/)[0];return t.length>64?t.slice(0,63).trimEnd()+'…':t;};

// ---- Filmstudy ----
const liste=(titel,KEY,l,auf,mehr)=>l.length?group(titel,(auf?l:l.slice(0,2)).map(zeile).join('')+(l.length>2?fill(T('fi-mehr'),{KEY,EXP:auf,TEXT:auf?'Weniger anzeigen':mehr(l.length-2)}):'')):'';
function film(){
  const d=S.lern,l=L();if(!d)return back('Filmstudy')+main('<p style="margin:0">Wird geladen …</p>');
  // Von den Terminen und vom Archiv stehen je zwei da, die übrigen zum Aufklappen. Im Archiv ist die neuste zuoberst.
  const alle=meine(),t=alle.filter(f=>!vorbei(f)).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)),alt=alle.filter(vorbei),darf=S.data.manages||[],ts=(mine(S.data.me).length?mine(S.data.me):darf).filter(k=>d.hudl[k]);
  return back('Filmstudy','','33',darf.length?T('o-pen'):'')+main(liste('Termine','alle',t,l.auf,n=>n===1?'1 weiterer Termin':`${n} weitere Termine`)+liste('Archiv','alt',alt,l.alt,n=>n===1?'1 älterer Termin':`${n} ältere Termine`)
    +group(alle.length?'Allgemein':'',ts.map(k=>fill(T('fi-hudl'),{HREF:esc(d.hudl[k]),TITLE:esc(`Hudl: ${teamOf(k).name}`)})).join('')+(!ts.length&&darf.length?T('fi-hudl0'):'')+T('fi-schauen'))
    +group('Hudl',T('fi-was')+T('fi-wie')),28);
}
const SEG=[['o','Offense'],['d','Defense'],['a','Alle']];
function termin(){
  const l=L(),f=S.lern?.filme.find(x=>x.id===l.id);
  if(!f)return back('Filmstudy')+main(`<p style="margin:0;line-height:1.5">${S.lern?'Diesen Termin gibt es nicht mehr.':'Wird geladen …'}</p>`);
  const seg=l.seg||SEG.find(([k])=>f.notizen[k]?.length)?.[0]||'o',n=f.notizen[seg]||[],hudl=/(^|\.)hudl\.com$/i.test(host(f.link));
  return back(esc(f.title),`${when(f)}<br>${esc(teams(f))}${f.place?', '+esc(f.place):''}`,f.title.length>18?28:33,f.can?T('o-pen'):'')+main(
    (f.link?fill(T(hudl?'fi-video':'fi-video2'),{HREF:esc(f.link)}):'')
    +(notiz(f)?`<section class="fi-n"><h2>${/*@film*/'Darauf achten'}</h2><div class="seg seg-eng" role="group" aria-label="Notizen">${SEG.map(([k,t])=>`<button type="button" id="fs-${k}" data-fs="${k}" aria-pressed="${k===seg}">${t}</button>`).join('')}</div>${n.length?`<ul>${n.map(x=>`<li>${x.z?`<b>${x.z}</b>`:''}<span>${esc(x.t)}</span></li>`).join('')}</ul>`:'<p>Hier steht noch nichts.</p>'}</section>`:'')
    +(fertig(f)?'':`<p style="margin:0;line-height:1.5">${f.can?'Tippe oben auf den Stift. Dort fügst du den Link und deine Notizen ein.':'Das Video und die Notizen kommen noch. Schau später wieder vorbei.'}</p>`)
    +(f.member&&fertig(f)?T(f.da?'fi-da-1':'fi-da-0'):'')+(f.can&&fertig(f)?`<p class="fein">${f.n} von ${f.von} haben es angeschaut. Wer das ist, sieht niemand.</p>`:'')+T('fi-schauen'),24);
}
const host=u=>{try{return new URL(u).hostname;}catch(e){return '';}};
// ---- Hudl ----
function hilfe(){
  const l=L(),d=S.lern,k='hudl-'+l.art,v=(d?.videos||[]).filter(x=>x.art===l.art);
  const video=x=>`<section class="hu-v">${fill(T('km-video'),{ID:x.id,PIC:x.bild||'',W:x.b||16,HH:x.h||9,LABEL:`Video ${fmt(x.dauer)}`.trim(),A:esc(x.titel)})}<div><h3>${esc(x.titel)}</h3>${d.edit?fill(T('hu-tun'),{ID:x.id,A:esc(x.titel)}):''}</div></section>`;
  return back('Wie verwende ich Hudl?','',28,canEdit()?T('stift').replace('<button ',`<button data-k="${k}" `):'')+main(fill(T('hu-seg'),{A:l.art==='laptop',B:l.art==='handy'})+(S.kurse?blocks(k):'<p style="margin:0">Wird geladen …</p>')
    +(v.length||d?.edit?group('Tutorialvideos',v.map(video).join('')+(d.edit?T('hu-neu'):'')):''),24);
}

export const lernen={
  html(){
    if(S.ku)return lektion();const l=L();
    if(l.s==='eigen')return eigen.html();
    if(l.s==='kurs')return back('Grundkurs')+main(kursStart());
    if(l.s==='film')return film();if(l.s==='termin')return termin();if(l.s==='hilfe')return hilfe();
    if(l.s==='schauen')return back('How to watch film','',28)+main(teile(SCHAUEN),20);
    if(l.s==='hudl')return back('Was ist Hudl?')+main(teile(HUDL)+T('fi-wie'),20);
    if(l.s==='ueb'){const u=S.lern?.uebungen.find(x=>x.id===l.id);if(u)return entry(u);l.s=null;}
    return start();
  },
  bind(){
    const l=L();bindKurs();if(S.ku)return;loadLernen();if(!S.kurse)fetchKurse(true);if(l.s==='eigen')return eigen.bind();
    if($('#back'))$('#back').onclick=zurueck;
    const auf=(sel,f)=>$$('#app '+sel).forEach(b=>b.onclick=()=>{l.kam=b.id;f(b);});
    auf('[data-mo]',b=>{l.y['']=scrollY;oeffne(b.dataset.mo);});
    auf('[data-le]',b=>zu(b.dataset.le));auf('[data-leu]',b=>zu('ueb',{id:+b.dataset.leu}));auf('[data-fi]',b=>zu('termin',{id:+b.dataset.fi,seg:null}));
    $$('#app [data-lp]').forEach(b=>b.onclick=()=>{l.pos=b.dataset.lp;l.n=4;draw();byId('lp-'+l.pos)?.focus({preventScroll:true});});
    $$('#app [data-fs]').forEach(b=>b.onclick=()=>{l.seg=b.dataset.fs;draw();byId('fs-'+l.seg)?.focus({preventScroll:true});});
    $$('#app [data-hu]').forEach(b=>b.onclick=()=>{l.art=b.dataset.hu;draw();byId('hu-'+l.art)?.focus({preventScroll:true});});
    if($('#le-mehr'))$('#le-mehr').onclick=()=>{l.n+=10;draw();};
    for(const [k,was] of [['alle','auf'],['alt','alt']])if(byId('fi-'+k))byId('fi-'+k).onclick=()=>{l[was]=!l[was];draw();byId('fi-'+k)?.focus({preventScroll:true});};
    if($('#fi-hudl0'))$('#fi-hudl0').onclick=links;
    if(l.s==='schauen')bindFilm();else if(l.s==='hudl')bindFalten();
    else if(l.s==='film'&&$('#o-pen'))$('#o-pen').onclick=links;
    else if(l.s==='ueb')bindSchau(S.lern?.uebungen.find(x=>x.id===l.id));
    else if(l.s==='termin'){
      const f=S.lern?.filme.find(x=>x.id===l.id);if(!f)return;if($('#o-pen'))$('#o-pen').onclick=()=>formular(f);
      if($('#fi-da'))$('#fi-da').onclick=async e=>{const an=!f.da;e.currentTarget.disabled=true;try{const r=await rpc('film_gesehen',{p_event:f.id,p_on:an});if(r!=='ok')toast(TXT[r]||r);else{f.da=an;if(f.n!=null)f.n+=an?1:-1;}}catch(x){toast(why(x));}draw();byId('fi-da')?.focus({preventScroll:true});};
    }else if(l.s==='hilfe'){
      $$('#app [data-kmv]').forEach(b=>b.onclick=()=>{const v=S.lern.videos.find(x=>x.id===+b.dataset.kmv);abspielen('kurs',v.video,b,b.id,`aspect-ratio:${v.b||16}/${v.h||9};max-height:440px`);});
      if($('#hu-neu'))$('#hu-neu').onclick=()=>titel(null);
      $$('#app [data-hut]').forEach(b=>b.onclick=()=>titel(S.lern.videos.find(x=>x.id===+b.dataset.hut)));
      $$('#app [data-huw]').forEach(b=>b.onclick=()=>sheet('Video löschen?',T('km-frage-weg'),async x=>{if(!x.dataset.km)return;try{const r=await rpc('remove_hudl_video',{p_id:+b.dataset.huw});if(r.r==='ok')weg('kurs',r.weg);await loadLernen();if(here())draw();toast('Gelöscht.');}catch(e){toast(why(e));}}));
    }
  }};
// Titel eingeben, danach das Video wählen. Bei einem Video, das schon da ist, ändert sich nur der Titel.
function titel(v){
  sheet(v?'Titel ändern':'Neues Tutorialvideo',fill(T('hu-titel'),{TITLE:esc(v?.titel||''),CTA:v?'Speichern':'Video wählen'}));
  const i=byId('hu-t'),los=async()=>{
    const t=i.value.trim();if(t.length<2){byId('hu-f').textContent='Gib einen Titel ein.';return i.focus();}
    document.querySelector('#sheet [data-close]').click();const art=L().art;
    if(!v)return videoWahl({titel:t,gross:true,speichern:(neu,x)=>rpc('save_hudl_video',{p_id:null,p_art:art,p_titel:t,p_video:neu,p_dauer:Math.min(3600,x.dauer||0),p_data:x.poster,p_b:x.b,p_h:x.h}),frisch:async()=>{await loadLernen();if(here())draw();}});
    try{const r=await rpc('save_hudl_video',{p_id:v.id,p_art:null,p_titel:t,p_video:null,p_dauer:null,p_data:null,p_b:null,p_h:null});toast(r.r==='ok'?'Gespeichert.':TXT[r.r]||r.r);await loadLernen();if(here())draw();}catch(e){toast(why(e));}
  };
  byId('hu-los').onclick=los;i.onkeydown=e=>{if(e.key==='Enter')los();};i.focus();
}

// ---- Coaches: der Link zum Team bei Hudl ----
const adresse=s=>{const u=s.trim();return !u||/^https?:\/\//i.test(u)?u:'https://'+u;};
function links(){
  const ts=S.data.manages||[];S.view='form';hush();root.innerHTML=fill(T('t-hudl'),{ROWS:ts.map(k=>fill(T('hu-feld'),{KEY:k,NAME:esc(teamOf(k).name)})).join('')});scrollTo(0,0);
  const f=$('form').elements;ts.forEach(k=>{f['h-'+k].value=S.lern.hudl[k]||'';});$('#close').onclick=()=>draw(true);
  submit(async()=>{for(const k of ts){const u=adresse(f['h-'+k].value);if(u===(S.lern.hudl[k]||''))continue;const r=await rpc('save_hudl',{p_team:k,p_link:u});if(r!=='ok')return say(`${teamOf(k).name}: ${TXT[r]||r}`);}
    S.view='app';await loadLernen();draw(true);toast('Gespeichert.');});
}
// ---- Coaches: eine Filmstudy vorbereiten. Die Zeit geht auch ohne Doppelpunkt, denn die Zifferntastatur hat keinen: 214 wird zu 2:14. ----
export const zeitAus=s=>{const z=String(s||'').trim();if(!z)return '';const m=/^(?:(\d{1,2})[:.])?(\d{1,2})[:.](\d{2})$/.exec(z);let h,mi,se;
  if(m)[h,mi,se]=[+(m[1]||0),+m[2],+m[3]];else{if(!/^\d{1,6}$/.test(z))return null;const d=z.padStart(6,'0');[h,mi,se]=[+d.slice(0,2),+d.slice(2,4),+d.slice(4)];}
  return se>59||mi>59&&(h||mi>99)?null:h?`${h}:${String(mi).padStart(2,'0')}:${String(se).padStart(2,'0')}`:`${String(mi).padStart(2,'0')}:${String(se).padStart(2,'0')}`;};
const sek=z=>z?z.split(':').reduce((a,x)=>a*60+ +x,0):-1;
function formular(f){
  const N={o:[],d:[],a:[],...JSON.parse(JSON.stringify(f.notizen))};let k=L().seg||SEG.find(([x])=>N[x].length)?.[0]||'o';
  S.view='form';hush();root.innerHTML=fill(T('t-film'),{SUB:esc(f.title)+', '+when(f)});scrollTo(0,0);
  const box=$('#fi-rows'),el=$('form').elements;el.link.value=f.link||'';
  const lesen=()=>{N[k]=[...box.children].map(r=>({z:r.querySelector('[name=z]').value,t:r.querySelector('[name=t]').value.trim()})).filter(x=>x.z.trim()||x.t);};
  const reihe=(x,fokus)=>{
    if(box.children.length>=40)return toast('Mehr als 40 Notizen sind nicht möglich.');
    box.insertAdjacentHTML('beforeend',T('fi-row'));const r=box.lastElementChild,z=r.querySelector('[name=z]'),t=r.querySelector('[name=t]');z.value=x.z;t.value=x.t;const hoch=()=>{t.style.height='auto';t.style.height=t.scrollHeight+4+'px';};t.oninput=hoch;hoch();
    z.onblur=()=>{const n=zeitAus(z.value);if(n!=null)z.value=n;z.setAttribute('aria-invalid',n==null);};r.querySelector('.weg').onclick=()=>{r.remove();$('#fi-neu').focus();};if(fokus)z.focus();
  };
  const zeig=()=>{$$('[data-fk]').forEach(b=>{const n=N[b.dataset.fk].length;b.setAttribute('aria-pressed',b.dataset.fk===k);b.querySelector('i').textContent=n?` ${n}`:'';});box.innerHTML='';(N[k].length?N[k]:[{z:'',t:''}]).forEach(x=>reihe(x));};
  zeig();$$('[data-fk]').forEach(b=>b.onclick=()=>{lesen();k=b.dataset.fk;zeig();});$('#fi-neu').onclick=()=>reihe({z:'',t:''},true);$('#close').onclick=()=>draw(true);
  submit(async()=>{
    lesen();const aus={};
    for(const [x,name] of SEG){aus[x]=[];for(const n of N[x]){const z=zeitAus(n.z);if(z==null||!n.t){k=x;zeig();return say(z==null?`${name}: Die Zeit «${n.z}» stimmt nicht. Schreib zum Beispiel 2:14.`:`${name}: Bei ${z} fehlt die Notiz.`);}aus[x].push({z,t:n.t});}aus[x].sort((a,b)=>sek(a.z)-sek(b.z));}
    const r=await rpc('save_film',{p_event:f.id,p_link:adresse(el.link.value),p_notizen:aus});if(r!=='ok')return say(TXT[r]||r);
    S.view='app';L().seg=k;await loadLernen();draw(true);toast('Gespeichert. Alle Eingeladenen sehen es im Reiter «Lernen».');
  });
}
