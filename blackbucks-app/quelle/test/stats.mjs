// Liest die App Stats richtig aus Text? Eigene Schreibweisen, der Spielbericht der Ref-App, Tippfehler und Unsinn.
import {lies,wem,zuordnen,passt,punkte,alsText,ARTEN,note,beste} from '../teile/stats.js';
let n=0,schlecht=0;const J=JSON.stringify,ok=(was,ist,soll)=>{n++;if(J(ist)!==J(soll)){schlecht++;console.log('FEHLT',was,'\n   ist ',J(ist),'\n   soll',J(soll));}};
const kurz=l=>l.map(p=>`${p.nr??'-'} ${p.name}: ${ARTEN.filter(([k])=>p.s[k]).map(([k])=>p.s[k]+k).join(' ')}${Object.keys(p.w).length?' wirft '+ARTEN.filter(([k])=>p.w[k]).map(([k])=>p.w[k]+k).join(' '):''}${p.unklar.length?' ? '+p.unklar.join(' ? '):''}`);
const t=(was,text,soll,unklar=[],h)=>{const r=lies(text,h);ok(was,kurz(r.a.leute),soll);ok(was+' (unklar)',r.unklar,unklar);};
// ---- selbst geschrieben ----
t('wie abgemacht','(#7 Muster 2TD, 1xp, 4Flagpulls, 1int, #21 Zürcher 1TD, 1 xp2, 5flagpulls)',['7 Muster: 2td 1xp1 1int 4flag','21 Zürcher: 1td 1xp2 5flag']);
t('jede Person auf einer Zeile','#7 Muster 2 TD, 1 XP1, 4 Flag Pulls, 1 INT\n#21 Beispiel 1 TD, 1 XP2, 5 Flag Pulls',['7 Muster: 2td 1xp1 1int 4flag','21 Beispiel: 1td 1xp2 5flag']);
t('Person zweimal','#7 Muster 1TD, #21 Zürcher 1xp1, #7 1 td, 2 sacks\n#7 muster safety',['7 Muster: 2td 2sack 1saf','21 Zürcher: 1xp1']);
t('ohne Komma','#7 Muster 1xp2 2 TD 3 flags',['7 Muster: 2td 1xp2 3flag']);
t('ohne Zahl','#7 Muster TD, INT, Safety',['7 Muster: 1td 1int 1saf']);t('Zahl fehlt am Schluss','#7 Safety',['7 : 1saf']);t('nur Nummer','#7 2 TD, #9: 1 INT',['7 : 2td','9 : 1int']);
t('Doppelpunkt, Strich, Punkt','#7 Lea Muster: 2 TD. 1 INT.\n#9 M. Weiss - 3 Sacks',['7 Lea Muster: 2td 1int','9 M. Weiss: 3sack']);
t('gross, klein, ausgeschrieben','#7 lea 2 Touchdowns, 1 Extrapunkt, 1 Extrapunkt 2, 1 INTERCEPTION, 2 flag-pulls, 1 Pull, 2 Safetys, 2 safeties',['7 lea: 2td 1xp1 1xp2 1int 3flag 4saf']);
t('mal','#7 Lea 2x TD, 3 x Flag Pull, 2xxp1, 2×INT, 2xp, 2xp2',['7 Lea: 2td 4xp1 2xp2 2int 3flag']);t('und','#7 Lea 1 TD und 2 INT & 1 Sack + 1 xp-2',['7 Lea: 1td 1xp2 2int 1sack']);
t('XP mit Leerschlag','#7 Lea 1 xp 2, 1 XP 1',['7 Lea: 1xp1 1xp2']);t('XP mehrdeutig','#7 Lea 1 xp 2 td, 1 int',['7 Lea: 1int ? 1 xp 2 td']);
t('Tippfehler wird gemeldet','#7 Lea 2TD, 3 flogpulls, #9 Ole 2 flugpulls, 1 int',['7 Lea: 2td ? 3 flogpulls','9 Ole: 1int ? 2 flugpulls']);
t('Zahl hinten wird gemeldet','#7 Lea TD 2, INT 1',['7 Lea: 1td 1int ? 2 ? 1']);
t('Text vorher','Spiel gegen Lions\n#7 Lea 1 TD',['7 Lea: 1td'],['Spiel gegen Lions']);t('ohne #','7 Lea 2 TD',[],['7 Lea 2 TD']);t('leer','  \n ',[]);t('ohne Nummer','#Lea 1 TD, # Kim Ohne: 2 INT\n#7 Ole 1 Sack',['- Lea: 1td','- Kim Ohne: 2int','7 Ole: 1sack']);t('nur #','# 1234 Lea 1 TD, #, 2 TD',[],['# 1234 Lea 1 TD, #, 2 TD']);t('Hashtag ohne Stats','#hopp #7 Lea 1 TD',['- hopp: ','7 Lea: 1td']);
t('null zählt nicht','#7 Lea 0 TD, 1 INT',['7 Lea: 1int']);t('Name mit Zahl davor','#12 3 TD',['12 : 3td']);t('Leerschlag nach #','# 7 Lea 1 TD',['7 Lea: 1td']);
t('geworfen zählt nicht','#7 Lea 1 TD geworfen, 1 TD, 1 INT\n#9 Ole geworfen: 2 TD, 1 xp2, 1 sack, 1 TD',['7 Lea: 1td 1int wirft 1td','9 Ole: 1td 1sack wirft 2td 1xp2']);
t('Nachname Sack','#7 Sack 2 TD, #7 Sack 1 INT',['7 Sack: 2td 1int']);t('Nachname Sack, bekannt','#7 Sack, 2 TD',['7 Sack: 2td'],[],(nr,w)=>nr===7&&w==='Sack');t('Sack ohne Namen','#7 Sack, 2 TD',['7 : 2td 1sack']);
t('zwei Namen, eine Nummer','#7 Lea 1 TD, #7 Kunz 1 INT, #7 1 Sack',['7 Lea: 1td 1sack','7 Kunz: 1int']);
t('Punkte dahinter','#7 Lea: 1 TD · 1 INT, 6 Punkte; Geworfen: 1 TD',['7 Lea: 1td 1int wirft 1td']);t('Sonderzeichen aus WhatsApp','#7\u00a0Lea\u00a02\u202fTD,\u200b1 INT\r\n#9 Zoë 1 TD',['7 Lea: 2td 1int','9 Zoë: 1td']);
t('Wörter, die ähnlich beginnen','#7 Lea 1 Intensität, 2 Tdx, 1 sackgasse',['7 Lea:  ? 1 Intensität ? 2 Tdx ? 1 sackgasse']);t('fett aus WhatsApp','*#7 Lea* 2 TD, _1 INT_',['7 Lea: 2td 1int']);
t('HTML bleibt Text','#7 <b>Lea</b> 1 TD',['7 <b>Lea</b>: 1td']);
// ---- Spielbericht, wie ihn die Ref-App kopiert ----
const B=`Spielbericht vom Mi 23.12.2026
Team A (Home) 6 : 6 Team B (Away)

1. Halbzeit
20:00 Münzwurf: Zahl, Team B gewinnt, wählt Angriff
20:00 Touchdown Team A (+6): #7 Muster, geworfen von #21 Zürcher
20:00 Touchdown Team B (+6): #7 Kunz
20:00 Interception Team A: #7 Muster
20:00 Timeout Team B
20:00 Sack Team A: #21 Zürcher
20:00 Flag Pull Team A: #7 Muster

Stats Team A (Home)
#7 Muster: 1 TD · 1 INT · 1 Flag Pull, 6 Punkte
#21 Zürcher: 1 Sack; Geworfen: 1 TD

Stats Team B (Away)
#7 Kunz: 1 TD, 6 Punkte`;
let r=lies(B);ok('Bericht: Kopf',r.bericht,{a:'Team A',b:'Team B',pa:6,pb:6});ok('Bericht: Home',kurz(r.a.leute),['7 Muster: 1td 1int 1flag','21 Zürcher: 1sack wirft 1td']);ok('Bericht: Away',kurz(r.b.leute),['7 Kunz: 1td']);ok('Bericht: nichts unklar',r.unklar,[]);
r=lies('[23.12.26, 18:11:02] Dave: '+B.replaceAll('\n','\r\n')+'\n\n#9 Ole 2 Flag Pulls');ok('aus WhatsApp, mit Zusatz',[kurz(r.a.leute),r.unklar],[['7 Muster: 1td 1int 1flag','21 Zürcher: 1sack wirft 1td','9 Ole: 2flag'],[]]);
r=lies(B+'\n\nwar super heute');ok('Zusatz, der keine Stats ist',r.unklar,['war super heute']);
r=lies(`Spielbericht vom Sa 9.1.2027\nBlack (Home) 20 : 12 Bern (Lions) (Away)\n\nStats Black (Home)\nLea: 2 TD · 1 XP 2 · 2 Safety, 18 Punkte; 2 Fouls\n#3: 3 Flag Pull; Geworfen: 1 TD · 2 XP 1; 1 Foul\nOhne Nummer und Name: 1 TD, 6 Punkte; 1 Foul`);
ok('Namen der Teams',r.bericht,{a:'Black',b:'Bern (Lions)',pa:20,pb:12});ok('nur Name, nur Nummer, Fouls',kurz(r.a.leute),['- Lea: 2td 1xp2 2saf','3 : 3flag wirft 1td 2xp1']);ok('ohne Nummer und Name',kurz(r.a.ohne),['- Ohne Nummer und Name: 1td']);ok('Gegner ohne Stats',r.b.leute,[]);
r=lies('Stats Team B (Away)\n#7 Kunz: 1 TD, 6 Punkte');ok('nur ein Teil des Berichts',[r.bericht,kurz(r.b.leute),r.a.leute],[{a:'Team A',b:'Team B',pa:null,pb:null},['7 Kunz: 1td'],[]]);
// ---- Wem gehören sie? ----
const L=[{id:'d',name:'Dave Meyer-Muster',number:29},{id:'l',name:'Lea Köhler',number:7},{id:'o',name:'Ole Probe',number:7},{id:'k',name:'Kim Ohne',number:null},{id:'m',name:'Mia Weiss',number:3},{id:'x',name:'Mia Sommer',number:0}];
const w=(nr,name)=>{const e=wem({nr,name},L);return e.wer||e.grund+':'+e.zuerst.join('');};
ok('Nummer und Name',[w(29,'Meyer'),w(29,'Dave'),w(29,''),w(29,'dave meyer'),w(29,'Meier')],['d','d','d','d','d']);ok('Name passt nicht',w(29,'Kunz'),'name:d');ok('Nummer gibt es nicht',[w(50,'Kunz'),w(50,'Ole')],['nummer:','nummer:o']);
ok('zwei mit derselben Nummer',[w(7,'Köhler'),w(7,'Koehler'),w(7,'Ole'),w(7,''),w(7,'Kunz')],['l','l','o','mehrere:lo','mehrere:lo']);ok('nur Name',[w(null,'Kim'),w(null,'Mia'),w(null,'Kunz')],['k','mehrere:mx','niemand:']);ok('Nummer 0',w(0,'Mia'),'x');
ok('passt',[passt('Köhi','Lea Köhler'),passt('Kö','Lea Köhler'),passt('Muster','Dave Meyer-Muster'),passt('Zoe','Zoë Weiss'),passt('','X'),passt('Leo','Lea Muster')],[false,false,true,true,true,false]);
ok('Punkte',punkte({td:2,xp1:1,xp2:1,saf:1,int:5,flag:9}),17);
// Verschieden geschrieben ist es trotzdem eine Person, Namensvettern mit derselben Nummer bleiben zwei
const M=[{id:'l',name:'Lea Muster',number:7},{id:'e',name:'Leo Muster',number:7},{id:'w',name:'Mia Weiss',number:3},{id:'q',name:'Mia Weiss-Probe',number:3},{id:'n',name:'Nico Beispiel',number:9}];
const zu=t=>zuordnen(lies(t).a.leute,M).map(x=>`${x.wer||x.grund} ${ARTEN.filter(([k])=>x.p.s[k]).map(([k])=>x.p.s[k]+k).join(' ')}`);
ok('verschieden geschrieben',zu('#9 Nico 1 TD, #9 Beispiel 1 TD, #9 Niko 1 INT, #9 2 Sacks, #Nico Beispiel 1 Safety'),['n 2td 1int 2sack 1saf']);
ok('Namensvettern, ganz geschrieben',zu('#7 Lea Muster 1 TD, #7 Leo Muster 1 INT, #3 Mia Weiss 1 Sack, #3 Mia Weiss-Probe 1 Safety'),['l 1td','e 1int','w 1sack','q 1saf']);
ok('Namensvettern, nur der Nachname',zu('#7 Muster 1 TD, #7 Lea 1 INT'),['mehrere 1td','l 1int']);
{const e=lies('#9 Nico 1 TD, #9 Beispiel 1 TD').a.leute,vor=J(e);zuordnen(e,M);ok('Zuordnen lässt den gelesenen Text in Ruhe',[J(e)===vor,zuordnen(e,M)[0].p.s.td],[true,2]);}
t('geworfen gilt nur für diese Zeile','#7 Lea\nGeworfen: 1 TD\n2 TD',['7 Lea: 2td wirft 1td']);ok('null Geworfenes',lies('#7 Lea geworfen: 0 TD').a.leute[0].w,{});
ok('kurze Namen mit Umlaut, ein Tippfehler ja, zwei nein',[passt('Koeb','Köb Muster'),passt('Mustar','Lea Muster'),passt('Mustre','Lea Muster')],[true,true,false]);
// Gespeichertes als Text und wieder zurück ergibt dasselbe, auch mit schwierigen Namen
const S=[{id:'d',td:2,xp1:1,xp2:3,int:1,flag:11,sack:2,saf:1},{id:'l',td:1,flag:1,saf:2},{id:'k',xp1:4}],txt=alsText(S,L);ok('als Text',txt,'#29 Dave Meyer-Muster 2 TD, 1 XP1, 3 XP2, 1 INT, 11 Flag Pulls, 2 Sacks, 1 Safety\n#7 Lea Köhler 1 TD, 1 Flag Pull, 2 Safetys\n#Kim Ohne 4 XP1');
ok('und zurück',kurz(lies(txt.split('\n').slice(0,2).join('\n')).a.leute),['29 Dave Meyer-Muster: 2td 1xp1 3xp2 1int 11flag 2sack 1saf','7 Lea Köhler: 1td 1flag 2saf']);
// Und das für beliebige Leute: Was gespeichert ist, kommt nach «Stats ändern» und «Prüfen» wieder genau so heraus, bei jeder Person
{ let z=7;const r=n=>(z=z*48271%2147483647)%n,N=['Lea Muster','Leo Muster','Tim Sack','Sam Safety','Zoë Köhler-Weiss','Max 2 Fast','Kim (Captain)','Ann, Beispiel','D. Probe','Ole','Jean-Luc O’Hara','Pat Flag','Mia Muster-Weiss','Mia Muster','Émile Zürcher','Xp Meyer','Int Weiss'],J2=x=>JSON.stringify(x);let falsch='';
  for(let i=0;i<4000&&!falsch;i++){
    const L=N.filter(()=>r(3)).map((name,k)=>({id:'p'+k,name,number:r(4)?r(12):null})),S=L.filter(()=>r(2)).map(p=>({id:p.id,...Object.fromEntries(ARTEN.map(([k])=>[k,r(3)?0:1+r(12)]))})).filter(s=>ARTEN.some(([k])=>s[k])),T=alsText(S,L);
    const e=lies(T,(nr,w)=>L.some(p=>p.number===nr&&p.name.toLowerCase().split(/[\s-]+/).includes(w.toLowerCase()))),m=Object.fromEntries(zuordnen(e.a.leute,L).map(x=>[x.wer,ARTEN.map(([k])=>x.p.s[k]||0)]));
    if(e.unklar.length||e.a.leute.some(p=>p.unklar.length)||J2(m)!==J2(Object.fromEntries(S.map(s=>[s.id,ARTEN.map(([k])=>s[k])]))))falsch=T+'\n'+J2(L)+'\n'+J2(m);
  }
  ok('gespeichert, als Text, wieder gelesen: 4000-mal gleich',falsch,''); }
