// Was in welcher Sprache erscheint. Gilt beim Bauen (einbauen.mjs) und in der App (teile/sprache.js).

// So werden Texte verglichen: ohne Trennstellen, jeder Abstand ein einfacher Leerschlag. Eingesetzte Werte heissen der Reihe nach %1, %2 …
export const norm=s=>{let n=0;return s.replace(/\u00ad|&shy;/g,'').replace(/(?:\s|&nbsp;)+/g,' ').trim().replace(/%\d/g,()=>'%'+ ++n);};

// Vorlagen, die immer deutsch bleiben: Admin, Vorstand, Trainingsordner, Formulare der Coaches, Auswertung, Ref-App und ihre Tutorials, Datenschutz.
const DEUTSCH=/^(a-|v-|j-|p-(open|save|none|rollen|dirty)$|x-|tm-|team-edit|r-(neu|row|pen|edit)|pr-|sp-(find|loeschen|del|sure|sperren|frei)$|za-|zf-(?!code)|gl-|gb-(text|ohne|sure|los)|h-(coach|admin)$|c-(form|done)$|ar-|ko-|at(-|$)|back-t|del-|t-(event|kurs|ref|js|saison|jahrteam|tag|halle|ehrung|plan|hudl|film|dok|edit)$|e-|w-(box|check|note|item|hint)|b-(form|gross)|be-|hilfe-|zs-(neu|aendern|plan|ende|frueher|sure|alt)|jt-(edit|weg|sure|hand|sch)|jr-(weg|plus)|hf-(neu|row|wer)|mw-neu|eh-feld|m-(row|none)$|o-|pl-|fe|ab-(form|frow|wa)|fr-(frow|teilen)|wa-sheet|k-(alt|plus|seite|change|kact)$|neu-(training|event|kurs)$|we-(page|block|del)|fi-row|hu-(tun|neu|titel|feld)|km-(frage|tun|neu|bild-weg|meldung|hinweis)|mo-(video|frage)|ku-seite|rf-(neu|edit|acts|sub|gb|art|sl|gdel|st|del)|r[ai]-|sp-(form|g|add|text|seite|link|p|frage|neu|rot|resu|text-weg)$|bar-|stift|tr-seg|st-|c-wait|f-(ask|sure)$|ev-(edit|undo|cancel|sure)$|tutc-|tuta-|tutr-|ds$)/;
// «Lernen» und der Grundkurs sind auf Deutsch und Englisch. Wer Französisch wählt, sieht sie auf Englisch.
const LERNEN=/^(ku-(?!bleibt|los$)|le-|fi-|km-|hu-|mo-|uebt)/;
// Die Leiste unten und die Liste bei «Mehr» bleiben in der gewählten Sprache, auch wenn die Seite darüber deutsch ist
const IMMER=/^(n|mr)-/;
export const ART=id=>IMMER.test(id)?'immer':DEUTSCH.test(id)?null:LERNEN.test(id)?'lernen':'app';

// Gleicher deutscher Text, anderer Sinn oder weniger Platz: In den Listen steht dann «Training@reiter». Im Programm hilft das Zeichen /*@liste*/ vor dem Text.
// «schmal» gilt nur auf ganz schmalen Handys (teile/sprache.js).
export const STELLE=id=>/^(c0?-|tut-(start|training)$)/.test(id)?['schmal']:/^n-/.test(id)?['reiter']:/^rf-/.test(id)?['ref']:/^k-seg/.test(id)?['seg']:/^tut-kalender/.test(id)?['tage','seg']:/^tut-lernen/.test(id)?['bild']:[];

// Geht durch alle Texte in Listen und Objekten, immer in der gleichen Reihenfolge und jede Liste nur einmal. Gibt f etwas zurück, steht danach das dort.
export const jederText=(o,f)=>{const da=new Set(),geh=x=>{if(da.has(x))return;da.add(x);for(const k of Object.keys(x)){const v=x[k];if(typeof v==='string'){const n=f(v,x,k);if(n!=null)x[k]=n;}else if(v&&typeof v==='object')geh(v);}};geh(o);};

// Welche Teile vom Programm übersetzt werden. Was fehlt, bleibt deutsch. Der Inhalt des Grundkurses (teile/kursdaten.js) kommt als Ganzes auf Englisch, siehe build.mjs.
const APP='app ablauf anmelden einfach fan fotos halle hilfe ics jahre kalender mehr mitteilungen mvp neues ordner personen push qr ref reiter saison schau seiten spiele stats training tutorial video weiteres zweifaktor',KURS='lernen kurs kursmedien brett allein bild3d spielfeld';
export const MODULE=Object.fromEntries([...APP.split(' ').map(m=>[m,'app']),...KURS.split(' ').map(m=>[m,'lernen'])]);
