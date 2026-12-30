// Das Bild einer Übung bei «Meine Position» und «Allein trainieren». Zwei Arten: das Feld mit nummerierten Pfeilen (teile/spielfeld.js), und die Technik mit einem Menschen in 3D.
// Die Menschen liegen neben der App im Ordner 3d/ (Quelle: quelle/3d/) und werden erst geladen, wenn man sie braucht. Geht 3D auf einem Gerät nicht, bleibt das ruhende Bild stehen.
// Hat eine Übung ein eigenes Video (teile/kursmedien.js), steht es überall dort, wo sonst der Mensch in 3D wäre.
import * as A from './spielfeld.js';
import { ic } from './zeichen.js';
const $ = (q, e) => e.querySelector(q), ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let modul = null, geht3d = true;
// Klappt das Laden nicht (kein Netz), versucht es das nächste Bild nochmals. Kann das Gerät kein 3D, bleibt es bei den ruhenden Bildern.
const holen = () => modul ||= import('./3d/film.js?v=' + DREID).then(async m => { try { await m.bereit(); } catch (e) { geht3d = false; throw e; } m.beiRueckkehr(() => { for (const b of lebend) if (b.fort && b.el.isConnected) { b.an = b.fort.an; b.fort = null; b.neu(); } }); return m; }).catch(e => { modul = null; throw e; });

// ---- Feld ----
const plan = new Map(); let ichVon = () => null;
// Welche Position ist farbig? f(Übung) gibt sie zurück. Nach einem Wechsel werden die Bilder neu gemacht.
export const farbig = f => { ichVon = f; plan.clear(); ruhend.clear(); };
const feldVon = x => { if (!plan.has(x.id)) { const P = A.plane(x.b, ichVon(x), x.af), N = A.nummern(P, x.af); plan.set(x.id, { P, N, Z: A.zahlen(P, N), vb: A.ausschnitt(P, N).join(' '), klein: A.ausschnitt(P).join(' ') }); } return plan.get(x.id); };
export const erster = x => Array.isArray(x.fi) ? x.fi[0][0] : x.fi;
// Kleines Bild für Listen
const ruhend = new Map();
export function klein(x) {
  if (!ruhend.has(x.id)) { ruhend.set(x.id, x.b ? `<svg viewBox="${feldVon(x).klein}" aria-hidden="true">${A.fest(feldVon(x).P, true)}${A.bild(feldVon(x).P, 0, true)}</svg>` : `<img src="3d/bilder/${erster(x)}.webp" width="320" height="240" alt="" loading="lazy" decoding="async">`); }
  return `<span class="mo-klein">${ruhend.get(x.id)}</span>`;
}
// Der Ablauf einer Übung, mit den gleichen Nummern wie im Bild
// X, Y und Z heissen in den Spielzügen Weak, Slot und Strong
const NAMEN = { X: 'Weak', Y: /*de*/'Slot', Z: 'Strong' };
const legende = P => { const l = Object.keys(NAMEN).map(n => [n, P.sp.find(p => p.a === 'o' && p.n === n)]).filter(z => z[1]); return l.length ? `<p class="mo-leg">${l.map(([n, p]) => `<span><i${A.bunt(p) ? ` style="background:${p.fa[0]};color:${p.fa[1]};border-color:${p.fa[0]}"` : ''}>${n}</i>${NAMEN[n]}</span>`).join('')}</p>` : ''; };
export const ablauf = (x, M) => x.af ? x.af.map(a => a[1]) : Array.isArray(x.fi) ? x.fi.map(f => f[1]) : x.ta ? x.s : (M.PHASEN[x.fi] || []).map(p => p[1]);

// ---- Alle laufenden Bilder teilen sich eine Uhr ----
const lebend = new Set(); let raf = 0, zuletzt = 0;
const dran = b => b.an;
const blick = 'IntersectionObserver' in window ? new IntersectionObserver(l => l.forEach(e => { for (const b of lebend) if (b.rahmen === e.target) b.sicht = e.isIntersecting; }), { rootMargin: '40px' }) : null;
function lauf(z) {
  raf = 0; const dt = Math.min(.05, (z - zuletzt) / 1000 || .016);
  if (z - zuletzt > 12) { zuletzt = z; for (const b of lebend) { if (!b.el.isConnected) { b.weg(); continue; } if (dran(b) && b.sicht) b.weiter(dt * b.tempo, dt); } }
  if ([...lebend].some(dran) && !document.hidden) raf = requestAnimationFrame(lauf);
}
const los = () => { if (!raf) { zuletzt = performance.now(); raf = requestAnimationFrame(lauf); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) los(); });
addEventListener('resize', () => { for (const b of lebend) if (b.film?.c && !b.an) b.film.male(0, true); }, { passive: true });
let gedreht = false; try { gedreht = localStorage.getItem('bb-gedreht') === '1'; } catch { /* ohne Speicher */ }

