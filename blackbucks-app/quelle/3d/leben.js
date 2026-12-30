// Macht die Bewegungen lebendig: Körper und Arme schwingen weich nach, statt auf jeder Haltung stehen zu bleiben, und wer steht, atmet
const st = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
// Gewichte einer Feder: wie stark zählt, was vor so und so viel Sekunden war
const feder = (hz, z, vor, d = .024, bis = .36) => { const w = 2 * Math.PI * hz, wd = w * Math.sqrt(1 - z * z), l = []; let s = 0; for (let t = d / 2; t < bis; t += d) { const g = Math.exp(-z * w * t) * Math.sin(wd * t); l.push([t - vor, g]); s += g; } return l.map(([t, g]) => [t, g / s]); };
const F = { b: feder(6.5, .75, .034), o: feder(5, .68, .042), k: feder(4.6, .72, .056), schulter: feder(5, .7, .042), arm: feder(3.6, .60, .050) };
// lies(f, t): Wert der Angabe f zur Zeit t. armBereich(f, t): von wann bis wann die Arme frei schwingen, oder null
export function weich(o, t, lies, armBereich) {
  for (const f of ['b', 'o', 'k', 'schulter']) { const zahl = f === 'schulter'; let s = zahl ? 0 : [0, 0, 0, 0]; for (const [d, g] of F[f]) { const q = lies(f, t - d); if (zahl) s += q * g; else for (let i = 0; i < 4; i++) s[i] += (q[i] || 0) * g; } o[f] = s; }
  for (const f of ['al', 'ar']) { const B = armBereich(f, t); if (!B) continue; const [von, bis, a, e] = B, k = (a ? 1 : st(0, .16, t - von)) * (e ? 1 : st(0, .16, bis - t)); if (k <= 0) continue; const s = [0, 0, 0, 0, 0, 0]; for (const [d, g] of F.arm) { const q = B[4](Math.max(von, Math.min(bis, t - d))); for (let i = 0; i < 6; i++) s[i] += q[i] * g; } o[f] = o[f].map((x, i) => x + (s[i] - x) * k); }
}
// uhr läuft immer weiter, auch wenn die Bewegung gerade hält
export function atme(k, uhr, nr = 0) {
  if (!uhr) return; const u = uhr + nr * 1.7, an = st(0, .5, uhr), P = 2 * Math.PI, ein = Math.sin(P * u / 3.3), s = (T, v = 0) => Math.sin(P * u / T + v);
  k.schulter = (k.schulter || 0) + 1.7 * ein * an; k.o = [k.o[0] + .7 * s(5.7, 1) * an, k.o[1] - 1.1 * ein * an, k.o[2] + .4 * s(4.9) * an, k.o[3]]; k.k = [k.k[0] + 1.5 * s(6.3, 2) * an, k.k[1] + .8 * s(4.1) * an, k.k[2] + .5 * s(7.1) * an, k.k[3]];
  const steht = st(.70, .82, k.y) * (1 - st(0, .06, Math.max(k.fl[4] || 0, k.fr[4] || 0))) * an; if (steht > 0) { k.hx += .006 * s(4.7) * steht; k.hz += .004 * s(3.9, 1.3) * steht; k.y -= .004 * (1 + s(3.3, .4)) * steht; k.b = [k.b[0] + .5 * s(5.7, 1) * steht, k.b[1], k.b[2] + .5 * s(4.7) * steht, k.b[3]]; }
  for (const f of ['al', 'ar']) if (Array.isArray(k[f])) { const v = f === 'al' ? 0 : .7; k[f] = k[f].map((x, i) => x + (i === 0 ? 1.2 * s(4.3, v) : i === 1 ? .7 * ein : i === 2 ? 1.8 * s(3.7, v) : 0) * an); }
}
