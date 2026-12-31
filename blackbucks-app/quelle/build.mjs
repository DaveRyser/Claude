// Baut aus app.js, vorlagen.mjs und stil.css eine einzige Datei: ../index.html. Dazu die Ref-App für alle im Ordner daneben: ../../ref-app/
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {build} from 'esbuild';
import {listen,einbauen,woerterbuch,kurs,MODULE} from './sprachen/einbauen.mjs';import {wechsel} from './sprachen/wechsel.mjs';import {bau3d} from './3d/bauen.mjs';
process.chdir(import.meta.dirname);
// Im Profil und unten in der Ref-App stehen die ersten zwei Zahlen, zum Beispiel 3.6
const VERSION=JSON.parse(fs.readFileSync('package.json')).version.split('.').slice(0,2).join('.'),cfg=JSON.parse(fs.readFileSync(process.env.CFG||'config.json')),out=process.argv[2]||'..';
const vorlagen=(await import('./vorlagen.mjs')).default,css=fs.readFileSync('stil.css','utf8'),summe=(t,l)=>createHash('sha256').update(t).digest(l);
const skript=async(entryPoints,mehr={})=>(await build({entryPoints,bundle:true,minify:true,write:false,format:'iife',target:'safari15',...mehr})).outputFiles[0].text.replaceAll('</script','<\\/script');
// Zweites Schutznetz (Content Security Policy): Der Browser führt nur genau dieses eine Skript aus (Prüfsumme) und verbindet nur mit dieser Adresse
// und mit Supabase. Käme trotz allem fremder Code in die Seite, liefe er nicht.
// eigene: Die Vereins-App lädt die Menschen in 3D bei Bedarf nach (3d/film.js). Dafür sind auch Dateien von der eigenen Adresse erlaubt, sonst von nirgends.
const csp=(js,sb='',eigene='')=>[`default-src 'none'`,`script-src ${eigene}'sha256-${summe(js,'base64')}'`,`style-src 'unsafe-inline'`,`img-src 'self' data: blob:`,`font-src 'self'`,
  `connect-src 'self'${sb}`,`media-src 'self' blob:${sb}`,`worker-src 'self'`,`manifest-src 'self'`,`frame-src 'none'`,`object-src 'none'`,`base-uri 'none'`,`form-action 'none'`].join('; ');
const seite=({js,sb,eigene,titel,kopf,stil,koerper,tpl,icon='icon-192.png'})=>`<!doctype html><html lang="de-CH" data-stand="%%STAND%%"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp(js,sb,eigene)}"><title>${titel}</title><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#000000"><meta name="apple-mobile-web-app-title" content="${titel}"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="${icon}">${kopf}
<style>${stil}</style></head>
<body><div id="app"></div>${koerper}<div id="toast" role="status" hidden></div>${Object.entries(tpl).map(([k,h])=>`<template id="tpl-${k}">${h}</template>`).join('\n')}<script>${js}</script></body></html>`;

// ---- Vereins-App ----
{
  // Eine Vorlage, die der Code aufruft und die es nicht gibt, fiele sonst erst auf, wenn jemand genau diese Stelle öffnet
  const tpl=vorlagen(VERSION),fehlt=['app.js',...fs.readdirSync('teile').map(f=>'teile/'+f)].flatMap(f=>[...fs.readFileSync(f,'utf8').matchAll(/\bT\('([\w-]+)'\)/g)].filter(m=>!(m[1] in tpl)).map(m=>`${m[1]} (${f})`));
  if(fehlt.length)throw new Error('Diese Vorlagen fehlen: '+fehlt.join(', '));
  // Drei Sprachen (sprachen/): um jeden Text im Programm, den es in den Listen gibt, kommt ein t(…), und die Texte der Vorlagen kommen als Wörterbuch dazu
  const W=listen(),HILFE=path.resolve('teile/sprache.js'),daten=await import('./teile/kursdaten.js'),namen=Object.keys(daten),sprachen={name:'sprachen',setup(b){
    b.onResolve({filter:/^woerterbuch$/},()=>({path:'woerterbuch',namespace:'sprachen'}));
    b.onLoad({filter:/.*/,namespace:'sprachen'},()=>({contents:`export const WORTE=${JSON.stringify(woerterbuch(tpl,W))},ANFANG=${JSON.stringify(Object.fromEntries([...listen(['anfang.txt'])].map(([k,w])=>[k,[w.en,w.fr]])))},KURS=${JSON.stringify(kurs(namen.map(k=>daten[k])).aus)};`,loader:'js'}));
    b.onLoad({filter:/teile\/kursdaten\.js$/},a=>({contents:fs.readFileSync(a.path,'utf8')+`\nimport {kursAufEnglisch as _k} from ${JSON.stringify(HILFE)};_k([${namen}]);`,loader:'js',resolveDir:path.dirname(a.path)}));
    b.onLoad({filter:/quelle\/(app|teile\/\w+)\.js$/},a=>{const art=MODULE[path.basename(a.path,'.js')];if(!art)return;
      const alt=fs.readFileSync(a.path,'utf8'),neu=wechsel(einbauen(alt,path.basename(a.path),W,{art}),AUSSEN).code;return neu===alt?undefined:{contents:neu+`\nimport {t as _t,l as _l,neu as _neu} from ${JSON.stringify(HILFE)};`,loader:'js',resolveDir:path.dirname(a.path)};});
  }};
  // Was ein Teil beim Öffnen ausrechnet und ein anderer beim Öffnen davon übernimmt, muss beim Wechsel auch dort neu entstehen
  const AUSSEN=new Set();for(let n=-1;n!==AUSSEN.size;){n=AUSSEN.size;for(const [m,art] of Object.entries(MODULE))wechsel(einbauen(fs.readFileSync(m==='app'?'app.js':`teile/${m}.js`,'utf8'),m,W,{art}),AUSSEN).betroffen.forEach(x=>AUSSEN.add(x));}
  if(process.env.ZEIG)console.log([...AUSSEN].join(' '));
  // Was erst bei «Meine Position» und «Allein trainieren» lädt, liegt neben der App. Hinter der Adresse steht eine Prüfsumme, so passen App und Dateien immer zusammen.
  const drei=await bau3d(out+'/3d');
  const js=await skript(['app.js'],{plugins:[sprachen],define:{CONFIG:JSON.stringify(cfg),DREID:JSON.stringify(drei)}}),sb=cfg.url?' '+new URL(cfg.url).origin:'';
  const doc=seite({js,sb,eigene:"'self' ",titel:'Blackbucks',kopf:'<link rel="apple-touch-icon" href="icon-512.png">',stil:css.replaceAll('/*R*/',''),koerper:'<nav id="nav" aria-label="Reiter" hidden></nav>',tpl});
  // die Datei stand-….txt sagt einer offenen App, ob sie noch die neueste ist
  const stand=summe(doc,'hex').slice(0,10);fs.mkdirSync(out,{recursive:true});
  for(const f of fs.readdirSync(out))if(/^stand-\w+\.txt$/.test(f))fs.unlinkSync(`${out}/${f}`);
  fs.writeFileSync(`${out}/stand-${stand}.txt`,'Daran erkennt die App, ob sie auf dem neuesten Stand ist.\n');
  fs.writeFileSync(out+'/index.html',doc.replace('%%STAND%%',()=>stand));
  // Hintergrund-Teil für Push-Nachrichten, neben der App
  fs.copyFileSync('sw.js',out+'/sw.js');
  // die Bilder für Events liegen neben der App. Für einen Test anderswo kommen sie mit.
  if(fs.realpathSync(out)!==fs.realpathSync('..')){fs.cpSync('../bilder',out+'/bilder',{recursive:true});for(const f of ['bilder','haut','drei.js','koerper-mann.json','koerper-frau.json'])fs.cpSync('../3d/'+f,out+'/3d/'+f,{recursive:true});}
}

