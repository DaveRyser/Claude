# Gusto, Quelle

Hier stehen die Rezepte als einfacher Text. `daten.js` im Ordner darüber wird daraus gebaut, dort nichts von Hand ändern.

```
node bau.mjs                 baut daten.js und meldet Fehler
node bau.mjs alles           zeigt auch Hinweise
node bau.mjs zeig Gratin     druckt fertige Rezepte zum Durchlesen
```

- `zutaten.txt`: Zutaten mit Abteilung, Migros-Packungen, Saison und Merkmalen. Ein `*` heisst: Packung online bei Migros gefunden. Alle anderen sind übliche Grössen, die Preise sind Schätzungen.
- `vorlagen.txt`: Kurzformen (`<r>` = Reis kochen) und Vorlagen für ähnliche Gerichte (`=risotto;…`).
- `rezepte/*.txt`: zwei Zeilen pro Rezept, oben `Name|Minuten|Merkmale|Zutaten`, darunter die Schritte, mit `;` getrennt. Mengen gelten pro Portion, mit `b4` für ein ganzes Rezept (4 Portionen) und mit `b12=Stück` für ein ganzes Blech.

Beim Bauen wird jedes Rezept geprüft: Kommt jede Zutat in der Anleitung vor und umgekehrt, stimmt «vegan», passt die Zeit, gibt es eine Ofentemperatur, steht bei Poulet und Hackfleisch, wann es durch ist.

Die Anleitungen sind selbst geschrieben. 35 Gerichte haben einen Link zum Rezept bei Swissmilk. Saison der Gemüse nach dem Gemüse-ABC von SRF Kassensturz.

Nach einer Änderung in `../sw.js` die `VERSION` erhöhen, sonst bekommen installierte Apps nichts davon mit.