export class Bild {
  // melde(i): die Nummer im Ablauf, die gerade läuft (-1 = keine). schlicht: nur das Bild, ohne Buttons und Text. video: das eigene Video als HTML, es ersetzt den Menschen in 3D.
  constructor(el, x, M, { melde = () => {}, schlicht = false, art, video = null } = {}) {
    for (const b of lebend) if (b.el === el) b.weg();
    Object.assign(this, { el, x, M, melde, schlicht, an: !ruhig.matches, tempo: 1, sicht: true, t: 0, nr: 0, zeit: 0, aktiv: -2, video }); this.art = art || (x.b ? 'feld' : 'film'); this.folge = Array.isArray(x.fi) ? x.fi : null;
    const tech = video ? 'Video' : this.folge ? 'Technik' : `Technik: ${M.TECHNIK[x.fi] || ''}`.replace(/: $/, '');
    el.classList.add('mo-bild'); const lehre = !x.b && M.LEHRE[x.fi]; el.innerHTML = `${x.b && !schlicht ? `<div class="seg" role="group" aria-label="Welches Bild?"><button type="button" data-art="feld">Feld</button><button type="button" data-art="film">${esc(tech)}</button></div>` : ''}<div class="rahmen"></div>${video ? `<div class="mo-video" hidden>${video}</div>` : ''}${schlicht ? '' : `${lehre && !video ? '<p class="mo-takt" aria-hidden="true"></p>' : ''}<div class="steuer"><div class="nrn" role="group" aria-label="Zu einem Schritt springen"></div><div class="regler"><button type="button" data-langsam aria-pressed="false" aria-label="Zeitlupe">${ic('langsam', 24)}</button><button type="button" data-halt></button></div></div>${lehre ? `<p class="mo-musk"><i></i><span>Muskeln: ${esc(lehre)}</span></p>` : ''}<p class="mo-jetzt"></p>${x.b ? legende(feldVon(x).P) : ''}<p class="mo-hilfe" hidden>${ic('drehen', 19, 2.25)}<span>Wisch über das Bild: So drehst du die Person.</span></p>`}`;
    this.rahmen = $('.rahmen', el); lebend.add(this); blick?.observe(this.rahmen); el.onclick = e => this.klick(e); this.ziehen(); this.neu(); los();
  }
  weg() { lebend.delete(this); blick?.unobserve(this.rahmen); this.film?.ende(); this.film = null; this.zu = true; }
  // ---- Aufbauen: Feld oder Film
  neu() {
    const { x, rahmen: r } = this, feld = this.art === 'feld'; this.t = 0; this.aktiv = -2; this.film?.ende(); this.film = null; this.dyn = null;
    this.el.querySelectorAll('[data-art]').forEach(b => b.setAttribute('aria-pressed', b.dataset.art === this.art)); r.className = feld ? 'rahmen' : 'rahmen film'; this.el.classList.remove('ohne3d'); const eigen = !feld && !!this.video; r.hidden = eigen; const v = $('.mo-video', this.el), st = $('.steuer', this.el); if (v) v.hidden = !eigen; if (st) st.hidden = eigen; if (!eigen) v?.querySelector('video')?.pause(); r.setAttribute('role', 'img');
    if (feld) {
      r.removeAttribute('tabindex'); r.setAttribute('aria-label', `Bild vom Feld: ${x.n}. ${x.af.map((a, i) => `${i + 1}. ${a[1]}`).join('. ')}`); const F = this.F = feldVon(x); r.innerHTML = `<svg viewBox="${F.vb}"><g>${A.fest(F.P, false)}</g><g></g></svg>`; this.dyn = r.firstChild.lastChild; if (!this.an) this.t = 0; this.maleFeld();
    } else if (eigen) { r.innerHTML = ''; r.removeAttribute('tabindex'); } else {
      r.innerHTML = ''; r.tabIndex = 0; r.setAttribute('aria-label', `Bewegtes Bild: ${x.n}. Mit den Pfeiltasten links und rechts drehst du die Person.`); this.zeigFilm();
    }
    const g = $('.mo-leg', this.el); if (g) g.hidden = !feld; this.punkteNeu(); this.knoepfe(); if (feld) this.melden();
  }
  name() { return this.folge ? this.folge[this.nr][0] : this.x.fi; }
  async zeigFilm() {
    const n = this.name(), r = this.rahmen; this.zeit = 0; r.querySelector('img')?.remove(); const still = new Image(); still.src = `3d/bilder/${n}.webp`; still.alt = ''; still.className = 'still'; if (this.film) this.film.platz.querySelector('canvas').style.opacity = 0; r.prepend(still);
    const P = this.punkte(); this.steh = P.find(p => p.t > .2)?.t ?? .3; if (!geht3d) return this.ohne();
    try {
      const m = await holen(); if (this.zu || this.art !== 'film' || this.name() !== n) return; this.film ||= new m.Film(r, { beiVerlust: () => { const an = this.an; this.ohne(); this.fort = { an }; } });
      if (!await this.film.zeig(n) || this.zu) return; if (!this.an) this.film.t = this.steh; this.film.male(0, !this.an); still.remove(); this.hilfe(true); this.takt(); this.melden(); los();
    } catch (e) { if (!this.zu) { console.info('Ohne 3D:', e?.message); const an = this.an; this.ohne(); if (e?.fort) this.fort = { an }; } }
  }
  ohne() { this.film?.ende(); this.film = null; if (!this.schlicht && !$('img', this.rahmen)) { const s = new Image(); s.src = `3d/bilder/${this.name()}.webp`; s.alt = ''; s.className = 'still'; this.rahmen.prepend(s); } this.hilfe(false); this.an = false; this.el.classList.add('ohne3d'); this.aktivSetzen(-1); }
  hilfe(ja) { const h = $('.mo-hilfe', this.el); if (h) h.hidden = !ja || gedreht || this.art !== 'film' || !!this.video; }
  // ---- Die Schritte, zu denen man springen kann
  punkte() {
    const { x, M } = this; if (this.art === 'feld') return this.F.N.map((n, i) => ({ text: n.text, t: n.teile.length || i ? n.von : 0, da: n.teile.length > 0 }));
    if (this.folge) return this.folge.map(f => ({ text: f[1], da: true })); if (x.ta && !x.b) return x.s.map((s, i) => ({ text: s, t: x.ta[i], da: x.ta[i] != null })); return (M.PHASEN[x.fi] || []).map(([t, text]) => ({ text, t, da: true }));
  }
  punkteNeu() {
    this.P = this.punkte(); const n = $('.nrn', this.el); if (!n) return; const abc = this.art === 'film' && this.x.b;
    n.innerHTML = this.P.map((p, i) => p.da ? `<button type="button" data-nr="${i}" aria-label="${esc(`${abc ? '' : `Schritt ${i + 1}: `}${p.text}`)}">${abc ? 'ABCDEFGH'[i] : i + 1}</button>` : '').join('');
  }
  jetztNr() {
    const P = this.P; if (this.art === 'feld') { let k = -1, v = -1; this.F.N.forEach((n, i) => { if (n.teile.length && n.von <= this.t + .02 && n.von >= v) { k = i; v = n.von; } }); return k; }
    if (this.video) return -1; if (this.folge) return this.nr; if (!this.film?.c) return -1; const t = this.film.zeit(), l = P.map((p, i) => [p.t, i]).filter(([z, i]) => P[i].da).sort((a, b) => a[0] - b[0]); if (!l.length) return -1; if (this.film.c.rund && this.film.T < 1.25 && this.an) return -1; // zu schnell zum Mitlesen
    for (let i = 0; i < l.length; i++) { const naechst = l[i + 1]?.[0] ?? 99, halt = Math.min(.45, (naechst - l[i][0]) * .45); if (t <= l[i][0] + halt) return l[i][1]; } return l.at(-1)[1];
  }
  melden() { this.aktivSetzen(this.jetztNr()); }
  aktivSetzen(i) {
    if (i === this.aktiv) return; this.aktiv = i; if (this.schlicht) return; const abc = this.art === 'film' && this.x.b;
    this.el.querySelectorAll('[data-nr]').forEach(b => b.toggleAttribute('data-an', +b.dataset.nr === i)); const j = $('.mo-jetzt', this.el), p = this.P?.[i];
    j.innerHTML = p ? `<b>${abc ? 'ABCDEFGH'[i] : i + 1}</b><span>${esc(p.text)}</span>` : this.art === 'film' && !this.video && !this.folge && this.P?.some(q => q.da) && this.film ? `<span>Tippe auf ${abc ? 'einen Buchstaben' : 'eine Zahl'}: Dann steht das Bild still.</span>` : ''; if (!abc) this.melde(i); else this.melde(-1);
  }
  // ---- Laufen
  weiter(dt, echt) {
    if (this.art === 'feld') { this.t += dt * (this.x.b.takt || 1); if (this.t > this.F.P.ende + 1.3) this.t = 0; this.maleFeld(); this.melden(); return; }
    if (this.video || !this.film?.c) return; this.film.weiter(dt); this.zeit += dt; if (this.folge && this.zeit > this.folge[this.nr][2]) { this.nr = (this.nr + 1) % this.folge.length; this.zeigFilm(); this.melden(); return; } this.film.male(echt); this.takt(); this.melden();
  }
  // «Runter, 3 Sekunden» gross unter dem Bild. Die Wörter stehen in den Übungen (M.TAKT), in der Sprache der Seite.
  takt() { const e = $('.mo-takt', this.el); if (!e) return; const [w, s] = this.film?.c ? this.film.wort() : ['', 0], n = this.M.TAKT[w] || '', t = !this.film?.c ? '' : this.film.L && !this.an ? 'Angehalten' : w === null ? 'Kurz halten' : s >= 3 ? `${n}, ${s} Sekunden` : n; if (e.textContent !== t) e.textContent = t; }
  maleFeld() { const { P, Z } = this.F; this.dyn.innerHTML = A.bild(P, Math.min(this.t, P.ende + .8), false, this.schlicht ? '' : Z(this.jetztNr())); }
  springe(i) {
    const p = this.P[i]; if (!p || this.art === 'film' && this.video) return; if (this.art === 'feld') { this.t = p.t + .001; this.maleFeld(); this.an = !ruhig.matches; } else if (this.folge) { this.nr = i; this.an = this.an || !ruhig.matches; this.zeigFilm(); } else if (p.da && this.film?.c) { this.film.t = p.t; this.film.male(0, true); this.an = false; }
    this.aktiv = -2; if (this.art === 'film' && !this.folge) this.aktivSetzen(i); else this.melden(); this.knoepfe(); los();
  }
  // Vom Ablauf unten auf der Seite: zuerst zum richtigen Bild wechseln
  zeigSchritt(i) { if (this.x.b && this.art !== 'feld') { this.art = 'feld'; this.neu(); } this.springe(i); }
  knoepfe() { const h = $('[data-halt]', this.el); if (!h) return; h.innerHTML = ic(this.an ? 'pause' : 'play', 22); h.setAttribute('aria-label', this.an ? 'Anhalten' : 'Abspielen'); $('[data-langsam]', this.el).setAttribute('aria-pressed', this.tempo < 1); if (this.art === 'film') this.takt(); }
  klick(e) {
    const b = e.target.closest('button'); if (!b || !this.el.contains(b)) return; const d = b.dataset; e.preventDefault();
    if (d.art) { if (d.art !== this.art) { this.art = d.art; this.an = !ruhig.matches; this.neu(); } } else if (d.nr) this.springe(+d.nr); else if ('halt' in d) { this.an = !this.an; this.aktiv = -2; this.melden(); } else if ('langsam' in d) { this.tempo = this.tempo < 1 ? 1 : .3; if (!this.an) this.an = true; } else return; this.knoepfe(); los();
  }
  // ---- Mit dem Finger drehen
  ziehen() {
    const r = this.rahmen; let x0 = null, y0 = 0; const um = (dx, dy = 0) => { if (!this.film?.c) return; this.film.dreh -= dx; this.film.kipp += dy; this.film.male(0, !this.an); if (!gedreht) { gedreht = true; try { localStorage.setItem('bb-gedreht', '1'); } catch { /* egal */ } setTimeout(() => this.hilfe(true), 700); } };
    r.addEventListener('pointerdown', e => { if (this.art !== 'film' || e.button) return; x0 = e.clientX; y0 = e.clientY; }); r.addEventListener('pointermove', e => { if (x0 == null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 3 && !r.hasPointerCapture(e.pointerId)) r.setPointerCapture(e.pointerId); um(dx * .55, e.pointerType === 'mouse' ? (e.clientY - y0) * .25 : 0); x0 = e.clientX; y0 = e.clientY; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) r.addEventListener(n, () => { x0 = null; }); r.addEventListener('keydown', e => { if (this.art !== 'film' || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation(); um(e.key === 'ArrowRight' ? 15 : -15); });
  }
}
