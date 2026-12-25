// Nur für die Globaladmins (ab Schritt 27 höchstens zwei): Vereinspasswort, Zwei-Faktor der Admins, eigene Rollen, Personen sperren, die Rolle weitergeben
import {$,$$,T,byId,esc,fill,rpc,sb,S,TXT,why,say,toast,hush,submit,DAY,JOBS,allJobs,v11,v12,v23,v26,v27,v30,num,names,main,back,group,root,top} from './hilfe.js';
import {draw,load} from '../app.js';
import {paint} from './fotos.js';
import {setup,verify} from './zweifaktor.js';

const look=p=>['black','white','verein','grau','gruen'].includes(p.look)?p.look:'verein',first=n=>String(n).split(' ')[0];
export const codeAge=n=>n==null?'':n<=0?'Heute geändert.':n>=60?`Seit ${n} Tagen gleich. Zeit für ein neues.`:`Vor ${n===1?'1 Tag':n+' Tagen'} geändert. Das nächste in ${60-n===1?'1 Tag':60-n+' Tagen'}.`;
// der Bereich unten im Admin
export const globalPart=()=>fill(T('a-global'),{CODE:codeAge(S.data.me.code_age),ZF:'Zurücksetzen, wenn ein Handy weg ist',ROLLEN:'Eigene Rollen erfassen',SPERREN:v12()?'Zugang entziehen, gesperrte ganz löschen':'Zugang entziehen',GT:v27()?'Globaladmins':'Globaladmin übergeben',GEBEN:v27()?'Zweiten dazunehmen oder die Rolle übergeben':'Jemand anderes übernimmt die Rolle'});

