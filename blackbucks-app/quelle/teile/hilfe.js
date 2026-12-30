// Gemeinsame Helfer der Vereins-App: Verbindung zu Supabase, was die App gerade weiss, Meldungen, Teams und Rollen. Was es ohne Datenbank braucht, steht in basis.js.
import {createClient} from '@supabase/supabase-js';
import {$,$$,root,byId,T,esc,fill,DAY,datum,sheet,sprache} from './basis.js';
import {SP} from './sprache.js';
export * from './basis.js';
export const ready=CONFIG.url&&CONFIG.key,sb=ready&&createClient(CONFIG.url,CONFIG.key);
// eigen: Was jemand gerade selbst erstellt, ändert oder absagt, ist für diese Person nicht neu (teile/neues.js)
const EIGEN=/^(save_event|cancel_event|save_notice|decide|ref_save|change_training\w*|add_trainings\w*)$/;
export const rpc=async(f,a)=>{if(EIGEN.test(f))S.eigen=Date.now();const {data,error}=await sb.rpc(f,a);if(error)throw error;return data;};

// Was die App gerade weiss. view: 'app' = ein Reiter ist offen, 'form' = ein Formular, sonst Anmeldung.
export const S={session:null,data:null,view:'',page:'start',shown:'',
 tr:null,open:null,ask:null,many:5,team:null,       // Trainings: aufgeklappte Karte, darin «Wer kommt?», Rückfrage beim Absagen
 pv:null,                                             // Profil: von welcher Seite jemand kommt, dorthin führt der Pfeil zurück
 fan:null,fanAlle:false,                              // Kalender, «Be a Fan» (ab Schritt 33, teile/fan.js): Resultate und Gamedays aller Teams, auch die weiteren zeigen
 cal:'events',ev:null,eask:null,who:null,kurse:null, // Kalender: offenes Event, Rückfrage, «Wer kommt?», Kurse
 inf:'info',                                        // Info: Verein, Verband oder Grundkurs
 nt:'start',ku:null,kz:null,km:null,                 // Neu im Team: Erste Schritte oder Grundkurs. Grundkurs: offene Lektion, Stand darin (teile/kurs.js), Videos und Bilder (teile/kursmedien.js)
 folk:null,person:null,drafts:{},bar:null,q:'',all:false,rm:null,
 arch:null,arMany:3,arOpen:null,arFolk:{},arDraft:{},arAdd:false,arRm:false,arCtx:null,arAfter:null, // Archiv
 ko:null,koNr:0,koDraft:{},koAdd:null,koRm:null,                                                    // Startseite für Coaches: Anwesenheit kontrollieren (teile/kontrolle.js)
 trTab:'list',stTeam:null,stSpan:'4w',stats:null,                                                  // Auswertung im Reiter Training
 hold:false,epoch:0,                                // Passwort zurücksetzen: in dieser Zeit lädt die App nichts
 skip:false,factor:null,                             // Zwei-Faktor: «Jetzt nicht» angetippt; hat eine Authenticator-App, falls die Datenbank es nicht sagt
 ga:null,blocks:null,zfl:null,bq:'',bsure:null,dsure:null,zsure:null,gsure:null,gwas:'dazu',gcode:'', // Globaladmin: offene Seite, Listen, Rückfragen
 eiN:null,                                          // Einfache Sprache: wie viele Termine der Kalender zeigt (teile/einfach.js)
 pl:null,                                           // Trainings im Ordner (ab Schritt 33, teile/plaene.js)
 le:null,lern:null,                                  // Lernen: offene Seite und was darin steht (ab Schritt 33, teile/lernen.js)
 we:null,weT:null,                                   // Info, «Weiteres»: Liste und offener Text (ab Schritt 33, teile/weiteres.js)
 ord:null,ordT:null,ordQ:null,oz:null,              // Trainingsordner: Inhaltsverzeichnis, Übungen je Thema, Übungen in der Prüfung, offene Seite
 notes:null,                                        // Mitteilungen im Admin
 rf:null,rfm:false,                                 // Ref-Einsätze auf der Startseite: offene Karte, auch die weiteren zeigen
 ant:null,jsure:null, // Neue Anmeldungen: Liste, Rückfrage beim Ablehnen
 zahlen:null,ssure:null,                             // Reiter Vorstand: Zahlen zum Verein. Admin, Neue Saison: Rückfrage
 jl:null,jd:{},jw:null,ja:null,jt:null,jk:null,jx:null,// Saisons (ab Schritt 28): Liste, Übersicht pro Saison, offenes Jahr, offenes Team, offene Kategorie, Team mit der Frage «löschen?»
 jm:false,hl:null,                                   // Alle Saisons: auch die älteren zeigen. Hall of Fame und Ehrenmitglieder (ab Schritt 30, teile/halle.js)
 stAll:false,kr:false,                               // Auswertung: alle Personen zeigen. Kontakt: Spielervertretung aller Teams aufgeklappt
 ag:null,agTest:null,tg:null,                          // Aktionstage (ab Schritt 32, teile/aktionstage.js): Liste im Admin, Tag, der gerade getestet wird, Seite zum Tag offen
 mw:null,mk:{},                                      // Wahl des MVP: Wahlzettel, angetippte Person pro Team
 wart:{},                                           // Zu- und Absagen, die noch unterwegs sind (teile/stimme.js)
 tut:null,                                          // welches Tutorial gerade läuft (teile/tutorial.js)
 sa:null,sai:null,saK:null,saN:10,saT:null}; // Eigene Seite hinter dem Tacho: Ansicht, Daten, Stand, wie viele Spiele, aufgeklapptes Team
