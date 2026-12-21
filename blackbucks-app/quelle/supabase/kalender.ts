// Ab Datenbank-Schritt 22 nicht mehr gebraucht: Das Abo kommt direkt aus der Datenbank (public.kalender), weil Supabase den Kalender hier nicht durchliess.
// Blackbucks App, Funktion «kalender»: das Kalender-Abo. Der Kalender auf dem Handy holt hier mit seinem geheimen Link die Termine,
// immer wieder von selbst. So bleiben neue, verschobene und abgesagte Termine aktuell. Ab Schritt 18 auch die eigenen Ref-Einsätze.
// Einrichten: In Supabase links «Edge Functions», dann «Deploy a new function» und «Via Editor».
// Als Namen «kalender» eingeben, alles hier einfügen und «Deploy function» drücken. Danach bei der Funktion «Verify JWT» ausschalten,
// denn ein Kalender meldet sich nicht an. Ohne gültigen Link gibt die Funktion nichts heraus. Welche Termine, entscheidet die Datenbank.
import postgres from 'npm:postgres@3.4.5';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 20 });

type Training = { id: number; teams: string[]; place: string; starts_at: string; ends_at: string; closes_at: string; cancelled: boolean };
type Event = { id: number; title: string; place: string; starts_at: string; last_day: string | null; about: string | null; cancelled: boolean };
type Ref = { id: number; title: string; place: string; starts_at: string; ends_at: string; games: { at: string; name: string; pos: number; answer: boolean | null }[] };
type Feed = { teams: Record<string, string>; trainings: Training[]; events: Event[]; refs?: Ref[] };

// ---- wie in der App (teile/ics.js) ----
const Z = 'Europe/Zurich';
const DAY = (d: string | number | Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-CH', { timeZone: Z, ...o }).format(new Date(d)).replace(/\.$/, '');
const HM = (d: string | number | Date) => DAY(d, { hour: '2-digit', minute: '2-digit' });
const iso = (d: string | number | Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: Z, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
const kurz = (d: string) => `${DAY(d, { weekday: 'short' })} ${DAY(d, { day: 'numeric' })}. ${DAY(d, { month: 'short' })}, ${HM(d)}`;
const list = (a: string[]) => a.length < 2 ? a[0] || '' : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
const names = (keys: string[], t: Record<string, string>) => {
  const n = keys.map((k) => t[k] || k);
  return list(n.length > 1 && n.every((x) => x.startsWith('Team ')) ? n.map((x, i) => i ? x.slice(5) : x) : n);
};
const p2 = (n: number) => String(n).padStart(2, '0');
const utc = (x: string | number | Date) => { const d = new Date(x); return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}00Z`; };
const dd = (s: string) => s.replace(/-/g, '');
const plus1 = (s: string) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const txt = (s: unknown) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, (m) => '\\' + m);
// höchstens 75 Bytes pro Zeile, länger wird umgebrochen
function fold(l: string) {
  const enc = new TextEncoder(), out: string[] = []; let cur = '', n = 0;
  for (const ch of l) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}

export function ics(f: Feed) {
  const now = utc(Date.now());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Blackbucks Uni Bern//Blackbucks App//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Blackbucks', 'X-WR-TIMEZONE:Europe/Zurich', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  const ev = (uid: string, title: string, place: string, note: string, cancelled: boolean, when: string[]) => {
    L.push('BEGIN:VEVENT', `UID:${uid}@blackbucks-app`, 'DTSTAMP:' + now, ...when, 'SUMMARY:' + txt(cancelled ? 'Abgesagt: ' + title : title));
    if (place) L.push('LOCATION:' + txt(place));
    if (note) L.push('DESCRIPTION:' + txt(note));
    L.push('STATUS:' + (cancelled ? 'CANCELLED' : 'CONFIRMED'), 'END:VEVENT');
  };
  for (const t of f.trainings) {
    ev('t' + t.id, `Training ${names(t.teams, f.teams)}`.trim(), t.place,
      t.cancelled ? 'Dieses Training ist abgesagt.' : `An- und abmelden in der Blackbucks App bis ${kurz(t.closes_at)}.`, t.cancelled,
      ['DTSTART:' + utc(t.starts_at), 'DTEND:' + utc(t.ends_at)]);
  }
  // Events ohne Zeit (00:00) und solche über mehrere Tage stehen ganztägig im Kalender. Ohne Endzeit gelten 2 Stunden.
  for (const e of f.events) {
    const timed = HM(e.starts_at) !== '00:00', day = !timed || !!e.last_day, a = iso(e.starts_at);
    const note = [day && timed ? `Beginn: ${HM(e.starts_at)}` : '', e.about || '', 'Anmelden in der Blackbucks App.'].filter(Boolean).join('\n');
    ev('e' + e.id, e.title, e.place, note, e.cancelled,
      day ? ['DTSTART;VALUE=DATE:' + dd(a), 'DTEND;VALUE=DATE:' + dd(plus1(e.last_day || a))]
        : ['DTSTART:' + utc(e.starts_at), 'DTEND:' + utc(new Date(e.starts_at).getTime() + 2 * 36e5)]);
  }
  // Ref-Einsätze (ab Schritt 18): ein Termin pro Einsatz, vom ersten bis eine Stunde nach dem letzten eigenen Spiel. Abgesagte Plätze fehlen schon.
  const POS = ['Head Ref', 'Down Judge', 'Line Judge', 'Field Judge'];
  for (const r of f.refs || []) {
    const note = [...r.games.map((g) => `${g.at} ${POS[g.pos - 1] || 'Ref'}${g.name ? ` (${g.name})` : ''}${g.answer === true ? ', zugesagt' : ''}`), 'Zu- oder absagen in der Blackbucks App.'].join('\n');
    ev('r' + r.id, r.title ? `Ref-Einsatz: ${r.title}` : 'Ref-Einsatz', r.place, note, false, ['DTSTART:' + utc(r.starts_at), 'DTEND:' + utc(r.ends_at)]);
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

export async function handler(req: Request) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'GET, HEAD, OPTIONS' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('nein', { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } });
  // der Link endet mit dem geheimen Teil: …/kalender/<64 Zeichen>.ics
  const m = /\/([0-9a-f]{64})\.ics$/.exec(new URL(req.url).pathname);
  if (!m) return new Response('nicht gefunden', { status: 404 });
  const [{ feed }] = await sql`select private.abo_feed(${m[1]}) as feed`;
  if (!feed) return new Response('nicht gefunden', { status: 404 });
  return new Response(req.method === 'HEAD' ? null : ics(feed as Feed), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300', 'Content-Disposition': 'inline; filename="Blackbucks.ics"' },
  });
}

Deno.serve(handler);
