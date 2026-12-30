// Die Sprache der App: Deutsch, Englisch oder Französisch. Jedes Handy merkt sie sich selbst, man wählt sie beim Anmelden oder im Profil.
// In der Quelle steht alles auf Deutsch. Beim Bauen bekommt jeder Text, den es in den Listen gibt (sprachen/), ein t(…) darum, siehe LIESMICH.md bei «Drei Sprachen».
// Mit Deutsch läuft davon nichts: Die Texte kommen genau so, wie sie in der Quelle stehen.
import {sprache} from './basis.js';
import {ART,STELLE,norm,jederText} from '../sprachen/regeln.mjs';
import {WORTE,ANFANG,KURS} from 'woerterbuch'; // {Deutsch: [Englisch, Französisch]}: die Texte der Vorlagen, und womit die Seiten in bausteine.js beginnen. KURS ist der Grundkurs auf Englisch, der Reihe nach. Macht build.mjs aus den Listen.

const KEY='bb-sprache',LOC={de:'de-CH',en:'en-GB',fr:'fr-CH'};
export const SPRACHEN=[['de','Deutsch'],['en','English'],['fr','Français']];
let war;try{war=localStorage.getItem(KEY);}catch(e){}
export let SP,FR,SCHMAL; // auf ganz schmalen Handys hat «Entraînement» keinen Platz, dort steht «Practice»
const nimm=l=>{SP=LOC[l]?l:'de';FR=SP==='fr';SCHMAL=FR&&innerWidth<350;document.documentElement.lang=LOC[SP];document.getElementById('nav')?.setAttribute('aria-label',SP==='de'?'Reiter':WORTE.Reiter?.[FR?1:0]||'Reiter');};
// Die Sprache wechselt an Ort und Stelle, ohne Neustart: Texte, die schon beim Öffnen fest waren, entstehen neu (sprachen/wechsel.mjs), dann zeichnet app.js die offene Seite nochmals.
const NEU=[];export const neu=f=>{NEU.push(f);};
let danach=()=>{};export const beimWechsel=f=>{danach=f;};
export function waehle(l){if(l===SP||!LOC[l])return;try{localStorage.setItem(KEY,l);}catch(e){}nimm(l);fertig.clear();NEU.forEach(f=>f());danach();}
// Die Buttons dazu: beim Anmelden und im Profil. frei: Sagt sie nein, bleibt alles, wie es ist, zum Beispiel weil im Formular noch etwas nicht gespeichert ist.
export const bindSprache=(frei=()=>true)=>document.querySelectorAll('#app [data-sp]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.sp===SP);b.onclick=()=>frei()&&waehle(b.dataset.sp);});
// Admin, Vorstand, Trainingsordner und Formulare der Coaches sind nur auf Deutsch. Dort bleibt alles deutsch, auch Daten und Meldungen (hilfe.js sagt, wann).
const deutsch=()=>SP==='de'||sprache.deutsch();

// ---- Texte im Programm: t(deutsch, englisch, französisch, Werte …), bei «Lernen» l(deutsch, englisch, Werte …) ----
// Französisch: «jusqu’%1» wird zu «jusqu’au jeu. 6 mai» oder «jusqu’à aujourd’hui», {s} ist die Mehrzahl nach einer Zahl
const setz=(s,v)=>!v.length?s:s.replace(/%(\d)/g,(m,i)=>i>v.length?m:String(v[i-1]));
const mit=(s,v)=>!v.length?s:s.replace(/(jusqu’)?%(\d)/g,(m,bis,i)=>{if(i>v.length)return m;const x=String(v[i-1]);return bis?bis+(/^(aujourd|demain|\d\d?:)/.test(x)?'à ':'au ')+x:x;}).replace(/(\d+)([^\d{}]*)\{s\}/g,(m,n,z)=>n+z+(n>1?'s':''));
export const t=(de,en,fr,...v)=>deutsch()?setz(de,v):mit(FR?fr:en,v),l=(de,en,...v)=>deutsch()?setz(de,v):mit(en,v);

// Was der Verein selbst schreibt, bleibt, wie es ist. Einige Seiten beginnen aber mit einem Text der App (bausteine.js): Solange ihn niemand geändert hat, gibt es ihn auch in anderen Sprachen.
export const anfang=s=>SP==='de'||typeof s!=='string'?s:ANFANG[norm(s)]?.[FR&&!sprache.englisch()?1:0]??s;

// Der Inhalt des Grundkurses (teile/kursdaten.js): In einer anderen Sprache steht dort Englisch, bevor ihn jemand braucht. Diesen Aufruf hängt build.mjs an.
export const kursAufEnglisch=daten=>{let alle;const setz=()=>{if(!alle){if(SP==='de')return;alle=[];let i=0;jederText(daten,(de,x,k)=>{const en=KURS[i++];if(en)alle.push([x,k,de,en]);});}for(const [x,k,de,en] of alle)x[k]=SP==='de'?de:en;};setz();neu(setz);};

// ---- Vorlagen: beim ersten Gebrauch übersetzt, danach gemerkt ----
const fertig=new Map(),LUFT=/^(\s*)([\s\S]*?)(\s*)$/;nimm(war);
{
  // Ist eine Seite deutsch oder «Lernen» englisch, steht das auch im HTML. So spricht ein Vorleser sie richtig aus.
  const seite=document.getElementById('app');new MutationObserver(()=>{const l=SP==='de'?'':sprache.deutsch()?LOC.de:FR&&sprache.englisch()?LOC.en:'';l?seite.lang=l:seite.removeAttribute('lang');}).observe(seite,{childList:true});
  sprache.vorlage=(id,h)=>{
    const art=SP!=='de'&&ART(id);if(!art||art!=='immer'&&sprache.deutsch())return h;
    if(!fertig.has(id)){
      const wo=STELLE(id).filter(o=>o!=='schmal'||SCHMAL),in_=s=>{const k=norm(s),w=wo.map(o=>WORTE[k+'@'+o]).find(Boolean)||WORTE[k];if(!w)return s;
        const x=(art==='lernen'?w[2]||w[0]:w[FR?1:0]).replace(/%%(\w+)%%([^%{]*)\{s\}/g,'%%$1%%$2%%s_$1%%');return s.replace(LUFT,(m,a,_,b)=>a+x+b);};
      fertig.set(id,('>'+h+'<').replace(/>([^<]+)(?=<)/g,(m,s)=>'>'+in_(s)).slice(1,-1).replace(/ (aria-label|placeholder|title|alt)="([^"]+)"/g,(m,a,s)=>` ${a}="${in_(s)}"`));
    }
    return fertig.get(id);
  };
  sprache.fehlt=(k,o)=>SP!=='de'&&k.startsWith('s_')&&+o[k.slice(2)]>1?'s':'';
  sprache.loc=()=>deutsch()?LOC.de:LOC[FR&&sprache.englisch()?'en':SP];
}
