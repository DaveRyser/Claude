# Schritt 17: die Funktion «kalender», so wie sie bei Supabase läuft (mit Deno). Ein Kalender holt mit dem geheimen Link die Termine ab.
from gemeinsam import *
import re,time,urllib.request,urllib.error,signal
Q=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DP=int(os.environ.get('PORT','8124'))+42
nah=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def hol(pfad,methode='GET'):
    try: r=nah.open(urllib.request.Request(f'http://127.0.0.1:{DP}{pfad}',method=methode),timeout=30); return r.status,r.headers,r.read().decode('utf-8')
    except urllib.error.HTTPError as e: return e.code,e.headers,e.read().decode('utf-8')
def link(uid,neu=False): return sql(f"set role authenticated; select set_config('request.jwt.claim.sub','{uid}',false) is null; select public.abo_link({'true' if neu else 'false'});").split('\n')[-1]
def events(s):
    out=[];cur=None
    for l in re.sub(r'\r\n ','',s).split('\r\n'):
        if l=='BEGIN:VEVENT': cur={}
        elif l=='END:VEVENT': out.append(cur);cur=None
        elif cur is not None and ':' in l: k,v=l.split(':',1);cur[k]=v
    return out
deno=subprocess.Popen([Q+'/node_modules/.bin/deno','run','--node-modules-dir=none','--allow-net','--allow-env','--allow-read','--allow-sys','--no-prompt',Q+'/supabase/kalender.ts'],
    env={**os.environ,'NO_PROXY':'127.0.0.1','no_proxy':'127.0.0.1','SUPABASE_DB_URL':f'postgres://postgres@127.0.0.1:{os.environ["PGPORT"]}/postgres','DENO_SERVE_ADDRESS':f'tcp:127.0.0.1:{DP}',
         'DENO_NO_UPDATE_CHECK':'1','DENO_DIR':'/tmp/deno-blackbucks','DENO_CERT':os.path.expanduser('~/.ccr/ca-bundle.crt')})
