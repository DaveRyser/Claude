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
    vorne=sql("select pg_get_functiondef('private.push_claim(text)'::regprocedure) like '%Blackbucks App | %'")=='t' # bis Schritt 14 stand der Name der App im Titel
    ok('Inhalt richtig, mit Umlauten',texte==sorted([(d,'Blackbucks App','Test mit Umlaut äöü und «Zeichen»','https://daveryser.github.io/Claude/blackbucks-app/') for d in ('a1','a2')]+[(d,'Blackbucks App | Grillabend' if vorne else 'Grillabend','Bring Grillgut mit!','https://daveryser.github.io/Claude/blackbucks-app/') for d in ('a1','a2')]),texte)
    ok('Lebensdauer: Test eine Stunde, Event zwölf',sorted({e['ttl'] for e in good})==['3600','43200'])
    ok('Ben (White) und Cleo (gesperrt) nichts',not [e for e in log if e['id'] in ('b1','c1')])
    ok('altes Handy gelöscht, die anderen gemerkt',sql("select string_agg(right(endpoint, 4) || '=' || (ok_at is not null), ',' order by endpoint) from private.push_subs where user_id = '"+A+"'")=='h/a1=true,h/a2=true')
    get('/leer'); st,r=call(key); ok('nochmals: nichts mehr',st==200 and r=={'sent':0,'gone':0,'failed':0} and get('/log')==[],(st,r))
    sql(f"insert into private.push_queue (user_id, title, body) values ('{Bb}', 'Blackbucks App', 'x')"); sql("update private.push_config set vapid_public = vapid_public")
    get('/leer'); st,r=call(key); ok('Ben bekommt seine Testnachricht',r['sent']==1 and [e['id'] for e in get('/log')]==['b1'])
    # ---- Neue Anmeldung: jeder Admin mit eingeschaltetem Push erfährt es, bei jeder neuen Person (ab Schritt 24) ----
    if schritt24():
        D='00000000-0000-4000-8000-0000000000d4'; W=lambda i:f'00000000-0000-4000-8000-0000000000{i:02d}'; JEMAND='Jemand möchte dem Verein beitreten. Schau in der App unter Admin nach.'; VIELE=lambda n:f'{n} Personen warten auf deine Freigabe. Schau in der App unter Admin nach.'
        sql(f"""insert into auth.users (id, email) values ('{D}', 'dave@x.ch'); insert into public.profiles (id, name, first_name, number, team, teams, role) values ('{D}', 'Dave Test', 'Dave', 29, 'black', '{{black}}', 'globaladmin'); update public.profiles set role = 'admin' where id = '{A}';
          insert into auth.users (id, email) select ('00000000-0000-4000-8000-0000000000' || i)::uuid, 'neu' || i || '@x.ch' from generate_series(10, 19) i;""")
        for dev in ('d1','d2'): d=get('/neu/'+dev); sql(f"insert into private.push_subs (user_id, endpoint, p256dh, auth) values ('{D}', '{d['endpoint']}', '{d['p256dh']}', '{d['auth']}')")
        als=lambda uid,q:f"select set_config('request.jwt.claim.sub', '{uid}', true), set_config('request.jwt.claims', '{{\"sub\":\"{uid}\",\"role\":\"authenticated\",\"aal\":\"aal2\"}}', true); set local role authenticated; select {q}; reset role;"
        bei=lambda i:als(W(i),f"public.join_club('nur-fuer-den-test', 'Geheimer Name {i}', {i}, 'black')")
        rein=lambda *n:[ok(f'Person {i} wartet',sql('begin; '+bei(i)+' commit;').split('\n')[-3]=='wartet') for i in n]
        def raus(): # den Versand auslösen, wie es die Datenbank jede Minute macht: wer hat was bekommen?
            get('/leer'); faellig=sql("select private.push_due()"); st,r=call(key); l=get('/log'); ok('Versand ohne Fehler',st==200 and r['failed']==0 and not [e for e in l if e.get('fehler')],(st,r,l)); return faellig,sorted((e['id'],e['inhalt']['title'],e['inhalt']['body'],e['ttl']) for e in l if 'inhalt' in e)
        ADMINS=('a1','a2','d1','d2'); an=lambda text:sorted((d,'Neue Anmeldung',text,'86400') for d in ADMINS)
        rein(10); f,x=raus(); ok('erste Person: alle Handys der Admins, sonst niemand',f=='t' and x==an(JEMAND),x); ok('kein Name in der Nachricht, denn sie steht auch auf dem Sperrbildschirm','Geheim' not in json.dumps(get('/log')))
        f,x=raus(); ok('nicht zweimal für dieselbe Person',f=='f' and x==[],x)
        rein(11); f,x=raus(); ok('zweite Person gleich danach: wieder eine Nachricht',x==an(VIELE(2)),x)
        rein(12,13); f,x=raus(); ok('zwei in derselben Minute: eine Nachricht mit der richtigen Zahl',x==an(VIELE(4)),x)
        rein(14); sql("select private.aufnehmen(user_id) from private.antraege"); f,x=raus(); ok('schon freigegeben, bevor es hinausging: keine Nachricht',x==[] and sql("select count(*) from private.antraege")=='0',x)
        # Genau im Moment des Verschickens meldet sich noch jemand an: Der Versand wartet kurz und zählt die Person mit.
        rein(15); zu=subprocess.Popen(['su','postgres','-c',f'psql -X -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -At -f -'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        zu.stdin.write('begin; '+bei(16)+' select pg_sleep(4); commit;'); zu.stdin.close()
        for _ in range(100):
            if sql("select count(*) from pg_stat_activity where query like '%pg_sleep(4)%' and pid <> pg_backend_pid()")=='1': break
            time.sleep(.05)
        t=time.time(); f,x=raus(); ok('Anmeldung genau während dem Versand: geht nicht vergessen',x==an(VIELE(2)) and time.time()-t>1 and zu.wait()==0,(round(time.time()-t,1),x))
        f,x=raus(); ok('danach ist nichts offen',f=='f' and x==[],x)
finally:
    for pr in (deno,dienst): pr.send_signal(signal.SIGTERM)
