# Quelltext der Blackbucks-App

Aus diesen Dateien entsteht `../index.html`. Hier stehen keine Passwörter. Der Schlüssel in `config.json` ist der öffentliche von Supabase.

- `app.js` und `teile/`: was die App macht (Reiter und Laden der Daten, Anmeldung, Tutorial, Training, Kalender mit seinen Formularen, Start mit Info, Kontakt und Profil, Fotos, Admin mit Archiv, Seiten aus Bausteinen, Zwei-Faktor für Admins, Bereich des Globaladmins, Trainingsordner, Videos verkleinern, Mitteilungen)
- `vorlagen.mjs`, `stil.css` und `design/`: wie sie aussieht
- `build.mjs`: baut daraus eine einzige Datei
- `datenbank/`: die Texte für den SQL Editor, der Reihe nach. In Teil 1 trägt man dort das Vereinspasswort ein, nie hier.
- `test/`: prüft Regeln, Rechte und Bedienung mit einer eigenen Testdatenbank

Was den Verein betrifft, zum Beispiel Namen, HV-Beschlüsse oder Links ins Google Drive, steht nur in der Datenbank. Dieser Ordner ist öffentlich. Auch die Übungen im Trainingsordner stehen nur dort, die Videos dazu im privaten Speicher «ordner» von Supabase.

Bauen: `npm ci`, dann `npm run build`. Testen: `npm test`.

Den Globaladmin bestimmt man einmal im SQL Editor: `update public.profiles set role = 'globaladmin' where id = '…';`. Alle anderen Rollen vergibt er in der App.

Ab Teil 8 brauchen Admins neben dem Passwort einen Code aus einer Authenticator-App. Ist das Handy des Globaladmins weg und hat er die App auf keinem zweiten Gerät, löscht man im SQL Editor seine Authenticator-App: `delete from auth.mfa_factors where user_id = (select id from auth.users where email = '…');`. Danach richtet er nach dem Anmelden eine neue ein.

Videos im Trainingsordner verkleinert die App vor dem Hochladen auf höchstens 640 × 360 Punkte, etwa 1 MB pro 10 Sekunden (`teile/video.js`). Das Handy spielt das Video dafür einmal ab, darum dauert es so lange wie das Video. Kann ein Browser das nicht, lädt die App das Original hoch, wenn es höchstens 50 MB hat.

Ab Teil 11 prüft die Rolle «Trainingsordner (Verwaltung)» die Übungen der Coaches, bevor sie im Ordner stehen. Die Rolle steht nirgends in der App, nur im Admin bei den Mitgliedern. Nur sie ordnet die Themen und ändert Übungen, die schon im Ordner stehen. Was ein Text im SQL Editor direkt in den Ordner einträgt, gilt als freigegeben.

Events ohne Zeit (00:00) zeigt die App nur mit dem Datum, zum Beispiel wenn die Zeit noch nicht feststeht.

Ab Teil 12 können Trainings mehreren Teams gehören (nur Admins wählen die Teams), es gibt die Teamfarbe Grün, Events speichern ihr Bild, und der Globaladmin löscht gesperrte Personen ganz. Die Bilder für Events liegen in `../bilder/`: je Teamfarbe Event und Gameday, dazu Film Study, Home Game, Playoffs und Training für alle, und HV, Bowls, Weekend und Event für den ganzen Verein (`teile/bilder.js`). Für die Kurse liegen dort `ref.jpg` und `js.jpg`.

Die Anmeldung gilt nur, solange die App benutzt wird: Nach 10 Minuten ohne Tippen, oder wenn die App 10 Minuten zu war, meldet sie ab (`app.js`). Supabase selbst kann das erst im bezahlten Plan.

Ab Teil 13 planen alle Coaches Trainings für alle Teams (ohne Verein). Im Reiter Training sehen Coaches und Admins unter «Auswertung» die Präsenz ihres Teams und das Archiv der Trainings (`teile/training.js`, `teile/archiv.js`). In der Präsenz zählen nur Trainings, die im Archiv bestätigt sind (`trainings.checked_at`).

