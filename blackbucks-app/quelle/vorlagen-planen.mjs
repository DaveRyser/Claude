// Vorlagen für alles, was mit Schritt 33 dazukam: Ablauf und Abstimmung, «Be a Fan», Trainings planen, Lernen mit Filmstudy, «Weiteres» in Info.
// Aussehen und Masse kommen wie überall aus design/ui.mjs, die Klassen stehen in stil.css unter «Planen».
import * as U from './design/ui.mjs';
import {C,H,ic} from './design/lib.mjs';
export default (tpl,{field,text,switchF,note,two,DT,shell,lb,h3,link,del,folien,CROP,mitte,zeile:bildZeile,segBild})=>{
const RB=U.RB,weg=l=>`<button type="button" class="weg" aria-label="${l}">${ic('x',22,C.red,2.75)}</button>`;
const zeile=(attr,icon,t,sub,rechts='chevron-right')=>U.row({panel:U.iconPanel(icon),title:t,sub,right:rechts,h:attr});
Object.assign(tpl,{
 // ---- Events: Ablauf und Abstimmung (teile/ablauf.js) ----
 'ab-box':'<section class="ab"><h4>Ablauf</h4><ol>%%ROWS%%</ol></section>',
 'ab-row':'<li><b>%%Z%%</b><span>%%TEXT%%%%SUB%%</span>%%ICON%%</li>','ab-ref':`<i aria-hidden="true">${ic('timer',21)}</i>`,
 'fr-box':'<section class="ab"><h4>Abstimmung</h4><div class="fr"><p class="fr-q">%%FRAGE%%<small>%%SUB%%</small></p>%%ITEMS%%%%MEHR%%</div></section>',
 'fr-w':`<button type="button" class="fr-w" id="fw%%ID%%-%%I%%" data-fw="%%I%%" data-id="%%ID%%" aria-pressed="%%ON%%" data-aus=""><u style="width:%%PCT%%%" aria-hidden="true"></u><i>${ic('check',15,C.g,4)}</i><span>%%TEXT%%</span><b>%%N%%</b></button>`,
 'fr-mehr':U.textBtn('Wer hat was gewählt?',{h:' data-frl="%%ID%%" id="frl%%ID%%"',ex:'align-self:flex-start;margin:-4px 0 -8px;'}),
 'fr-teilen':U.btn('Liste teilen',{kind:'line',icon:'share-2',h:' id="fr-teilen"',ex:'min-height:50px;font-size:16px;'}),
 'ab-wa':U.btn('Nachricht für WhatsApp',{kind:'line',icon:'message-circle',h:' data-wat="%%ID%%" id="wat%%ID%%"',ex:'min-height:50px;font-size:16px;'}),
 'wa-sheet':`<p style="margin:-4px 4px 0;font-size:14.5px;line-height:1.45;color:${C.mute}">Du kannst den Text noch anpassen.</p><textarea id="wa-text" class="wa-text" aria-label="Nachricht" rows="8"></textarea><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">${U.btn('Kopieren',{icon:'copy',h:' id="wa-kopie"',ex:'padding:10px 12px;font-size:16px;'})}<a id="wa-auf" class="wa-auf" href="https://wa.me/" target="_blank" rel="noopener">${ic('message-circle',21)}<span>WhatsApp</span></a></div>`,
 // im Formular
 'ab-form':`<section class="ab-f"><h2>Ablauf</h2><div id="ab-rows"></div>${U.btn('Ablauf hinzufügen',{kind:'line',icon:'plus',h:' id="ab-neu"',ex:'min-height:50px;font-size:16px;'})}</section>
<div style="display:flex;flex-direction:column">${switchF('Abstimmung','fron','Zum Beispiel, wer mit dem Bus fährt.')}<div id="fr-box" hidden style="padding-top:10px;display:flex;flex-direction:column;gap:14px">${field('Frage','frage','text','maxlength="120" autocomplete="off" enterkeyhint="next" placeholder="Fährst du mit dem Bus?"')}<p id="fr-neuefrage" hidden style="margin:-6px 0 0;border-radius:12px;background:${C.redBg};padding:10px 12px;font-size:14.5px;line-height:1.4">Mit einer neuen Frage beginnt die Abstimmung von vorn.</p><div class="ab-f">${lb('Antworten')}<div id="fr-rows"></div>${U.textBtn('Antwort hinzufügen',{h:' id="fr-neu"',ex:'align-self:flex-start;'})}</div>${field('Abstimmen bis','frbis','date')}${switchF('Alle sehen die Namen','frnamen','Sonst sehen nur Coaches, Admins und Vorstand, wer was gewählt hat.')}</div></div>`,
 'ab-frow':`<div class="ab-z"><input type="time" aria-label="Zeit"><input type="text" maxlength="80" autocomplete="off" aria-label="Was passiert" placeholder="Treffpunkt Bahnhof">${weg('Zeile entfernen')}</div>`,
 'fr-frow':`<div class="ab-z eins"><input type="text" maxlength="40" autocomplete="off">${weg('Antwort entfernen')}</div>`,
 'w-hint4':`<p style="margin:8px 0 0;font-size:14px;line-height:1.4;color:${C.mute}">Dein Team ist immer dabei. Tippe auf ein anderes Team, um es einzuladen.</p>`,

 // ---- Kalender, «Be a Fan» (teile/fan.js) ----
 'k-seg-fan':'<button type="button" id="seg-fan" data-cal="fan" aria-pressed="%%F%%">Be a Fan</button>',
 'fan-res':'<div class="fan-r"><ol>%%ROWS%%</ol></div>','fan-row':'<li><span class="t"><i class="q-%%LOOK%%"></i>%%TEAM%%</span><b>%%A%% : %%B%%</b><span class="g">%%VS%%</span></li>',
 'fan-mehr':U.textBtn('Mehr Resultate und Stats',{h:' id="fan-mehr"',ex:'align-self:flex-start;'}),
 'fan-karte':`<article class="fan-k"><div>%%TILE%%<div class="x"><h3>%%TITLE%%</h3><b>%%TEAM%%</b><span>%%PLACE%%</span><span>%%TIME%%</span></div></div><div class="f">%%FUSS%%</div></article>`,
 'fan-dabei':`<p class="d">${ic('check',19,C.green,3.4)}Dein Team spielt</p>`,
 'fan-knopf':`<span>%%TEXT%%</span><button type="button" id="fan%%ID%%" data-fan="%%ID%%" aria-pressed="%%ON%%">${ic('check',19,'#fff',3.4)}Ich komme</button>`,
 'fan-alle':U.textBtn('%%TEXT%%',{h:' id="fan-alle" aria-expanded="%%EXP%%"',ex:'align-self:flex-start;'}),
});
Object.assign(tpl,{
 // ---- Trainingsordner, «Trainings» (teile/plaene.js) ----
 'pl-seg':'<div class="seg" role="group" aria-label="Ansicht"><button type="button" id="os-ueb" data-os="0" aria-pressed="%%U%%">Übungen</button><button type="button" id="os-pl" data-os="1" aria-pressed="%%P%%">Trainings</button></div>',
 'pl-zeile':`<button type="button" class="pl-z" id="pl%%ID%%" data-pl="%%ID%%">${U.tile({top:'%%DOW%%',num:'%%DAY%%',bot:'%%MON%%'})}<span class="x"><b>%%TITLE%%</b><span>%%SUB%%</span>%%ST%%</span>${ic('chevron-right',22)}</button>`,
 'pl-frei':`<button type="button" class="pl-z leer" data-plf="%%ID%%">${U.tile({top:'%%DOW%%',num:'%%DAY%%',bot:'%%MON%%'})}<span class="x"><b>Noch kein Plan</b><span>%%SUB%%</span></span>${ic('plus',22,'currentColor',2.75)}</button>`,
 'pl-vorlage':zeile(' id="pl%%ID%%" data-pl="%%ID%%"','clipboard-list','%%TITLE%%','%%SUB%%'),
 'pl-mehr':U.textBtn('%%TEXT%%',{h:' data-plm="%%K%%" aria-expanded="%%EXP%%"',ex:'align-self:flex-start;'}),
 'pl-archiv':`<button type="button" id="pl-archiv" aria-expanded="%%EXP%%">${ic('archive',26,C.g,2.25)}<b>Archiv</b><span>%%N%%</span>%%CHEV%%</button>`,
 'pl-sort':'<div class="seg" role="group" aria-label="Sortieren"><button type="button" data-pls="datum" aria-pressed="%%D%%">Datum</button><button type="button" data-pls="sterne" aria-pressed="%%S%%">Sterne</button></div>',
 'pl-voll':`<i class="v">${ic('star',18,'currentColor',2)}</i>`,'pl-leer':`<i>${ic('star',18,'currentColor',2)}</i>`,
 'pl-foto':'<span class="pl-b ganz" data-foto="%%PIC%%"></span>','pl-ueb':`<span class="pl-b">${ic('clipboard-list',24,C.g,2.25)}</span>`,'pl-block':`<span class="pl-b">${ic('timer',24,C.g,2.25)}</span>`,
 'pl-teil':`<button type="button" class="pl-t" data-plu="%%I%%"><span class="m"><b>%%M%%</b>Min.</span><span class="x"><b>%%TITLE%%</b><span>%%SUB%%</span></span>%%BILD%%${ic('chevron-right',20)}</button>`,
 'pl-teil0':'<div class="pl-t"><span class="m"><b>%%M%%</b>Min.</span><span class="x"><b>%%TITLE%%</b><span>%%SUB%%</span></span></div>',
 'pl-start':U.btn('%%TEXT%%',{kind:'gold',icon:'play',h:' id="pl-start"'}),'pl-nehmen':U.btn('Für ein Training verwenden',{h:' id="pl-nehmen"'}),
 'pl-kopie':U.textBtn('Als Vorlage speichern',{h:' id="pl-kopie"',ex:'align-self:flex-start;margin-top:-10px;'}),
 'pl-werten':'<section class="pl-w"><p>%%TEXT%%</p><div>%%ITEMS%%</div></section>','pl-stern':`<button type="button" data-ste="%%N%%" aria-pressed="%%ON%%" aria-label="%%LABEL%%">${ic('star',30,'currentColor',2)}</button>`,
 'pl-person':`<button type="button" class="chip" data-plw="%%ID%%" aria-label="%%NAME%% entfernen"><b>%%NR%%</b><span>%%NAME%%</span>${ic('x',20,C.red,2.75)}</button>`,
 'pl-dazu':U.btn('Person hinzufügen',{kind:'line',icon:'plus',h:' id="pl-dazu"',ex:'min-height:50px;font-size:16px;'}),
 'pl-suche':'<input id="pl-q" class="pl-q" type="search" placeholder="Name oder Nummer" aria-label="Name oder Nummer" autocomplete="off"><div id="pl-namen" class="pl-n"></div>',
 'pl-name':'<button type="button" class="chip" data-id="%%ID%%"><b>%%NR%%</b><span>%%NAME%%</span></button>',
 't-plan':shell('%%TITLE%%','',`${field('Titel','ptitel','text','required maxlength="60" autocomplete="off" enterkeyhint="done"')}
<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><label for="ptraining" style="font-size:14.5px;font-weight:700">Für welches Training?</label><div style="position:relative"><select id="ptraining" name="ptraining" class="pl-sel">%%OPTIONS%%</select><span style="position:absolute;right:12px;top:0;bottom:0;display:flex;align-items:center;pointer-events:none">${ic('chevron-down',22)}</span></div></div>
<section class="ab-f"><div class="pl-kopf"><h2 id="pl-summe"></h2><span id="pl-rest"></span></div><div id="pl-balken" class="pl-balken"><i id="pl-bar"></i></div><div id="pl-rows"></div>${U.btn('Übung aus dem Ordner',{kind:'line',icon:'plus',h:' id="pl-neu"',ex:'min-height:50px;font-size:16px;'})}${U.textBtn('Eigener Block, zum Beispiel Pause',{h:' id="pl-block"',ex:'align-self:flex-start;'})}</section>%%DEL%%`,'Speichern'),'pl-del':del('Plan','Das Training selbst bleibt im Kalender.'),
 'pl-thema':`<button type="button" class="pl-z" data-th="%%ID%%"><span class="x"><b>%%NAME%%</b><span>%%N%%</span></span>${ic('chevron-right',22)}</button>`,
 'pl-zurueck':U.textBtn('Andere Themen',{h:' id="pl-zurueck"',ex:'align-self:flex-start;margin:-6px 4px 0;'}),
 'pl-wahl':`<button type="button" class="pl-t" data-ue="%%ID%%">%%BILD%%<span class="x"><b>%%NAME%%</b></span><i class="p">${ic('plus',22,'currentColor',2.75)}${ic('check',22,C.green,3.2)}</i></button>`,
 // an der Karte eines Trainings, das einen Plan hat
 'tr-plan':`<button type="button" class="tr-plan" data-trp="%%ID%%">${ic('clipboard-list',20,C.g,2.25)}<span>%%TITLE%%</span><b>Öffnen</b></button>`,
 // ---- Auf dem Feld (teile/feld.js) ----
 'feld':`<div class="fe"><header><button type="button" id="close" aria-label="Schliessen">${ic('x',28,'currentColor',2.75)}</button><span>Übung %%NR%% von %%N%%</span></header><main><h1 style="font-size:%%SIZE%%px">%%TITLE%%</h1><div class="fe-u"><b id="fe-uhr" role="timer"></b><span id="fe-bis"></span></div><div class="fe-b"><i id="fe-bar"></i></div>%%BILD%%%%PUNKTE%%</main><footer>%%DANACH%%<div><button type="button" id="fe-zurueck" aria-label="Vorherige Übung">${ic('chevron-left',26,'currentColor',2.75)}</button><button type="button" id="fe-pause" aria-label="%%PAUSE%%">%%ICON%%</button><button type="button" id="fe-weiter">%%CTA%%</button></div></footer></div>`,
 'fe-play':ic('play',24,'currentColor',2.75),'fe-pause':ic('pause',24,'currentColor',2.75),'fe-foto':'<figure class="fe-f ganz" data-foto="%%PIC%%"></figure>','fe-danach':'<p><i>%%Z%%</i><span>%%TEXT%%</span><i>%%M%% Min.</i></p>',
});
// Zeilen im Formular: Minuten in der schwarzen Kachel, daneben Titel und Zeit, dann nach oben, nach unten und entfernen
const griff=`<span class="g"><button type="button" class="hoch" aria-label="Nach oben">${ic('chevron-up',22,'currentColor',2.75)}</button><button type="button" class="runter" aria-label="Nach unten">${ic('chevron-down',22,'currentColor',2.75)}</button></span>${weg('Entfernen')}`,minuten='<label class="m"><input name="m" type="text" inputmode="numeric" maxlength="3" aria-label="Minuten">Min.</label>';
tpl['pl-frow']=`<div class="pl-r">${minuten}<span class="x"><b>%%TITLE%%</b><span class="z"></span></span>${griff}</div>`;
tpl['pl-frow0']=`<div class="pl-r">${minuten}<span class="x"><input name="t" type="text" maxlength="60" autocomplete="off" aria-label="Titel" placeholder="Pause"><span class="z"></span></span>${griff}</div>`;
Object.assign(tpl,{
 // ---- «Einfache Sprache» (teile/einfach.js) ----
 'ei-ich':`<button type="button" id="me" aria-label="Meine Daten" data-foto="%%PIC%%" style="${RB}${U.BOX}position:relative;overflow:hidden;flex:none;width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:${C.k};color:${C.g};box-shadow:0 0 0 2px #fff;${H(24)}">%%NUM%%</button>`,
 'ei-karte':`<article class="ei %%CLS%%" id="ei-%%ID%%"><div class="k"><span class="b" data-foto="%%PIC%%" style="background-image:url('bilder/%%SRC%%.jpg')"></span><div><h3>%%TITLE%%</h3>%%WAS%%%%TEAM%%</div></div><ul><li>${ic('calendar-days',22)}<span>%%WANN%%</span></li><li>${ic('clock',22)}<span>%%ZEIT%%</span></li><li>${ic('map-pin',22)}<span>%%ORT%%</span></li></ul>%%BODY%%</article>`,
 'ei-wahl-v':`<div class="ei-w"><button type="button" class="ja" id="eiv%%ID%%-1" data-v="1" data-id="%%ID%%" aria-pressed="%%JA%%">${ic('check',28,'currentColor',3.2)}Ja</button><button type="button" class="nein" id="eiv%%ID%%-0" data-v="0" data-id="%%ID%%" aria-pressed="%%NEIN%%">${ic('x',28,'currentColor',3.2)}Nein</button></div>`,'ei-wahl-g':`<div class="ei-w"><button type="button" class="ja" id="eig%%ID%%-1" data-g="1" data-id="%%ID%%" aria-pressed="%%JA%%">${ic('check',28,'currentColor',3.2)}Ja</button><button type="button" class="nein" id="eig%%ID%%-0" data-g="0" data-id="%%ID%%" aria-pressed="%%NEIN%%">${ic('x',28,'currentColor',3.2)}Nein</button></div>`,
 'ei-mehr':U.btn('%%TEXT%%',{kind:'white',h:' id="eim%%ID%%" data-ev="%%ID%%" aria-expanded="%%EXP%%"',ex:'min-height:50px;font-size:16px;'}),
 'ei-mehr-tr':U.btn('Mehr Trainings',{kind:'line',h:' id="ei-mehr-tr"'}),'ei-mehr-ev':U.btn('Mehr Termine',{kind:'line',h:' id="ei-mehr-ev"'}),
 'ei-aus':`<section class="ei-aus"><p>Einfache Sprache ist ein.</p>${U.btn('Alles zeigen',{kind:'line',h:' id="ei-aus"',ex:'min-height:50px;font-size:16px;'})}</section>`,
 'p-einfach':`<label class="sw p-ei"><span>Einfache Sprache<small>%%SUB%%</small></span><input type="checkbox" role="switch" id="p-ei"><i></i></label>`,
});
// ein Button als Link, der sich ausserhalb der App öffnet
const aus=(h,href)=>{const r=h.replace('<button type="button"',`<a href="${href}" target="_blank" rel="noopener"`).replace('style="','style="text-decoration:none;').replace('</button>','</a>');if(!r.startsWith('<a '))throw new Error('link');return r;};
Object.assign(tpl,{
 // ---- Reiter «Lernen» (teile/lernen.js) ----
 'le-bald':`<button type="button" id="le-bald" data-fi="%%ID%%" style="${RB}${U.card(C.g)}box-sizing:border-box;width:100%;min-height:84px;padding:8px 10px 8px 8px;display:flex;align-items:stretch;gap:12px">${U.iconPanel('film')}<span style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:3px"><span style="${H(17.5)}">%%TITLE%%</span><span style="font-size:14.5px;line-height:1.35;font-weight:600">%%SUB%%</span></span><span style="align-self:center;display:flex">${ic('chevron-right',22)}</span></button>`,
 'le-stand':`<section style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;align-items:baseline;gap:10px"><span style="${H(50)}">%%N%%</span><span style="font-size:17px;font-weight:700;line-height:1.25">von %%VON%% Lektionen erledigt</span></div>${U.tube('%%PCT%%',22)}%%WEITER%%</section>`,
 'le-weiter':U.btn('%%TEXT%%',{h:' id="ku-weiter" data-ku="%%KEY%%"'}),
 'le-kurs':zeile(' id="le-kurs" data-le="kurs"','book-open','Grundkurs','Regeln, Positionen, Routen, Spielzüge'),
 'le-film':zeile(' id="le-film" data-le="film"','film','Filmstudy','Termine, Notizen der Coaches und Hudl'),
 'le-pos':'<div class="seg seg4" role="group" aria-label="Position">%%ROWS%%</div>',
 'le-ueb':`<button type="button" class="pl-t" id="lu%%ID%%" data-leu="%%ID%%">%%BILD%%<span class="x"><b>%%TITLE%%</b><span>%%SUB%%</span></span>${ic('chevron-right',22)}</button>`,
 'le-mehr':U.btn('Mehr anzeigen',{kind:'line',h:' id="le-mehr"',ex:'min-height:50px;font-size:16px;'}),
 'fi-termin':`<button type="button" class="pl-z" id="fi%%ID%%" data-fi="%%ID%%">${U.tile({top:'%%DOW%%',num:'%%DAY%%',bot:'%%MON%%'})}<span class="x"><b>%%TITLE%%</b><span>%%SUB%%</span>%%STAND%%</span>${ic('chevron-right',22)}</button>`,
 'fi-alle':U.textBtn('%%TEXT%%',{h:' id="fi-alle" aria-expanded="%%EXP%%"',ex:'align-self:flex-start;'}),
 'fi-hudl':aus(zeile('','circle-play','%%TITLE%%','Alle Videos vom Team','external-link'),'%%HREF%%').replace('style="text-decoration:none;','style="text-decoration:none;color:inherit;'),
 'fi-hudl0':zeile(' id="fi-hudl0"','circle-play','Hudl','Trag hier den Link zu deinem Team ein','plus'),
 'fi-schauen':zeile(' id="fi-schauen" data-le="schauen"','eye','How to watch film','Worauf du beim Schauen achtest'),
 'fi-was':zeile(' id="fi-was" data-le="hudl"','circle-help','Was ist Hudl?','Und wie du ein Konto bekommst'),
 'fi-wie':zeile(' id="fi-wie" data-le="hilfe"','tablet-smartphone','Wie verwende ich Hudl?','Für Laptop und Smartphone, mit Videos'),
 ...Object.fromEntries([['fi-video','Auf Hudl ansehen','<p class="fein">Öffnet Hudl. Du meldest dich dort mit deinem eigenen Konto an.</p>'],['fi-video2','Video ansehen','']].map(([k,l,p])=>[k,`<section class="fi-v"><a href="%%HREF%%" target="_blank" rel="noopener" aria-hidden="true" tabindex="-1"><i>${ic('play',26,'#000',2.75)}</i></a>${aus(U.btn(l,{icon:'external-link'}),'%%HREF%%')}${p}</section>`])),
 'fi-da-0':U.btn('Als angeschaut abhaken',{kind:'line',h:' id="fi-da" aria-pressed="false"'}),'fi-da-1':U.btn('Angeschaut',{kind:'green',icon:'check',h:' id="fi-da" aria-pressed="true"'}),
 'hu-seg':'<div class="seg" role="group" aria-label="Gerät"><button type="button" id="hu-laptop" data-hu="laptop" aria-pressed="%%A%%">Laptop</button><button type="button" id="hu-handy" data-hu="handy" aria-pressed="%%B%%">Smartphone</button></div>',
 'hu-tun':`<span><button type="button" data-hut="%%ID%%" aria-label="Titel ändern: %%A%%">${ic('pencil',20)}</button><button type="button" data-huw="%%ID%%" aria-label="Video löschen: %%A%%">${ic('trash-2',20,C.red)}</button></span>`,
 'hu-neu':U.btn('Video hochladen',{kind:'line',icon:'clapperboard',h:' id="hu-neu"',ex:'min-height:50px;font-size:16px;'})+'<p class="fein">Bildschirmaufnahme, höchstens 3&nbsp;Minuten.</p>',
 'hu-titel':`<div style="display:flex;flex-direction:column;gap:6px;margin:0 4px 4px"><label for="hu-t" style="font-size:14.5px;font-weight:700">Titel</label><input id="hu-t" class="pl-q" type="text" maxlength="60" autocomplete="off" value="%%TITLE%%"><p id="hu-f" role="alert" style="margin:0;font-size:14.5px;font-weight:650;color:${C.red}"></p></div>${U.btn('%%CTA%%',{h:' id="hu-los"'})}`,
 'hu-feld':field('%%NAME%%','h-%%KEY%%','url','maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.hudl.com/…"'),
 't-hudl':shell('Hudl','','<p style="margin:0;line-height:1.5">Öffne dein Team bei Hudl im Browser, kopiere die Adresse und füge sie hier ein. Mitglieder sehen den Link zu ihrem Team.</p>%%ROWS%%','Speichern'),
 't-film':shell('Filmstudy vorbereiten','%%SUB%%',`${field('Link zum Video bei Hudl','link','url','maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://www.hudl.com/…"')}
<section class="ab-f"><h2>Darauf achten</h2><div class="seg seg-eng" role="group" aria-label="Für wen">${[['o','Offense'],['d','Defense'],['a','Alle']].map(([k,l])=>`<button type="button" data-fk="${k}" aria-pressed="false">${l}<i></i></button>`).join('')}</div><div id="fi-rows"></div>${U.btn('Notiz hinzufügen',{kind:'line',icon:'plus',h:' id="fi-neu"',ex:'min-height:50px;font-size:16px;'})}<p class="fein">Zeit im Video, dann was man dort sieht. Ohne Doppelpunkt geht es auch: 214 wird zu 2:14.</p></section>`,'Speichern'),
 'fi-row':`<div class="fi-r"><input name="z" type="text" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="Zeit im Video" placeholder="2:14"><textarea name="t" rows="2" maxlength="300" aria-label="Notiz" placeholder="Safety steht tief, die Mitte ist offen"></textarea>${weg('Notiz entfernen')}</div>`,
 // an der Karte einer Filmstudy, im Kalender und auf der Startseite
 'ev-film':`<button type="button" class="tr-plan ev" data-evf="%%ID%%">${ic('film',20,C.g,2.25)}<span>Video und Notizen</span><b>Öffnen</b></button>`,
 // im Ordner, unter einer Übung: für wen sie im Reiter «Lernen» steht
 'o-lernen':`<section class="pl-w"><p>Im Reiter «Lernen» zeigen</p><small>Wähle, für wen die Übung passt. Alle Mitglieder sehen sie dort, auch ohne Ordner.</small><div class="ol">%%ITEMS%%</div></section>`,
 'o-lern':'<button type="button" id="ol-%%K%%" data-ol="%%K%%" aria-pressed="%%ON%%">%%TEXT%%</button>',
 // ---- Info, «Weiteres» (teile/weiteres.js) ----
 'i-seg33':'<div class="seg seg-eng" role="group" aria-label="Ansicht"><button type="button" id="seg-info" data-inf="info" aria-pressed="%%A%%">Verein</button><button type="button" id="seg-verband" data-inf="verband" aria-pressed="%%B%%">Verband</button><button type="button" id="seg-weiteres" data-inf="weiteres" aria-pressed="%%C%%">Weiteres</button></div>',
 'we-link':aus(U.row({panel:'%%PANEL%%',title:'%%TITLE%%',sub:'%%SUB%%',right:'external-link',h:' data-we="%%ID%%"'}),'%%HREF%%').replace('style="text-decoration:none;','style="text-decoration:none;color:inherit;'),
 'we-row':U.row({panel:'%%PANEL%%',title:'%%TITLE%%',sub:'%%SUB%%',h:' id="we%%ID%%" data-we="%%ID%%"'}),
 'we-page':tpl['be-page'].replace('Baustein hinzufügen','Hinzufügen'),
 'we-block':`<section class="we-b"><span><b>%%TITLE%%</b><small>%%SUB%%</small></span><button type="button" data-weh="%%ID%%" aria-label="Nach oben: %%TITLE%%" data-aus="">${ic('arrow-up',22,'currentColor',2.5)}</button><button type="button" data-wep="%%ID%%" aria-label="Ändern: %%TITLE%%">${ic('pencil',21,'currentColor',2.5)}</button></section>`,
 't-dok':shell('%%TITLE%%','',`${field('Titel','titel','text','required maxlength="60" autocomplete="off"')}${field('Kurz erklärt (freiwillig)','info','text','maxlength="120" autocomplete="off"')}
<div class="we-w"><b>Was ist es?</b><div class="seg seg-eng">${[['pdf','PDF'],['link','Link'],['text','Text']].map(([k,l])=>`<label><input type="radio" name="art" value="${k}"><span>${l}</span></label>`).join('')}</div></div>
<div id="we-pdf" class="we-w"><input type="file" id="we-datei" accept="application/pdf,.pdf" hidden>${U.btn('PDF wählen',{kind:'line',icon:'upload',h:' id="we-waehl"',ex:'min-height:50px;font-size:16px;'})}<p id="we-name" class="fein"></p></div><div id="we-link">${field('Link','link','url','maxlength="500" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://"')}</div><div id="we-text">${text('Text','text',9,'maxlength="6000"',{hint:'Zeilen mit einem Strich am Anfang (- so) werden zu Aufzählungspunkten.'})}</div>
<div class="we-w"><b>Wo steht es?</b><div class="seg">${[['dok','Dokumente'],['info','Gut zu wissen']].map(([k,l])=>`<label><input type="radio" name="gruppe" value="${k}"><span>${l}</span></label>`).join('')}</div></div>%%DEL%%`,'Speichern'),'we-del':del('Eintrag','Danach sieht ihn niemand mehr.'),
});
for(const [k,i] of Object.entries({pdf:'file-text',link:'link',text:'info',regeln:'scale',protokoll:'gavel',geld:'wallet',schutz:'shield-check',umgang:'heart-handshake',hilfe:'life-buoy',kleider:'shirt',termin:'calendar-days'}))tpl['we-i-'+k]=U.iconPanel(i);
// ---- Tutorials: Folien, die mit Schritt 33 dazukamen, und das Tutorial in einfacher Sprache (teile/tutorial.js) ----
const probe=(k,o)=>tpl[k].replace(/%%(\w+)%%/g,(m,x)=>o[x]??'');
folien('tut-',[['lernen','lernen','Besser werden','Hier findest du den Grundkurs, die Filmstudy mit den Notizen deiner Coaches und Übungen für deine Position.',`<div style="${CROP}${mitte}">${bildZeile('book-open','Grundkurs','Regeln, Routen, Spielzüge')}${bildZeile('film','Filmstudy','Video und Notizen vom Coach')}</div>`]]);
folien('tutc-',[['plaene','ordner','Übungen zusammenstellen','Unter «Ordner» stellst du bei «Trainings» ein Training aus Übungen zusammen. Du kannst es mit Personen teilen, und «Starten» zeigt auf dem Feld die Uhr.',`<div style="${CROP}${mitte}">${segBild(['Übungen','Trainings'],1)}${[['10','Einlaufen','19:30'],['15','Dreieck-Passen','19:40']].map(([M,TITLE,SUB])=>probe('pl-teil0',{M,TITLE,SUB})).join('')}</div>`],
 ['film','lernen','Filmstudy vorbereiten','Öffne die Filmstudy und tippe oben auf den Stift. Dort fügst du den Link von Hudl und deine Notizen für Offense, Defense oder alle ein.',`<div style="${CROP}${mitte}"><div class="fi-n">${segBild(['Offense','Defense','Alle'],0)}<ul><li><b>02:14</b><span>Safety steht tief, die Mitte ist offen</span></li><li><b>06:40</b><span>Route zu früh abgebrochen</span></li></ul></div></div>`]]);
folien('tute-',[['training','training','Kommst du?','Hier sind die Trainings. Tippe auf Ja oder auf Nein.',`<div style="${CROP}${mitte}">${probe('ei-karte',{CLS:'offen',TITLE:'Training',WANN:'Dienstag, 16. März',ZEIT:'19:30 bis 21:00 Uhr',ORT:'Turnhalle Neufeld',SRC:'training',BODY:'<p class="q">Kommst du?</p>'+probe('ei-wahl-v',{JA:'false',NEIN:'false'})})}</div>`],
 ['kalender','kalender','Spiele und Treffen','Hier sind alle anderen Termine. Tippe auch hier auf Ja oder auf Nein.',`<div style="${CROP}${mitte}">${probe('ei-karte',{CLS:'ja',TITLE:'Gameday',WAS:'<p>Wir spielen gegen andere Teams.</p>',WANN:'Samstag, 8. Mai',ZEIT:'10:00 Uhr',ORT:'Allmend, Bern',SRC:'gameday-black',BODY:'<p class="q ja">Du kommst.</p>'+probe('ei-wahl-g',{JA:'true',NEIN:'false'})})}</div>`],
 ['kontakt','kontakt','Hast du Fragen?','Hier sind die Personen vom Verein. Du kannst ihnen auf WhatsApp schreiben.',`<div style="${CROP}${mitte}">${U.person({name:'Kim',role:'Coach',num:'5',team:'white'})}${U.person({name:'Noa',role:'Material',num:'12',team:'black'})}</div>`]]);
for(const on of [0,1])tpl['tut-ei-'+on]=tpl['tut-neu-'+on].replace('id="bin-neu"','id="tut-ei"').replace('Ich bin Neumitglied','Einfache Sprache').replace('60 Tage lang hast du unten einen Reiter mehr, mit allem für den Anfang.','Kurze Sätze, grosse Buttons und nur das Wichtigste.').replace(`background:${C.g}`,'background:#fff');
for(const k of ['black','white','verein','grau','gruen'])tpl['fan-tile-'+k]=U.tile({top:'%%DOW%%',num:'%%DAY%%',bot:'%%MON%%',team:k});
};
