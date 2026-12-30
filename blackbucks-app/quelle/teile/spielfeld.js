// Das Feld von oben für die Übungen bei «Meine Position» und «Allein trainieren», gezeichnet wie im Trainingsordner: weisse Fläche, Punkte für Hütchen und Personen, Pfeile mit Nummern.
// 24 mal 16 Einheiten, eine Einheit ist ungefähr ein Yard. y zählt nach oben.
// Eine Person: { n Name, a 'o' Offense, 'd' Defense oder 'c' Coach, x, y, g Blick in Grad (0 nach oben, 90 nach rechts), w Weg }
// Ein Schritt im Weg: ['s', x, y] Sprint, ['j', x, y] locker, ['r', x, y] rückwärts, ['rr', x, y] ruhig rückwärts, ['q', x, y] seitlich, ['k', cx, cy, x, y] Bogen im Sprint, ['kj', …] lockerer Bogen, ['kr', …] Bogen rückwärts, ['w', Sekunden, Blick] warten
// Dazu kommt, was man sieht und ruft: blick [{ von, zu: Name oder [x, y], t, d }], ruf [{ wer, text, t, d }], raum [[x, y, breit, hoch, Name, 't' tief oder 'k' kurz]]
// Jede Position hat ihre Farbe: [Punkt, Schrift, Pfeil]. Weak, Slot und Strong heissen in den Bildern X, Y und Z.
// Farbig ist nur die Position, um die es geht. Bei allen anderen ist die Offense hell und die Defense dunkel.
export const POSFARBE = { qb: ['#CF1B1B', '#fff'], weak: ['#6A2C91', '#fff'], c: ['#FFD400', '#000', '#B58900'], slot: ['#1B7F3A', '#fff'], strong: ['#F07818', '#000', '#D9620A'], rb: ['#D6408F', '#fff'], cb: ['#B9783C', '#fff', '#A5652B'], s: ['#1F55D6', '#fff'], lb: ['#3AA8E6', '#000', '#1C86C4'], r: ['#007F8C', '#fff'] };
const HELL = ['#fff', '#000', '#77776F'], DUNKEL = ['#000', '#fff', '#000'], COACH = ['#77776F', '#fff'], EIGEN = p => POSFARBE[p === 'wr' ? 'weak' : p], DEF = ['cb', 's', 'lb', 'r'];
const IST = { QB: 'qb', C: 'c', X: 'weak', WR: 'weak', A: 'weak', Y: 'slot', Slot: 'slot', Z: 'strong', B: 'strong', RB: 'rb', CB: 'cb', S: 's', LB: 'lb', R: 'r', R1: 'r', R2: 'r', quer: 'weak', kurz: 'slot', tief: 'strong' };
const istWer = p => p.f || (p.a === 'd' && !DEF.includes(IST[p.n]) ? null : IST[p.n]) || null;
// wer: [die eigene Position oder null, dann die Positionen, für die die Übung gemacht ist]. Fehlt die eigene Position im Bild,
// macht aber nur eine Person auf der eigenen Seite etwas, dann ist das «du». Sonst ist die Position farbig, um die es in der Übung geht.
function faerben(sp, wer, af) {
  for (const p of sp) p.fa = p.a === 'c' ? COACH : p.a === 'd' ? DUNKEL : HELL; const hell = (l, f) => { for (const p of l) p.fa = f || POSFARBE[istWer(p)]; return l.length; }, leute = sp.filter(p => p.a !== 'c');
  const [eigen, ...sonst] = [].concat(wer ?? null), suche = w => {
    if (hell(leute.filter(p => p.n === 'du'), EIGEN(w)) || hell(leute.filter(p => (w === 'wr' ? ['weak', 'slot', 'strong'] : [w]).includes(istWer(p))))) return true;
    const db = leute.filter(p => p.a === 'd' && p.n === 'DB'); return hell(DEF.includes(w) && db.length ? db : leute.filter(p => (p.a === 'd') === DEF.includes(w) && !istWer(p)), EIGEN(w)) > 0;
  };
  if (eigen) { if (suche(eigen)) return; const l = leute.filter(p => (p.a === 'd') === DEF.includes(eigen) && istWer(p) !== 'qb' && p.l.some(q => q.art && q.art !== 'w')); if (l.length === 1) { l[0].t = /*de*/'du'; hell(l, EIGEN(eigen)); return; } }
  if (sonst.some(suche)) return;
  const erste = (af || []).flatMap(([was]) => was.split(',')).map(q => /^[?#!~-]/.test(q) ? null : leute.find(z => (z.id || z.n) === q.slice(0, q.lastIndexOf(':')))).filter(Boolean), def = DEF.includes(sonst[0] || eigen), p = (sonst[0] || eigen) && (erste.find(z => (z.a === 'd') === def) || leute.find(z => (z.a === 'd') === def)) || erste[0] || leute[0];
  if (p) hell(istWer(p) ? [p] : leute.filter(z => z.a === p.a && !istWer(z)), POSFARBE[istWer(p)] || POSFARBE[p.a === 'd' ? 'cb' : 'weak']);
}
const farbe = p => p.fa, strich = p => p.fa[2] || p.fa[0], bunt = p => ![HELL, DUNKEL, COACH].includes(p.fa);
export { bunt };
const HUETCHEN = '#C99700', FLAGGE = '#2F4A24', BALL = '#8E4A20', ORANGE = '#C4520F';
const TEMPO = { s: 7, k: 6.4, j: 4, kj: 3.8, r: 4.4, rr: 1.8, kr: 4.2, q: 4.2 };
const n1 = v => Math.round(v * 10) / 10, X = x => n1(x * 10), Y = y => n1(160 - y * 10);
const grad = (dx, dy) => Math.atan2(dx, dy) * 180 / Math.PI;
const bogen = (a, c, b, u) => { const v = 1 - u; return [v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]; };

// Aus dem Weg werden Abschnitte mit Anfang, Ende und Blickrichtung
function abschnitte(p) {
  let t = p.ab || 0, ort = [p.x, p.y], blick = p.g ?? (p.a === 'o' ? 0 : 180); const l = t ? [{ von: 0, bis: t, a: ort, b: ort, g: [blick, blick] }] : [];
  for (const s of p.w || []) {
    if (s[0] === 'w') { const g = s[2] ?? blick; l.push({ von: t, bis: t + s[1], a: ort, b: ort, g: [g, g], art: 'w' }); t += s[1]; blick = g; continue; }
    const krumm = s[0][0] === 'k', ziel = krumm ? [s[3], s[4]] : [s[1], s[2]], c = krumm ? [s[1], s[2]] : null;
    let lang = 0; if (krumm) { let v = ort; for (let i = 1; i <= 12; i++) { const q = bogen(ort, c, ziel, i / 12); lang += Math.hypot(q[0] - v[0], q[1] - v[1]); v = q; } } else lang = Math.hypot(ziel[0] - ort[0], ziel[1] - ort[1]);
    const d = lang / (TEMPO[s[0]] * (p.v || 1)) || .01, seit = s[0] === 'q', rueck = s[0][0] === 'r' || s[0] === 'kr';
    const g1 = krumm ? grad(c[0] - ort[0], c[1] - ort[1]) : grad(ziel[0] - ort[0], ziel[1] - ort[1]), g2 = krumm ? grad(ziel[0] - c[0], ziel[1] - c[1]) : g1;
    const fest = krumm ? s[5] : s[3]; // eigene Blickrichtung für diesen Abschnitt
    const g = fest != null ? [fest, fest] : seit ? [blick, blick] : rueck ? [g1 + 180, g2 + 180] : [g1, g2];
    l.push({ von: t, bis: t + d, a: ort, b: ziel, c, g, art: s[0] }); t += d; ort = ziel; blick = g[1];
  }
  return l;
}
const kuerzer = (a, b) => { let d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return a + d; };
export function plane(s, ich, af) {
  const sp = s.sp.map(p => ({ ...p, l: abschnitte(p) }));
  // Mehrere Receiver ohne eigenen Buchstaben: links Weak, rechts Strong, dazwischen Slot
  const wr = sp.filter(p => p.a === 'o' && !p.f && !p.stumm && (p.n === 'WR' || /^[123]$/.test(p.n) && sp.some(q => q.n === 'QB'))).sort((a, b) => a.x - b.x); if (wr.length > 1 && wr.at(-1).x - wr[0].x > 1) wr.forEach((p, i) => { p.f = i ? i === wr.length - 1 ? 'strong' : 'slot' : 'weak'; }); faerben(sp, ich, af);
  const ende = Math.max(1, ...sp.map(p => p.l.at(-1)?.bis || 0));
  const wer = n => sp.find(p => p.n === n || p.id === n), nach = (p, i) => i == null ? p.l.at(-1)?.bis || 0 : p.l.filter(x => x.art || !p.ab)[i]?.bis ?? p.l[i]?.bis ?? 0;
  // Ein Ball: { zu: 'WR', nach: Schritt, von: 'QB' oder [x, y], d: Flugzeit, weg: true lässt ihn danach fallen }
  const wurf = (s.ball || []).map(b => { const p = wer(b.zu), da = b.t ?? nach(p, b.nach), d = b.d ?? .7; return { ...b, b, p, los: Math.max(0, da - d), da }; }).sort((a, b) => a.da - b.da);
  const pull = (s.pull || []).map(q => ({ ...q, b: q, t: q.t ?? nach(wer(q.zu), q.nach), p: wer(q.zu), d: wer(q.wer) }));
  const blick = (s.blick || []).map(q => ({ ...q, b: q, p: wer(q.von), z: Array.isArray(q.zu) ? null : wer(q.zu), bis: q.t + (q.d ?? .9) })), ruf = (s.ruf || []).map(q => ({ ...q, b: q, p: wer(q.wer), bis: q.t + (q.d ?? 1.2) }));
  const spaet = Math.max(ende, ...wurf.map(w => w.da + .3), ...pull.map(p => p.t + .5), ...blick.map(q => q.bis), ...ruf.map(q => q.bis));
  return { s, sp, wurf, pull, blick, ruf, ende: spaet, halt: s.halt ? wer(s.halt) : null, wer };
}
export function wo(p, t) {
  if (!p.l.length) return { x: p.x, y: p.y, g: p.g ?? (p.a === 'o' ? 0 : 180) };
  let i = p.l.findIndex(q => q.bis > t); if (i < 0) i = p.l.length - 1; const q = p.l[i], u = Math.min(1, Math.max(0, (t - q.von) / (q.bis - q.von || 1)));
  const [x, y] = q.c ? bogen(q.a, q.c, q.b, u) : [q.a[0] + (q.b[0] - q.a[0]) * u, q.a[1] + (q.b[1] - q.a[1]) * u];
  let g = q.g[0] + (kuerzer(q.g[0], q.g[1]) - q.g[0]) * u; const v = p.l[i - 1]?.g[1] ?? p.g ?? (p.a === 'o' ? 0 : 180), z = Math.min(1, (t - q.von) / .18);
  if (z < 1) g = v + (kuerzer(v, g) - v) * z;
  return { x, y, g };
}
// ---- Wer gehört zu welcher Nummer? ----
// «QB:1-3» = Wege 1 bis 3 von QB, «#1» = erster Ball, «!1» = erste gezogene Flagge. Gibt für jede Nummer Beginn, Ende und die Teile dazu.
export function nummern(P, ab) {
  let zuletzt = 0, vor = 0; const wege = p => p.l.filter(q => q.art && q.art !== 'w');
  return ab.map(([was, text]) => {
    const teile = []; if (was !== '-') for (const w of was.split(',')) {
      if (w[0] === '#') { const b = P.s.ball[+w.slice(1) - 1]; if (!b) throw Error('Ball ' + w); const q = P.wurf.find(z => z.b === b); teile.push({ art: 'ball', q, von: q.los, bis: q.da }); }
      else if (w[0] === '!') { const b = P.s.pull[+w.slice(1) - 1]; if (!b) throw Error('Flagge ' + w); const q = P.pull.find(z => z.b === b); teile.push({ art: 'pull', q, von: q.t, bis: q.t + .5 }); }
      else if (w[0] === '?' || w[0] === '~') { const b = (w[0] === '?' ? P.s.blick : P.s.ruf)?.[+w.slice(1) - 1]; if (!b) throw Error('Blick oder Ruf ' + w); const q = P[w[0] === '?' ? 'blick' : 'ruf'].find(z => z.b === b); teile.push({ art: w[0] === '?' ? 'blick' : 'ruf', q, von: q.t, bis: q.bis }); }
      else { const i = w.lastIndexOf(':'), [a, b = a] = w.slice(i + 1).split('-').map(Number), p = P.wer(w.slice(0, i)); if (!p) throw Error('Person ' + w); const l = wege(p); for (let k = a; k <= b; k++) { if (!l[k - 1]) throw Error('Weg ' + w); teile.push({ art: 'weg', p, q: l[k - 1], von: l[k - 1].von, bis: l[k - 1].bis }); } }
    }
    const von = teile.length ? Math.max(vor, Math.min(...teile.map(t => t.von))) : zuletzt, bis = teile.length ? Math.max(...teile.map(t => t.bis)) : zuletzt; zuletzt = Math.max(zuletzt, teile.length ? bis : 0); vor = Math.max(vor, von); return { text, teile, von, bis };
  });
}
const punktAuf = (q, u) => q.c ? bogen(q.a, q.c, q.b, u) : [q.a[0] + (q.b[0] - q.a[0]) * u, q.a[1] + (q.b[1] - q.a[1]) * u];
const zielVon = (q, t) => { if (!q.z) return q.zu; const o = wo(q.z, t); return [o.x, o.y]; }, blickWeg = (P, q, t = q.t + .1) => { const a = wo(q.p, t); return [[a.x, a.y], zielVon(q, t)]; };
const ballWeg = (P, w) => { const a = Array.isArray(w.von) ? w.von : (q => [q.x, q.y])(wo(P.wer(w.von), w.los)), z = wo(w.p, w.da); return [a, [z.x, z.y]]; };
// Masse: Der Text steht dort, wo kein Weg durchgeht. Gibt für jedes Mass [x Mitte, y Mitte, halbe Breite, Seite]
const massText = P => P.mt ||= (P.s.m || []).map(([a, b, c, d, t]) => { const hb = String(t).length * .275, mx = (a + c) / 2, my = (b + d) / 2; if (Math.abs(d - b) < .1) return [mx, b < 2 ? b + .8 : b - .85, hb, 0]; const nah = s => { let n = 0; for (const p of P.sp) for (const q of p.l) if (q.art && q.art !== 'w') for (let i = 0; i <= 20; i++) { const [x, y] = punktAuf(q, i / 20); if (Math.abs(x - (mx + s * (.5 + hb))) < hb + .35 && Math.abs(y - my) < .8) n++; } return n; }; const s = nah(1) > nah(-1) && mx - 1 - hb * 2 > 0 ? -1 : 1; return [mx + s * (.5 + hb), my, hb, s]; });
// Der Name einer Zone steht in der Ecke, wo am wenigsten los ist: [x links, y unten, Breite]
const raumText = P => P.rt ||= (P.s.raum || []).map(([x, y, b, h, n]) => { if (!n) return null; const lb = n.length * .47; return [[x + .7, y + .55], [x + .7, y + h - 1.15], [x + b - .7 - lb, y + .55], [x + b - .7 - lb, y + h - 1.15]].map(([a, c], i) => { let k = i * .5; for (const p of P.sp) for (let t = 0; t <= P.ende; t += .15) { const o = wo(p, t); if (o.x > a - 1 && o.x < a + lb + 1 && o.y > c - .9 && o.y < c + 1.5) k += t < .1 ? 8 : 1; } return [a, c, lb, k]; }).sort((a, c) => a[3] - c[3])[0]; });
// Für jede Nummer einen Platz neben ihrem Pfeil suchen, der möglichst frei ist
function plaetze(P, N) {
  const L = P.sp.filter(p => !p.ohne).flatMap(p => p.l.filter(q => q.art && q.art !== 'w')), hart = [...(P.s.h || []).map(h => [...h, .85]), ...P.sp.map(p => [p.x, p.y, 1.35])], fest = [], linien = L.flatMap(q => Array.from({ length: 11 }, (_, i) => punktAuf(q, i / 10))); for (const w of P.wurf) { const [a, b] = ballWeg(P, w); for (let i = 0; i <= 10; i++) linien.push([a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10]); }
  for (const p of P.sp) if (lang(p)) { const [x, y] = schildOrt(p, p); hart.push([x / 10, (160 - y + 3) / 10, 1.3]); } for (const [x, y, b] of massText(P)) for (const k of [-.8, 0, .8]) hart.push([x + k * b, y, .7]); for (const r of raumText(P)) if (r) for (let i = 0; i <= 3; i++) hart.push([r[0] + r[2] * i / 3, r[1] + .3, .6]);
  return N.map(n => {
    const erste = n.teile.find(t => t.art === 'weg') || n.teile[0]; if (!erste) return null; let best = null;
    const nimm = (x, y, kost) => { if (x < .9 || x > 23.1 || y < .8 || y > 15.2) kost += 30; for (const [a, b, r] of hart) { const d = Math.hypot(a - x, b - y); if (d < r + .65) kost += (r + .65 - d) * 22; } for (const [a, b] of fest) { const d = Math.hypot(a - x, b - y); if (d < 1.5) kost += (1.5 - d) * 30; } for (const [a, b] of linien) { const d = Math.hypot(a - x, b - y); if (d < .62) kost += (.62 - d) * 7; } if (!best || kost < best[2]) best = [x, y, kost]; };
    const teile = n.teile.filter(t => t.art === erste.art && (t.art !== 'weg' || t.p === erste.p)); teile.forEach((t, ti) => {
      if (t.art === 'pull' || t.art === 'ruf') { const o = wo(t.q.p, t.q.t); for (const [dx, dy] of [[1.7, 0], [-1.7, 0], [1.3, 1.3], [-1.3, 1.3], [1.3, -1.3], [-1.3, -1.3], [0, -1.9], [0, 1.9]]) nimm(o.x + dx, o.y + dy, 1); return; }
      const f = t.art === 'ball' || t.art === 'blick' ? (([a, b]) => u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u])(t.art === 'ball' ? ballWeg(P, t.q) : blickWeg(P, t.q)) : u => punktAuf(t.q, u);
      for (const u of [.5, .4, .6, .3, .7, .2, .8]) { const [x, y] = f(u), [x2, y2] = f(Math.min(1, u + .05)), [x1, y1] = f(Math.max(0, u - .05)), l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l; for (const s of [1, -1]) for (const o of [.95, 1.25]) nimm(x + nx * o * s, y + ny * o * s, Math.abs(u - .5) * 2.4 + (o > 1 ? .5 : 0) + ti * .6); }
    }); fest.push(best); return best;
  });
}
// ---- Zeichnen ----
// «du» steht auch auf Englisch im Punkt, mit drei Buchstaben
const DU = () => 'du', kurz = p => { const t = p.t ?? p.n; return t === 'du' ? DU() : t; }, lang = p => !p.stumm && kurz(p) && String(kurz(p)).length > 2 && kurz(p) !== DU();
const schildOrt = (p, q) => { const [dx, dy] = p.s || [0, -1]; return [n1(Math.max(4, Math.min(236, X(q.x) + dx * 14))), n1(Math.max(9, Math.min(157, Y(q.y) - dy * 17 + 3.4)))]; };
const person = (p, q) => { const [f, s] = farbe(p), t = kurz(p); return `<g transform="translate(${X(q.x)} ${Y(q.y)})">${p.fa === HELL ? '<circle r="10.200" fill="#fff"/><circle r="8.700" fill="#fff" stroke="#000" stroke-width="1.700"/>' : `<circle r="9.600" fill="${f}" stroke="#fff" stroke-width="1.200"/>`}${!p.stumm && t && !lang(p) ? `<text y="3.200" text-anchor="middle" fill="${s}" font-size="${String(t).length > 1 ? 9 : 10.4}" font-weight="850">${t}</text>` : ''}</g>`; };
const schild = (p, q) => { const [x, y] = schildOrt(p, q), dx = (p.s || [0, -1])[0]; return `<text x="${x}" y="${y}" text-anchor="${dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle'}" fill="${p.fa === HELL ? '#000' : strich(p)}" font-size="9.400" font-weight="750" stroke="#fff" stroke-width="2.800" stroke-linejoin="round" paint-order="stroke">${kurz(p)}</text>`; };
const rund = (x, y, k = 1) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(3.4 * k)}" fill="#D8E04A" stroke="#000" stroke-width=".9"/>`;
const balli = (x, y, w, k = 1) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(w)}) scale(${n1(k)})"><ellipse rx="5.400" ry="3.400" fill="${BALL}" stroke="#fff" stroke-width="1.200"/></g>`;
const huetchen = ([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="4.600" fill="${HUETCHEN}"/>`;
// Die Wege: Sprint durchgezogen, rückwärts gestrichelt, seitlich gepunktet, locker dünn. Jeder Weg hat seine eigene Spitze, wie im Ordner.
const STRICH = { s: '', k: '', j: ' stroke-width="1.100"', kj: ' stroke-width="1.100"', r: ' stroke-dasharray="5 4"', rr: ' stroke-dasharray="5 4"', kr: ' stroke-dasharray="5 4"', q: ' stroke-dasharray=".1 4.200" stroke-width="2.600"' };
const spitze = (x, y, w, f, k = 1) => `<path d="M0 0L-7.600 -3.700V3.700Z" fill="${f}" transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(w)}) scale(${k})"/>`;
function wege(p, klein) {
  // Ein Weg, der kürzer ist als der Punkt, hat keinen Pfeil: Man sieht den kleinen Schritt auch so
  p.weit ??= Math.max(0, ...p.l.filter(q => q.art && q.art !== 'w').map(q => Math.hypot(q.b[0] - p.x, q.b[1] - p.y))); if (p.ohne || p.weit < 1.75) return ''; const f = strich(p), hell = bunt(p); // der Weg hat die Farbe der Position
  return p.l.filter(q => q.art && q.art !== 'w').map(q => {
    const von = q.c || q.a, dx = q.b[0] - von[0], dy = q.b[1] - von[1], l = Math.hypot(dx, dy) || 1, w = Math.atan2(-dy, dx) * 180 / Math.PI, k = Math.min(.45, l * .3), ex = q.b[0] - dx / l * k, ey = q.b[1] - dy / l * k; // der Strich endet kurz vor der Spitze
    return `<path d="M${X(q.a[0])} ${Y(q.a[1])}${q.c ? `Q${X(q.c[0])} ${Y(q.c[1])} ` : 'L'}${X(ex)} ${Y(ey)}" stroke="${f}" stroke-width="${klein ? 2.4 : hell ? 2.1 : 1.4}"${klein ? STRICH[q.art].replace(/ stroke-width="[^"]*"/, '') : STRICH[q.art]} stroke-linecap="round" fill="none"/>${spitze(X(q.b[0]), Y(q.b[1]), w, f, klein ? 1.35 : 1)}`;
  }).join('');
}
const baelle = P => P.wurf.map(w => { const [a, b] = ballWeg(P, w), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 2.4) return ''; const s = .95 / l, e = 1.05 / l; return `<path d="M${X(a[0] + dx * s)} ${Y(a[1] + dy * s)}L${X(b[0] - dx * e)} ${Y(b[1] - dy * e)}" stroke="#55554F" stroke-width="1.300" stroke-dasharray="1.500 3.200" stroke-linecap="round" fill="none"/>`; }).join('');
// Wem gehört eine Zone? Ist es die farbige Person, hat auch die Zone ihre Farbe. Der freie Platz ist gelb, alles andere grau.
const zonenFarbe = (P, [x, y, b, h, n]) => { if (/^(frei|free|open)/.test(n || '')) return ['#FBEFC6', '#D8BE62', 1]; const l = P.sp.filter(p => p.a === 'd' && bunt(p) && istWer(p) !== 'r'), w = /^(dein|your)/.test(n || '') ? l[0] : l.find(p => [.7, 1].some(u => { const o = wo(p, P.ende * u); return o.x >= x && o.x <= x + b && o.y >= y && o.y <= y + h; })); return w ? [w.fa[0], strich(w), .17] : ['#EDEDE9', '#A9A9A1', 1]; };
export function grund(P) {
  const s = P.s; return (s.endzone ? /*de*/`<rect x="0" y="0" width="240" height="${Y(s.endzone)}" fill="#FBEFC6"/><path d="M0 ${Y(s.endzone)}H240" stroke="#000" stroke-width="1.600"/><text x="120" y="${Y(s.endzone) / 2 + 3.4}" text-anchor="middle" font-size="9.400" font-weight="750" fill="#5A5A54">Endzone</text>` : '')
    + (s.raum || []).map(([x, y, b, h, n, art]) => `<rect x="${X(x) + 1}" y="${Y(y + h) + 1}" width="${X(b) - 2}" height="${X(h) - 2}" rx="9" fill="${zonenFarbe(P, [x, y, b, h, n])[0]}" fill-opacity="${zonenFarbe(P, [x, y, b, h, n])[2]}" stroke="${zonenFarbe(P, [x, y, b, h, n])[1]}" stroke-width="1" stroke-dasharray="4 3"/>`).join('')
    + (s.zone || []).map(z => { const [x, y, b, h] = z, [f, , o] = zonenFarbe(P, z); return `<rect x="${X(x)}" y="${Y(y + h)}" width="${X(b)}" height="${X(h)}" rx="4" fill="${f}" fill-opacity="${o}"/>`; }).join('')
    + (s.grau || []).map(l => `<path d="${l.map(([a, b], i) => (i ? 'L' : 'M') + X(a) + ' ' + Y(b)).join('')}" stroke="#B9B9B1" stroke-width="1.500" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`).join('')
    + (s.los != null ? `<path d="M0 ${Y(s.los)}H240" stroke="#A9A9A1" stroke-width="1.400"/>` : '')
    + (s.linie || []).map(([a, b, c, d]) => `<path d="M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}" stroke="#A9A9A1" stroke-width="1.400"/>`).join('')
    + (s.leiter || []).map(([x, y, n, quer]) => Array.from({ length: n }, (_, i) => quer ? `<rect x="${X(x + i * 1.3)}" y="${Y(y + 1.5)}" width="13" height="15"/>` : `<rect x="${X(x)}" y="${Y(y + (i + 1) * 1.300)}" width="15" height="13"/>`).join('')).map(t => `<g fill="none" stroke="#A9A9A1" stroke-width="1.300">${t}</g>`).join('')
    + (s.ding || []).map(([art, x, y, r]) => art === 'reifen' ? `<circle cx="${X(x)}" cy="${Y(y)}" r="${(r || 1.500) * 10}" fill="none" stroke="${HUETCHEN}" stroke-width="2.200"/>` : art === 'kuebel' ? `<circle cx="${X(x)}" cy="${Y(y)}" r="${(r || .7) * 10}" fill="#D4D4CE" stroke="#77776F" stroke-width="1.600"/>` : art === 'matte' ? `<rect x="${X(x) - (r ? 17 : 4)}" y="${Y(y) - (r ? 4 : 17)}" width="${r ? 34 : 8}" height="${r ? 8 : 34}" rx="2.500" fill="#C4C4BC"/>` : art === 'tuch' ? `<rect x="${X(x) - 4}" y="${Y(y) - 3}" width="8" height="6" rx="1.500" fill="${HUETCHEN}"/>` : art === 'wand' ? `<rect x="${X(x)}" y="${Y(y)}" width="${X(r)}" height="7" fill="#A9A9A1"/>` : art === 'text' ? `<text x="${X(x)}" y="${Y(y)}" fill="#5A5A54" font-size="9.400" font-weight="650" text-anchor="middle">${r}</text>` : '').join('');
}
// Masse: [x1, y1, x2, y2, Text]
const mass = ([a, b, c, d, t], [tx, ty, , seite]) => { const quer = Math.abs(d - b) < .1; return `<path d="${quer ? `M${X(a)} ${Y(b) - 3}v6M${X(c)} ${Y(d) - 3}v6` : `M${X(a) - 3} ${Y(b)}h6M${X(c) - 3} ${Y(d)}h6`}M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}" stroke="${ORANGE}" stroke-width="1.100" fill="none"/><text x="${X(tx)}" y="${n1(Y(ty) + 3.2)}" fill="${ORANGE}" font-size="9.200" font-weight="700" text-anchor="middle" stroke="#fff" stroke-width="2.600" paint-order="stroke">${t}</text>`; };
const kegel = (P, q, t) => { const [a, b] = blickWeg(P, q, t), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = Math.atan2(dy, dx), h = Math.min(.17, 1.25 / l), r = l + (q.z ? .9 : .4), p = s => `${X(a[0] + Math.cos(w + s) * r)} ${Y(a[1] + Math.sin(w + s) * r)}`, an = Math.min(1, (t - q.t) / .18, (q.bis - t) / .18), f = strich(q.p); return `<g opacity="${n1(Math.max(0, an))}"><path d="M${X(a[0])} ${Y(a[1])}L${p(h)}A${X(r)} ${X(r)} 0 0 1 ${p(-h)}Z" fill="${strich(q.p)}" opacity="${bunt(q.p) ? .28 : .16}"/>${q.z ? `<circle cx="${X(b[0])}" cy="${Y(b[1])}" r="13" fill="none" stroke="${f}" stroke-width="2"/>` : ''}</g>`; };
const blase = (P, q, t) => { const o = wo(q.p, t), b = String(q.text).length * 5.3 + 12, an = Math.min(1, (t - q.t) / .12, (q.bis - t) / .15); if (q.p.n === 'QB') { const x = X(o.x) + 17, y = Y(o.y); return `<g opacity="${n1(Math.max(0, an))}"><path d="M${n1(x + 3)} ${n1(y - 4)}v8l-8 -4z"/><rect x="${n1(x)}" y="${n1(y - 8.5)}" width="${n1(b)}" height="17" rx="8.500"/><text x="${n1(x + b / 2)}" y="${n1(y + 3.3)}" text-anchor="middle" font-size="9.600" font-weight="800" fill="#fff">${q.text}</text></g>`; }
  const x = Math.max(b / 2 + 2, Math.min(238 - b / 2, X(o.x) + (q.dx || 0) * 10)), y = Y(o.y) - 25 < 3 ? Y(o.y) + 26 : Y(o.y) - 25, unten = y > Y(o.y); return `<g opacity="${n1(Math.max(0, an))}"><path d="M${n1(X(o.x) - 4)} ${unten ? y - 6 : y + 6}h8l-4 ${unten ? -8 : 8}z" fill="#000"/><rect x="${n1(x - b / 2)}" y="${n1(y - 8.5)}" width="${n1(b)}" height="17" rx="8.500" fill="#000"/><text x="${n1(x)}" y="${n1(y + 3.3)}" text-anchor="middle" font-size="9.600" font-weight="800" fill="#fff">${q.text}</text></g>`; };
