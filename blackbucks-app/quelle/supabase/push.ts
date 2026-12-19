// Blackbucks App, Funktion «push»: verschickt die fälligen Push-Nachrichten.
// Einrichten: In Supabase links «Edge Functions», dann «Deploy a new function» und «Via Editor».
// Als Namen «push» eingeben, alles hier einfügen und «Deploy function» drücken. Danach bei der Funktion «Verify JWT» ausschalten.
// Die Datenbank ruft sie jede Minute auf, wenn etwas fällig ist, und schickt dabei ihren eigenen Schlüssel mit.
// Ohne diesen Schlüssel macht die Funktion nichts. Die Schlüssel für die Push-Dienste erzeugt sie beim ersten Mal selbst.
import postgres from 'npm:postgres@3.4.5';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 20 });
const te = new TextEncoder();
const APP = 'https://daveryser.github.io/Claude/blackbucks-app/';
type Vapid = { pub: string; jwk: JsonWebKey };
type Msg = { sub: number; endpoint: string; p256dh: string; auth: string; title: string; body: string; tag: string; ttl: number };

const b64u = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
// Für die Typen von Deno: Bytes sind hier immer ein eigener Puffer
const bs = (x: Uint8Array) => x as unknown as BufferSource;
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey('raw', bs(ikm), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: bs(salt), info: bs(info) }, k, len * 8));
}

// RFC 8291: den Inhalt für genau ein Handy verschlüsseln (aes128gcm). Nur dieses Handy kann ihn lesen.
export async function encrypt(p256dh: string, auth: string, text: string) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const peer = await crypto.subtle.importKey('raw', bs(ua), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, mine.privateKey, 256));
  const ikm = await hkdf(secret, shared, cat(te.encode('WebPush: info\0'), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', bs(cek), 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: bs(nonce) }, key, bs(cat(te.encode(text), new Uint8Array([2])))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([as.length]), as, body);
}
// RFC 8292 (VAPID): damit der Push-Dienst weiss, dass die Nachricht von uns kommt
export async function vapid(endpoint: string, v: Vapid) {
  const part = (o: unknown) => b64u(te.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: APP });
  const key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(head)));
  return `vapid t=${head}.${b64u(sig)}, k=${v.pub}`;
}
async function newKeys(): Promise<Vapid> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return { pub: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey) };
}

export async function handler(req: Request) {
  const key = req.headers.get('x-push-key') ?? '';
  if (!/^[0-9a-f]{64}$/.test(key)) return new Response('nein', { status: 403 });
  const [{ job }] = await sql`select private.push_claim(${key}) as job`;
  if (!job) return new Response('nein', { status: 403 });
  let v: Vapid | null = job.vapid;
  if (!v) { const k = await newKeys(); [{ v }] = await sql`select private.push_set_vapid(${key}, ${k.pub}, ${JSON.stringify(k.jwk)}) as v`; }
  if (!v) return new Response('keine Schlüssel', { status: 500 });
  const list: Msg[] = job.messages || [], ok: number[] = [], gone: number[] = [];
  let failed = 0;
  for (let i = 0; i < list.length; i += 10) {
    await Promise.all(list.slice(i, i + 10).map(async (m) => {
      try {
        const body = await encrypt(m.p256dh, m.auth, JSON.stringify({ title: m.title, body: m.body, tag: m.tag, url: APP }));
        const r = await fetch(m.endpoint, {
          method: 'POST', body: bs(body),
          headers: { Authorization: await vapid(m.endpoint, v!), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(m.ttl), Urgency: 'high' },
        });
        await r.body?.cancel();
        if (r.ok) ok.push(m.sub);
        else if (r.status === 404 || r.status === 410) gone.push(m.sub);
        else { failed++; console.log('Push abgelehnt:', r.status); }
      } catch (e) { failed++; console.log('Push ging nicht:', String(e).slice(0, 120)); }
    }));
  }
  if (ok.length || gone.length) await sql`select private.push_done(${key}, ${ok}::bigint[], ${gone}::bigint[])`;
  return Response.json({ sent: ok.length, gone: gone.length, failed });
}

Deno.serve(handler);
