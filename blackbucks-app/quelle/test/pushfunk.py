# Schritt 14: die Funktion «push», so wie sie bei Supabase läuft (mit Deno). Sie holt die fälligen Nachrichten, verschlüsselt sie
# für jedes Handy und meldet zurück, welche Handys es nicht mehr gibt. Ein Ersatz-Push-Dienst prüft Unterschrift und Verschlüsselung.
from gemeinsam import *
import json,time,urllib.request,urllib.error,signal
Q=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PP=int(os.environ.get('PORT','8124'))+40; DP=PP+1
env={**os.environ,'NO_PROXY':'127.0.0.1','no_proxy':'127.0.0.1'}
get=lambda p:json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{PP}{p}')))
def call(k):
    q=urllib.request.Request(f'http://127.0.0.1:{DP}/',data=b'{}',method='POST',headers={'x-push-key':k,'content-type':'application/json'})
    try:
        r=urllib.request.urlopen(q,timeout=60);return r.status,json.load(r)
    except urllib.error.HTTPError as e: return e.code,e.read().decode()
dienst=subprocess.Popen(['node',Q+'/test/pushdienst.mjs'],env={**env,'PUSHPORT':str(PP)})
deno=subprocess.Popen([Q+'/node_modules/.bin/deno','run','--node-modules-dir=none','--allow-net','--allow-env','--allow-read','--allow-sys','--no-prompt',Q+'/supabase/push.ts'],
    env={**env,'SUPABASE_DB_URL':f'postgres://postgres@127.0.0.1:{os.environ["PGPORT"]}/postgres','DENO_SERVE_ADDRESS':f'tcp:127.0.0.1:{DP}','DENO_NO_UPDATE_CHECK':'1',
         'DENO_DIR':'/tmp/deno-blackbucks','DENO_CERT':os.path.expanduser('~/.ccr/ca-bundle.crt')})
try:
    for _ in range(120):
        try: urllib.request.urlopen(f'http://127.0.0.1:{PP}/log',timeout=2); call('x'); break
        except Exception: time.sleep(1)
    # Trainings der nächsten zwei Tage absagen: sonst käme je nach Uhrzeit (11 bis 12 Uhr) eine echte Erinnerung dazu
    sql("update public.trainings set decision = 'abgesagt' where starts_at < now() + interval '2 days'")
    A,Bb,C='00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-0000000000c3'
    sql(f"""insert into auth.users (id, email) values ('{A}', 'anna@x.ch'), ('{Bb}', 'ben@x.ch'), ('{C}', 'cleo@x.ch');
      insert into public.profiles (id, name, first_name, number, team, teams, role) values ('{A}', 'Anna Black', 'Anna', 1, 'black', '{{black}}', 'mitglied'),
        ('{Bb}', 'Ben Weiss', 'Ben', 2, 'white', '{{white}}', 'mitglied'), ('{C}', 'Cleo Gesperrt', 'Cleo', 3, 'black', '{{black}}', 'mitglied');
      update public.profiles set blocked_at = now() where id = '{C}';""")
    key=sql("select cron_key from private.push_config")
    ok('ohne den richtigen Schlüssel: nichts',call('0'*64)[0]==403 and call('kaputt')[0]==403 and sql("select vapid_public is null from private.push_config")=='t')
    st,r=call(key); pub=sql("select vapid_public from private.push_config")
    ok('erster Aufruf legt die VAPID-Schlüssel an',st==200 and r=={'sent':0,'gone':0,'failed':0} and len(pub)==87 and pub[0]=='B',(st,r))
    ok('der private Teil bleibt in der Datenbank',json.loads(sql("select vapid_private from private.push_config")).get('d') is not None and 'vapid_private' not in sql("select public.push_state('x')::text"))
    st,r=call(key); ok('zweiter Aufruf: dieselben Schlüssel',st==200 and sql("select vapid_public from private.push_config")==pub)
    # Handys: Anna hat zwei und ein altes, das es nicht mehr gibt. Ben ist in Team White, Cleo gesperrt.
    for uid,dev in ((A,'a1'),(A,'a2'),(A,'weg1'),(Bb,'b1'),(C,'c1')):
        d=get('/neu/'+dev); sql(f"insert into private.push_subs (user_id, endpoint, p256dh, auth) values ('{uid}', '{d['endpoint']}', '{d['p256dh']}', '{d['auth']}')")
    sql(f"""insert into private.push_queue (user_id, title, body) values ('{A}', 'Blackbucks App', 'Test mit Umlaut äöü und «Zeichen»');
      insert into public.events (kind, teams, team, title, place, starts_at, push_at, push_text) values ('event', '{{black}}', 'black', 'Grillabend', 'Neufeld', now() + interval '3 days', now() - interval '1 minute', 'Bring Grillgut mit!');""")
    ok('fällig',sql("select private.push_due()")=='t')
    st,r=call(key); log=get('/log')
    ok('verschickt: Anna zweimal je zwei, das alte Handy zweimal weg',st==200 and r=={'sent':4,'gone':2,'failed':0},(st,r))
    good=[e for e in log if 'inhalt' in e]; ok('Ersatz-Dienst: Unterschrift und Verschlüsselung stimmen',len(good)==4 and not [e for e in log if e.get('fehler')],log)
    ok('mit dem öffentlichen Schlüssel aus der Datenbank, aes128gcm, dringend',all(e['key']==pub and e['encoding']=='aes128gcm' and e['urgency']=='high' for e in good))
    texte=sorted((e['id'],e['inhalt']['title'],e['inhalt']['body'],e['inhalt']['url']) for e in good)
    ok('Inhalt richtig, mit Umlauten',texte==sorted([(d,'Blackbucks App','Test mit Umlaut äöü und «Zeichen»','https://daveryser.github.io/Claude/blackbucks-app/') for d in ('a1','a2')]+[(d,'Grillabend' if MIT15 else 'Blackbucks App | Grillabend','Bring Grillgut mit!','https://daveryser.github.io/Claude/blackbucks-app/') for d in ('a1','a2')]),texte)
    ok('Lebensdauer: Test eine Stunde, Event zwölf',sorted({e['ttl'] for e in good})==['3600','43200'])
    ok('Ben (White) und Cleo (gesperrt) nichts',not [e for e in log if e['id'] in ('b1','c1')])
    ok('altes Handy gelöscht, die anderen gemerkt',sql("select string_agg(right(endpoint, 4) || '=' || (ok_at is not null), ',' order by endpoint) from private.push_subs where user_id = '"+A+"'")=='h/a1=true,h/a2=true')
    get('/leer'); st,r=call(key); ok('nochmals: nichts mehr',st==200 and r=={'sent':0,'gone':0,'failed':0} and get('/log')==[],(st,r))
    sql(f"insert into private.push_queue (user_id, title, body) values ('{Bb}', 'Blackbucks App', 'x')"); sql("update private.push_config set vapid_public = vapid_public")
    get('/leer'); st,r=call(key); ok('Ben bekommt seine Testnachricht',r['sent']==1 and [e['id'] for e in get('/log')]==['b1'])
finally:
    for pr in (deno,dienst): pr.send_signal(signal.SIGTERM)
