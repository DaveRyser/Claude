# Ref-App: eigener Reiter für alle, auch ohne Schritt 18. Münzwurf, Uhr mit Halbzeiten und Timeouts, Punkte, Stats, Fouls, Setup.
# Alles bleibt auf dem Handy. Solange die Uhr läuft, meldet die App niemanden ab.
# Ab Version 23: Tutorial beim ersten Öffnen, Home und Away, Nummer und Name bei jedem Stat und Foul, Stats pro Person, neues Spiel beim Münzwurf.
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
# ein Stat bei der Uhr: Fenster mit Nummer und Name, bei Touchdown und XP auch wer geworfen hat
def stat(g,knopf,nr='',nm='',qnr='',qnm=''):
    g.click(knopf); g.wait_for_selector('.sheet form')
    for i,v in (('#ra-snr',nr),('#ra-snm',nm),('#ra-qnr',qnr),('#ra-qnm',qnm)):
        if v: g.fill(i,v)
    g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
def foul(g,fid,team,nr='',nm=''):
    g.click(f'[data-foul="{fid}"]'); g.wait_for_selector('.sheet form')
    if team: g.click(f'label:has(#ra-ft-{team})')
    if nr: g.fill('#ra-fnr',nr)
    if nm: g.fill('#ra-fnm',nm)
    g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
