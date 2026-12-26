// Baut aus zutaten.txt, vorlagen.txt und rezepte/*.txt die Datei ../daten.js und prüft dabei jedes Rezept.
// Aufruf: node bau.mjs          baut und zeigt nur Fehler
//         node bau.mjs alles    zeigt auch alle Hinweise
//         node bau.mjs zeig <Teil vom Namen>   druckt Rezepte fertig ausgeschrieben
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const hier = dirname(fileURLToPath(import.meta.url)), lies = f => readFileSync(join(hier, f), 'utf8');
const [, , modus = '', such = ''] = process.argv;
const fehler = [], hinweise = [];

// ---------- Zutaten
const I = [], nach = new Map();
const monate = s => { if (!s) return 4095; let m = 0; for (const t of s.split('+')) { let [a, b] = t.split('-').map(Number); b = b || a; for (let i = a; ; i = i % 12 + 1) { m |= 1 << (i - 1); if (i === b) break; } } return m; };
for (const l of lies('zutaten.txt').split('\n')) {
  if (!l.trim() || l.startsWith('//')) continue;
  const [n, al, abt, u, pk, mk, sa, ge] = l.split('|'), [pl, sg] = n.split('/'), z = { pl, sg: sg || pl, al: al.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), d: +abt, u, packs: [], offen: 0, ab: 0, diet: mk.trim()[0], gr: mk.trim().split(' ').slice(1), mo: monate(sa), saison: !!sa, g: 0, st: '' };
  if (!['v', 'o', 'm', 'f'].includes(z.diet)) fehler.push('Zutat ohne Merkmal: ' + l);
  for (const p of (pk || '').split(',').map(x => x.trim()).filter(Boolean)) {
    if (p.startsWith('offen')) { z.offen = +p.split(' ')[1]; z.netz = p.includes('*'); continue; }
    if (p.startsWith('ab ')) { z.ab = +p.slice(3); continue; }
    const m = p.match(/^(~?)([\d.]+)(\*?) ([\d.]+)(?:=(.*))?$/);
    if (!m) { fehler.push('Packung unlesbar: ' + l); continue; }
    z.packs.push({ q: +m[2], chf: +m[4], ca: m[1] ? 1 : 0, t: m[5] || '', netz: !!m[3] });
  }
  if (ge) { const m = ge.trim().match(/^(\d+)(?: (\S+?)(?:\/(\S+))?)?$/); if (m) { z.g = +m[1]; z.st = m[2] ? m[2] + '/' + (m[3] || m[2]) : ''; } }
  z.i = I.length; I.push(z);
  for (const x of [pl, sg || pl, ...al.split(',')]) if (x.trim()) { const k = x.trim().toLowerCase(); if (nach.has(k) && nach.get(k) !== z) fehler.push('Zutat doppelt: ' + x); nach.set(k, z); }
}
const zutat = n => nach.get(n.trim().toLowerCase());
// Nährwerte: ew = g Eiweiss, kcal = Energie, beides pro Einheit der Zutat (g, ml, Stück, Scheibe ...)
for (const l of lies('naehrwerte.txt').split('\n')) {
  if (!l.trim() || l.startsWith('//')) continue;
  const [n, w, e, t] = l.split('|'), z = zutat(n); if (!z) { fehler.push('Nährwert für unbekannte Zutat: ' + n); continue; } if (z.ew != null) fehler.push('Nährwert doppelt: ' + n);
  const lose = z.u === 'g' || z.u === 'ml', teil = t ? +t : 1; if (!lose && !(+t > 0) || !(+w >= 0) || +w > 50 || !(+e >= +w * 3.4)) { fehler.push('Nährwert unlesbar: ' + l); continue; } z.ew = +w / 100 * teil; z.kcal = +e / 100 * teil;
}