const LEER={...S};
// Diese Seiten gibt es nur auf Deutsch, auch wenn jemand eine andere Sprache gewählt hat: Admin, Vorstand, Trainingsordner, Formulare (ausser dem Profil), das Feld und die Tutorials für Coaches, Admins und die Ref-App (S.tut)
let fest=0;export const aufDeutsch=f=>{fest++;try{return f();}finally{fest--;}}; // was an alle geht, zum Beispiel die Nachricht für WhatsApp
sprache.englisch=()=>S.view==='app'&&S.page==='lernen'||S.view==='uebt'; // «Lernen» gibt es nicht auf Französisch, dort stehen auch die Daten englisch
sprache.deutsch=()=>fest>0||(S.view==='form'?S.page!=='profil':S.view==='app'?['admin','vorstand','ordner'].includes(S.page)||S.page==='training'&&S.trTab!=='list':S.view==='feld'||S.view==='tut'&&S.tut!=='tut-');
export const reset=()=>Object.assign(S,{...LEER,drafts:{},arFolk:{},arDraft:{},koDraft:{},jd:{},mk:{},wart:{},session:S.session,view:S.view});

export const TXT={code:'Gib den Code aus der E-Mail ein, ohne Buchstaben.',kein_globaladmin:'Das kann nur ein Globaladmin, mit dem Code aus der Authenticator-App.',gesperrt:'Diese Person ist gesperrt. Gib sie zuerst frei.',kurz:'Das Vereinspasswort braucht mindestens 8 Zeichen.',lang:'Höchstens 60 Zeichen.',
 rolle_gibt_es:'Eine Rolle mit diesem Namen gibt es schon.',rolle_weg:'Diese Rolle gibt es nicht mehr.',kein_ziel:'Das geht nur bei Admins.',code_neu:'Gib den Code aus deiner Authenticator-App nochmals ein.',schon_global:'Diese Person ist schon Globaladmin.',kein_2fa:'Diese Person hat noch keine Zwei-Faktor-Anmeldung eingerichtet.',admins_voll:'Es gibt schon 2 Admins. Nimm zuerst jemandem die Rolle weg.',globals_voll:'Es gibt schon 2 Globaladmins.',nicht_global:'Diese Person ist nicht mehr Globaladmin.',
 saison_name:'Gib der Saison einen Namen (2 bis 20 Zeichen).',saison_gibt_es:'Eine Saison mit diesem Namen gibt es schon.',saison_eben:'Die Saison hat gerade erst begonnen. Nimm sie zuerst zurück, wenn etwas nicht stimmt.',saison_fest:'Diese Saison lässt sich nicht mehr zurücknehmen.',saison_andere:'Inzwischen läuft eine andere Saison.',
 saison_gibts_nicht:'Diese Saison gibt es nicht mehr.',saison_jahr:'Gib das Jahr mit vier Ziffern ein, zum Beispiel 2027.',saison_start:'Trage ein, wann die Offseason beginnt.',saison_folge:'Die Daten müssen der Reihe nach kommen: Jeder Abschnitt beginnt nach dem davor.',saison_passt:'Diese Daten passen nicht zum Jahr der Saison. Prüfe, ob überall das richtige Jahr steht.',saison_reihe:'Die Saisons müssen der Reihe nach beginnen. Prüfe den Start der Offseason.',saison_luecke:'Dann würde keine Saison mehr laufen. Diese muss schon begonnen haben.',saison_laeuft:'Die Saison läuft noch. MVP und beste Spieler gibt es erst, wenn die nächste begonnen hat.',
 record_falsch:'Beim Record sind ganze Zahlen von 0 bis 99 möglich.',ehrung_falsch:'Diese Angaben passen nicht zusammen. Geh zurück und versuche es nochmals.',ehrung_doppelt:'Unter den besten drei kann jede Person nur einmal stehen.',mvp_gewaehlt:'Das Team hat seinen MVP gewählt. Das lässt sich nicht ändern.',mvp_laeuft:'Die Wahl des MVP läuft noch. Von Hand geht es erst nach der HV, falls das Team niemanden wählt.',
 hall_weg:'Diesen Eintrag gibt es nicht mehr.',hall_voll:'Mehr als 200 Einträge sind nicht möglich.',hall_jahr:'Dieses Jahr stimmt nicht. Schreib es mit vier Ziffern, zum Beispiel 2019.',hall_schon:'Diese Person steht hier schon.',sport:'Diese Rolle gibt und nimmt nur ein Globaladmin.',
 ablauf:'Beim Ablauf stimmt etwas nicht. Jede Zeile braucht eine Zeit und einen Text (höchstens 80 Zeichen).',frage:'Die Frage braucht 2 bis 120 Zeichen.',antworten:'Gib 2 bis 6 verschiedene Antworten ein (höchstens 40 Zeichen).',frage_weg:'Diese Abstimmung hat sich geändert. Schau sie nochmals an.',frage_zu:'Die Abstimmung ist zu.',eigenes_team:'Dein eigenes Team muss dabei sein.',
 plan_weg:'Dieses Training gibt es im Ordner nicht mehr.',plan_schon:'Für dieses Training gibt es schon einen Plan.',teile:'Höchstens 25 Teile, jeder mit Titel und 1 bis 180 Minuten.',sterne:'Wähle 0 bis 5 Sterne.',notizen:'Bei den Notizen stimmt etwas nicht. Schreib die Zeit so: 02:14.',dokument_weg:'Diesen Eintrag gibt es nicht mehr.',pdf:'Diese Datei lässt sich nicht verwenden. Es muss ein PDF sein.',
 tag_name:'Gib dem Tag einen Namen (2 bis 40 Zeichen).',tag_datum:'Wähle Tag und Monat. Dieses Datum muss es geben.',tag_schon:'An diesem Datum gibt es schon einen Aktionstag.',tag_voll:'Mehr als 60 Aktionstage sind nicht möglich.',tag_weg:'Diesen Aktionstag gibt es nicht mehr.',
 mvp_zu:'Die Wahl ist nicht mehr offen.',mvp_schon:'Du hast schon gewählt.',mvp_hv:'Melde dich zuerst für die HV an.',mvp_team:'Du kannst nur in deinem eigenen Team wählen.',mvp_selbst:'Dich selbst kannst du nicht wählen.',mvp_person:'Diese Person steht nicht mehr zur Wahl.',
 geht_nicht:'Supabase lässt das nicht zu. Setze es im Supabase-Dashboard bei der Person zurück.',code_alt:'Der Code stimmt nicht oder ist abgelaufen. Lass dir einen neuen schicken.',gleich:'Nimm ein anderes Passwort als bisher.',mail_aus:'Die App kann im Moment keine E-Mails verschicken. Melde dich bei einem Admin.',mail_falsch:'Prüfe deine E-Mail-Adresse.',nur_admin:'Das kann jetzt nur noch ein Admin einstellen.',
 net:'Keine Verbindung. Versuche es nochmals, sobald du wieder Internet hast.',login:'E-Mail oder Passwort stimmt nicht.',exists:'Mit dieser E-Mail gibt es schon ein Konto. Melde dich an.',weak:'Das Passwort braucht mindestens 8 Zeichen.',rate:'Zu viele Versuche. Warte kurz und versuche es nochmals.',
 falsch:'Das Vereinspasswort stimmt nicht.',zu_viele:'Zu viele Fehlversuche. Versuche es in einer Stunde nochmals.',name:'Trage deinen Namen ein (2 bis 40 Zeichen).',number:'Die Trikotnummer geht von 0 bis 99.',
 zu_spaet:'Die Anmeldung ist geschlossen. Schreib dem Coach.',abgesagt:'Dieses Training ist abgesagt.',kein_coach:'Das kann nur ein Coach.',vorbei:'Das Training hat schon angefangen.',nicht_gefunden:'Dieses Training gibt es nicht mehr.',
 fehlt:'Fülle Datum, «Von» und «Bis» aus.',zeit:'Das Ende muss nach dem Beginn liegen.',ort:'Trage einen Ort ein (2 bis 80 Zeichen).',vergangen:'Dieser Zeitpunkt ist schon vorbei.',letztes:'«Wiederholen bis» muss nach dem ersten Datum liegen.',zu_weit:'Das geht höchstens ein Jahr im Voraus.',schon_da:'Um diese Zeit gibt es schon ein Training.',
 antrag_weg:'Diese Anmeldung ist schon erledigt.',voll:'Im Moment warten zu viele Anmeldungen auf die Freigabe. Versuche es später nochmals.',konto_weg:'Dein Konto gibt es nicht mehr. Frag beim Verein nach, wenn du denkst, das sei ein Fehler.',
 kein_admin:'Das kann nur ein Admin.',person_weg:'Dieses Konto gibt es nicht mehr.',globaladmin:'Einen Globaladmin kann sonst niemand ändern.',selbst:'Die Rolle Admin kannst du dir nicht selbst wegnehmen.',
 telefon:'Diese Handynummer stimmt nicht. Schreib sie so: 079 555 01 24. Nummern aus dem Ausland beginnen mit +49, +43 und so weiter.',foto:'Dieses Foto lässt sich nicht verwenden. Nimm ein anderes.',
 event_weg:'Das gibt es nicht mehr.',event_abgesagt:'Dieses Event ist abgesagt.',event_recht:'Du kannst nur Events für deine Teams erstellen.',fehlt_datum:'Fülle das Datum aus.',fehlt_event:'Fülle Datum und Zeit aus.',titel:'Gib einen Titel ein (2 bis 60 Zeichen).',zu_weit_event:'Das geht höchstens zwei Jahre im Voraus.',
 letzter_tag:'«Letzter Tag» muss nach dem ersten liegen, höchstens 30 Tage später.',schluss_spaet:'«Anmelden bis» darf nicht nach dem Event liegen.',schluss_vorbei:'«Anmelden bis» ist schon vorbei.',text_lang:'Der Text ist zu lang.',link:'Dieser Link stimmt nicht. Kopiere ihn am besten aus dem Browser.',
 team_weg:'Dieses Team gibt es nicht mehr.',teamname:'Gib einen Namen ein (2 bis 30 Zeichen).',team_gibt_es:'Ein Team mit diesem Namen gibt es schon.',genug_teams:'Mehr als 12 Teams sind nicht möglich.',letztes_team:'Das letzte Team kannst du nicht löschen.',
 farbe:'Wähle eine Farbe.',keine_nummer:'Du hast keine Handynummer eingetragen.',mitteilung_weg:'Diese Mitteilung gibt es nicht mehr.',bis_vorbei:'«Anzeigen bis» ist schon vorbei.',teams_leer:'Wähle mindestens ein Team oder den ganzen Verein.',teams_t:'Kreuze mindestens ein Team an.',nicht_gesperrt:'Sperre die Person zuerst. Erst dann kannst du sie löschen.',nicht_geloescht:'Das Löschen hat nicht geklappt. Es ist nichts gelöscht. Versuche es nochmals oder lösche die Person in Supabase bei «Authentication».',bild:'Dieses Bild gibt es nicht.',push_ungueltig:'Dieses Handy liess sich nicht für Push-Nachrichten anmelden. Versuche es nochmals.',kein_profil:'Dein Konto ist gesperrt oder hat noch kein Profil.',push_kein_geraet:'Schalte zuerst Push-Nachrichten auf diesem Handy ein.',push_warte:'Warte eine Minute bis zur nächsten Testnachricht.',push_schon:'Diese Push-Nachricht ist schon verschickt.',push_text:'Der Text der Push-Nachricht braucht 2 bis 160 Zeichen.',push_zeit:'Der Zeitpunkt der Push-Nachricht muss in der Zukunft liegen.',push_spaet:'Die Push-Nachricht muss spätestens am letzten Tag des Events kommen.',
 spiel_weg:'Dieses Spiel gibt es nicht mehr. Geh zurück und öffne den Gameday nochmals.',spiele_viele:'Höchstens 12 Spiele pro Team und Gameday.',gegner:'Gib bei jedem Spiel den Gegner ein (höchstens 40 Zeichen).',punkte:'Die Punkte sind eine Zahl von 0 bis 199.',
 stats_falsch:'Mit den Stats stimmt etwas nicht. Pro Person und Art sind höchstens 99 möglich.',stats_person:'Eine dieser Personen ist nicht mehr im Team. Geh zurück zu den Resultaten und öffne die Stats nochmals.',
 ref_weg:'Diesen Ref-Einsatz gibt es nicht mehr.',ref_titel:'Der Titel darf höchstens 40 Zeichen haben.',ref_ort:'Der Ort darf höchstens 80 Zeichen haben.',ref_name:'Der Name eines Spiels darf höchstens 60 Zeichen haben.',ref_kein_spiel:'Füge mindestens ein Spiel hinzu.',ref_zu_viele:'Höchstens 12 Spiele pro Ref-Einsatz.',ref_zeit:'Gib bei jedem Spiel die Zeit ein.',ref_person:'Eine der Personen ist nicht mehr im Team. Wähle jemand anderen.',ref_doppelt:'Eine Person ist zur gleichen Zeit zweimal eingeteilt.',ref_art:'Bei Junioren gibt es keinen Line Judge, bei Liga-Spielen stellt die Liga den Head Ref. Lass diese Position leer.'};