// ---- Ref-App für alle: der gleiche Code wie im Reiter Ref, ohne Anmeldung und Datenbank, in Rot (refapp/) ----
{
  const ref=path.join(out,'..','ref-app'),ROT='#E1251B';
  // Was teile/refapp.js aus der Vereins-App braucht, kommt hier aus refapp/
  const tausch={name:'tausch',setup(b){b.onResolve({filter:/^\.\.?\/(hilfe|tutorial|app)\.js$/},a=>path.basename(a.importer)==='refapp.js'?{path:path.resolve('refapp',path.basename(a.path))}:undefined);}};
  const js=await skript(['refapp/app.js'],{plugins:[tausch],define:{VERSION:JSON.stringify(VERSION)}});
  if(/supabase|sb_publishable/i.test(js))throw new Error('Die Ref-App für alle darf nichts von der Datenbank enthalten.');
  const tpl=Object.fromEntries(Object.entries(vorlagen(VERSION,true)).filter(([k])=>/^(sheet$|r[ai]-|tutr-)/.test(k)).map(([k,h])=>[k,h.replaceAll('#E4B009',ROT)]));
  const stil=css.split('\n').filter(l=>l.startsWith('/*R*/')).map(l=>l.slice(5)).join('\n').replace('../blackbucks/archivo.woff2','archivo.woff2')+'\n'+fs.readFileSync('refapp/rot.css','utf8');
  const BILDER=['icon-192.png','icon-512.png','icon-maskable-512.png','icon-180.png'];
  // Hinter jedem Icon steht eine Prüfsumme: Ändert sich das Bild, ändert sich die Adresse, und kein Handy nimmt noch das alte aus seinem Speicher.
  const icon=n=>n+'?'+summe(fs.readFileSync('refapp/'+n),'hex').slice(0,8),manifest=BILDER.slice(0,3).reduce((m,n)=>m.replace(`"${n}"`,`"${icon(n)}"`),fs.readFileSync('refapp/manifest.webmanifest','utf8'));
  const doc=seite({js,titel:'Ref-App',kopf:`<link rel="apple-touch-icon" href="${icon('icon-180.png')}">`,icon:icon('icon-192.png'),stil,koerper:'',tpl});
  const rest=['manifest.webmanifest',...BILDER],stand=summe(doc+manifest+BILDER.map(icon).join(),'hex').slice(0,10);
  fs.mkdirSync(ref,{recursive:true});fs.writeFileSync(ref+'/index.html',doc.replace('%%STAND%%',()=>stand));
  fs.writeFileSync(ref+'/manifest.webmanifest',manifest);for(const f of BILDER)fs.copyFileSync('refapp/'+f,ref+'/'+f);fs.copyFileSync('../../blackbucks/archivo.woff2',ref+'/archivo.woff2');
  fs.writeFileSync(ref+'/sw.js',fs.readFileSync('refapp/sw.js','utf8').replace("'ref-app-%%STAND%%',DATEIEN=%%DATEIEN%%",()=>`'ref-app-${stand}',DATEIEN=${JSON.stringify(['./','archivo.woff2',...rest])}`));
}
