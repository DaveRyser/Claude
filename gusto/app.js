/* Gusto: Oberfläche. Die Auswahl der Menüs und die Einkaufsliste rechnet logik.js, die Rezepte stehen in daten.js. */
(function () {
  'use strict';
  const L = window.Logik, by = L.by, app = document.getElementById('app'), KEY = 'gusto.v1';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const eins = a => [...new Set(a)];
  /* Kurze Wörter wie «One-Pot» nicht trennen, lange wie «Hackfleisch-Bohnen-Pfanne» dürfen nach dem Bindestrich umbrechen */
  const fest = n => esc(n).split(' ').map((x, i, a) => a.length > 1 && x.length < 15 ? x.replace(/-(?=\S)/g, '-\u2060') : x).join(' ');
  const gross1 = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  const reihe = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];

  /* ---------- Speicher ---------- */
  const P = { tage: 3, pers: 1, saison: 'auto', kost: '', fest: { pers: 1, saison: 'auto' }, plan: null, x: [], w: null, start: '', msgs: [], done: {}, like: [], nie: [], zuletzt: [], kg: 0, mahl: '', ohneF: false, kaffee: false, kreatin: false, genommen: [] };
  const V = { view: 'start', at: null, text: '', busy: false, hell: '', q: '', kat: '', sais: '', nur: new Set(), zeig: 40, wohin: false, n: 0 };
  const tagId = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const ausId = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const tageBis = s => Math.round((ausId(s) - ausId(tagId(new Date()))) / 864e5);
  const hatPlan = () => !!P.plan;
  function speichern() { try { localStorage.setItem(KEY, JSON.stringify({ ...P, msgs: P.msgs.slice(-12) })); } catch (e) { /* Speicher voll oder gesperrt: die App läuft trotzdem weiter */ } }
  function laden() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!s || typeof s !== 'object') return;
      for (const k in P) if (k in s && s[k] != null) P[k] = s[k];
      const da = id => !!by(id); P.like = P.like.filter(da); P.nie = P.nie.filter(da); P.zuletzt = P.zuletzt.filter(da);
      P.x = P.x.filter(e => da(e.id) && e.n > 0);
      if (P.plan) P.plan.forEach(d => { for (const k in L.KLEIN) if (d[k] && !da(d[k])) delete d[k]; });
      if (P.plan && (P.plan.some(d => !da(d.a) || d.m && !da(d.m)) || !P.start || tageBis(P.start) + Math.max(P.plan.length, 3) <= 0)) leeren();
      if (P.plan) P.w = { ...L.leerW(), ...P.w };
      // Wer Gusto schon vor Version 1.2 benutzt hat, bekommt Protein-Kaffee und Kreatin eingeschaltet. Ein Plan, der schon läuft, bleibt, wie er ist.
      if (!('kaffee' in s)) { P.kaffee = P.kreatin = true; if (P.plan && P.w.muskel) P.msgs.push({ t: 'Neu dabei: dein Protein-Kaffee und Kreatin. Der Kaffee kommt ab dem nächsten Plan mit, das Kreatin kannst du ab jetzt abhaken.' }); speichern(); }
    } catch (e) { leeren(); }
  }
  function leeren() { Object.assign(P, P.fest); if (P.plan) P.zuletzt = eins([...L.ids(P.plan), ...P.x.map(e => e.id), ...P.zuletzt]).slice(0, 40); P.plan = null; P.x = []; P.w = null; P.msgs = []; P.done = {}; P.start = ''; P.mahl = ''; }

  /* ---------- Fotos (nur auf diesem Gerät, in IndexedDB) ---------- */
  const foto = new Set(), bildUrl = new Map(); let db = null;
  const oeffne = () => new Promise((ja, nein) => { if (db) return ja(db); let r; try { r = indexedDB.open('gusto', 1); } catch (e) { return nein(e); } r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => { db = r.result; db.onclose = () => { db = null; }; ja(db); }; r.onerror = () => nein(r.error); });
  const laden1 = (art, tu) => oeffne().then(d => new Promise((ja, nein) => { const t = d.transaction('fotos', art), r = tu(t.objectStore('fotos')); if (art === 'readonly') r.onsuccess = () => ja(r.result); else t.oncomplete = () => ja(); t.onerror = t.onabort = () => nein(t.error); }));
  const bild = async id => { if (bildUrl.has(id)) return bildUrl.get(id); const f = await laden1('readonly', s => s.get(id)); if (!f) return ''; const u = URL.createObjectURL(new Blob([f.b], { type: f.t || 'image/jpeg' })); bildUrl.set(id, u); return u; };
  /* Foto verkleinern, damit hunderte Platz haben */
  async function klein(file) {
    let q; try { q = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
      q = await new Promise((ja, nein) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ja(i); }; i.onerror = () => { URL.revokeObjectURL(u); nein(new Error('Bild unlesbar')); }; i.src = u; });
    }
    const w = q.naturalWidth || q.width, h = q.naturalHeight || q.height, f = Math.min(1, 1280 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * f); c.height = Math.round(h * f); c.getContext('2d').drawImage(q, 0, 0, c.width, c.height); if (q.close) q.close();
    const b = await new Promise(ja => c.toBlob(ja, 'image/jpeg', .84)); if (!b) throw new Error('Bild unlesbar'); return b.arrayBuffer();
  }
  async function fotoDazu(id, file) {
    hinweis('Foto wird gespeichert ...', 8000);
    try {
      const b = await klein(file); await laden1('readwrite', s => s.put({ b, t: 'image/jpeg', zeit: Date.now() }, id));
      if (bildUrl.has(id)) { URL.revokeObjectURL(bildUrl.get(id)); bildUrl.delete(id); }
      foto.add(id); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      if (V.view === 'recipe' && aktuell() === id) { zeichne(); const m = app.querySelector('main'); if (m) m.scrollTo({ top: 0, behavior: 'smooth' }); }
      hinweis('Foto gespeichert. Es steht jetzt zuoberst.');
    } catch (e) { hinweis(/unlesbar/.test(e && e.message) ? 'Dieses Bild kann ich nicht lesen. Versuch ein anderes.' : 'Das Foto liess sich nicht speichern. Vielleicht ist der Speicher voll.'); }
  }
  async function fotoWeg(id) { try { await laden1('readwrite', s => s.delete(id)); } catch (e) { return hinweis('Das Foto liess sich nicht löschen.'); } if (bildUrl.has(id)) { URL.revokeObjectURL(bildUrl.get(id)); bildUrl.delete(id); } foto.delete(id); zeichne(); hinweis('Foto gelöscht.'); }
  /* Bilder erst laden, wenn sie auf dem Bildschirm gebraucht werden */
  function bilderFuellen() { app.querySelectorAll('img[data-foto]').forEach(i => { const id = i.dataset.foto; i.removeAttribute('data-foto'); bild(id).then(u => { if (u) i.src = u; else i.remove(); }).catch(() => i.remove()); }); }

  /* ---------- Kleinkram ---------- */
  let hT = 0; const hinweis = (t, ms = 2600) => { let e = document.querySelector('.hinweis'); if (!e) { e = document.createElement('div'); e.className = 'hinweis'; e.setAttribute('role', 'status'); document.body.append(e); } e.textContent = t; e.hidden = false; clearTimeout(hT); hT = setTimeout(() => { e.hidden = true; }, ms); };
  const S = () => L.L({ mask: L.maske(P.saison), kost: P.kost, nie: P.nie, like: P.like, zuletzt: P.zuletzt });
  const WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const tagName = i => { const n = tageBis(P.start) + i; if (n >= -1 && n <= 1) return ['Gestern', 'Heute', 'Morgen'][n + 1]; const d = ausId(P.start); d.setDate(d.getDate() + i); return WT[d.getDay()]; };
  const wann = i => { const t = tagName(i); return /^(Gestern|Heute|Morgen)$/.test(t) ? t.toLowerCase() : 'am ' + t; };
  const chf = x => (Math.round(x * 10) / 10).toFixed(2);
  /* Muskelaufbau: Tagesziel aus dem Gewicht. Wer viel braucht, bekommt grössere Portionen, darum rechnet die App mit «leute» statt mit Personen. */
  const kg = () => P.kg || 75, KG = [50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120], zielVon = w => w && w.muskel ? L.tagesziel(kg()) : 0;
  const grVon = w => zielVon(w) ? L.portionen(zielVon(w), mitEinstellung(w).diet) : 1, leute = (w = P.w) => P.pers * grVon(w), ew = (r, w = P.w) => gramm(r.ew * (r.fertig ? 1 : grVon(w))), gramm = x => Math.round(x) + '\u00a0g Eiweiss';
  const ewZiel = (w, mahl) => zielVon(w) ? L.ewHaupt(zielVon(w) / grVon(w), mahl) : 0;
  const ergaenze = (w, plan, o) => L.fuelle(w, plan, S(), { mahl: P.mahl, ziel: zielVon(w) / grVon(w), pers: leute(w), gr: grVon(w), ohneF: P.ohneF, heute: -tageBis(P.start), extras: P.x, kaffee: P.kaffee ? 1 : 0, ab: abHeute(), ...o });
  /* Ein gekaufter Becher ist für alle gleich gross, darum zählen dort nur die Personen */
  const KUEHL = 'fertig aus dem Kühlregal', gekauft = id => !!id && by(id).fertig, portion = (i, k) => gekauft(P.plan[i][k]) ? P.pers : L.portion(P.plan, i, k, leute());
  /* Ab welchem Tag im Plan kommt noch ein Zvieri? Am Abend ist der von heute vorbei. */
  const abHeute = () => Math.max(0, -tageBis(P.start) + (new Date().getHours() >= 18));
  const personen = n => n === 1 ? '1 Person' : n + ' Personen';
  const knapp = m => m < 100 ? m + ' Min.' : L.bruch(Math.round(m / 15) / 4) + ' Std.';
  const dauer = m => m < 60 ? m + ' Min.' : m % 60 ? Math.floor(m / 60) + ' Std. ' + m % 60 + ' Min.' : m / 60 + ' Std.';

  const IC = {
    logo: (g, a = '') => `<svg viewBox="0 0 40 40" width="${g}" height="${g}" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#31553C"/><path d="M8.1 19.1h23.8C31 27 26.4 30.9 22.5 30.9h-5C13.6 30.9 9 27 8.1 19.1Z" fill="#D9AF4C"/><rect x="16" y="31" width="8.1" height="2.1" rx="1" fill="#FDF8E0"/><g fill="none" stroke="#FDF8E0" stroke-width="1.8" stroke-linecap="round"><path ${a && 'class="a"'} d="M15.1 10.8c-2 1.6-2 3.8.1 5.4"/><path ${a && 'class="b"'} d="M21.1 7.8c-2.2 2.8-2.2 6.1 0 8.4"/><path ${a && 'class="c"'} d="M26.1 10.8c-1.7 1.8-1.7 3.8.1 5.4"/></g></svg>`,
    s: (d, g = 22, w = 2, c = 'currentColor') => `<svg viewBox="0 0 24 24" width="${g}" height="${g}" aria-hidden="true" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
  };
  const KORB = 'M3 9h18l-2 11H5L3 9ZM8 9l3-6M16 9l-3-6M9 13v3M15 13v3', BUCH = 'M12 6.500C10 5 7 4.500 4 5v13.500c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500ZM12 6.500V20', TAUSCH = 'M4 9h13l-3.500-3.500M20 15H7l3.500 3.500', PFEIL = 'M6 9l6 6 6-6', KAMERA = 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4V8ZM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600Z', EXTERN = 'M13 5h6v6M19 5l-9 9M10 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4', HERZ = 'M12 20C6 15.500 3.500 12.500 3.500 9a4.300 4.300 0 0 1 8.500-1.300A4.300 4.300 0 0 1 20.500 9c0 3.500-2.500 6.500-8.500 11Z';
  const wahl = (label, tu, wert, opt, kl = '') => `<div class="wahl ${kl}"><select aria-label="${label}" data-c="${tu}">${opt.map(([v, t]) => `<option value="${v}"${String(v) === String(wert) ? ' selected' : ''}>${t}</option>`).join('')}</select>${IC.s(PFEIL, kl === 'k' ? 16 : 18, 2.4, '#48744F')}</div>`;
  const TAGE = [1, 2, 3, 4, 5, 6, 7].map(n => [n, n === 1 ? '1 Tag' : n + ' Tage']), PERS = [...Array(12)].map((_, i) => [i + 1, personen(i + 1)]);
  const SAISON = [['auto', 'Saison jetzt'], ['f', 'Frühling'], ['s', 'Sommer'], ['h', 'Herbst'], ['w', 'Winter'], ['alle', 'Ganzes Jahr']], KOST = [['', 'Alles'], ['o', 'Vegetarisch'], ['v', 'Vegan'], ['m', 'Mit Fleisch'], ['f', 'Mit Fisch']];

  /* ---------- Ansichten ---------- */
  function kopf(sub, zurueckText) {
    const e = hatPlan() && !V.busy ? einkauf() : null, offen = e ? e.kauf.filter(x => !P.done[x.k]).length : 0;
    const links = sub ? `<button class="zurueck" data-a="zurueck">${IC.s('M15 5l-7 7 7 7', 24, 2.2)}${zurueckText}</button>` : `<div class="marke">${IC.logo(40)}<span>Gusto</span></div>`;
    const buch = V.view === 'start' ? `<button class="wort" data-a="alle">${IC.s(BUCH, 21, 1.9)}Rezepte</button>` : V.view === 'chat' ? `<button class="rund" data-a="alle" aria-label="Alle Rezepte">${IC.s(BUCH, 21, 1.9)}</button>` : '';
    const korb = e && V.view !== 'list' ? `<button class="korb" data-a="liste" aria-label="Einkaufsliste, ${offen} offen"><i>${offen}</i><span class="rund">${IC.s(KORB)}</span></button>` : '';
    return `<header class="kopf">${links}<div class="rechts">${buch}${korb}</div></header>`;
  }
  const NUDELN = `<svg viewBox="14 10 222 142" role="img" aria-label="Dampfende Schale mit Nudeln"><circle cx="127.5" cy="82.5" r="61.5" fill="#DFB957"/><path d="M60.2 18.3C62 26.3 64 28.5 71 30.3 64 32.1 62 34.300 60.200 42.300 58.400 34.300 56.400 32.100 49.400 30.300 56.400 28.500 58.400 26.300 60.200 18.300ZM35.200 95.600C37.400 105.900 39.700 108.700 48 111 39.700 113.300 37.400 116.100 35.200 126.400 33 116.100 30.700 113.300 22.400 111 30.700 108.700 33 105.900 35.200 95.600ZM223.800 67.400C225.500 74.800 227.200 76.800 233.500 78.400 227.200 80 225.500 82 223.800 89.400 222.200 82 220.400 80 214.100 78.400 220.400 76.800 222.200 74.800 223.800 67.400Z" fill="#CCA244"/><path d="M36.200 49.200l5.100 10.300M21 64.300l11.300 6.400M212.700 109.500l12.300 5.300M207.700 119.500l6.100 10.500M115.500 24c-5.500 5-5.500 10-1.500 15s4 8-.5 12.500M130.500 17c-5.500 5.500-6 10.500-1.500 17s3.500 9-.5 13.500M144.500 29c-4.500 4-4.500 7.500-.5 12s3 7-1.500 10.500" fill="none" stroke="#2C4E3A" stroke-width="3.300" stroke-linecap="round"/><path d="M168.700 68l48-41.700M182.800 73l46.900-26.800" fill="none" stroke="#2C4E3A" stroke-width="10.600" stroke-linecap="round"/><path d="M168.700 68l48-41.700M182.800 73l46.900-26.800" fill="none" stroke="#FEFBEE" stroke-width="4.200" stroke-linecap="round"/><g fill="#FEFBEE" stroke="#2C4E3A" stroke-width="3.300" stroke-linecap="round" stroke-linejoin="round"><path d="M61 92c3-17 15-27.500 31-27.500 11 0 20 4 25 11.500l3 16Z"/><path d="M70 92c3.500-13 12-20 23-20 6 0 11 1.500 15 4.500M79.500 92c3-8.500 8-13 14.500-13 3 0 5.500.6 7.500 1.700" fill="none"/><path d="M150 72c6-3 13-4.500 20-4.500 11 0 19 9.500 23.500 24.500H150Z"/><path d="M155 76.500c11-3.500 22-1 29.500 15.500M160 83c6.500-1.500 11 1.500 14.500 9" fill="none"/><path d="M87 92c10-20 28-32.500 46-32.500 16 0 24 14 29 32.500Z"/><path d="M120.500 65.500c17 .5 26 11 32 26.500M104 74c17-5.500 30 3.500 38.500 18M97.500 92c6-10 13-14.500 19.500-14.500 7 0 12.500 5 17 14.500M109.500 92c2-4.500 4.500-6.500 7-6.500s5 2 6.500 6.500" fill="none"/><path d="M85 72.500C87 57 75 48 60 47.500 61 62 69 75 85 72.500Z"/><path d="M85.800 71C84 57 90 45.500 101.700 43 106.500 56 100 69 85.800 71Z"/><path d="M70.500 58.500l13.500 13M96.500 53.500l-10 16" fill="none"/><path d="M52.500 86.300C60 112 84 138.500 127.500 138.500s67.500-26.500 75-52.200q-75 6.400-150 0Z"/><path d="M57.500 95.500q70 6.300 140 0M72.500 105q11 16 29 21" fill="none"/></g><path d="M183.800 97.200L197 96.200C188 118 168 137.500 127 138.200L115 138C148 134.500 174.500 117 183.800 97.200ZM101.500 137.500l-1.500 5q27.500 6.300 55 0l-1.500-5q-26 4-52 0Z" fill="#2C4E3A" stroke="#2C4E3A" stroke-width="1.500" stroke-linejoin="round"/></svg>`;
  const CHIPS = ['mit Käse', 'Suppe', 'Curry', 'schnell', 'High Protein', 'Muskelaufbau', 'Dessert', 'Apéro', 'Überrasch mich'];
  const teile = () => V.text.split(',').map(x => x.trim()).filter(Boolean), gleich = (a, b) => a.toLowerCase() === b.toLowerCase();
  const start = () => `${kopf()}<main tabindex="-1"><div class="innen start"><div class="bild">${NUDELN}<h1>Worauf hast du <em>Lust?</em></h1></div>
    <form class="feld eingabe" data-s="los"><textarea rows="2" aria-label="Worauf hast du Lust?" data-i="text" enterkeyhint="go" placeholder="Zum Beispiel Pasta mit Gemüse, ohne Pilze">${esc(V.text)}</textarea>
    <div class="zwei">${wahl('Anzahl Tage', 'tage', P.tage, TAGE)}${wahl('Anzahl Personen', 'pers', P.pers, PERS)}${wahl('Saison', 'saison', P.saison, SAISON)}${wahl('Ernährung', 'kost', P.kost, KOST)}</div>
    <button class="haupt" type="submit">Menü vorschlagen</button></form>
    <div class="pillen">${CHIPS.map(t => { const u = /^Über/.test(t); return `<button class="pille${u ? ' gelb' : ''}" data-a="chip" data-v="${t}"${u ? '' : ` aria-pressed="${teile().some(x => gleich(x, t))}"`}>${t}</button>`; }).join('')}</div></div></main>`;

  const mini = id => foto.has(id) ? `<img class="mini" data-foto="${id}" alt="">` : '';
  const zeile = o => `<div class="zeile${o.hell ? ' hell' : ''}"><button data-a="${o.a}" data-v="${o.v}">${mini(o.id)}<span class="was">${o.oben ? `<small>${o.oben}</small>` : ''}<b${o.rest ? ' class="rest"' : ''}>${o.name}</b>${o.unten ? `<small>${o.unten}</small>` : ''}</span>${o.min ? `<span class="min">${o.min}</span>` : ''}${o.herz ? `<span class="herz" role="img" aria-label="Mag ich">${IC.s(HERZ, 20, 2.2)}</span>` : ''}</button>${o.tausch ? `<button class="tausch" data-a="tausch" data-v="${o.v}" aria-label="${o.tauschText}">${IC.s(TAUSCH, 21)}</button>` : ''}</div>`;
  const warten = r => r.wart ? 'plus ' + dauer(r.wart) + ' zum ' + gross1(r.wartText) : '';
  const xArt = e => { const r = by(e.id); return r.haupt ? 'Zusätzlich' : r.kat; };
  const xMenge = e => { const r = by(e.id); return r.fertig ? e.n + ' Becher' : !r.batch ? 'für ' + personen(e.n) : r.batch * e.n + ' ' + r.was; };
  const kleinName = m => reihe([...m].sort().map(k => L.MNAME[k]));
  /* Für wie viele Tage reicht, was an diesem Tag gemacht wird? */
  const vorrat = (i, k) => { const g = L.gemacht(P.plan, k, leute()), id = P.plan[i][k]; let n = 1; for (let j = i + 1; j < P.plan.length; j++) if (P.plan[j][k] === id) { if (g[j] === 1) break; n++; } return n; };
  function zielKarte() {
    const g = grVon(P.w), ganz = P.plan.some(L.ganzerTag), a = P.plan.map((d, i) => d.m === null || ganz && !L.ganzerTag(d) ? 0 : L.tagEw(P.plan, i, g) * g).filter(Boolean), d = a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
    return `<section class="karte ziel"><div><h2>${gramm(zielVon(P.w))}</h2><p>Dein Ziel am Tag${P.pers > 1 ? ', pro Person' : ''}. ${d ? 'Geplant sind ' + (a.length > 1 ? 'im Schnitt ' : '') + d + '\u00a0g.' : 'Heute reicht es nur noch für den Znacht.'}</p></div>${wahl('Dein Gewicht', 'kg', kg(), eins([...KG, kg()]).sort((x, y) => x - y).map(n => [n, n + ' kg']), 'k')}<div class="dazu" role="group" aria-label="Dazu nehme ich"><p>Dazu</p>${DAZU.map(([k, t]) => `<button class="pille" data-a="dazu" data-v="${k}" aria-pressed="${k === 'kaffee' ? kaffeeAn() : P.kreatin}">${t}</button>`).join('')}</div></section>`;
  }
  const DAZU = [['kaffee', 'Protein-Kaffee'], ['kreatin', 'Kreatin']];
  /* Kreatin zum Abhaken: bei heute und den vergangenen Tagen. Beginnt der Plan erst morgen, beim ersten Tag. */
  const datum = i => { const d = ausId(P.start); d.setDate(d.getDate() + i); return tagId(d); };
  function kreatinZeile(i) {
    if (!P.kreatin || tageBis(P.start) + i > 0 && i) return ''; const t = datum(i), ja = P.genommen.includes(t);
    return `<div class="zeile"><button data-a="genommen" data-v="${t}" aria-pressed="${ja}"><span class="was"><b class="rest">Kreatin</b><small>${ja ? 'genommen' : '3\u00a0g in einem Glas Wasser'}</small></span><span class="kreis" aria-hidden="true">${IC.s('M5 12.500l4.500 4.500L19 7.500', 16, 3.4, '#273D31')}</span></button></div>`;
  }
  function chat() {
    const nurX = hatPlan() && !P.plan.length, e = hatPlan() ? einkauf() : null, arten = eins(P.x.map(xArt));
    const muskel = hatPlan() && !nurX && P.w.muskel, eiweiss = hatPlan() && !nurX && (P.w.muskel || P.w.prot), da = {}; if (hatPlan()) for (const k in L.KLEIN) da[k] = L.gemacht(P.plan, k, leute());
    const titel = nurX ? (arten.length === 1 && arten[0] !== 'Zusätzlich' ? `Dein <em>${arten[0]}</em>` : 'Dein <em>Plan</em>') : muskel ? 'Plan für <em>Muskelaufbau</em>' : `Dein Plan für <em>${P.plan && P.plan.length === 1 ? tagName(0).toLowerCase() : (P.plan || []).length + ' Tage'}</em>`;
    const msgs = P.msgs.map(m => m.me ? `<p class="ich" data-ich>${esc(m.t)}</p>` : `<p class="app">${esc(m.t)}</p>`).join('');
    const karten = !hatPlan() ? '' : P.plan.map((d, i) => `<section class="karte tag${tageBis(P.start) + i < 0 ? ' vorbei' : ''}"><div class="tagKopf"><h2>${tagName(i)}</h2>${muskel && d.m !== null ? `<span class="summe">${gramm(L.tagEw(P.plan, i, grVon(P.w)) * grVon(P.w))}</span>` : ''}</div>${L.MAHL.map(k => {
      if (d[k] == null) return ''; const rest = d[k] === '', r = by(rest ? P.plan[i - 1].a : d[k]), fertig = L.KLEIN[k] && da[k][i] === 2;
      return zeile({ id: rest ? '' : r.id, a: 'rezept', v: i + k, oben: L.MNAME[k] + (eiweiss ? ', ' + ew(r) : ''), name: rest ? 'Reste: ' + fest(r.kurz) : fest(r.n), rest: rest || fertig, unten: rest ? '' : fertig ? 'schon gemacht' : L.KLEIN[k] && r.batch && vorrat(i, k) > 1 ? 'reicht für ' + vorrat(i, k) + ' Tage' : L.KLEIN[k] && r.wart > 240 ? 'am Abend vorher machen' : r.fertig ? KUEHL : warten(r), min: rest ? '5 Min.' : fertig || r.fertig ? '' : knapp(r.min), tausch: 1, tauschText: esc(rest ? 'Reste' : r.n) + ' tauschen', hell: V.hell === i + k });
    }).join('')}${muskel ? kreatinZeile(i) : ''}</section>`).join('') + ['Zmorge', 'Zvieri', 'Apéro', 'Dessert', 'Zusätzlich'].filter(a => arten.includes(a)).map(a => `<section class="karte tag"><div class="tagKopf"><h2>${nurX && arten.length < 2 ? 'Für ' + personen(P.pers) : a}</h2>${nurX && arten.length < 2 ? '' : `<button class="text" data-a="xweg" data-v="${a}">Entfernen</button>`}</div>${P.x.map((x, j) => xArt(x) !== a ? '' : zeile({ id: x.id, a: 'rezept', v: 'x' + j, oben: nurX && !by(x.id).batch && !gekauft(x.id) ? '' : xMenge(x), name: fest(by(x.id).n), unten: gekauft(x.id) ? KUEHL : warten(by(x.id)), min: gekauft(x.id) ? '' : knapp(by(x.id).min), tausch: 1, tauschText: esc(by(x.id).n) + ' tauschen', hell: V.hell === 'x' + j })).join('')}</section>`).join('');
    const mehr = nurX ? [['Neu mischen', 'neu'], ['Noch etwas dazu', 'mehrx'], ['Von vorne', 'vorne']] : [['Günstiger', 'günstiger'], ['Schneller', 'schneller'], ['Neu mischen', 'neu'], ...(muskel || P.mahl ? [[P.mahl ? 'Ohne ' + kleinName(P.mahl) : 'Mit Zmorge und Zvieri', 'klein']] : []), ...(arten.includes('Dessert') ? [] : [['Dessert dazu', 'dess']]), ...(arten.includes('Apéro') ? [] : [['Apéro dazu', 'aper']]), ['Von vorne', 'vorne']];
    const teil = hatPlan() && !V.busy ? `<div class="tage"><div class="planTitel"><h1>${titel}</h1><p>Tippe auf ein Rezept für die Kochanleitung.</p></div>${muskel ? zielKarte() : ''}${karten}
      <button class="gruen" data-a="liste">${IC.s(KORB, 28, 2, '#D9AF4C')}<span><b>Einkaufsliste</b>${e.kauf.length} Artikel, etwa CHF ${Math.round(e.chf)}</span>${IC.s('M9 5l7 7-7 7', 22, 2.2)}</button>
      <div class="pillen" style="padding-top:4px">${mehr.map(([t, k]) => `<button class="pille" data-a="mehr" data-v="${k}">${t}</button>`).join('')}</div>${muskel ? '<p class="notiz klein">Das Ziel ist ein Richtwert für gesunde Erwachsene, die Krafttraining machen: 1,6 g Eiweiss pro Kilo Körpergewicht und Tag. Iss genug dazu, Muskeln brauchen auch Energie. Mit einer Nierenkrankheit besprich das zuerst mit deiner Ärztin oder deinem Arzt.' + (P.kreatin ? ' Das gilt auch für Kreatin. Nimm davon nicht mehr, als auf der Packung steht.' : '') + ' Die Werte sind gerundet und zum grössten Teil mit der Schweizer Nährwertdatenbank gerechnet.</p>' : ''}</div>` : '';
    return `${kopf()}<main tabindex="-1"><div class="innen plan" aria-live="polite">${msgs}${V.busy ? `<div class="warte" role="status">${IC.logo(52, 1)}Ich suche dir etwas Feines ...</div>` : ''}${teil}${!hatPlan() && !V.busy ? '<div class="pillen"><button class="pille" data-a="mehr" data-v="vorne">Von vorne</button></div>' : ''}</div></main>
      <div class="fuss"><form class="feld leiste" data-s="los">${nurX || !hatPlan() ? '' : wahl('Anzahl Tage', 'tage', P.plan.length, TAGE, 'k')}<input type="text" aria-label="Etwas ändern" data-i="text" enterkeyhint="send" autocomplete="off" placeholder="z. B. ohne Erbsen" value="${esc(V.text)}"><button class="los" type="submit" aria-label="Plan anpassen">${IC.s('M12 19V5M5.500 11.500L12 5l6.500 6.500', 24, 2.4)}</button></form></div>`;
  }

  /* at: {t:'p', i, k} = im Plan, {t:'x', j} = zusätzlich, {t:'r', id, n} = aus der Rezeptsammlung */
  const ausV = v => v[0] === 'x' ? { t: 'x', j: +v.slice(1) } : { t: 'p', i: parseInt(v, 10), k: v.slice(-1) };
  function aktuell() { const a = V.at; if (!a) return ''; if (a.t === 'r') return a.id; if (a.t === 'x') return P.x[a.j] ? P.x[a.j].id : ''; const d = P.plan && P.plan[a.i]; return d ? d[a.k] || (P.plan[a.i - 1] || {}).a || '' : ''; }
  /* Zu welchen Mahlzeiten passt ein Rezept? */
  const platz = r => r.haupt ? ['m', 'a'] : Object.keys(L.KLEIN).filter(k => L.KLEIN[k] === r.kat);
  function rezept() {
    let a = V.at; const id = aktuell(), r = by(id); if (!r) return '';
    if (a.t === 'p' && P.plan[a.i][a.k] === '') a = V.at = { t: 'p', i: a.i - 1, k: 'a' };
    if (a.t === 'p' && L.KLEIN[a.k]) { const g = L.gemacht(P.plan, a.k, leute()); let i = a.i; if (g[i] === 2) { while (i > 0 && !(P.plan[i][a.k] === id && g[i] === 1)) i--; a = V.at = { t: 'p', i, k: a.k }; } }
    // n = Personen (bei ganzen Blechen die Anzahl Bleche), f = Faktor für die Mengen
    const imPlan = a.t === 'p', n = imPlan ? portion(a.i, a.k) : a.t === 'x' ? P.x[a.j].n : a.n, f = imPlan ? L.faktor(r, n) : n, gr = imPlan && !r.fertig ? grVon(P.w) : 1, dop = imPlan && n > leute() + .01, tage = imPlan && L.KLEIN[a.k] && r.batch ? vorrat(a.i, a.k) : 1;
    const fuer = [];
    if (imPlan) {
      const fuerWen = P.pers > 1 ? 'Für ' + personen(P.pers) : '', zeit = dop ? 'den Znacht ' + wann(a.i) + ' und den Zmittag ' + wann(a.i + 1) : tage > 1 ? 'den ' + L.MNAME[a.k] + ' an ' + tage + ' Tagen' : '';
      if (r.batch) { const ist = r.batch * f, uebrig = Math.floor(ist - n * tage + .01); fuer.push('Ergibt ' + ist + ' ' + r.was + (zeit ? ', für ' + zeit : P.pers > 1 ? ' für ' + personen(P.pers) : '') + '.' + (uebrig > 0 ? ' ' + uebrig + (uebrig === 1 ? ' bleibt' : ' bleiben') + ' übrig' + (r.tags.includes('haltbar') ? '.' : ': 2 Tage im Kühlschrank oder einfrieren.') : '')); }
      else fuer.push(dop ? (fuerWen ? fuerWen + ', für ' : 'Reicht für ') + zeit + '.' : (fuerWen || 'Für 1 Person') + '.');
      if (gr > 1) fuer.push('Grosse Portion: ' + (gr === 1.5 ? '1½' : '1¼') + '-mal die übliche Menge.');
    }
    const eiweiss = !/^(Dessert|Apéro)$/.test(r.kat) || r.ew >= 8 ? gramm(r.ew * gr) : '', preis = 'Etwa CHF ' + chf(r.cost * (r.batch && r.was !== 'Portionen' ? f : gr));
    fuer.push(r.batch && r.was !== 'Portionen' ? preis + ' für ' + r.batch * f + ' ' + r.was + '.' : preis + (eiweiss ? ' und ' + eiweiss : '') + (r.fertig ? ' pro Becher.' : ' pro Portion.'));
    const art = [{ v: 'Vegan', o: 'Vegetarisch' }[r.d], r.mo !== 4095 && 'Saison: ' + L.monateText(r.mo)].filter(Boolean);
    const mengeText = r.fertig ? n + ' Becher' : r.batch ? r.batch * n + ' ' + r.was : personen(n);
    const stufe = imPlan ? '' : `<div class="menge" role="group" aria-label="Menge"><button data-a="menge" data-v="-1" aria-label="Weniger"${n <= 1 ? ' disabled' : ''}>${IC.s('M6 12h12', 22, 2.4)}</button><span aria-live="polite">${mengeText}</span><button data-a="menge" data-v="1" aria-label="Mehr"${n >= (r.batch ? 6 : 12) ? ' disabled' : ''}>${IC.s('M12 6v12M6 12h12', 22, 2.4)}</button></div>`;
    const mit = r.ing.filter(([k, q]) => q > 0 || L.I[k].d < 9), ohne = r.ing.filter(([k, q]) => !(q > 0) && L.I[k].d === 9).map(([k]) => L.I[k].pl), alles = r.steps.join(' ');
    if (/\bsalz|\bSalz|würze/i.test(alles)) ohne.push('Salz'); if (/pfeffer|\bwürze ihn|\bwürze sie|\bwürze es/i.test(alles)) ohne.push('Pfeffer');
    const steps = r.steps.map(t => L.schritt(t, f)); if (dop) steps.push((r.batch ? 'Stell den Rest' : 'Stell die Hälfte') + ' rasch in den Kühlschrank. ' + gross1(wann(a.i + 1)) + (r.tags.includes('salat') ? ' isst du ihn kalt.' : ' machst du alles nochmals ganz heiss.').replace('ihn kalt', r.batch ? 'ihn kalt' : 'sie kalt'));
    const like = P.like.includes(id), nie = P.nie.includes(id), da = foto.has(id);
    const wohin = !V.wohin ? '' : `<section class="karte wohin" aria-label="Wohin einplanen?">${P.plan.flatMap((d, i) => platz(r).filter(k => (d[k] !== null || L.KLEIN[k]) && tageBis(P.start) + i >= 0).map(k => `<button data-a="setze" data-v="${i + k}"><b>${tagName(i)}, ${L.MNAME[k]}</b><span class="klein">${d[k] ? 'statt ' + esc(by(d[k]).n) : L.KLEIN[k] ? 'noch frei' : 'statt Reste'}</span></button>`)).join('')}<button data-a="setze" data-v="x"><b>Zusätzlich dazunehmen</b><span class="klein">kommt auf die Einkaufsliste</span></button></section>`;
    const planen = a.t !== 'r' ? '' : `<button class="knopf" data-a="planen"${V.wohin ? ' aria-expanded="true"' : ''}>${hatPlan() ? 'Einplanen' : r.haupt ? 'Heute kochen' : 'Auf die Einkaufsliste'}</button>`;
    return `${kopf(1, V.von === 'alle' ? 'Rezepte' : 'Zum Plan')}<main tabindex="-1"><div class="innen rezept">
      ${da ? `<figure class="held"><img data-foto="${id}" alt="Dein Foto: ${esc(r.n)}"></figure>` : ''}
      <div class="oben"><h1 class="gross">${fest(r.n)}</h1><div class="info"><div class="uhr"><b>${r.min}</b>Min.</div><p>${fuer.join(' ')}${r.wart ? '<br>Dazu ' + dauer(r.wart) + ' zum ' + gross1(r.wartText) + '.' : ''}${art.length ? `<br><span class="klein" style="font-size:15px">${art.join('. ')}.</span>` : ''}</p></div>${stufe ? `<div class="reihe">${stufe}${planen}</div>${wohin}` : ''}</div>
      <section class="karte zutaten"><h2>Das brauchst du</h2><ul>${mit.map(([k, q]) => { const z = L.zutat(k, q * f); return `<li><b>${z.q}</b><span>${esc(z.n)}${z.extra ? ` <small>(${z.extra})</small>` : ''}</span></li>`; }).join('')}</ul>${ohne.length ? `<p>Dazu: ${esc(ohne.join(', '))}.</p>` : ''}</section>
      <section class="schritte"><h2>Schritt für Schritt</h2>${r.batch && f > 1 ? `<p class="klein" style="font-size:16px">Du machst die ${['', '', 'doppelte', 'dreifache', 'vierfache'][f] || f + '-fache'} Menge. Rechne die Angaben in den Schritten entsprechend hoch.</p>` : ''}<ol>${steps.map((t, i) => `<li><i aria-hidden="true">${i + 1}</i><span>${esc(t)}</span></li>`).join('')}</ol></section>
      ${r.fertig ? '' : `<section class="karte fotoKarte"><h2>${da ? 'Dein Foto' : 'Fertig gekocht?'}</h2><p>${da ? 'Es steht bei diesem Rezept immer zuoberst.' : 'Mach ein Foto davon. Beim nächsten Mal steht es hier zuoberst.'}</p><div class="${da ? 'zwei' : 'oben'}"><label class="knopf">${IC.s(KAMERA, 22, 1.9)}${da ? 'Neues Foto' : 'Foto hinzufügen'}<input type="file" accept="image/*" data-c="foto" aria-label="${da ? 'Neues Foto wählen' : 'Foto hinzufügen'}"></label>${da ? '<button class="knopf" data-a="fotoweg">Löschen</button>' : ''}</div></section>`}
      <div class="zwei"><button class="knopf ${like ? 'an' : 'voll'}" data-a="like" aria-pressed="${like}">${like ? 'Gemerkt' : 'Mag ich'}</button><button class="knopf" data-a="nie">${nie ? 'Wieder vorschlagen' : 'Nicht meins'}</button></div>
      <a class="extern" href="${esc(r.url || 'https://www.google.com/search?q=' + encodeURIComponent('site:swissmilk.ch ' + r.n))}" target="_blank" rel="noopener noreferrer">${r.fertig ? 'Bei der Migros ansehen' : r.url ? 'Rezept bei Swissmilk öffnen' : 'Ähnliches bei Swissmilk suchen'} ${IC.s(EXTERN, 19, 2.2)}</a>
    </div></main>`;
  }

  /* «1 Dose (400 g)» auf zwei Zeilen: oben was, unten wie viel */
  const packung = q => { const a = q.split(' + '), m = a.length < 2 && q.match(/^(.*?) \((.*)\)$/); return m ? `${esc(m[1])}<small>${esc(m[2])}</small>` : a.map(esc).join('<br>+ '); };
  let eCache = null; const einkauf = () => { const g = grVon(P.w), k = JSON.stringify([P.plan, P.x, leute(), g]); if (!eCache || eCache.k !== k) eCache = { k, e: L.einkauf(P.plan, P.x, leute(), g) }; return eCache.e; };
  function liste() {
    const e = einkauf(), off = e.kauf.filter(x => !P.done[x.k]), n = e.kauf.length;
    const wein = e.vorrat.filter(x => /wein|Kirsch/i.test(x));
    return `${kopf(1, 'Zum Plan')}<main tabindex="-1"><div class="innen einkauf"><div class="lead"><h1 class="gross">Einkaufsliste</h1><p>${off.length === n ? n + ' Artikel' : off.length ? 'Noch ' + off.length + ' von ' + n + ' Artikeln' : 'Alles eingepackt'}, zusammen etwa CHF ${Math.round(e.chf)}.</p></div>
      ${L.GRUPPEN.map((g, d) => { const a = e.kauf.filter(x => x.d === d); return a.length ? `<section class="karte gang"><h2>${g}</h2>${a.map(x => `<button class="artikel" data-a="hake" data-v="${esc(x.k)}" aria-pressed="${!!P.done[x.k]}"><span class="kreis" aria-hidden="true">${IC.s('M5 12.500l4.500 4.500L19 7.500', 16, 3.4, '#273D31')}</span><span class="was"><span class="name">${esc(x.n)}</span>${x.need ? `<small>du brauchst ${esc(x.need)}</small>` : ''}</span><span class="pack">${packung(x.q)}</span></button>`).join('')}</section>` : ''; }).join('')}
      <p class="notiz"><b>Hast du wohl schon:</b> ${esc(eins([...e.vorrat, 'Salz', 'Pfeffer', ...(P.kreatin && P.w.muskel ? ['Kreatin von Prozis'] : [])]).join(', '))}.${wein.length ? ' ' + reihe(wein) + ' gibt es in der Migros nicht, Bouillon geht auch.' : ''}</p>
      <p class="notiz klein">Rechts steht die nächste Packungsgrösse, wie sie in der Migros üblich ist. Je nach Filiale kann es abweichen, die Preise sind geschätzt.</p></div></main>`;
  }

  const FILTER = [['prot', 'High Protein'], ['o', 'Vegetarisch'], ['v', 'Vegan'], ['m', 'Fleisch'], ['f', 'Fisch'], ['schnell', 'Bis 20 Min.'], ['like', 'Mag ich'], ['foto', 'Mit Foto']];
  const treffer = () => L.suche(V.q, { kat: V.kat, nur: V.nur, mask: V.sais ? L.maske(V.sais) : 0 }, { like: P.like }, foto);
  function ergebnis() {
    const a = treffer(), z = a.slice(0, V.zeig), hp = V.nur.has('prot') || /protein|eiweiss/i.test(V.q);
    return `<p class="anzahl" role="status">${a.length === 1 ? '1 Rezept' : a.length.toLocaleString('de-CH') + ' Rezepte'}${hp && a.length > 1 ? ', zuerst mit dem meisten Eiweiss' : ''}</p>${a.length ? `<section class="karte liste">${z.map(r => zeile({ id: r.id, a: 'offen', v: r.id, name: fest(r.n), unten: [hp && gramm(r.ew), r.kat, { v: 'vegan', o: 'vegetarisch' }[r.d]].filter(Boolean).join(', '), min: knapp(r.min), herz: P.like.includes(r.id) })).join('')}</section>${a.length > V.zeig ? '<button class="knopf" data-a="mehrzeigen">Mehr zeigen</button>' : ''}` : `<p class="app">Dazu finde ich nichts. ${V.nur.size || V.kat || V.sais ? 'Nimm einen Filter weg oder such' : 'Such'} anders, zum Beispiel nach einer Zutat.</p>`}`;
  }
  const filterZeile = () => `${wahl('Art', 'kat', V.kat, [['', 'Alle Arten'], ...L.kats.map(k => [k, k])], V.kat ? 'an' : '')}${wahl('Saison', 'sais', V.sais, [['', 'Jede Saison'], ...SAISON.slice(0, 5)], V.sais ? 'an' : '')}${FILTER.map(([k, t]) => `<button class="pille" data-a="filter" data-v="${k}" aria-pressed="${V.nur.has(k)}">${t}</button>`).join('')}`;
  const alle = () => `${kopf(1, hatPlan() ? 'Zum Plan' : 'Zurück')}<main tabindex="-1"><div class="innen alle"><h1 class="gross">Alle Rezepte</h1>
    <form class="feld suche" data-s="such" role="search">${IC.s('M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500L20 20', 22, 2.1, '#48744F')}<input type="search" data-i="q" aria-label="Rezept oder Zutat suchen" enterkeyhint="search" autocomplete="off" placeholder="Rezept oder Zutat" value="${esc(V.q)}"><button type="button" data-a="leerq" aria-label="Suche leeren"${V.q ? '' : ' hidden'}>${IC.s('M7 7l10 10M17 7L7 17', 20, 2.2)}</button></form>
    <div class="filter">${filterZeile()}</div><div class="oben" id="erg" style="gap:12px">${ergebnis()}</div></div></main>`;

  const SEITE = { start, chat, recipe: rezept, list: liste, alle };
  let alt = '';
  function zeichne() {
    const m = app.querySelector('main'), y = m && alt === V.view ? m.scrollTop : 0, f = alt === V.view && app.querySelector('.filter'), fx = f ? f.scrollLeft : 0;
    if (V.view === 'recipe' && !by(aktuell()) || V.view === 'list' && !hatPlan()) V.view = hatPlan() ? 'chat' : 'start';
    app.innerHTML = SEITE[V.view](); const neu = alt !== V.view; alt = V.view;
    const n = app.querySelector('main'); n.scrollTop = y; const g = app.querySelector('.filter'); if (g) g.scrollLeft = fx; bilderFuellen(); if (neu) wachhalten(); return neu;
  }
  const neuZeichnen = () => { speichern(); zeichne(); };
  /* Beim Kochen soll der Bildschirm nicht ausgehen */
  let sperre = null; async function wachhalten() { try { if (V.view === 'recipe' && !document.hidden) { if (!sperre && navigator.wakeLock) { sperre = await navigator.wakeLock.request('screen'); sperre.onrelease = () => { sperre = null; }; if (V.view !== 'recipe') sperre.release(); } } else if (sperre) await sperre.release(); } catch (e) { sperre = null; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { wachhalten(); if (V.view === 'chat' && !V.busy) zeichne(); } });

  /* ---------- Navigation: Zurück-Geste und Zurück-Knopf sollen gehen ---------- */
  const heim = () => hatPlan() || V.busy ? 'chat' : 'start', stand = () => { const m = app.querySelector('main'); return { v: V.view, at: V.at, von: V.von, y: m ? m.scrollTop : 0, t: V.tiefe || 0 }; };
  function geh(v, at = null) { history.replaceState(stand(), ''); const von = V.view; Object.assign(V, { view: v, at, von: v === 'recipe' ? von : V.von, wohin: false, tiefe: (V.tiefe || 0) + 1 }); history.pushState(stand(), ''); zeichne(); const m = app.querySelector('main'); m.scrollTop = 0; m.focus({ preventScroll: true }); }
  function zurHeimat(oben) { const t = V.tiefe || 0; V.view = heim(); V.at = null; V.von = ''; V.tiefe = 0; if (t) { still = true; history.go(-t); } else history.replaceState(stand(), ''); zeichne(); if (oben) app.querySelector('main').scrollTop = 0; }
  let still = false;
  addEventListener('popstate', e => {
    if (still) { still = false; history.replaceState(stand(), ''); return; }
    const s = e.state || {}; let v = s.v; if (!v || v === 'start' || v === 'chat') v = heim();
    Object.assign(V, { view: v, at: s.at || null, von: s.von || '', wohin: false, tiefe: s.t || 0 }); zeichne(); const m = app.querySelector('main'); m.scrollTop = s.y || 0; m.focus({ preventScroll: true });
  });

  /* ---------- Wünsche beantworten ---------- */
  const HAUPT = /^(pasta|suppe|curry|reis|kartoffel|salat|pizza|burger|hülsen|asia|mex|indisch|orient)$/;
  const mainWunsch = n => n.days || n.prot || n.muskel || n.dazu || n.tags.some(t => HAUPT.test(t)) || n.g.some(id => by(id).haupt) || n.z.some(y => !n.dessert && !n.apero && L.R.some(r => r.haupt && L.trifft(r, y)));
  const mitEinstellung = w => ({ ...w, diet: w.diet || (P.kost === 'o' || P.kost === 'v' ? P.kost : '') });
  const NAMEN = { käse: 'Käse', gemüse: 'Gemüse', pasta: 'Pasta', curry: 'Curry', suppe: 'Suppe', salat: 'Salat', reis: 'Reis', kartoffel: 'Kartoffeln', ei: 'Eier', poulet: 'Poulet', fleisch: 'Fleisch', fisch: 'Fisch', asia: 'Asiatisches', indisch: 'Indisches', mex: 'Mexikanisches', ital: 'Italienisches', griech: 'Griechisches', orient: 'Orientalisches', schweiz: 'Schweizerisches', pizza: 'Pizza', burger: 'Burger', hülsen: 'Hülsenfrüchte', süss: 'Süsses', brot: 'Brot', tomate: 'Tomaten', ofen: 'etwas aus dem Ofen', scharf: 'etwas Scharfes' };
  const label = w => [w.muskel ? 'Muskelaufbau' : w.prot && 'High Protein', ...w.g.map(id => by(id).n), ...w.tags.map(t => L.NAME[t] || t), ...w.z.map(y => y.t), w.max && 'höchstens ' + w.max + ' Minuten', w.cheap && 'günstig', w.diet && (w.diet === 'v' ? 'vegan' : 'vegetarisch'), ...w.no.map(x => 'ohne ' + L.schoen(x))].filter(Boolean).join(', ');
  const imPlan = (plan, x) => [...L.ids(plan || []), ...x.map(e => e.id)].map(by);
  /* Was vom Wunsch nicht aufgegangen ist: ehrlich sagen statt übergehen */
  function offen(w, plan, x) {
    const da = imPlan(plan, x), tags = w.tags.filter(t => NAMEN[t] && !da.some(r => r.tags.includes(t))), z = w.z.filter(y => !da.some(r => L.trifft(r, y))), g = w.g.filter(id => !da.some(r => r.id === id));
    return { tags, z, g };
  }
  function fehlt(w, plan, x) {
    const o = offen(w, plan, x), s = S(), frei = { ...w, max: 0 }, zeitT = w.max ? o.tags.filter(t => L.R.some(r => r.haupt && r.tags.includes(t) && L.passt(r, frei, s))) : [], zeitZ = w.max ? o.z.filter(y => L.R.some(r => r.haupt && L.trifft(r, y) && L.passt(r, frei, s))) : [];
    const zeit = [...zeitT.map(t => NAMEN[t]), ...zeitZ.map(y => y.t)], rest = [...o.tags.filter(t => !zeitT.includes(t)).map(t => NAMEN[t]), ...o.z.filter(y => !zeitZ.includes(y)).map(y => y.t), ...o.g.map(id => by(id).n)];
    return (zeit.length ? 'Mit ' + reihe(zeit) + ' geht es nicht in ' + w.max + ' Minuten. ' : '') + (rest.length ? 'Noch nicht dabei: ' + rest.join(', ') + '. ' : '');
  }
  const ohneOffene = (w, plan, x) => { const o = offen(w, plan, x); return { ...w, tags: w.tags.filter(t => !o.tags.includes(t)), z: w.z.filter(y => !o.z.includes(y)), g: w.g.filter(id => !o.g.includes(id)) }; };
  /* Zutaten oder Gerichte, die gerade keine Saison haben */
  function saisonText(n, plan, x) {
    const da = imPlan(plan, x), lang = n.max ? n.g.map(by).filter(r => r.haupt && r.min > n.max && da.includes(r)).map(r => r.n + ' braucht allerdings ' + r.min + ' Minuten. ').join('') : '', m = L.maske(P.saison); if (m === 4095) return lang; const a = L.ohneSaison(n, m).filter(y => da.some(r => L.trifft(r, y))), g = n.g.map(by).filter(r => !(r.mo & m) && da.includes(r) && !a.some(y => L.trifft(r, y)));
    return lang + [...a.map(y => y.t + ' haben eigentlich von ' + L.monateText(y.k.reduce((s, k) => s | L.I[k].mo, 0)) + ' Saison.'), ...g.map(r => r.n + ' passt eigentlich von ' + L.monateText(r.mo) + '.')].join(' ') + (a.length + g.length ? ' ' : '');
  }
  const fremdText = n => n.fremd.length ? reihe(n.fremd.map(x => '«' + x + '»')) + ' kenne ich leider nicht. ' : '';
  const vorsichtText = n => n.vorsicht ? 'Bei Allergien schau bitte immer auch auf die Packung. ' : '';
  function zahl(plan) { const c = L.kern(plan).length, e = plan.length * 2 - (plan[0] && plan[0].m === null ? 1 : 0), d = new Set(L.kern(plan)).size < c ? ' Etwas kommt doppelt vor, sonst passt nichts mehr.' : ''; return (c === 1 ? '' : c < e ? 'Du kochst ' + c + '-mal, das reicht für ' + e + ' Mahlzeiten.' : 'Das sind ' + c + ' Menüs zum Kochen.') + d; }
  function keinTreffer(w, plan) {
    const s = S(), z = (w1, s1) => L.R.filter(r => r.haupt && L.passt(r, w1, s1) && L.genugEiweiss(r, w1, s1)).length, a = w.max ? z({ ...w, max: 0 }, s) : 0, b = s.mask === 4095 ? 0 : z(w, { ...s, mask: 4095 });
    return (a ? 'In ' + w.max + ' Minuten finde ich dazu nichts. Ohne Zeitlimit hätte ich ' + (a === 1 ? 'ein Rezept' : a + ' Rezepte') + '. ' : b ? 'In dieser Saison finde ich dazu nichts. Mit «Ganzes Jahr» hätte ich ' + (b === 1 ? 'ein Rezept' : b + ' Rezepte') + '. ' : 'Dazu finde ich nichts, das passt. ') + (plan ? 'Darum bleibt der Plan, wie er ist.' : a || b ? '' : 'Lass etwas weg oder schreib es anders.');
  }
  const neueMenues = (b, a) => { const c = L.kern(b).filter(id => !L.kern(a).includes(id)).length; return c ? c === 1 ? 'Ein Menü' : c + ' Menüs' : ''; };
  const summe = (plan, x = P.x) => Math.round(L.summe(plan, x, leute(), grVon(P.w)));
  /* Ab dem Nachmittag beginnt der Plan mit dem Znacht, spät am Abend erst morgen */
  function beginn() { const h = new Date().getHours(), d = new Date(); if (h >= 21) d.setDate(d.getDate() + 1); return { start: tagId(d), spaet: h >= 14 && h < 21, ohneF: h >= 10 && h < 21 }; }
  /* Was zum Ziel zu sagen ist: beim Muskelaufbau das Tagesziel, bei High Protein das Eiweiss pro Gericht */
  function eiweissText(w, plan) {
    const g = grVon(w), alle = L.kern(plan).map(id => Math.round(by(id).ew * g)), min = Math.min(...alle), max = Math.max(...alle);
    if (!w.muskel) return !w.prot ? '' : min >= 30 ? 'Jedes Gericht hat mindestens 30 g Eiweiss. ' : 'Mit deinen Wünschen haben die Gerichte zwischen ' + min + ' und ' + max + ' g Eiweiss. ';
    if (plan.every(d => d.m === null)) return 'Heute ist nur noch der Znacht dran, mit ' + max + '\u00a0g Eiweiss. Wähl unten mehr Tage, dann plane ich ganze Tage. ';
    const n = 2 + plan.some(d => d.f) + plan.some(d => d.s);
    return (n > 2 ? { 3: 'Drei', 4: 'Vier' }[n] + ' Mahlzeiten am Tag mit viel Eiweiss. ' : 'Zmittag und Znacht mit viel Eiweiss. Das allein reicht nicht fürs Tagesziel, den Rest brauchst du zwischendurch. ')
      + (P.kg ? 'Gerechnet für ' + kg() + '\u00a0kg. ' : 'Ich rechne mit ' + kg() + '\u00a0kg, stell unten dein Gewicht ein. ') + (g > 1 ? 'Für so viel Eiweiss sind die Portionen etwas grösser. ' : '') + (plan[0].m === null ? 'Heute geht es mit dem Znacht los. ' : '');
  }
  const zusatz = (art, w, n, schon = []) => L.zusatz(art, w, n, P.pers, S(), schon);

  /* ---------- Protein-Kaffee und Kreatin: zwei Einstellungen, die für jeden Plan gelten ---------- */
  const KID = L.KAFFEE.id, passtKaffee = w => L.passt(L.KAFFEE, { ...w, tags: [], z: [], g: [], max: 0 }, S()), kaffeeAn = () => P.kaffee && passtKaffee(mitEinstellung(P.w || L.leerW()));
  const kaffeeTage = plan => plan.map((d, i) => d.s === KID && tageBis(P.start) + i >= 0 ? i : -1).filter(i => i >= 0);
  const ohneKaffee = plan => { const t = kaffeeTage(plan); return plan.map((d, i) => { if (!t.includes(i)) return d; const x = { ...d }; delete x.s; return x; }); };
  const kaffeeErlauben = no => { P.nie = P.nie.filter(x => x !== KID); return no.filter(x => x !== 'kaffee'); };
  /* Ein: kommt ab jetzt auf ein paar Tage in den Plan. Aus: an diesen Tagen gibt es wieder etwas anderes. */
  function stelleKaffee(an) {
    if (an) P.w.no = kaffeeErlauben(P.w.no); P.kaffee = an; if (!P.plan.length) return;
    const w = mitEinstellung(P.w); P.plan = an ? ergaenze(w, P.plan, { kaffee: 2 }) : ergaenze(w, ohneKaffee(P.plan), { muss: kaffeeTage(P.plan) });
  }
  function dazuText(n, w, plan) {
    const z = kaffeeTage(plan).length, dabei = 'Dein Protein-Kaffee ist ' + (['', 'einmal', 'zweimal', 'dreimal'][z] || z + '-mal') + ' dabei. ';
    return (n.kaffee < 0 ? 'Den Protein-Kaffee lasse ich weg. ' : n.kaffee > 0 ? !passtKaffee(w) ? 'Im Protein-Kaffee hat es Milch, das passt nicht zu deinen Wünschen. ' : z ? dabei : 'Dein Protein-Kaffee kommt beim nächsten Plan dazu. ' : n.neu && w.muskel && z ? dabei : '')
      + (n.kreatin < 0 ? 'Kreatin ist weg. ' : n.kreatin > 0 ? w.muskel ? 'Das Kreatin kannst du beim Tag abhaken. ' : 'Das Kreatin hakst du im Plan für Muskelaufbau ab. Schreib «Muskelaufbau», dann plane ich damit. ' : '');
  }

  let uhr = 0;
  function frage(text, art) {
    if (V.busy) return; const roh = text.trim() || 'Überrasch mich', n = L.lies(roh), erst = !hatPlan(), s = roh.toLowerCase();
    if (!erst && !art) { if (/überrasch|neu mischen/.test(s)) art = 'neu'; else { const m = s.match(/^(?:bitte |etwas |noch |viel )*(günstiger|billiger|schneller)$/); if (m) art = m[1] === 'schneller' ? 'schneller' : 'günstiger'; } }
    if (n.pers) P.pers = n.pers; if (n.saison) P.saison = n.saison;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    V.busy = true; V.text = ''; V.view = 'chat'; P.msgs.push({ me: true, t: gross1(roh) }); zeichne(); nachUnten();
    clearTimeout(uhr); uhr = setTimeout(() => { let t; try { t = antworte(roh, s, n, erst, art); } catch (e) { t = 'Da ist etwas schiefgegangen. Versuch es bitte nochmals.'; if (window.console) console.error(e); } V.busy = false; P.msgs.push({ t: t.replace(/[ \n]+/g, ' ').trim() }); V.view = 'chat'; neuZeichnen(); nachUnten(); }, 850);
  }
  function antworte(roh, s, n, erst, art) {
    if (erst && n.kreatin > 0) n.muskel = n.prot = true;
    const both = (a, b) => eins([...a, ...b]), alt = P.w || L.leerW(), umso = n.tags.some(t => /^(fleisch|fisch|poulet)$/.test(t)) || n.z.some(y => y.k.length && y.k.every(k => /[mf]/.test(L.I[k].diet)));
    const zVoll = (a, b) => [...a, ...b.filter(y => !a.some(q => q.x === y.x))];
    let w = erst ? { ...n, days: 0, dazu: '', weg: '', kg: 0 } : { ...L.leerW(), prot: n.prot || alt.prot, muskel: n.muskel || alt.muskel, tags: both(alt.tags, n.tags), g: both(alt.g, n.g), z: zVoll(alt.z, n.z), no: both(alt.no, n.no), max: n.max || alt.max, diet: n.diet || (umso ? '' : alt.diet), cheap: n.cheap || alt.cheap, dx: n.dx };
    // «doch mit Käse» hebt ein früheres «ohne Käse» auf
    if (!erst) w.no = w.no.filter(x => n.no.includes(x) || !n.tags.some(t => x.startsWith(t.slice(0, 4))) && !n.z.some(y => y.x.slice(0, 5) === x.slice(0, 5)));
    if (n.kg) P.kg = n.kg; if (n.kreatin) P.kreatin = n.kreatin > 0; if (n.kaffee) P.kaffee = n.kaffee > 0; if (n.kaffee > 0) w.no = kaffeeErlauben(w.no);
    // Zmorge und Zvieri: beim Muskelaufbau gehören sie dazu, sonst nur auf Wunsch
    let mahl = erst ? '' : P.mahl; if (n.muskel && !(alt.muskel && !erst)) mahl = 'fs'; for (const k in L.KLEIN) { if (n.dazu.includes(k) && !mahl.includes(k)) mahl += k; if (n.weg.includes(k)) mahl = mahl.replace(k, ''); }
    const ohneWeg = plan => plan.map(d => { const x = { ...d }; for (const k in L.KLEIN) if (n.weg.includes(k)) delete x[k]; return x; });
    const wE = mitEinstellung(w), nE = mitEinstellung(n), kein = x => n.no.some(q => x.test(q));
    const nurX = (n.dessert || n.apero) && !mainWunsch(n) && !art, mitX = n.dessert || n.apero;
    if (n.pers && !erst) P.x = P.x.map(e => ({ ...e, n: L.menge0(by(e.id), P.pers) }));
    let x = P.x; if (kein(/^dessert/)) x = x.filter(e => by(e.id).kat !== 'Dessert'); if (kein(/^apero/)) x = x.filter(e => by(e.id).kat !== 'Apéro');
    const ex = [], extraWunsch = { ...nE, tags: n.tags.filter(t => !HAUPT.test(t)), no: wE.no, diet: wE.diet, max: n.apero ? n.max : 0 };
    const nimm = a => { const viele = a === 'Apéro' && !/noch (etwas|ein)/.test(s) ? L.wieViel(P.pers) : 1, neu = zusatz(a, extraWunsch, viele, x.map(e => e.id)); if (/ander|neu/.test(s)) x = x.filter(e => by(e.id).kat !== a); x = [...x, ...neu]; ex.push([a, neu]); };
    if (n.dessert) nimm('Dessert'); if (n.apero) nimm('Apéro');
    const exText = ex.map(([a, l]) => !l.length ? 'Ein passendes ' + a + ' finde ich nicht. ' : a === 'Dessert' ? 'Zum Dessert gibt es ' + by(l[0].id).n + '. ' : 'Für den Apéro habe ich ' + ({ 1: 'etwas', 2: 'zwei Sachen', 3: 'drei Sachen', 4: 'vier Sachen', 5: 'fünf Sachen' }[l.length]) + ' für ' + personen(P.pers) + ' ausgesucht. ').join('');
    const vor = fremdText(n);

    if (art === 'neu' && P.plan && !P.plan.length) { const arten = eins(P.x.map(xArt)).filter(a => a !== 'Zusätzlich'), schon = P.x.map(e => e.id); P.zuletzt = eins([...schon, ...P.zuletzt]).slice(0, 40); const neu = arten.flatMap(a => zusatz(a, mitEinstellung(P.w || L.leerW()), P.x.filter(e => xArt(e) === a).length)); P.x = [...neu, ...P.x.filter(e => xArt(e) === 'Zusätzlich')]; P.done = {}; return 'Neu gemischt.'; }
    if (nurX) {
      if (!ex.some(([, l]) => l.length)) return vor + 'Dazu finde ich nichts, das passt. Lass etwas weg oder schreib es anders.';
      if (erst) { P.plan = []; P.start = beginn().start; P.w = { ...extraWunsch, days: 0 }; P.done = {}; }
      P.x = x; if (n.kaffee) stelleKaffee(n.kaffee > 0); return vor + exText + saisonText(n, P.plan, ex.flatMap(([, l]) => l)) + vorsichtText(n) + dazuText(n, P.w, P.plan);
    }
    // Reine Änderungen ohne neuen Wunsch
    const nichts = !(n.tags.length + n.z.length + n.g.length + n.no.length + n.max + n.days + n.fremd.length + n.dx.length) && !n.diet && !n.cheap && !(n.prot && !alt.prot) && !(n.muskel && !alt.muskel);
    if (!erst && !art && P.plan.length && nichts && (n.dazu || n.weg)) { const neu = n.dazu && !n.weg; P.mahl = mahl; P.plan = ergaenze(wE, ohneWeg(P.plan), { muss: neu }); if (n.kaffee) stelleKaffee(n.kaffee > 0); return (neu ? 'Mit ' + kleinName(n.dazu) + '. ' + eiweissText(wE, P.plan) : 'Gut, ohne ' + kleinName(n.weg) + '. ' + (w.muskel ? 'Das Eiweiss fehlt dann allerdings zum Tagesziel. ' : '')) + dazuText(n, wE, P.plan); }
    if (!erst && !art && nichts && n.kg && !n.pers) { if (!w.muskel) return 'Gemerkt: ' + n.kg + ' kg. Schreib «Muskelaufbau», dann plane ich damit.'; neuesZiel(); if (n.kaffee) stelleKaffee(n.kaffee > 0); return eiweissText(wE, P.plan) + dazuText(n, wE, P.plan); }
    if (!erst && !art && nichts && (n.kaffee || n.kreatin) && !n.saison) { if (n.kaffee) stelleKaffee(n.kaffee > 0); return (n.pers ? 'Jetzt für ' + personen(P.pers) + '. ' : '') + dazuText(n, wE, P.plan); }
    if (!erst && !art && P.plan.length && nichts && n.pers && !n.saison) return 'Jetzt für ' + personen(P.pers) + '. Die Mengen und die Einkaufsliste sind angepasst.';
    if (!erst && !art && kein(/^(dessert|apero)/) && n.no.length === n.no.filter(q => /^(dessert|apero)/.test(q)).length && !n.tags.length && !n.z.length) { P.x = x; return 'Gut, ohne ' + (kein(/^dessert/) ? 'Dessert' : 'Apéro') + '.'; }

    // Wünsche, die zum Dessert gehören, nicht auch noch ins Hauptmenü nehmen
    if (mitX) { const ha = y => L.R.some(r => r.haupt && r.kat !== 'Süsses Znacht' && L.trifft(r, y)); wE.z = wE.z.filter(ha); wE.tags = wE.tags.filter(t => t !== 'süss'); wE.g = wE.g.filter(id => by(id).haupt); n.z = n.z.filter(ha); n.tags = n.tags.filter(t => t !== 'süss'); n.g = n.g.filter(id => by(id).haupt); }
    const st = S(), b = beginn();
    if (erst || art === 'neu' || !P.plan.length) {
      const days = n.days || (P.plan && P.plan.length) || P.tage;
      if (!erst && P.plan.length) P.zuletzt = eins([...L.ids(P.plan), ...P.zuletzt]).slice(0, 40);
      let plan = L.baue(wE, days, S(), [], leute(wE), b.spaet, ewZiel(wE, mahl)); if (!plan) return vor + keinTreffer(wE, P.plan);
      P.start = b.start; P.ohneF = b.ohneF; P.mahl = mahl; P.x = x; P.plan = plan = ergaenze(wE, plan, n.kaffee > 0 ? { kaffee: 2 } : {}); P.done = {}; const l = label(ohneOffene(wE, plan, x)), f = fehlt(wE, plan, x), nixVerstanden = n.fremd.length && nichts;
      P.w = { ...ohneOffene(wE, plan, x), diet: w.diet, days: 0 };
      return (vor + (nixVerstanden || n.fremd.length && !l ? 'Wie wäre es damit? ' : l ? 'Verstanden: ' + l + '. ' : mahl ? '' : 'Hier ist etwas Schnelles und Günstiges. ') + (mahl && !w.muskel ? 'Mit ' + kleinName(mahl) + ' für jeden Tag. ' : '') + f + saisonText(n, plan, x) + exText + vorsichtText(n) + eiweissText(wE, plan) + (w.muskel ? '' : zahl(plan) + ' ') + dazuText({ ...n, neu: 1 }, wE, plan));
    }
    if (art === 'günstiger') { const plan = L.guenstiger(wE, P.plan, P.x, leute(wE), st), y0 = summe(P.plan), y1 = summe(plan); if (y1 >= y0) return 'Günstiger geht es mit deinen Wünschen kaum.'; const t = neueMenues(plan, P.plan); P.plan = L.heile(wE, plan, st); return t + ' getauscht. Jetzt etwa CHF ' + summe(P.plan) + ' statt ' + y0 + '.'; }
    if (art === 'schneller') wE.max = w.max = 20;
    const days = n.days || P.plan.length; let plan = L.aendere(wE, P.plan, n, st);
    if (plan && days !== P.plan.length) plan = L.baue(wE, days, st, plan.slice(0, days), leute(wE), false, ewZiel(wE, mahl));
    if (!plan) return vor + keinTreffer(wE, P.plan);
    P.mahl = mahl; plan = ohneWeg(plan); if (n.kaffee < 0) plan = ohneKaffee(plan); plan = ergaenze(wE, plan, n.kaffee > 0 ? { kaffee: 2 } : {});
    // Dessert und Apéro müssen auch zu neuen Verboten passen
    let xt = 0; x = x.map(e => { const r = by(e.id); if (r.haupt || L.passt(r, { ...wE, max: 0, g: [] }, { ...st, mask: 4095, streng: 1 })) return e; const q = zusatz(r.kat, { ...wE, tags: [], z: [], g: [], dx: [], max: 0 }, 1, x.map(o => o.id)); xt++; return q[0] || null; }).filter(Boolean);
    const g = neueMenues(plan, P.plan), f = fehlt({ ...wE, tags: n.tags, g: n.g, z: n.z }, plan, x), l = label(ohneOffene(wE, plan, x)), anders = days !== P.plan.length;
    P.plan = plan; P.x = x; P.w = { ...ohneOffene(wE, plan, x), diet: w.diet, days: 0 };
    return vor + (n.muskel && !alt.muskel ? 'Verstanden: ' + l + '. ' + f : anders ? 'Jetzt für ' + (days === 1 ? '1 Tag. ' : days + ' Tage. ') + f : g ? g + ' getauscht. ' + (l ? 'Jetzt gilt: ' + l + '. ' : '') + f : exText ? '' : xt ? 'Das Dessert oder den Apéro habe ich angepasst. ' : f ? f + 'Darum bleibt der Plan, wie er ist. ' : l ? 'Passt schon: ' + l + '. ' : 'Der Plan bleibt, wie er ist. ') + saisonText(n, plan, x) + exText + vorsichtText(n) + (n.prot || n.muskel || n.kg ? eiweissText(wE, plan) : '') + dazuText({ ...n, neu: n.muskel && !alt.muskel }, wE, plan);
  }
  function nachUnten() { const m = app.querySelector('main'), i = [...app.querySelectorAll('[data-ich]')].pop(); if (m) m.scrollTop = i ? i.offsetTop - 6 : 0; }

  /* ---------- Tauschen, Merken, Einplanen ---------- */
  let hellT = 0; const leuchte = w => { V.hell = w; clearTimeout(hellT); hellT = setTimeout(() => { V.hell = ''; app.querySelectorAll('.zeile.hell').forEach(e => e.classList.remove('hell')); }, 700); };
  const optFuer = (plan, i, k) => ({ fast: k === 'm', rest: L.brauchtRest(plan, i, k), kost: k === 'a', need: L.portion(plan, i, k, leute()), ew: ewZiel(P.w, P.mahl), m: L.bedarf(plan.map((d, j) => j !== i ? d : k === 'a' ? { ...d, a: '' } : { ...d, m: null }), P.x, leute()) });
  function tausche(v) {
    const a = ausV(v), st = S();
    if (a.t === 'x') { const e = P.x[a.j], r = by(e.id); if (r.haupt) { const id = L.waehle({ ...L.leerW(), ...mitEinstellung(P.w || L.leerW()) }, [...L.ids(P.plan), ...P.x.map(q => q.id)], { m: {}, need: P.pers }, st); if (id) P.x[a.j] = { id, n: L.menge0(by(id), P.pers) }; } else { const w = { ...mitEinstellung(P.w || L.leerW()) }; if (P.plan.length) Object.assign(w, { tags: [], z: [], g: [], dx: [] }); const q = zusatz(r.kat, w, 1, P.x.map(o => o.id)); if (!q.length) return hinweis('Da finde ich nichts anderes.'); P.x[a.j] = q[0]; } leuchte(v); return neuZeichnen(); }
    if (L.KLEIN[a.k]) {
      const w = mitEinstellung(P.w), alt = P.plan[a.i][a.k], frei = P.plan.map((d, i) => i === a.i ? { ...d, [a.k]: undefined } : d), art = by(alt).kat, eben = P.zuletzt.filter(id => by(id).kat === art).slice(0, 5);
      const o = { mahl: P.mahl.includes(a.k) ? P.mahl : P.mahl + a.k, ohneF: false, muss: a.k === 's' ? [a.i] : [] }; let neu = ergaenze(w, frei, { ...o, nicht: [alt, ...eben] }); if (!neu[a.i][a.k]) neu = ergaenze(w, frei, { ...o, nicht: [alt] });
      if (!neu[a.i][a.k]) return hinweis('Da finde ich nichts anderes.');
      P.zuletzt = eins([alt, ...P.zuletzt]).slice(0, 40); P.plan = P.plan.map((d, i) => i === a.i ? { ...d, [a.k]: neu[a.i][a.k] } : d); leuchte(v); return neuZeichnen();
    }
    const plan = P.plan.map(d => ({ ...d })), w = mitEinstellung(P.w), id = L.waehle(w, [...L.kern(plan), ...P.zuletzt.slice(0, 12)], optFuer(plan, a.i, a.k), st) || L.waehle(w, L.kern(plan), optFuer(plan, a.i, a.k), st);
    if (!id || id === plan[a.i][a.k]) return hinweis('Da finde ich nichts anderes.');
    if (plan[a.i][a.k]) P.zuletzt = eins([plan[a.i][a.k], ...P.zuletzt]).slice(0, 40);
    plan[a.i][a.k] = id; P.plan = L.heile(w, plan, st); leuchte(v); neuZeichnen();
  }
  function nichtMeins(id) {
    if (id === KID) P.kaffee = P.nie.includes(id);
    if (P.nie.includes(id)) { P.nie = P.nie.filter(x => x !== id); neuZeichnen(); return hinweis('Schlage ich wieder vor.'); }
    P.nie.push(id); P.like = P.like.filter(x => x !== id); const n = by(id).n;
    if (!hatPlan() || !L.ids(P.plan).includes(id) && !P.x.some(e => e.id === id)) { neuZeichnen(); return hinweis(n + ' schlage ich nicht mehr vor.'); }
    const st = S(), w = mitEinstellung(P.w || L.leerW()), plan = P.plan.map(d => ({ ...d })); let lang = false, ok = true, wo = '';
    plan.forEach((d, i) => ['m', 'a'].forEach(k => { if (d[k] !== id) return; const o = optFuer(plan, i, k); let q = L.waehle(w, L.kern(plan), o, st); if (!q) { q = L.waehle({ ...w, max: 0 }, L.kern(plan), o, st); lang = true; } if (q) { d[k] = q; wo = i + k; } else ok = false; }));
    if (!ok) { P.nie.pop(); P.msgs.push({ t: n + ' bleibt, sonst passt nichts zu deinen Wünschen.' }); } else {
      P.x = P.x.map(e => e.id !== id ? e : zusatz(by(id).haupt ? 'Dessert' : by(id).kat, { ...w, tags: [], z: [], g: [], dx: [] }, 1, P.x.map(o => o.id))[0]).filter(Boolean);
      plan.forEach((d, i) => { for (const k in L.KLEIN) if (d[k] === id) wo = i + k; }); P.plan = ergaenze(w, L.heile(w, plan, st), { muss: plan.map((d, i) => d.s === id ? i : -1).filter(i => i >= 0) }); P.msgs.push({ t: 'Gemerkt: ' + n + ' schlage ich nicht mehr vor.' + (lang ? ' Dafür dauert ein Menü länger.' : '') });
    }
    speichern(); leuchte(wo); zurHeimat(); nachUnten2();
  }
  const nachUnten2 = () => { const m = app.querySelector('main'), a = [...app.querySelectorAll('.app')].pop(); if (m && a) m.scrollTop = a.offsetTop - 6; };
  function einplanen(v) {
    const id = aktuell(), r = by(id), n = V.at.n;
    if (!hatPlan()) { const b = beginn(); P.start = b.start; P.ohneF = b.ohneF; P.w = L.leerW(); P.done = {}; if (r.haupt) { P.plan = [{ m: null, a: id }]; if (!r.batch) P.pers = n; P.msgs = [{ t: r.n + ' ist eingeplant.' }]; } else { P.plan = []; P.x = [{ id, n }]; P.msgs = [{ t: r.n + ' ist auf der Einkaufsliste.' }]; } speichern(); zurHeimat(true); return; }
    if (v === 'x' || !platz(r).length) { P.x.push({ id, n }); P.msgs.push({ t: r.n + ' ist dazugekommen.' }); speichern(); leuchte('x' + (P.x.length - 1)); zurHeimat(); return zeigeHell(); }
    const a = ausV(v), plan = P.plan.map(d => ({ ...d })); plan[a.i][a.k] = id; P.plan = r.haupt ? L.heile(mitEinstellung(P.w || L.leerW()), plan, S()) : plan; P.msgs.push({ t: r.n + ' ist eingeplant: ' + wann(a.i) + ' zum ' + L.MNAME[a.k] + '.' }); speichern(); leuchte(v); zurHeimat(); zeigeHell();
  }
  const zeigeHell = () => { const e = app.querySelector('.zeile.hell'), m = app.querySelector('main'); if (e && m) m.scrollTop = Math.max(0, e.offsetTop - m.clientHeight / 2); };
  /* Neues Gewicht: Passt der Plan noch, ändern sich nur Ziel und Portionen. Sonst suche ich Zmorge und Zvieri neu. */
  function neuesZiel() {
    const w = mitEinstellung(P.w), d = L.schnitt(P.plan, grVon(w)) * grVon(w), z = zielVon(w); if (!d || d > z * .95 && d < z * 1.15) return;
    P.plan = ergaenze(w, P.plan.map((x, i) => { if (tageBis(P.start) + i < 0) return x; const y = { ...x }; delete y.f; delete y.s; return y; }));
  }
  function setzeTage(n) {
    if (V.view !== 'chat' || !hatPlan() || !P.plan.length) { P.tage = n; return speichern(); }
    const w = mitEinstellung(P.w || L.leerW()), plan = L.baue(w, n, S(), P.plan.slice(0, n), leute(), false, ewZiel(w, P.mahl)); if (!plan) return hinweis('Für so viele Tage finde ich nicht genug.');
    P.plan = ergaenze(w, plan); neuZeichnen();
  }

  /* ---------- Bedienung ---------- */
  const TU = {
    zurueck: () => V.tiefe ? history.back() : zurHeimat(),
    alle: () => geh('alle'), liste: () => geh('list'), rezept: v => geh('recipe', ausV(v)), offen: v => geh('recipe', { t: 'r', id: v, n: by(v).batch ? 1 : P.pers }),
    chip: v => { if (/^Über/.test(v)) return frage(v); const a = teile(); V.text = (a.some(x => gleich(x, v)) ? a.filter(x => !gleich(x, v)) : [...a, v]).join(', '); zeichne(); },
    tausch: tausche, mehr: v => v === 'vorne' ? (leeren(), V.text = '', V.view = 'start', speichern(), history.replaceState(stand(), ''), zeichne()) : v === 'dess' ? frage('Mit Dessert') : v === 'aper' ? frage('Mit Apéro') : v === 'klein' ? frage(P.mahl ? 'Ohne ' + kleinName(P.mahl) : 'Mit Zmorge und Zvieri') : v === 'mehrx' ? frage('Noch etwas zum ' + (P.x.some(e => by(e.id).kat === 'Apéro') ? 'Apéro' : 'Dessert')) : frage({ neu: 'Neu mischen', günstiger: 'Günstiger', schneller: 'Schneller' }[v], v),
    dazu: v => {
      if (v === 'kreatin') { P.kreatin = !P.kreatin; neuZeichnen(); hinweis(P.kreatin ? 'Kreatin kannst du täglich abhaken.' : 'Kreatin ist weg.'); }
      else { const an = !kaffeeAn(); stelleKaffee(an); const t = kaffeeTage(P.plan); if (an && t.length) leuchte(t[0] + 's'); neuZeichnen(); hinweis(dazuText({ kaffee: an ? 1 : -1 }, mitEinstellung(P.w), P.plan).trim(), 3400); }
      const b = app.querySelector(`[data-a="dazu"][data-v="${v}"]`); if (b) b.focus({ preventScroll: true });
    },
    genommen: v => { P.genommen = P.genommen.includes(v) ? P.genommen.filter(x => x !== v) : [...P.genommen, v].slice(-60); neuZeichnen(); const b = app.querySelector(`[data-a="genommen"][data-v="${v}"]`); if (b) b.focus({ preventScroll: true }); },
    xweg: v => { P.x = P.x.filter(e => xArt(e) !== v); if (!P.plan.length && !P.x.length) { leeren(); V.view = 'start'; } neuZeichnen(); },
    hake: v => { if (P.done[v]) delete P.done[v]; else P.done[v] = 1; neuZeichnen(); const b = [...app.querySelectorAll('.artikel')].find(e => e.dataset.v === v); if (b) b.focus({ preventScroll: true }); },
    menge: v => { const a = V.at; if (a.t === 'x') P.x[a.j] = { ...P.x[a.j], n: Math.max(1, P.x[a.j].n + +v) }; else a.n = Math.max(1, a.n + +v); neuZeichnen(); const b = app.querySelector(`.menge [data-v="${v}"]`); if (b) b.focus({ preventScroll: true }); },
    like: () => { const id = aktuell(), l = P.like.includes(id); P.like = l ? P.like.filter(x => x !== id) : [...P.like, id]; P.nie = P.nie.filter(x => x !== id); neuZeichnen(); },
    nie: () => nichtMeins(aktuell()), planen: () => { if (!hatPlan() || !platz(by(aktuell())).length || !P.plan.length) return einplanen('x'); V.wohin = !V.wohin; zeichne(); }, setze: einplanen,
    fotoweg: () => { const id = aktuell(), b = app.querySelector('[data-a="fotoweg"]'); if (b && !b.dataset.ja) { b.dataset.ja = 1; b.textContent = 'Wirklich löschen?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.ja; b.textContent = 'Löschen'; } }, 3500); return; } fotoWeg(id); },
    filter: v => { if (V.nur.has(v)) V.nur.delete(v); else { V.nur.add(v); if (v === 'o') V.nur.delete('v'); if (v === 'v') V.nur.delete('o'); if (v === 'o' || v === 'v') { V.nur.delete('m'); V.nur.delete('f'); } if (v === 'm' || v === 'f') { V.nur.delete('o'); V.nur.delete('v'); } } V.zeig = 40; zeichne(); }, mehrzeigen: () => { V.zeig += 60; aktualisiere(); }, leerq: () => { V.q = ''; V.zeig = 40; zeichne(); const i = app.querySelector('[data-i="q"]'); if (i) i.focus(); }
  };
  const aktualisiere = () => { const e = document.getElementById('erg'); if (e) { e.innerHTML = ergebnis(); bilderFuellen(); } const x = app.querySelector('[data-a="leerq"]'); if (x) x.hidden = !V.q; };
  app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || V.busy) return; const f = TU[b.dataset.a]; if (f) { e.preventDefault(); f(b.dataset.v); } });
  app.addEventListener('submit', e => { e.preventDefault(); const f = e.target.dataset.s; if (f === 'los') { const i = app.querySelector('.leiste input'); if (i && !V.text.trim()) return i.focus(); frage(V.text); } else if (document.activeElement) document.activeElement.blur(); });
  let suchT = 0; app.addEventListener('input', e => { const i = e.target.dataset.i; if (i === 'text') { V.text = e.target.value; app.querySelectorAll('.start .pille[aria-pressed]').forEach(b => b.setAttribute('aria-pressed', teile().some(x => gleich(x, b.dataset.v)))); } if (i === 'q') { V.q = e.target.value; V.zeig = 40; clearTimeout(suchT); suchT = setTimeout(aktualisiere, 120); } });
  app.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.tagName === 'TEXTAREA') { e.preventDefault(); frage(V.text); } });
  app.addEventListener('change', e => {
    const c = e.target.dataset.c, v = e.target.value; if (!c) return;
    if (c === 'tage') setzeTage(+v); else if (c === 'pers') { P.pers = P.fest.pers = +v; speichern(); } else if (c === 'saison') { P.saison = P.fest.saison = v; speichern(); } else if (c === 'kost') { P.kost = v; speichern(); } else if (c === 'kg') { P.kg = +v; neuesZiel(); neuZeichnen(); const e = app.querySelector('[data-c="kg"]'); if (e) e.focus({ preventScroll: true }); hinweis('Angepasst auf ' + v + ' kg.'); } else if (c === 'kat' || c === 'sais') { V[c] = v; V.zeig = 40; zeichne(); }
    else if (c === 'foto' && e.target.files && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; fotoDazu(aktuell(), f); }
  });

  /* ---------- Los ---------- */
  laden(); V.view = heim(); history.replaceState(stand(), ''); zeichne();
  laden1('readonly', s => s.getAllKeys()).then(k => { k.forEach(x => foto.add(x)); if (k.length && V.view !== 'start' && !V.busy) zeichne(); }).catch(() => {});
  /* Neue Version: gleich neu laden, solange niemand am Kochen oder Schreiben ist. Der Plan ist gespeichert. */
  if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { const los = () => { if (/^(start|chat)$/.test(V.view) && !V.text && !V.busy) location.reload(); }; los(); document.addEventListener('visibilitychange', los); }, { once: true });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(r => { const a = r.active || navigator.serviceWorker.controller; if (a) a.postMessage('fuellen'); }).catch(() => {}));
  window.Gusto = { P, V, frage };
})();