try:
    for _ in range(120):
        try: hol('/x'); break
        except Exception: time.sleep(1)
    A,Bb,C='00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000b2','00000000-0000-4000-8000-0000000000c3'
    sql(f"""insert into auth.users (id, email) values ('{A}', 'anna@x.ch'), ('{Bb}', 'ben@x.ch'), ('{C}', 'cleo@x.ch');
      insert into public.profiles (id, name, first_name, number, team, teams, role) values ('{A}', 'Anna Black', 'Anna', 1, 'black', '{{black}}', 'mitglied'),
        ('{Bb}', 'Ben Weiss', 'Ben', 2, 'white', '{{white}}', 'mitglied'), ('{C}', 'Cleo Gesperrt', 'Cleo', 3, 'black', '{{black}}', 'mitglied');
      insert into public.trainings (team, teams, starts_at, ends_at, place) values ('black', '{{black,white}}', ((current_date + 2) + time '17:15') at time zone 'Europe/Zurich', ((current_date + 2) + time '18:45') at time zone 'Europe/Zurich', 'Neufeld; Halle 2');
      insert into public.events (kind, teams, team, title, place, starts_at, about) values ('gameday', '{{black}}', 'black', 'Gameday Bern', 'Allmend', ((current_date + 5) + time '10:00') at time zone 'Europe/Zurich', 'Treffpunkt 9:00, Trikot mitnehmen'),
        ('hv', null, null, 'HV', 'Aula', ((current_date + 9) + time '00:00') at time zone 'Europe/Zurich', ''), ('event', '{{white}}', 'white', 'Nur White', 'Bern', ((current_date + 6) + time '19:00') at time zone 'Europe/Zurich', ''),
        ('ref', null, null, 'Refkurs', 'Olten', ((current_date + 7) + time '09:00') at time zone 'Europe/Zurich', '');
      update public.trainings set decision = 'abgesagt' where id = (select min(id) from public.trainings where 'black' = any (teams) and starts_at > now());""")
    a=link(A); c=link(C); sql(f"update public.profiles set blocked_at = now() where id = '{C}'")
    st,h,s=hol(f'/kalender/{a}.ics'); e=events(s); tit=[x['SUMMARY'] for x in e]
    ok('Abo: Kalender-Datei mit dem richtigen Typ',st==200 and h['content-type'].startswith('text/calendar') and s.startswith('BEGIN:VCALENDAR\r\n') and s.endswith('END:VCALENDAR\r\n') and all(len(l.encode())<=75 for l in s.split('\r\n')),(st,dict(h),s[:200]))
    ok('Name des Kalenders, holt jede Stunde neu','X-WR-CALNAME:Blackbucks' in s and 'REFRESH-INTERVAL;VALUE=DURATION:PT1H' in s)
    ok('Trainings und Events von Black und vom Verein, nichts von White allein, keine Refkurse','Gameday Bern' in tit and 'HV' in tit and 'Nur White' not in tit and 'Refkurs' not in tit and any(t.startswith('Training Team Black') for t in tit),tit)
    tr=[x for x in e if x['SUMMARY'].startswith('Training Team Black und White')]
    ok('gemeinsames Training: beide Teams im Titel, Ort sauber, Anmeldeschluss',len(tr)==1 and tr[0]['LOCATION']=='Neufeld\\; Halle 2' and 'An- und abmelden in der Blackbucks App bis' in tr[0]['DESCRIPTION'],tr)
    ab=[x for x in e if x['SUMMARY'].startswith('Abgesagt: Training')]
    ok('abgesagtes Training: bleibt drin, als abgesagt',len(ab)==1 and ab[0]['STATUS']=='CANCELLED' and 'abgesagt' in ab[0]['DESCRIPTION'])
    g=[x for x in e if x['SUMMARY']=='Gameday Bern'][0]; hv=[x for x in e if x['SUMMARY']=='HV'][0]
    ok('Event mit Zeit: 2 Stunden, Text sauber',g['DTSTART']==sql(f"select to_char(((current_date + 5) + time '10:00') at time zone 'Europe/Zurich' at time zone 'UTC','YYYYMMDD\"T\"HH24MI\"00Z\"')") and g['DTEND']==sql(f"select to_char(((current_date + 5) + time '12:00') at time zone 'Europe/Zurich' at time zone 'UTC','YYYYMMDD\"T\"HH24MI\"00Z\"')") and 'Treffpunkt 9:00\\, Trikot' in g['DESCRIPTION'],g)
    ok('Event ohne Zeit: ganztägig',hv.get('DTSTART;VALUE=DATE')==sql("select to_char(current_date + 9,'YYYYMMDD')") and hv.get('DTEND;VALUE=DATE')==sql("select to_char(current_date + 10,'YYYYMMDD')"),hv)
    ok('keine Namen von Personen im Abo','Anna' not in s and 'Ben' not in s and 'Cleo' not in s)
    ok('gesperrt: nichts',hol(f'/kalender/{c}.ics')[0]==404)
    ok('falscher oder kaputter Link: nichts',hol('/kalender/'+'0'*64+'.ics')[0]==404 and hol('/kalender/abc.ics')[0]==404 and hol(f"/kalender/{a}.ics'")[0]==404 and hol('/')[0]==404)
    ok('nur lesen, HEAD und OPTIONS gehen',hol(f'/kalender/{a}.ics','POST')[0]==405 and hol(f'/kalender/{a}.ics','HEAD')[0]==200 and hol(f'/kalender/{a}.ics','OPTIONS')[0]==204)
    n=link(A,True); ok('neuer Link: der alte geht nicht mehr, der neue schon',n!=a and hol(f'/kalender/{a}.ics')[0]==404 and hol(f'/kalender/{n}.ics')[0]==200)
    ok('auch ohne «/kalender» im Pfad (wie bei Supabase)',hol(f'/{n}.ics')[0]==200)
    # ab Schritt 18: die eigenen Ref-Einsätze, ohne abgesagte Plätze, ohne Namen anderer
    if sql("select to_regprocedure('public.ref_save(bigint,text,date,text,text,jsonb)') is not null")=='t':
        sql(f"""update public.profiles set blocked_at = null where id = '{C}';
          with r as (insert into private.ref_einsaetze (team, day, title, place) values ('black', current_date + 4, 'Turnier; Zürich', 'Halle, Nord') returning id),
            g as (insert into private.ref_spiele (einsatz_id, at, name) select id, x.at, x.n from r, (values (time '10:00', 'Seagulls – Lions'), (time '13:30', ''), (time '16:00', 'Final')) x(at, n) returning id, at)
          insert into private.ref_slots (spiel_id, pos, user_id, answer) select g.id, x.pos, x.u::uuid, x.a from g join (values (time '10:00', 1, '{A}', true), (time '10:00', 2, '{C}', null),
            (time '13:30', 3, '{A}', null), (time '16:00', 4, '{A}', false)) x(at, pos, u, a) on x.at = g.at;
          with r as (insert into private.ref_einsaetze (team, day, title) values ('black', current_date + 6, '') returning id), g as (insert into private.ref_spiele (einsatz_id, at) select id, '09:00' from r returning id)
          insert into private.ref_slots (spiel_id, pos, user_id) select id, 1, '{C}' from g;""")
        st,h,s=hol(f'/kalender/{n}.ics'); e=events(s); r=[x for x in e if x['UID'].startswith('r')]
        z=lambda q:sql(f"select to_char((((current_date + 4) + time '{q}') at time zone 'Europe/Zurich') at time zone 'UTC','YYYYMMDD\"T\"HH24MI\"00Z\"')")
        ok('Abo: der eigene Ref-Einsatz, vom ersten bis eine Stunde nach dem letzten eigenen Spiel',len(r)==1 and r[0]['SUMMARY']=='Ref-Einsatz: Turnier\\; Zürich' and r[0]['LOCATION']=='Halle\\, Nord'
           and r[0]['DTSTART']==z('10:00') and r[0]['DTEND']==z('14:30') and r[0]['STATUS']=='CONFIRMED',r)
        ok('Abo: Positionen, Zusage, ohne das abgesagte Spiel, ohne Namen',r[0]['DESCRIPTION']=='10:00 Head Ref (Seagulls – Lions)\\, zugesagt\\n13:30 Line Judge\\nZu- oder absagen in der Blackbucks App.' and 'Cleo' not in s,r[0]['DESCRIPTION'])
        ok('Abo: Einsätze anderer fehlen',len(r)==1)
finally:
    deno.send_signal(signal.SIGTERM)
