// Stimmt der Grundkurs in sich? Lektionen, Quiz, Begriffe, Routen, Strafen wie in der Ref-App, und jeder Spielzug: zehn Leute, Abstände, Blitz, Ball, Blick.
import {readFileSync} from 'node:fs';
globalThis.document={querySelector:()=>null}; // gezeichnet wird erst im Browser, das prüft test/kurs.py
const {LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,OFFENSE,DEFENSE,QUIZ,BEGRIFFE}=await import('../teile/kursdaten.js'),{ort,ball,schaut,kurz}=await import('../teile/brett.js');
let n=0,schlecht=0;const ok=(was,gut,info='')=>{n++;if(!gut){schlecht++;console.log('FEHLT',was,info);}};
const steigt=l=>l.every((x,i)=>!i||x>l[i-1]),weit=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),ZAHL=['Null','Ein','Zwei','Drei','Vier','Fünf','Sechs','Sieben','Acht','Neun','Zehn'];

// ---- Lektionen: Der Schlüssel steht in der Datenbank, tick_step nimmt nur a bis z und 0 bis 9, höchstens 20 Zeichen ----
const K=LEKTIONEN.map(l=>l[0]);
ok('zwölf Lektionen, jede anders',K.length===12&&new Set(K).size===12&&K.slice(10).join()==='quiz,begriffe',K);
ok('Schlüssel passen in die Datenbank',K.every(k=>/^[a-z0-9]{1,20}$/.test('kurs'+k)),K);
ok('zehn Lektionen haben eine Seite, jede beginnt mit einem Satz',K.slice(0,10).every(k=>SEITEN[k]?.[0]?.[0]==='lead')&&Object.keys(SEITEN).length===10);
const sub=k=>LEKTIONEN.find(l=>l[0]===k)[2];
ok('die Zahlen in der Übersicht stimmen',sub('routen').startsWith(ZAHL[ROUTEN.length]+' ')&&sub('offense').startsWith(ZAHL[OFFENSE.length]+' ')&&sub('defense').startsWith(ZAHL[DEFENSE.length]+' ')&&sub('quiz').startsWith(QUIZ.length+' '),[ROUTEN.length,OFFENSE.length,DEFENSE.length,QUIZ.length]);
const alles=JSON.stringify([LEKTIONEN,SEITEN,ROUTEN,SPIELZUG,OFFENSE,DEFENSE,QUIZ,BEGRIFFE]);
ok('Schweizer Schreibweise, keine Platzhalter',!/ß|%%|[–—]|undefined/.test(alles),alles.match(/.{20}(ß|%%|[–—]|undefined).{20}/)?.[0]);

// ---- Quiz und Begriffe ----
QUIZ.forEach(([f,a,r,e],i)=>ok('Quiz '+(i+1),f.endsWith('?')&&a.length===3&&new Set(a).size===3&&r>=0&&r<3&&e.length>20,f));
ok('die richtige Antwort steht nicht immer am gleichen Ort',[0,1,2].every(j=>QUIZ.filter(q=>q[2]===j).length>=4),[0,1,2].map(j=>QUIZ.filter(q=>q[2]===j).length));
const G=BEGRIFFE.map(b=>b[0]);ok('Begriffe nach dem Alphabet, keiner doppelt',new Set(G).size===G.length&&G.every((g,i)=>!i||G[i-1].localeCompare(g,'de')<0),G.find((g,i)=>i&&G[i-1].localeCompare(g,'de')>=0));

// ---- Routen: neun, alle beginnen am gleichen Ort und bleiben im Bild. Die Distanz im Text ist auch die im Bild ----
ok('neun Routen',ROUTEN.length===9&&new Set(ROUTEN.map(r=>r[0])).size===9);
for(const [name,text,,w] of ROUTEN){
  ok(name+' beginnt aussen auf der Line und bleibt im Bild',w[0].join()==='7,0'&&w.every(([x,y])=>x>=1&&x<=24&&y>=0&&y<=22),w);
  const m=text.match(/Etwa (\d+) Yards/);if(m)ok(name+': Distanz wie im Text',Math.abs(w[1][1]-m[1])<=.6,w[1]);
  const seite=Math.sign(w.at(-1)[0]-w[1][0]);if(/nach aussen/.test(text))ok(name+' geht nach aussen',seite<0);if(/nach innen/.test(text))ok(name+' geht nach innen',seite>0);
}

