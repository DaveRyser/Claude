// Stimmt der Grundkurs in sich? Lektionen, Begriffe, Routen, Strafen wie in der Ref-App, und jeder Spielzug, jede Coverage und jede Zone: zehn Leute, Abstände, Blitz, Ball, Blick.
import {readFileSync} from 'node:fs';
globalThis.document={querySelector:()=>null}; // gezeichnet wird erst im Browser, das prüft test/kurs.py
const {LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,OFFENSE,DEFENSE,ZONEN,FILM,SPIELZUEGE,BEGRIFFE}=await import('../teile/kursdaten.js'),{ort,ball,schaut,kurz,haende,ziel,mini,RAEUME,BLICKE}=await import('../teile/brett.js');
let n=0,schlecht=0;const ok=(was,gut,info='')=>{n++;if(!gut){schlecht++;console.log('FEHLT',was,info);}};
const steigt=l=>l.every((x,i)=>!i||x>l[i-1]),weit=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),ZAHL=['Null','Ein','Zwei','Drei','Vier','Fünf','Sechs','Sieben','Acht','Neun','Zehn','Elf','Zwölf','Dreizehn','Vierzehn','Fünfzehn'],ZUEGE=SPIELZUEGE.flatMap(g=>g[2]);

// ---- Lektionen: Der Schlüssel steht in der Datenbank, tick_step nimmt nur a bis z und 0 bis 9, höchstens 20 Zeichen ----
const K=LEKTIONEN.map(l=>l[0]),M=K.indexOf('spielzuege');
ok('vierzehn Lektionen, die letzten sind Spielzüge und Begriffe, jede anders',K.length===14&&new Set(K).size===14&&K.slice(M).join()==='spielzuege,begriffe',K);
ok('Schlüssel passen in die Datenbank',K.every(k=>/^[a-z0-9]{1,20}$/.test('kurs'+k)),K);
ok('jede Lektion hat eine Seite und beginnt mit einem Satz',K.slice(0,M).every(k=>SEITEN[k]?.[0]?.[0]==='lead')&&Object.keys(SEITEN).length===M);
ok('jeder Verweis führt zu etwas, das es gibt',Object.values(SEITEN).flat().filter(t=>t[0]==='zu').every(t=>K.includes(t[1])));
// Flaggengurt und Mundschutz nimmt der Verein mit: auf keiner Packliste, gesagt wird es bei «Material». Bei «Gameday» steht davon nichts, auch nichts von der Lizenz
ok('Gameday: kein Gurt, kein Mundschutz, keine Lizenz',!/Gurt|Mundschutz|Lizenz/i.test(JSON.stringify(SEITEN.gameday))&&/nur der QB oder der Defense Captain/.test(JSON.stringify(SEITEN.gameday)));
for(const [art,titel,html] of SEITEN.material)if(art==='karte'&&/Muss dabei sein|Fürs erste Training/.test(titel))ok(`${titel}: Gurt und Mundschutz bringt niemand selber mit`,!/<li>(?:(?!<\/li>).)*(Gurt|Mundschutz)(?:(?!<\/li>).)*<\/li>/i.test(html.replace(/Flaggengurt und Mundschutz nehmen wir[^<.]* mit\./g,''))&&/Flaggengurt und Mundschutz nehmen wir/.test(html),html);
// Videos und Bilder hängen am Schlüssel der Karte, er steht in der Datenbank (Schritt 31). Ändert er sich, fehlen sie. Darum stehen hier alle.
const PUNKTE=Object.values(SEITEN).flat().filter(t=>t[0]==='karte'&&t[3]).map(t=>t[3]);
ok('jeder Oberpunkt bei Technik und Material hat seinen Schlüssel, und der bleibt gleich',PUNKTE.join()==='material-dabei,material-weg,material-training,technik-flagge,technik-fangen,technik-werfen,technik-snappen,technik-handoff,technik-rueckwaerts'&&['technik','material'].every(k=>SEITEN[k].every(t=>t[0]!=='karte'||t[3]?.startsWith(k+'-'))),PUNKTE);
const sub=k=>LEKTIONEN.find(l=>l[0]===k)[2];
ok('die Zahlen in der Übersicht stimmen',sub('routen').startsWith(ZAHL[ROUTEN.length]+' ')&&sub('offense').startsWith(ZAHL[OFFENSE.length]+' ')&&sub('defense').startsWith(ZAHL[DEFENSE.length]+' ')&&sub('spielzuege').startsWith(ZAHL[ZUEGE.length]+' '),[ROUTEN.length,OFFENSE.length,DEFENSE.length,ZUEGE.length]);
ok('auch in den Verweisen',Object.values(SEITEN).flat().filter(t=>t[1]==='spielzuege').every(t=>t[3].startsWith(ZAHL[ZUEGE.length]+' ')));
const alles=JSON.stringify([LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,DEFENSE,ZONEN,FILM,SPIELZUEGE,BEGRIFFE]);
// Gemeint ist immer die Line of Scrimmage, also steht sie auch so da. Nur die Refs sagen in der Liste der Fouls Scrimmage Line
ok('immer Line of Scrimmage, nie nur Line',!/(?<!Scrimmage )\bLine\b(?! of Scrimmage)/.test(alles)&&SEITEN.spiel.some(t=>t[1]==='Line of Scrimmage'),alles.match(/.{30}(?<!Scrimmage )\bLine\b(?! of Scrimmage).{20}/)?.[0]);
ok('Schweizer Schreibweise, keine Platzhalter',!/ß|%%|[–—]|undefined/.test(alles),alles.match(/.{20}(ß|%%|[–—]|undefined).{20}/)?.[0]);

