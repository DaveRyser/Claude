// Baut aus app.js, vorlagen.mjs und stil.css eine einzige Datei: ../index.html
import fs from 'node:fs';import {createHash} from 'node:crypto';import {buildSync} from 'esbuild';
process.chdir(import.meta.dirname);
const VERSION=JSON.parse(fs.readFileSync('package.json')).version.split('.')[0],cfg=JSON.parse(fs.readFileSync(process.env.CFG||'config.json'));
const tpl=(await import('./vorlagen.mjs')).default(VERSION,!!cfg.captcha);
const js=buildSync({entryPoints:['app.js'],bundle:true,minify:true,write:false,format:'iife',target:'safari15',define:{CONFIG:JSON.stringify(cfg)}}).outputFiles[0].text.replaceAll('</script','<\\/script');
// Zweites Schutznetz (Content Security Policy): Der Browser führt nur genau dieses eine Skript aus (Prüfsumme) und verbindet nur mit dieser Adresse
// und mit Supabase. Käme trotz allem fremder Code in die Seite, liefe er nicht. Cloudflare ist nur dabei, wenn CAPTCHA eingerichtet ist.
const SB=cfg.url?' '+new URL(cfg.url).origin:'',CF=cfg.captcha?' https://challenges.cloudflare.com':'';
const csp=[`default-src 'none'`,`script-src 'sha256-${createHash('sha256').update(js).digest('base64')}'${CF}`,`style-src 'unsafe-inline'`,`img-src 'self' data: blob:`,`font-src 'self'`,
  `connect-src 'self'${SB}`,`media-src 'self' blob:${SB}`,`worker-src 'self'`,`manifest-src 'self'`,`frame-src ${CF.trim()||"'none'"}`,`object-src 'none'`,`base-uri 'none'`,`form-action 'none'`].join('; ');
const doc=`<!doctype html><html lang="de-CH" data-stand="%%STAND%%"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>Blackbucks</title><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#000000"><meta name="apple-mobile-web-app-title" content="Blackbucks"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-512.png">
<style>${fs.readFileSync('stil.css','utf8')}</style></head>
<body><div id="app"></div><nav id="nav" aria-label="Reiter" hidden></nav><div id="toast" role="status" hidden></div>${Object.entries(tpl).map(([k,h])=>`<template id="tpl-${k}">${h}</template>`).join('\n')}<script>${js}</script></body></html>`;
// die Datei stand-….txt sagt einer offenen App, ob sie noch die neueste ist
const out=process.argv[2]||'..',stand=createHash('sha256').update(doc).digest('hex').slice(0,10);fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync(out))if(/^stand-\w+\.txt$/.test(f))fs.unlinkSync(`${out}/${f}`);
fs.writeFileSync(`${out}/stand-${stand}.txt`,'Daran erkennt die App, ob sie auf dem neuesten Stand ist.\n');
fs.writeFileSync(out+'/index.html',doc.replace('%%STAND%%',()=>stand));
// Hintergrund-Teil für Push-Nachrichten, neben der App
fs.copyFileSync('sw.js',out+'/sw.js');
// die Bilder für Events liegen neben der App. Für einen Test anderswo kommen sie mit.
if(fs.realpathSync(out)!==fs.realpathSync('..'))fs.cpSync('../bilder',out+'/bilder',{recursive:true});
