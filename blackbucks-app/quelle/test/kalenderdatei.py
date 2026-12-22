# Termine in den eigenen Kalender: einzeln beim geöffneten Training oder Event, mehrere unter Kalender → Download.
# Computer: Datei. Android: Google Kalender oder Datei.
# iPhone (ab Schritt 16): «Apple Kalender». Die App legt die Datei in den eigenen Ordner im Speicher «kalender» und zeigt einen Link, der 10 Minuten gilt.
from gemeinsam import *
import re,time,urllib.parse,urllib.request,urllib.error
nah=urllib.request.build_opener(urllib.request.ProxyHandler({})) # direkt zum Test-Server, ohne Proxy
def lines(s): return re.sub(r'\r\n ','',s).split('\r\n')
def events(s):
    out=[];cur=None
    for l in lines(s):
        if l=='BEGIN:VEVENT': cur={}
        elif l=='END:VEVENT': out.append(cur);cur=None
        elif cur is not None and ':' in l: k,v=l.split(':',1);cur[k]=v
    return out
def gut(s): # Aufbau, Zeilenenden und höchstens 75 Bytes pro Zeile
    return s.startswith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') and s.endswith('END:VCALENDAR\r\n') and all(len(l.encode())<=75 for l in s.split('\r\n')) and '\n' not in s.replace('\r\n','')
def datei(g,klick):
    with g.expect_download() as d: klick()
    return open(d.value.path(),encoding='utf-8',newline='').read(),d.value.suggested_filename
Z=lambda q:sql(f"select to_char(({q}) at time zone 'UTC','YYYYMMDD\"T\"HH24MI\"00Z\"')")
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
ANDROID='Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
def handy(b,ua):
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',user_agent=ua,accept_downloads=True)
    c.route('https://calendar.google.com/**',lambda r:r.fulfill(status=200,body='ok'))
    g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); return g