// ---- Die besten drei: Angriff wie auf der Anzeigetafel, dazu INT 3, Sack 2, Flag Pull 1 ----
{ const p=(name,s)=>({name,td:0,xp1:0,xp2:0,int:0,flag:0,sack:0,saf:0,...s}),b=l=>beste(l).map(x=>`${x.platz} ${x.name} ${x.n}`);
  ok('jede Art zählt richtig',ARTEN.map(([k])=>note({[k]:1})),[6,1,2,3,1,2,2]);ok('alles zusammen',note({td:2,xp1:1,xp2:1,int:1,flag:4,sack:1,saf:1}),12+1+2+3+4+2+2);ok('nichts',note({}),0);
  ok('der Reihe nach, höchstens drei',b([p('A',{td:1}),p('B',{flag:9}),p('C',{int:2,flag:2}),p('D',{td:3}),p('E',{xp1:5})]),['1 D 18','2 B 9','3 C 8']);
  ok('Platz 3 gleichauf: alle',b([p('A',{td:3}),p('B',{td:2}),p('C',{flag:6}),p('D',{td:1}),p('E',{int:2}),p('F',{flag:5})]),['1 A 18','2 B 12','3 D 6','3 E 6','3 C 6']);
  ok('zwei auf Platz 1: der nächste ist Dritter',b([p('A',{td:2}),p('B',{td:2}),p('C',{td:1}),p('D',{flag:1})]),['1 A 12','1 B 12','3 C 6']);
  ok('drei auf Platz 1',b([p('Zoë',{td:1}),p('Ada',{td:1}),p('Ole',{td:1}),p('Kim',{flag:5})]),['1 Ada 6','1 Ole 6','1 Zoë 6']);
  ok('wer nichts hat, kommt nicht vor',b([p('A',{flag:1}),p('B',{})]),['1 A 1']);ok('niemand',b([]),[]); }
// Unsinn darf nie abstürzen oder hängen
let s=1;const z=()=>(s=s*48271%2147483647)/2147483647,W=['#7','#','21',' ','\n',',','TD','xp','2','geworfen','Flag','Pull','Stats A (Home)','(Away)',' : ','Lea','·',';','x','Ohne Nummer und Name: ','1','99999','<script>'];const t0=Date.now();
for(let i=0;i<20000;i++){const u=Array.from({length:1+z()*14|0},()=>W[z()*W.length|0]).join(z()<.5?' ':'');try{const e=lies(u);for(const p of [...e.a.leute,...e.b?.leute||[]])for(const k in p.s)if(!(p.s[k]>0&&p.s[k]<20000))throw new Error('Zahl '+p.s[k]);}catch(e){schlecht++;console.log('FEHLT Unsinn',J(u),e.message);break;}}
lies('#7 '+'1 xp '.repeat(4000));lies('#7 '+'a '.repeat(20000));lies(('#7 Lea 1 TD, ').repeat(3000));ok('schnell genug',Date.now()-t0<4000,true);
console.log(schlecht?`FEHLT ${schlecht} von ${n}`:`ok   Stats lesen: ${n} Prüfungen und 20000-mal Unsinn`);process.exit(schlecht?1:0);