// nr: die Nummern. Sie liegen über den Punkten, aber unter dem, was jemand ruft.
export function bild(P, t, still, nr = '') {
  const schaut = still ? P.blick.slice(0, 1) : P.blick.filter(q => t >= q.t && t < q.bis), tb = still ? P.blick[0]?.t + .4 : t;
  const orte = new Map(P.sp.map(p => { const o = wo(p, t), q = schaut.find(z => z.p === p); if (q) { const [a, b] = blickWeg(P, q, t); o.g = grad(b[0] - a[0], b[1] - a[1]); } return [p, o]; })), bei = (p, z) => { const q = z == null ? orte.get(p) : wo(p, z), r = q.g * Math.PI / 180; return [X(q.x) + Math.cos(r) * 7.5 + Math.sin(r) * 7.5, Y(q.y) + Math.sin(r) * 7.5 - Math.cos(r) * 7.5]; };
  const von = w => Array.isArray(w.von) ? [X(w.von[0]), Y(w.von[1])] : bei(P.wer(w.von), w.los);
  let b = '', halter = P.halt;
  for (const w of P.wurf) {
    if (t >= w.da) { if (!w.weg) halter = w.p; else if (halter === w.p) halter = null; continue; }
    if (t >= w.los) { const u = (t - w.los) / (w.da - w.los || 1), a = von(w), z = bei(w.p, w.da), h = Math.sin(u * Math.PI); const bx = a[0] + (z[0] - a[0]) * u, by = a[1] + (z[1] - a[1]) * u - (w.rund ? 0 : h * Math.min(12, Math.hypot(z[0] - a[0], z[1] - a[1]) * .1)); b += w.rund ? rund(bx, by, 1 + h * .2) : balli(bx, by, Math.atan2(z[1] - a[1], z[0] - a[0]) * 180 / Math.PI, 1 + h * .35); if (P.wer(w.von) === halter && !Array.isArray(w.von)) halter = null; }
    else if (still || t < w.los) { if (Array.isArray(w.von)) { const a = von(w); b += w.rund ? rund(a[0], a[1]) : balli(a[0], a[1], -30); } }
  }
  if (halter) { const [x, y] = bei(halter); b += balli(x, y, orte.get(halter).g - 60); }
  const pulls = P.pull.filter(p => t >= p.t && t < p.t + 1).map(p => { const u = (t - p.t), [x, y] = [X(orte.get(p.p).x), Y(orte.get(p.p).y)]; return `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(10 + u * 9)}" fill="none" stroke="${FLAGGE}" stroke-width="2" opacity="${n1(1 - u)}"/><path d="M0 0l3.800 15l4.800 -1.500l-4.300 -15z" fill="${FLAGGE}" transform="translate(${n1(x + 7 + u * 10)} ${n1(y - 8 - u * 18)}) rotate(${n1(-20 + u * 60)})" opacity="${n1(1 - u * u * u)}"/>`; }).join('');
  // Namen stehen zuoberst. Läuft jemand genau dort durch, ist der Name kurz weg.
  const namen = still ? '' : P.sp.filter(p => lang(p) && P.sp.every(o => { if (o === p) return true; const q = orte.get(p), z = orte.get(o), [dx, dy] = p.s || [0, -1]; return Math.hypot(X(q.x) + dx * 23 - X(z.x), Y(q.y) - dy * 17 - Y(z.y)) > 13; })).map(p => schild(p, orte.get(p))).join('');
  return schaut.map(q => kegel(P, q, tb)).join('') + P.sp.map(p => person(p, orte.get(p))).join('') + b + pulls + namen + nr + (still ? '' : P.ruf.filter(q => t >= q.t && t < q.bis).map(q => blase(P, q, t)).join(''));
}
// Alles, was stehen bleibt: Hütchen, Pfeile, Masse
export const fest = (P, still) => grund(P) + (P.s.h || []).map(huetchen).join('') + (still ? '' : (P.s.raum || []).map(([, , , , n], i) => n ? `<text x="${X(raumText(P)[i][0])}" y="${Y(raumText(P)[i][1])}" font-size="8.200" font-weight="750" fill="#5A5A54">${n}</text>` : '').join('') + (P.s.m || []).map((m, i) => mass(m, massText(P)[i])).join('') + baelle(P)) + P.sp.map(p => wege(p, still)).join('');
// Der Ausschnitt fürs Bild im Format 4:3: so nah wie möglich, aber mit allem, was dazugehört
export function ausschnitt(P, N) {
  let l = 1e9, o = 1e9, r = -1e9, u = -1e9; const s = P.s, nimm = (x, y, a = 6, b = a) => { l = Math.min(l, x - a); r = Math.max(r, x + a); o = Math.min(o, y - b); u = Math.max(u, y + b); }, breit = t => String(t).length * 2.75;
  for (const p of P.sp) { nimm(X(p.x), Y(p.y), 13); for (const q of p.l) if (q.art && q.art !== 'w') for (let i = 1; i <= 8; i++) { const [x, y] = punktAuf(q, i / 8); nimm(X(x), Y(y), N ? 13 : 8); } if (N && lang(p)) for (const t of [0, P.ende]) { const q = wo(p, t), [x, y] = schildOrt(p, q), d = (p.s || [0, -1])[0], b = breit(kurz(p)); nimm(x + d * b, y - 3, b, 6); } }
  for (const [x, y] of s.h || []) nimm(X(x), Y(y), 7); for (const [x, y, b, h] of [...(s.zone || []), ...(s.raum || [])]) { nimm(X(x), Y(y), 1); nimm(X(x + b), Y(y + h), 1); } for (const [x, y, n, quer] of s.leiter || []) { nimm(X(x), Y(y + 1.5), 3); nimm(X(x + (quer ? n * 1.3 : 1.5)), Y(quer ? y : y + n * 1.3), 3); }
  for (const w of P.wurf) if (Array.isArray(w.von) && w.von[1] > 0) nimm(X(w.von[0]), Y(w.von[1]), 8); for (const [art, x, y, z] of s.ding || []) if (art !== 'text') nimm(X(x), Y(y), art === 'reifen' ? (z || 1.5) * 10 + 3 : 10); else if (N) nimm(X(x), Y(y) - 3, breit(z), 6);
  if (N) for (const q of P.ruf) for (const t of [q.t + .2, q.bis - .2]) { const o = wo(q.p, t), b = String(q.text).length * 5.3 + 12; if (q.p.n === 'QB') nimm(X(o.x) + 17 + b / 2, Y(o.y), b / 2, 9); else nimm(Math.max(b / 2 + 2, Math.min(238 - b / 2, X(o.x) + (q.dx || 0) * 10)), Y(o.y) + (Y(o.y) - 25 < 3 ? 26 : -25), b / 2, 9); }
  if (N) { for (const [a, b, c, d] of s.m || []) { nimm(X(a), Y(b), 5); nimm(X(c), Y(d), 5); } for (const [x, y, b] of massText(P)) nimm(X(x), Y(y), b * 10, 6); P.platz ||= plaetze(P, N); for (const p of P.platz) if (p) nimm(p[0] * 10, 160 - p[1] * 10, 9); for (const g of s.grau || []) for (const [a, b] of g) nimm(X(a), Y(b), 4); if (s.endzone) nimm(120, Y(s.endzone) / 2, 24, 8); }
  const w = Math.min(240, Math.max(N ? 150 : 112, r - l + 6, (u - o + 6) * 4 / 3)), h = w * .75; return [Math.max(0, Math.min(240 - w, (l + r - w) / 2)), Math.max(-10, Math.min(170 - h, (o + u - h) / 2)), w, h].map(n1);
}
// Die Nummern neben den Pfeilen. aktiv: Diese Nummer steht im goldenen Kästchen, wie unten im Ablauf.
export function zahlen(P, N) { P.platz ||= plaetze(P, N); return i => P.platz.map((o, k) => !o ? '' : `<g transform="translate(${n1(o[0] * 10)} ${n1(160 - o[1] * 10)})">${k === i ? '<rect x="-7" y="-7" width="14" height="14" rx="4" fill="#E4B009"/>' : ''}<text y="3.700" text-anchor="middle" font-size="10.400" font-weight="850" fill="#000"${k === i ? '' : ' stroke="#fff" stroke-width="2.600" stroke-linejoin="round" paint-order="stroke"'}>${k + 1}</text></g>`).join(''); }
