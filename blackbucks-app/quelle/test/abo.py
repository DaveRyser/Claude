# Version 21 mit Schritt 17: Kalender-Abo zuoberst unter Kalender → Download. iPhone: webcal-Link («Abonnieren?»). Android: Google Kalender oder Link kopieren.
from gemeinsam import *
import re,urllib.parse,urllib.request,urllib.error
IOS='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
ANDROID='Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
def handy(b,ua):
    c=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',user_agent=ua)
    c.grant_permissions(['clipboard-read','clipboard-write'],origin=B[:-1]); c.route('https://calendar.google.com/**',lambda r:r.fulfill(status=200,body='ok'))
    g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); return g
with sync_playwright() as p:
    b=browser(p); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    m=phone(b); reg(m,'m@x.ch','Peter Test','7'); me=sql("select id from auth.users where email='m@x.ch'"); tok=lambda:sql(f"select token from private.abos where user_id='{me}'")
    i_=handy(b,IOS); login(i_,'m@x.ch'); tab(i_,'kalender'); i_.click('#seg-download'); i_.wait_for_selector('#abo-go')
    t=main(i_); ok('Download: zuoberst «Kalender abonnieren», dann einzelne Termine','Kalender abonnieren' in t and 'ohne Refkurse' in t and t.index('Kalender abonnieren')<t.index('Einzelne Termine')<t.index('Alle kommenden Termine')); snap(i_,'abo_download')
    ok('noch kein Link, bevor man abonniert',tok()=='')
    # ab Schritt 22 kommt das Abo direkt aus der Datenbank: …/rest/v1/rpc/kalender?t=<geheim>&apikey=<öffentlicher Schlüssel der App>
    neu22=sql("select (to_regprocedure('public.kalender(text,text)') is not null and (to_regprocedure('private.stand()') is not null or pg_get_functiondef('private.me_json()'::regprocedure) like '%''db'', 2_%'))::text")=='true'
    passt=lambda h,t:(re.fullmatch(r'webcal://127\.0\.0\.1:\d+/rest/v1/rpc/kalender\?t=[0-9a-f]{64}&apikey=test',h or '') is not None and f't={t}&' in h) if neu22 else (re.fullmatch(r'webcal://127\.0\.0\.1:\d+/functions/v1/kalender/[0-9a-f]{64}\.ics',h or '') is not None and h.endswith(t+'.ics'))
    i_.click('#abo-go'); i_.wait_for_selector('a#abo-link'); h=i_.get_attribute('a#abo-link','href'); s=i_.inner_text('#sheet')
    ok('iPhone: «Apple Kalender» mit webcal-Link auf den eigenen geheimen Link',passt(h,tok()) and i_.get_attribute('a#abo-link','target') is None and 'Apple Kalender' in s and 'Google' not in s,h)
    ok('dazu «Link kopieren», Hinweis zum Link, «Neuen Link machen»','Link kopieren' in s and 'nur für dich' in s and 'keine Namen' in s and i_.locator('#abo-neu').count()==1); snap(i_,'abo_ios')
    i_.click('#sheet [data-close]'); i_.click('#abo-go'); i_.wait_for_selector('a#abo-link'); ok('beim zweiten Mal derselbe Link',i_.get_attribute('a#abo-link','href')==h)
    # Link kopieren
    i_.click('#sheet [data-k="kopieren"]'); i_.wait_for_timeout(400); ok('Link kopiert',i_.evaluate('navigator.clipboard.readText()')==h.replace('webcal:','http:') and 'Link kopiert' in toast(i_))
    # neuer Link
    alt=tok(); i_.click('#abo-go'); i_.wait_for_selector('#abo-neu'); i_.click('#abo-neu'); i_.wait_for_selector('#sheet [data-k="neu"]'); ok('neuer Link: zuerst nachfragen','Der alte Link funktioniert dann nicht mehr' in i_.inner_text('#sheet') and tok()==alt)
    i_.click('#sheet [data-k="neu"]'); i_.wait_for_selector('a#abo-link'); h2=i_.get_attribute('a#abo-link','href')
    ok('neuer Link ist bereit, der alte ist weg',tok()!=alt and passt(h2,tok()) and 'Neuer Link ist bereit' in i_.inner_text('#sheet'))
    if neu22:
        nah=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        def hol(u):
            try: r=nah.open(u,timeout=30); return r.status,r.headers.get('content-type',''),r.read().decode('utf-8')
            except urllib.error.HTTPError as e: return e.code,'',e.read().decode('utf-8')
        st,ct,txt=hol(h2.replace('webcal:','http:'))
        ok('Schritt 22: der Link aus der App liefert die Kalender-Datei, wie ein Kalender sie abholt',st==200 and ct.startswith('text/calendar') and txt.startswith('BEGIN:VCALENDAR\r\n') and 'Peter' not in txt,(st,ct,txt[:80]))
        ok('Schritt 22: alter Link 404, ohne Schlüssel 401',hol(h.replace('webcal:','http:'))[0]==404 and hol(h2.replace('webcal:','http:').split('&apikey=')[0])[0]==401)
    i_.click('#sheet [data-close]')
    # Android
    d=handy(b,ANDROID); login(d,'m@x.ch'); tab(d,'kalender'); d.click('#seg-download'); d.wait_for_selector('#abo-go'); d.click('#abo-go'); d.wait_for_selector('a#abo-link')
    g=d.get_attribute('a#abo-link','href'); q=urllib.parse.parse_qs(urllib.parse.urlparse(g).query); s=d.inner_text('#sheet')
    ok('Android: «Google Kalender» öffnet Google zum Abonnieren, im neuen Fenster',g.startswith('https://calendar.google.com/calendar/r?cid=') and q['cid']==[h2] and d.get_attribute('a#abo-link','target')=='_blank' and 'Apple' not in s,g)
    ok('Android: Hinweis, dass die App Google Kalender selbst nicht abonnieren kann','calendar.google.com' in s and 'Per URL' in s and 'Samsung' in s); snap(d,'abo_android')
    # vor Schritt 17: kein Abo, sonst alles wie vorher. Ab Schritt 23 lehnt die Datenbank ältere Texte ab, das prüft riegel.py.
    if not schritt23():
        step('16-kalender',nur=True); d.click('#sheet [data-close]'); d.reload(); drin(d); tab(d,'kalender'); d.click('#seg-download'); d.wait_for_selector('#dl-go')
        ok('vor Schritt 17: kein Abo, die einzelnen Termine wie bisher',d.locator('#abo-go').count()==0 and 'Alle kommenden Termine' in main(d))
        step('17-abo',nur=True)
    tab(m,'kontakt'); m.click('#profil'); falte(m,'konto'); m.click('[data-ds]'); m.wait_for_selector('#sheet')
    ok('Datenschutz nennt das Kalender-Abo','Kalender-Abo' in m.inner_text('#sheet') and 'Wer sonst dabei ist, steht nicht darin' in m.inner_text('#sheet'))
    ok('keine Fehler im Browser',not errs,errs)
