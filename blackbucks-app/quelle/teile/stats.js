// Stats aus einem Text lesen: selbst geschrieben («#7 Muster 2 TD, 1 XP1, 4 Flag Pulls») oder der Spielbericht aus der Ref-App.
// Reine Textarbeit, ohne Seite und ohne Datenbank. Was sie nicht versteht, meldet sie, statt es wegzulassen. Geprüft in test/stats.mjs.

// Was zählt, in der Reihenfolge der Kacheln: Kürzel, Name in der Einzahl und Mehrzahl, Punkte
export const ARTEN=[['td','TD','TD',6],['xp1','XP 1','XP 1',1],['xp2','XP 2','XP 2',2],['int','INT','INT',0],['flag','Flag Pull','Flag Pulls',0],['sack','Sack','Sacks',0],['saf','Safety','Safetys',2]];
const WERT=Object.fromEntries(ARTEN.map(([k,,,p])=>[k,p]));
export const punkte=s=>Object.entries(s).reduce((n,[k,x])=>n+(WERT[k]||0)*x,0);
// Für die besten drei zählt auch die Verteidigung: Angriff wie auf der Anzeigetafel, dazu INT 3, Sack 2 und Flag Pull 1.
export const NOTE={td:6,xp1:1,xp2:2,saf:2,int:3,sack:2,flag:1};
export const note=s=>Object.entries(NOTE).reduce((n,[k,w])=>n+(s[k]||0)*w,0);
// Die besten drei einer Liste von Leuten mit ihren Stats. Liegen auf Platz 3 mehrere gleichauf, sind alle dabei. Wer nichts hat, kommt nicht vor.
export function beste(l){
  const a=l.map(p=>({...p,n:note(p)})).filter(p=>p.n>0).sort((x,y)=>y.n-x.n||y.td-x.td||y.int-x.int||x.name.localeCompare(y.name,'de'));
  return a.map(p=>({...p,platz:1+a.filter(q=>q.n>p.n).length})).filter(p=>p.platz<=3);
}
export const wort=(k,n)=>{const a=ARTEN.find(x=>x[0]===k);return `${n} ${n===1?a[1]:a[2]}`;};

// ---- Wörter, unter denen die sieben Arten vorkommen. Länger vor kürzer. ----
const EX='(?:xps?|pats?|extra ?-?punkte?)';
const WORT=[['xp2',EX+'[ -]?2'],['xp1',EX+'(?:[ -]?1)?'],['td','(?:tds?|touch ?-?downs?)'],['int','(?:ints?|interceptions?)'],['flag','(?:flag ?-?pulls?|flaggen?|flags?|pulls?)'],['sack','sacks?'],['saf','(?:safet(?:y|ys|ies)|saf)']];
const ENDE='(?![\\p{L}\\p{N}])',ALLE='(?:'+WORT.map(w=>w[1]).join('|')+')';
const RX=WORT.map(([k,w])=>[k,new RegExp('^(?:(\\d{1,3}) ?(?:[x×] ?(?!p))?)?'+w+ENDE,'iu')]);
// «1 xp 2 td»: Gehört die 2 zum XP oder zum TD? Das kann niemand wissen, darum nachfragen.
const UNKLAR=new RegExp('^(?:\\d{1,3} ?)?'+EX+' [12] '+ALLE+ENDE,'iu');
const GEWORFEN=/^(?:geworfen|wurf|würfe|thrown|passing)(?![\p{L}])[ :]*/iu,EGAL=/^\d* ?(?:punkte?|pkte?|points?)(?![\p{L}])/iu;
const NUR_WORT=new RegExp('(?:^| )('+ALLE+'|geworfen)$','iu');
const glatt=s=>s.replace(/[\u00a0\u2007\u202f\t]/g,' ').replace(/[\u200b-\u200d\ufeff\u2060]/g,'').replace(/＃/g,'#').replace(/\r\n?/g,'\n');
const putz=s=>s.replace(/^[\s,:;.·•|/&+=()[\]«»"“”*_–—-]+|[\s,:;.·•|/&+=()[\]«»"“”*_–—-]+$/g,'').replace(/\s+/g,' ');

