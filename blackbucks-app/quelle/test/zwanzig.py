# Version 20.2: Info beim Anmelden für alle, die neu sind. «Passwort zurücksetzen» im Profil. «Button» statt «Knopf».
from gemeinsam import *
import json,urllib.request
nah=urllib.request.build_opener(urllib.request.ProxyHandler({})) # direkt zum Test-Server, ohne Proxy
code=lambda m:json.loads(nah.open(B+'test/code?m='+m,timeout=10).read())
with sync_playwright() as p:
    b=browser(p); g=phone(b); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    html=nah.open(B+'blackbucks-app/',timeout=10).read().decode('utf-8')
    ok('kein «Knopf» mehr in der App, dafür «Button»','Knopf' not in html and 'Knöpf' not in html and 'WhatsApp-Button' in html)
    # ---- Anmelden: Info, wie es für Neue geht ----
    g.wait_for_selector('#anmelde-info'); ok('Info steht zuoberst, vor der E-Mail',g.evaluate("document.querySelector('#anmelde-info').compareDocumentPosition(document.querySelector('#email'))&Node.DOCUMENT_POSITION_FOLLOWING")>0)
    g.click('#anmelde-info'); g.wait_for_selector('#sheet'); t=g.inner_text('#sheet')
    ok('Info erklärt den Ablauf: Konto, eigenes Passwort, E-Mail-Code, Vereinspasswort',all(x in t for x in ['So funktioniert die Anmeldung','Konto erstellen','eigenes Passwort','nicht das Vereinspasswort','E-Mail bestätigen','Spam','Vereinspasswort','Auf die Freigabe warten','Globaladmin','Passwort vergessen?']),t); snap(g,'zw_info')
    g.click('#sheet [data-close]'); g.wait_for_timeout(200); ok('Fenster zu, Anmelden wie vorher',g.locator('#sheet').count()==0 and g.locator('#email').count()==1)
    # ---- Profil: Passwort zurücksetzen ----
    reg(g,'p@x.ch','Paula Test','8'); tab(g,'kontakt'); g.click('#profil'); g.wait_for_selector('#pw-neu')
    t=g.inner_text('#p-konto'); ok('Profil: «Passwort zurücksetzen» unten bei «Dein Konto», vor Abmelden',t.index('Datenschutz')<t.index('Passwort zurücksetzen')<t.index('Abmelden')); g.locator('#pw-neu').scroll_into_view_if_needed(); snap(g,'zw_profil')
    g.click('#pw-neu'); g.wait_for_selector('#code'); t=g.inner_text('body')
    ok('Code an die eigene Adresse, mit «Zurück»','Wir haben dir einen Code an p@x.ch geschickt' in t and g.inner_text('#to-login')=='Zurück' and code('p@x.ch'))
    g.click('#to-login'); drin(g); ok('«Zurück» führt in die App, noch angemeldet',g.locator('#n-kontakt').count()==1)
    tab(g,'kontakt'); g.click('#profil'); g.wait_for_selector('#pw-neu'); g.click('#pw-neu'); g.wait_for_selector('#code')
    g.fill('#code','000000'); g.fill('#pw','ganz-neu-12345'); g.click('[type=submit]'); g.wait_for_timeout(600)
    ok('falscher Code: Meldung, Passwort bleibt',g.locator('#code').count()==1 and len(g.inner_text('#msg'))>5)
    g.fill('#code',code('p@x.ch')); g.fill('#pw','ganz-neu-12345'); g.click('[type=submit]'); drin(g); g.wait_for_timeout(400)
    ok('neues Passwort gespeichert, wieder in der App','Neues Passwort gespeichert' in toast(g))
    out(g); g.fill('#email','p@x.ch'); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_timeout(800); ok('altes Passwort geht nicht mehr',g.locator('#email').count()==1)
    g.fill('#pw','ganz-neu-12345'); g.click('[type=submit]'); drin(g); ok('mit dem neuen Passwort angemeldet',True)
    # Mitglied ohne Profil-Seite: auf Kontakt steht es auch
    ok('keine Fehler im Browser',not errs,errs)
