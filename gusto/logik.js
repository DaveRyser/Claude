/* Gusto: die Logik ohne Oberfläche. Wünsche lesen, Menüs auswählen, Einkaufsliste mit Migros-Packungen rechnen.
   Läuft im Browser (window.Logik) und in Node (zum Testen). */
(function (W) {
  'use strict';
  const D = W.GUSTO;
  const I = D.I.map((z, i) => ({ i, pl: z[0], sg: z[1] || z[0], d: z[2], u: z[3], packs: z[4].map(p => ({ q: p[0], chf: p[1], ca: p[2], t: p[3] })), offen: z[5], ab: z[6], diet: z[7], gr: z[8] ? z[8].split(' ') : [], mo: z[9] || 4095, g: z[10], st: z[11] ? z[11].split('/') : null }));
  const R = D.R.map(r => ({ id: r[0], n: r[1], kurz: r[2], kat: D.kats[r[3]], min: r[4], wart: r[5], wartText: r[6], batch: r[7], was: r[8], d: r[9], mo: r[10], tags: r[11].map(t => D.tags[t]), ing: r[12], steps: r[13], cost: r[14], url: r[15], ew: r[16], ea: r[17] }));
  const ID = new Map(R.map(r => [r.id, r])), by = id => ID.get(id);
  const EXTRA = { Dessert: 1, Apéro: 1, Zmorge: 1, Zvieri: 1 };
  /* Mahlzeiten eines Tages in der Reihenfolge, wie man sie isst. Zmorge und Zvieri gibt es nur im Plan für Muskelaufbau oder auf Wunsch. */
  const MAHL = ['f', 'm', 's', 'a'], MNAME = { f: 'Zmorge', m: 'Zmittag', s: 'Zvieri', a: 'Znacht' }, KLEIN = { f: 'Zmorge', s: 'Zvieri' };
  /* ew = g Eiweiss pro Portion, ea = Anteil der Energie aus Eiweiss in Prozent, prot = zählt als High Protein, fertig = gekauft statt gekocht (der Protein-Kaffee) */
  R.forEach(r => { r.haupt = !EXTRA[r.kat]; r.fisch = r.tags.includes('fisch'); r.prot = r.tags.includes('prot'); r.fertig = r.tags.includes('fertig'); });
  const KAFFEE = R.find(r => r.fertig);

  /* ---------- Text angleichen ---------- */
  const norm = s => s.toLowerCase().replace(/[éèêë]/g, 'e').replace(/[àâ]/g, 'a').replace(/[ùû]/g, 'u').replace(/[ìîí]/g, 'i').replace(/[óòô]/g, 'o').replace(/ç/g, 'c').replace(/ñ/g, 'n').replace(/œ/g, 'oe').replace(/ß/g, 'ss').replace(/[’'`´]/g, '').replace(/[^a-z0-9äöü]+/g, ' ').trim();
  const stamm = x => x.length > 5 ? x.replace(/(en|n|e|s)$/, '') : x;
  /* Wörter aus Deutschland, Mundart und häufige Tippfehler */
  const SYN = [[/\b(protien|protin)/g, 'protein'], [/\b(protein|eiweiss)(?=(?:kaff|kafi|coff))/g, '$1 '], [/\b(caffe latte|cafe latte|coffee|coffe|kaffe|kaffi|kafi)\b/g, 'kaffee'], [/\bkoffeinfrei\w*\b/g, 'ohne kaffee'], [/\bkoffein\b/g, 'kaffee'], [/\b[ck]reatine?\b/g, 'kreatin'], [/\b(hähnchen|hühnchen|huhn|hühner|chicken|güggeli)/g, 'poulet '], [/\b(karotten|karotte|möhren|möhre|rübli)/g, 'rüebli'], [/\bzucchinis?\b|\bzuchetti\b/g, 'zucchetti'], [/\brote be(e)?te\b|\branden?salat\b/g, m => /salat/.test(m) ? 'randensalat' : 'randen'], [/\bsahne\b/g, 'rahm'], [/\b(garnelen?|shrimps?|gambas|crevette)\b/g, 'crevetten'], [/\bthunfisch\b/g, 'thon'], [/\bpaprikaschoten?\b/g, 'peperoni'], [/\b(feldsalat|nüssler)\b/g, 'nüsslisalat'], [/\b(ghackets?|ghackts|gehacktes|hack)\b/g, 'hackfleisch'], [/\bmozarella\b/g, 'mozzarella'], [/\b(brokkoli|brocoli)\b/g, 'broccoli'], [/\b(pfannkuchen|palatschinken)\b/g, 'omeletten'], [/\bkartoffel(püree|brei|pürree)\b/g, 'kartoffelstock'], [/\b(plätzchen|kekse?)\b/g, 'guetzli'], [/\b(eis|eiscreme|glacé)\b/g, 'glace'], [/\b(härdöpfel|erdäpfel)/g, 'kartoffel'], [/\b(chäs)\b/g, 'käse'], [/\bpetersilie\b/g, 'peterli'], [/\bkohlrübe\b/g, 'kohlrabi'], [/\bmac (n |and |und |mit )?cheese\b|\bmacaroni and cheese\b/g, 'maccheese'], [/\bknobli/g, 'knoblauch'], [/\bfleischlos\w*/g, 'vegetarisch'], [/\b(vegi|veggie|vegetarian)\b/g, 'vegetarisch'], [/\bnachtisch\b|\bnachspeise\b|\bsüssspeise\b/g, 'dessert'], [/\b(schoggi|schoko|schokoladig)\b/g, 'schokolade'], [/\bschoggi/g, 'schokoladen'], [/\bmarmite\b/g, 'eintopf'], [/\bspinatlasagne\b/g, 'lasagne spinat'], [/\bskyr\b/g, 'magerquark'], [/\b(frühstück\w*|morgenessen|zmorgen)\b/g, 'zmorge'], [/\b(znüni|zwischenmahlzeit\w*|zwischendurch)\b/g, 'zvieri']];
  const glatt = s => { let t = ' ' + norm(s) + ' '; for (const [a, b] of SYN) t = t.replace(a, b); return t.replace(/\s+/g, ' '); };

  R.forEach(r => { r.nn = (' ' + norm(r.n) + ' ').replace('mac and cheese', 'maccheese'); });
  I.forEach(z => { z.w = norm(z.pl.replace(/\(.*\)/, '')).split(' ').concat(norm(z.sg.replace(/\(.*\)/, '')).split(' ')).filter(x => x.length > 2 && !/^(rote?|grüne|weisse|schwarze|dose|gekochte?s?|gemischte|frischer?|frische|gemahlene|getrocknete|dunkle|rohe|fixfertige|ganzes|veganes|rund|rechteckig|nature|saurer|geräucherte|migros|high|protein)$/.test(x)); });
  const ALIAS = { kaffee: z => /^kaffee$|coffee/i.test(z.pl), pilze: z => z.gr.includes('pilz'), pilzen: z => z.gr.includes('pilz'), nüsse: z => z.gr.includes('nuss'), nüssen: z => z.gr.includes('nuss'), linsen: z => /linsen/i.test(z.pl), bohnen: z => /bohnen/i.test(z.pl), lachs: z => /lachs/i.test(z.pl), forelle: z => /forelle/i.test(z.pl), schokolade: z => /schokolade|kakao/i.test(z.pl), beeren: z => /beeren/i.test(z.pl), spinat: z => /spinat/i.test(z.pl), schwein: z => z.gr.includes('schwein'), schweinefleisch: z => z.gr.includes('schwein'), rind: z => z.gr.includes('rind'), rindfleisch: z => z.gr.includes('rind'), lamm: z => z.gr.includes('lamm'), wurst: z => /wurst|würste|cervelat|wienerli|merguez|chorizo|saucisson/i.test(z.pl), würste: z => /wurst|würste|cervelat|wienerli|merguez|chorizo|saucisson/i.test(z.pl), kabis: z => /kabis/i.test(z.pl), kohl: z => /kohl|kabis|wirz/i.test(z.pl) && !/blumen|rabi/i.test(z.pl), kräuter: z => z.gr.includes('kraut'), kräutern: z => z.gr.includes('kraut'), früchte: z => z.gr.includes('frucht'), früchten: z => z.gr.includes('frucht'), obst: z => z.gr.includes('frucht'), frucht: z => z.gr.includes('frucht'), kokos: z => /kokos/i.test(z.pl), glace: z => /glace/i.test(z.pl), rösti: z => /rösti/i.test(z.pl), crevetten: z => /crevetten/i.test(z.pl), sprossen: z => /sprossen/i.test(z.pl) };
  /* Welche Zutaten sind mit diesem Wort gemeint? */
  const zutaten = x => { if (ALIAS[x]) return I.filter(ALIAS[x]).map(z => z.i); if (x.length < 4) return []; const s = stamm(x), genau = I.filter(z => z.w.some(n => n === x || stamm(n) === s)); return (genau.length ? genau : I.filter(z => z.w.some(n => n.startsWith(s) || n.length > 3 && x.startsWith(stamm(n)) && x.length - n.length < 3))).map(z => z.i); };

  /* ---------- Wünsche lesen ---------- */
  const TAG = [['käse', /^(käse|käsig\w*|überback\w*)$/], ['gemüse', /^(gemüse|gemüsig\w*|grünzeug|gesund\w*)$/], ['fleisch', /^(fleisch|fleischig\w*)$/], ['fisch', /^(fische?|meeresfrüchte)$/], ['reis', /^reis$/], ['pasta', /^(pasta|teigwaren?|nudeln?)$/], ['kartoffel', /^kartoffeln?$/], ['ei', /^(ei|eier|eiern|eierspeisen?)$/], ['poulet', /^poulet$/], ['tomate', /^tomaten?$/], ['brot', /^brote?$/], ['suppe', /^(suppen?|eintopf|eintöpfe)$/], ['salat', /^salate?n?$/], ['curry', /^currys?$/], ['asia', /^(asia\w*|thai\w*|chines\w*|japan\w*|korean\w*|vietnam\w*|wok\w*)$/], ['indisch', /^(indisch\w*|indien)$/], ['mex', /^(mexi\w*|tex|texmex)$/], ['ital', /^italien\w*$/], ['griech', /^griech\w*$/], ['orient', /^(orient\w*|türk\w*|arab\w*|liban\w*|marokk\w*|persisch\w*)$/], ['schweiz', /^(schweiz\w*|älpler|währschaft\w*)$/], ['scharf', /^(scharf\w*|würzig\w*|pikant\w*)$/], ['cremig', /^(cremig\w*|rahmig\w*)$/], ['frisch', /^(frisch\w*|leicht\w*|kalt\w*)$/], ['warm', /^(warm\w*|heiss\w*)$/], ['ofen', /^(ofen\w*|backofen|gebacken\w*)$/], ['pizza', /^pizzas?$/], ['burger', /^\w*burger$/], ['hülsen', /^hülsenfrüchte?n?$/], ['süss', /^süss\w*$/]];
  const ENDE = [['suppe', /suppen?$/], ['salat', /salate?$/], ['curry', /curry$/], ['pizza', /pizza$/], ['pasta', /(pasta|nudeln|teigwaren)$/], ['reis', /reis$/], ['suppe', /eintopf$/], ['fleisch', /fleisch$/], ['käse', /käse$/], ['brot', /brot$/], ['käse', /^käse/], ['gemüse', /^gemüse/], ['kartoffel', /^kartoffel/], ['tomate', /^tomate/], ['fisch', /^fisch/], ['poulet', /^poulet/], ['ei', /^eier/]];
  const NAME = { käse: 'mit Käse', gemüse: 'mit Gemüse', pasta: 'Pasta', curry: 'Curry', suppe: 'Suppe', salat: 'Salat', reis: 'Reis', kartoffel: 'Kartoffeln', ei: 'mit Ei', poulet: 'Poulet', fleisch: 'mit Fleisch', fisch: 'Fisch', asia: 'asiatisch', indisch: 'indisch', mex: 'mexikanisch', ital: 'italienisch', griech: 'griechisch', orient: 'orientalisch', tomate: 'Tomaten', brot: 'mit Brot', schweiz: 'schweizerisch', ofen: 'aus dem Ofen', pizza: 'Pizza', burger: 'Burger', hülsen: 'Hülsenfrüchte', süss: 'süss' };
  const DESS = /^(desserts?|kuchen|torten?|cakes?|guetzli|weihnachtsguetzli|muffins?|brownies?|pudding|mousse|crumbles?|tiramisu|smoothies?|cookies?|coupe|fruchtsalat|obstsalat)$/, APER = /^(aperos?|apero\w*|häppchen|fingerfood|snacks?|knabber\w*|dips?)$/;
  const STOP = new Set(('migros prozis prozeis prozies prosis etwas was gerne gern bitte lust heute morgen abend abends mittag mittags zmittag znacht zmorge mittagessen abendessen essen esse kochen koche möchte will würde hätte brauche für mit und oder dazu ohne auf aus von im in am an zum zur der die das den dem des ein eine einen einem einer eines ich du wir uns mir mich es ist sind hat habe haben nicht kein keine viel viele mehr wenig ganz sehr so wie als auch nur noch mal schon sein soll sollte kann könnte geht gut gute guten guter gutes fein feines feine feiner lecker leckeres leckere einfach einfache einfaches einfachen tag tage tagen woche wochen wochenende minuten minute min stunde stunden personen person leute menü menüs menu rezept rezepte idee ideen vorschlag vorschläge plan plane mach mache gib zeig hunger appetit zuhause kollegen freunde freunden familie gäste gästen besuch gemeinsam allein alleine zusammen zwei drei vier fünf sechs sieben acht neun zehn elf zwölf beide beiden zweit dritt viert fünft sechst höchstens maximal unter bis circa ca etwa ungefähr halbe halben viertelstunde gericht gerichte speise mahlzeit mahlzeiten sache sachen ding irgendetwas irgendwas egal hauptsache kinder kindern kind richtig typisch typisches klassisch klassische klassiker traditionell art küche selber selbst gemacht nichts alles jeden jeder jedes täglich danke hallo hey hi hoi grüezi sonst aber dann wenn weil dass ob doch mag mögen liebe isst saison saisonal saisonale saisonales winter sommer herbst frühling winterlich winterliches sommerlich herbstlich bunt gemischt schnell schnelle schnelles schneller rasch günstig günstige günstiges günstiger billig billige geld sparen sparsam zeit müde wenig vegan vegane veganes vegetarisch vegetarische vegetarisches überrasch überraschung wäre toll super sein über nach bei welche welches welcher neues neue anderes andere vielleicht zuerst danach ahnung weiss kkomma aufbau aufbauen training trainieren trainiere trainings sport sportler kilo kg gramm körpergewicht gewicht ziel tagesziel wiege schwer').split(' '));
  const ZAHL = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 }, ZW = 'ein|eine|einen|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf';
  const num = x => +x || ZAHL[x] || 0;
  const JZ = { w: 2051, f: 28, s: 224, h: 1792 };

  const leerW = () => ({ tags: [], z: [], g: [], no: [], fremd: [], max: 0, diet: '', cheap: false, days: 0, pers: 0, saison: '', dessert: false, apero: false, dx: [], prot: false, muskel: false, kg: 0, dazu: '', weg: '', kaffee: 0, kreatin: 0 });
  const wortImNamen = x => { const s = stamm(x); return x.length > 3 ? R.filter(r => r.nn.includes(s)) : []; };
  const VOK = new Set(); I.forEach(z => z.w.forEach(x => x.length > 4 && VOK.add(x))); R.forEach(r => r.nn.split(' ').forEach(x => x.length > 4 && VOK.add(x)));
  const abstand = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return 9; let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
  const meinst = x => { if (x.length < 5) return ''; const max = x.length > 7 ? 2 : 1; let best = '', bd = max + 1; for (const v of VOK) if (v[0] === x[0]) { const d = abstand(x, v, max); if (d < bd) { bd = d; best = v; } } return best; };

  function lies(text) {
    const w = leerW(), roh = text.trim(); let t = glatt(roh.replace(/überrasch\S*/gi, ' ').replace(/[,;.!?\n]+/g, ' kkomma '));
    const gross = new Set((roh.match(/[A-ZÄÖÜÉ][\wäöüéèàç-]+/g) || []).map(norm).flatMap(x => x.split(' ')));
    // Personen, Tage, Zeit
    let m = t.match(new RegExp('(\\d+|' + ZW + ') (?:personen|person|leute|pers|gäste|köpfe|erwachsene)\\b')); if (m) w.pers = num(m[1]);
    else if (/ zu zweit | für uns beide | uns zwei | für zwei (?!tag)| für 2 (?!tag|min|std|stund)/.test(t)) w.pers = 2; else if (/ zu dritt /.test(t)) w.pers = 3; else if (/ zu viert /.test(t)) w.pers = 4; else if (/ zu fünft /.test(t)) w.pers = 5; else if (/ zu sechst /.test(t)) w.pers = 6; else if (/ für mich( allein\w*)? /.test(t) && !/ für mich und /.test(t)) w.pers = 1;
    w.pers = Math.min(12, w.pers);
    m = t.match(new RegExp('(\\d+|' + ZW + ') tage?n?\\b')); if (m) w.days = Math.min(7, num(m[1])); else if (/wochenende/.test(t)) w.days = 2; else if (/ (eine|ganze|diese|nächste|die) (ganze )?woche /.test(t)) w.days = 7; else if (/ (nur|für) heute /.test(t)) w.days = 1;
    // «mit Protein-Kaffee und Kreatin», «ohne Kreatin»: 1 = dazu, -1 = weglassen. Muss vor «High Protein» kommen.
    t = t.replace(/ (?:(?:migros|high|double|zero) )*(?:protein|eiweiss)\w* (?:drink )?(?:kaffee|latte)(?: double zero)?(?= )| kaffee (?:(?:mit|viel|high|von|aus|der) )*(?:protein|eiweiss|migros)(?= )| migros kaffee(?= )/g, ' xkaffee').replace(/ kreatin(?: monohydrat)?(?= )/g, ' xkreatin')
      .replace(/ (?:(ohne|keine?n?) (?:(?:den|das|mehr) )?)?(xkaffee|xkreatin)(?:(?: und| oder| noch| auch| den| das| kkomma)* (?:(ohne|mit|keine?n?) )?(xkaffee|xkreatin))?(?: mehr| bitte)*( weg| weglassen)?(?= )/g, (_, nein, a, anders, b, weg) => { w[a.slice(1)] = nein || weg ? -1 : 1; if (b) w[b.slice(1)] = anders ? anders === 'mit' ? 1 : -1 : w[a.slice(1)]; return ' '; });
    // High Protein und Muskelaufbau, dazu das Körpergewicht: «Muskelaufbau, 80 kg»
    if (/ (muskel\w*|muskulatur|krafttraining|kraftsport|kraft training|bodybuilding|masseaufbau|fitness\w*|gym) /.test(t)) w.muskel = w.prot = true;
    else if (/ (high ?protein\w*|protein\w*|eiweiss|eiweisse|eiweissreich\w*|viel eiweiss|eiweissgericht\w*) /.test(t) && !/ (ohne|kein|wenig) (viel )?(protein|eiweiss)\w* /.test(t)) w.prot = true;
    m = t.match(/ (\d{2,3}) ?(?:kg|kilo|kilogramm) /); if (m && +m[1] >= 40 && +m[1] <= 160 && (w.prot || w.kaffee || w.kreatin || / (bin|wiege|körpergewicht|gewicht) /.test(t) || t.trim() === m[0].trim())) w.kg = +m[1];
    t = t.replace(/ (high ?protein\w*|high|protein\w*|eiweiss(e|reich\w*|gericht\w*)?|muskel\w*|muskulatur|krafttraining|kraftsport|bodybuilding|masseaufbau|fitness\w*|gym)(?= )/g, ' ').replace(/ \d{2,3} ?(kg|kilo|kilogramm)(?= )/g, ' ');
    // «mit Zmorge», «ohne Zvieri», «ohne Zmorge und Zvieri», «nur Zmittag und Znacht»
    if (/ nur (zmittag|mittag\w*) (und |kkomma )?(znacht|abend\w*) /.test(t)) w.weg = 'fs';
    t = t.replace(/ (?:(ohne|keine?n?) )?(zmorge|zvieri)(?:(?: und| oder| noch| kkomma)* (?:(?:ohne|keine?n?) )?(zmorge|zvieri))?(?= )/g, (_, nein, a, b) => { for (const x of [a, b]) if (x) { const k = x === 'zmorge' ? 'f' : 's', wo = nein ? 'weg' : 'dazu'; if (!w[wo].includes(k)) w[wo] += k; } return ' '; });
    m = t.match(/(\d+) ?min/); if (m) w.max = +m[1]; else if (/ halbe[nr]? stunde /.test(t)) w.max = 30; else if (/ viertelstunde /.test(t)) w.max = 15; else if (/ (1|eine[r]?) stunde /.test(t)) w.max = 60; else if (/schnell|rasch|wenig zeit|keine zeit|müde/.test(t)) w.max = 20;
    t = t.replace(new RegExp('(\\d+|' + ZW + ') (personen|person|leute|pers|gäste|köpfe|erwachsene|tage?n?|minuten?|min|stunden?)\\b', 'g'), ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ');
    if (/günstig|billig|wenig geld|kein geld|sparen|sparsam/.test(t)) w.cheap = true;
    if (/ vegan/.test(t)) w.diet = 'v'; else if (/ vegetar/.test(t)) w.diet = 'o';
    if (/ winterlich| im winter /.test(t)) w.saison = 'w'; else if (/ frühlingshaft| im frühling /.test(t)) w.saison = 'f'; else if (/ sommerlich| im sommer /.test(t)) w.saison = 's'; else if (/ herbstlich| im herbst /.test(t)) w.saison = 'h'; else if (/ saisonal/.test(t)) w.saison = 'auto';
    // Was nicht sein soll: «ohne Pilze und Zwiebeln», «ohne Milch, Eier und Nüsse», aber «ohne Pilze, Suppe» meint nur die Pilze
    const GERICHT = /^(suppen?|salate?|currys?|pizzas?|\w*burger|pasta|warm\w*|frisch\w*|leicht\w*|wok|wrap\w*|bowl)$/, FUELL = /^(die|der|den|das|auch|viel|bitte|zu|so|allzu)$/, UNBELIEBT = /^(zwiebel|knoblauch|pilz|champignon|koriander|rosine|olive|kaper|sardelle|rande|rosenkohl|fenchel|sellerie|nuss|nüss|erdnüss|milch|gluten|laktose|eier?$|alkohol|chili|peperoni|aubergine|spinat|blumenkohl|crevette|soja)/;
    const isst = x => !!x && (/^(süss|scharf|fleisch|zucker)/.test(x) || !STOP.has(x) && (DESS.test(x) || APER.test(x) || TAG.some(([, r]) => r.test(x)) || gemeint(x)));
    const nein = x => { if (/^fleisch/.test(x)) { if (w.diet !== 'v') w.diet = 'o'; } else if (!w.no.includes(x)) w.no.push(x); };
    t = t.replace(/ ([a-zäöü]+) (?:mag|esse|vertrage|will) (?:ich|er|sie|wir) (?:nicht|gar nicht|überhaupt nicht) /g, ' ohne $1 ').replace(/ (?:ich |wir )?(?:mag|mögen|esse|essen|vertrage|vertragen) (?:keine?n?|nicht gerne?) /g, ' ohne ').replace(/ allergi\w* (?:auf|gegen) /g, ' ohne ').replace(/ nicht (?=(?:zu |so |allzu )?(?:scharf|süss))/g, ' ohne ').replace(/ (?:nichts mit|aber nicht) /g, ' ohne ');
    const vorsicht = / allergi| unverträglich| vertrag| intoleran| zöliakie/.test(' ' + glatt(roh)), alt = t.trim().split(' '), neu = [];
    for (let i = 0; i < alt.length; i++) {
      if (!/^(ohne|keine?n?)$/.test(alt[i])) { neu.push(alt[i]); continue; }
      let j = i + 1; const halt = () => { while (FUELL.test(alt[j])) j++; }; halt();
      if (!isst(alt[j])) continue;
      nein(alt[j++]);
      for (;;) {
        if (/^(und|oder|noch)$/.test(alt[j])) { const v = j++; while (/^(ohne|keine?n?)$/.test(alt[j])) j++; halt(); if (isst(alt[j])) { nein(alt[j++]); continue; } j = v; break; }
        if (alt[j] === 'kkomma') { const v = j, a = []; let ok = false; while (alt[j] === 'kkomma' && isst(alt[j + 1]) && !GERICHT.test(alt[j + 1])) { a.push(alt[j + 1]); j += 2; } if (a.length && /^(und|oder|noch)$/.test(alt[j]) && isst(alt[j + 1]) && !GERICHT.test(alt[j + 1])) ok = true; if (a.length && a.every(x => UNBELIEBT.test(x))) ok = true; if (ok) { a.forEach(nein); continue; } j = v; }
        break;
      }
      i = j - 1;
    }
    t = ' ' + neu.filter(x => x !== 'kkomma').join(' ') + ' ';
    w.vorsicht = vorsicht || w.no.some(x => /^(gluten|weizen|laktose|lactose|milch|nuss|nüsse|nüssen|erdnüsse|soja|ei|eier)/.test(x));
    // Ganze Gerichtnamen
    const g = R.filter(r => t.includes(r.nn)); const lang = g.filter(r => !g.some(o => o !== r && o.nn.length > r.nn.length && o.nn.includes(r.nn.trim())));
    for (const r of lang) { const a = r.nn.trim().split(' ').filter(x => !/^(mit|und|an|auf|aus|in|im|vom|nach|dem|der|den)$/.test(x)); if (a.length === 1 && TAG.some(([, x]) => x.test(a[0]))) continue; w.g.push(r.id); if (a.length < 2 || a.some(x => !TAG.some(([, k]) => k.test(x)) && !zutaten(x).length)) t = t.replace(r.nn, ' '); }
    // Einzelne Wörter
    const worte = t.trim().split(' ').filter(Boolean);
    const lese = (x, zweit) => {
      if (STOP.has(x) || x.length < 2 || w.no.includes(x)) return true;
      if (DESS.test(x)) { w.dessert = true; if (!/^desserts?$/.test(x)) w.dx.push(x); return true; }
      if (APER.test(x)) { w.apero = true; if (/^(dips?)$/.test(x)) w.dx.push('dip'); return true; }
      const tg = TAG.find(([, r]) => r.test(x)); if (tg) { if (!w.tags.includes(tg[0])) w.tags.push(tg[0]); return true; }
      const k = zutaten(x), n = wortImNamen(x);
      if (k.length || n.length) { if (!w.z.some(y => y.x === x)) w.z.push({ x, t: x === 'maccheese' ? 'Mac and Cheese' : schoen(x), k, n: stamm(x) }); const alle = R.filter(r => trifft(r, { k, n: stamm(x) })); const zahl = k => alle.filter(r => r.kat === k).length, d = zahl('Dessert'), ap = zahl('Apéro'), zf = zahl('Zmorge'), zs = zahl('Zvieri'), h = alle.filter(r => r.haupt && r.kat !== 'Süsses Znacht').length; if (h < alle.length * .25) { if (Math.max(zf, zs) > Math.max(d, ap)) { const k = zf >= zs ? 'f' : 's'; if (!w.dazu.includes(k)) w.dazu += k; } else if (d && d >= ap) w.dessert = true; else if (ap) w.apero = true; } return true; }
      let ok = false; for (const [tag, r] of ENDE) if (r.test(x)) { if (!w.tags.includes(tag)) w.tags.push(tag); ok = true; }
      for (const z of I) if (z.d < 9 && z.w.some(n => n.length > 4 && x.startsWith(stamm(n)))) { const y = z.pl.replace(/ \(.*\)/, ''); if (!w.z.some(q => q.t === y)) w.z.push({ x: norm(y), t: y, k: [z.i], n: stamm(norm(y)) }); ok = true; }
      if (/kuchen$|torte$|glace$/.test(x)) { w.dessert = true; w.dx.push(x); ok = true; }
      if (ok) return true;
      if (!zweit) { const v = meinst(x); if (v && lese(v, true)) return true; }
      return false;
    };
    worte.forEach((x, i) => { if (!lese(x) && gross.has(x) && x.length > 3 && !(i === 0 && worte.length > 2)) w.fremd.push(schoen(x)); });
    w.g.forEach(id => { const r = by(id); if (r.kat === 'Dessert') w.dessert = true; if (r.kat === 'Apéro') w.apero = true; for (const k in KLEIN) if (r.kat === KLEIN[k] && !w.dazu.includes(k)) w.dazu += k; });
    if (w.no.includes('kaffee')) w.kaffee = -1;
    if (w.no.some(x => DESS.test(x))) w.dessert = false; if (w.no.some(x => APER.test(x))) w.apero = false;
    return w;
  }
  const schoen = x => x[0].toUpperCase() + x.slice(1);
  /* Ist mit dem Wort überhaupt etwas Essbares gemeint? */
  const GRUPPE = [[/^käse/, z => z.gr.includes('käse')], [/^(milch\w*|laktose\w*|lactose)$/, z => z.gr.includes('milch')], [/^pilze?n?$/, z => z.gr.includes('pilz')], [/^(gluten|weizen)/, z => z.gr.includes('gluten')], [/^(alkohol|wein)$/, z => z.gr.includes('alkohol')], [/^(fische?|meeresfrüchte)$/, z => z.diet === 'f'], [/^(ei|eier|eiern)$/, z => z.gr.includes('ei')], [/^tomaten?$/, z => z.gr.includes('tomate')], [/^zwiebeln?$/, z => z.gr.includes('zwiebel')], [/^(nuss|nüsse|nüssen)$/, z => z.gr.includes('nuss')], [/^soja\w*$/, z => z.gr.includes('soja')], [/^schwein\w*$/, z => z.gr.includes('schwein')], [/^rind\w*$/, z => z.gr.includes('rind')], [/^poulet$/, z => z.gr.includes('poulet')], [/^kohl$/, ALIAS.kohl], [/^kartoffeln?$/, z => /kartoffel|rösti|gnocchi|pommes/i.test(z.pl) && !/süss/i.test(z.pl)], [/^(brote?)$/, z => z.d === 3], [/^reis$/, z => /reis$/i.test(z.pl)], [/^(pasta|teigwaren|nudeln?)$/, z => /spaghetti|penne|fusilli|hörnli|nudeln|lasagne|orzo|ravioli/i.test(z.pl)]];
  const gruppe = x => GRUPPE.find(([r]) => r.test(x));
  const gemeint = x => !!gruppe(x) || zutaten(x).length > 0 || wortImNamen(x).length > 0;
  /* Enthält ein Rezept, was jemand nicht mag? */
  const cacheNo = new Map();
  function hat(r, x) {
    const key = r.id + '|' + x; if (cacheNo.has(key)) return cacheNo.get(key);
    const g = gruppe(x); let ja;
    if (g) ja = r.ing.some(([k]) => g[1](I[k]));
    else { const tg = TAG.find(([, q]) => q.test(x)), k = zutaten(x); ja = r.ing.some(([y]) => k.includes(y)) || (tg ? r.tags.includes(tg[0]) : !k.length && r.nn.includes(stamm(x))); }
    cacheNo.set(key, ja); return ja;
  }

  /* ---------- Saison ---------- */
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const maske = (s, jetzt = new Date()) => s === 'alle' ? 4095 : JZ[s] || 1 << jetzt.getMonth();
  /* 1792 -> «September bis November» */
  function monateText(mo) {
    if (mo === 4095 || !mo) return ''; const a = [];
    for (let i = 0; i < 12; i++) if (mo >> i & 1 && !(mo >> (i + 11) % 12 & 1)) { let e = i; while (mo >> (e + 1) % 12 & 1) e = (e + 1) % 12; a.push(i === e ? MON[i] : MON[i] + ' bis ' + MON[e]); }
    return a.join(' und ');
  }

  /* ---------- Auswählen ---------- */
  const trifft = (r, y) => y.k.some(k => r.ing.some(([z, q]) => z === k && (q > 0 || I[k].d < 9))) || r.nn.includes(y.n);
  const treffer = (r, w) => (w.g.includes(r.id) ? 3 : 0) + w.tags.filter(t => r.tags.includes(t)).length + w.z.filter(y => trifft(r, y)).length + (w.dx || []).filter(x => dessertWort(r, x)).length;
  const GEB = { kuchen: /kuchen|cake|torte|roulade|gugelhopf|brownie|tarte/i, torte: /torte|tarte|cheesecake|roulade/i, cake: /cake|brot$|bananenbrot/i, guetzli: /mailänderli|brunsli|zimtstern|spitzbub|kipferl|cookie|makrone|cantucci|knusperli|magenbrot/i, weihnachtsguetzli: /mailänderli|brunsli|zimtstern|spitzbub|kipferl|magenbrot/i, glace: /glace|coupe|frozen|affogato|bananensplit|melba|helene/i, dip: /dip|guacamole|hummus|tzatziki|salsa|quark|creme|aufstrich/i, cookie: /cookie/i, fruchtsalat: /fruchtsalat|salat/i, obstsalat: /fruchtsalat|salat/i };
  const dessertWort = (r, x) => { const k = Object.keys(GEB).find(q => x.startsWith(q)); return !r.haupt && (k ? GEB[k].test(r.n) : r.nn.includes(stamm(x))); };
  /* o: {nie, mask} */
  function passt(r, w, o) {
    if (o.nie.includes(r.id)) return false; if (w.g.includes(r.id) && !o.streng) return !(w.diet === 'v' && r.d !== 'v') && !w.no.some(x => hat(r, x));
    if (w.max && r.min + r.wart > w.max && !(EXTRA[r.kat] && r.min <= w.max)) return false;
    if (w.diet === 'v' && r.d !== 'v' || w.diet === 'o' && (r.d === 'm' || r.d === 'f')) return false;
    if (!(r.mo & o.mask) && !ausserhalb(r, w, o.mask)) return false;
    return !w.no.some(x => hat(r, x));
  }
  /* Gewünschte Zutat hat gerade keine Saison: dann gilt der Wunsch */
  const ausserhalb = (r, w, mask) => w.z.some(y => y.k.length && y.k.every(k => !(I[k].mo & mask)) && trifft(r, y));
  const ohneSaison = (w, mask) => w.z.filter(y => y.k.length && y.k.every(k => !(I[k].mo & mask)));

  function L(o = {}) { return { nie: [], like: [], mask: 4095, kost: '', rnd: Math.random, zuletzt: [], ...o }; }
  /* kern = Zmittag und Znacht, ids = alles, was im Plan steht */
  const kern = plan => plan.flatMap(d => [d.m, d.a]).filter(Boolean), ids = plan => plan.flatMap(d => MAHL.map(k => d[k])).filter(Boolean);
  const resteGut = r => !!r.kurz;

  /* Was kostet dieses Gericht an der Kasse zusätzlich, wenn angebrochene Packungen mitbenutzt werden? */
  function mehr(r, m, n) { let c = 0; const f = faktor(r, n); for (const [k, q] of r.ing) { const z = I[k], a = m[k] || 0, b = a + q * f; if (kaufen(z, b)) c += packe(z, b).chf - (kaufen(z, a) ? packe(z, a).chf : 0); } return c; }
  /* Hauptzutat: das schwerste frische Gemüse, Fleisch oder der Fisch */
  R.forEach(r => { let g = 0; r.star = -1; for (const [k, q] of r.ing) { const z = I[k]; if (!(z.d === 0 || z.d === 2 || z.diet === 'f' || /tofu|spinat|kichererbsen|kabeljau|crevetten/i.test(z.pl)) || /^(Zwiebeln|Rote Zwiebeln|Kartoffeln|Rüebli|Tomaten|Cherrytomaten)$/.test(z.pl) || z.gr.includes('kraut')) continue; const w = q * (z.u === 'Stk' ? z.g || 60 : 1); if (w > g) { g = w; r.star = k; } } });

  /* High Protein: welche Hauptgerichte dürfen es sein? Gibt es mit den übrigen Wünschen zu wenige davon, kommen die mit dem meisten Eiweiss dazu. */
  let protK = '', protS = null; const GENUG = 14;
  function eiweissreich(w, S) {
    const key = JSON.stringify([w.diet, w.no, w.max, w.tags, w.z.map(y => y.x), S.mask, S.nie]); if (key === protK) return protS;
    const frei = { ...w, g: [] }, a = R.filter(r => r.haupt && r.kat !== 'Süsses Znacht' && passt(r, frei, S)).sort((x, y) => y.prot - x.prot || y.ew - x.ew), p = a.filter(r => r.prot), set = new Set((p.length < GENUG ? a.slice(0, GENUG) : p).map(r => r.id));
    // Ein Wunsch wie «Risotto» soll auch dann gelten, wenn kein Risotto dazugehört: dann die eiweissreichsten davon
    for (const t of [...w.tags.map(t => r => r.tags.includes(t)), ...w.z.map(y => r => trifft(r, y))]) { const b = a.filter(t); if (b.length && !b.some(r => set.has(r.id))) b.slice(0, 6).forEach(r => set.add(r.id)); }
    protK = key; return protS = set;
  }
  const genugEiweiss = (r, w, S) => !w.prot || !r.haupt || w.g.includes(r.id) || eiweissreich(w, S).has(r.id);

  function waehle(w, used, o, S) {
    const kost = S.kost, was = o.was || 'haupt';
    const art = r => was === 'haupt' ? r.haupt && (r.kat !== 'Süsses Znacht' || w.tags.includes('süss') || w.g.includes(r.id) || w.z.some(y => trifft(r, y))) : r.kat === was;
    const all = R.filter(r => art(r) && passt(r, w, S) && genugEiweiss(r, w, S)), schnell = r => !o.fast || r.min <= 20 && !r.wart, rest = r => !o.rest || resteGut(r), mag = r => !o.kost || !kost || kost !== 'm' && kost !== 'f' || (kost === 'm' ? r.tags.includes('fleisch') : r.fisch);
    const frei = all.filter(r => !used.includes(r.id)), alt = all.filter(r => !used.slice(-3).includes(r.id));
    let pool = [frei.filter(r => schnell(r) && rest(r) && mag(r)), frei.filter(r => schnell(r) && mag(r)), frei.filter(r => schnell(r) && rest(r)), frei.filter(schnell), frei, alt.filter(schnell), alt, all].find(a => a.length);
    if (!pool) return null;
    // Solange der Wunsch noch nicht genug vorkommt, zählen nur die Gerichte, die ihn am besten treffen
    if (!o.genug) { const best = Math.max(...pool.map(r => treffer(r, w))); if (best) pool = pool.filter(r => treffer(r, w) === best); }
    const last = used.length ? by(used[used.length - 1]).kat : '', zahl = {}; used.forEach(id => { const k = by(id).kat; zahl[k] = (zahl[k] || 0) + 1; });
    const m0 = o.m || {}, need = o.need || 1, wunsch = w.tags.length + w.z.length + w.g.length + (w.dx || []).length;
    const stern = {}; used.forEach(id => { const k = by(id).star; if (k >= 0) stern[k] = (stern[k] || 0) + 1; });
    // Zufall mit langem Schwanz, damit alle Rezepte einmal drankommen
    const punkte = r => -Math.log(-Math.log(S.rnd() * .9998 + .0001)) * (w.cheap ? .6 : 1.15) + treffer(r, w) * .8 - mehr(r, m0, need) / Math.sqrt(need) * (w.cheap ? 1.1 : w.prot ? .4 : .16) - r.min / 40 - (w.z.length ? 0 : (stern[r.star] || 0) * 1.8) - (r.kat === last ? 2.5 : 0) - (zahl[r.kat] || 0) * (wunsch ? .4 : 1.1)
      + (S.like.includes(r.id) ? 2 : 0) - (S.zuletzt.includes(r.id) ? 2.5 : 0) + (r.mo !== 4095 && S.mask !== 4095 ? 1.2 : 0) - (o.ew ? Math.max(0, o.ew - r.ew) / 4 : 0)
      - (o.need && r.batch && r.was === 'Portionen' ? Math.max(0, 1 - o.need / (r.batch * Math.ceil(o.need / r.batch))) * 3 : 0);
    let best = null, bp = -1e9; for (const r of pool) { const p = punkte(r); if (p > bp) { bp = p; best = r; } }
    return best.id;
  }
  /* Plan: [{m, a}], m '' = Reste vom Vorabend, m null = kein Zmittag geplant. ew = so viel Eiweiss soll ein Hauptgericht etwa haben. */
  function baue(w, days, S, base = [], pers = 1, ohneErstenMittag = false, ew = 0) {
    const plan = base.map(d => ({ ...d })), used = kern(plan), goal = Math.ceil((days + 1) * .6); let hit = used.filter(id => treffer(by(id), w)).length;
    const nimm = o => { const id = waehle(w, used, { ...o, ew, genug: hit >= goal, m: bedarf(plan, [], pers) }, S); if (id) { used.push(id); if (treffer(by(id), w)) hit++; } return id; };
    for (let i = plan.length; i < days; i++) {
      const rest = i < days - 1, m = !i && ohneErstenMittag ? undefined : i && resteGut(by(plan[i - 1].a)) ? '' : nimm({ fast: true, need: pers });
      if (m === null) return null;
      plan.push({ m: m === undefined ? null : m, a: '' }); const a = nimm({ rest, kost: true, need: pers * (rest ? 2 : 1) });
      if (a === null) return null;
      plan[i].a = a;
    }
    return plan;
  }
  /* Nach einem Tausch: Reste-Zmittag nur dort, wo der Vorabend auch Reste gibt */
  function heile(w, plan, S) {
    const out = plan.map(d => ({ ...d }));
    out.forEach((d, i) => { if (i && d.m === '' && !resteGut(by(out[i - 1].a))) d.m = waehle(w, kern(out), { fast: true }, S) || waehle({ ...w, max: 0 }, kern(out), { fast: true }, S) || ''; });
    return out;
  }
  const brauchtRest = (plan, i, k) => k === 'a' && plan[i + 1] && plan[i + 1].m === '';
  function aendere(w, plan, n, S) {
    const used = kern(plan), out = plan.map(d => ({ ...d })), want = n.tags.length + n.z.length + n.g.length, goal = Math.ceil(used.length * .6); let hit = used.filter(id => treffer(by(id), n)).length;
    for (let i = 0; i < out.length; i++) for (const k of ['m', 'a']) {
      const id = out[i][k]; if (!id) continue;
      const bad = !passt(by(id), w, S) || !genugEiweiss(by(id), w, S), weak = !bad && want && hit < goal && !treffer(by(id), n); if (!bad && !weak) continue;
      const nid = waehle(want ? { ...w, tags: n.tags, z: n.z, g: n.g } : w, used, { fast: k === 'm', rest: brauchtRest(out, i, k), kost: k === 'a' }, S);
      if (!nid) { if (bad) return null; continue; }
      if (weak && !treffer(by(nid), n)) continue;
      out[i][k] = nid; used.push(nid); if (treffer(by(nid), n)) hit++;
    }
    return heile(w, out, S);
  }
  function guenstiger(w, plan, extras, pers, S) {
    let out = plan, sum = summe(plan, extras, pers); const cand = R.filter(r => r.haupt && r.kat !== 'Süsses Znacht' && passt(r, w, S) && genugEiweiss(r, w, S)).sort((a, b) => a.cost - b.cost).slice(0, 160);
    for (let x = 0; x < 3; x++) {
      let best = null;
      out.forEach((d, i) => ['m', 'a'].forEach(k => {
        if (!d[k]) return; const alt = by(d[k]); let n = 0;
        for (const r of cand) {
          if (n >= 45) break; if (r.cost >= alt.cost || kern(out).includes(r.id) || w.muskel && r.ew < alt.ew - 6 || (k === 'm' ? r.min > 20 || r.wart : brauchtRest(out, i, k) && !resteGut(r)) || treffer(alt, w) && !treffer(r, w)) continue; n++;
          const p = out.map((y, j) => j === i ? { ...y, [k]: r.id } : y), c = summe(p, extras, pers); if (c < (best ? best.c : sum - .8)) best = { c, p };
        }
      }));
      if (!best) break; out = best.p; sum = best.c;
    }
    return out;
  }

  /* ---------- Muskelaufbau: Eiweiss über den ganzen Tag ---------- */
  /* Richtwert 1,6 g pro Kilo Körpergewicht und Tag, verteilt auf vier Mahlzeiten (Schoenfeld und Aragon 2018) */
  const PRO_KG = 1.6, tagesziel = kg => Math.round(kg * PRO_KG / 5) * 5;
  /* Mit normalen Portionen kommt ein Tag auf etwa so viel Eiweiss. Wer mehr braucht, bekommt grössere Portionen. */
  const TAG_NORMAL = { v: 110, o: 118 }, portionen = (ziel, diet) => [1, 1.25].find(g => ziel <= (TAG_NORMAL[diet] || 124) * g * 1.06) || 1.5;
  /* gr = Portionsgrösse (1, 1.25 oder 1.5). Alles hier ist auf eine normale Portion gerechnet, ein gekaufter Becher bleibt aber immer ein Becher. */
  const ewPort = (r, gr = 1) => r.fertig ? r.ew / gr : r.ew;
  const ewVon = (plan, i, k, gr) => { const d = plan[i], id = k === 'm' && d.m === '' ? (plan[i - 1] || {}).a : d[k]; return id ? ewPort(by(id), gr) : 0; };
  /* Ein Tag zählt nur, wenn er vom Zmorge bis zum Znacht geplant ist */
  const ganzerTag = d => !!d.f && d.m != null && !!d.a, tagEw = (plan, i, gr) => MAHL.reduce((a, k) => a + ewVon(plan, i, k, gr), 0);
  const schnitt = (plan, gr) => { const a = plan.map((d, i) => ganzerTag(d) ? tagEw(plan, i, gr) : 0).filter(Boolean); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; };
  /* So viel soll ein Hauptgericht bringen, damit Zmorge und Zvieri den Rest schaffen */
  const ewHaupt = (ziel, mahl) => Math.max(30, Math.min(48, (ziel - (mahl.includes('f') ? 28 : 0) - (mahl.includes('s') ? 23 : 0)) / 2));
  /* Was für mehrere Tage reicht (Riegel, Muffins), wird nur einmal gemacht: 1 = heute machen, 2 = ist noch da, 0 = nichts davon */
  const reicht = (r, pers) => r.batch ? Math.max(1, Math.min(Math.floor(r.batch * bleche(r, pers) / pers + .01), r.tags.includes('haltbar') ? 7 : 4)) : 1;
  function gemacht(plan, k, pers) { const vor = {}; return plan.map((d, i) => { const id = d[k]; if (!id) return 0; const r = by(id), v = vor[id]; if (v && v.n < reicht(r, pers) && i - v.i < (r.tags.includes('haltbar') ? 7 : 4)) { v.n++; return 2; } vor[id] = { i, n: 1 }; return 1; }); }
  const eierIn = r => r ? r.ing.reduce((a, [k, q]) => a + (I[k].pl === 'Eier' ? q / (r.batch || 1) : 0), 0) : 0;
  const HAUPTSACHE = /^(Magerquark|Hüttenkäse|Eier|Tofu|Räuchertofu|Sojajoghurt nature|Edamame|Thon)/;
  /* Füllt Zmorge und Zvieri. mahl: welche es geben soll ('fs', 'f', 's' oder ''), ziel: g Eiweiss pro Tag bei normalen Portionen (0 = egal),
     ohneF: der erste Zmorge ist schon vorbei, heute: der wievielte Tag ist heute (dann nichts, was über Nacht ziehen muss), nicht: Rezepte, die nicht kommen sollen, muss: Zvieri nie weglassen (true oder eine Liste von Tagen),
     gr: Portionsgrösse, kaffee: 0 = kein Protein-Kaffee, 1 = ab und zu, wo der Zvieri noch offen ist, 2 = jetzt gewünscht, auch anstelle eines anderen Zvieri, ab: frühester Tag dafür */
  function fuelle(w, plan, S, { mahl = 'fs', ziel = 0, pers = 1, ohneF = false, heute = -1, nicht = [], extras = [], muss = false, gr = 1, kaffee = 0, ab = 0 } = {}) {
    const out = plan.map(d => ({ ...d })), frei = { ...w, tags: [], z: [], g: [], max: 0 }, ok = r => passt(r, frei, S);
    const da = (i, k) => mahl.includes(k) && out[i].m !== null && !(k === 'f' && i === 0 && ohneF), zwing = i => Array.isArray(muss) ? muss.includes(i) : muss;
    // Was nicht mehr passt, kommt weg. Der Rest bleibt.
    out.forEach(d => { for (const k in KLEIN) if (d[k] && !(by(d[k]) && ok(by(d[k])))) delete d[k]; });
    const pool = k => R.filter(r => r.kat === KLEIN[k] && !r.fertig && !nicht.includes(r.id) && ok(r)), P = { f: pool('f'), s: pool('s') };
    // Der Protein-Kaffee kommt etwa jeden zweiten bis dritten Tag, nie an zwei Tagen nacheinander, am ehesten dort, wo Zmittag und Znacht schon viel Eiweiss haben
    if (KAFFEE && kaffee && (kaffee > 1 || mahl.includes('s')) && !nicht.includes(KAFFEE.id) && ok(KAFFEE)) {
      const tage = out.map((d, i) => i).filter(i => i >= ab && out[i].m !== null), hatK = i => !!out[i] && out[i].s === KAFFEE.id, offen = tage.filter(i => kaffee > 1 || out[i].s === undefined || zwing(i) && !out[i].s);
      let n = Math.max(tage.length > 1 || kaffee > 1 ? 1 : 0, Math.floor(tage.length * .4 + S.rnd())) - tage.filter(hatK).length;
      for (; n > 0; n--) { const a = offen.filter(i => !hatK(i - 1) && !hatK(i) && !hatK(i + 1)).map(i => [ewVon(out, i, 'm') + ewVon(out, i, 'a') + S.rnd() * 14, i]).sort((x, y) => y[0] - x[0]); if (!a.length) break; out[a[0][1]].s = KAFFEE.id; }
    }
    out.forEach((d, i) => {
      const fehlt = ['f', 's'].filter(k => da(i, k) && !d[k] && (zwing(i) || d[k] !== null)); if (!fehlt.length) return;
      const m0 = bedarf(out, extras, pers, gr), haupt = [d.m === '' ? by(out[i - 1].a) : by(d.m), by(d.a)], eier0 = eierIn(haupt[0]) + eierIn(haupt[1]), basis = ewVon(out, i, 'm') + ewVon(out, i, 'a');
      const soll = ziel * (da(i, 'f') ? 1 : .75), gestern = out[i - 1] || {}, vor = out[i - 2] || {}, morgen = out[i + 1] || {}, weg = k => P[k].length > 3 ? [gestern[k], morgen[k]] : [];
      const einzel = (r, k) => {
        // Für mehrere Tage: ist noch etwas da, wird es zuerst gegessen. Neu machen lohnt sich nur, wenn die Hälfte auch gegessen wird.
        let kosten, rest = false, tage = 1;
        if (r.batch) {
          rest = gemacht(out.map((x, j) => j < i ? x : j === i ? { [k]: r.id } : {}), k, pers)[i] === 2; for (let j = i + 1; j < out.length && j < i + (r.tags.includes('haltbar') ? 7 : 4); j++) if (da(j, k) && !out[j][k]) tage++;
          tage = Math.min(tage, reicht(r, pers)); if (!rest && tage * pers < r.batch / 2) return null; kosten = rest ? 0 : mehr(r, m0, pers) / tage;
        } else { if (weg(k).includes(r.id)) return null; kosten = mehr(r, m0, pers); }
        if (r.wart && i === heute && !r.batch) return null;
        return -Math.log(-Math.log(S.rnd() * .9998 + .0001)) * .7 - kosten / Math.sqrt(pers) * (w.cheap ? 1.2 : .8) - (rest ? 0 : r.min / tage / 25) + treffer(r, w) * 1.5 + (S.like.includes(r.id) ? 1.5 : 0) - (S.zuletzt.includes(r.id) ? 1.2 : 0)
          + (rest ? 4 : 0) + (vor[k] === r.id && !r.batch ? .8 : 0) - (!r.batch && (gestern[k] === r.id || morgen[k] === r.id) ? 3 : 0) - (r.star >= 0 && haupt.some(h => h && h.star === r.star) ? 1.5 : 0);
      };
      const liste = k => d[k] ? [[by(d[k]), 0]] : !fehlt.includes(k) ? [[null, 0]] : [...P[k].map(r => [r, einzel(r, k)]).filter(x => x[1] !== null), ...(k === 's' && ziel && !zwing(i) ? [[null, 1.6]] : [])];
      let best = null, bp = -1e9; const F = liste('f'), Z = liste('s'), haelt = r => r ? r.ing.filter(([x, q]) => q > 0 && HAUPTSACHE.test(I[x].pl)).map(x => x[0]) : [], hz = Z.map(([z]) => haelt(z));
      for (const [f, pf] of F.length ? F : [[null, 0]]) { const hf = haelt(f); Z.forEach(([z, pz], n) => {
        const g = basis + (f ? f.ew : 0) + (z ? ewPort(z, gr) : 0), knapp = Math.max(0, soll - g), viel = ziel ? Math.max(0, g - soll - 12) : 0, eier = eier0 + eierIn(f) + eierIn(z);
        const p = pf + pz - (knapp / 6) ** 2 - knapp / 8 - viel / 8 - Math.max(0, eier - 4) * 2 - (hz[n].some(x => hf.includes(x)) ? .8 : 0);
        if (p > bp) { bp = p; best = [f, z]; }
      }); }
      if (!best) return; if (best[0]) d.f = best[0].id; if (best[1]) d.s = best[1].id; else if (fehlt.includes('s')) d.s = null;
    });
    return out;
  }

  /* ---------- Dessert und Apéro ---------- */
  const stueckProPerson = r => r.kat === 'Apéro' ? 3 : 1.5;
  /* Menge eines Zusatzes: Personen, bei ganzen Blechen die Anzahl Bleche */
  const menge0 = (r, pers) => !r.batch ? pers : r.was === 'Portionen' ? Math.max(1, Math.ceil(pers / r.batch - .01)) : Math.max(1, Math.round(pers * stueckProPerson(r) / r.batch));
  function zusatz(was, w, n, pers, S, schon = []) {
    const used = [...schon], out = [], art = {};
    const ow = { ...w, max: was === 'Dessert' ? 0 : w.max }, wunsch = w.tags.length + w.z.length + w.g.length + w.dx.length;
    const typ = r => /Dip|Hummus|Guacamole|Tzatziki|Salsa|Aufstrich|Creme|Quark/i.test(r.n) ? 'dip' : r.tags.includes('ofen') ? 'ofen' : /Platte|Oliven|Nüsse|Kichererbsen|Chips|Edamame/i.test(r.n) ? 'knabber' : 'kalt';
    const last = by(used[used.length - 1] || '');
    for (let i = 0; i < n; i++) {
      let pool = R.filter(r => r.kat === was && !r.fertig && !used.includes(r.id) && passt(r, ow, S)); if (!pool.length) break;
      { const p = pool.filter(r => !/Limonade|Drink|punsch|Smoothie|Lassi|Heisse Schokolade/i.test(r.n) || w.g.includes(r.id) || w.dx.some(x => dessertWort(r, x))); if (p.length) pool = p; }
      if (was === 'Apéro') { if (n > 1) { const q = pool.filter(r => !art[typ(r)]); if (q.length) pool = q; } }
      const best0 = wunsch ? Math.max(...pool.map(r => treffer(r, w))) : 0; if (best0) pool = pool.filter(r => treffer(r, w) === best0);
      const pt = r => -Math.log(-Math.log(S.rnd() * .9998 + .0001)) * 1.2 + (S.like.includes(r.id) ? 2 : 0) - (S.zuletzt.includes(r.id) ? 2.5 : 0) + (r.mo !== 4095 && S.mask !== 4095 ? 1 : 0) - (wunsch ? 0 : r.min / 60 + (r.batch && r.was !== 'Portionen' && pers < 3 ? .9 : 0)) - (w.cheap ? r.cost / Math.max(1, r.batch / 4) : 0) - (last && last.kat === was && last.tags[1] === r.tags[1] ? .5 : 0);
      let best = pool[0], bp = -1e9; for (const r of pool) { const p = pt(r); if (p > bp) { bp = p; best = r; } }
      used.push(best.id); art[typ(best)] = 1; out.push({ id: best.id, n: menge0(best, pers) });
    }
    return out;
  }
  const wieViel = pers => pers < 3 ? 2 : pers < 5 ? 3 : pers < 8 ? 4 : 5;

  /* ---------- Mengen und Einkauf ---------- */
  const portion = (plan, i, k, pers) => pers * (brauchtRest(plan, i, k) ? 2 : 1);
  /* n = Personen; ganze Bleche werden aufgerundet */
  const bleche = (r, n) => Math.max(1, Math.ceil(n / r.batch - .01));
  const faktor = (r, n) => r.batch ? (r.was === 'Portionen' ? bleche(r, n) : n) : n;
  const addiere = (m, r, n, f) => { const x = f || faktor(r, n); r.ing.forEach(([z, q]) => { m[z] = (m[z] || 0) + q * x; }); };
  function bedarf(plan, extras, pers, gr = 1) {
    const m = {}; plan.forEach((d, i) => ['m', 'a'].forEach(k => d[k] && addiere(m, by(d[k]), portion(plan, i, k, pers))));
    for (const k in KLEIN) if (plan.some(d => d[k])) gemacht(plan, k, pers).forEach((x, i) => { if (x === 1) { const r = by(plan[i][k]); addiere(m, r, r.fertig ? pers / gr : pers); } });
    extras.forEach(e => addiere(m, by(e.id), e.n, e.n)); return m;
  }
  /* Kleinste sinnvolle Packungen, wie es sie im Laden gibt */
  const packCache = new Map();
  function packe(z, q) {
    const key = z.i + '|' + Math.round(q * 100); let hit = packCache.get(key); if (hit) return hit;
    if (z.offen) {
      if (z.u === 'Stk') { const c = Math.max(1, Math.ceil(q - .06)); hit = { lose: 1, n: c, q: c, chf: c * z.offen }; }
      else if (z.g) { const c = Math.max(1, Math.ceil(q / z.g - .15)); hit = { lose: 1, stk: c, q: c * z.g, chf: c * z.g / 1000 * z.offen }; }
      else { const c = Math.max(100, Math.ceil(q / 50 - .1) * 50); hit = { lose: 1, q: c, chf: c / 1000 * z.offen }; }
    } else {
      const P = z.packs, ziel = q * .95, big = P[P.length - 1].q, maxN = Math.ceil(ziel / big) + 2; let best = null;
      const geh = (i, a, n, sum, chf) => {
        if (n && sum >= ziel - 1e-6) { const w = chf + .3 * (n - 1) + sum * 1e-6; if (!best || w < best.w - 1e-9) best = { w, a: [...a], q: sum, chf }; return; }
        if (i >= P.length || n >= maxN) return;
        a[i]++; geh(i, a, n + 1, sum + P[i].q, chf + P[i].chf); a[i]--; geh(i + 1, a, n, sum, chf);
      };
      geh(0, P.map(() => 0), 0, 0, 0); hit = { a: best.a, q: best.q, chf: best.chf };
    }
    if (packCache.size > 6000) packCache.clear(); packCache.set(key, hit); return hit;
  }
  const kaufen = (z, q) => q > 0 && (z.d < 9 || z.ab && q >= z.ab) && (z.packs.length || z.offen);
  const summe = (plan, extras, pers, gr) => { const m = bedarf(plan, extras, pers, gr); let s = 0; for (const k in m) if (kaufen(I[k], m[k])) s += packe(I[k], m[k]).chf; return s; };

  const komma = x => String(x).replace('.', ',');
  const gross = (q, u) => u === 'ml' ? (q >= 1000 ? komma(q / 1000) + ' l' : komma(q / 100) + ' dl') : q >= 1000 ? komma(Math.round(q / 10) / 100) + ' kg' : q + ' g';
  const MZ = { Dose: 'Dosen', Glas: 'Gläser', Packung: 'Packungen', Bund: 'Bund', Rolle: 'Rollen', Stück: 'Stück', Knolle: 'Knollen', Staude: 'Stauden', Netz: 'Netze', Schachtel: 'Schachteln', Schale: 'Schalen', Tube: 'Tuben', Baguette: 'Baguettes', Zopf: 'Zöpfe', Brot: 'Brote', 'kleines Brot': 'kleine Brote', 'kleines Stück': 'kleine Stücke' };
  /* «1 Dose (400 g)», «2 Dosen (je 400 g)» */
  const pack = (t, n, gr) => { const m = t.match(/^(.*?) \((.*)\)$/), w = m ? m[1] : t, i = m ? m[2] : gr; return n > 1 ? n + ' ' + (MZ[w] || w) + (i ? ' (je ' + i + ')' : '') : '1 ' + w + (i ? ' (' + i + ')' : ''); };
  function packText(z, p) {
    if (p.lose) return z.u === 'Stk' ? String(p.n) : p.stk && p.stk < 7 ? p.stk + ' ' + (z.st ? p.stk > 1 ? z.st[1] : z.st[0] : 'Stück') + ' (ca. ' + gross(p.q, 'g') + ')' : 'ca. ' + gross(Math.round(p.q / 50) * 50, 'g');
    return p.a.map((n, i) => {
      if (!n) return ''; const k = z.packs[i], ca = k.ca ? 'ca. ' : '';
      if (!k.t) return z.u === 'Bund' ? n + ' Bund' : z.u === 'Stk' ? String(n * k.q) : (n > 1 ? n + ' × ' : '') + ca + gross(k.q, z.u);
      return pack(k.t, n, z.u === 'g' || z.u === 'ml' ? ca + gross(k.q, z.u) : z.u === 'Stk' && k.q > 1 && k.t !== 'Knolle' ? k.q + ' Stück' : '');
    }).filter(Boolean).reverse().join(' + ');
  }
  /* «du brauchst 100 g», nur wenn die Packung deutlich grösser ist */
  function brauchtText(z, p, q) {
    if (p.lose || q > p.q * .88) return '';
    if (z.u === 'g' || z.u === 'ml') return mengeText(q, z.u);
    if (z.u === 'Bund') return q <= .26 ? 'wenig davon' : q < .8 ? 'etwa ½ Bund' : '';
    if (z.u === 'EL') return bruch(q) + ' EL'; if (z.u === 'Stk' && z.pl !== 'Knoblauchzehen' && (p.q < 3 || q < .9)) return q < p.q - .2 ? 'etwa ' + bruch(q) + ' Stück' : ''; const c = Math.max(1, Math.ceil(q - .3)); const E = { Scheibe: ['Scheibe', 'Scheiben'], Zweig: ['Zweig', 'Zweige'], Blatt: ['Blatt', 'Blätter'], Stk: ['Stück', 'Stück'] }[z.u];
    return z.pl === 'Knoblauchzehen' ? c + (c > 1 ? ' Zehen' : ' Zehe') : c + ' ' + E[c > 1 ? 1 : 0];
  }
  const GRUPPEN = ['Gemüse und Früchte', 'Kühlregal', 'Fleisch und Fisch', 'Brot', 'Teigwaren, Dosen und Backen', 'Tiefkühler'];
  function einkauf(plan, extras, pers, gr) {
    const m = bedarf(plan, extras, pers, gr), kauf = [], vorrat = [];
    for (const k in m) {
      const z = I[k], q = m[k]; if (!kaufen(z, q)) { if (z.d === 9) vorrat.push(z.pl); continue; }
      const p = packe(z, q); kauf.push({ k: z.pl, d: z.d === 9 ? (z.pl === 'Butter' ? 1 : 4) : z.d, n: name(z, p), q: packText(z, p), need: brauchtText(z, p, q), chf: p.chf });
    }
    return { kauf, vorrat, chf: kauf.reduce((a, x) => a + x.chf, 0) };
  }
  const name = (z, p) => { const eins = z.u === 'Stk' && (z.offen ? p.n < 2 : p.q === 1), n = eins ? z.sg : z.pl; return z.pl === 'Knoblauchzehen' ? 'Knoblauch' : n.replace(/ \((Dose|tiefgekühlt)\)$/, '').replace(/ (rund|rechteckig)$/, z.pl === 'Kuchenteig rund' ? '' : ' $1'); };

  function mengeText(q, u) {
    if (u === 'g') return q >= 1000 ? komma(Math.round(q / 10) / 100) + ' kg' : (q < 20 ? Math.max(1, Math.round(q)) : Math.round(q / 5) * 5) + ' g';
    if (q >= 1000) return komma(Math.round(q / 50) / 20) + ' l'; if (q < 20) return bruch(q / 15) + ' EL';
    const f = Math.max(.25, Math.round(q / 25) / 4), g = Math.floor(f); return (g || '') + ({ .25: '¼', .5: '½', .75: '¾' }[f - g] || '') + ' dl';
  }
  function bruch(q) { const g = Math.floor(q + .06), r = q - g, B = [[0, ''], [.25, '¼'], [.333, '⅓'], [.5, '½'], [.667, '⅔'], [.75, '¾'], [1, '+']]; if (q > 8) return String(Math.round(q)); let b = B[0]; for (const x of B) if (Math.abs(x[0] - r) < Math.abs(b[0] - r)) b = x; if (b[1] === '+') return String(g + 1); return (g || '') + b[1] || '¼'; }
  const schritt = (t, n) => t.replace(/\[([\d.]+) (\w+|Stück)\]/g, (_, q, u) => (u === 'g' ? Math.round(q * n) : bruch(q * n)) + '\u00a0' + u);
  /* Menge einer Zutat im Rezept */
  function zutat(k, q) {
    const z = I[k], P = { Scheibe: ['Scheibe', 'Scheiben'], Zweig: ['Zweig', 'Zweige'], Blatt: ['Blatt', 'Blätter'], Bund: ['Bund', 'Bund'], EL: ['EL', 'EL'] }[z.u];
    if (z.u === 'g' || z.u === 'ml') {
      const st = z.g && q ? q / z.g : 0; let extra = '';
      const s2 = st < 1 ? st : Math.round(st * 2) / 2;
      if (z.st && st >= .2) extra = 'etwa ' + bruch(s2) + ' ' + z.st[s2 > 1.12 ? 1 : 0]; else if (z.g && z.d < 3 && st >= .2) extra = st < 12 ? 'etwa ' + bruch(s2) + ' Stück' : '';
      return { q: mengeText(q, z.u), n: z.pl, extra };
    }
    if (q < .2) return { q: 'wenig', n: z.u === 'Stk' ? z.sg : z.pl, extra: '' };
    if (z.u === 'Stk') { const be = z.packs[0] && z.packs[0].t.match(/^(Becher) \((.*)\)$/); return be ? { q: bruch(q) + ' ' + be[1], n: z.pl, extra: be[2] } : { q: bruch(q), n: q > 1.12 ? z.pl : z.sg, extra: '' }; }
    return { q: bruch(q) + ' ' + P[q > 1.12 ? 1 : 0], n: z.pl, extra: '' };
  }

  /* ---------- Suchen ---------- */
  R.forEach(r => { r.such = r.nn + norm(r.kat) + ' ' + r.ing.map(([k]) => norm(I[k].pl)).join(' ') + ' '; r.flach = r.nn.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u'); });
  /* f: {kat, mask: Saison oder 0, nur: Set aus 'o','v','m','f','schnell','like','foto'}, foto: Set */
  function suche(q, f, S, foto) {
    // Wer den Protein-Kaffee sucht, soll ihn zuoberst sehen
    if (/ (protein|eiweiss)\w* kaffee /.test(glatt(q))) { const a = suche1('kaffee', f, S, foto, false); return a.sort((x, y) => y.fertig - x.fertig); }
    // «high protein» oder «viel Eiweiss» im Suchfeld wirkt wie der Filter
    if (/high ?protein|protein|eiweiss/i.test(q)) { q = q.replace(/\b(viel|mit|high)\b|[- ]?protein\w*|eiweiss\w*/gi, ' '); f = { ...f, nur: new Set([...f.nur, 'prot']) }; }
    const a = suche1(q, f, S, foto, false); return a.length ? a : suche1(q, f, S, foto, true);
  }
  function suche1(q, f, S, foto, mitTags) {
    const a = glatt(q).trim().split(' ').filter(x => x && !/^(mit|und|ohne|an|auf|aus|in|im)$/.test(x)), s = a.map(x => x.length > 4 ? stamm(x) : x);
    const out = [];
    for (const r of R) {
      if (f.kat && r.kat !== f.kat) continue;
      if (f.mask && !(r.mo & f.mask) || f.nur.has('v') && r.d !== 'v' || f.nur.has('o') && r.d !== 'o' && r.d !== 'v' || f.nur.has('schnell') && r.min + r.wart > 20 || f.nur.has('like') && !S.like.includes(r.id) || f.nur.has('foto') && !foto.has(r.id) || f.nur.has('prot') && !r.prot) continue;
      if ((f.nur.has('m') || f.nur.has('f')) && !(f.nur.has('m') && r.d === 'm' || f.nur.has('f') && r.fisch)) continue;
      let p = 0, ok = true;
      for (const x of s) {
        if (/^snacks?$/.test(x)) { if (r.kat === 'Zvieri' || r.kat === 'Apéro') { p += r.kat === 'Zvieri' ? 2 : 1; continue; } ok = false; break; } if (/^vegetaris/.test(x)) { if (r.d === 'v' || r.d === 'o') continue; ok = false; break; } if (/^vegan/.test(x)) { if (r.d === 'v') { p += r.nn.includes('vegan') ? 1 : 0; continue; } ok = false; break; }
        const g = Object.keys(GEB).find(k => k.length > 3 && x.startsWith(stamm(k))); if (g && !r.haupt && GEB[g].test(r.n)) { p += 3; continue; }
        const st = !/^älpler/.test(x) && TAG.find(([t, k]) => /^(asia|indisch|mex|ital|griech|orient|schweiz|scharf|cremig|hülsen|süss)$/.test(t) && k.test(x)); if (st) { if (r.tags.includes(st[0]) || r.nn.includes(x)) { p += r.nn.includes(x) ? 3 : 1; continue; } ok = false; break; }
        const i = r.nn.indexOf(' ' + x); if (i === 0) p += 6; else if (i > 0) p += 4; else if (x.length > 3 && r.nn.includes(x)) p += 3; else if (x.length > 3 && r.flach.includes(x.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u'))) p += 2; else if (r.such.includes(' ' + x)) p += 1; else if (x.length > 3 && r.such.includes(x)) p += .5; else { const tg = mitTags && TAG.find(([, k]) => k.test(x)); if (tg && r.tags.includes(tg[0])) p += .7; else { ok = false; break; } } }
      if (ok) out.push([p, r]);
    }
    // Mit gewählter Saison zuerst, was nur dann Saison hat
    const imJahr = r => f.mask && r.mo === 4095 ? 1 : 0;
    // Mit «High Protein» zuerst, was am meisten Eiweiss hat
    const ew = f.nur.has('prot') ? (a, b) => b.ew - a.ew : (a, b) => imJahr(a) - imJahr(b);
    return out.sort((x, y) => y[0] - x[0] || ew(x[1], y[1]) || x[1].n.localeCompare(y[1].n, 'de')).map(x => x[1]);
  }

  W.Logik = { I, R, by, KAFFEE, MAHL, MNAME, KLEIN, kern, tagesziel, portionen, ewVon, tagEw, ganzerTag, schnitt, ewHaupt, gemacht, reicht, fuelle, eiweissreich, genugEiweiss, norm, lies, leerW, treffer, passt, hat, L, maske, MON, monateText, ids, baue, heile, aendere, waehle, guenstiger, brauchtRest, zusatz, wieViel, menge0, stueckProPerson, portion, bleche, faktor, bedarf, packe, packText, einkauf, summe, zutat, schritt, bruch, mengeText, suche, NAME, GRUPPEN, kats: D.kats, ohneSaison, mehr, TAG, trifft, schoen, stand: D.stand };
})(typeof window !== 'undefined' ? window : globalThis);