// Ein Stück wie «2TD», «1 xp2», «5 flagpulls» oder, wenn das Komma fehlt, mehrere hintereinander
function stueck(t,p,unklar){
  let s=putz(t);
  while(s){
    if(EGAL.test(s)){s=putz(s.replace(EGAL,''));continue;}
    if(GEWORFEN.test(s)){p.wirft=true;s=putz(s.replace(GEWORFEN,''));continue;}
    if(UNKLAR.test(s))return void unklar.push(s);
    const hit=RX.map(([k,r])=>[k,r.exec(s)]).find(x=>x[1]);if(!hit)return void unklar.push(s);
    const [k,m]=hit;let rest=putz(s.slice(m[0].length));
    // Geworfene TD und XP sind keine der sieben Arten. INT, Flag Pull, Sack und Safety kann man nicht werfen.
    const wirft=['td','xp1','xp2'].includes(k)&&(p.wirft||GEWORFEN.test(rest));if(!['td','xp1','xp2'].includes(k))p.wirft=false;
    if(!p.wirft&&wirft)rest=putz(rest.replace(GEWORFEN,''));
    const n=m[1]===undefined?1:+m[1];if(n)(wirft?p.w:p.s)[k]=((wirft?p.w:p.s)[k]||0)+n;
    s=rest;
  }
}
const neu=(nr,name)=>({nr,name,s:{},w:{},unklar:[]});
const liste=(t,p)=>{for(const teil of t.split(/[\n;]/)){p.wirft=false;for(const x of teil.replace(/(^|[^\p{L}])und(?![\p{L}])/giu,'$1,').split(/[,·•|/&+]|\.(?=\s|$)/))stueck(x,p,p.unklar);}delete p.wirft;return p;};