// ---- Unterseiten im Reiter Admin ----
const AMT='Amt im Vorstand. Mit dem Haken «Vorstand» steht es dort unter dem Namen.';
const FEST={get coach(){return v11()?'Verwaltet die Trainings und schlägt Übungen für den Ordner vor. Steht beim eigenen Team auf der Startseite.':'Verwaltet die Trainings und den Ordner. Steht beim eigenen Team auf der Startseite.';},get admin(){return 'Verwaltet Mitglieder, Teams und Inhalte. Braucht Zwei-Faktor.'+(v27()?' Höchstens zwei Personen, dazu höchstens zwei Globaladmins.':'');},get spielervertretung(){return 'Steht beim eigenen Team auf der Startseite, nicht bei den Kontakten.'+(v30()?' Sieht bei Kontakt ganz unten die Spielervertretung aller Teams. Mit dem Haken «Vorstand» steht unter dem eigenen Namen «Vorstand SP».':'');},ordner_verwaltung:'Prüft die Übungen der Coaches im Trainingsordner und gibt sie frei. Steht nirgends, auch nicht bei den Kontakten.',get vorstand(){return (v27()?'Schreibt Mitteilungen, plant Events und bearbeitet die Inhalte, im eigenen Reiter «Vorstand». Verwaltet keine Mitglieder. ':'')+'Steht bei den Kontakten unter «Vorstand», mit den Ämtern darunter.';},...Object.fromEntries(['praesidium','co_praesidium','finanzen'].map(k=>[k,AMT])),get sport(){return v30()?'Hat die gleichen Rechte wie ein Admin und bearbeitet dazu die alten Saisons. Braucht Zwei-Faktor. Geben und wegnehmen kann diese Rolle nur ein Globaladmin. Unter dem eigenen Namen steht «Vorstand SPV».':AMT;}};
// Wer Sportverantwortlich und nicht zugleich Admin ist, steht in den Listen mit dieser Rolle (ab Schritt 30)
const amt=p=>p.platz===false&&p.spv?'Sportverantwortlich':'Admin';
const loading='<p style="margin:0">Wird geladen …</p>';
export function subpage(){
  if(S.ga==='rollen'){
    const own=S.data.jobs||[],r=(name,sub,pen='')=>fill(T('r-row'),{NAME:name,SUB:sub,PEN:pen});
    return back('Rollen','',32)+main(T('r-neu')+group('Eigene Rollen',own.length?own.map(j=>r(esc(j.name),j.contact?'Steht bei den Kontakten':'Nicht bei den Kontakten',fill(T('r-pen'),{KEY:j.key,NAME:esc(j.name)}))).join(''):'<p style="margin:0;line-height:1.5">Noch keine. Erfasse oben die erste.</p>')
      +group('Feste Rollen',allJobs().map(([k,l])=>r(l,FEST[k]||'Steht bei den Kontakten')).join(''))+'<p style="margin:0;font-size:15px;line-height:1.5;color:#5A5A54">Eine Rolle gibst du einer Person oben im Admin bei «Mitglieder». Eigene Rollen geben keine Rechte.</p>',24);
  }
  if(S.ga==='zf'){
    const l=S.zfl,row=p=>fill(T('pr-'+look(p)),{NUM:num(p.number),PIC:p.photo||'',NAME:esc(p.name)+(p.me?' (du)':''),SUB:(p.role==='admin'&&amt(p)!=='Admin'?'Sportverantwortlich, ':'')+(p.mfa?'Eingerichtet':p.mfa===false?'Noch nicht eingerichtet':'Unbekannt'),STYLE:p.mfa?'font-weight:700;color:#1B7A35':'color:#5A5A54',
      BTN:p.mfa?fill(T('za-reset'),{ID:p.id,NAME:esc(p.name)}):'',SURE:S.zsure===p.id?fill(T('za-sure'),{TITLE:p.me?'Bei dir zurücksetzen?':`Bei ${esc(first(p.name))} zurücksetzen?`,
        TEXT:p.me?'Danach richtest du gleich eine neue Authenticator-App ein. Mach das, wenn du ein neues Handy hast.':`${esc(p.name)} wird auf allen Geräten abgemeldet, spätestens nach einer Stunde, und richtet danach eine neue Authenticator-App ein.`}):''});
    return back('Zwei-Faktor der Admins','',30)+main('<p style="margin:0;font-size:15.5px;line-height:1.5">Hat ein Admin das Handy verloren oder ein neues, setzt du hier die Zwei-Faktor-Anmeldung zurück.</p>'+(l?group('Admins',l.map(row).join('')):loading),24);
  }
  // Ab Schritt 27 können es zwei sein. Jeder kann einen zweiten dazunehmen, seine Rolle übergeben oder sie dem anderen wegnehmen.
  if(S.ga==='geben'&&v27()){
    if(!S.zfl)return back('Globaladmins')+main(T('gl-text')+loading,24);
    const g=S.zfl.filter(p=>p.role==='globaladmin'),a=S.zfl.filter(p=>p.role!=='globaladmin'),frei=g.length<2,row=(p,SUB,BTN,SURE)=>fill(T('pr-'+look(p)),{NUM:num(p.number),PIC:p.photo||'',NAME:esc(p.name)+(p.me?' (du)':''),SUB,STYLE:'color:#5A5A54',BTN,SURE:S.gsure===p.id?SURE:''});
    const o=p=>({ID:p.id,NAME:esc(p.name),VOR:esc(first(p.name))}),wahl=p=>fill(T(frei?'gl-wahl':'gb-sure'),o(p));
    return back('Globaladmins')+main(T('gl-text')+group(`Globaladmins: ${g.length} von 2`,g.map(p=>row(p,p.me?'Das bist du':'Globaladmin',p.me?'':fill(T('gl-nimm'),o(p)),p.me?'':fill(T('gl-weg'),{...o(p),DANACH:p.spv?`${esc(first(p.name))} behält als «Sportverantwortlich» die Rechte eines Admins.`:a.filter(x=>x.platz!==false).length<2?`${esc(first(p.name))} ist danach wieder Admin.`:`${esc(first(p.name))} ist danach auch kein Admin mehr, denn beide Plätze sind besetzt.`}))).join(''))
      +(a.length?group('Admins',a.map(p=>row(p,amt(p)+(p.mfa===true?'':', Zwei-Faktor fehlt noch'),p.mfa===true?fill(T(frei?'gl-los':'gb-los'),o(p)):'',p.mfa===true?wahl(p):'')).join('')):'')+(a.some(p=>p.mfa===true)?'':T('gl-ohne')),24);
  }
  // Schritt 26: an einen anderen Admin, der Zwei-Faktor eingerichtet hat. Zur Sicherheit braucht es den Code nochmals.
  if(S.ga==='geben'){
    const l=S.zfl?.filter(p=>!p.me),row=p=>{const g=p.role==='globaladmin',geht=!g&&p.mfa===true;return fill(T('pr-'+look(p)),{NUM:num(p.number),PIC:p.photo||'',NAME:esc(p.name),SUB:g?'Ist schon Globaladmin':geht?'Admin':'Admin, Zwei-Faktor fehlt noch',STYLE:'color:#5A5A54',
      BTN:geht?fill(T('gb-los'),{ID:p.id,NAME:esc(p.name)}):'',SURE:geht&&S.gsure===p.id?fill(T('gb-sure'),{NAME:esc(p.name),VOR:esc(first(p.name))}):''});};
    return back('Globaladmin übergeben','',27)+main(T('gb-text')+(l?l.length?group('Admins',l.map(row).join(''))+(l.some(p=>p.role!=='globaladmin'&&p.mfa===true)?'':T('gb-ohne')):T('gb-ohne'):loading),24);
  }
  if(S.ga==='sperren')return back(v12()?'Personen sperren und löschen':'Personen sperren','',v12()?26:30)+main(S.blocks?T('sp-find'):loading,24);
  return '';
}
function blockList(){
  const box=byId('sp-list');if(!box)return;const q=S.bq.trim().toLowerCase(),hit=S.blocks.filter(p=>!q||p.name.toLowerCase().includes(q)||String(p.number??'')===q),f=document.activeElement?.id;
  const row=p=>fill(T(p.blocked?'pr-ban':'pr-'+look(p)),{NUM:num(p.number),PIC:p.photo||'',NAME:esc(p.name),
    SUB:p.blocked?`Gesperrt seit ${DAY(p.blocked,{day:'numeric'})}. ${DAY(p.blocked,{month:'long'})}`:esc(names(p.teams||[])||'Noch kein Team'),STYLE:p.blocked?'font-weight:700;color:#C2231B':'color:#5A5A54',
    BTN:fill(T(p.blocked?'sp-frei':'sp-sperren'),{ID:p.id,NAME:esc(p.name)}),SURE:S.bsure===p.id?fill(T('sp-sure'),{NAME:esc(p.name),NEU:v23()?'Mit einem neuen Konto kommt die Person nur herein, wenn ein Admin sie freigibt.':'Kennt die Person das Vereinspasswort, änderst du es am besten auch.'})
      // ab Schritt 12: Gesperrte ganz löschen, mit Rückfrage
      :p.blocked&&v12()?fill(T(S.dsure===p.id?'sp-del':'sp-loeschen'),{ID:p.id,NAME:esc(p.name)}):''});
  const zu=hit.filter(p=>p.blocked),auf=hit.filter(p=>!p.blocked);
  box.innerHTML=(zu.length?group(`Gesperrt: ${zu.length}`,zu.map(row).join('')):'')+(auf.length?group(`Aktiv: ${auf.length}`,auf.map(row).join('')):'')||'<p style="margin:0">Niemand gefunden.</p>';
  paint();if(f)byId(f)?.focus({preventScroll:true});
  $$('#sp-list [data-sp]').forEach(b=>b.onclick=()=>{S.bsure=b.dataset.sp;blockList();byId('sp-no')?.focus();byId('sp-no')?.scrollIntoView({block:'center'});});
  if(byId('sp-no'))byId('sp-no').onclick=()=>{const id=S.bsure;S.bsure=null;blockList();byId('sp-'+id)?.focus();};
  const set=async(id,on,b)=>{b.disabled=true;const p=S.blocks.find(x=>x.id===id);try{const r=await rpc('block_person',{p_id:id,p_on:on});toast(r==='ok'?`${p.name} ist ${on?'gesperrt':'wieder freigegeben'}.`:r==='ok_ohne_admin'?`${p.name} ist wieder freigegeben, aber nicht mehr Admin: Es gibt schon 2.`:TXT[r]||r);S.bsure=S.dsure=null;await fetchBlocks();}catch(e){toast(why(e));b.disabled=false;}};
  if(byId('sp-yes'))byId('sp-yes').onclick=e=>set(S.bsure,true,e.currentTarget);
  $$('#sp-list [data-dl]').forEach(b=>b.onclick=()=>{S.dsure=b.dataset.dl;S.bsure=null;blockList();byId('sp-delno')?.focus();byId('sp-delno')?.scrollIntoView({block:'center'});});
  if(byId('sp-delno'))byId('sp-delno').onclick=()=>{const id=S.dsure;S.dsure=null;blockList();byId('dl-'+id)?.focus();};
  if(byId('sp-delyes'))byId('sp-delyes').onclick=async e=>{const b=e.currentTarget,id=S.dsure,p=S.blocks.find(x=>x.id===id);b.disabled=true;
    try{const r=await rpc('delete_person',{p_id:id});toast(r==='ok'?`${p.name} ist gelöscht.`:TXT[r]||r);if(r!=='ok'){b.disabled=false;return;}S.dsure=null;await fetchBlocks();}catch(x){toast(why(x));b.disabled=false;}};
  $$('#sp-list [data-fr]').forEach(b=>b.onclick=()=>set(b.dataset.fr,false,b));
}
async function fetchBlocks(){try{S.blocks=await rpc('block_list')||[];}catch(e){toast(why(e));S.blocks??=[];}if(S.ga==='sperren'&&S.view==='app'){if(byId('sp-list'))blockList();else draw();}load(true);}
async function fetchZf(){try{S.zfl=await rpc('admins_2fa')||[];}catch(e){toast(why(e));S.zfl??=[];}if((S.ga==='zf'||S.ga==='geben')&&S.view==='app')draw();}

