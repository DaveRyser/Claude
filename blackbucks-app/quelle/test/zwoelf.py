# Schritt 12: Teamfarbe Grün, Bilder je nach Verein oder Team, Trainings mehrerer Teams, gesperrte Personen ganz löschen,
# «Dein Konto» im Profil, Abmelden nach der Zeit ohne Benutzung (im Test 60 Minuten statt 10).
from gemeinsam import *
with sync_playwright() as p:
    b=browser(p); send=lambda g:g.click('form [type=submit]'); h1=lambda g:g.inner_text('h1').replace('\n',' '); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    fertig=lambda g:(send(g),g.wait_for_selector('form',state='detached'),g.wait_for_timeout(500))
    bilder=lambda g:g.evaluate("[...document.querySelectorAll('[name=pic]')].map(r=>r.value).join()"); bild=lambda g:g.evaluate("[...document.querySelectorAll('[name=pic]')].find(r=>r.checked)?.value")
    karte=lambda g,t:g.locator(f'main article:has(:text("{t}"))').first
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); k=phone(b); reg(k,'k@x.ch','Kim Coach','11'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); w=phone(b); reg(w,'w@x.ch','Wanda Weiss','9','white')
    n=phone(b); reg(n,'n@x.ch','Neun Weg','19')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29; update public.profiles set role='coach',roles='{coach}' where number=11")
    for g in (a,k): g.reload(); drin(g)
    ok('Bilder liegen neben der App',a.evaluate("new Promise(r=>{const i=new Image();i.onload=()=>r(i.naturalWidth);i.onerror=()=>r(0);i.src='bilder/playoffs.jpg';})")==256)
    # ---- Grün ----
    tab(a,'admin'); a.click('#b-teams'); a.wait_for_selector('#new-team'); ok('fünf Farben, mit Grün',a.locator('#new-team [name=look]').count()==5 and 'Grün' in a.inner_text('#new-team'))
    a.fill('#tname','Team Women'); a.locator('#new-team label:has(input[value=gruen])').click(); a.click('#new-team [type=submit]'); a.wait_for_timeout(900)
    g_=sql("select key from public.teams where name='Team Women'"); ok('grünes Team',sql(f"select look from public.teams where key='{g_}'")=='gruen')
    ok('Kachel grün',a.evaluate(f"getComputedStyle(document.querySelector('#te-{g_} span')).backgroundColor")=='rgb(47, 74, 36)'); snap(a,'zw_gruen',True)
    sql(f"update public.profiles set teams='{{{g_}}}', team='{g_}' where number=19")
    # ---- Bilder: zuerst für wen, dann die passenden Bilder ----
    tab(a,'kalender'); a.click('#plus'); a.click('[data-neu=event]'); a.wait_for_selector('#pics-grid',state='attached')
    ok('Verein: HV, Bowls, Weekend, Event und die vier für alle',bilder(a)=='verein,hv,bowls,weekend,film,home,playoffs,training' and bild(a)=='verein')
    a.fill('#title','Blackbucks Bowl'); ok('Titel «Bowl»: Bild Bowls, mit Anmeldung',bild(a)=='bowls' and a.is_checked('#sign'))
    a.locator('.fw label:has-text("Black")').click(); a.wait_for_timeout(200)
    ok('Team Black: Event und Gameday schwarz, dazu die vier',bilder(a)=='event-black,gameday-black,film,home,playoffs,training' and bild(a)=='event-black')
    a.click('#pics-open'); a.locator('.pics label:has(input[value=playoffs])').click(); ok('Playoffs gewählt',bild(a)=='playoffs' and 'Playoffs' in a.inner_text('#pic-name'))
    a.locator('.fw label:has-text("Women")').click(); a.wait_for_timeout(200)
    ok('zwei Teams: beide Farben, mit Namen',bilder(a)=='event-black,gameday-black,event-gruen,gameday-gruen,film,home,playoffs,training' and 'Event Women' in a.inner_text('#pics-grid') and bild(a)=='playoffs')
    snap(a,'zw_bilder',True)
    a.fill('#day',D(12)); a.fill('#time','10:00'); a.fill('#place','Allmend'); fertig(a)
    ok('gespeichert mit Bild und Art',sql("select pic||' '||kind||' '||array_to_string(teams,',') from public.events where title='Blackbucks Bowl'")==f'playoffs gameday black,{g_}')
    tick(m); tab(m,'kalender'); ok('Mitglied sieht das Bild',"playoffs.jpg" in karte(m,'Blackbucks Bowl').locator('[data-foto]').first.evaluate("e=>getComputedStyle(e).backgroundImage"))
    ok('quadratisch',karte(m,'Blackbucks Bowl').locator('[data-foto]').first.evaluate("e=>{const r=e.getBoundingClientRect();return Math.abs(r.width-r.height)<1}")); snap(m,'zw_kalender',True)
    a.click('#plus'); a.click('[data-neu=event]'); a.fill('#title','Grillabend'); ok('Verein ohne Wahl: Event schwarz','verein' == bild(a)); a.fill('#day',D(14)); a.fill('#time','18:00'); a.fill('#place','Wankdorf'); fertig(a)
    ok('Vereinsbild gespeichert',sql("select pic from public.events where title='Grillabend'")=='verein')
    sql("insert into public.events (kind, title, place, starts_at) values ('hv', 'Alte HV', 'Bern', now() + interval '20 days')"); tick(m)
    ok('altes Event ohne Bild: passend zur Art',"hv.jpg" in karte(m,'Alte HV').locator('[data-foto]').first.evaluate("e=>getComputedStyle(e).backgroundImage"))
    tab(k,'kalender'); k.click('#plus'); k.click('[data-neu=event]'); k.wait_for_selector('#pics-grid',state='attached'); ok('Coach: nur die Bilder seines Teams',bilder(k)=='event-black,gameday-black,film,home,playoffs,training'); k.click('#close')
    # ---- Trainings mehrerer Teams: nur Admins ----
    tab(k,'training'); k.click('#plus'); k.wait_for_selector('form')
    if MIT13: ok('ab Schritt 13 Coach: Teams zum Ankreuzen',k.locator('[name=teams]').count()==3) # Schritt 13: Coaches planen für alle Teams
    else: ok('Coach: keine Teams zum Ankreuzen',k.locator('[name=teams]').count()==0)
    k.click('#close')
    tab(a,'training'); a.click('#plus'); a.wait_for_selector('form'); ok('Admin: Teams zum Ankreuzen, ohne Verein',a.locator('[name=teams]').count()==3 and a.locator('.fw label:has-text("Verein")').count()==0); ok('der Hinweis passt zu Trainings','wenn sie zusammen trainieren' in main(a) and 'einzuladen' not in main(a))
    a.locator('.fw label:has-text("White")').click(); a.fill('#day',D(5)); a.fill('#from','18:15'); a.fill('#to','19:45'); a.fill('#place','Neufeld'); snap(a,'zw_training_form',True); send(a); a.wait_for_selector('form',state='detached'); a.wait_for_timeout(500)
    t_=sql("select id from public.trainings where place='Neufeld'"); ok('für Black und White',sql(f"select array_to_string(teams,',') from public.trainings where id={t_}")=='black,white')
    for g in (m,w): tick(g); tab(g,'training')
    ok('Black sieht es, mit beiden Teams',m.locator(f'#v{t_}-1').count()==1 and 'Team Black und White' in main(m)); ok('White auch',w.locator(f'#v{t_}-1').count()==1)
    w.click(f'#v{t_}-1'); w.wait_for_timeout(600); tick(m); m.click(f'#tr{t_}'); m.locator(f'[data-who="{t_}"]').first.click(); m.wait_for_timeout(300); ok('Wanda steht bei Black auf der Liste','Wanda Weiss' in main(m)); snap(m,'zw_training_gemeinsam',True)
    tick(k); tab(k,'training'); k.click(f'#tr{t_}'); k.wait_for_timeout(150); n_=k.locator(f'[data-act=aendern][data-id="{t_}"]').count()
    if MIT13: ok('ab Schritt 13 ändert der Coach auch das gemeinsame',n_>0)
    else: ok('Coach Black ändert das gemeinsame nicht',n_==0)
    tick(a); tab(a,'training'); a.click(f'#tr{t_}'); a.locator(f'[data-act=aendern][data-id="{t_}"]').first.click(); a.wait_for_selector('form'); ok('beim Ändern angekreuzt',sorted(a.evaluate("[...document.querySelectorAll('[name=teams]:checked')].map(x=>x.value)"))==['black','white'])
    a.locator('.fw label:has-text("White")').click(); ok('Warnung: Antworten fallen weg',a.locator('#h-teams').is_visible()); send(a); a.wait_for_selector('form',state='detached'); a.wait_for_timeout(500)
    ok('nur noch Black, die Antwort von White ist weg',sql(f"select array_to_string(teams,',') from public.trainings where id={t_}")=='black' and sql(f"select count(*) from public.votes where training_id={t_}")=='0')
    tick(w); ok('White sieht es nicht mehr',w.locator(f'#v{t_}-1').count()==0)
    # ---- Kontakt und Profil: «Dein Konto» steht im Profil ----
    tab(m,'kontakt'); ok('Kontakt: Personen, kein «Dein Konto»','Dein Konto' not in main(m) and m.locator('#out').count()==0 and m.locator('#profil').count()==1)
    m.click('#profil'); falte(m,'konto'); t=m.inner_text('#f-konto'); ok('Profil: Dein Konto mit Tutorial, Datenschutz, Abmelden, Version',all(x in t for x in ('Dein Konto','Tutorial ansehen','Datenschutz','Abmelden',VERSION))); snap(m,'zw_profil',True)
    m.click('[data-ds]'); ok('Datenschutz öffnet sich',m.locator('#sheet').count()==1 and '10 Minuten' in m.inner_text('#sheet')); m.keyboard.press('Escape'); m.click('#close'); drin(m)
    # ---- Abmelden nach der Zeit ohne Benutzung ----
    alt=lambda g,mi:g.evaluate(f"localStorage.setItem('bb-zuletzt',String(Date.now()-{mi}*60000))")
    alt(m,59); m.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); m.wait_for_timeout(800); ok('59 Minuten: noch angemeldet',m.locator('#nav:not([hidden])').count()==1)
    s0=sessions('m@x.ch'); alt(m,61); m.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); m.wait_for_selector('#to-signup')
    ok('zu lange weg: abgemeldet, mit Hinweis und E-Mail',m.input_value('#email')=='m@x.ch' and 'Zur Sicherheit abgemeldet' in m.inner_text('#msg')); ok('auch bei Supabase abgemeldet',sessions('m@x.ch')==s0-1,(s0,sessions('m@x.ch'))); snap(m,'zw_abgemeldet')
    login(m,'m@x.ch'); ok('wieder angemeldet',m.locator('#nav:not([hidden])').count()==1)
    # Beim Schliessen merkt sich die App die Zeit. Darum öffnet der Test eine neue Seite, die vorher eine alte Zeit sieht.
    def offen(mi):
        q=m.context.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); q.add_init_script(f"localStorage.setItem('bb-zuletzt',String(Date.now()-{mi}*60000))"); q.goto(B+'blackbucks-app/'); return q
    q=offen(61); q.wait_for_selector('#to-signup'); ok('beim Öffnen nach langer Zeit: gleich das Anmelden','Zur Sicherheit abgemeldet' in q.inner_text('#msg') and sessions('m@x.ch')==0); q.close()
    m.reload(); m.wait_for_selector('#to-signup'); login(m,'m@x.ch')
    q=offen(59); q.wait_for_selector('#nav:not([hidden])'); ok('nach kurzer Zeit: angemeldet',q.locator('#nav:not([hidden])').count()==1); q.close()
    # ---- Globaladmin löscht eine gesperrte Person ----
    i9=sql("select id from public.profiles where number=19"); tab(a,'admin'); a.wait_for_selector('[data-ga]'); ok('Menü sagt es',('gesperrte ganz löschen' in main(a)))
    a.click('#g-sperren'); a.wait_for_selector('#sp-list article'); ok('Aktive: kein Löschen',a.locator(f'#dl-{i9}').count()==0)
    a.click(f'#sp-{i9}'); a.click('#sp-yes'); a.wait_for_selector(f'#dl-{i9}'); ok('gesperrt: «Ganz löschen» erscheint',a.locator(f'#fr-{i9}').count()==1)
    a.click(f'#dl-{i9}'); ok('fragt nach, sagt was bleibt',a.locator('#sp-delyes').count()==1 and 'ganz löschen?' in main(a) and 'bleiben für den Verein' in main(a)); a.click('#sp-delno'); ok('Abbrechen',a.locator('#sp-delyes').count()==0)
    a.click(f'#dl-{i9}'); snap(a,'zw_loeschen',True); a.click('#sp-delyes'); a.wait_for_timeout(1200)
    ok('gelöscht, auch das Konto','gelöscht' in toast(a) and sql(f"select count(*) from auth.users where id='{i9}'")=='0' and sql(f"select count(*) from public.profiles where id='{i9}'")=='0' and a.locator(f'#dl-{i9}').count()==0)
    n.reload(); n.wait_for_selector('#to-signup,#code',timeout=15000); ok('die gelöschte Person ist draussen',n.locator('#nav:not([hidden])').count()==0)
    # eine Teamfarbe aus einer späteren Version: das Team erscheint wie der Verein, ohne Fehler
    def rot(route):
        r=route.fetch(); j=r.json()
        def um(x):
            if isinstance(x,dict): return {k:('rot' if k=='look' and v=='gruen' else um(v)) for k,v in x.items()}
            return [um(v) for v in x] if isinstance(x,list) else x
        route.fulfill(response=r,json=um(j))
    a.route('**/rpc/overview*',rot); a.reload(); drin(a); tab(a,'admin'); a.click('#b-teams'); a.wait_for_timeout(500)
    ok('unbekannte Farbe: Teams erscheinen, wie der Verein','Team Women' in main(a) and a.locator(f'#te-{g_}').count()==1)
    tab(a,'kontakt'); a.wait_for_timeout(300); tab(a,'training'); a.wait_for_timeout(300); ok('unbekannte Farbe: Kontakt und Training laufen',len(main(a))>20)
    a.unroute('**/rpc/overview*'); a.reload(); drin(a)
    ok('keine Fehler im Browser',not errs,errs)