export const why=e=>{const c=e?.code||'',m=e?.message||'';if(c==='invalid_credentials')return TXT.login;if(c==='user_already_exists'||c==='email_exists')return TXT.exists;if(c==='weak_password')return TXT.weak;if(c==='otp_expired')return TXT.code_alt;if(c==='mfa_verification_failed')return 'Der Code stimmt nicht. Nimm den aktuellen aus der App.';if(c==='mfa_challenge_expired')return 'Der Code ist abgelaufen. Gib den aktuellen ein.';if(c==='insufficient_aal')return 'Gib zuerst den Code aus deiner Authenticator-App ein.';if(/^mfa_totp_(enroll|verify)_not_enabled$/.test(c))return 'Zwei-Faktor ist in Supabase ausgeschaltet. Schalte unter Authentication bei «Multi-Factor» die Authenticator-App (TOTP) ein.';if(c==='too_many_enrolled_mfa_factors')return 'Zu viele angefangene Einrichtungen. Melde dich beim Globaladmin.';if(c==='same_password')return TXT.gleich;if(c==='email_address_not_authorized'||/sending .*email/i.test(m))return TXT.mail_aus;if(c==='email_address_invalid'||c==='validation_failed'&&/email/i.test(m))return TXT.mail_falsch;if(/rate/.test(c)||e?.status===429)return TXT.rate;if(/fetch|network|load failed/i.test(m))return TXT.net;return 'Das hat nicht geklappt: '+(m||'unbekannter Fehler');};
export const say=(t,bad)=>{const m=$('#msg');if(m){m.textContent=t;m.hidden=!t;m.style.background=bad===false?'#CDEFD4':'#FBE1DE';}};
// Formular abschicken: Button sperren, Fehler anzeigen
export const submit=run=>{$('form').onsubmit=async e=>{e.preventDefault();const b=$('form [type=submit]');say('');b.disabled=true;try{await run(Object.fromEntries(new FormData(e.target)));}catch(x){say(why(x));}finally{b.disabled=false;}};};

