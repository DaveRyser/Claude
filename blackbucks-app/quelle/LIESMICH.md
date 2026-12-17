# Quelltext der Blackbucks-App

Aus diesen Dateien entsteht `../index.html`. Hier stehen keine Passwörter. Der Schlüssel in `config.json` ist der öffentliche von Supabase.

- `app.js` und `teile/`: was die App macht (Reiter und Laden der Daten, Anmeldung, Tutorial, Training, Kalender mit seinen Formularen, Start mit Info, Kontakt und Profil, Fotos, Admin mit Archiv, Seiten aus Bausteinen)
- `vorlagen.mjs`, `stil.css` und `design/`: wie sie aussieht
- `build.mjs`: baut daraus eine einzige Datei
- `datenbank/`: die Texte für den SQL Editor, der Reihe nach. In Teil 1 trägt man dort das Vereinspasswort ein, nie hier.
- `test/`: prüft Regeln, Rechte und Bedienung mit einer eigenen Testdatenbank

Was den Verein betrifft, zum Beispiel Namen, HV-Beschlüsse oder Links ins Google Drive, steht nur in der Datenbank. Dieser Ordner ist öffentlich.

Bauen: `npm ci`, dann `npm run build`. Testen: `npm test`.

Den Globaladmin bestimmt man einmal im SQL Editor: `update public.profiles set role = 'globaladmin' where id = '…';`. Alle anderen Rollen vergibt er in der App.