export function bindGlobal(){
  $$('#app [data-ga]').forEach(b=>b.onclick=()=>{const k=b.dataset.ga;hush();if(k==='code')return codeForm();if(k==='geben'&&!v26())return toast('Dafür braucht die Datenbank noch den Text von Schritt 26.');
    S.ga=k;S.bsure=S.dsure=S.zsure=S.gsure=null;S.gcode='';S.gwas='dazu';if(k==='sperren')S.blocks=null;if(k==='zf'||k==='geben')S.zfl=null;draw(true);if(k==='sperren')fetchBlocks();if(k==='zf'||k==='geben')fetchZf();});
  if(!S.ga||!top(S.data))return;
  if($('#back'))$('#back').onclick=()=>{const k=S.ga;S.ga=null;hush();draw(true);byId('g-'+k)?.focus();};
  if(S.ga==='sperren'&&byId('bq')){byId('bq').value=S.bq;byId('bq').oninput=()=>{S.bq=byId('bq').value;S.bsure=S.dsure=null;blockList();};blockList();}
  if(S.ga==='zf'){
    $$('#app [data-za]').forEach(b=>b.onclick=()=>{S.zsure=b.dataset.za;draw();byId('za-no')?.focus();byId('za-no')?.scrollIntoView({block:'center'});});
    if(byId('za-no'))byId('za-no').onclick=()=>{const id=S.zsure;S.zsure=null;draw();byId('za-'+id)?.focus();};
    if(byId('za-yes'))byId('za-yes').onclick=async e=>{
      const b=e.currentTarget,p=S.zfl.find(x=>x.id===S.zsure);b.disabled=true;
      try{const r=await rpc('reset_2fa',{p_id:p.id});S.zsure=null;if(r!=='ok'){toast(TXT[r]||r);return fetchZf();}
        if(!p.me){toast(`Bei ${p.name} zurückgesetzt.`);return fetchZf();}
        // bei sich selbst: Ausweis neu holen, ohne Code geht es jetzt nicht mehr, also gleich neu einrichten
        await sb.auth.refreshSession();S.ga=null;await load(true);setup('admin');
      }catch(x){toast(why(x));b.disabled=false;}};
  }
  if(S.ga==='geben'){
    $$('#app [data-gb]').forEach(b=>b.onclick=()=>{S.gsure=b.dataset.gb;S.gcode='';S.gwas=b.dataset.was||'geben';draw();byId('gb-code')?.focus({preventScroll:true});byId('gb-code')?.closest('form').scrollIntoView({block:'center'});});
    if(byId('gb-no'))byId('gb-no').onclick=()=>{const id=S.gsure;S.gsure=null;draw();byId('gb-'+id)?.focus();};
    // Lädt der Admin im Hintergrund etwas nach, bleibt der angefangene Code stehen
    if(byId('gb-code')){byId('gb-code').value=S.gcode;byId('gb-code').oninput=()=>{S.gcode=byId('gb-code').value;say('');};}
    // Zweiter Globaladmin oder Nachfolger? Der Button sagt, was passiert.
    const vor=()=>first(S.zfl.find(x=>x.id===S.gsure)?.name||''),knopf=()=>{const s=byId('gb-yes')?.querySelector('span');if(s&&S.gwas!=='weg')s.textContent=S.gwas==='dazu'?`${vor()} dazunehmen`:`An ${vor()} übergeben`;};
    $$('#gb-form [name=gwas]').forEach(r=>{r.checked=r.value===S.gwas;r.onchange=()=>{S.gwas=r.value;knopf();};});knopf();
    if(byId('gb-form'))byId('gb-form').onsubmit=async e=>{
      e.preventDefault();say('');const b=byId('gb-yes'),p=S.zfl.find(x=>x.id===S.gsure),c=byId('gb-code').value.replace(/\s/g,'');
      if(!/^\d{6}$/.test(c)){byId('gb-code').focus();return say('Gib die 6 Ziffern aus deiner Authenticator-App ein.');}
      b.disabled=byId('gb-no').disabled=true;
      try{
        await verify(c);const was=S.gwas,r=await rpc({dazu:'make_global',weg:'drop_global'}[was]||'hand_over',{p_id:p.id});
        if(r==='ok'&&was==='geben'){S.ga=S.gsure=S.zfl=null;await load();return toast(`${p.name} ist jetzt Globaladmin. Du bleibst Admin.`);}
        if(r==='ok'||r==='ok_ohne_admin'){S.gsure=null;S.gcode='';await fetchZf();return toast(was==='dazu'?`${p.name} ist jetzt auch Globaladmin.`:r==='ok'?`${p.name} ist nicht mehr Globaladmin, ${p.spv?'behält aber die Rechte eines Admins':'aber noch Admin'}.`:`${p.name} ist nicht mehr Globaladmin und auch nicht mehr Admin.`);}
        say(TXT[r]||r);if(r!=='code_neu')fetchZf();
      }catch(x){say(why(x));}
      b.disabled=byId('gb-no').disabled=false;
    };
  }
  if(S.ga==='rollen'){
    $('#rcontact').checked=true;
    $('#new-role').onsubmit=async e=>{e.preventDefault();const b=$('#new-role [type=submit]'),n=$('#rname').value.trim();say('');if(n.length<2||n.length>30)return say('Gib einen Namen ein (2 bis 30 Zeichen).');b.disabled=true;
      try{const r=await rpc('save_role',{p_key:null,p_name:n,p_contact:$('#rcontact').checked});if(r==='ok'){toast(`${n} erfasst.`);await load(true);return draw();}say(r==='zu_viele'?'Mehr als 30 eigene Rollen sind nicht möglich.':r==='name'?'Gib einen Namen ein (2 bis 30 Zeichen).':TXT[r]||r);}catch(x){say(why(x));}b.disabled=false;};
    $$('#app [data-r]').forEach(b=>b.onclick=()=>roleForm(S.data.jobs.find(j=>j.key===b.dataset.r)));
  }
}
function roleForm(j){
  S.view='form';hush();root.innerHTML=T('r-edit');scrollTo(0,0);const f=$('form').elements;f.rname.value=j.name;f.rcontact.checked=j.contact;
  const done=async t=>{toast(t);await load(true);draw(true);};$('#close').onclick=()=>draw(true);
  submit(async x=>{const n=x.rname.trim();if(n.length<2)return say('Gib einen Namen ein (2 bis 30 Zeichen).');const r=await rpc('save_role',{p_key:j.key,p_name:n,p_contact:!!x.rcontact});if(r!=='ok')return say(r==='name'?'Gib einen Namen ein (2 bis 30 Zeichen).':TXT[r]||r);done('Gespeichert.');});
  const box=v=>{$('#del-t').hidden=v;$('#del-box').hidden=!v;$(v?'#del-no':'#del-t').focus();if(v)$('#del-box').scrollIntoView({block:'center'});};
  $('#del-t').onclick=()=>box(true);$('#del-no').onclick=()=>box(false);
  $('#del-1').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await rpc('remove_role',{p_key:j.key});if(r!=='ok'&&r!=='rolle_weg'){say(TXT[r]||r);b.disabled=false;return;}done(`${j.name} gelöscht.`);}catch(x){say(why(x));b.disabled=false;}};
}