Ab Teil 14 gibt es Push-Nachrichten (`teile/push.js`, `sw.js`, `supabase/push.ts`). Jedes Handy schaltet sie im Profil selbst ein. Um 11:00, eine Stunde vor dem Anmeldeschluss, erinnert die App alle Eingeladenen, die noch nicht geantwortet haben. Zu jedem Event plant, wer es ändern darf, eine Nachricht mit Zeit und Text. Verschickt werden sie von der Funktion «push» in Supabase (Edge Functions, «Verify JWT» aus). Die Datenbank ruft sie jede Minute auf, wenn etwas fällig ist (pg_cron und pg_net), und schickt einen Schlüssel mit, den nur sie kennt. Die Schlüssel für die Push-Dienste (VAPID) erzeugt die Funktion beim ersten Aufruf und legt sie in `private.push_config` ab; sie stehen nirgends sonst. Auf dem iPhone gehen Push-Nachrichten nur aus der App auf dem Home-Bildschirm (ab iOS 16.4).

Ab Version 17 gibt es ein Tutorial für Coaches (`teile/tutorial.js`, die Folien in `vorlagen.mjs`). Wer die Rolle Coach bekommt, sieht auf der Startseite einmal die Karte «Hey Coach». Ob jemand das Tutorial angesehen, übersprungen oder die Karte geschlossen hat, merkt sich die Datenbank mit dem Eintrag `tutcoach` in `profiles.done`, also auf jedem Handy. Danach steht es im Profil unter «Tutorial für Coaches», auch für Admins.

Ab Teil 15 steht der Name der App nicht mehr im Titel der Push-Nachrichten, weil das Handy ihn selbst dazuschreibt (Training: «Meld dich an!», Event: der Name des Events). Bei Kontakt stehen keine Admins mehr, dafür ein Globaladmin als Ansprechperson für die App; gibt es mehrere, der mit dem ältesten Konto. Mehrere Mitteilungen liegen auf der Startseite als Stapel übereinander (`teile/mitteilungen.js`). Schalter, die sofort speichern (Push, WhatsApp), sind danach 1,5 Sekunden gesperrt.

Ab Version 19 übernimmt man Termine in den eigenen Kalender (`teile/ics.js`): einzeln beim geöffneten Training («Wer kommt?») oder Event, mehrere unter Kalender → Download. Die Kalender-Datei (.ics) entsteht auf dem Handy. Auf Android wählt man Google Kalender (ein ausgefüllter Termin) oder die Datei. Events ohne Zeit und über mehrere Tage stehen ganztägig im Kalender, Events mit Zeit mit 2 Stunden, weil die App keine Endzeit kennt.

Ab Version 20 (mit Datenbank-Schritt 16) klappt das auch auf dem iPhone: Eine Datei direkt aus der App übernimmt das iPhone nicht (ein `data:`-Link tut gar nichts). Darum legt die App die Datei kurz in einen eigenen Ordner im privaten Speicher «kalender» (nur Kalender-Dateien, höchstens 256 KB und 10 Dateien pro Person, nur die Person selbst kommt an ihren Ordner) und zeigt «Apple Kalender» als Link, der 10 Minuten gilt. Aus der App auf dem Home-Bildschirm öffnet das iPhone eine andere Adresse in einem Safari-Fenster über der App, dort erscheinen die Termine mit «Alle hinzufügen». Beim nächsten Mal löscht die App die alte Datei. Auf Android und am Computer geht die Datei weiterhin über keinen Server. Der Knopf unten im Reiter Download steht auf weissem Grund über die ganze Breite.

Ab Version 20.1 steht in den Kalender-Einträgen kein Link mehr (das iPhone zeigte den Link zur App als Karte unter «Ort»). Den Link zur Anmeldung eines Kurses gibt es weiterhin in den Notizen.