log=lambda g:g.inner_text('.ra-log') if g.locator('.ra-log').count() else ''
ezf=lambda g,pos:g.evaluate(f"getComputedStyle(document.getElementById('ra-ez-{pos}')).backgroundColor")
GELB,WEISS,ROT='rgb(228, 176, 9)','rgb(255, 255, 255)','rgb(210, 48, 42)'
kacheln=lambda g:g.evaluate("[...document.querySelectorAll('.ra-pl .ra-p')].map(p=>[...p.children].map(x=>x.textContent).join(': ')).join(' | ')")
with sync_playwright() as p:
    b=browser(p)
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',permissions=['clipboard-read','clipboard-write'])
    g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); reg(g,'rita@x.ch','Rita Ref','3')
    # ---- beim ersten Öffnen: Tutorial ----
    tab(g,'ref')
    ok('erstes Öffnen: Tutorial der Ref-App',g.inner_text('h1')=='Die Ref-App' and g.locator('#tut-go').count()==1 and g.evaluate("document.getElementById('nav').inert")
       and g.get_attribute('#n-ref','aria-current')=='page' and g.evaluate("localStorage.getItem('bb-reftut')")==sql("select id from public.profiles where number=3") and 'tutref' in sql("select array_to_string(done,',') from public.profiles where number=3"))
    snap(g,'tutr_0'); g.click('#tw-lang')
    titel=[]
    for n in range(1,7):
        g.click('#tut-go'); g.wait_for_timeout(200); titel.append(g.inner_text('h1')); snap(g,f'tutr_{n}')
        ok(f'Folie {n}: Bild, Schritt {n} von 6, nichts zum Antippen im Bild',g.locator('.buehne .ra-bild, .buehne .ra-wb').count()==1 and g.get_attribute('[role=img][aria-label^="Schritt"]','aria-label')==f'Schritt {n} von 6'
           and g.locator('.buehne button, .buehne input').count()==0 and g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    ok('sechs Folien in der richtigen Reihenfolge',titel==['Der Münzwurf','Die Uhr','Punkte und Stats','Fouls','Stats und Spielbericht','Setup und neues Spiel'],titel)
    ok('letzte Folie: Los geht’s',g.inner_text('#tut-go').strip()=='Los geht’s')
    g.click('#tut-go'); g.wait_for_timeout(300)
    ok('danach die Ref-App',g.locator('#rt-uhr').count()==1 and not g.evaluate("document.getElementById('nav').inert"))
    tab(g,'start'); tab(g,'ref'); ok('beim zweiten Öffnen kein Tutorial',g.locator('#rt-uhr').count()==1 and g.locator('#tut-go').count()==0)
    ok('Ref-App: dunkel, 0 zu 0, 20:00, Uhr offen',g.evaluate("document.body.classList.contains('dunkel')") and pa(g)=='0' and pb(g)=='0' and g.inner_text('#ra-t')=='20:00' and big(g)=='20:00'
       and g.get_attribute('#rt-uhr','aria-pressed')=='true' and g.inner_text('.ra-sub')=='1. Halbzeit von 2 · Warnung bei 2:00')
    ok('ganz klein Home und Away unter den Teams',g.evaluate("[...document.querySelectorAll('.ra-tm small')].map(x=>x.textContent).join('|')")=='Home|Away'
       and g.get_attribute('.ra-sb','aria-label')=='Spielstand: Team A (Home) 0, Team B (Away) 0')
    for k in ('coin','uhr','stats','fouls','setup'): rt(g,k); ok(f'{k}: alle Knöpfe gross genug',not small(g),small(g)); snap(g,'ra_'+k,True)
    ok('Setup: Home- und Away-Team, ganz unten das Tutorial',g.evaluate("[...document.querySelectorAll('.ra-in label')].slice(0,2).map(x=>x.textContent).join('|')")=='Home-Team|Away-Team'
       and g.evaluate("document.querySelector('.ra-main').lastElementChild.id")=='ra-tut')
    g.click('#ra-tut'); g.wait_for_timeout(200); ok('Tutorial ansehen: kommt wieder',g.inner_text('h1')=='Die Ref-App')
    g.click('#tut-weg'); g.wait_for_timeout(300); ok('überspringen: zurück im Setup',g.get_attribute('#rt-setup','aria-pressed')=='true' and g.locator('#ra-tut').count()==1)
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
    g.click('#ra-start'); ok('bei 0:00 startet nichts',toast(g)=='Die Zeit ist abgelaufen. Setze sie neu oder wechsle zur nächsten Halbzeit.' and big(g)=='0:00')
    g.click('#ra-next'); g.wait_for_timeout(200); ok('nächste Halbzeit ohne Rückfrage, wenn die Zeit um ist',big(g)=='20:00' and g.inner_text('.ra-mini small')=='2. Halbzeit')
    g.click('#ra-next'); ok('mehr Halbzeiten gibt es nicht',toast(g)=='Das ist die letzte Halbzeit. Ein neues Spiel startest du im Setup.')
    # ---- Timeouts ----
    g.click('#ra-to-a'); g.wait_for_timeout(1300)
    ok('Timeout: Anzeige oben mit Countdown, ein Timeout weniger',g.locator('.ra-tor').count()==1 and 'Timeout Team A' in g.inner_text('.ra-tor') and sek(g.inner_text('#ra-tor-t')) in (58,59)
       and g.get_attribute('.ra-to i','aria-label')=='1 von 2 Timeouts übrig')
    g.click('#ra-to-a'); g.wait_for_timeout(200); ok('zweites Timeout, dann keins mehr',g.is_disabled('#ra-to-a') and g.get_attribute('.ra-to i','aria-label')=='0 von 2 Timeouts übrig')
    g.click('#ra-tor-x'); g.wait_for_timeout(200); ok('Timeout beenden',g.locator('.ra-tor').count()==0)
    # ---- Punkte und Stats: gleich ein Fenster für Nummer und Name ----
    g.click('#ra-td-a'); g.wait_for_selector('.sheet form')
    ok('Touchdown: Fenster mit Nummer, Name und «Geworfen von»',g.inner_text('#sheet-t')=='Touchdown Team A' and g.inner_text('.sheet legend')=='Wer hat gepunktet?'
       and g.evaluate("[...document.querySelectorAll('.sheet legend')].map(x=>x.textContent).join('|')")=='Wer hat gepunktet?|Geworfen von' and g.evaluate("document.activeElement.id")=='ra-snr'
       and pa(g)=='0' and not small(g),small(g))
    snap(g,'ra_stat')
    g.fill('#ra-snr','1a2'); ok('Nummer: nur Ziffern',g.input_value('#ra-snr')=='12')
    g.press('#ra-snr','Enter'); ok('Enter: weiter zum Namen',g.evaluate("document.activeElement.id")=='ra-snm' and g.locator('.sheet').count()==1)
    g.fill('#ra-snm','  Lea  '); g.fill('#ra-qnr','7'); g.fill('#ra-qnm','Nico'); g.press('#ra-qnm','Enter'); g.wait_for_timeout(250)
    ok('Enter im letzten Feld speichert',g.locator('#sheet').count()==0 and pa(g)=='6' and toast(g)=='Touchdown Team A (+6): #12 Lea, geworfen von #7 Nico.',toast(g))
    stat(g,'#ra-xp2-a'); ok('XP 2 ohne Angaben: zählt fürs Team',pa(g)=='8' and 'Extrapunkt 2 Team A (+2)' in toast(g))
    g.click('#ra-saf-b'); g.wait_for_selector('.sheet form')
    ok('Safety: nur Nummer und Name, kein «Geworfen von»',g.inner_text('#sheet-t')=='Safety Team B' and g.inner_text('.sheet legend')=='Wer hat die Safety gemacht?' and g.locator('#ra-qnr').count()==0)
    g.fill('#ra-snr','3'); g.click('.sheet [type=submit]'); g.wait_for_timeout(250); ok('Safety mit Nummer',pb(g)=='2' and toast(g)=='Safety Team B (+2): #3.')
    stat(g,'#ra-int-b',nm='Sam'); ok('INT mit Name',toast(g)=='Interception Team B: Sam.')
    g.click('#ra-flag-a'); g.wait_for_selector('.sheet form'); g.click('.sheet [data-close]'); g.wait_for_timeout(200)
    ok('Fenster schliessen: nichts notiert',g.locator('#sheet').count()==0 and pa(g)=='8' and pb(g)=='2')
    g.click('#ra-undo'); g.wait_for_timeout(200); ok('rückgängig: INT',pb(g)=='2' and 'Rückgängig: Interception Team B: Sam.' in toast(g))
    g.click('#ra-undo'); g.click('#ra-undo'); g.wait_for_timeout(200); ok('rückgängig: Safety und XP 2',pa(g)=='6' and pb(g)=='0')
    g.click('#ra-to-b'); g.wait_for_timeout(200); g.click('#ra-undo'); g.wait_for_timeout(200)
    ok('Timeout rückgängig: Anzeige weg, wieder zwei frei',g.locator('.ra-tor').count()==0 and g.get_attribute('.ra-to:nth-child(2) i','aria-label')=='2 von 2 Timeouts übrig' and g.is_disabled('#ra-to-a'))
    # bekannte Nummer: Name kommt von selbst, was man selbst schreibt, bleibt
    g.click('#ra-td-a'); g.wait_for_selector('.sheet form'); g.fill('#ra-snr','12'); g.fill('#ra-qnr','7')
    ok('bekannte Nummern: Namen kommen von selbst',g.input_value('#ra-snm')=='Lea' and g.input_value('#ra-qnm')=='Nico')
    g.fill('#ra-snm','Lea Muster'); g.fill('#ra-snr','13'); ok('eigener Name bleibt',g.input_value('#ra-snm')=='Lea Muster')
    g.fill('#ra-snr','12'); g.click('.sheet [type=submit]'); g.wait_for_timeout(250); ok('zweiter Touchdown',pa(g)=='12')
    g.click('#ra-flag-a'); g.wait_for_selector('.sheet form'); g.fill('#ra-snr','12')
    ok('auch beim Flag Pull',g.inner_text('.sheet legend')=='Wer hat die Flagge gezogen?' and g.input_value('#ra-snm')=='Lea Muster'); g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
    # ---- Stats pro Person, ohne Spielerliste ----
    rt(g,'stats')
    ok('Stats: keine Spielerliste mehr',g.locator('#ra-padd, #ra-kader, .ra-p0, [data-pl]').count()==0)
    ok('Stats pro Person aus dem Protokoll',kacheln(g)=='#12 Lea Muster: 2 TD · 1 Flag Pull, 12 Punkte | #7 Nico: Geworfen: 2 TD',kacheln(g))
    g.click('#ra-stt-b'); g.wait_for_timeout(200); ok('Team B: noch keine Stats',g.locator('.ra-pl').count()==0 and 'Noch keine Stats für Team B.' in main(g))
    # ---- Fouls: Team, dann wer es begangen hat ----
    rt(g,'fouls'); ok('10 Yds: vier Fouls, mit Signal',g.locator('[data-foul]').count()==4 and 'Basic Spot · Signal 33' in g.inner_text('[data-foul]'))
    for k,n in (('5l',8),('5',13),('lt',6)): g.click(f'#ra-fc-{k}'); g.wait_for_timeout(150); ok(f'Strafe {k}: {n} Fouls',g.locator('[data-foul]').count()==n,g.locator('[data-foul]').count())
    g.fill('#ra-q','flag'); g.wait_for_timeout(200)
    ok('Suche über alle',g.evaluate("[...document.querySelectorAll('[data-foul] > span > b')].map(x=>x.textContent).join('|')")=='Flag guarding|Illegal flag pull' and g.locator('[data-fc][aria-pressed=true]').count()==0)
    g.fill('#ra-q','über'); g.wait_for_timeout(200); ok('Suche auf Deutsch, ohne Umlaut-Sorgen','Encroachment, false start' in g.inner_text('#ra-fl'))
    g.fill('#ra-q',''); g.wait_for_timeout(150); g.click('#ra-fc-10'); g.click('[data-foul="s0"]'); g.wait_for_selector('.sheet form')
    ok('Foul: zuerst das Team, dann wer',g.inner_text('#sheet-t')=='Pass interference' and g.evaluate("[...document.querySelectorAll('.sheet legend')].map(x=>x.textContent).join('|')")=='Foul gegen|Wer hat das Foul begangen?'
       and g.evaluate("[...document.querySelectorAll('.sheet .seg span')].map(x=>x.textContent).join('|')")=='Team A|Team B' and g.locator('.sheet [name=ra-ft]:checked').count()==0)
    snap(g,'ra_foul')
    g.fill('#ra-fnr','23'); g.fill('#ra-fnm','Max'); g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
    ok('ohne Team: Fenster bleibt, mit Hinweis',g.locator('#sheet').count()==1 and g.inner_text('.ra-err')=='Wähle zuerst das Team, gegen das das Foul geht.' and g.input_value('#ra-fnm')=='Max')
    g.click('label:has(#ra-ft-b)'); g.wait_for_timeout(100); ok('Team gewählt: Hinweis weg',g.locator('.ra-err[hidden]').count()==1)
    g.click('.sheet [type=submit]'); g.wait_for_timeout(250)
    ok('Foul gegen Team B notiert, mit Nummer und Name',g.locator('#sheet').count()==0 and toast(g)=='Foul gegen Team B: Pass interference (10 Yards), begangen von #23 Max.',toast(g))
    g.click('[data-foul="s1"]'); g.wait_for_selector('.sheet form'); g.click('label:has(#ra-ft-a)'); g.fill('#ra-fnr','12')
    ok('Foul: bekannte Nummer im gewählten Team',g.input_value('#ra-fnm')=='Lea Muster')
    g.click('label:has(#ra-ft-b)'); g.wait_for_timeout(100); ok('anderes Team: Name passt sich an',g.input_value('#ra-fnm')=='')
    g.click('.sheet [data-close]'); g.wait_for_timeout(200)
    g.click('#ra-fneu'); g.fill('#ra-fen','Eigenes Testfoul'); g.select_option('#ra-fkat','5'); g.fill('#ra-fsig','7'); sheetk(g,'ok')
    ok('eigenes Foul bei 5 Yds',g.get_attribute('#ra-fc-5','aria-pressed')=='true' and 'Eigene Fouls' in g.inner_text('#ra-fl') and 'Eigenes Testfoul' in g.inner_text('#ra-fl') and 'Signal 7' in g.inner_text('#ra-fl'))
    g.click('[data-foul^="e"]'); g.wait_for_selector('.sheet form'); ok('eigenes Foul: auch löschen',g.locator('.sheet [data-k="weg"]').count()==1)
    g.click('.sheet [data-k="weg"]'); g.wait_for_timeout(250); ok('eigenes Foul gelöscht','Eigenes Testfoul' not in g.inner_text('#ra-fl') and toast(g)=='Eigenes Foul gelöscht.')
    g.click('#ra-fneu'); g.fill('#ra-fen','Bleibt da'); sheetk(g,'ok')
    # ---- Münzwurf ----
    rt(g,'coin'); g.click('#ra-call-b'); g.click('#ra-say-zahl'); g.click('#ra-wirf'); g.wait_for_timeout(1900)
    r=g.inner_text('.ra-res'); ok('Münzwurf: Ergebnis und Gewinner',('gewinnt den Münzwurf' in r) and (('Zahl' in r and 'Team B gewinnt' in r) or ('Kopf' in r and 'Team A gewinnt' in r)),r)
    box=[g.locator(f'#ra-wahl-{k}').bounding_box() for k in ('angriff','verteidigung','seite')]
    ok('Wahl: drei Buttons untereinander, volle Breite, je eine Zeile',len({round(x['x']) for x in box})==1 and box[0]['y']<box[1]['y']<box[2]['y'] and all(x['width']>300 and x['height']<60 for x in box)
       and g.evaluate("[...document.querySelectorAll('[data-wahl]')].every(b=>b.getClientRects().length&&b.scrollWidth<=b.clientWidth)"),box)
    g.click('#ra-wahl-verteidigung'); g.wait_for_timeout(150); ok('Wahl gemerkt',g.get_attribute('#ra-wahl-verteidigung','aria-pressed')=='true')
    ok('ganz unten: Neues Spiel',g.evaluate("document.querySelector('.ra-main').lastElementChild.id")=='ra-spiel' and 'Neues Spiel' in g.inner_text('#ra-spiel'))
    # Seitenwahl: das andere Team wählt die Endzone, das Feld zeigt die Angriffsrichtung
    win='Team B' if 'Team B gewinnt' in r else 'Team A'; los='Team A' if win=='Team B' else 'Team B'; fw,fl=(WEISS,GELB) if win=='Team B' else (GELB,WEISS)
    ok('Seitenwahl: das andere Team wählt die Endzone',g.inner_text('.ra-seite h2')==f'{los} wählt die Endzone, die es in der 1. Halbzeit verteidigt:' and g.inner_text('#ra-ez-links')=='Endzone'
       and g.inner_text('#ra-ez-rechts')=='Endzone' and 'Tippe auf eine Endzone.' in g.inner_text('.ra-seite') and g.locator('#ra-dreh').count()==1)
    ok('Nochmals werfen steht unter dem Feld',g.locator('#ra-nochmal').count()==1 and g.evaluate("document.querySelector('.ra-seite').lastElementChild.id")=='ra-nochmal')
    ok('Feld im Querformat, Endzonen wie echt 10 zu 50 Yards',g.evaluate("(()=>{const e=document.getElementById('ra-ez-links').getBoundingClientRect(),t=document.querySelector('.ra-turf').getBoundingClientRect();return t.width>t.height*1.6&&Math.abs(t.width/e.width-5)<0.6})()"))
    ok('Feld: alle Knöpfe gross genug',not small(g),small(g))
    g.click('#ra-ez-links'); g.wait_for_timeout(250)
    ok('gewählt: Farben, Pfeil, Offense, Satz',ezf(g,'links')==fl and ezf(g,'rechts')==fw and g.get_attribute('#ra-ez-links','aria-pressed')=='true' and g.inner_text('#ra-ez-links')==los
       and g.locator('.ra-turf polygon').count()==1 and 'Offense' in g.text_content('.ra-turf') and g.inner_text('.ra-fazit')==f'{los} greift in der 1. Halbzeit von links nach rechts an.',(ezf(g,'links'),ezf(g,'rechts'),g.inner_text('.ra-seite')))
    snap(g,'ra_seite',True)
    g.click('#ra-dreh'); g.wait_for_timeout(250)
    ok('Feld drehen: Seiten und Satz tauschen',ezf(g,'links')==fw and g.inner_text('.ra-fazit')==f'{los} greift in der 1. Halbzeit von rechts nach links an.' and g.evaluate("document.activeElement.id")=='ra-dreh')
    g.click('#ra-dreh'); g.wait_for_timeout(250)
    # ---- Protokoll und Bericht ----
    rt(g,'stats'); l=log(g)
    ok('Spielprotokoll: neueste zuoberst',l.split('\n')[1].startswith('Münzwurf:') and f'wählt Verteidigung. {los} greift in der 1. Halbzeit von links nach rechts an' in l and 'Foul gegen Team B: Pass interference (10 Yards), begangen von #23 Max' in l
       and 'Touchdown Team A (+6): #12 Lea, geworfen von #7 Nico' in l and 'Touchdown Team A (+6): #12 Lea Muster, geworfen von #7 Nico' in l and 'Flag Pull Team A: #12 Lea Muster' in l,l)
    g.click('#ra-stt-b'); g.wait_for_timeout(200); ok('Team B: Foul bei der Person',kacheln(g)=='#23 Max: 1 Foul',kacheln(g))
    g.click('#ra-copy'); ok('Spielbericht kopiert',toast(g)=='Spielbericht kopiert.')
    txt=g.evaluate('navigator.clipboard.readText()')
    ok('Bericht: Home und Away, Halbzeiten, Stats pro Person',txt.split('\n')[1]=='Team A (Home) 12 : 0 Team B (Away)' and '2. Halbzeit' in txt and 'Stats Team A (Home)\n#12 Lea Muster: 2 TD · 1 Flag Pull, 12 Punkte\n#7 Nico: Geworfen: 2 TD' in txt
       and 'Stats Team B (Away)\n#23 Max: 1 Foul' in txt,txt)
    # ---- Setup ----
    rt(g,'setup'); g.fill('#ra-na','Seagulls'); g.fill('#ra-nb','Lions'); g.fill('#ra-min','15'); g.fill('#ra-tos','3'); g.click('#ra-save')
    ok('Setup gespeichert: Namen oben, Home und Away bleiben, Uhr auf 15:00',toast(g)=='Gespeichert.' and 'Seagulls' in g.inner_text('.ra-sb') and 'Lions' in g.inner_text('.ra-sb') and g.inner_text('#ra-t')=='15:00'
       and g.evaluate("[...document.querySelectorAll('.ra-tm small')].map(x=>x.textContent).join('|')")=='Home|Away')
    g.fill('#ra-min','99'); g.fill('#ra-tol','5'); g.click('#ra-save'); g.wait_for_timeout(200); ok('Grenzen: höchstens 60 Minuten, Timeout mindestens 10 Sekunden',g.input_value('#ra-min')=='60' and g.input_value('#ra-tol')=='10')
    g.fill('#ra-min','15'); g.click('#ra-save'); g.wait_for_timeout(200)
    # bleibt beim Neuladen, die Uhr läuft weiter
    rt(g,'uhr'); g.click('#ra-start'); g.wait_for_timeout(1200); g.reload(); g.wait_for_selector('#nav:not([hidden])'); g.wait_for_timeout(1500)
    ok('nach dem Neuladen: Reiter, Namen, Punkte, Uhr läuft weiter',g.locator('#ra-stop').count()==1 and pa(g)=='12' and 'Seagulls' in g.inner_text('.ra-sb') and 895<=sek(big(g))<=898,big(g))
    # ---- nicht abmelden, solange die Uhr läuft ----
    old="localStorage.setItem('bb-zuletzt',String(Date.now()-3*36e5));document.dispatchEvent(new Event('visibilitychange'))"
    g.evaluate(old); g.wait_for_timeout(1500); ok('Uhr läuft: bleibt angemeldet',g.locator('#nav:not([hidden])').count()==1 and g.locator('#ra-stop').count()==1)
    g.click('#ra-stop'); g.evaluate(old); g.wait_for_selector('#email',timeout=8000); ok('Uhr steht: nach langer Pause abgemeldet',g.locator('#nav[hidden]').count()==1)
    login(g,'rita@x.ch'); g.wait_for_timeout(500); tab(g,'ref'); ok('wieder angemeldet: Ref-App mit allem, ohne Tutorial',pa(g)=='12' and 'Seagulls' in g.inner_text('.ra-sb') and g.locator('#ra-start').count()==1)
    # ---- Farben im Setup und Wahl «Seite»: der Gewinner wählt die Endzone, das andere Team Angriff oder Verteidigung ----
    rt(g,'setup'); g.click('label:has([name=ra-fb][value=rot])'); g.click('#ra-save'); g.wait_for_timeout(200)
    ok('Farbe gespeichert',g.evaluate("JSON.parse(localStorage.getItem('bb-ref')).set.fb")=='rot' and g.is_checked('[name=ra-fb][value=rot]') and g.is_checked('[name=ra-fa][value=gelb]'))
    wn,ln=('Lions','Seagulls') if win=='Team B' else ('Seagulls','Lions'); fw,fl=(ROT,GELB) if win=='Team B' else (GELB,ROT)
    rt(g,'coin'); g.click('#ra-wahl-seite'); g.wait_for_timeout(250)
    ok('Seite: der Gewinner wählt die Endzone',g.inner_text('.ra-seite h2')==f'{wn} wählt die Endzone, die es in der 1. Halbzeit verteidigt:' and g.locator('.ra-turf polygon').count()==0)
    g.click('#ra-ez-rechts'); g.wait_for_timeout(250)
    ok('danach wählt das andere Team Angriff oder Verteidigung',f'Wahl von {ln}' in g.inner_text('.ra-seite') and g.locator('#ra-wahl2-angriff').count()==1 and g.locator('.ra-fazit').count()==0
       and ezf(g,'rechts')==fw and ezf(g,'links')==fl,(ezf(g,'rechts'),ezf(g,'links')))
    g.click('#ra-wahl2-angriff'); g.wait_for_timeout(250)
    ok('Angriff: Pfeil und Satz',g.inner_text('.ra-fazit')==f'{ln} greift in der 1. Halbzeit von links nach rechts an.' and g.get_attribute('#ra-wahl2-angriff','aria-pressed')=='true' and g.locator('.ra-turf polygon').count()==1)
    rt(g,'stats'); ok('im Protokoll',f'wählt Seite. {ln} wählt Angriff. {ln} greift in der 1. Halbzeit von links nach rechts an' in log(g),log(g)[:300])
    rt(g,'coin'); g.click('#ra-nochmal'); g.wait_for_timeout(200); ok('nochmals werfen: Feld weg',g.locator('.ra-seite').count()==0 and g.locator('.ra-res').count()==0)
    # ---- neues Spiel beim Münzwurf ----
    rt(g,'coin'); g.click('#ra-spiel'); g.wait_for_timeout(250)
    ok('neues Spiel: Rückfrage mit zwei Möglichkeiten',g.inner_text('#sheet-t')=='Neues Spiel?' and g.locator('.sheet [data-k="alles"]').count()==1 and g.locator('.sheet [data-k="teams"]').count()==1)
    sheetk(g,'teams')
    ok('Teamnamen behalten: 0 zu 0, Münzwurf und Protokoll leer, Spielzeit bleibt',pa(g)=='0' and pb(g)=='0' and 'Seagulls' in g.inner_text('.ra-sb') and g.inner_text('#ra-t')=='15:00'
       and g.locator('.ra-res').count()==0 and g.get_attribute('#rt-coin','aria-pressed')=='true' and toast(g)=='Neues Spiel mit den gleichen Teams.')
    rt(g,'uhr'); stat(g,'#ra-td-b','5','Zoe'); rt(g,'coin'); g.click('#ra-spiel'); sheetk(g,'alles')
    ok('alles zurücksetzen: auch die Teamnamen',pa(g)=='0' and pb(g)=='0' and 'Team A' in g.inner_text('.ra-sb') and 'Team B' in g.inner_text('.ra-sb') and 'Seagulls' not in g.inner_text('.ra-sb')
       and g.inner_text('#ra-t')=='15:00' and toast(g)=='Neues Spiel. Die Teamnamen trägst du im Setup ein.')
    ok('Farben wieder Gelb und Weiss',g.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('bb-ref')).set;return s.fa+','+s.fb})()")=='gelb,weiss')
    rt(g,'stats'); ok('Stats und Protokoll leer','Noch keine Einträge.' in main(g) and g.locator('.ra-pl').count()==0)
    rt(g,'fouls'); g.fill('#ra-q','bleibt'); g.wait_for_timeout(200); ok('eigene Fouls bleiben','Bleibt da' in g.inner_text('#ra-fl'))
    rt(g,'setup'); g.click('#ra-neu'); ok('auch im Setup: dieselbe Rückfrage',g.inner_text('#sheet-t')=='Neues Spiel?'); g.click('.sheet [data-close]'); g.wait_for_timeout(200)
    g.click('#ra-alles'); sheetk(g,'ok'); ok('alles zurückgesetzt',g.inner_text('#ra-t')=='20:00' and 'Team A' in g.inner_text('.ra-sb') and g.evaluate("JSON.parse(localStorage.getItem('bb-ref')).fouls.length")==0)
    # ---- Stand aus Version 22 mit Spielerliste: Nummer und Name kommen mit ----
    g.evaluate("""localStorage.setItem('bb-ref',JSON.stringify({v:1,set:{a:'Alt A',b:'Alt B',min:20,halves:2,warn:2,tos:2,toLen:60,sound:true},half:1,left:1200000,run:false,t0:0,warned:false,tor:null,
      log:[{id:1,k:'td',team:'a',half:1,uhr:'19:00',p:5},{id:2,k:'flag',team:'b',half:1,uhr:'18:00',p:null}],players:{a:[{id:5,nr:'7',name:'Lea'}],b:[]},fouls:[],
      coin:{call:'a',say:'kopf',res:null,win:null,choice:null},tab:'stats',stT:'a',fc:'10',q:''}))""")
    g.reload(); g.wait_for_selector('#nav:not([hidden])'); g.wait_for_timeout(800)
    if g.locator('#rt-stats').count()==0: tab(g,'ref')
    ok('alter Stand: Stats und Protokoll mit Nummer und Name',kacheln(g)=='#7 Lea: 1 TD, 6 Punkte' and 'Touchdown Alt A (+6): #7 Lea' in log(g) and 'Flag Pull Alt B' in log(g),(kacheln(g),log(g)))
    rt(g,'uhr'); ok('gespeichert ohne Spielerliste',g.evaluate("(()=>{const x=JSON.parse(localStorage.getItem('bb-ref'));return !('players' in x)&&x.log[0].nr==='7'&&x.log[0].nm==='Lea'&&!('p' in x.log[0])})()"))
    # ---- schmales Handy ----
    s=ctx.new_page(); s.set_viewport_size({'width':320,'height':568}); s.goto(B+'blackbucks-app/'); s.wait_for_selector('#nav:not([hidden])'); tab(s,'ref')
    for k in ('coin','uhr','stats','fouls','setup'): rt(s,k); snap(s,'ra320_'+k)
    rt(s,'uhr'); s.click('#ra-td-a'); s.wait_for_selector('.sheet form'); snap(s,'ra320_stat'); ok('320: Fenster passt',s.evaluate("document.querySelector('.sheet').scrollWidth<=document.querySelector('.sheet').clientWidth"))
    s.click('.sheet [data-close]'); s.evaluate("localStorage.removeItem('bb-reftut')"); sql("update public.profiles set done='{}' where number=3"); tab(s,'start'); s.reload(); s.wait_for_selector('#nav:not([hidden])'); s.wait_for_timeout(600); tab(s,'ref')
    for n in range(0,7):
        snap(s,f'tutr320_{n}'); ok(f'320: Folie {n} passt',s.evaluate("document.documentElement.scrollWidth<=innerWidth") and s.locator('#tut-go').count()==1)
        if n==0: s.click('#tw-lang')
        s.click('#tut-go'); s.wait_for_timeout(200)
    print('Fehler:',errs); ok('keine Fehler in der Seite',not errs,errs)