// ---- Begriffe ----
const G=BEGRIFFE.map(b=>b[0]);ok('Begriffe nach dem Alphabet, keiner doppelt',new Set(G).size===G.length&&G.every((g,i)=>!i||G[i-1].localeCompare(g,'de')<0),G.find((g,i)=>i&&G[i-1].localeCompare(g,'de')>=0));

// ---- Routen: neun, alle beginnen am gleichen Ort und bleiben im Bild. Die Distanz im Text ist auch die im Bild ----
ok('neun Routen',ROUTEN.length===9&&new Set(ROUTEN.map(r=>r[0])).size===9);
for(const [name,text,,w] of ROUTEN){
  ok(name+' beginnt aussen auf der Line of Scrimmage und bleibt im Bild',w[0].join()==='7,0'&&w.every(([x,y])=>x>=1&&x<=24&&y>=0&&y<=22),w);
  const m=text.match(/Etwa (\d+) Yards/);if(m)ok(name+': Distanz wie im Text',Math.abs(w[1][1]-m[1])<=.6,w[1]);
  const seite=Math.sign(w.at(-1)[0]-w[1][0]);if(/nach aussen/.test(text))ok(name+' geht nach aussen',seite<0);if(/nach innen/.test(text))ok(name+' geht nach innen',seite>0);
}

