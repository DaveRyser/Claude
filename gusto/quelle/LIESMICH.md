# Gusto, Quelle

Hier stehen die Rezepte als einfacher Text. `daten.js` im Ordner darüber wird daraus gebaut, dort nichts von Hand ändern.

```
node bau.mjs                 baut daten.js und meldet Fehler
node bau.mjs alles           zeigt auch Hinweise
node bau.mjs zeig Gratin     druckt fertige Rezepte zum Durchlesen
```

- `zutaten.txt`: Zutaten mit Abteilung, Migros-Packungen, Saison und Merkmalen. Ein `*` heisst: Packung online bei Migros gefunden. Alle anderen sind übliche Grössen, die Preise sind Schätzungen.
- `naehrwerte.txt`: Eiweiss und Energie jeder Zutat, zum grössten Teil aus der Schweizer Nährwertdatenbank des BLV. Daraus rechnet `bau.mjs` das Eiweiss pro Portion. Die Energie braucht es nur für das Merkmal «High Protein», die App zeigt sie nicht.
- `vorlagen.txt`: Kurzformen (`<r>` = Reis kochen) und Vorlagen für ähnliche Gerichte (`=risotto;…`).
- `rezepte/*.txt`: zwei Zeilen pro Rezept, oben `Name|Minuten|Merkmale|Zutaten`, darunter die Schritte, mit `;` getrennt. Mengen gelten pro Portion, mit `b4` für ein ganzes Rezept (4 Portionen) und mit `b12=Stück` für ein ganzes Blech.

Beim Bauen wird jedes Rezept geprüft: Kommt jede Zutat in der Anleitung vor und umgekehrt, stimmt «vegan», passt die Zeit, gibt es eine Ofentemperatur, steht bei Poulet und Hackfleisch, wann es durch ist.

**High Protein** heisst hier: ein Hauptgericht hat mindestens 30 g Eiweiss pro Portion (Zmorge, Zvieri, Dessert und Apéro mindestens 15 g), und mindestens ein Fünftel der Energie kommt aus Eiweiss. Das zweite verlangt auch das Lebensmittelrecht für diese Bezeichnung. Gerichte, bei denen das Eiweiss vor allem aus fettem Käse kommt (Fondue, Raclette), zählen nicht dazu.

**Muskelaufbau** plant vier Mahlzeiten am Tag mit zusammen 1,6 g Eiweiss pro Kilo Körpergewicht (Schoenfeld und Aragon 2018). Zmorge und Zvieri stehen in `rezepte/21-zmorge.txt` und füllen die Lücke zwischen den Hauptmahlzeiten und dem Ziel. Wer viel braucht, bekommt grössere Portionen (1¼ oder 1½). Mit dem Merkmal `haltbar` hält etwas eine Woche statt vier Tage, das ist wichtig für Rezepte, die für mehrere Tage reichen.

**Protein-Kaffee und Kreatin** sind zwei Schalter in der Zielkarte. Für neue Besucher sind sie aus.

- Der Kaffee (Migros High Protein Coffee, 270 ml) steht als einziger Eintrag mit dem Merkmal `fertig` in `rezepte/21-zmorge.txt`: gekauft statt gekocht. Er kommt nur in den Plan, wenn der Schalter an ist, dann etwa jeden zweiten bis dritten Tag als Zvieri, nie an zwei Tagen nacheinander. Es ist immer ein ganzer Becher pro Person, auch bei grösseren Portionen. Der Eiweisswert (7,2 g pro 100 g) kommt aus Open Food Facts, ist also nicht amtlich.
- Kreatin lässt sich pro Tag abhaken. Die App nennt 3 g am Tag, wie auf der Packung von Prozis. Es zählt nicht als Eiweiss und steht nicht auf der Einkaufsliste, nur bei «Hast du wohl schon».

Die Anleitungen sind selbst geschrieben. 35 Gerichte haben einen Link zum Rezept bei Swissmilk. Saison der Gemüse nach dem Gemüse-ABC von SRF Kassensturz.

Nach einer Änderung in `../sw.js` die `VERSION` erhöhen, sonst bekommen installierte Apps nichts davon mit.
