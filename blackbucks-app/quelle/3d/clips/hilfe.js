// Bausteine für die Bewegungen
export const E = (...a) => ({ el: a });                               // Arm: [Höhe, nach vorne, Ellbogen, Unterarm, Handfläche, Handgelenk]
export const H = (p, m = {}) => ({ p, ...m });                        // Hand an einem Ort
export const spiegel = k => { // links und rechts tauschen
  const o = { ...k }, ar = a => a && (Array.isArray(a) ? a : a.el ? a : { ...a, ...(a.p ? { p: [-a.p[0], a.p[1], a.p[2]] } : {}), ...(a.q ? { q: [-a.q[0], a.q[1], a.q[2], -a.q[3], a.q[4], a.q[5]] } : {}), ...Object.fromEntries(['pol', 'kugel', 'ax', 'n'].filter(f => a[f]).map(f => [f, [-a[f][0], a[f][1], a[f][2]]])), ...(a.mit ? { mit: a.mit === 'L' ? 'R' : 'L' } : {}) }), fu = f => f && [-f[0], ...f.slice(1)], w = r => r && [-r[0], r[1] ?? 0, -(r[2] ?? 0)];
  for (const [a, b, f] of [['al', 'ar', ar], ['fl', 'fr', fu], ['kl', 'kr', x => x], ['gl', 'gr', x => x]]) { const l = k[a], r = k[b]; delete o[a]; delete o[b]; if (r !== undefined) o[a] = f(r); if (l !== undefined) o[b] = f(l); }
  for (const f of ['b', 'o', 'k']) if (k[f]) o[f] = w(k[f]); for (const f of ['x', 'hx', 'dreh']) if (k[f]) o[f] = -k[f]; return o;
};
// Ein Laufzyklus: Fussaufsatz unter dem Körper, abstossen, Ferse zum Po, Knie hoch, Fuss zurück zum Boden
export function lauf({ T = .66, knie = 1, schritt = 1, vor = 9, arm = 1, y = .925, breit = .065, hub = .035, ferse = 1, al, ar, kopf = [0, 2, 0], drehung = 8, gl = .45, gr = .45 } = {}) {
  const F = [[0, .20 * schritt, 0, -2], [.10, -.08 * schritt, 0, 4], [.20, -.36 * schritt, 0, 34], [.27, -.52 * schritt, .03, 62], [.38, -.56 * schritt, .26 * ferse + .05, 92], [.50, -.26 * schritt, .44 * ferse + .06, 86], [.62, .10 * schritt, .40 * knie + .06, 48], [.74, .40 * schritt, .37 * knie + .04, 14], [.86, .45 * schritt, .17 * knie, -4], [.94, .32 * schritt, .045, -4]];
  const zeit = new Set(); F.forEach(([p]) => { zeit.add(+p.toFixed(3)); zeit.add(+((p + .5) % 1).toFixed(3)); }); const an = (p, i) => { p = ((p % 1) + 1) % 1; let a = 0; while (a < F.length - 1 && F[a + 1][0] <= p) a++; const b = (a + 1) % F.length, t1 = b ? F[b][0] : 1, u = (p - F[a][0]) / (t1 - F[a][0]); return F[a][i] + (F[b][i] - F[a][i]) * u; };
  return [...zeit].sort((a, b) => a - b).map(p => { const fu = q => [an(q, 1), 3, an(q, 3), an(q, 2)], L = fu(p), R = fu(p + .5), w = Math.cos((p - .74) * 2 * Math.PI), s = Math.cos(2 * (p - .36) * 2 * Math.PI); // linkes Knie vorne bei .74
    const schw = x => [x > 0 ? 6 + 48 * arm * x : 6 + 62 * arm * x, 9 + 3 * (x > 0 ? 0 : 1), 88 + 14 * x * arm, x > 0 ? 22 : 4, 0, 0];
    return [+(p * T).toFixed(4), { y: y + hub * s * .6 + (hub ? 0 : 0), b: [-drehung * .9 * w, vor * .7, 2.5 * Math.sin((p - .10) * 2 * Math.PI)], o: [drehung * 1.3 * w, vor, 0], k: kopf, fl: [breit, ...L], fr: [-breit, ...R], al: al || schw(-w), ar: ar || schw(w), gl, gr }]; });
}
// Ein Ball, der unter dem Arm getragen wird
export const TUCK = Object.assign([23, 14, 99, 29, -3, 40], { griff: 'trag' });
import { zustand, schluessel } from '../haltung.js';
const mm = (a, b, u) => a + (b - a) * u, weich = u => u * u * (3 - 2 * u), gr = Math.PI / 180;
// Schritte auf dem Feld: Die Füsse stehen, wo sie stehen, dazwischen schwingen sie. Der Körper folgt den Angaben in k, die Arme gehen von selbst gegengleich mit.
// f: { L: [[ab, bis, x, z, auswärts, Ferse am Anfang, Ferse am Ende, Höhe im Schwung, Ferse im Schwung, Höhe vom Boden], …], R: … }
const eng = a => ((a % 360) + 540) % 360 - 180;
// So weit kommt ein Bein vom Hüftgelenk weg, ohne dass der Fuss abhebt: nach vorne mit flachem Fuss, nach hinten mit der Ferse oben. Je tiefer die Hüfte, desto weiter.
const TAB = [.70, .75, .80, .85, .90, .95], VORNE = [.76, .71, .64, .56, .46, .28], HINTEN30 = [.59, .54, .49, .43, .35, .25], HINTEN56 = [.68, .64, .59, .53, .46, .37];
const tab = (l, y) => { if (y <= TAB[0]) return l[0]; for (let i = 1; i < TAB.length; i++) if (y <= TAB[i]) return mm(l[i - 1], l[i], (y - TAB[i - 1]) / .05); return Math.max(.12, l.at(-1) - (y - .95) * 3); };
export function gang({ k, f, T, arm = 1, dt = .04, hoch = 1, armab = 10, beuge = 88, rund = 0 }) {
  const K = schluessel(k), Z = t => zustand(K, t, T, rund), D = t => Z(t).dreh || 0;
  // Beginnt oder endet der Film mitten im Lauf, ist das Tempo dort schon da: ein Punkt davor und einer danach auf der gleichen Linie
  if (!rund && K.length > 1) { const v = ([a, p], [b, q]) => [(q.x + q.hx - p.x - p.hx) / (b - a), (q.z + q.hz - p.z - p.hz) / (b - a)], a = v(K[0], K[1]), [t0, p] = K[0], n = K.length - 1, e = v(K[n - 1], K[n]), [t1, q] = K[n]; if (Math.hypot(...e) > .8) K.push([t1 + .4, { ...q, x: q.x + e[0] * .4, z: q.z + e[1] * .4 }]); if (Math.hypot(...a) > .8) K.unshift([t0 - .4, { ...p, x: p.x - a[0] * .4, z: p.z - a[1] * .4 }]); }
  // Wer schon läuft, wenn der Film beginnt, hatte vorher einen Schritt. Wer am Schluss noch läuft, macht noch einen.
  const v = (a, b) => { const p = Z(a), q = Z(b); return [(q.x + q.hx - p.x - p.hx) / (b - a), (q.z + q.hz - p.z - p.hz) / (b - a)]; }, v0 = v(0, .1), v1 = v(T - .1, T), S_ = .64;
  const voll = l => { l = l.slice(); const a = l[0], e = l.at(-1); if (!rund && a[0] > .02 && Math.hypot(...v0) > .8) l.unshift([a[0] - S_, a[0] - S_ + .16, a[2] - v0[0] * S_, a[3] - v0[1] * S_, a[4] ?? 6, 3, 56]); if (!rund && e[1] < T - .02 && Math.hypot(...v1) > .8) l.push([e[0] + S_, e[0] + S_ + .3, e[2] + v1[0] * S_, e[3] + v1[1] * S_, e[4] ?? 6, 3, 3]); return l; };
  // Ein Fuss setzt erst auf, wenn das Bein ihn erreicht, und geht weg, bevor es zu lang würde
  const weg = (s, t, vz) => { const p = Z(t), a = (p.dreh || 0) * gr; return [Math.hypot(s[2] - p.x - p.hx - Math.cos(a) * .085 * vz, s[3] - p.z - p.hz + Math.sin(a) * .085 * vz), p.y - (s[9] || 0)]; };
  const passt = (l, vz) => voll(l).map(s => { s = s.slice(); if (Z(s[0]).y < .55 || Z(s[1]).y < .55) return s; const mi = (s[0] + s[1]) / 2; for (let t = s[0]; t < mi; t += .01) { const [d, y] = weg(s, t, vz); s[0] = t; if (d <= tab(VORNE, y)) break; } for (let t = s[1]; t > mi; t -= .01) { const [d, y] = weg(s, t, vz), q = Math.max(0, Math.min(1, ((s[6] ?? 2) - 30) / 26)); s[1] = t; if (d <= mm(tab(HINTEN30, y), tab(HINTEN56, y), q) + .02) break; } return s; }), F = { L: passt(f.L, 1), R: passt(f.R, -1) };
  // Beim Laufen nach vorne setzt der Fuss knapp vor dem Körper auf und stösst hinter ihm ab
  const lauft = (s, t) => { const a = Z(t - .02), b = Z(t + .02), p = Z(t), vx = b.x + b.hx - a.x - a.hx, vz = b.z + b.hz - a.z - a.hz, w = Math.hypot(vx, vz), d = (p.dreh || 0) * gr; return w / .04 < 2.2 || (vx * Math.sin(d) + vz * Math.cos(d)) / w < .85 ? null : ((s[2] - p.x - p.hx) * vx + (s[3] - p.z - p.hz) * vz) / w; };
  if (!rund) { for (const l of [F.L, F.R]) for (const s of l) { if (s[0] < 0 || s[1] - s[0] > .34) continue; for (let i = 0; i < 9 && s[1] - s[0] > .08; i++) { const q = lauft(s, s[0]); if (q === null || q <= .30) break; s[0] += .01; } }
    for (const [l, a] of [[F.L, F.R], [F.R, F.L]]) l.forEach((s, i) => { if (s[1] < 0 || s[1] > T || s[1] - s[0] > .34) return; const n = Math.min(...a.filter(q => q[0] > s[0]).map(q => q[0]), 1e9) - .03, e = l[i + 1] ? l[i + 1][0] - .24 : 1e9; for (let j = 0; j < 12; j++) { const q = lauft(s, s[1]); if (q === null || q <= -.36 || s[1] + .01 > n || s[1] + .01 > e) break; const [d, y] = weg(s, s[1] + .01, l === F.L ? 1 : -1); if (d > tab(HINTEN56, y)) break; s[1] += .01; } if ((s[6] ?? 2) < 40 && lauft(s, s[1]) < -.25) s[6] = 50; }); }
  const fuss = (l, t, vz) => { // Ort in der Welt, Winkel gegenüber dem Körper
    let i = l.findIndex(s => t < s[1]); if (i < 0) i = l.length - 1; const s = l[i], p = l[i - 1];
    if (t >= s[0] || !p) { const u = Math.max(0, Math.min(1, (t - s[0]) / Math.max(.01, s[1] - s[0]))); const a0 = s[5] ?? 2, a1 = s[6] ?? 2; return [s[2], s[3], eng((s[4] ?? 6) - vz * D(t)), a0 < 0 && a1 >= 0 && u < .45 ? mm(a0, 0, weich(Math.min(1, u / .2))) : mm(a0 < 0 && a1 >= 0 ? 0 : a0, a1, u > .45 ? weich((u - .45) / .55) : 0), s[9] ?? 0, 0]; }
    const u = (t - p[1]) / (s[0] - p[1]), w = u < .5 ? 2 * u * u * .9 + .1 * u : 1 - 2 * (1 - u) * (1 - u) * .9 - .1 * (1 - u), weit = Math.hypot(s[2] - p[2], s[3] - p[3]), h = (s[7] ?? Math.min(.36, .045 + .24 * weit)) * hoch, sp = (s[8] ?? Math.min(80, 18 + 62 * weit)), von = eng((p[4] ?? 6) - vz * D(p[1])), da = eng((s[4] ?? 6) - vz * D(s[0]) - von), ab = p[9] ?? 0, zu = s[9] ?? 0; // im Schwung dreht der Fuss mit dem Körper
    return [mm(p[2], s[2], w), mm(p[3], s[3], w), von + da * w, u < .35 ? mm(p[6] ?? 2, sp, weich(u / .35)) : mm(sp, s[5] ?? 2, weich((u - .35) / .65)), h * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, u * .96 + .04), 1 - .34 * Math.max(0, Math.min(1, (weit - .5) / .9)))), .85) + mm(ab, zu, weich(zu >= ab ? Math.min(1, u * 1.5) : Math.max(0, (u - .3) / .7))), 0];
  };
  const n = Math.round(T / dt), o = []; let vor = null; for (let i = 0; i <= n - (rund ? 1 : 0); i++) {
    const t = i * T / n, z = Z(t), a = (z.dreh || 0) * gr, L = fuss(F.L, t, 1), R = fuss(F.R, t, -1); // Orte in die Richtung der Figur drehen
    const lok = (q, alt) => { const dx = q[0] - z.x, dz = q[1] - z.z; return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a), alt ? q[2] + 360 * Math.round((alt[2] - q[2]) / 360) : q[2], q[3], q[4], q[5]]; }, l = lok(L, vor?.[0]), r = lok(R, vor?.[1]), by = ((z.b[0] || 0)) * gr, vorn = q => q[0] * Math.sin(by) + q[1] * Math.cos(by), d = Math.max(-1, Math.min(1, (vorn(r) - vorn(l)) / .8)) * arm; vor = [l, r];
    const schw = x => [x > 0 ? 10 + 44 * x : 10 + 58 * x, armab, beuge + 10 * x, x > 0 ? 18 : 6, 0, 0]; const aus = { ...z, fl: l, fr: r }; // Arme: 'auto' schwingt mit. Dazwischen wird weich gemischt.
    for (const [w, v] of [['al', d], ['ar', -d]]) { let i = 0; while (i < K.length - 1 && K[i + 1][0] <= t) i++; const A = K[i][1][w], B = K[Math.min(K.length - 1, i + 1)][1][w], u = K[i + 1] ? weich(Math.min(1, (t - K[i][0]) / (K[i + 1][0] - K[i][0]))) : 0, an = q => q === 'auto' ? schw(v) : q; aus[w] = A === 'auto' && B === 'auto' ? schw(v) : A === 'auto' || B === 'auto' ? { mix: [an(A), an(B), u] } : z[w]; } o.push([+t.toFixed(3), aus]);
  } return o;
}
// Bewegung am Ort auf einem laufenden Boden. v: Tempo [seitlich, vorwärts]. L/R: [Beginn, Dauer (Anteile vom Zyklus), x, z in der Mitte vom Bodenkontakt, auswärts, Ferse am Anfang, Ferse am Ende, Höhe, Ferse in der Luft]
export function kreis({ k, T, v, L, R, ...m }) {
  const f = l => [-2, -1, 0, 1, 2].flatMap(n => (Array.isArray(l[0]) ? l : [l]).map(([p, d, x, z, ...r]) => { const a = (n + p) * T, b = a + d * T, mi = (a + b) / 2; return [a, b, x + v[0] * mi, z + v[1] * mi, ...r]; })).sort((a, b) => a[0] - b[0]);
  const k2 = k.map(([t, o]) => [t, { ...o, x: v[0] * t + (o.x || 0), z: v[1] * t + (o.z || 0) }]); k2.push([T, { ...k2[0][1], x: v[0] * T + (k[0][1].x || 0), z: v[1] * T + (k[0][1].z || 0) }]); // ein Zyklus, der am Ende gleich aussieht wie am Anfang
  const S = gang({ k: k2, f: { L: f(L), R: f(R) }, T, dt: T / 16, ...m }); return S.slice(0, -1).map(([t, o]) => [t, { ...o, x: o.x - v[0] * t, z: o.z - v[1] * t }]);
}
// Mehrere Laufschritte hintereinander, mit eigenen Angaben für Kopf, Oberkörper und Arme. 'auto' lässt die Arme normal schwingen.
export function lauflang({ n = 4, k = [[0, {}]], ab = 0, ...l }) {
  const Z = lauf(l), T = l.T || .66, o = []; const v0 = {}; const S = k.map(([t, x]) => { Object.assign(v0, x); return [t, { ...v0 }]; }), K = schluessel(S);
  for (let i = 0; i < n; i++) for (const [t, z] of Z) { const tt = +(i * T + t).toFixed(4), w = zustand(K, tt, 1e9, false), q = { ...z }; let j = 0; while (j < S.length - 1 && S[j + 1][0] <= tt) j++; const a = S[j][1], b = S[Math.min(S.length - 1, j + 1)][1], u = S[j + 1] ? weich(Math.min(1, (tt - S[j][0]) / (S[j + 1][0] - S[j][0]))) : 0;
    for (const f of ['k', 'gl', 'gr', 'dreh', 'x', 'schulter']) if (a[f] !== undefined || b[f] !== undefined) q[f] = w[f]; for (const f of ['b', 'o']) if (a[f] || b[f]) q[f] = z[f].map((x, i) => x + w[f][i]); if (a.y !== undefined) q.y = z.y + w.y;
    for (const f of ['al', 'ar']) { const A = a[f], B = b[f]; if (A === undefined && B === undefined) continue; const an = x => x === undefined || x === 'auto' ? z[f] : x, fa = A === undefined || A === 'auto', fb = B === undefined || B === 'auto'; q[f] = fa && fb ? z[f] : fa || fb || w[f].mix ? { mix: [an(A), an(B), u] } : w[f]; } o.push([tt, q]); }
  return o;
}
export const B = (p, y = 0, r = 0) => [y, p, r];
// ---- Hände am Ball. Der Ball gibt vor, wo die Hände sind: Mitte vom Ball, Richtung der Spitze (ax) und wohin jede Handfläche zeigt (n)
// Fangen über dem Bauch: Daumen und Zeigefinger bilden ein Fenster. Fangen darunter: kleine Finger zusammen
export const FANG = (x, y, z, m = {}) => { const o = { kugel: [x, y + .02, z + .06], ax: m.ax || [0, 0, 1], e: 35, griff: 'ballhoch', ...(m.an ? { an: m.an } : {}) }; return { al: { ...o, n: [-.72, 0, .69] }, ar: { ...o, n: [.72, 0, .69] } }; };
export const TIEF = (x, y, z, m = {}) => { const o = { kugel: [x, y + .06, z + .05], ax: m.ax || [0, 0, 1], e: 30, griff: 'balltief', ...(m.an ? { an: m.an } : {}) }; return { al: { ...o, n: [-.55, .55, .63] }, ar: { ...o, n: [.55, .55, .63] } }; };
// Zwei Hände wie ein QB: rechts der Wurfgriff an der hinteren Hälfte, links stützt vorne. Ort und Richtungen gehen von der Brust aus
export const ZWEI = (kugel, m = {}) => ({ ar: { kugel, an: 'o', ax: m.ax || [.62, -.42, .66], n: m.nr || [.66, -.20, -.70], e: m.er ?? 42, griff: 'wurf' }, al: { mit: 'R', n: m.nl || [-.72, .30, -.42], e: m.el ?? 38, griff: 'halt' } });
export const BRUST = ZWEI([-.03, .02, .365], { er: 36, el: 30 });
export const OHR = ZWEI([-.09, .10, .36], { er: 40, el: 26 });
// Ein Medizinball zwischen beiden Händen
export const MED = (x, y, z, m = {}) => { const o = { kugel: [x, y, z], ax: m.ax || [0, .6, -.8], e: m.e ?? 40, griff: 'medball', ...(m.an ? { an: m.an } : {}) }; return { al: { ...o, n: m.nl || [-1, 0, 0] }, ar: { ...o, n: m.nr || [1, 0, 0] } }; };
// Gehen: ein Fuss ist immer am Boden, die Ferse setzt zuerst auf
export const gehen = ({ T = 1.04, v = 1.25, arm = .55, extra = {} } = {}) => kreis({ T, v: [0, v], arm, beuge: 24, armab: 7, k: [[0, { y: .902, al: 'auto', ar: 'auto', gl: .35, gr: .35, ...extra }], [T * .25, { y: .918 }], [T * .5, { y: .902 }], [T * .75, { y: .918 }]], L: [0, .60, .06, .05, 6, -20, 42, .09, 42], R: [.5, .60, -.06, .05, 6, -20, 42, .09, 42] });
