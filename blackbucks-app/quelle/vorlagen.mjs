// Alle Bausteine der App als HTML mit Platzhaltern %%SO%%. Aussehen und Masse kommen aus design/ui.mjs, wie in der Vorschau.
import * as U from './design/ui.mjs';
import {C,H,ic,arc} from './design/lib.mjs';
U.E.img=n=>'../blackbucks/bilder/'+n;
const RB=U.RB,INSET='env(safe-area-inset-top)';
const id=(h,i,name,x='')=>h.replace(/<label for="[^"]*"/,`<label for="${i}"`).replace(/<input id="[^"]*"/,`<input id="${i}" name="${name}" ${x}`);
const field=(l,i,type,x='',o={})=>id(U.input(l,'',{type,...o}),i,i,x);
const err='<p id="msg" role="alert" hidden style="margin:0;border-radius:12px;padding:12px 14px;font-size:15px;font-weight:650;line-height:1.4"></p>';
const submit=l=>U.btn(l,{kind:'black'}).replace('type="button"','type="submit"');
const link=(i,l,ex='')=>U.textBtn(l,{h:` id="${i}"`,ex});
const note=(i,x='')=>`<p id="${i}" role="status" style="margin:0;font-size:14.5px;line-height:1.45;color:${C.mute};${x}"></p>`;
const RED=`border-radius:14px;background:${C.redBg};padding:14px`;
const h3=s=>`<h3 style="margin:0;${H(17)}">${s}</h3>`;
const text=(l,i,rows,x='',o={})=>U.area(l,'',rows,o).replace(/<label for="[^"]*"/,`<label for="${i}"`).replace(/<textarea id="[^"]*"/,`<textarea id="${i}" name="${i}" ${x}`);
const switchF=(l,i,sub='')=>`<label class="sw"><span>${l}${sub?`<small>${sub}</small>`:''}</span><input type="checkbox" role="switch" id="${i}" name="${i}"><i></i></label>`;
// Über einer Nummer oder einem Bild liegt das Foto mit dieser Kennung, sobald es geladen ist (teile/fotos.js)
const foto=h=>h.replace(/^<(\w+) /,'<$1 data-foto="%%PIC%%" ');
const two=(a,b,cols='repeat(2,minmax(0,1fr))')=>`<div style="display:grid;grid-template-columns:${cols};gap:12px">${a}${b}</div>`,DT='minmax(0,1.5fr) minmax(0,1fr)';
// aus einem Knopf der Vorschau wird ein richtiger Link nach draussen
const aus=(h,href)=>{const r=h.replace('<button type="button"',`<a href="${href}" target="_blank" rel="noopener"`).replace('style="','style="text-decoration:none;').replace('</button>','</a>');if(!r.startsWith('<a '))throw new Error('link');return r;};
const must=(h,a,b)=>{if(h.split(a).length!==2)throw new Error('Vorlage: '+a.slice(0,60));return h.replace(a,()=>b);};
export default VERSION=>{
const tpl={};

// ---- Anmelden -------------------------------------------------------------------
const page=(title,p,body,foot='')=>`<header style="position:relative;overflow:hidden;background:#000;color:#fff;border-radius:0 0 22px 22px;padding:calc(${INSET} + 34px) 20px 26px">${U.wordmark(210)}<h1 style="margin:26px 0 0;${H(30)}">${title}</h1>${p?`<p style="margin:8px 0 0;font-size:15.5px;line-height:1.45;color:#D4D4CE">${p}</p>`:''}</header><main style="padding:24px 20px 40px;display:flex;flex-direction:column;gap:20px">${body}${foot}</main>`;
const f=b=>`<form novalidate style="display:flex;flex-direction:column;gap:18px">${err}${b}</form>`;
const mail=id(U.input('E-Mail','',{type:'email',auto:'email'}),'email','email','required autocapitalize="none"');
const pw=a=>id(U.input('Passwort','',{type:'password',auto:a,hint:a==='new-password'?'Mindestens 8 Zeichen. Nimm eines, das du sonst nirgends brauchst.':''}),'pw','pw','required');
Object.assign(tpl,{
 't-setup':page('Noch nicht verbunden','Die App ist da, aber die Datenbank fehlt noch.','<p style="margin:0;font-size:16px;line-height:1.5">Sobald das Supabase-Projekt eingerichtet ist, kannst du dich hier anmelden.</p>'),
 't-login':page('Anmelden','',f(mail+pw('current-password')+submit('Anmelden')),link('to-signup','Noch kein Konto? Konto erstellen')),
 't-signup':page('Konto erstellen','',f(mail+pw('new-password')+submit('Konto erstellen')),link('to-login','Schon ein Konto? Anmelden')),
 't-join':page('Vereinspasswort','Du bekommst es persönlich vom Globaladmin.',f(id(U.input('Vereinspasswort','',{auto:'off'}),'code','code','required autocapitalize="none" autocorrect="off" spellcheck="false"')+id(U.input('Dein Name','',{auto:'name'}),'name','name','required maxlength="40"')+id(U.input('Trikotnummer','',{hint:'Wenn du noch keine hast, lass das Feld leer.'}),'number','number','inputmode="numeric" maxlength="2"')+'%%TEAM%%'+submit('Beitreten')),link('out','Abmelden')),
 't-err':page('Das hat nicht geklappt','',err+U.btn('Nochmals versuchen',{h:' id="again"'}),link('out','Abmelden')),
});

// ---- Reiter unten ----------------------------------------------------------------
const TABS={start:['Start','house'],training:['Training','calendar-check-2'],kalender:['Kalender','calendar-days'],ordner:['Ordner','folder-open'],info:['Info','info'],kontakt:['Kontakt','contact-round'],admin:['Admin','shield']};
for(const k in TABS)tpl['n-'+k]=`<button type="button" id="n-${k}" data-go="${k}">${ic(TABS[k][1],25)}<span>${TABS[k][0]}</span></button>`;

// ---- Kopf der Seiten: Gold für Mitglieder, Schwarz für Coaches und Admins -----------
for(const [k,dark] of [['m',false],['k',true]]){
 const col=`background:${dark?C.k:C.g};color:${dark?'#fff':'#000'}`;
 tpl['head-'+k]=`<header style="position:relative;overflow:hidden;${U.HEADR}${col};padding:calc(${INSET} + 30px) 16px 20px">${U.tone(dark)}<div style="position:relative"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:50px"><h1 style="margin:0;min-width:0;${H(36)}">%%TITLE%%</h1>%%ACTION%%</div><p class="sub">%%SUB%%</p></div></header>`;
 tpl['back-'+k]=`<header style="position:relative;overflow:hidden;${U.HEADR}${col};padding:calc(${INSET} + 18px) 16px 20px">${U.tone(dark)}<div style="position:relative;display:flex;flex-direction:column;gap:6px"><div style="margin-left:-12px"><button type="button" id="back" aria-label="Zurück" style="${RB}width:48px;height:44px;display:flex;align-items:center;justify-content:center">${ic('arrow-left',27,'currentColor',2.75)}</button></div><h1 style="margin:0;min-width:0;${H(34).replace('font-size:34px','font-size:%%SIZE%%px')}">%%TITLE%%</h1><p class="sub">%%SUB%%</p></div></header>`;
 // Startseite mit Tacho. Die drei Bögen rechnet die App aus.
 const cx=195,cy=296,r=94,a0=-135,av=-20,TEXT='@@';let g=U.gauge({pct:(av-a0)/270*100,a:TEXT,b:TEXT,team:TEXT,dark});
 [[r,'A'],[r+1,'B'],[r+7,'C']].forEach(([q,n])=>{const d=arc(cx,cy,q,a0,av);if(!g.includes(d))throw new Error('Tacho '+n);g=g.replaceAll(d,`%%${n}%%`);});
 const cut=g.indexOf('</svg>')+6;if(cut<9)throw new Error('Tacho');
 g=g.slice(0,cut).replace(/^<img [^>]*>/,'').replace(/aria-label="[^"]*"/,'aria-label="%%LABEL%%"')+`<div style="position:absolute;left:0;right:0;top:${cy-42}px;text-align:center"><div style="${H(56)}">%%PCT%%</div><div style="font-size:14.5px;font-weight:650;line-height:1.2;margin:4px auto 0;max-width:136px">%%COUNT%%</div></div><div style="position:absolute;left:50%;width:108px;margin-left:-54px;top:${cy+64}px;text-align:center;font-size:15px;font-weight:800;line-height:1.1">%%TEAM%%</div>`;
 tpl['hero-'+k]=`<header style="position:relative;overflow:hidden;${U.HEADR}${col};height:calc(${INSET} + 308px)"><div style="position:absolute;left:50%;margin-left:-195px;width:390px;top:calc(${INSET} - 120px);height:392px">${g}</div><div style="position:absolute;left:16px;right:16px;top:calc(${INSET} + 22px);display:flex;justify-content:space-between;align-items:flex-start;gap:12px"><div style="min-width:0"><h1 style="margin:0;padding-top:${dark?4:11}px;overflow-wrap:anywhere;${H(24)}">Hey %%NAME%%</h1>${dark?`<p style="margin:3px 0 0;font-size:14.5px;font-weight:700;color:${C.g}">%%ROLE%%</p>`:''}</div><button type="button" id="me" aria-label="Mein Profil" style="${RB}">${foto(U.sq('%%NUM%%',dark?'verein':'black',50,21))}</button></div></header>`;
}
tpl['main']='<main style="padding:24px 16px 32px;display:flex;flex-direction:column;gap:%%GAP%%px">%%BODY%%</main>';
tpl['group']=`<section style="display:flex;flex-direction:column;gap:10px">${U.h2('%%TITLE%%','margin-bottom:2px;')}%%ITEMS%%</section>`;
for(const [k,i,a,b] of [['kalender','calendar-days','Noch keine Events','%%TEXT%%'],['info','info','Noch keine Infos','Hier steht bald alles Wichtige vom Verein und vom Verband.'],['ordner','folder-open','Noch keine Übungen','Hier kommt bald euer Trainingsordner mit allen Übungen.']])
 tpl['soon-'+k]=`<section style="${U.card()}padding:34px 24px 36px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px"><span style="width:76px;height:76px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:${C.k};margin-bottom:8px">${ic(i,38,C.g,2.1)}</span><h2 style="margin:0;${H(20)}">${a}</h2><p style="margin:0;font-size:15.5px;line-height:1.5;color:${C.mute};max-width:270px">${b}</p></section>`;

// ---- Trainings als Karten ----------------------------------------------------------
const LOOKS=['black','white','verein'],vb=(v,lock)=>U.voteBox(v===2?null:v,lock,` id="v%%ID%%-1" data-id="%%ID%%" data-v="1"`,` id="v%%ID%%-0" data-id="%%ID%%" data-v="0"`);
const tile=team=>U.tile({top:'%%DOW%%',num:'%%DAY%%',bot:'%%MON%%',team});
for(const k of LOOKS){tpl['tile-'+k]=tile(k);tpl['sq-'+k]=foto(U.sq('%%NUM%%',k,52,20));tpl['sq68-'+k]=foto(U.sq('%%NUM%%',k,68,29));
 const t=U.tile({num:'%%NUM%%',team:k,w:68,size:34});tpl['person-'+k]=must(must(U.person({name:'%%NAME%%',role:'%%ROLE%%',num:'%%NUM%%',team:k,wa:false}),t,'%%WA%%'+foto(t)),'%%ROLE%%</span>','%%ROLE%%</span>%%TEL%%');}
tpl['p-wa']=aus(U.person({name:'%%NAME%%',role:'',num:'1'}).match(/<button type="button" aria-label="WhatsApp[\s\S]*?<\/button>/)[0],'https://wa.me/%%WA%%');
tpl['p-tel']=`<a href="tel:%%TEL%%" style="align-self:flex-start;margin:-5px 0;padding:5px 0;font-size:15px;color:${C.mute};text-decoration:none">%%SHOW%%</a>`;
tpl['p-ohne']=U.textBtn('Handynummer eintragen',{h:' data-profil="1"',ex:'align-self:flex-start;min-height:36px;margin-bottom:-6px;font-size:14.5px;'});
// nach dem Anmeldeschluss: dem Coach schreiben. Bei mehreren Coaches kommt zuerst eine Auswahl.
const LATE=U.waBtn('Doch anders? Schreib dem Coach');
tpl['late-a']=U.inset(aus(LATE,'https://wa.me/%%WA%%?text=%%TEXT%%'));tpl['late-b']=U.inset(LATE.replace('<button ','<button data-late="%%KEY%%" data-what="%%WHAT%%" '));
for(const st of ['open','on','wait','off'])for(const v of st==='off'?[2,'x']:[1,0,2,'x']){const lock=st!=='open';
 tpl[`c-${st}-${v}`]=U.training({dow:'%%DOW%%',day:'%%DAY%%',mon:'%%MON%%',name:'%%TEAM%%',place:'%%PLACE%%',time:'%%TIME%%',st,v:v===2||v==='x'?null:v,lock,hint:lock?'':'%%HINT%%',x:{vote:v==='x'?'':vb(v,lock),foot:'%%FOOT%%'}}).replace(tile('black'),'%%TILE%%');if(!tpl[`c-${st}-${v}`].includes('%%TILE%%'))throw new Error('tile');}
const who=` id="w%%ID%%" data-who="%%ID%%" aria-expanded="%%EXP%%"`,act=(k,i)=>` id="${i}%%ID%%" data-act="${k}" data-id="%%ID%%"`;
Object.assign(tpl,{
 'f-who':U.inset(`<button type="button"${who} style="${RB}${U.BOX}box-sizing:border-box;width:100%;min-height:48px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;background:#fff;font-size:15.5px;font-weight:750"><span>%%N%% dabei</span><span style="text-decoration:underline;text-underline-offset:4px">Wer kommt?</span></button>%%WHO%%`),
 // Coach: 12:00 ist vorbei, und weniger als 10 kommen
 'f-ask':U.inset(`<div style="${U.BOX}background:${C.g};padding:8px 14px 14px;display:flex;flex-direction:column;gap:10px"><button type="button"${who} style="${RB}width:100%;min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:10px"><span style="${H(19)}">%%N%% dabei</span><span style="font-size:15px;font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px">Wer kommt?</span></button>${U.tube('%%PCT%%',20)}<p style="margin:0;font-size:15px;line-height:1.45">%%MISS%% Ohne deine Antwort bis 18:00 findet das Training statt.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(146px,1fr));gap:8px">${U.btn('Findet statt',{kind:'green',icon:'check',h:act('zugesagt','y'),ex:'padding:10px 8px;font-size:16px;'})}${U.btn('Absagen',{kind:'red',icon:'x',h:act('fragen','n'),ex:'padding:10px 8px;font-size:16px;'})}</div></div>%%WHO%%`),
 'f-sure':U.inset(`<div role="group" aria-labelledby="q%%ID%%" style="${U.BOX}background:${C.redBg};padding:14px"><p id="q%%ID%%" style="margin:0 0 4px;font-size:16px;font-weight:800">Training vom %%DATE%% absagen?</p><p style="margin:0 0 12px;font-size:15px;line-height:1.45">Das Team sieht die Absage in der App. Eine Meldung aufs Handy gibt es noch nicht.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(122px,1fr));gap:8px">${U.btn('Ja, absagen',{kind:'red',h:act('abgesagt','j'),ex:'padding:10px 8px;font-size:16px;'})}${U.btn('Abbrechen',{kind:'white',h:act('zurueck','z'),ex:'padding:10px 8px;font-size:16px;'})}</div></div>`),
 'f-row':`<div style="display:flex;flex-wrap:wrap;gap:0 24px;padding:0 8px 4px 14px">%%ACTS%%</div>`,
 'a-edit':U.textBtn('Ändern',{h:act('aendern','e')}),
 'a-cancel':U.textBtn('Training absagen',{h:act('fragen','n'),ex:`color:${C.red};`}),
 'a-undo':U.textBtn('Absage zurücknehmen',{h:act('','u')}),
 'f-plus':U.ibtn('plus','Training erstellen',{h:' id="plus"',bg:C.g,fg:'#000'}),
 'f-more':U.btn('Mehr anzeigen',{kind:'line',h:' id="more"'}),
});

// ---- Formulare: weisse Seite mit X, der Knopf bleibt unten sichtbar ---------------------
const shell=(title,sub,body,cta,extra='')=>`<form novalidate class="form"><header style="padding:calc(${INSET} + 18px) 20px 4px"><div style="margin-left:-12px"><button type="button" id="close" aria-label="Schliessen" style="${RB}width:48px;height:44px;display:flex;align-items:center;justify-content:center">${ic('x',28,'currentColor',2.75)}</button></div><h1 style="margin:6px 0 0;${H(29)}">${title}</h1>${sub}</header><main style="flex:1;padding:20px 20px 24px;display:flex;flex-direction:column;gap:20px">${body}</main><footer class="cta">${err}${submit(cta)}${extra}</footer></form>`;
// Foto wählen: erscheint, sobald ein Bild gewählt ist. Verschieben mit dem Finger, grösser mit dem Regler oder zwei Fingern.
const cropBox=(w,h)=>`<input type="file" id="file" accept="image/*" hidden><div id="crop" class="crop" hidden><canvas id="cut" width="${w}" height="${h}" tabindex="0" role="img" aria-label="Ausschnitt, verschiebbar mit dem Finger oder den Pfeiltasten"></canvas><p>Verschieb das Foto mit dem Finger, bis es passt.</p><label for="zoom">Grösse</label><input type="range" id="zoom" min="1" max="3" step="0.01" value="1"></div>`;
tpl['t-edit']=shell('%%TITLE%%','%%SUB%%',`%%TEAM%%
<div style="display:flex;flex-direction:column;gap:6px">${field('Datum','day','date','required')}${note('h-day')}${note('h-moved',`${RED};margin-top:4px;color:#000;`)}</div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">${field('Von','from','time','required')}${field('Bis','to','time','required')}</div>
${field('Ort','place','text','required maxlength="80" autocomplete="off" enterkeyhint="done"',{right:'map-pin'})}%%REPEAT%%${note('h-close')}%%DELETE%%`,'%%CTA%%');
Object.assign(tpl,{
 'e-sub':`<p style="margin:8px 0 0;font-size:15.5px;line-height:1.45;color:${C.mute}">Du änderst nur dieses eine Training, nicht die ganze Serie.</p>`,
 'e-lock':`<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:14.5px;font-weight:700">Team</span><div style="${U.BOX}box-sizing:border-box;min-height:52px;padding:12px 14px;background:${C.block};display:flex;align-items:center;justify-content:space-between;font-size:16.5px;font-weight:600"><span>%%NAME%%</span>${ic('lock',22)}</div></div>`,
 'e-rep':`<div style="display:flex;flex-direction:column;gap:10px"><label class="sw"><span>Jede Woche wiederholen</span><input type="checkbox" role="switch" id="rep" name="rep"><i></i></label><div id="rep-box" hidden style="display:flex;flex-direction:column;gap:6px">${field('Wiederholen bis','last','date')}${note('h-last')}</div></div>`,
 'e-del':`<section style="border-top:3px solid ${C.block};padding-top:10px">${link('del-t','Training löschen',`color:${C.red};`)}<div id="del-box" hidden style="${RED}"><p style="margin:0 0 4px;font-size:16px;font-weight:800">Training löschen?</p><p style="margin:0 0 12px;font-size:15px;line-height:1.45">Es verschwindet mit allen Antworten. Fällt es nur aus, sag es besser ab. Dann sieht es das Team.</p><div style="display:flex;flex-direction:column;gap:8px">${U.btn('%%ONE%%',{kind:'red',h:' id="del-1"'})}%%ALL%%${U.btn('Abbrechen',{kind:'white',h:' id="del-no"'})}</div></div></section>`,
 'e-all':U.btn('%%ALLTXT%%',{kind:'red',h:' id="del-n"'}),
 't-profil':shell('Profil bearbeiten','',`<div id="foto-teil" style="display:flex;flex-direction:column;gap:14px"><div style="display:flex;gap:16px;align-items:stretch"><span id="tile" style="display:flex">${foto(U.sq('%%NUM%%','black',116,54))}</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:8px"><p id="foto-text" style="margin:0;font-size:15px;line-height:1.45;color:${C.mute}"></p>${U.btn('Foto wählen',{kind:'line',icon:'camera',h:' id="own"',ex:'min-height:50px;padding:8px 10px;font-size:15.5px;'})}</div></div>${cropBox(320,320)}<div id="foto-weg" hidden style="margin:-8px 0 -10px">${link('no-foto','Foto entfernen')}</div></div>
${two(field('Vorname','pfirst','text','required maxlength="38"',{auto:'given-name'}),field('Nachname','plast','text','maxlength="38"',{auto:'family-name'}))}
${two(field('Trikotnummer','pnumber','text','inputmode="numeric" maxlength="2"',{auto:'off'}),`<div id="tel-teil">${field('Handynummer','pphone','tel','maxlength="24"',{auto:'tel'})}</div>`)}
<div id="show-teil">${switchF('Handynummer anzeigen','pshow','%%SHOW%%')}</div><p id="alt" hidden style="margin:0;border-radius:14px;background:${C.block};padding:14px;font-size:15px;line-height:1.45">Für Foto und Handynummer braucht die Datenbank noch den Text von Schritt 6.</p>`,'Speichern',
 `<div id="del-teil" style="display:flex;justify-content:center;margin:-4px 0 -6px">${link('del','Konto löschen',`color:${C.red};`)}</div><div id="sure" hidden style="${RED}"><p style="margin:0 0 12px;font-size:15.5px;line-height:1.45">Dein Konto, dein Name und alle deine Antworten werden gelöscht. Das lässt sich nicht rückgängig machen.</p><div style="display:flex;flex-direction:column;gap:8px">${U.btn('Endgültig löschen',{kind:'red',h:' id="yes-del"'})}${U.btn('Abbrechen',{kind:'white',h:' id="no-del"'})}</div></div>`),
});

// ---- Kontakt ---------------------------------------------------------------------
tpl['k-me']=`<article style="${U.card(C.k)}color:#fff;display:flex;gap:8px;min-height:100px;padding:8px"><div style="flex:1;min-width:0;padding:5px 0 3px 10px;display:flex;flex-direction:column;justify-content:center;gap:2px"><h2 style="margin:0;overflow-wrap:anywhere;${H(19)}">%%NAME%%</h2><span style="font-size:15px;line-height:1.3;color:#D4D4CE">%%INFO%%</span>%%EDIT%%</div>${foto(`<div style="flex:none;width:92px;${U.BOX}display:flex;align-items:center;justify-content:center;background:${C.g};color:#000;${H(44)}">%%NUM%%</div>`)}</article>`;
tpl['k-edit']=link('profil','Profil bearbeiten',`color:${C.g};`);
tpl['k-konto']=`<section style="display:flex;flex-direction:column;align-items:flex-start;gap:2px">${U.h2('Dein Konto')}${link('out','Abmelden')}<p style="margin:12px 0 0;font-size:13.5px;color:${C.mute}">Version ${VERSION}</p></section>`;

// ---- Admin: wie in der Vorschau ------------------------------------------------------
for(const on of [1,0]){
 tpl['bar-'+on]=`<button type="button" id="b-%%KEY%%" data-b="%%KEY%%" aria-expanded="${!!on}" style="${RB}width:100%;min-height:66px;border-radius:18px;display:flex;align-items:center;gap:12px;padding:0 14px 0 18px;background:${on?C.k:C.block};color:${on?'#fff':'#000'}"><span style="flex:1;${H(20)}">%%TITLE%%</span><span id="n-%%KEY%%-count" style="${H(20)}${on?`color:${C.g};`:''}">%%N%%</span>${ic(on?'chevron-up':'chevron-down',24)}</button>`;
 tpl['x-'+on]=U.check('%%LABEL%%',!!on,{h:' id="x-%%KEY%%" data-x="%%KEY%%" aria-disabled="%%LOCK%%"'});
}
tpl['sq-none']=`<span style="flex:none;width:52px;height:52px;${U.BOX}display:flex;align-items:center;justify-content:center;background:${C.red};color:#fff;${H(22)}">?</span>`;
tpl['sq68-none']=tpl['sq-none'].replace('width:52px;height:52px','width:68px;height:68px').replace('font-size:22px','font-size:29px');
Object.assign(tpl,{
 'a-people':`<div style="display:flex;flex-direction:column;gap:8px;padding:4px 0 6px"><div id="find">${U.searchBox('q')}</div><div id="list" style="display:flex;flex-direction:column;gap:8px"></div></div>`,
 'a-all':`<div style="display:flex;justify-content:center">${link('all','Alle %%N%% anzeigen')}</div>`,
 'p-row':`<article style="${U.card()}"><button type="button" id="p-%%ID%%" data-p="%%ID%%" aria-expanded="false" style="${RB}width:100%;display:flex;align-items:center;gap:12px;padding:6px 0 6px 6px">%%SQ%%<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:1px"><span style="font-size:16px;font-weight:800;overflow-wrap:anywhere">%%NAME%%</span><span style="font-size:14px;line-height:1.3;color:${C.mute}">%%INFO%%</span></span><span style="flex:none;width:42px;display:flex;align-items:center;justify-content:center">${ic('chevron-down',22)}</span></button></article>`,
 'p-none':`<span style="font-weight:700;color:${C.red}">Noch kein Team</span>`,'p-dirty':`<span style="font-weight:700;color:${C.red}">Nicht gespeichert</span>`,
 'p-open':`<article style="position:relative;border-radius:18px;background:${C.block}"><button type="button" id="p-%%ID%%" data-p="%%ID%%" aria-expanded="true" style="${RB}box-sizing:border-box;width:100%;display:flex;align-items:center;gap:14px;padding:8px 0 0 8px">%%SQ%%<span style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px"><span style="overflow-wrap:anywhere;${H(19)}">%%NAME%%</span><span style="font-size:14.5px;color:${C.mute};overflow-wrap:anywhere">%%MAIL%%</span></span><span style="flex:none;width:42px;display:flex;align-items:center;justify-content:center">${ic('chevron-up',24)}</span></button><div style="padding:18px 16px 12px;display:flex;flex-direction:column;gap:20px"><section style="display:flex;flex-direction:column;gap:4px">${h3('Team')}<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px">%%TEAMS%%</div></section><section style="display:flex;flex-direction:column;gap:4px">${h3('Rollen')}%%ROLES%%</section><p style="margin:-8px 0 4px;font-size:14px;line-height:1.45;color:${C.mute}">Mit einer Rolle steht die Person bei den Kontakten. Nur der Globaladmin nicht.</p></div>%%SAVE%%</article>`,
 'p-save':`<div class="save">${U.btn('Speichern',{kind:'gold',h:' id="save"'})}${link('undo','Verwerfen','justify-content:center;color:#fff;')}</div>`,
 'a-teams':`<div style="display:flex;flex-direction:column;gap:8px;padding:4px 0 6px">%%ROWS%%<form id="new-team" novalidate style="border-radius:18px;box-shadow:inset 0 0 0 2px #000;padding:16px;display:flex;flex-direction:column;gap:12px;margin-top:4px">${h3('Neues Team')}${field('Name','tname','text','maxlength="30" autocomplete="off"')}${err}${U.btn('Team erstellen',{icon:'plus'}).replace('type="button"','type="submit"')}</form><p style="margin:4px 2px 0;font-size:14.5px;line-height:1.45;color:${C.mute}">Neue Teams stehen danach bei jedem Mitglied zur Auswahl.</p></div>`,
 'tm-sure':`<div style="${RED}"><p style="margin:0 0 4px;font-size:16px;font-weight:800">%%NAME%% löschen?</p><p style="margin:0 0 12px;font-size:15px;line-height:1.45">%%TEXT%%</p><div style="display:flex;flex-direction:column;gap:8px">${U.btn('Endgültig löschen',{kind:'red',h:' id="team-yes"'})}${U.btn('Abbrechen',{kind:'white',h:' id="team-no"'})}</div></div>`,
 'a-old':`<section style="${U.card()}padding:18px"><p style="margin:0;font-size:15.5px;line-height:1.5">Für diesen Bereich braucht die Datenbank noch den Text von Schritt 6.</p></section>`,
});
for(const k of LOOKS){const bg={black:'#000',white:'#fff',verein:C.g}[k],fg=k==='black'?'#fff':'#000';
 tpl['tm-'+k]=`<div style="${U.card()}display:flex;align-items:stretch;gap:12px;min-height:56px;padding:8px"><span style="flex:none;width:56px;${U.BOX}display:flex;align-items:center;justify-content:center;box-sizing:border-box;background:${bg};${k==='white'?'box-shadow:inset 0 0 0 2.5px #000;':''}color:${fg}">${ic('users',25)}</span><span style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px"><span style="overflow-wrap:anywhere;${H(17.5)}">%%NAME%%</span><span style="font-size:14.5px;color:${C.mute}">%%COUNT%%</span></span><button type="button" id="rm-%%KEY%%" data-rm="%%KEY%%" aria-label="%%NAME%% löschen" style="${RB}${U.BOX}flex:none;width:56px;background:#fff;color:${C.red};display:flex;align-items:center;justify-content:center">${ic('trash-2',23)}</button></div>`;}

// ---- Kalender: Events ------------------------------------------------------------------
const KIND=['gameday','weekend','hv','event','ref'],art=k=>k==='event'?'std':k;
for(const k of KIND)tpl['pic-'+k]=foto(U.pic(art(k),68).replace('width:68px','width:%%W%%px').replace('min-height:68px','min-height:%%W%%px').replace('left:8.16px','left:12%').replace('width:51.68px','width:76%'));
if(!tpl['pic-event'].includes('left:12%')||!tpl['pic-event'].includes('width:76%'))throw new Error('Bild');
const egg=(v,lock)=>U.voteBox(v===2?null:v,lock,` id="g%%ID%%-1" data-g="1" data-id="%%ID%%"`,` id="g%%ID%%-0" data-g="0" data-id="%%ID%%"`);
for(const v of [0,1,2])for(const l of [0,1]){tpl[`g-${v}-${l}`]=egg(v,!!l);tpl[`gb-${v}-${l}`]=egg(v,!!l).replaceAll('rgba(0,0,0,.07)','rgba(255,255,255,.16)');}
for(const v of [0,1]){
 let h=U.event({k:'gameday',title:'%%TITLE%%',place:'%%PLACE%%',time:'%%TIME%%',h:' id="e%%ID%%" data-ev="%%ID%%"',...(v?{v:1}:{}),x:{sc:'%%COL%%',vote:'%%VOTE%%',hint:'%%HINT%%',chev:'%%CHEV%%',exp:'%%EXP%%',body:'%%BODY%%'}});
 h=must(h,U.pic('gameday',68),'%%PIC%%');tpl['ev-'+v]=must(h,`<span style="font-size:15px;color:${C.mute}">%%PLACE%%`,`%%TEAM%%<span style="font-size:15px;color:${C.mute}">%%PLACE%%`);}
const ea=(k,i)=>` id="${i}%%ID%%" data-eact="${k}" data-id="%%ID%%"`,num=(n,l,c)=>`<div style="${U.BOX}background:#fff;padding:9px 4px 10px;display:flex;flex-direction:column;align-items:center;gap:1px;text-align:center"><span style="${H(25)}color:${c}">${n}</span><span style="font-size:13.5px;font-weight:650;line-height:1.2">${l}</span></div>`;
Object.assign(tpl,{
 'ev-up':ic('chevron-up',20,'currentColor',2.75),'ev-down':ic('chevron-down',20,'currentColor',2.75),
 'ev-team':'<span style="font-size:15px;font-weight:650">%%NAME%%</span>','ev-hint':U.small('%%TEXT%%','color:%%FG%%'),
 'ev-open':`<div class="ev-b" style="margin:4px 16px 0 14px;padding:12px 0 14px;border-top:2px solid ${C.line};font-size:15.5px;line-height:1.5">%%TEXT%%%%NUMS%%%%ACTS%%</div>`,
 'ev-nums':`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">${num('%%YES%%','dabei',C.green)}${num('%%NO%%','nicht dabei',C.red)}${num('%%WAIT%%','offen',C.k)}</div>${U.btn('Wer kommt?',{h:' id="wer%%ID%%" data-wer="%%ID%%"',ex:'min-height:50px;margin-top:8px;font-size:16px;'})}`,
 'ev-row':'<div style="display:flex;flex-wrap:wrap;gap:0 24px;margin-bottom:-8px">%%ACTS%%</div>',
 'ev-edit':U.textBtn('Ändern',{h:ea('aendern','ea')}),'ev-undo':U.textBtn('Absage zurücknehmen',{h:ea('','eu')}),'ev-cancel':U.textBtn('Event absagen',{h:ea('fragen','en'),ex:`color:${C.red};`}),
 'ev-sure':`<div role="group" aria-labelledby="eq%%ID%%" style="${U.BOX}background:${C.redBg};padding:14px"><p id="eq%%ID%%" style="margin:0 0 4px;font-size:16px;font-weight:800;line-height:1.35">%%TITLE%% absagen?</p><p style="margin:0 0 12px;font-size:15px;line-height:1.45">Das Event bleibt sichtbar und steht als abgesagt da. Eine Meldung aufs Handy gibt es noch nicht.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(122px,1fr));gap:8px">${U.btn('Ja, absagen',{kind:'red',h:ea('absagen','ej'),ex:'padding:10px 8px;font-size:16px;'})}${U.btn('Abbrechen',{kind:'white',h:ea('zurueck','ez'),ex:'padding:10px 8px;font-size:16px;'})}</div></div>`,
 // Gameday gross auf der Startseite, wenn er vor dem nächsten Training kommt
 'ev-big':`<article style="${U.card(C.k)}color:#fff">${U.stripe('%%COL%%')}<div style="display:flex;gap:10px;min-height:150px;padding:10px 10px 10px 16px"><button type="button" id="big" data-big="%%ID%%" style="${RB}flex:1;min-width:0;display:flex;gap:14px">%%PIC%%<span style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:3px"><span style="margin-bottom:3px;overflow-wrap:anywhere;${H(21)}">%%TITLE%%</span>%%TEAM%%<span style="font-size:15px">%%PLACE%%</span><span style="font-size:15px;font-weight:800">%%TIME%%</span>%%HINT%%</span></button>%%VOTE%%</div>%%BODY%%</article>`,
 'k-seg':`<div class="seg" role="group" aria-label="Ansicht"><button type="button" id="seg-events" data-cal="events" aria-pressed="%%E%%">Events</button><button type="button" id="seg-kurse" data-cal="kurse" aria-pressed="%%K%%">Kurse</button></div>`,
 'k-plus':U.ibtn('plus','Neu erstellen',{h:' id="plus"',bg:C.g,fg:'#000'}),
 'k-alt':`<section style="${U.card()}padding:18px"><p style="margin:0;font-size:15.5px;line-height:1.5">Für den Kalender braucht die Datenbank noch den Text von Schritt 6.</p></section>`,
 'sheet':`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><span aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:6px;background:${C.g}"></span><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-left:4px"><h2 id="sheet-t" style="margin:0;${H(22)}">%%TITLE%%</h2><button type="button" data-close="1" aria-label="Schliessen" style="${RB}flex:none;width:46px;height:46px;display:flex;align-items:center;justify-content:center">${ic('x',26,'#000',2.75)}</button></div><div style="display:flex;flex-direction:column;gap:10px">%%BODY%%</div></div>`,
 'late-row':`<a href="https://wa.me/%%WA%%?text=%%TEXT%%" target="_blank" rel="noopener" data-close="1" style="${U.card()}display:flex;align-items:center;gap:12px;min-height:68px;padding:8px 16px 8px 8px;color:inherit;text-decoration:none">%%SQ%%<span style="flex:1;min-width:0;${H(17.5)}">%%NAME%%</span>${ic('message-circle',24)}</a>`,
});
for(const [k,i,a,b] of [['training','calendar-check-2','Training','Datum, Zeit und Ort'],['event','star','Event','%%SUB%%'],['kurs','graduation-cap','Refkurs','Mit Link zur Anmeldung']])tpl['neu-'+k]=U.row({panel:U.iconPanel(i),title:a,sub:b,h:` data-neu="${k}"`,min:80});

// ---- Kalender: Kurse ---------------------------------------------------------------------
const bigPick=(k,a,b,h)=>`<button type="button"${h} style="${RB}${U.card()}box-sizing:border-box;width:100%;display:flex;gap:14px;min-height:150px;padding:10px 2px 10px 10px">${U.pic(k,120)}<span style="flex:1;min-width:0;padding:6px 0;display:flex;flex-direction:column;justify-content:center;gap:6px"><span style="${H(23)}">${a}</span><span style="font-size:15px;line-height:1.45;color:${C.mute}">${b}</span></span><span style="flex:none;width:36px;display:flex;align-items:center">${ic('chevron-right',24)}</span></button>`;
const P='font-size:15.5px;line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;';
let kurs=U.event({k:'ref',title:'%%TITLE%%',place:'%%PLACE%%',time:'%%TIME%%',right:'external-link'});
kurs=must(kurs,'<div style="display:flex;gap:8px;padding:8px 8px 8px 14px"><button type="button"','<a href="%%LINK%%" target="_blank" rel="noopener" style="display:flex;gap:8px;padding:8px 8px 8px 14px;color:inherit;text-decoration:none"><span');kurs=must(kurs,'</button>','</span>');kurs=must(kurs,'</div></article>','</a>%%ACTS%%</article>');
Object.assign(tpl,{
 'k-picks':`<div style="display:flex;flex-direction:column;gap:12px">${bigPick('ref','Refkurse','Werde Ref und hilf dem Team, die Refquote zu erfüllen.',' id="go-ref" data-cal="ref"')}${bigPick('js','J+S-Kurse','Was Jugend+Sport im Flagfootball bedeutet.',' id="go-js" data-cal="js"')}</div>`,
 'k-kurs':kurs,'k-kact':`<div style="padding:0 8px 4px 14px">${U.textBtn('Ändern',{h:' id="ka%%ID%%" data-kurs="%%ID%%"'})}</div>`,
 'k-text':`<p style="margin:0;${P}">%%TEXT%%</p>`,'k-change':link('seite','%%LABEL%%'),
 'k-quote':`<div style="${U.card(C.g)}padding:18px 16px 20px;display:flex;flex-direction:column;gap:14px"><h2 style="margin:0;${H(20)}">Unsere Refquote</h2><p style="margin:0;${P}">%%RULE%%</p>%%BARS%%</div>`,
 'k-bar':`<div style="display:flex;flex-direction:column;gap:7px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:15.5px;font-weight:700"><span style="min-width:0;overflow-wrap:anywhere">%%NAME%%</span><span style="flex:none">%%A%% von %%B%%</span></div>${U.tube('%%PCT%%',20)}</div>`,
 'k-tip':`<p style="margin:2px 0 0;font-size:14.5px;line-height:1.45;color:${C.mute}">%%TEXT%%</p>`,
 'k-point':`<li style="list-style:none;display:flex;gap:14px"><span style="flex:none;width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:${C.g}">${ic('check',22,'#000',3)}</span><span style="min-width:0;display:flex;flex-direction:column;gap:2px"><span style="font-size:16px;font-weight:800;overflow-wrap:anywhere">%%A%%</span><span style="color:${C.mute};${P}line-height:1.45">%%B%%</span></span></li>`,
 'k-points':`<section style="display:flex;flex-direction:column;gap:16px">${U.h2('Was heisst das für uns?')}<ul style="margin:0;padding:0;display:flex;flex-direction:column;gap:16px">%%ITEMS%%</ul></section>`,
});

// ---- Kalender: Formulare -------------------------------------------------------------------
const lb=s=>`<span style="font-size:14.5px;font-weight:700">${s}</span>`,LABEL={gameday:'Gameday',weekend:'Weekend',hv:'Versammlung',event:'Anderes'};
const delBox=(name,txt)=>`<section style="border-top:3px solid ${C.block};padding-top:10px">${link('del-t',name+' löschen',`color:${C.red};`)}<div id="del-box" hidden style="${RED}"><p style="margin:0 0 4px;font-size:16px;font-weight:800">${name} löschen?</p><p style="margin:0 0 12px;font-size:15px;line-height:1.45">${txt}</p><div style="display:flex;flex-direction:column;gap:8px">${U.btn('Endgültig löschen',{kind:'red',h:' id="del-1"'})}${U.btn('Abbrechen',{kind:'white',h:' id="del-no"'})}</div></div></section>`;
const pin={right:'map-pin'},ORT='required maxlength="80" autocomplete="off" enterkeyhint="next"';
Object.assign(tpl,{
 't-event':shell('%%TITLE%%','',`%%WHO%%
<div style="display:flex;flex-direction:column;gap:6px">${lb('Bild')}<div style="${U.card()}display:flex;gap:14px;min-height:80px;padding:8px"><span id="tile" style="display:flex"></span><div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start"><span id="pic-name" style="font-size:16px;font-weight:750"></span>${U.textBtn('Anderes Bild wählen',{h:' id="pics-open" aria-expanded="false"'})}</div></div>
<div id="pics" hidden style="display:flex;flex-direction:column;gap:10px;padding-top:4px"><div class="pics">${Object.keys(LABEL).map(k=>`<label><input type="radio" name="kind" value="${k}">${U.pic(art(k),68,'width:100%;min-height:78px;')}<b>${LABEL[k]}</b></label>`).join('')}</div>${U.btn('Eigenes Foto wählen',{kind:'line',icon:'camera',h:' id="own"',ex:'min-height:50px;font-size:15.5px;'})}${cropBox(320,400)}</div></div>
${field('Titel','title','text','required maxlength="60" autocomplete="off" enterkeyhint="next"')}
<div style="display:flex;flex-direction:column;gap:6px">${two(field('Datum','day','date','required'),field('Zeit','time','time','required'),DT)}${note('h-day')}${note('h-moved',`${RED};margin-top:4px;color:#000;`)}</div>
<div style="display:flex;flex-direction:column">${switchF('Dauert mehrere Tage','multi')}<div id="multi-box" hidden style="padding-top:6px">${field('Letzter Tag','last','date')}</div></div>
${field('Ort','place','text',ORT,pin)}
<div style="display:flex;flex-direction:column">${switchF('Mit Anmeldung','sign','Alle sagen mit Häkchen oder Kreuz, ob sie kommen.')}<div id="sign-box" hidden style="padding-top:10px;display:flex;flex-direction:column;gap:6px">${field('Anmelden bis','until','date')}${note('h-until')}</div></div>
${text('Kurzbeschrieb','about',4,'maxlength="1500"',{hint:'Zum Beispiel Treffpunkt und was alle mitbringen sollen.'})}%%DELETE%%`,'%%CTA%%'),
 't-kurs':shell('%%TITLE%%','',`${field('Titel','title','text','required maxlength="60" autocomplete="off" enterkeyhint="next"')}${two(field('Datum','day','date','required'),field('Zeit','time','time','required'),DT)}${field('Ort','place','text',ORT,pin)}${field('Link zur Anmeldung','link','url','required maxlength="500" autocomplete="off" autocapitalize="none" enterkeyhint="done"',{right:'link',hint:'Wer auf den Kurs tippt, landet direkt auf dieser Seite.'})}%%DELETE%%`,'%%CTA%%'),
 't-ref':shell('Refkurse ändern','',text('Text','text',5,'maxlength="1500"')+text('Regel zur Refquote','rule',3,'maxlength="600"')+field('So viele Refs braucht jedes Team','need','text','inputmode="numeric" maxlength="2"')+`<section style="display:flex;flex-direction:column;gap:12px"><div>${h3('Lizenzierte Refs')}<p style="margin:4px 0 0;font-size:14.5px;line-height:1.45;color:${C.mute}">So viele hat jedes Team schon. Ein leeres Feld wird nicht angezeigt.</p></div>%%TEAMS%%</section>`,'Speichern'),
 't-have':field('%%NAME%%','have-%%KEY%%','text','inputmode="numeric" maxlength="2"'),
 't-js':shell('J+S ändern','',text('Text','text',5,'maxlength="1500"')+[1,2,3].map(n=>`<section style="display:flex;flex-direction:column;gap:12px">${field(`Punkt ${n}`,'a'+n,'text','maxlength="80" autocomplete="off"')}${text(`Text zu Punkt ${n}`,'b'+n,2,'maxlength="400"')}</section>`).join(''),'Speichern'),
 'del-event':delBox('Event','Es verschwindet mit allen Antworten. Fällt es nur aus, sag es besser ab. Dann sehen es alle.'),
 'del-kurs':delBox('Kurs','Er verschwindet aus der Liste.'),
 // Für wen? Der ganze Verein oder ein Team
 'w-box':`<fieldset style="border:0;margin:0;padding:0;min-width:0"><legend style="font-size:14.5px;font-weight:700;padding:0 0 8px">Für wen?</legend><div class="fw">%%ITEMS%%</div>%%HINT%%</fieldset>`,
 'w-hint':`<p style="margin:8px 0 0;font-size:14px;line-height:1.4;color:${C.mute}">Vereinsevents sehen alle. Teamevents sieht nur das Team.</p>`,
 'w-item':`<label><input type="radio" name="team" value="%%KEY%%"><i class="w-%%LOOK%%">${ic('check',18,'currentColor',3.4)}</i><b>%%NAME%%</b></label>`,
});
return tpl;
};