// ---------- Kurzformen und Vorlagen für Schritte
const kurz = new Map(), vorlage = new Map();
{ let cur = null; for (const l of lies('vorlagen.txt').split('\n')) {
  if (!l.trim() || l.startsWith('//')) continue;
  if (!cur && l.startsWith('<')) { const i = l.indexOf('> '); kurz.set(l.slice(1, i), l.slice(i + 2)); continue; }
  if (l.startsWith('@')) { cur = []; vorlage.set(l.slice(1).trim(), cur); continue; }
  cur.push(l.trim());
} }
const aus = (t, wo) => t.replace(/<([a-zäöü]+)(\d+)?(?: ([^>]+))?>/g, (g, k, z, p) => {
  const x = kurz.get(k); if (x == null) { fehler.push(wo + ': Kurzform unbekannt ' + g); return g; }
  if (p === 'Orzo') return x.replace('die $', 'den Orzo').replace(/\bsie\b/g, 'ihn');
  return x.replace(/#-20/g, z - 20).replace(/#/g, z || '').replace(/\$/g, p || '');
});

// ---------- Rezepte
const R = [], ids = new Map(), namen = new Map();
const slug = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[éèê]/g, 'e').replace(/[àâ]/g, 'a').replace(/[ç]/g, 'c').replace(/œ/g, 'oe').replace(/[ñ]/g, 'n').replace(/î/g, 'i').replace(/[ûù]/g, 'u').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const KAESE = 'käse', TIER = { v: 0, o: 1, f: 2, m: 3 };
for (const f of readdirSync(join(hier, 'rezepte')).filter(x => x.endsWith('.txt')).sort()) {
  let kat = '', std = [], rest = false; const L = lies('rezepte/' + f).split('\n').map(x => x.trimEnd());
  for (let i = 0; i < L.length; i++) {
    const l = L[i]; if (!l.trim() || l.startsWith('//')) continue;
    if (l.startsWith('# ')) { const [k, t = '', o = ''] = l.slice(2).split('|').map(x => x.trim()); kat = k; std = t.split(' ').filter(Boolean); rest = o === 'rest'; continue; }
    const wo = f + ':' + (i + 1), kopf = l.split('|').map(x => x.trim());
    if (kopf.length !== 4) { fehler.push(wo + ': Kopf hat ' + kopf.length + ' statt 4 Teile: ' + l.slice(0, 70)); continue; }
    const s = L[++i]; if (s == null || !s.trim()) { fehler.push(wo + ': keine Schritte'); continue; }
    const [n, zeit, tg, zs] = kopf, r = { n, kat, wo, tags: new Set(std), rest, batch: 0, was: '', wart: 0, wartText: '', mo: 0, url: '' };
    const zm = zeit.match(/^(\d+)(?:\+(\d+) ?(.*))?$/); if (!zm) { fehler.push(wo + ': Zeit unlesbar ' + zeit); continue; }
    r.min = +zm[1]; r.wart = +(zm[2] || 0); r.wartText = zm[3] || '';
    for (const t of tg.split(/ (?=(?:[^"]*"[^"]*")*[^"]*$)/).filter(Boolean)) {
      if (/^b\d+/.test(t)) { const m = t.match(/^b(\d+)(?:=(.+))?$/); r.batch = +m[1]; r.was = (m[2] || 'Portionen').replace(/_/g, ' '); }
      else if (t.startsWith('@')) r.mo = monate(t.slice(1));
      else if (t === 'rest') r.rest = true; else if (t === '!rest') r.rest = false;
      else if (t.startsWith('id=')) r.id = t.slice(3); else if (t.startsWith('url=')) r.url = t.slice(4);
      else if (t.startsWith('kurz=')) r.kurz = t.slice(5).replace(/_/g, ' ');
      else if (t.startsWith('!')) r.tags.delete(t.slice(1)); else r.tags.add(t);
    }
    r.ing = zs.split(',').map(x => x.trim()).filter(Boolean).map(x => {
      const m = x.match(/^(.*?)(?: (\d*\.?\d+))?$/), z = zutat(m[1]); if (!z) { fehler.push(wo + ' ' + n + ': Zutat unbekannt «' + m[1] + '»'); return null; }
      if (z.d < 9 && m[2] == null) fehler.push(wo + ' ' + n + ': Menge fehlt bei ' + m[1]);
      return { z, q: m[2] == null ? 0 : +m[2] };
    }).filter(Boolean);
    const doppel = r.ing.map(x => x.z.i); if (new Set(doppel).size < doppel.length) fehler.push(wo + ' ' + n + ': Zutat zweimal');
    if (s.startsWith('=')) {
      const [v, ...sl] = s.slice(1).split(';').map(x => x.trim()), V = vorlage.get(v); if (!V) { fehler.push(wo + ': Vorlage unbekannt ' + v); continue; }
      const S = {}; for (const x of sl) { const j = x.indexOf(':'); if (j < 1) { fehler.push(wo + ': Feld unlesbar ' + x.slice(0, 40)); continue; } S[x.slice(0, j).trim()] = x.slice(j + 1).trim(); }
      const gebraucht = new Set();
      r.steps = V.map(t => t.replace(/\{([a-z0-9]+)(?:=([^}]*))?\}/g, (_, k, d) => { gebraucht.add(k); return S[k] != null ? S[k] : d != null ? d : ''; })).map(t => t.replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim()).filter(t => t && t !== '.');
      for (const k in S) if (!gebraucht.has(k)) fehler.push(wo + ' ' + n + ': Feld «' + k + '» gibt es in der Vorlage ' + v + ' nicht');
    } else r.steps = s.split(';').map(x => x.trim()).filter(Boolean);
    // «0,5 TL» wird zu «½ TL», gleich wie bei den umgerechneten Mengen
    r.steps = r.steps.map(t => aus(t, wo + ' ' + n)).map(t => t.replace(/(\d+),(25|5|75) (TL|EL|dl)\b/g, (_, a, b, u) => (a === '0' ? '' : a) + { 25: '¼', 5: '½', 75: '¾' }[b] + ' ' + u));
    r.id = r.id || slug(n);
    if (ids.has(r.id)) fehler.push(wo + ': Rezept doppelt «' + n + '» (auch ' + ids.get(r.id) + ')'); ids.set(r.id, wo);
    R.push(r);
  }
}

// ---------- Ableiten und Prüfen
const stamm = w => w.length > 4 ? w.replace(/(en|n|e|s)$/, '') : w;
const FRUCHT = z => z.gr.includes('frucht'), KRAUT = z => z.gr.includes('kraut');
const SAMMEL = [[/gemüse/i, z => z.d === 0 && !FRUCHT(z) && !KRAUT(z) || /wokgem|erbsen|spinat|bohnen/i.test(z.pl)], [/kräuter/i, KRAUT], [/käse/i, z => z.gr.includes(KAESE)], [/pilze/i, z => z.gr.includes('pilz')], [/teigwaren|pasta/i, z => /spaghetti|penne|fusilli|hörnli|nudeln|orzo|lasagne/i.test(z.pl)], [/nudeln/i, z => /nudeln/i.test(z.pl)], [/fleisch/i, z => z.diet === 'm'], [/poulet/i, z => z.gr.includes('poulet')], [/fisch|filet/i, z => z.diet === 'f'], [/frücht|obst/i, FRUCHT], [/beeren/i, z => /beeren/i.test(z.pl)], [/nüsse/i, z => z.gr.includes('nuss')], [/salat/i, z => /salat|lattich|rucola|cicorino/i.test(z.pl)], [/linsen/i, z => /linsen/i.test(z.pl)], [/bohnen/i, z => /bohnen/i.test(z.pl)], [/wurst|würste/i, z => /cervelat|wienerli|wurst|würste|merguez|chorizo|saucisson/i.test(z.pl)], [/tomaten/i, z => z.gr.includes('tomate')], [/zwiebel/i, z => z.gr.includes('zwiebel')], [/schokolade/i, z => /schokolade/i.test(z.pl)], [/teig/i, z => /teig/i.test(z.pl)], [/brötli/i, z => /brötli|bürli/i.test(z.pl)], [/brot/i, z => /brot|baguette|zopf/i.test(z.pl)], [/hack/i, z => /hack/i.test(z.pl)], [/kohl|kabis/i, z => /kohl|kabis|wirz/i.test(z.pl)], [/kartoffel/i, z => /kartoffel/i.test(z.pl)], [/reis/i, z => /reis/i.test(z.pl) && !/nudel/i.test(z.pl)], [/spargel/i, z => /spargel/i.test(z.pl)], [/crevetten/i, z => /crevetten/i.test(z.pl)], [/kerne/i, z => /kerne/i.test(z.pl)], [/rösti/i, z => /rösti/i.test(z.pl)], [/pelati/i, z => /pelati/i.test(z.pl)]];
const EXTRA = { 'muskatnuss': /muskat/i, 'baumnüsse': /baumn[uü]ss|nüsse/i, 'cherrytomaten': /tomate/i, 'knoblauchzehen': /knoblauch/i, 'saurer halbrahm': /halbrahm|sauerrahm/i, 'joghurt nature': /joghurt/i, 'sojajoghurt nature': /joghurt/i, 'blätterteig rechteckig': /blätterteig|teig/i, 'tofu': /tofu/i, 'quark': /quark/i, 'eier': /\bei\b|\beier|eigelb|eiweiss|eimasse|eimischung/i, 'wienerli': /wienerli|würstli/i, 'mini-mozzarella': /mozzarella/i, 'thon (dose)': /thon/i, 'weisswein': /wein/i, 'rotwein': /wein/i, 'chilis': /chili|peperoncin/i, 'magerquark': /quark/i, 'sojadrink': /drink/i, 'gekochtes sauerkraut': /sauerkraut/i, 'gekochtes rotkraut': /rotkraut/i, 'vanilleglace': /glace/i, 'maizena': /maizena/i, 'baguette': /baguette|brot/i, 'chicorée': /chicor/i, 'bürli': /bürli|brötli/i, 'getrocknete tomaten': /getrocknete[n]? tomaten|tomaten/i, 'geräucherte forellenfilets': /forelle/i, 'rohe crevetten (tiefgekühlt)': /crevetten/i, 'artischockenherzen': /artischock/i, 'stangensellerie': /sellerie/i, 'knollensellerie': /sellerie/i, 'lachsfilet': /lachs/i, 'rauchlachs': /lachs/i, 'forellenfilets': /forelle/i, 'eglifilets': /egli/i, 'kabeljaufilets (tiefgekühlt)': /kabeljau|fisch/i, 'käsescheiben': /käse/i, 'bergkäse': /käse/i, 'reibkäse': /käse/i, 'raclettekäse': /käse/i, 'ziegenfrischkäse': /ziegen|käse/i, 'frischkäse': /frischkäse/i, 'fonduemischung': /fondue|käse/i, 'pouletgeschnetzeltes': /poulet/i, 'pouletbrust': /poulet/i, 'hackfleisch': /hackfleisch|fleisch/i, 'veganes hack': /hack/i, 'rindsteak': /steak|fleisch/i, 'rindssteak': /steak|fleisch/i, 'miesmuscheln': /muschel/i, 'flammkuchenböden': /flammkuchenb|boden/i, 'pastetli': /pastetli/i, 'toastbrot': /toast|brot/i, 'pouletflügeli': /flügeli/i, 'bratspeck': /speck/i, 'schweinsplätzli': /plätzli|schnitzel|fleisch/i, 'kalbsplätzli': /plätzli|schnitzel|fleisch/i, 'rindsplätzli': /plätzli|fleisch/i, 'schweinskoteletts': /kotelett|fleisch/i, 'rindsvoressen': /voressen|fleisch/i, 'schweinsvoressen': /voressen|fleisch/i, 'schweinsfilet': /filet|fleisch/i, 'bratwürste': /wurst|würste|brät/i, 'saucisson': /wurst|saucisson/i };
const wort = z => { const p = z.pl.toLowerCase(); if (EXTRA[p]) return EXTRA[p]; const w = [p.replace(/ \(.*\)/, ''), z.sg.toLowerCase().replace(/ \(.*\)/, ''), ...z.al].join(' ').split(/[ -]+/).filter(x => !/^(rote|grüne|weisse|schwarze|gekochte|gekochtes|gemischte|frischer|frische|gemahlene|dunkle|italienische|garam|sambal|ganzes|veganes|fixfertige|rohe|rechteckig|rund|nature)$/.test(x)); return new RegExp(w.map(x => stamm(x).replace(/[.*+?^${}()|[\]\\]/g, '')).join('|') || p, 'i'); };
const nenn = (z, txt) => wort(z).test(txt) || SAMMEL.some(([re, f]) => re.test(txt) && f(z)) || /alle zutaten|restlichen zutaten|alles in/i.test(txt);
const eigen = (r, w) => new RegExp(stamm(w), 'i').test(r.n);
const OHNE = /[^.!?;]*(dazu pass|dazu ein|statt |geht auch|schmeckt auch|auch fein|auch mit|hast du|wenn du magst|wer mag|nach lust|oder nimm|übrig|vegan wird|ohne rohe|braucht es kein|getrocknete[nr]? Hülsenfrücht)[^.!?]*[.!?]/gi;
const GEW = ['Salz', 'Pfeffer', 'Wasser'];
for (const r of R) {
  const wo = r.wo + ' ' + r.n, txt = r.steps.join(' '), n = r.batch || 1, je = r.ing.map(x => ({ z: x.z, q: x.q / (r.batch && r.was === 'Portionen' ? r.batch : 1) }));
  const klein = ['Zmorge', 'Zvieri'].includes(r.kat), haupt = !klein && !['Dessert', 'Apéro'].includes(r.kat);
  // Ernährung
  r.diet = r.ing.some(x => x.z.diet === 'm') ? 'm' : r.ing.some(x => x.z.diet === 'f') ? 'f' : r.ing.some(x => x.z.diet === 'o') ? 'o' : 'v';
  if (r.tags.has('vegan') && r.diet !== 'v') fehler.push(wo + ': soll vegan sein, enthält aber ' + r.ing.filter(x => x.z.diet !== 'v').map(x => x.z.pl).join(', '));
  if (/vegan/i.test(r.n) && r.diet !== 'v') fehler.push(wo + ': heisst vegan, ist es aber nicht');
  // Saison: nur Zutaten mit eigener Saison und spürbarer Menge zählen
  let mo = 4095; for (const { z, q } of je) if (z.saison) { const gr = z.u === 'Stk' ? q * (z.g || 100) : q; if (gr >= (haupt ? 45 : 20) || FRUCHT(z) && gr >= 25 || z.pl === 'Bärlauch' || eigen(r, z.pl.split(' ').pop().toLowerCase())) mo &= z.mo; }
  if (r.mo) mo = r.mo; if (!mo) fehler.push(wo + ': keine gemeinsame Saison (' + je.filter(x => x.z.saison).map(x => x.z.pl).join(', ') + ')'); r.mo = mo;
  // Merkmale aus Zutaten und Namen
  const g = f => je.filter(x => f(x.z)).reduce((a, x) => a + (x.z.u === 'Stk' ? x.q * (x.z.g || 50) : x.z.u === 'g' || x.z.u === 'ml' ? x.q : 0), 0), T = r.tags, N = r.n.toLowerCase();
  if (haupt || r.kat === 'Apéro') {
    if (g(z => z.gr.includes(KAESE)) >= 18) T.add('käse'); if (je.some(x => /^Eier$/.test(x.z.pl) && x.q >= .9)) T.add('ei');
    if (g(z => z.gr.includes('poulet')) >= 40 || je.some(x => /pouletschenkel|flügeli|ganzes/i.test(x.z.pl))) T.add('poulet'); if (r.diet === 'm') T.add('fleisch'); if (je.some(x => x.z.diet === 'f' && !/worcester|sardellen/i.test(x.z.pl))) T.add('fisch');
    if (g(z => z.gr.includes('tomate')) >= 60) T.add('tomate'); if (g(z => (z.d === 0 && !FRUCHT(z) && !KRAUT(z) && !/kartoffeln/i.test(z.pl)) || /wokgem|spinat|erbsen|bohnen \(tief/i.test(z.pl)) >= 90) T.add('gemüse');
    if (g(z => /kartoffeln|rösti|gnocchi/i.test(z.pl)) >= 100) T.add('kartoffel'); if (g(z => /reis$/i.test(z.pl)) >= 35) T.add('reis'); if (g(z => /spaghetti|penne|fusilli|hörnli|^nudeln|lasagne|orzo|ravioli/i.test(z.pl)) >= 40) T.add('pasta');
    if (je.some(x => /^(brot|toastbrot|baguette|bürli|burgerb|hotdog|fladen|naan|zopf)/i.test(x.z.pl) && x.q >= .9)) T.add('brot'); if (g(z => /rahm|crème fr|mascarpone|kokosmilch/i.test(z.pl)) >= 30) T.add('cremig');
    if (je.some(x => /kichererbsen|kidney|linsen|weisse bohnen|schwarze bohnen|baked/i.test(x.z.pl) && x.q >= 40)) T.add('hülsen');
    if (/curry|dal\b|masala|tikka|korma/i.test(N)) T.add('curry'); if (/suppe|eintopf|minestrone|gazpacho|ramen|borschtsch|chowder/i.test(N)) T.add('suppe'); if (/salat|bowl/i.test(N)) T.add('salat');
    if (/pizza/i.test(N)) T.add('pizza'); if (/burger/i.test(N)) T.add('burger'); if (/gratin|auflauf|wähe|quiche|ofen|blech|lasagne|überback/i.test(N)) T.add('ofen'); if (/suppe|eintopf/i.test(N) && T.has('salat')) T.delete('salat');
    if (/griech|gyros|tzatziki|moussaka|souvlaki|saganaki|spanakopita/i.test(N) || (g(z => /^feta$/i.test(z.pl)) >= 30 && !T.has('mex') && !T.has('ital'))) T.add('griech');
    if (T.has('salat')) { T.add('frisch'); if (!T.has('warm!')) T.delete('warm'); } T.delete('warm!');
  }
  r.kurz = r.rest ? r.kurz || r.n.replace(/ (mit|und|auf|in|an|nach|aus|vom|à la) .*$/i, '').replace(/ \(.*\)/, '') : '';
  // Prüfen: jede Zutat kommt in der Anleitung vor
  for (const { z, q } of r.ing) if (!nenn(z, txt)) fehler.push(wo + ': «' + z.pl + '» steht in den Zutaten, aber nicht in der Anleitung');
  // Prüfen: die Anleitung braucht nichts, was in den Zutaten fehlt
  const kern = txt.replace(OHNE, ' '), da = r.ing.map(x => x.z);
  for (const z of I) { if (da.includes(z) || z.pl === 'Pelati (Dose)' && da.some(x => x.gr.includes('tomate'))) continue; const p = z.pl.toLowerCase().replace(/ \(.*\)/, ''), w = p.split(' ').pop();
    if (/^(rund|rechteckig|nature|öl|kräuter|salat|hack|tomaten|nüsse|pilze|teig)$/.test(w)) { if (w !== 'öl') continue; }
    const re = new RegExp('(^|[^a-zäöüß-])' + (w.length > 4 && w !== 'randen' ? stamm(w) : w).replace(/[.*+?^${}()|[\]\\]/g, '') + '(en|n|e|s)?(?![a-zäöüß-])', 'i');
    if (re.test(kern) && !eigen(r, w) && !da.some(x => wort(x).source === wort(z).source || new RegExp(stamm(w), 'i').test(x.pl) || SAMMEL.some(([q, f]) => q.test(z.pl) && f(x) && f(z)))) fehler.push(wo + ': Anleitung nennt «' + z.pl + '», steht aber nicht in den Zutaten'); }
  // Prüfen: Text
  if (r.steps.length < 3) fehler.push(wo + ': nur ' + r.steps.length + ' Schritte'); else if (haupt && r.steps.length < 4) hinweise.push(wo + ': nur ' + r.steps.length + ' Schritte');
  for (const t of r.steps) { if (!/[.!?]$/.test(t)) fehler.push(wo + ': Schritt ohne Punkt: ' + t.slice(-50)); if (!/^[A-ZÄÖÜ[]/.test(t)) fehler.push(wo + ': Schritt beginnt klein: ' + t.slice(0, 40)); if (/(^|[^\[\d])\d*\.\d/.test(t)) fehler.push(wo + ': Punkt statt Komma: ' + t.match(/.{0,12}\d*\.\d.{0,6}/)[0]); if (/ß|  | ,| \.|\.\.|\{|\}|<|>|–|—/.test(t)) fehler.push(wo + ': Zeichen: ' + t.slice(0, 80)); if (t.length > 330) hinweise.push(wo + ': langer Schritt (' + t.length + ')'); if (/\bdas die\b|\bdie die\b|\bund und\b|\bder der\b|\bden den\b|\bdas das\b/.test(t)) hinweise.push(wo + ': Wort doppelt? ' + t.slice(0, 90)); }
  if (/\[/.test(txt.replace(/\[[\d.]+ (EL|TL|dl|cm|l|g|Stück|Scheiben)\]/g, ''))) fehler.push(wo + ': Mengenangabe unlesbar: ' + txt.match(/\[[^\]]*\]/g).join(' '));
  if (r.batch && /\[/.test(txt)) fehler.push(wo + ': Mengenangabe [..] in einem Rezept fürs ganze Blech');
  if (/im Ofen|des Ofens|Ofenhälfte|Ofenform|aufs Blech|einem Blech|Backe die Wähe/i.test(txt) && !/\d Grad/.test(txt)) fehler.push(wo + ': Ofen ohne Temperatur');
  { const g = r.steps.findIndex(t => /Heize den Ofen/.test(t)), b = r.steps.findIndex(t => /(^|[.;] )(Über)?[Bb]acke|im Ofen|im unteren Teil des Ofens/.test(t)); if (g > b && b >= 0 && !r.steps.slice(0, b + 1).some(t => /Grad/.test(t))) hinweise.push(wo + ': Ofen wird erst nach dem Backen vorgeheizt'); }
  for (const t of r.tags) if (/!/.test(t)) fehler.push(wo + ': Merkmal unklar ' + t);
  // Prüfen: Zeit
  const min = 10 * (/Zeit auf der Packung/.test(txt) ? 1 : 0) + [...txt.replace(/[^.]*(Vortag|Hast du nur)[^.]*\./g, '').replace(/je(der|de)? Seite|pro Seite|beiden Seiten/gi, 'x2').matchAll(/(\d+)(?: bis (\d+))? Minuten(?=([^.]*))/g)].reduce((a, m) => a + (+(m[2] || m[1])), 0) + [...txt.matchAll(/(\d+)(?: bis (\d+))? Stunden?/g)].reduce((a, m) => a + 60 * (+(m[2] || m[1])), 0);
  if (min > (r.min + r.wart) * 1.3 + 3) fehler.push(wo + ': Schritte brauchen etwa ' + min + ' Min., angegeben sind ' + r.min + (r.wart ? '+' + r.wart : '')); if (min < r.min * .2 && r.min > 15) hinweise.push(wo + ': nur ' + min + ' von ' + r.min + ' Min. beschrieben');
  // Prüfen: Mengen pro Portion
  if (haupt) { const s = g(z => true) + je.filter(x => x.z.u === 'Scheibe').reduce((a, x) => a + x.q * x.z.g, 0); if (s && (s < 150 || s > 950)) hinweise.push(wo + ': Portion wiegt etwa ' + Math.round(s) + ' g'); const p = g(z => /spaghetti|penne|fusilli|hörnli|^nudeln|orzo|mie|reisnudeln|udon/i.test(z.pl)); if (p > 130) hinweise.push(wo + ': viel Teigwaren ' + p); const rr = g(z => /reis$/i.test(z.pl)); if (rr > 95) hinweise.push(wo + ': viel Reis ' + rr); const fl = g(z => ['m', 'f'].includes(z.diet)); if (fl > 260) hinweise.push(wo + ': viel Fleisch/Fisch ' + fl); }
  // Prüfen: Sicherheit
  if (je.some(x => z_poulet(x.z)) && !/nicht mehr rosa|durchgebraten|durch ist|ganz durch|klar(er)? saft|saft (muss )?klar|saft herausläuft/i.test(txt)) fehler.push(wo + ': Poulet ohne Hinweis, wann es durch ist');
  if (je.some(x => /^hackfleisch/i.test(x.z.pl)) && !/durch ist|ganz durch|durchgebraten|nicht mehr rosa|krümelig|krümlig/i.test(txt)) fehler.push(wo + ': Hackfleisch ohne Hinweis, wann es durch ist');
  // Eiweiss pro Portion (oder pro Stück, wenn das Rezept Stücke ergibt)
  for (const { z, q } of r.ing) if (q > 0 && z.ew == null) fehler.push(wo + ': Nährwert fehlt für ' + z.pl);
  const sum = k => r.ing.reduce((a, { z, q }) => a + q * (z[k] || 0), 0) / n; r.ew = Math.round(sum('ew') * 10) / 10;
  // High Protein: genug Eiweiss pro Portion, und mindestens ein Fünftel der Energie kommt daraus (so gilt in der Schweiz «proteinreich»). Fett zum Braten und Süsses geschätzt.
  r.kcal = sum('kcal') + (r.was && r.was !== 'Portionen' ? 0 : (r.ing.some(x => !x.q && /öl$|butter$/i.test(x.z.pl)) ? 80 : 0) + (r.ing.some(x => !x.q && /zucker|honig|sirup/i.test(x.z.pl)) ? 20 : 0));
  // Fondue, Raclette und Co. zählen nicht: Dort kommt mehr als die Hälfte vom Eiweiss aus fettem Käse.
  const kaese = r.ing.reduce((a, { z, q }) => a + (z.gr.includes(KAESE) && z.ew * 4 < z.kcal * .35 ? q * z.ew : 0), 0) / n;
  if (r.ew >= (haupt ? 30 : 15) && r.ew * 4 >= r.kcal * .2) { if (kaese > r.ew / 2) hinweise.push(wo + ': viel Eiweiss, aber vor allem aus Käse'); else r.tags.add('prot'); }
  r.cost = je.reduce((a, { z, q }) => a + (z.d === 9 ? 0 : z.offen ? (z.u === 'g' ? q / 1000 * z.offen : q * z.offen) : z.packs.length ? q / z.packs[0].q * z.packs[0].chf : 0), 0) / (r.batch && r.was !== 'Portionen' ? 1 : 1);
}
function z_poulet(z) { return z.gr.includes('poulet'); }
// Prüfen: fast gleiche Rezepte
for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) { const A = new Set(R[a].ing.map(x => x.z.i)), B = new Set(R[b].ing.map(x => x.z.i)); if (A.size === B.size && [...A].every(x => B.has(x)) && R[a].kat === R[b].kat) hinweise.push('Gleiche Zutaten: ' + R[a].n + ' / ' + R[b].n); if (R[a].n.toLowerCase() === R[b].n.toLowerCase()) fehler.push('Gleicher Name: ' + R[a].n); }

// ---------- Ausgabe
if (modus === 'zeig') { for (const r of R.filter(x => x.n.toLowerCase().includes(such.toLowerCase()))) console.log('\n■ ' + r.n + ' (' + r.kat + ', ' + r.min + ' Min.' + (r.wart ? ' + ' + r.wart + ' ' + r.wartText : '') + ', ' + r.diet + (r.batch ? ', ergibt ' + r.batch + ' ' + r.was : '') + (r.kurz ? ', Reste: ' + r.kurz : '') + ') [' + [...r.tags].join(' ') + '] Monate ' + (r.mo === 4095 ? 'alle' : [...Array(12)].map((_, i) => r.mo >> i & 1 ? i + 1 : '').filter(Boolean).join(',')) + ' CHF ' + r.cost.toFixed(2) + ' Eiweiss ' + r.ew + ' g (' + Math.round(r.ew * 400 / r.kcal) + '% von etwa ' + Math.round(r.kcal) + ' kcal)\n  ' + r.ing.map(x => (x.q || '') + (x.q ? ' ' + (x.z.u === 'Stk' ? '' : x.z.u + ' ') : '') + x.z.pl).join(', ') + '\n' + r.steps.map((s, i) => '  ' + (i + 1) + '. ' + s).join('\n')); process.exit(); }
const zahl = (f) => R.filter(f).length, kats = [...new Set(R.map(r => r.kat))];
console.log(R.length + ' Rezepte, ' + I.length + ' Zutaten (' + I.filter(z => z.netz || z.packs.some(p => p.netz)).length + ' mit bestätigter Migros-Packung)');
console.log(kats.map(k => k + ' ' + zahl(r => r.kat === k)).join(', '));
console.log('vegan ' + zahl(r => r.diet === 'v') + ', vegetarisch ' + zahl(r => r.diet === 'o') + ', Fisch ' + zahl(r => r.diet === 'f') + ', Fleisch ' + zahl(r => r.diet === 'm') + ' | bis 20 Min. ' + zahl(r => r.min <= 20) + ', bis 30 Min. ' + zahl(r => r.min <= 30) + ' | Winter ' + zahl(r => r.mo & 2051) + ', Frühling ' + zahl(r => r.mo & 28) + ', Sommer ' + zahl(r => r.mo & 224) + ', Herbst ' + zahl(r => r.mo & 1792));
const unbenutzt = I.filter(z => !R.some(r => r.ing.some(x => x.z === z))); if (unbenutzt.length && modus === 'frei') hinweise.push('Noch nicht gebraucht: ' + unbenutzt.map(z => z.pl).join(', '));
if (hinweise.length) console.log(hinweise.length + ' Hinweise' + (modus ? ':\n  ' + hinweise.join('\n  ') : ''));
if (fehler.length) { console.log(fehler.length + ' FEHLER:\n  ' + fehler.slice(0, 60).join('\n  ')); process.exit(1); }
const TAGS = [...new Set(R.flatMap(r => [...r.tags]))].sort();
const daten = {
  stand: new Date().toISOString().slice(0, 10), kats, tags: TAGS,
  I: I.map(z => [z.pl, z.sg === z.pl ? 0 : z.sg, z.d, z.u, z.packs.map(p => [p.q, p.chf, p.ca, p.t]), z.offen, z.ab, z.diet, z.gr.join(' '), z.saison ? z.mo : 0, z.g, z.st]),
  R: R.map(r => [r.id, r.n, r.kurz, kats.indexOf(r.kat), r.min, r.wart, r.wartText, r.batch, r.was, r.diet, r.mo, [...r.tags].map(t => TAGS.indexOf(t)), r.ing.map(x => [x.z.i, x.q]), r.steps, Math.round(r.cost * 100) / 100, r.url, r.ew >= 10 ? Math.round(r.ew) : r.ew, Math.round(r.ew * 400 / Math.max(1, r.kcal))])
};
writeFileSync(join(hier, '..', 'daten.js'), '/* Aus quelle/ gebaut, nicht hier ändern. */\nwindow.GUSTO=' + JSON.stringify(daten) + ';\n');
console.log('daten.js geschrieben.');