// ---- Vereinspasswort ----
const WORDS=['Zebra','Blitz','Flagge','Bison','Kaktus','Gurten','Aare','Komet','Fuchs','Wolke','Pfeil','Anker','Orbit','Velo','Zopf','Sprint','Kompass','Rakete','Igel','Pinguin','Tukan','Lama','Biber','Falke','Tiger','Panda','Otter','Eule','Hirsch','Dachs','Krokus','Ahorn'];
// drei verschiedene Wörter und eine Zahl, zufällig aus dem Zufallsgenerator des Browsers
const idea=()=>{const w=[...WORDS],r=crypto.getRandomValues(new Uint32Array(4)),pick=i=>w.splice(r[i]%w.length,1)[0];return `${pick(0)}-${pick(1)}-${pick(2)}-${100+r[3]%900}`;};
export function codeForm(to){
  if(!top(S.data))return toast(TXT.kein_globaladmin);
  const from=S.page;S.view='form';hush();root.innerHTML=T('c-form');scrollTo(0,0);$('#close').onclick=()=>{S.page=to||from;draw(true);};
  $('#c-idee').onclick=()=>{byId('ccode').value=idea();byId('ccode').focus();};
  submit(async f=>{const c=f.ccode.trim();if(c.length<8)return say(TXT.kurz);const r=await rpc('set_club_code',{p_code:c});if(r!=='ok')return say(r==='gleich'?'Das ist das jetzige Vereinspasswort. Wähle ein neues.':TXT[r]||r);
    await load(true);S.view='form';root.innerHTML=T('c-done');scrollTo(0,0);byId('c-neu').textContent=c;
    $('#c-copy').onclick=async()=>{try{await navigator.clipboard.writeText(c);toast('Kopiert.');}catch(x){const r=document.createRange();r.selectNodeContents(byId('c-neu'));getSelection().removeAllRanges();getSelection().addRange(r);toast('Markiert. Jetzt kopieren.');}};
    $('#c-ok').onclick=()=>{S.page=to||from;draw(true);};$('#c-ok').focus();});
}
