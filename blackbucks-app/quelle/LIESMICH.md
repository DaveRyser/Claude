# Quelltext der Blackbucks-App

Aus diesen Dateien entsteht `../index.html`. Hier stehen keine Passwörter. Der Schlüssel in `config.json` ist der öffentliche von Supabase.

- `app.js`: was die App macht
- `build.mjs` und `design/`: wie sie aussieht
- `datenbank/`: die Texte für den SQL Editor, der Reihe nach. In Teil 1 trägt man dort das Vereinspasswort ein, nie hier.
- `test/`: prüft Regeln, Rechte und Bedienung mit einer eigenen Testdatenbank

Bauen: `npm ci`, dann `npm run build`. Testen: `npm test`.

Den Globaladmin bestimmt man einmal im SQL Editor: `update public.profiles set role = 'globaladmin' where id = '…';`. Alle anderen Rollen vergibt er in der App.
