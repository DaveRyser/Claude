# Was nur der Globaladmin darf: Vereinspasswort ändern (mit Erinnerung nach 60 Tagen), eigene Rollen, Personen sperren.
# Mit Schritt 8. Alle Anmeldungen gelten hier als mit Code bestätigt, das Einrichten prüft zweifaktor.py.
from gemeinsam import *
with sync_playwright() as p:
    b=browser(p); msg=lambda g:(g.wait_for_timeout(400),g.inner_text('#msg'))[1]; send=lambda g:g.click('form [type=submit]'); h1=lambda g:g.inner_text('h1').replace('\n',' '); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    row=lambda g,n:g.locator(f'#list article:has-text("{n}")'); auf=lambda g,n:row(g,n).locator('[data-p]').click(); save=lambda g:(g.click('#save'),toast(g))[1]
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); c=phone(b); reg(c,'c@x.ch','Anna Test','12'); w=phone(b,320,640); reg(w,'w@x.ch','Wanda Weiss','9','white')
    sql("update public.profiles set role='globaladmin' where name='Dave Test'; update public.profiles set role='admin' where name='Anna Test'")
    for g in (a,c): g.reload(); drin(g)
    tab(a,'admin'); a.wait_for_selector('[data-ga]'); t=main(a); ok('Bereich des Globaladmins','Nur für dich als Globaladmin' in t and 'Heute geändert.' in t and a.locator('[data-ga]').count()==5); snap(a,'g_admin',True)
    tab(c,'admin'); c.wait_for_selector('[data-p]'); ok('ein Admin sieht ihn nicht',c.locator('[data-ga]').count()==0 and 'Nur für dich' not in main(c))
    ok('die Datenbank sagt Nein',call(c,'block_list') is None and call(c,'set_club_code',p_code='Gurten-Aare-12')=='kein_globaladmin' and call(c,'save_role',p_key=None,p_name='Fotos',p_contact=True)=='kein_globaladmin' and call(m,'block_person',p_id=sql("select id from public.profiles where name='Anna Test'"),p_on=True)=='kein_globaladmin')
    # Vereinspasswort
    a.click('#g-code'); ok('Formular',h1(a)=='Neues Vereinspasswort'); a.click('#c-idee'); v=a.input_value('#ccode'); ok('Vorschlag',len(v)>=12 and v.count('-')==3 and v[-2:].isdigit()); snap(a,'g_code')
    a.fill('#ccode','kurz'); send(a); ok('zu kurz','mindestens 8' in msg(a)); a.fill('#ccode','nur-fuer-den-test'); send(a); ok('das jetzige','jetzige' in msg(a)); a.fill('#ccode','x'*61); ok('höchstens 60 Zeichen',len(a.input_value('#ccode'))==60)
    a.fill('#ccode','Gurten-Aare-12'); send(a); a.wait_for_selector('#c-neu'); ok('das neue einmal anzeigen',a.inner_text('#c-neu')=='Gurten-Aare-12'); snap(a,'g_code_neu'); a.click('#c-copy'); ok('kopieren',toast(a) in ('Kopiert.','Markiert. Jetzt kopieren.'))
    a.click('#c-ok'); a.wait_for_selector('[data-ga]'); ok('zurück im Admin','Heute geändert.' in main(a) and 'Gurten' not in main(a))
    n=phone(b); signup(n,'n@x.ch'); join(n,'Nina Neu','3',c='nur-fuer-den-test'); ok('das alte gilt nicht mehr','stimmt nicht' in msg(n) or 'Vereinspasswort' in msg(n),msg(n)); join(n,'Nina Neu','3',c='Gurten-Aare-12'); skip(n); ok('das neue gilt','Hey Nina' in head(n)); n.close()
    # Erinnerung nach 60 Tagen
    sql("update private.club set set_at = ((private.today() - 61) + time '12:00') at time zone 'Europe/Zurich'"); a.reload(); drin(a); tab(a,'start'); ok('Erinnerung auf der Startseite',a.locator('#h-code').count()==1 and 'seit 61 Tagen' in main(a)); snap(a,'g_erinnerung')
    c.reload(); drin(c); tab(c,'start'); ok('nur beim Globaladmin',c.locator('#h-code').count()==0)
    tab(a,'admin'); a.wait_for_selector('[data-ga]'); ok('auch im Admin','Seit 61 Tagen gleich' in main(a)); tab(a,'start'); a.click('#h-code'); ok('führt zum Formular',h1(a)=='Neues Vereinspasswort'); a.click('#close'); drin(a); ok('zurück zum Start','Hey Dave' in head(a))
    sql("update private.club set set_at = ((private.today() - 59) + time '12:00') at time zone 'Europe/Zurich'"); a.reload(); drin(a); ok('vor 60 Tagen keine Erinnerung',a.locator('#h-code').count()==0); tab(a,'admin'); a.wait_for_selector('[data-ga]'); ok('aber der Hinweis im Admin','in 1 Tag' in main(a))
    # eigene Rollen
    a.click('#g-rollen'); a.wait_for_selector('#new-role'); t=main(a); ok('Rollen: noch keine eigenen, die festen mit Erklärung','Noch keine' in t and 'Materialverantwortlich' in t and 'Braucht Zwei-Faktor' in t and a.is_checked('#rcontact')); snap(a,'g_rollen',True)
    nr=lambda n,k=True:(a.fill('#rname',n),a.set_checked('#rcontact',k),a.click('#new-role [type=submit]'),a.wait_for_timeout(600))
    nr('F'); ok('Name zu kurz','2 bis 30' in msg(a)); nr('Coach'); ok('feste Rolle gibt es schon','gibt es schon' in msg(a)); nr('Fotos'); ok('erfasst','Fotos erfasst' in toast(a) and 'Steht bei den Kontakten' in main(a)); nr('fotos'); ok('doppelt','gibt es schon' in msg(a))
    nr('Material-Bus',False); ok('ohne Kontakte','Nicht bei den Kontakten' in main(a)); ok('Feld wieder leer',a.input_value('#rname')=='' if a.locator('#rname').count() else True); snap(a,'g_rollen_zwei',True)
    a.click('#back'); a.wait_for_selector('[data-p]'); auf(a,'Peter'); f=row(a,'Peter').locator('[data-x]',has_text='Fotos'); ok('eigene Rollen bei der Person',f.count()==1 and row(a,'Peter').locator('[data-x]',has_text='Material-Bus').count()==1)
    f.click(); ok('gespeichert','Gespeichert.' in save(a)); m.reload(); drin(m); tab(m,'kontakt'); ok('bei den Verantwortlichen','Verantwortliche' in main(m) and 'Fotos' in main(m))
    tab(w,'kontakt'); w.reload(); drin(w); tab(w,'kontakt'); ok('auch für andere','Peter Test' in main(w) and 'Fotos' in main(w)); snap(w,'g_kontakt',True)
    tab(a,'admin'); a.wait_for_selector('[data-ga]'); a.click('#g-rollen'); a.wait_for_selector('[data-r]'); a.locator('[data-r]').nth(0).click(); ok('ändern',h1(a)=='Rolle ändern' and a.input_value('#rname')=='Fotos'); snap(a,'g_rolle_aendern')
    a.fill('#rname','Fotografie'); a.set_checked('#rcontact',False); send(a); a.wait_for_selector('#new-role'); ok('umbenannt','Fotografie' in main(a)); w.reload(); drin(w); tab(w,'kontakt'); ok('nicht mehr bei Kontakten','Fotografie' not in main(w) and ('Peter Test' not in main(w) and 'Globaladmin (App)' in main(w) if MIT15 else w.locator('main section h2:text-is("Verantwortliche")').count()==0))
    a.locator('[data-r]').nth(0).click(); a.click('#del-t'); a.click('#del-1'); a.wait_for_selector('#new-role'); ok('gelöscht','Fotografie gelöscht' in toast(a) and 'Fotografie' not in main(a) and sql("select roles::text from public.profiles where name='Peter Test'")=='{}')
    # Personen sperren
    a.click('#back'); a.click('#g-sperren'); a.wait_for_selector('#sp-list article'); t=main(a); ok('Liste ohne mich','Aktiv: 4' in t and 'Dave Test' not in t and 'Gesperrt' not in t); snap(a,'g_sperren',True)
    a.fill('#bq','pet'); ok('suchen',a.locator('#sp-list article').count()==1 and a.evaluate("document.activeElement.id")=='bq'); a.click('[data-sp]'); ok('fragt nach','Peter Test sperren?' in main(a) and ('wenn ein Admin sie freigibt' if schritt23() else 'Vereinspasswort') in main(a)); snap(a,'g_sperren_frage'); a.click('#sp-no'); ok('abbrechen',a.locator('#sp-yes').count()==0)
    a.click('[data-sp]'); a.click('#sp-yes'); ok('gesperrt','Peter Test ist gesperrt' in toast(a) and 'Gesperrt: 1' in main(a)); ok('Datenbank',sql("select blocked_at is not null from public.profiles where name='Peter Test'")=='t')
    m.wait_for_selector('text=Dein Zugang ist gesperrt',timeout=12000); ok('Peter sieht nur noch das',m.locator('#nav').is_hidden() and call(m,'overview')['me']['blocked'] is True and call(m,'people') is None); snap(m,'g_gesperrt'); ok('alle Knöpfe gross genug',small(m)==[],small(m))
    ok('und taucht nirgends mehr auf','Peter' not in str(call(c,'people')) and 'Peter' not in str(call(w,'overview')))
    a.fill('#bq',''); a.click('[data-fr]'); ok('freigeben','wieder freigegeben' in toast(a) and 'Gesperrt' not in main(a)); m.wait_for_selector('#nav:not([hidden])',timeout=12000); ok('Peter ist wieder drin',m.locator('text=Dein Zugang ist gesperrt').count()==0 and len(tabs0(m))==6 and isinstance(call(m,'overview')['trainings'],list),head(m))
    ok('Anna kann niemanden sperren',call(c,'block_person',p_id=sql("select id from public.profiles where name='Peter Test'"),p_on=True)=='kein_globaladmin')
    w2=phone(b,320,640); login(w2,'a@x.ch'); tab(w2,'admin'); w2.wait_for_selector('[data-ga]'); w2.click('#g-sperren'); w2.wait_for_selector('#sp-list article'); snap(w2,'g_sperren_320',True); ok('alle Knöpfe gross genug',small(w2)==[],small(w2))
    for g in (a,m,c,w,w2): ok('nichts zu breit',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    aal2(a,False); ok('keine Fehler im Browser',not errs,errs)