with sync_playwright() as p:
    b=browser(p); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    m=phone(b); reg(m,'m@x.ch','Peter Test','7')
    sql("""insert into public.events (kind, teams, team, title, place, starts_at, about, signup_until) values
      ('gameday', '{black}', 'black', 'Gameday Bern', 'Allmend, Bern', ((current_date + 5) + time '10:00') at time zone 'Europe/Zurich', 'Treffpunkt 9:00; Flags, Trikot und Wasser mitnehmen. Mehr dazu in der Gruppe. Bitte pünktlich sein, wir spielen um den Pokal.', current_date + 3),
      ('event', null, null, 'Ganzer Tag ohne Zeit', 'Bern', ((current_date + 6) + time '00:00') at time zone 'Europe/Zurich', '', null),
      ('weekend', '{black}', 'black', 'Trainingsweekend', 'Tenero', ((current_date + 8) + time '18:00') at time zone 'Europe/Zurich', '', null),
      ('event', '{black}', 'black', 'Abgesagtes Fest', 'Bern', ((current_date + 9) + time '19:00') at time zone 'Europe/Zurich', '', null),
      ('event', '{white}', 'white', 'Nur für White', 'Bern', ((current_date + 10) + time '19:00') at time zone 'Europe/Zurich', '', null);
      update public.events set last_day = current_date + 10 where title = 'Trainingsweekend';
      update public.events set cancelled = true where title = 'Abgesagtes Fest';
      insert into public.events (kind, title, place, starts_at, link) values ('ref', 'Refkurs Level 1', 'Olten', ((current_date + 12) + time '09:00') at time zone 'Europe/Zurich', 'https://a.ch/kurs?id=1&b=2')""")
    tick(m)
    # ---- Training: «Wer kommt?» öffnen, dann «In meinen Kalender» ----
    tab(m,'training'); t1=m.locator('[data-who]').first.get_attribute('data-who'); m.locator('[data-who]').first.click(); m.wait_for_timeout(300)
    ok('Training geöffnet: «In meinen Kalender»',m.locator(f'[data-ical="t{t1}"]').count()==1); snap(m,'kd_training')
    s,f=datei(m,lambda:m.click(f'[data-ical="t{t1}"]')); e=events(s)
    ok('Datei für den Kalender, sauber aufgebaut',gut(s) and f=='Training-Team-Black.ics' and len(e)==1,(f,s[:300]))
    e=e[0]; ok('Training: Titel, Ort, Zeit wie in der App',e['SUMMARY']=='Training Team Black' and e['LOCATION']=='Sportplatz Neufeld' and e['DTSTART']==Z(f"select starts_at from public.trainings where id={t1}") and e['DTEND']==Z(f"select ends_at from public.trainings where id={t1}") and e['UID']==f't{t1}@blackbucks-app',e)
    ok('mit Anmeldeschluss, ohne Link (das iPhone zeigte ihn unter «Ort»)','An- und abmelden in der Blackbucks App bis' in e['DESCRIPTION'] and 'URL' not in e and 'URL:' not in s)
    # ---- Events ----
    tab(m,'kalender'); ev=lambda t:sql(f"select id from public.events where title='{t}'")
    def oeffne(t):
        i=ev(t); m.locator(f'[data-ev="{i}"]').first.click(); m.wait_for_timeout(250); return i
    g=oeffne('Gameday Bern'); ok('Event geöffnet: «In meinen Kalender»',m.locator(f'[data-ical="e{g}"]').count()==1); snap(m,'kd_event',True)
    s,f=datei(m,lambda:m.click(f'[data-ical="e{g}"]')); e=events(s)[0]
    ok('Event mit Zeit: 2 Stunden, Text mit Zeichen sauber',gut(s) and e['SUMMARY']=='Gameday Bern' and e['DTSTART']==Z(f"select starts_at from public.events where id={g}") and e['DTEND']==Z(f"select starts_at + interval '2 hours' from public.events where id={g}") and 'Treffpunkt 9:00\\; Flags\\, Trikot' in e['DESCRIPTION'] and e['LOCATION']=='Allmend\\, Bern',e)
    ok('lange Zeilen umgebrochen',any(l.startswith(' ') for l in s.split('\r\n')))
    a=oeffne('Ganzer Tag ohne Zeit'); s,f=datei(m,lambda:m.click(f'[data-ical="e{a}"]')); k=[l for l in lines(s) if l.startswith('DTSTART') or l.startswith('DTEND')]
    ok('ohne Zeit: ganztägig',k==['DTSTART;VALUE=DATE:'+sql("select to_char(current_date + 6,'YYYYMMDD')"),'DTEND;VALUE=DATE:'+sql("select to_char(current_date + 7,'YYYYMMDD')")],k)
    w=oeffne('Trainingsweekend'); s,f=datei(m,lambda:m.click(f'[data-ical="e{w}"]')); k=[l for l in lines(s) if l.startswith('DTSTART') or l.startswith('DTEND')]
    ok('mehrere Tage: ganztägig bis und mit dem letzten Tag, Beginn im Text',k==['DTSTART;VALUE=DATE:'+sql("select to_char(current_date + 8,'YYYYMMDD')"),'DTEND;VALUE=DATE:'+sql("select to_char(current_date + 11,'YYYYMMDD')")] and 'Beginn: 18:00' in events(s)[0]['DESCRIPTION'],k)
    x=oeffne('Abgesagtes Fest'); ok('abgesagt: kein Kalender-Knopf',m.locator(f'[data-ical="e{x}"]').count()==0)
    # ---- Download: alle kommenden Termine, angewählt ----
    m.click('#seg-download'); m.wait_for_selector('#dl-go'); n0=m.locator('[data-dl]').count()
    tr=int(sql("select count(*) from public.trainings where starts_at > now() and decision is distinct from 'abgesagt' and 'black' = any (teams)"))
    ok('Download: Trainings, Events und Refkurse, alle angewählt',n0==tr+4 and m.locator('[data-dl]:checked').count()==n0 and 'Nur für White' not in main(m) and 'Abgesagtes Fest' not in main(m) and f'{n0} Termine in den Kalender' in m.inner_text('#dl-go'),(n0,tr)); snap(m,'kd_download',True)
    m.click('#dla-t'); m.wait_for_timeout(200); ok('Trainings alle abgewählt',m.locator('[data-dl^="t"]:checked').count()==0 and '4 Termine in den Kalender' in m.inner_text('#dl-go') and m.inner_text('#dla-t')=='Alle anwählen')
    m.locator(f'label:has([data-dl="e{a}"])').click(); m.wait_for_timeout(200); ok('ein Event abgewählt','3 Termine in den Kalender' in m.inner_text('#dl-go'))
    s,f=datei(m,lambda:m.click('#dl-go')); e=events(s)
    ok('Datei mit den angewählten Terminen',gut(s) and f=='Blackbucks-Termine.ics' and sorted(x['UID'] for x in e)==sorted([f'e{g}@blackbucks-app',f'e{w}@blackbucks-app',f"e{ev('Refkurs Level 1')}@blackbucks-app"]) and [x['DESCRIPTION'] for x in e if x['SUMMARY']=='Refkurs Level 1']==['Anmeldung: https://a.ch/kurs?id=1&b=2'] and 'URL:' not in s,[x.get('SUMMARY') for x in e])
    m.click('#dla-e'); m.wait_for_timeout(150); ok('teilweise angewählt: «Alle anwählen» wählt alle',m.locator('section[aria-labelledby="dlh-e"] [data-dl]:checked').count()==3 and m.inner_text('#dla-e')=='Alle abwählen')
    m.click('#dla-e'); m.click('#dla-k'); m.wait_for_timeout(200); ok('nichts angewählt: Knopf aus',m.is_disabled('#dl-go') and m.locator('[data-dl]:checked').count()==0)
    m.click('#dla-t'); m.wait_for_timeout(200); s,f=datei(m,lambda:m.click('#dl-go')); ok('alle Trainings auf einmal',len(events(s))==tr and gut(s))
    # ---- iPhone: «Apple Kalender». Erst wird die Datei bereitgelegt, dann ist die Zeile ein Link auf die eigene Datei ----
    me=sql("select id from auth.users where email='m@x.ch'"); ordner=lambda:sql(f"select string_agg(name, ',' order by name) from storage.objects where bucket_id='kalender' and name like '{me}/%'") or ''
    def holen(href):
        r=nah.open(href,timeout=10); return r.headers.get('content-type'),r.read().decode('utf-8')
    i_=handy(b,IOS); login(i_,'m@x.ch'); tab(i_,'kalender'); i_.locator(f'[data-ev="{g}"]').first.click(); i_.wait_for_timeout(250)
    def langsam(r): time.sleep(0.8); r.continue_()
    i_.route('**/storage/v1/object/kalender/**',langsam); i_.click(f'[data-ical="e{g}"]'); i_.wait_for_selector('#sheet')
    ok('iPhone: zuerst «Wird vorbereitet …», noch kein Link',i_.locator('button#cal-apple:disabled').count()==1 and 'Wird vorbereitet' in i_.inner_text('#sheet') and i_.locator('a#cal-apple').count()==0)
    i_.wait_for_selector('a#cal-apple'); i_.unroute('**/storage/v1/object/kalender/**'); t=i_.inner_text('#sheet'); href=i_.get_attribute('a#cal-apple','href'); snap(i_,'kd_ios_sheet')
    ok('iPhone: nur «Apple Kalender», kein Google, keine Datei',all(x in t for x in ['In meinen Kalender','Apple Kalender','Öffnet den Termin in deinem Kalender']) and 'Google' not in t and 'Kalender-Datei' not in t,t)
    q=urllib.parse.parse_qs(urllib.parse.urlparse(href).query); exp=int(q['token'][0].split('.')[0])
    ok('Link auf die eigene Datei im Speicher, gilt 10 Minuten',href.startswith(f'{B}storage/v1/object/sign/kalender/{me}/') and href.endswith('.ics?token='+q['token'][0]) and abs(exp-time.time()-600)<30 and i_.get_attribute('a#cal-apple','target') is None,href)
    typ,s=holen(href); e=events(s)
    ok('die Datei: Kalender-Typ, sauber aufgebaut, der Termin',typ=='text/calendar' and gut(s) and len(e)==1 and e[0]['SUMMARY']=='Gameday Bern' and e[0]['UID']==f'e{g}@blackbucks-app',(typ,s[:200]))
    eins=ordner(); ok('genau eine Datei im eigenen Ordner',eins.count(',')==0 and eins.startswith(me+'/') and eins.endswith('.ics'),eins)
    i_.route('**/storage/v1/object/sign/**',lambda r:r.fulfill(status=204,body='')); i_.click('a#cal-apple'); i_.wait_for_timeout(1000)
    ok('Tipp auf «Apple Kalender»: das Fenster in der App schliesst sich',i_.locator('#sheet').count()==0 and 'Kalender' in i_.inner_text('h1'))
    i_.unroute('**/storage/v1/object/sign/**')
    # ging es nicht: nochmals versuchen
    i_.route('**/storage/v1/object/kalender/**',lambda r:r.fulfill(status=500,body='{"statusCode":"500","error":"x","message":"x"}',headers={'content-type':'application/json'}))
    i_.click(f'[data-ical="e{g}"]'); i_.wait_for_selector('#sheet [data-k="nochmals"]')
    ok('iPhone: ging es nicht, steht es da, mit nochmals versuchen','Das ging nicht' in i_.inner_text('#sheet') and i_.locator('a#cal-apple').count()==0)
    i_.unroute('**/storage/v1/object/kalender/**'); i_.click('#sheet [data-k="nochmals"]'); i_.wait_for_selector('a#cal-apple'); ok('nochmals: jetzt klappt es',i_.locator('#sheet').count()==1)
    href1=i_.get_attribute('a#cal-apple','href'); i_.click('#sheet [data-close]')
    # mehrere unter Download
    i_.click('#seg-download'); i_.wait_for_selector('#dl-go'); ok('iPhone: Hinweis «Alle hinzufügen», nichts zu Samsung','Alle hinzufügen' in main(i_) and 'Samsung' not in main(i_)); snap(i_,'kd_ios_download')
    box=i_.locator('.dlbar').bounding_box(); nav=i_.locator('#nav').bounding_box()
    ok('Knopf unten: auf weissem Grund über die ganze Breite, direkt über den Reitern',i_.evaluate("getComputedStyle(document.querySelector('.dlbar')).backgroundColor")=='rgb(255, 255, 255)' and box['x']<=0.5 and abs(box['width']-390)<1 and abs(box['y']+box['height']-nav['y'])<1.5,(box,nav))
    i_.click('#dl-go'); i_.wait_for_selector('a#cal-apple'); href=i_.get_attribute('a#cal-apple','href'); typ,s=holen(href)
    ok('iPhone: alle Termine in einer Datei',f'Öffnet die {n0} Termine in deinem Kalender' in i_.inner_text('#sheet') and len(events(s))==n0 and gut(s),(n0,len(events(s))))
    neu1=ordner(); ok('die alte Datei ist weg, nur die neue liegt im Ordner',neu1.count(',')==0 and neu1 in href and neu1!=eins,neu1)
    try: nah.open(href1,timeout=10); alt='noch da'
    except urllib.error.HTTPError as x: alt=x.code
    ok('der alte Link geht nicht mehr',alt in (400,404),alt)
    i_.click('#sheet [data-close]')
    # vor Schritt 16 gibt es den Speicher nicht: ein Hinweis statt eines Fehlers. Ab Schritt 23 lehnt die Datenbank ältere Texte ab (riegel.py).
    if not schritt23():
        step('15-kontakt',nur=True); i_.reload(); drin(i_); tab(i_,'kalender'); i_.click('#seg-download'); i_.wait_for_selector('#dl-go'); i_.click('#dl-go'); i_.wait_for_selector('#sheet')
        ok('vor Schritt 16: Hinweis, kein Link','Schritt 16' in i_.inner_text('#sheet') and i_.locator('#cal-apple').count()==0)
        step('16-kalender',nur=True); i_.click('#sheet [data-close]')
    # ---- Android: Google Kalender oder Datei ----
    d=handy(b,ANDROID); login(d,'m@x.ch'); tab(d,'kalender'); d.locator(f'[data-ev="{g}"]').first.click(); d.wait_for_timeout(250); d.click(f'[data-ical="e{g}"]'); d.wait_for_selector('#sheet')
    ok('Android: Auswahl Google Kalender oder Datei','Google Kalender' in d.inner_text('#sheet') and 'Kalender-Datei' in d.inner_text('#sheet')); snap(d,'kd_android')
    with d.context.expect_page() as neu: d.click('#sheet [data-k="google"]')
    u=urllib.parse.urlparse(neu.value.url); q=urllib.parse.parse_qs(u.query)
    ok('Google Kalender: ausgefüllter Termin',u.netloc=='calendar.google.com' and q['action']==['TEMPLATE'] and q['text']==['Gameday Bern'] and q['location']==['Allmend, Bern'] and q['dates']==[Z(f"select starts_at from public.events where id={g}")+'/'+Z(f"select starts_at + interval '2 hours' from public.events where id={g}")],q)
    neu.value.close(); d.click(f'[data-ical="e{g}"]'); d.wait_for_selector('#sheet')
    s,f=datei(d,lambda:d.click('#sheet [data-k="datei"]')); ok('Android: Datei',events(s)[0]['SUMMARY']=='Gameday Bern' and 'Öffne die Datei' in toast(d))
    d.click('#seg-download'); d.wait_for_selector('#dl-go'); ok('Android: Hinweis zu Samsung und Google beim Download','Samsung Kalender' in main(d) and 'calendar.google.com' in main(d))
    tab(m,'kontakt'); m.click('#profil'); m.wait_for_selector('[data-ds]'); m.click('[data-ds]'); m.wait_for_selector('#sheet')
    ok('Datenschutz nennt den Kalender, auch den Ordner für das iPhone','In den Kalender:' in m.inner_text('#sheet') and 'an Google' in m.inner_text('#sheet') and 'eigenen Ordner bei Supabase' in m.inner_text('#sheet') and '10 Minuten' in m.inner_text('#sheet'))
    ok('keine Fehler im Browser',not errs,errs)