// ---- Strafen: gleich wie in der Liste der Ref-App ----
const ref=[...readFileSync(new URL('../teile/refapp.js',import.meta.url),'utf8').matchAll(/^ {2}\['(10|5l|5|lt)','[^']*','((?:[^'\\]|\\.)*)','((?:[^'\\]|\\.)*)'/gm)].map(m=>[m[1],(m[2]+' '+m[3]).toLowerCase()]);
ok('Liste der Ref-App gefunden',ref.length>25,ref.length);
const ANDERS={'Zu spät geworfen':'passverzögerung','Falsches Blitzsignal':'blitzer-signal'},ART={'10':/^10 \+ (LOD|AFD)$/,'5l':/^5 \+ LOD$/,'5':/^5$/,'lt':/^LOD$/};
for(const [art,wer,liste] of SEITEN.strafen)if(art==='strafen')for(const [name,yards] of liste){const f=ref.find(r=>r[1].includes(ANDERS[name]||name.toLowerCase()));ok(`Strafe ${wer}: ${name}`,f&&ART[f[0]].test(yards)&&(f[0]!=='10'||yards.endsWith(wer==='Offense'?'LOD':'AFD')),[yards,f]);}

// ---- Spielzüge, Coverages und Zonen ----
ok('die Sektion enthält auch die vier Spielzüge der Lektion Offense, keinen doppelt',OFFENSE.every(p=>ZUEGE.includes(p))&&new Set(ZUEGE.map(p=>p.n)).size===ZUEGE.length&&ZUEGE.every(p=>p.k&&p.k.length<=42&&p.d.endsWith('.')&&mini(p).includes('<svg')),ZUEGE.map(p=>p.k?.length));
for(const p of [...SPIELZUG,...ZUEGE,...DEFENSE,...ZONEN,...FILM]){
  const N=p.n+(p.u?' '+p.u:''),k=Object.keys(p.f),o=k.filter(x=>p.f[x][0]==='o'),d=k.filter(x=>p.f[x][0]==='d'),t0=(haende(p)[0]||p.wurf)[0],wo=(x,t)=>ort(p.f[x][2],t);
  ok(N+': fünf gegen fünf, mit QB und Center',o.length===5&&d.length===5&&o.includes('QB')&&o.includes('C'),k);
  ok(N+': Wege beginnen bei 0, laufen vorwärts und bleiben im Bild',k.every(x=>{const w=p.f[x][2];return w[0][0]===0&&steigt(w.map(q=>q[0]))&&w.every(([,x,y])=>x>=1&&x<=24.5&&y>=-7&&y<=16.2);}));
  ok(N+': Schritte in der richtigen Reihenfolge',p.ph.length>=3&&p.ph.length<=5&&steigt(p.ph.map(e=>e[1]))&&p.ph.at(-1)[1]<=p.ende&&p.ph.every(e=>e[0]&&e[0].length<=11&&/[.?]$/.test(e[2])),p.ph.map(e=>e[1]));
  let nah=[9],aus=false,vorSnap=true,frueh=true,bewegt=new Set(),vor=true;const blitz=d.filter(x=>p.f[x][2].some(q=>q[2]<0));
  for(let i=0;i<=p.ende*50;i++){
    const t=i/50,[bx,by]=ball(p,t);if(bx<.6||bx>24.4||by<-7.5||by>16.5)aus=[bx,by,t];for(let a=0;a<k.length;a++)for(let b=a+1;b<k.length;b++){const w=weit(wo(k[a],t),wo(k[b],t));if(w<nah[0])nah=[+w.toFixed(2),k[a]+k[b],t];}
    if(t<=1.5){if(o.some(x=>wo(x,t)[1]>=0)||d.some(x=>wo(x,t)[1]<=0))vorSnap=false;for(const x of o)if(weit(wo(x,t),p.f[x][2][0].slice(1))>.01){bewegt.add(x);if(wo(x,t+.02)[1]>wo(x,t)[1]+1e-6)vor=false;}if(blitz.some(x=>wo(x,t)[1]<=7))frueh=false;}
    else if(t<t0&&d.some(x=>!blitz.includes(x)&&wo(x,t)[1]<=0))vorSnap=false;
  }
  ok(N+': niemand rennt durch jemanden hindurch',nah[0]>=1.1,nah);ok(N+': der Ball ist immer ganz im Bild',!aus,aus);
  ok(N+': beim Snap ist jedes Team auf seiner Seite, vor dem Pass ist nur über der Line of Scrimmage, wer blitzt',vorSnap);
  ok(N+': höchstens eine Person ist vor dem Snap in Bewegung, und nie nach vorne',bewegt.size<=1&&vor,[...bewegt]);
  ok(N+': wer blitzt, steht mehr als 7 Yards weg und zeigt es im Text',frueh&&blitz.length<=2&&(!!blitz.length===!/ohne Blitz/.test(N)),blitz);
  if(p.k)ok(N+': der Blitzer hat freie Bahn',o.filter(x=>x!=='QB').every(x=>{for(let t=1.5;t<Math.min(t0,4);t+=.05)for(const b of blitz){const [bx,by]=wo(b,t),[x0,y0]=wo(x,t),[qx,qy]=wo('QB',t),l=Math.hypot(qx-bx,qy-by),u=((x0-bx)*(qx-bx)+(y0-by)*(qy-by))/l;if(u>0&&u<3&&Math.abs((x0-bx)*(qy-by)-(y0-by)*(qx-bx))/l<1)return false;}return true;}));
  // Ball: liegt bis zum Snap auf der Line of Scrimmage, geht zum QB, nur ein Vorwärtspass von dahinter, und zwar nach weniger als 7 Sekunden
  ok(N+': Ball',weit(ball(p,1),[12.5,-.1])<.01&&weit(ball(p,1.95),wo('QB',1.95))<1.6&&t0-1.5<7&&(p.hand?haende(p).every(([t,x],i,l)=>{const von=i?l[i-1][1]:'QB';return o.includes(x)&&wo(von,t)[1]<0&&wo(x,t)[1]<0&&weit(wo(von,t),wo(x,t))<2;})&&JSON.stringify(haende(p))===JSON.stringify(haende(p)):p.wurf[1]>t0&&k.includes(p.wurf[2])&&wo('QB',t0)[1]<0));
  const hat=ziel(p);
  if(p.pull){const [t,w]=p.pull,y=wo(hat,t)[1],text=p.ph.at(-1)[2];ok(N+': die Flagge zieht jemand aus der Defense, der auch dort ist',d.includes(w)&&t>(p.wurf?p.wurf[1]:t0)&&weit(wo(w,t),wo(hat,t))<2.3,weit(wo(w,t),wo(hat,t)));const m=text.match(/(\d+) Yards gewonnen/);if(m)ok(N+': so viele Yards wie im Text',Math.abs(y-m[1])<.6,y);}
  else if(p.punkt)ok(N+': gefangen in der Endzone',o.includes(hat)&&p.ziel===5&&wo(hat,p.wurf[1])[1]>p.ziel+.5&&wo(hat,p.ende)[0]<24&&/1 Punkt/.test(p.ph.at(-1)[2]));
  else ok(N+': ohne Pull fängt die Defense den Ball',d.includes(hat)&&/Interception|fängst|vor dem Receiver/.test(p.ph.at(-1)[2]));
  if(p.karte)zone(p,N,wo);
  if(!p.rolle)continue;
  const R=Object.keys(p.rolle);
  ok(N+': alle Positionen haben Titel, Blick, Aufgabe und Fehler',R.length===5&&R.every(x=>p.f[x]&&p.rolle[x].length===4&&p.rolle[x].every(s=>s.length>1)&&p.rolle[x].slice(1).every(s=>s.endsWith('.')))&&R.every(x=>p.f[x][0]===p.f[R[0]][0])&&R.includes(p.start),R);
  ok(N+': jede Position heisst auf dem Button anders',new Set(R.map(x=>kurz(p,x))).size===R.length,R.map(x=>kurz(p,x)));
  ok(N+': jede Position schaut immer irgendwohin, nie auf sich selbst',R.every(x=>p.blick[x]?.[0][0]===0&&steigt(p.blick[x].map(e=>e[0]))&&p.blick[x].every(e=>e[1]==='ball'||p.f[e[1]]&&e[1]!==x)&&[0,2,p.ende].every(t=>schaut(p,x,t))));
}
// Die Zonen: fünf Schritte, und was im Text steht, ist auch das, wohin die blaue Linie zeigt
function zone(p,N,wo){
  const G=p.start,[x,y,b,h]=RAEUME[p.zonen][p.zone],drin=t=>{const [u,v]=wo(G,t);return u>=x-.3&&u<=x+b+.3&&v>=y-1&&v<=y+h;},WER={QB:'QB',C:'Center',S:'Slot',ball:'Ball',X:'Receiver links',Z:'Receiver aussen'};
  ok(N+': fünf Schritte mit Ort und Anleitung',p.ph.length===BLICKE.length&&p.ph.every(e=>e.length===5&&/\.$/.test(e[4]))&&p.ph.map(e=>e[0]).join()==='Vorher,Snap,Suchen,Wurf,Ball',p.ph.map(e=>e[0]));
  ok(N+': der Blick im Text ist der im Bild',p.ph.every(e=>WER[schaut(p,G,e[1])]===e[3]),p.ph.map(e=>[e[3],schaut(p,G,e[1])]));
  ok(N+': beim Snap und beim Wurf geht der Blick zum QB',schaut(p,G,p.ph[1][1])==='QB'&&schaut(p,G,p.wurf[0])==='QB'&&p.ph[3][1]<=p.wurf[0]&&p.ph[4][1]===p.wurf[1]);
  ok(N+': bis zum Wurf bleibt sie in ihrem Raum',[0,.5,1].every(u=>drin(1.5+(p.wurf[0]-1.5)*u))&&p.f[G][0]==='d',[wo(G,0),wo(G,p.wurf[0])]);
  ok(N+': der QB schaut zu Leuten auf dem Feld, beim Wurf zum Ziel',p.qb[0][0]===0&&steigt(p.qb.map(e=>e[0]))&&p.qb.every(e=>p.f[e[1]]&&e[1]!=='QB')&&(p.f[ziel(p)][0]==='d'||p.qb.at(-1)[1]===ziel(p)));
  ok(N+': Raum, zwei auf einmal, Fehler',p.karte.length===3&&p.karte.every(k=>k[1].endsWith('.')));
}
// Film: dreimal genau der gleiche Spielzug, zuerst schaut man auf den Ball, dann auf eine Person, dann auf die ganze Defense. Ein Durchgang beginnt vor dem Snap
ok('Film: dreimal der gleiche Spielzug, jedes Mal mit anderem Blick',FILM.length===3&&FILM.every(p=>p.f===OFFENSE[0].f&&p.still===0&&p.ph[0][1]===0&&!p.rolle&&!p.karte&&!p.k)&&FILM[0].fokus.join()==='ball'&&FILM[1].fokus.length===1&&FILM[1].f[FILM[1].fokus[0]][0]==='o'&&FILM[2].fokus.length===5&&FILM[2].fokus.every(k=>FILM[2].f[k][0]==='d')&&/zuerst den Ball, dann eine Person, dann die Defense/.test(JSON.stringify(SEITEN.film)));
ok('die fünf Zonen: jede anders',new Set(ZONEN.map(z=>z.n)).size===5&&new Set(ZONEN.map(z=>z.zonen+'/'+z.zone)).size===5);
ok('die vier Coverages: Man ohne Raum, dann 1, 2 und 3 tief',DEFENSE.map(p=>p.zonen||0).join()==='0,1,2,3');
console.log(schlecht?`${schlecht} von ${n} FEHLT`:`ok   Grundkurs: Lektionen, Begriffe, Routen, Strafen, Spielzüge und Zonen stimmen in sich (${n} Prüfungen)`);process.exit(schlecht?1:0);
