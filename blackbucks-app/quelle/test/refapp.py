# Ref-App: eigener Reiter für alle, auch ohne Schritt 18. Münzwurf, Uhr mit Halbzeiten und Timeouts, Punkte, Stats, Fouls, Setup.
# Alles bleibt auf dem Handy. Solange die Uhr läuft, meldet die App niemanden ab.
from gemeinsam import *
big=lambda g:g.inner_text('#ra-big')
sek=lambda t:int(t.split(':')[0])*60+int(t.split(':')[1])
pa=lambda g:g.inner_text('.ra-pa'); pb=lambda g:g.inner_text('.ra-pb')
def zeit(g,t): g.click('#ra-set'); g.fill('#ra-zeit',t); g.click('.sheet [data-k="ok"]'); g.wait_for_timeout(200)
def sheetk(g,k): g.click(f'.sheet [data-k="{k}"]'); g.wait_for_timeout(250)
def rt(g,k): g.click('#rt-'+k); g.wait_for_timeout(250)
def toasts(g,ms):
    seen=set();t=0
    while t<ms:
        x=g.evaluate("(()=>{const b=document.getElementById('toast');return b.hidden?'':b.textContent})()")
        if x: seen.add(x)
        g.wait_for_timeout(200);t+=200
    return seen
with sync_playwright() as p:
    b=browser(p)
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',permissions=['clipboard-read','clipboard-write'])
    g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); reg(g,'rita@x.ch','Rita Ref','3')
    tab(g,'ref')
    ok('Ref-App: dunkel, 0 zu 0, 20:00, Uhr offen',g.evaluate("document.body.classList.contains('dunkel')") and pa(g)=='0' and pb(g)=='0' and g.inner_text('#ra-t')=='20:00' and big(g)=='20:00'
       and g.get_attribute('#rt-uhr','aria-pressed')=='true' and g.inner_text('.ra-sub')=='1. Halbzeit von 2 · Warnung bei 2:00')
    for k in ('coin','uhr','stats','fouls','setup'): rt(g,k); ok(f'{k}: alle Knöpfe gross genug',not small(g),small(g)); snap(g,'ra_'+k,True)
    rt(g,'uhr')
    # ---- Uhr ----
    g.click('#ra-start'); g.wait_for_timeout(2300); t=sek(big(g))
    ok('läuft: Stopp statt Start, Zeit nimmt ab',g.locator('#ra-stop').count()==1 and 1197<=t<=1198 and g.inner_text('#ra-t')==big(g),big(g))
    g.click('#ra-stop'); a=big(g); g.wait_for_timeout(1300); ok('Stopp: steht still',big(g)==a and g.locator('#ra-start').count()==1)
    g.click('[data-dt="10"]'); ok('+0:10',sek(big(g))==sek(a)+10); g.click('[data-dt="-60"]'); ok('−1:00',sek(big(g))==sek(a)-50)
    zeit(g,'2:03'); ok('Zeit setzen',big(g)=='2:03')
    g.click('#ra-start'); s=toasts(g,4200); ok('Warnung bei 2:00',('Noch 2 Minuten.' in s) and sek(big(g))<=120,(s,big(g)))
    g.click('#ra-stop'); zeit(g,'0:02'); g.click('#ra-start'); s=toasts(g,3200)
    ok('Ende der Halbzeit: Uhr steht bei 0:00',('Ende der 1. Halbzeit.' in s) and big(g)=='0:00' and g.locator('#ra-start').count()==1,(s,big(g)))
    g.click('#ra-start'); ok('bei 0:00 startet nichts',toast(g)=='Die Zeit ist abgelaufen. Setz sie neu oder wechsle zur nächsten Halbzeit.' and big(g)=='0:00')
    g.click('#ra-next'); g.wait_for_timeout(200); ok('nächste Halbzeit ohne Rückfrage, wenn die Zeit um ist',big(g)=='20:00' and g.inner_text('.ra-mini small')=='2. Halbzeit')
    g.click('#ra-next'); ok('mehr Halbzeiten gibt es nicht',toast(g)=='Das ist die letzte Halbzeit. Ein neues Spiel startest du im Setup.')
    # ---- Timeouts ----
    g.click('#ra-to-a'); g.wait_for_timeout(1300)
    ok('Timeout: Anzeige oben mit Countdown, ein Timeout weniger',g.locator('.ra-tor').count()==1 and 'Timeout Team A' in g.inner_text('.ra-tor') and sek(g.inner_text('#ra-tor-t')) in (58,59)
       and g.get_attribute('.ra-to i','aria-label')=='1 von 2 Timeouts übrig')
    g.click('#ra-to-a'); g.wait_for_timeout(200); ok('zweites Timeout, dann keins mehr',g.is_disabled('#ra-to-a') and g.get_attribute('.ra-to i','aria-label')=='0 von 2 Timeouts übrig')
    g.click('#ra-tor-x'); g.wait_for_timeout(200); ok('Timeout beenden',g.locator('.ra-tor').count()==0)
    # ---- Punkte ----
    g.click('#ra-td-a'); ok('Touchdown',pa(g)=='6' and 'Touchdown Team A (+6)' in toast(g))
    g.click('#ra-xp2-a'); g.click('#ra-saf-b'); g.click('#ra-int-b'); g.wait_for_timeout(200)
    ok('XP 2, Safety, INT',pa(g)=='8' and pb(g)=='2')
    g.click('#ra-undo'); g.wait_for_timeout(200); ok('rückgängig: INT',pb(g)=='2' and 'Rückgängig: Interception Team B.' in toast(g))
    g.click('#ra-undo'); g.click('#ra-undo'); g.wait_for_timeout(200); ok('rückgängig: Safety und XP 2',pa(g)=='6' and pb(g)=='0')
    g.click('#ra-to-b'); g.wait_for_timeout(200); g.click('#ra-undo'); g.wait_for_timeout(200)
    ok('Timeout rückgängig: Anzeige weg, wieder zwei frei',g.locator('.ra-tor').count()==0 and g.get_attribute('.ra-to:nth-child(2) i','aria-label')=='2 von 2 Timeouts übrig' and g.is_disabled('#ra-to-a'))
    # ---- Spieler und Stats ----
    rt(g,'stats'); g.click('#ra-padd'); g.fill('#ra-pnr','7'); g.fill('#ra-pname','Lea'); sheetk(g,'ok')
    g.click('#ra-kader'); g.fill('#ra-kl','12 Nico Beispiel\n#23, Mia\n\n99'); sheetk(g,'ok')
    ok('Spieler und Kaderliste',g.evaluate("[...document.querySelectorAll('.ra-p b')].map(x=>x.textContent).join('|')")=='Team (ohne Spieler)|#7 Lea|#12 Nico Beispiel|#23 Mia|#99')
    rt(g,'uhr'); g.click('#ra-td-a'); g.wait_for_timeout(250)
    ok('mit Spielern: wer?','Touchdown Team A: Wer?' in g.inner_text('#sheet-t') and g.locator('.sheet [data-k="team"]').count()==1)
    g.click('.sheet .ra-sk:has-text("#7 Lea")'); g.wait_for_timeout(250); ok('für Lea',pa(g)=='12')
    g.click('#ra-flag-a'); g.click('.sheet .ra-sk:has-text("#7 Lea")'); g.wait_for_timeout(250)
    rt(g,'stats'); ok('Stats von Lea, Team ohne Spieler',g.inner_text('[data-pl] span').startswith('1 TD · 1 Flag Pull, 6 Punkte') and g.inner_text('.ra-p0 span')=='1 TD, 6 Punkte',(g.inner_text('[data-pl] span'),g.inner_text('.ra-p0 span')))
    g.click('#ra-stt-b'); g.wait_for_timeout(200); ok('Team B: noch keine Stats',g.inner_text('.ra-p0 span')=='Noch keine Stats')
    # ---- Fouls ----
    rt(g,'fouls'); ok('10 Yds: vier Fouls, mit Signal',g.locator('[data-foul]').count()==4 and 'Basic Spot · Signal 33' in g.inner_text('[data-foul]'))
    for k,n in (('5l',8),('5',13),('lt',6)): g.click(f'#ra-fc-{k}'); g.wait_for_timeout(150); ok(f'Strafe {k}: {n} Fouls',g.locator('[data-foul]').count()==n,g.locator('[data-foul]').count())
    g.fill('#ra-q','flag'); g.wait_for_timeout(200)
    ok('Suche über alle',g.evaluate("[...document.querySelectorAll('[data-foul] > span > b')].map(x=>x.textContent).join('|')")=='Flag guarding|Illegal flag pull' and g.locator('[data-fc][aria-pressed=true]').count()==0)
    g.fill('#ra-q','über'); g.wait_for_timeout(200); ok('Suche auf Deutsch, ohne Umlaut-Sorgen','Encroachment, false start' in g.inner_text('#ra-fl'))
    g.fill('#ra-q',''); g.wait_for_timeout(150); g.click('#ra-fc-10'); g.click('[data-foul="s0"]'); sheetk(g,'b'); ok('Foul gegen Team B notiert',toast(g)=='Foul gegen Team B notiert.')
    g.click('#ra-fneu'); g.fill('#ra-fen','Eigenes Testfoul'); g.select_option('#ra-fkat','5'); g.fill('#ra-fsig','7'); sheetk(g,'ok')
    ok('eigenes Foul bei 5 Yds',g.get_attribute('#ra-fc-5','aria-pressed')=='true' and 'Eigene Fouls' in g.inner_text('#ra-fl') and 'Eigenes Testfoul' in g.inner_text('#ra-fl') and 'Signal 7' in g.inner_text('#ra-fl'))
    g.click('[data-foul^="e"]'); sheetk(g,'weg'); ok('eigenes Foul gelöscht','Eigenes Testfoul' not in g.inner_text('#ra-fl'))
    # ---- Münzwurf ----
    rt(g,'coin'); g.click('#ra-call-b'); g.click('#ra-say-zahl'); g.click('#ra-wirf'); g.wait_for_timeout(1900)
    r=g.inner_text('.ra-res'); ok('Münzwurf: Ergebnis und Gewinner',('gewinnt den Münzwurf' in r) and (('Zahl' in r and 'Team B gewinnt' in r) or ('Kopf' in r and 'Team A gewinnt' in r)),r)
    g.click('#ra-wahl-angriff'); g.wait_for_timeout(150); ok('Wahl gemerkt',g.get_attribute('#ra-wahl-angriff','aria-pressed')=='true')
    # ---- Protokoll und Bericht ----
    rt(g,'stats'); log=g.inner_text('.ra-log')
    ok('Spielprotokoll: neueste zuoberst',log.split('\n')[1].startswith('Münzwurf:') and 'wählt Angriff' in log and 'Foul gegen Team B: Pass interference (10 Yards)' in log and 'Touchdown Team A, #7 Lea (+6)' in log,log)
    g.click('#ra-copy'); ok('Spielbericht kopiert',toast(g)=='Spielbericht kopiert.')
    txt=g.evaluate('navigator.clipboard.readText()')
    ok('Bericht: Stand, Halbzeiten, Stats',txt.split('\n')[1]=='Team A 12 : 0 Team B' and '2. Halbzeit' in txt and 'Team A, #7 Lea: 1 TD · 1 Flag Pull, 6 Punkte' in txt,txt)
    # ---- Setup ----
    rt(g,'setup'); g.fill('#ra-na','Seagulls'); g.fill('#ra-nb','Lions'); g.fill('#ra-min','15'); g.fill('#ra-tos','3'); g.click('#ra-save')
    ok('Setup gespeichert: Namen oben, Uhr auf 15:00',toast(g)=='Gespeichert.' and 'Seagulls' in g.inner_text('.ra-sb') and 'Lions' in g.inner_text('.ra-sb') and g.inner_text('#ra-t')=='15:00')
    g.fill('#ra-min','99'); g.fill('#ra-tol','5'); g.click('#ra-save'); g.wait_for_timeout(200); ok('Grenzen: höchstens 60 Minuten, Timeout mindestens 10 Sekunden',g.input_value('#ra-min')=='60' and g.input_value('#ra-tol')=='10')
    g.fill('#ra-min','15'); g.click('#ra-save'); g.wait_for_timeout(200)
    # bleibt beim Neuladen, die Uhr läuft weiter
    rt(g,'uhr'); g.click('#ra-start'); g.wait_for_timeout(1200); g.reload(); g.wait_for_selector('#nav:not([hidden])'); g.wait_for_timeout(1500)
    ok('nach dem Neuladen: Reiter, Namen, Punkte, Uhr läuft weiter',g.locator('#ra-stop').count()==1 and pa(g)=='12' and 'Seagulls' in g.inner_text('.ra-sb') and 895<=sek(big(g))<=898,big(g))
    # ---- nicht abmelden, solange die Uhr läuft ----
    old="localStorage.setItem('bb-zuletzt',String(Date.now()-3*36e5));document.dispatchEvent(new Event('visibilitychange'))"
    g.evaluate(old); g.wait_for_timeout(1500); ok('Uhr läuft: bleibt angemeldet',g.locator('#nav:not([hidden])').count()==1 and g.locator('#ra-stop').count()==1)
    g.click('#ra-stop'); g.evaluate(old); g.wait_for_selector('#email',timeout=8000); ok('Uhr steht: nach langer Pause abgemeldet',g.locator('#nav[hidden]').count()==1)
    login(g,'rita@x.ch'); g.wait_for_timeout(500); tab(g,'ref'); ok('wieder angemeldet: Ref-App mit allem',pa(g)=='12' and 'Seagulls' in g.inner_text('.ra-sb') and g.locator('#ra-start').count()==1)
    # ---- neues Spiel, alles zurücksetzen ----
    rt(g,'setup'); g.click('#ra-neu'); sheetk(g,'ok'); ok('neues Spiel: 0 zu 0, Namen und Spieler bleiben',pa(g)=='0' and pb(g)=='0' and 'Seagulls' in g.inner_text('.ra-sb') and g.inner_text('#ra-t')=='15:00')
    rt(g,'stats'); ok('Spieler noch da, Protokoll leer',g.locator('[data-pl]').count()==4 and 'Noch keine Einträge.' in g.inner_text('main'))
    g.click('[data-pl]'); sheetk(g,'weg'); ok('Spieler löschen',g.locator('[data-pl]').count()==3)
    rt(g,'setup'); g.click('#ra-alles'); sheetk(g,'ok'); ok('alles zurückgesetzt',g.inner_text('#ra-t')=='20:00' and 'Team A' in g.inner_text('.ra-sb') and g.evaluate("JSON.parse(localStorage.getItem('bb-ref')).players.a.length")==0)
    # ---- schmales Handy ----
    s=ctx.new_page(); s.set_viewport_size({'width':320,'height':568}); s.goto(B+'blackbucks-app/'); s.wait_for_selector('#nav:not([hidden])'); tab(s,'ref')
    for k in ('coin','uhr','stats','fouls','setup'): rt(s,k); snap(s,'ra320_'+k)
    print('Fehler:',errs); ok('keine Fehler in der Seite',not errs,errs)
