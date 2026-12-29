// Prüft die Listen der drei Sprachen (sprachen/) ohne Browser: Ist jede Zeile vollständig, wird sie gebraucht, und fehlt auf den Seiten der Mitglieder nichts?
import fs from 'node:fs';
import {listen,einbauen,woerterbuch,kurs,texte,MODULE,ART,STELLE,norm} from '../sprachen/einbauen.mjs';
import vorlagen from '../vorlagen.mjs';
import * as daten from '../teile/kursdaten.js';
let fehler=0;const ok=(name,l)=>{if(l.length)fehler++;console.log((l.length?'FEHLT ':'ok   ')+name,l.length?l.slice(0,process.argv[2]||12).join('\n      '):'');};
const Q=new URL('../',import.meta.url).pathname,W=listen(),A=listen(['anfang.txt']),zeilen=[...W,...A].map(([k,w])=>({de:k,...w}));
const felder=s=>[...s.matchAll(/%%\w+%%|%\d/g)].map(m=>m[0]).sort().join(' ');
ok('Eingesetzte Werte wie %1 und %%NAME%% stehen in jeder Sprache genau gleich oft',zeilen.filter(z=>felder(z.de)!==felder(z.en)||felder(z.de)!==felder(z.fr)||z.lernen&&felder(z.de)!==felder(z.lernen)).map(z=>`${z.wo} ${z.de.slice(0,70)}`));
ok('Die Mehrzahl {s} steht nur im Französischen',zeilen.filter(z=>/\{s\}/.test(z.de+z.en)).map(z=>z.wo));
ok('Kein ß, keine doppelten Leerschläge, keine geraden Apostrophe im Französischen',zeilen.filter(z=>/ß|  /.test(z.de+z.en+z.fr)||z.fr!==z.en&&/[a-zà-ü]'[a-zà-ü]/i.test(z.fr)).map(z=>`${z.wo} ${z.fr.slice(0,60)}`));

// ---- Was braucht die App davon? ----
const tpl=vorlagen('0.0'),da=new Set(['Reiter']),ohne=new Map();
woerterbuch(tpl,W,({id,text,k})=>{if(!k)return void(ohne.get(text)??ohne.set(text,[]).get(text)).push(id);for(const x of [k,...[...STELLE(id)].map(o=>text+'@'+o)])if(W.has(x))da.add(x);const m=/^(\S+) (nach oben|nach unten|zeigen)$/.exec(text);if(m)['%1 '+m[2],m[1]].forEach(x=>da.add(x));});
for(const [m,art] of Object.entries(MODULE))einbauen(fs.readFileSync(Q+(m==='app'?'app.js':`teile/${m}.js`),'utf8'),m,W,{art,melde:x=>x.k?.forEach(k=>da.add(k))});
ok('Jede Zeile in app.txt und lernen.txt wird gebraucht',[...W].filter(([k])=>!da.has(k)).map(([k,w])=>`${w.wo} ${k.slice(0,90)}`));
const K=kurs(Object.keys(daten).map(k=>daten[k]));
ok('Grundkurs: Jeder Text ist übersetzt',K.fehlt.map(s=>s.slice(0,90)));
ok('Grundkurs: Keine Übersetzung ist übrig',K.alt.map(s=>s.slice(0,90)));
// Namen, Orte und Beispiele bleiben, wie sie sind
const BLEIBT=/^(DE|EN|FR|Version|Weekend|Tenero|Blackbucks|Lea|Kim|Noa|Lions|Hawks|Team (Black|White|%%\w+%%)|WhatsApp|Hudl|YouTube|Instagram|Swiss|PDF|QR|Deutsch|English|Français|Coach|Gameday|Flag|Turnhalle Neufeld|Sportplatz Neufeld|Allmend|Stats|MVP|Pro|Rookie|Ref|Center|%%)/;
ok('Auf den Seiten der Mitglieder hat jeder Text in den Vorlagen eine Übersetzung',[...ohne].filter(([t])=>!BLEIBT.test(t)).map(([t,i])=>`${t.slice(0,90)} ‹${i.slice(0,4).join(' ')}›`));
if(fehler)process.exitCode=1;
