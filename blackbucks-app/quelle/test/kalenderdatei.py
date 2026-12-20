# Termine in den eigenen Kalender: einzeln beim geöffneten Training oder Event, mehrere unter Kalender → Download.
# Computer: Datei. iPhone: öffnet die Datei im selben Fenster (dann fragt das iPhone «Zum Kalender hinzufügen»). Android: Google Kalender oder Datei.
from gemeinsam import *
import re,urllib.parse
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
    # Links mit data: merken statt öffnen, damit die Seite bleibt (das iPhone zeigt dafür «Zum Kalender hinzufügen»)
    c.add_init_script("""(()=>{const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.href.startsWith('data:')){window.__cal={href:this.href,target:this.target,download:this.download};return;}return o.call(this);};})();""")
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
    ok('mit Anmeldeschluss und Link zur App','An- und abmelden in der Blackbucks App bis' in e['DESCRIPTION'] and e['URL'].endswith('/blackbucks-app/'))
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
    ok('Datei mit den angewählten Terminen',gut(s) and f=='Blackbucks-Termine.ics' and sorted(x['UID'] for x in e)==sorted([f'e{g}@blackbucks-app',f'e{w}@blackbucks-app',f"e{ev('Refkurs Level 1')}@blackbucks-app"]) and [x['URL'] for x in e if x['SUMMARY']=='Refkurs Level 1']==['https://a.ch/kurs?id=1&b=2'],[x.get('SUMMARY') for x in e])
    m.click('#dla-e'); m.wait_for_timeout(150); ok('teilweise angewählt: «Alle anwählen» wählt alle',m.locator('section[aria-labelledby="dlh-e"] [data-dl]:checked').count()==3 and m.inner_text('#dla-e')=='Alle abwählen')
    m.click('#dla-e'); m.click('#dla-k'); m.wait_for_timeout(200); ok('nichts angewählt: Knopf aus',m.is_disabled('#dl-go') and m.locator('[data-dl]:checked').count()==0)
    m.click('#dla-t'); m.wait_for_timeout(200); s,f=datei(m,lambda:m.click('#dl-go')); ok('alle Trainings auf einmal',len(events(s))==tr and gut(s))
    # ---- iPhone: im selben Fenster öffnen, keine Datei ----
    i_=handy(b,IOS); login(i_,'m@x.ch'); tab(i_,'kalender'); i_.locator(f'[data-ev="{g}"]').first.click(); i_.wait_for_timeout(250); i_.click(f'[data-ical="e{g}"]'); i_.wait_for_timeout(300)
    c=i_.evaluate('window.__cal'); s=urllib.parse.unquote(c['href'].split(',',1)[1]) if c else ''
    ok('iPhone: öffnet die Kalender-Datei direkt, im selben Fenster',bool(c) and c['href'].startswith('data:text/calendar;charset=utf-8,') and c['target']=='_self' and not c['download'] and events(s)[0]['SUMMARY']=='Gameday Bern' and gut(s),c and c['href'][:80])
    i_.click('#seg-download'); i_.wait_for_selector('#dl-go'); i_.click('#dl-go'); i_.wait_for_timeout(300); c=i_.evaluate('window.__cal'); s=urllib.parse.unquote(c['href'].split(',',1)[1])
    ok('iPhone: alle Termine in einer Datei',len(events(s))==n0 and 'Samsung' not in main(i_))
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
    ok('Datenschutz nennt den Kalender','In den Kalender:' in m.inner_text('#sheet') and 'an Google' in m.inner_text('#sheet'))
    ok('keine Fehler im Browser',not errs,errs)
