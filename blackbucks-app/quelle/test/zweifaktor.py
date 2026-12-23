# Zwei-Faktor für Admins: vor Schritt 8 ohne, danach einrichten, der Code nach dem Passwort, «Jetzt nicht», Passwort vergessen,
# und der Globaladmin setzt zurück. Die Codes der Authenticator-App rechnet hier der Ersatz für Supabase aus.
from gemeinsam import *
with sync_playwright() as p:
    b=browser(p); msg=lambda g:(g.wait_for_timeout(400),g.inner_text('#msg'))[1]; send=lambda g:g.click('form [type=submit]'); h1=lambda g:g.inner_text('h1').replace('\n',' '); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    pw=lambda g,m,w='sicher-12345':(g.fill('#email',m),g.fill('#pw',w),send(g))
    a=phone(b); aal2(a,False); reg(a,'a@x.ch','Dave Test','29'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); c=phone(b); reg(c,'c@x.ch','Anna Test','12')
    sql("update public.profiles set role='globaladmin' where name='Dave Test'; update public.profiles set role='admin' where name='Anna Test'")
    for g in (a,c,m): g.reload(); drin(g)
    # vor Schritt 8: alles wie bisher
    tab(a,'admin'); a.wait_for_selector('[data-p]'); ok('vor Schritt 8: Admin ohne Code','Mitglieder' in main(a) and 'Text von Schritt 8' in main(a) and a.locator('#a-zf,[data-ga]').count()==0)
    tab(a,'start'); ok('kein Hinweis vor Schritt 8',a.locator('#h-zf,#h-code').count()==0)
    # Schritt 8: Admins brauchen den Code
    step('8-sicherheit'); a.reload(); drin(a); ok('Hinweis auf der Startseite','Zwei-Faktor einrichten' in main(a) and a.locator('#h-zf').count()==1); snap(a,'z_hinweis')
    ok('die Datenbank gibt ohne Code nichts heraus',call(a,'people') is None and call(a,'block_list') is None and call(a,'set_club_code',p_code='Gurten-Aare-12')=='kein_globaladmin')
    tab(a,'admin'); ok('Admin-Reiter bleibt, zeigt aber nur den Hinweis',a.locator('#a-zf').count()==1 and a.locator('[data-p],[data-ga]').count()==0 and 'Zwei-Faktor einrichten' in main(a)); snap(a,'z_admin_zu')
    m.reload(); drin(m); ok('Mitglied merkt nichts',m.locator('#h-zf').count()==0 and 'Admin' not in tabs(m) and m.locator('#zcode').count()==0)
    # einrichten
    tab(a,'start'); a.click('#h-zf'); a.wait_for_function("document.querySelector('#zf-key')?.textContent.length>10"); key=a.inner_text('#zf-key').replace(' ','')
    ok('Schlüssel, Link und QR-Code',len(key)>=16 and a.get_attribute('#zf-app','href').startswith('otpauth://totp/Blackbucks:') and a.get_attribute('#zf-qr','src').startswith('data:image/svg+xml') and a.evaluate("(i=>i.complete&&i.naturalWidth>0)(document.querySelector('#zf-qr'))"))
    ok('Handy schlägt den Code vor',a.get_attribute('#zcode','autocomplete')=='one-time-code' and a.get_attribute('#zcode','inputmode')=='numeric'); ok('alle Knöpfe gross genug',small(a)==[],small(a)); snap(a,'z_einrichten',True)
    a.click('#zf-copy'); ok('Schlüssel kopieren',toast(a) in ('Schlüssel kopiert.','Schlüssel markiert. Jetzt kopieren.'))
    a.fill('#zcode','12ab'); send(a); ok('nur Ziffern','6 Ziffern' in msg(a)); a.fill('#zcode','000000'); send(a); ok('falscher Code','stimmt nicht' in msg(a))
    a.fill('#zcode',totp(a,'a@x.ch')); send(a); drin(a); ok('eingerichtet','Zwei-Faktor ist eingerichtet' in toast(a) and a.locator('#h-zf').count()==0 and 'Hey Dave' in head(a))
    tab(a,'admin'); a.wait_for_selector('[data-p]'); ok('Admin offen, mit dem Bereich des Globaladmins',a.locator('[data-ga]').count()==5 and 'Nur für dich als Globaladmin' in main(a)); ok('die Datenbank gibt es heraus',isinstance(call(a,'people'),list)); snap(a,'z_admin_offen',True)
    # Anna richtet auch ein, mitten in der Sitzung
    c.reload(); drin(c); tab(c,'admin'); c.click('#a-zf'); c.wait_for_function("document.querySelector('#zf-key')?.textContent.length>10"); c.click('#close'); drin(c); ok('Einrichten abbrechen geht',c.locator('#a-zf').count()==1)
    c.click('#a-zf'); c.wait_for_function("document.querySelector('#zf-key')?.textContent.length>10"); c.fill('#zcode',totp(c,'c@x.ch')); send(c); drin(c); c.wait_for_selector('#b-people[aria-expanded=false]'); ok('Anna eingerichtet, zurück im Admin, alles zu',c.locator('[data-ga]').count()==0 and isinstance(call(c,'people'),list))
    ok('abgebrochene Einrichtung ist aufgeräumt',sql("select count(*) from auth.mfa_factors f join auth.users u on u.id=f.user_id where u.email='c@x.ch'")=='1')
    # neu anmelden: nach dem Passwort kommt der Code
    z=phone(b); pw(z,'a@x.ch'); z.wait_for_selector('#zf-later'); ok('nach dem Passwort kommt der Code',h1(z)=='Bestätige, dass du es bist' and z.locator('#nav').is_hidden()); snap(z,'z_code'); ok('alle Knöpfe gross genug',small(z)==[],small(z))
    z.fill('#zcode','123'); send(z); ok('zu kurz','6 Ziffern' in msg(z)); z.fill('#zcode','000000'); send(z); ok('falsch','stimmt nicht' in msg(z)); snap(z,'z_code_falsch')
    z.click('#zf-later'); drin(z); ok('«Jetzt nicht»: weiter wie ein Mitglied',call(z,'people') is None and 'Hey Dave' in head(z))
    ok('ohne Code auch bei den Trainings wie ein Mitglied','Ordner' not in tabs(z) and (tab(z,'training'),z.locator('#plus').count()==0)[1])
    tab(z,'admin'); ok('Admin zeigt «Code eingeben»','Code eingeben' in main(z)); z.click('#a-zf'); z.wait_for_selector('#zf-later'); z.fill('#zcode',totp(z,'a@x.ch')); send(z); drin(z); z.wait_for_selector('#b-people[aria-expanded=false]')
    ok('mit Code: Admin offen, mit Ordner',isinstance(call(z,'people'),list) and z.locator('[data-ga]').count()==5 and 'Ordner' in tabs(z))
    z.reload(); drin(z); ok('nach dem Neuladen kein Code mehr nötig',z.locator('#zcode').count()==0 and isinstance(call(z,'people'),list))
    z2=phone(b,320,640); pw(z2,'a@x.ch'); z2.wait_for_selector('#zf-later'); snap(z2,'z_code_320'); z2.reload(); z2.wait_for_selector('#zf-later'); ok('neu geöffnet: fragt wieder nach dem Code',h1(z2)=='Bestätige, dass du es bist'); z2.close()
    # Passwort vergessen: mit Zwei-Faktor braucht es zuerst den Code aus der App
    out(z); z.fill('#email','a@x.ch'); z.click('#to-forgot'); send(z); z.wait_for_selector('#nochmals'); z.fill('#code',mailcode(z,'a@x.ch')); z.fill('#pw','ganz-neu-123'); send(z)
    z.wait_for_selector('#zf-teil:not([hidden])'); ok('fragt nach dem Code aus der App','Authenticator-App' in msg(z) and z.locator('#code').is_hidden() and z.locator('#nav').is_hidden()); snap(z,'z_neupw')
    z.fill('#zcode','000000'); send(z); ok('falscher Code','stimmt nicht' in msg(z)); z.fill('#zcode',totp(z,'a@x.ch')); send(z); drin(z)
    ok('neues Passwort gespeichert, ohne nochmals nach dem Code zu fragen','Neues Passwort gespeichert' in toast(z) and z.locator('#zcode').count()==0 and isinstance(call(z,'people'),list))
    ok('andere Geräte sind abgemeldet',sessions('a@x.ch')==1 and stale(a)); a.close(); out(z); pw(z,'a@x.ch','ganz-neu-123'); z.wait_for_selector('#zf-later'); z.fill('#zcode',totp(z,'a@x.ch')); send(z); drin(z)
    # der Globaladmin setzt zurück
    tab(z,'admin'); z.click('#g-zf'); z.wait_for_selector('[data-za]'); t=main(z); ok('Liste der Admins','Anna Test' in t and 'Dave Test (du)' in t and t.count('Eingerichtet')==2 and z.locator('[data-za]').count()==2); snap(z,'z_liste',True)
    sql("update public.profiles set role='admin' where name='Peter Test'"); z.click('#back'); z.click('#g-zf'); z.wait_for_selector('[data-za]'); ok('Admin ohne Zwei-Faktor','Noch nicht eingerichtet' in main(z) and z.locator('[data-za]').count()==2)
    anna='[aria-label="Zwei-Faktor von Anna Test zurücksetzen"]'; z.click(anna); ok('fragt nach','Bei Anna zurücksetzen?' in main(z) and 'nach einer Stunde' in main(z)); snap(z,'z_frage'); z.click('#za-no'); ok('abbrechen',z.locator('#za-yes').count()==0)
    z.click(anna); z.click('#za-yes'); ok('zurückgesetzt','Bei Anna Test zurückgesetzt' in toast(z) and z.locator('[data-za]').count()==1)
    ok('Anna hat keine App mehr und ist überall abgemeldet',sql("select count(*) from auth.mfa_factors f join auth.users u on u.id=f.user_id where u.email='c@x.ch'")=='0' and sessions('c@x.ch')==0 and stale(c))
    c2=phone(b); pw(c2,'c@x.ch'); drin(c2); ok('Anna meldet sich an und richtet neu ein','Zwei-Faktor einrichten' in main(c2) and c2.locator('#zcode').count()==0 and call(c2,'people') is None)
    sql("update public.profiles set role='mitglied' where name='Peter Test'"); ok('bei einem Mitglied geht es nicht',call(z,'reset_2fa',p_id=sql("select id from public.profiles where name='Peter Test'"))=='kein_ziel' and sessions('m@x.ch')==1)
    ok('Anna kann das nicht',call(c2,'reset_2fa',p_id=sql("select id from public.profiles where name='Dave Test'"))=='kein_globaladmin' and call(c2,'admins_2fa') is None)
    # bei sich selbst: gleich neu einrichten
    z.click('#back'); z.click('#g-zf'); z.wait_for_selector('[data-za]'); z.click('[aria-label="Zwei-Faktor von Dave Test zurücksetzen"]'); ok('fragt bei sich anders','Bei dir zurücksetzen?' in main(z)); z.click('#za-yes')
    z.wait_for_function("document.querySelector('#zf-key')?.textContent.length>10"); ok('bei sich selbst: gleich neu einrichten',h1(z)=='Zwei-Faktor einrichten' and sql("select count(*) from auth.mfa_factors f join auth.users u on u.id=f.user_id where u.email='a@x.ch' and status='verified'")=='0')
    z.fill('#zcode',totp(z,'a@x.ch')); send(z); drin(z); ok('wieder eingerichtet','Zwei-Faktor ist eingerichtet' in toast(z)); tab(z,'admin'); z.wait_for_selector('[data-p]'); ok('und Admin offen',z.locator('[data-ga]').count()==5)
    for g in (z,c2): ok('nichts zu breit',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    ok('keine Fehler im Browser',not errs,errs)