// ---- Strafen: gleich wie in der Liste der Ref-App ----
const ref=[...readFileSync(new URL('../teile/refapp.js',import.meta.url),'utf8').matchAll(/^ {2}\['(10|5l|5|lt)','[^']*','((?:[^'\\]|\\.)*)','((?:[^'\\]|\\.)*)'/gm)].map(m=>[m[1],(m[2]+' '+m[3]).toLowerCase()]);
ok('Liste der Ref-App gefunden',ref.length>25,ref.length);
const ANDERS={'Zu spät geworfen':'passverzögerung','Falsches Blitzsignal':'blitzer-signal'},ART={'10':/^10 \+ (LOD|AFD)$/,'5l':/^5 \+ LOD$/,'5':/^5$/,'lt':/^LOD$/};
for(const [art,wer,liste] of SEITEN.strafen)if(art==='strafen')for(const [name,yards] of liste){const f=ref.find(r=>r[1].includes(ANDERS[name]||name.toLowerCase()));ok(`Strafe ${wer}: ${name}`,f&&ART[f[0]].test(yards)&&(f[0]!=='10'||yards.endsWith(wer==='Offense'?'LOD':'AFD')),[yards,f]);}

// ---- Spielzüge und Coverages ----
for(const p of [...SPIELZUG,...OFFENSE,...DEFENSE]){
  const N=p.n+(p.u?' '+p.u:''),k=Object.keys(p.f),o=k.filter(x=>p.f[x][0]==='o'),d=k.filter(x=>p.f[x][0]==='d'),t0=(p.hand||p.wurf)[0],wo=(x,t)=>ort(p.f[x][2],t);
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
  ok(N+': beim Snap ist jedes Team auf seiner Seite, vor dem Pass ist nur über der Line, wer blitzt',vorSnap);
  ok(N+': höchstens eine Person ist vor dem Snap in Bewegung, und nie nach vorne',bewegt.size<=1&&vor,[...bewegt]);
  ok(N+': wer blitzt, steht mehr als 7 Yards weg und zeigt es im Text',frueh&&blitz.length<=2&&(!!blitz.length===!/ohne Blitz/.test(N)),blitz);
  // Ball: liegt bis zum Snap auf der Line, geht zum QB, nur ein Vorwärtspass von hinter der Line, und zwar nach weniger als 7 Sekunden
  ok(N+': Ball',weit(ball(p,1),[12.5,-.1])<.01&&weit(ball(p,1.95),wo('QB',1.95))<1.6&&t0-1.5<7&&(p.hand?o.includes(p.hand[1])&&wo('QB',t0)[1]<0&&wo(p.hand[1],t0)[1]<0&&weit(wo('QB',t0),wo(p.hand[1],t0))<2:p.wurf[1]>t0&&k.includes(p.wurf[2])&&wo('QB',t0)[1]<0));
  const hat=p.hand?p.hand[1]:p.wurf[2];
  if(p.pull){const [t,w]=p.pull,y=wo(hat,t)[1],text=p.ph.at(-1)[2];ok(N+': die Flagge zieht jemand aus der Defense, der auch dort ist',d.includes(w)&&t>(p.wurf?p.wurf[1]:t0)&&weit(wo(w,t),wo(hat,t))<2.3,weit(wo(w,t),wo(hat,t)));const m=text.match(/(\d+) Yards gewonnen/);if(m)ok(N+': so viele Yards wie im Text',Math.abs(y-m[1])<.6,y);}
  else ok(N+': ohne Pull fängt die Defense den Ball',d.includes(hat));
  if(!p.rolle)continue;
  const R=Object.keys(p.rolle);
  ok(N+': alle Positionen haben Titel, Blick, Aufgabe und Fehler',R.length===5&&R.every(x=>p.f[x]&&p.rolle[x].length===4&&p.rolle[x].every(s=>s.length>1)&&p.rolle[x].slice(1).every(s=>s.endsWith('.')))&&R.every(x=>p.f[x][0]===p.f[R[0]][0])&&R.includes(p.start),R);
  ok(N+': jede Position heisst auf dem Button anders',new Set(R.map(x=>kurz(p,x))).size===R.length,R.map(x=>kurz(p,x)));
  ok(N+': jede Position schaut immer irgendwohin, nie auf sich selbst',R.every(x=>p.blick[x]?.[0][0]===0&&steigt(p.blick[x].map(e=>e[0]))&&p.blick[x].every(e=>e[1]==='ball'||p.f[e[1]]&&e[1]!==x)&&[0,2,p.ende].every(t=>schaut(p,x,t))));
}
ok('die vier Coverages: Man ohne Raum, dann 1, 2 und 3 tief',DEFENSE.map(p=>p.zonen||0).join()==='0,1,2,3');
console.log(schlecht?`${schlecht} von ${n} FEHLT`:`ok   Grundkurs: Lektionen, Quiz, Begriffe, Routen, Strafen und Spielzüge stimmen in sich (${n} Prüfungen)`);process.exit(schlecht?1:0);
