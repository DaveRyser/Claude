# Tutorial für Coaches: Karte «Hey Coach» auf der Startseite, einmal pro Person (gemerkt in der Datenbank), kurz mit drei oder lang mit allen Folien, danach im Profil.
from gemeinsam import *
DONE=lambda n:sql(f"select array_to_string(done,',') from public.profiles where number={n}")
with sync_playwright() as p:
    b=browser(p); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); k=phone(b); reg(k,'k@x.ch','Kim Coach','11'); m=phone(b); reg(m,'m@x.ch','Peter Test','7')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29")
    for g in (a,k,m): g.reload(); drin(g); tab(g,'start'); g.wait_for_timeout(600)
    ok('Mitglied: keine Karte',m.locator('#h-coach').count()==0 and 'Hey Coach' not in main(m))
    ok('Admin ohne Rolle Coach: keine Karte',a.locator('#h-coach').count()==0)
    REF=sql("select (to_regclass('private.ref_einsaetze') is not null)::text")=='true'; N=7+REF+schritt25()+2*schritt33() # Ref-Einsätze gibt es ab Schritt 18, Resultate ab 25
    # Kim wird Coach, wie im Admin: die Karte kommt ohne Neuladen
    sql("update public.profiles set role='coach',roles='{coach}' where number=11"); tick(k); tab(k,'start'); k.wait_for_timeout(400)
    ok('neuer Coach: Karte zuoberst auf der Startseite',k.locator('#h-coach').count()==1 and 'Hey Coach, schön, dass du da bist' in main(k) and 'Das Tutorial zeigt dir' in main(k)); snap(k,'tc_karte',True)
    k.click('#hc-go'); k.wait_for_selector('#tut-go')
    ok('Begrüssung: kurz oder lang, später im Profil','Hey Coach, schön, dass du da bist' in k.inner_text('#app') and f'{N} Schritte' in k.inner_text('#tw-lang') and '3 Schritte' in k.inner_text('#tw-kurz') and 'Profil' in k.inner_text('#app')); snap(k,'tc_0'); k.click('#tw-lang')
    titel,texte,BILDER=[],[],[]
    for i in range(1,N+1):
        k.click('#tut-go'); k.wait_for_timeout(300); titel.append(k.inner_text('h1').replace('\n',' ')); texte.append(k.inner_text('#app')); BILDER.append(k.evaluate("[...document.querySelectorAll('.buehne article [style*=\"bilder/\"]')].map(i=>i.style.backgroundImage.match(/bilder\\/([^\"')]+)/)[1])")); snap(k,f'tc_{i}')
        ok(f'Folie {i}: Schritt {i} von {N}, Bild vollständig und nicht antippbar',k.locator(f'[aria-label="Schritt {i} von {N}"]').count()==1 and bildfehler(k)==[] and k.locator('#nav[inert]').count()==1,bildfehler(k))
    # Das Bild zum Event ist das von heute, nicht mehr der gezeichnete Football von früher
    ok('Event: mit dem Bild vom Gameday, wie im Kalender',BILDER[titel.index('Events erstellen')]==['gameday-black.jpg'],BILDER)
    ok('Folien der Reihe nach',titel==['Trainings erstellen','Wer kommt?','Findet es statt?','Nachher bestätigen','Die Präsenz lesen',*(['Resultate und Stats'] if schritt25() else []),*(['Ref-Einsätze planen'] if REF else []),'Events erstellen','Der Trainingsordner',*(['Übungen zusammenstellen','Filmstudy vorbereiten'] if schritt33() else [])],[x.replace('\n',' ') for x in titel])
    ok('Planen: Plus, Teams, jede Woche','Plus' in texte[0] and 'Jede Woche wiederholen' in texte[0])
    ok('Wer kommt: mit Erinnerung um '+push_uhr(),'Wer kommt?' in texte[1] and 'Noch keine Antwort' in texte[1] and f'Um {push_uhr()} erinnert eine Push-Nachricht' in texte[1])
    ok('Entscheiden: wie auf der Karte','Findet statt' in texte[2] and 'Absagen' in texte[2] and 'bis 18:00' in texte[2])
    ok('Nachher: zuerst auf der Startseite, später im Archiv','auf deiner Startseite 24 Stunden lang «Anwesenheit kontrollieren»' in texte[3] and '«Auswertung» im Archiv' in texte[3] and 'So war es, bestätigen' in texte[3])
    ok('Präsenz: 4 Wochen oder Saison, Gamedays und Ref-Einsätze, nur Bestätigtes','Letzte 4 Wochen' in texte[4] and 'an Gamedays und als Ref' in texte[4] and 'Es zählt nur, was bestätigt ist.' in texte[4])
    e,o=(-4,-3) if schritt33() else (-2,-1); ok('Kalender: Nachricht an alle, danach Ordner mit Code',('Nachricht für WhatsApp' if schritt33() else 'Push-Nachricht') in texte[e] and 'Code' in texte[o] and 'eigene Übungen' in texte[o] and k.inner_text('#tut-go')=='Los geht’s')
    ok('Reiter unten passend',aktiv(k,'lernen' if schritt33() else 'ordner'))
    k.click('#tut-go'); drin(k); k.wait_for_timeout(900)
    ok('fertig: zurück auf Start, Karte weg, gemerkt',k.locator('#h-coach').count()==0 and k.locator('#nav[inert]').count()==0 and 'tutcoach' in DONE(11).split(','),(k.locator('#h-coach').count(),k.locator('#nav[inert]').count(),DONE(11)))
    k.reload(); drin(k); tab(k,'start'); k.wait_for_timeout(600); ok('auch nach dem Neuladen weg',k.locator('#h-coach').count()==0)
    k2=phone(b); login(k2,'k@x.ch'); k2.wait_for_timeout(900); ok('auf einem zweiten Handy auch',k2.locator('#h-coach').count()==0)
    # Im Profil: für Coaches und Admins, nicht für Mitglieder
    tab(k,'kontakt'); k.click('#profil'); falte(k,'konto'); t=k.inner_text('#p-konto')
    ok('Profil: «Tutorial für Coaches» gleich nach dem Tutorial',t.index('Tutorial ansehen')<t.index('Tutorial für Coaches')<t.index('Datenschutz')); k.locator('#tut-coach').scroll_into_view_if_needed(); snap(k,'tc_profil')
    k.click('#tut-coach'); k.wait_for_selector('#tut-go'); ok('vom Profil aus: wieder die Begrüssung',f'{N} Schritte' in k.inner_text('#app'))
    k.click('#tut-weg'); drin(k); k.wait_for_timeout(600); ok('Überspringen: zurück bei Kontakt',k.locator('#n-kontakt[aria-current=page]').count()==1 and k.locator('#profil').count()==1)
    tab(a,'kontakt'); a.click('#profil'); falte(a,'konto'); ok('Admin: Link auch da',a.locator('#tut-coach').count()==1); a.click('#close'); drin(a)
    tab(m,'kontakt'); m.click('#profil'); falte(m,'konto'); ok('Mitglied: kein Link',m.locator('#tut-coach').count()==0); m.click('#close'); drin(m)
    # Peter wird Coach und schliesst die Karte mit dem X: auch gemerkt
    sql("update public.profiles set role='coach',roles='{coach}' where number=7"); tick(m); tab(m,'start'); m.wait_for_timeout(400)
    ok('Peter ist jetzt Coach: Karte',m.locator('#h-coach').count()==1)
    m.click('#hc-x'); m.wait_for_timeout(800); ok('X: weg und gemerkt',m.locator('#h-coach').count()==0 and 'tutcoach' in DONE(7).split(','))
    tick(m); tab(m,'start'); ok('kommt nicht wieder',m.locator('#h-coach').count()==0)
    # Die Haken der Checkliste «Neu im Team» bleiben, wie sie sind
    ok('nur der eine Eintrag',DONE(7)=='tutcoach')
    ok('keine Fehler im Browser',not errs,errs)