Ab Version 20.2 steht beim Anmelden zuoberst «Neu hier? So funktioniert die Anmeldung»: ein Fenster erklärt den Ablauf (eigenes Konto mit E-Mail und eigenem Passwort, Code aus der E-Mail, dann das Vereinspasswort). Unter «Dein Konto» gibt es «Passwort zurücksetzen»: Die App schickt einen Code an die eigene E-Mail-Adresse, dann wählt man ein neues Passwort (`newPw` in `teile/anmelden.js`, mit «Zurück» in die App). In allen Texten heisst es «Button» statt «Knopf».

Ab Version 21 (mit Datenbank-Schritt 17 und der Funktion «kalender») gibt es zuoberst im Download «Kalender abonnieren»: Jede Person bekommt einen eigenen geheimen Link (`public.abo_link`, gespeichert in `private.abos`). Die Funktion `supabase/kalender.ts` gibt dazu die Trainings und Events der eigenen Teams und des Vereins heraus, ohne Refkurse und ohne Namen (`private.abo_feed`, nur über die direkte Verbindung der Funktion erreichbar). Abgesagte bleiben als abgesagt drin. Auf dem iPhone öffnet ein `webcal:`-Link «Abonnieren», sonst Google Kalender im Browser oder «Link kopieren». «Neuen Link machen» macht den alten ungültig. Die Funktion richtet man ein wie «push» und schaltet «Verify JWT» aus.

Ab Version 22 (mit Datenbank-Schritt 18) gibt es **Ref-Einsätze**: Coaches und Admins planen im Reiter Training unter «Ref-Einsätze» für das oben gewählte Team, wer an welchem Spiel welche Position pfeift (Head Ref, Down Judge, Line Judge, Field Judge). Ein Einsatz hat ein Datum, einen freiwilligen Titel und Ort und bis zu 12 Spiele mit Zeit. Gespeichert wird alles auf einmal mit `public.ref_save` (Tabellen `private.ref_einsaetze`, `ref_spiele`, `ref_slots`, nur über die Funktionen erreichbar). Das Team sieht alle seine Einsätze auf der Startseite bei «Nächste Events» (`private.refs_json` in `private.list_for`), wer eingeteilt ist, sagt pro Spiel zu oder ab (`public.ref_answer`, bis das Spiel beginnt). Neu Eingeteilte bekommen eine Push-Nachricht, ebenso wer nicht mehr eingeteilt ist und bei einem neuen Datum oder einer neuen Zeit alle Betroffenen. Der Coach, der zuletzt gespeichert hat, bekommt eine bei einer Absage. Dieselbe Nachricht geht höchstens einmal in 10 Minuten raus. Drei Monate nach dem Datum löscht die Datenbank einen Einsatz beim nächsten Speichern. Die eigenen Einsätze stehen auch im Download, beim Termin unter «In meinen Kalender» und, mit dem neuen Text der Funktion «kalender», im Kalender-Abo.

Ab Version 22 gibt es für alle den Reiter **Ref**: die Ref-App (`teile/refapp.js`) mit Münzwurf, Uhr mit Halbzeiten, Warnung und Timeouts, Punkten und Stats pro Spieler, Fouls nach Strafe mit Suche und eigenen Fouls, Spielprotokoll und Spielbericht zum Kopieren, und den Einstellungen. Alles bleibt im `localStorage` des Handys (`bb-ref`), nichts geht an die Datenbank, darum läuft die Ref-App auch vor Schritt 18. Die Uhr rechnet mit der Uhrzeit, sie stimmt also auch nach einer Pause oder einem Neuladen. Solange die Uhr oder ein Timeout läuft, meldet die App niemanden ab (`refBis` in `app.js`), danach gelten wieder 10 Minuten. Ton und Vibration kommen nur, solange die App offen ist.