// Schalter, die sofort speichern (Push, WhatsApp, Reiter, Aktionstage): gesperrt, solange gespeichert wird, und danach noch kurz.
// So schaltet ein doppeltes Tippen nicht gleich wieder zurück.
const PAUSE=1500;export const pause=el=>{el.disabled=true;setTimeout(()=>{el.disabled=false;},PAUSE);};

export const iso=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
export const plus=(s,n)=>{const d=new Date(s+'T12:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const weekday=s=>DAY(s+'T12:00Z',{weekday:'long'}),short=s=>datum(s+'T12:00Z','short');

// Teams und Rollen
export const ROLE={coach:'Coach',admin:'Admin',globaladmin:'Globaladmin'};
export const JOBS={coach:'Coach',spielervertretung:'Spielervertreter:in',vorstand:'Vorstand',praesidium:'Präsident:in',co_praesidium:'Co-Präsident:in',finanzen:'Finanzen',sport:'Sportverantwortlich',material:'Materialverantwortlich',hudl:'Hudl-Verantwortlich',js:'J+S',ordner_verwaltung:'Trainingsordner (Verwaltung)',admin:'Admin'};
export const teams=()=>S.data?.teams||[{key:'black',name:'Team Black',look:'black'},{key:'white',name:'Team White',look:'white'}];
export const teamOf=k=>teams().find(t=>t.key===k)||{key:k,name:'Team',look:'verein'},look=a=>a.length?teamOf(a[0]).look:'none';
export const list=a=>a.length<2?a[0]||'':a.slice(0,-1).join(', ')+' und '+a[a.length-1];
export const names=a=>{const n=a.map(k=>teamOf(k).name);return list(n.length>1&&n.every(x=>x.startsWith('Team '))?n.map((x,i)=>i?x.slice(5):x):n);};
export const mine=m=>m.teams||(m.team?[m.team]:[]);
// Admin von der Rolle her. Die Rechte gibt es ab Schritt 8 erst nach dem Code aus der Authenticator-App.
export const rank=d=>!!d?.me?.teams&&(d.me.role==='admin'||d.me.role==='globaladmin');
// aus: kein Zwei-Faktor nötig (Mitglied, oder Datenbank vor Schritt 8). ok: bestätigt. code: App eingerichtet, Code fehlt. einrichten: noch keine App.
export const zf=d=>{const m=d?.me;if(!m||!('aal'in m)||!rank(d))return 'aus';if(m.aal==='aal2')return 'ok';return (m.mfa??S.factor)?'code':'einrichten';};
export const boss=d=>rank(d)&&['aus','ok'].includes(zf(d));
export const top=d=>boss(d)&&d.me.role==='globaladmin'&&'blocked'in d.me;
// ab Schritt 9: Trainingsordner, Teamfarben, Kontakte ohne Coaches
export const v9=()=>'ordner'in(S.data?.me||{});
export const LOOK={verein:'Gold',black:'Schwarz',white:'Weiss',grau:'Grau',gruen:'Grün'};
// ab Schritt 10: Mitteilungen, Events für mehrere Teams, WhatsApp-Schalter, Grau
export const v10=()=>'wa_on'in(S.data?.me||{});
// ab Schritt 23: Neue Mitglieder warten auf die Freigabe durch einen Admin
export const v23=()=>(S.data?.me?.db||0)>=23;
// Schritt 11: Übungen im Ordner werden geprüft. Die Rolle dafür gibt es erst mit diesem Schritt.
export const v11=()=>'ordner_chef'in(S.data?.me||{});
// ab Schritt 12 sagt die Datenbank ihren Stand: Trainings mehrerer Teams, Grün, Bilder bei Events, Personen löschen
export const v12=()=>(S.data?.me?.db||0)>=12;
// Ab Schritt 13: alle Coaches planen Trainings für alle Teams und sehen Archiv und Präsenz ihrer Teams
export const v13=()=>(S.data?.me?.db||0)>=13;
// ab Schritt 18: Ref-Einsätze
export const v18=()=>(S.data?.me?.db||0)>=18;
// ab Schritt 25: Resultate und Stats bei Gamedays, und die eigene Seite hinter dem Tacho
export const v25=()=>(S.data?.me?.db||0)>=25;
// ab Schritt 26: Globaladmin übergeben
export const v26=()=>(S.data?.me?.db||0)>=26;
// ab Schritt 27: neue Saison, Rolle Vorstand, höchstens zwei Admins und zwei Globaladmins, Leader in den Stats
export const v27=()=>(S.data?.me?.db||0)>=27;
// ab Schritt 28: Saison mit Abschnitten, Übersicht pro Jahr für alle, MVP und die geheime Wahl
export const v28=()=>(S.data?.me?.db||0)>=28;
// ab Schritt 29: Teams in alten Saisons bearbeiten, nur für Globaladmins
export const v29=()=>(S.data?.me?.db||0)>=29;
// ab Schritt 30: Sportverantwortliche haben die Rechte eines Admins und bearbeiten alte Saisons, Hall of Fame, Spielervertretung aller Teams bei Kontakt
export const v30=()=>(S.data?.me?.db||0)>=30;
// ab Schritt 31: Videos und Bilder im Grundkurs
export const v31=()=>(S.data?.me?.db||0)>=31;
// ab Schritt 32: Aktionstage
export const v32=()=>(S.data?.me?.db||0)>=32;
// ab Schritt 33: Ablauf, Abstimmung, «Be a Fan», Trainings planen, Lernen, «Weiteres»
export const v33=()=>(S.data?.me?.db||0)>=33;
// So heissen die Abschnitte einer Saison. Die Saison selbst kommt zweimal vor, vor und nach der Sommerpause.
export const PHASE={off:'Offseason',pre:'Preseason',saison:'Saison',pause:'Sommerpause',weiter:'Saison',playoffs:'Playoffs'};
// «Offseason 2027». Ohne Abschnitte (die erste Saison) «Saison 2026». Ein Name, der kein Jahr ist, hätte im Tacho nicht neben jedem Abschnitt Platz.
export const abschnitt=s=>!s?'':!s.phase?'Saison '+s.name:PHASE[s.phase]+(/^\d{4}$/.test(s.name)?' '+s.name:'');
// Der Vorstand schreibt Mitteilungen, plant Events für alle und bearbeitet die Inhalte. Mitglieder verwalten nur die Admins, die das alles auch dürfen.
export const vorstand=d=>(d?.me?.db||0)>=27&&!!d.me.roles?.includes('vorstand'),leitung=d=>boss(d)||vorstand(d);
// Alte Saisons bearbeiten Globaladmins, ab Schritt 30 auch Sportverantwortliche
export const chef=d=>top(d)||v30()&&boss(d)&&!!d.me.roles?.includes('sport');
// Was unter dem eigenen Namen steht, auf der Startseite und bei Kontakt. Sportverantwortliche gehören zum Vorstand (SPV), eine Spielervertretung im Vorstand heisst SP.
export const titel=m=>{
  const r=k=>!!m.roles?.includes(k);if(m.role==='globaladmin')return ROLE.globaladmin;
  return r('sport')?'Vorstand SPV':m.role==='admin'?ROLE.admin:[ROLE[m.role],r('vorstand')&&(r('spielervertretung')?'Vorstand SP':'Vorstand')].filter(Boolean).join(', ');
};
// Push-Erinnerung fürs Training: ab Schritt 20 um 10:00, vorher um 11:00
export const pushUhr=()=>(S.data?.me?.db||0)>=20?'10:00':'11:00';
// Diese Rollen geben Rechte in der App, alle anderen stehen nur bei den Kontakten
export const rechte=()=>['coach','vorstand','ordner_verwaltung',...v30()?['sport']:[],'admin'];
// Die Ref-App in dieser App. Die Ref-App für alle (refapp/) hat hier ihre eigenen Werte: Die beiden teilen sich den Speicher des Browsers nicht.
export const REF={key:'bb-ref',home:'gelb',alle:false};
export const allJobs=()=>Object.entries(JOBS).filter(([k])=>k!=='ordner_verwaltung'||v11());
export const pickLook=on=>`<fieldset style="border:0;margin:0;padding:0;min-width:0"><legend style="font-size:14.5px;font-weight:700;padding:0 0 6px">Farbe</legend><div class="seg">${Object.entries(LOOK).filter(([k])=>(k!=='grau'||v10())&&(k!=='gruen'||v12())||k===on).map(([k,l])=>`<label><input type="radio" name="look" value="${k}"${k===on?' checked':''}><span><i class="dot dot-${k}" aria-hidden="true"></i>${l}</span></label>`).join('')}</div></fieldset>`;
export const jobName=k=>JOBS[k]||S.data?.jobs?.find(j=>j.key===k)?.name||'';
// Coach, Admin oder Globaladmin. Admins brauchen ab Schritt 8 dafür den Code aus der Authenticator-App, ohne gelten sie als Mitglied.
export const coachy=m=>!!ROLE[m?.role]&&(m.role==='coach'||!('aal'in m)||m.aal==='aal2');
// Wer Trainings aller Teams plant und das Team oben wählt: Admins, ab Schritt 13 auch alle Coaches
export const trainer=d=>!!d?.me&&(boss(d)||(d.me.db||0)>=13&&coachy(d.me));
// offen: dazu «Noch offen», für alle, die noch nicht wissen, wo sie spielen
export const pickTeam=(legend,keys,on,offen)=>`<fieldset style="border:0;margin:0;padding:0;min-width:0"><legend style="font-size:14.5px;font-weight:700;padding:0 0 6px">${legend}</legend><div class="seg">${keys.map(k=>`<label><input type="radio" name="team" value="${esc(k)}"${k===on?' checked':''}><span>${esc(teamOf(k).name)}</span></label>`).join('')}${offen?'<label><input type="radio" name="team" value=""><span>Noch offen</span></label>':''}</div></fieldset>`;
export const group=(title,items)=>fill(T('group'),{TITLE:title,ITEMS:items}),main=(body,gap=28)=>fill(T('main'),{BODY:body,GAP:gap});
export const head=(title,action='',sub='',size='36px')=>fill(T(coachy(S.data.me)?'head-k':'head-m'),{TITLE:title,ACTION:action,SUB:sub,HSIZE:size});
export const back=(title,sub='',size=34,action='')=>fill(T(coachy(S.data.me)?'back-k':'back-m'),{TITLE:title,SUB:sub,SIZE:size,ACTION:action});

// «Dabei: 8», auf Französisch mit Abstand vor dem Doppelpunkt
export const mitZahl=(t,n)=>`${t}${sprache.loc()==='fr-CH'?'\u00a0':''}: ${n}`;
export const num=n=>n??'–',RED='#C2231B',GREEN='#1B7A35',GOLD='#E4B009';

// Datenschutz: liegt über der Seite, damit nichts verloren geht, was schon eingetippt ist
export const privacy=()=>$$('#app [data-ds]').forEach(b=>b.onclick=()=>sheet(/*@titel*/'Datenschutz\u00aderklärung',erklaerung()));
// Bei einer anderen Sprache steht oben, dass es diesen Teil nur auf Deutsch gibt, auf Französisch bei «Lernen», dass er auf Englisch ist
export const NUR_DE=SP==='de'?'':'<p class="spr-n">Dieser Teil ist auf Deutsch.</p>',NUR_EN=SP==='fr'?'<p class="spr-n">Dieser Teil ist auf Englisch.</p>':'';
export const erklaerung=()=>(SP==='de'?'':'<p style="margin:0 4px;font-size:15.5px;font-weight:700;line-height:1.45">Diese Erklärung gibt es nur auf Deutsch. Verstehst du etwas nicht, frag uns.</p>')+T('ds');
// Text von Mitgliedern: harmlos machen, Adressen im Internet werden zu Links
export const linked=t=>esc(t).replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g,u=>`<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