// Selbst geschrieben: jede Person beginnt mit #Nummer, ohne Nummer mit #Name. heisst(nr,wort): gehört dieses Wort zum Namen der Person mit dieser Nummer?
function frei(t,heisst,leute,unklar){
  const teile=t.split(/(?=#\s?[\d\p{L}])/u);
  for(const x of teile){
    const m=/^#\s?(?:(\d{1,3})(?!\d)|(?=\p{L}))/u.exec(x);
    if(!m){const r=putz(x);if(r)unklar.push(r);continue;}
    const nr=m[1]?+m[1]:null;let rest=x.slice(m[0].length).replace(/^[ .:–—-]+/,'');
    // Der Name reicht bis zur ersten Zahl oder bis zum ersten Trennzeichen
    let name=/^[^\d,;:·•|\n#(]*/.exec(rest)[0];rest=rest.slice(name.length);name=putz(name);
    // «#7 Muster Safety» ohne Zahl: das letzte Wort ist eine Art. Heisst jemand wirklich so, ist es ein Name, ebenso bei «#7 Sack 2 TD».
    for(let w;(w=NUR_WORT.exec(name))&&!heisst(nr,w[1])&&!(name===w[1]&&/^\d/.test(rest));){rest=w[1]+(/^geworfen$/i.test(w[1])?' ':',')+rest;name=putz(name.slice(0,name.length-w[1].length));}
    leute.push(liste(rest,neu(nr,name)));
  }
}
// Zeilen aus dem Spielbericht: «#7 Muster: 1 TD · 1 INT, 6 Punkte; Geworfen: 1 TD; 2 Fouls». Fouls zählt die App nicht.
function ausBericht(zeilen,leute,ohne){
  for(const z of zeilen){
    const m=/^(?:#(\d{1,3}) ?)?(.*?): (.*)$/.exec(z);if(!m)continue;
    const p=liste(m[3].replace(/(?:^|; )\d+ Fouls?(?=;|$)/g,''),neu(m[1]?+m[1]:null,putz(m[2])));
    if(!m[1]&&m[2]==='Ohne Nummer und Name'){ohne.push(p);continue;}
    leute.push(p);
  }
}
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/([aou])e/g,'$1').replace(/[^a-z0-9]+/g,' ').trim();
const nah=(a,b)=>{ // höchstens ein Tippfehler
  if(Math.abs(a.length-b.length)>1)return false;let i=0;while(i<a.length&&a[i]===b[i])i++;let x=a.length-1,y=b.length-1;while(x>=i&&y>=i&&a[x]===b[y]){x--;y--;}return x-i<1&&y-i<1;};
// Passt der geschriebene Name zu einem Mitglied? Vorname, Nachname, Anfang davon oder ein kleiner Tippfehler genügt.
export function passt(a,b){
  const A=norm(a).split(' ').filter(Boolean),B=norm(b).split(' ').filter(Boolean);if(!A.length)return true;
  return A.some(x=>B.some(y=>x===y||x.length>=3&&y.startsWith(x)||y.length>=3&&x.startsWith(y)||x.length>=4&&y.length>=4&&nah(x,y)));
}
const dazuzaehlen=(d,p)=>{if(p.name.length>d.name.length)d.name=p.name;for(const f of ['s','w'])for(const k in p[f])d[f][k]=(d[f][k]||0)+p[f][k];d.unklar.push(...p.unklar);return d;};
const kopie=p=>({...p,s:{...p.s},w:{...p.w},unklar:[...p.unklar]});
// Dieselbe Person mehrmals wird zusammengezählt: gleiche Nummer und gleicher Name, oder nur die Nummer nochmals
function zusammen(l){
  const out=[];
  for(const p of l){const d=out.find(q=>q.nr===p.nr&&(norm(p.name)===norm(q.name)||p.nr!=null&&(!q.name||!p.name)));if(d)dazuzaehlen(d,p);else out.push(kopie(p));}
  return out;
}
// Ergebnis: bericht (Namen und Resultat beider Teams, oder null), seiten a und b mit Leuten, und was unklar blieb.
// Beim eigenen Text gibt es nur eine Seite, sie steht in a.
export function lies(text,heisst=()=>false){
  const t=glatt(String(text||'')),z=t.split('\n').map(x=>x.trim()),unklar=[];
  const kopf=z.map(x=>/^(.*) \(Home\) (\d{1,3}) : (\d{1,3}) (.*) \(Away\)$/.exec(x)).find(Boolean),titel=/^Stats (.*) \((Home|Away)\)$/;
  if(!kopf&&!z.some(x=>titel.test(x))){
    const leute=[];frei(t,heisst,leute,unklar);return {bericht:null,a:{leute:zusammen(leute),ohne:[]},b:null,unklar};
  }
  const seite={a:{zeilen:[],leute:[],ohne:[]},b:{zeilen:[],leute:[],ohne:[]}},namen={a:kopf?.[1]||'',b:kopf?.[4]||''},fremd=[];let jetzt=null;
  for(const x of z){
    const m=titel.exec(x);if(m){jetzt=m[2]==='Home'?'a':'b';namen[jetzt]||=m[1];continue;}
    if(!x){jetzt=null;continue;}
    if(jetzt&&/^(?:#\d{1,3} ?)?.*?: ./.test(x)){seite[jetzt].zeilen.push(x);continue;}
    // Kopf, Halbzeiten und das Protokoll stehen auch in den Stats, die braucht es nicht doppelt
    if(/ \(Home\) \d+ : \d+ .* \(Away\)$/.test(x)||/Spielbericht vom /.test(x)||/^\d\. Halbzeit$/.test(x)||/^\d{1,3}:\d\d /.test(x))continue;
    fremd.push(x);
  }
  // Was jemand von Hand dazugeschrieben hat, gehört zum eigenen Team
  const dazu=[];frei(fremd.join('\n'),heisst,dazu,unklar);
  for(const k of ['a','b']){const s=seite[k];ausBericht(s.zeilen,s.leute,s.ohne);s.leute=zusammen([...s.leute,...dazu]);delete s.zeilen;}
  return {bericht:{a:namen.a||'Team A',b:namen.b||'Team B',pa:kopf?+kopf[2]:null,pb:kopf?+kopf[3]:null},a:seite.a,b:seite.b,unklar};
}

// Wem gehören die Stats? Die Nummer entscheidet, der Name muss dazu passen. Sonst fragt die App nach: wer null, warum steht in grund.
export function wem(p,leute){
  // Steht der ganze Name da, genau wie in der App, und hat ihn nur eine Person mit dieser Nummer, ist alles klar
  const ganz=leute.filter(x=>x.number==p.nr&&p.name&&norm(x.name)===norm(p.name));if(ganz.length===1)return {wer:ganz[0].id};
  const nr=p.nr==null?[]:leute.filter(x=>x.number===p.nr),name=p.name?leute.filter(x=>passt(p.name,x.name)):[];
  if(nr.length===1&&passt(p.name,nr[0].name))return {wer:nr[0].id};
  if(nr.length>1){const l=p.name?nr.filter(x=>passt(p.name,x.name)):[];return l.length===1?{wer:l[0].id}:{wer:null,grund:'mehrere',zuerst:nr.map(x=>x.id)};}
  if(p.nr==null)return name.length===1?{wer:name[0].id}:{wer:null,grund:name.length?'mehrere':'niemand',zuerst:name.map(x=>x.id)};
  return {wer:null,grund:nr.length?'name':'nummer',zuerst:[...nr,...name].map(x=>x.id)};
}
// Alle Leute aus dem Text auf einmal. Wer mehrmals vorkommt, auch verschieden geschrieben («#7 Lea», «#7 Muster»), steht danach nur einmal da.
export function zuordnen(l,leute){
  const out=[];
  for(const p of l){const z=wem(p,leute),d=z.wer&&out.find(x=>x.wer===z.wer);if(d)dazuzaehlen(d.p,p);else out.push({p:kopie(p),...z});}
  return out;
}
// Gespeicherte Stats wieder als Text, zum Ändern. Vom Namen bleiben nur Buchstaben, denn bei Ziffern, Kommas und Klammern hört ein Name beim Lesen auf.
const rein=n=>n.replace(/[^\p{L}\p{M}.'’-]+/gu,' ').trim();
export const alsText=(stats,leute)=>stats.map(s=>{const p=leute.find(x=>x.id===s.id),l=ARTEN.filter(([k])=>s[k]).map(([k,e,m])=>`${s[k]} ${(s[k]===1?e:m).replace('XP ','XP')}`);
  return `#${p?.number!=null?p.number+' ':''}${p?rein(p.name):''} ${l.join(', ')}`;}).join('\n');
