# Version 18 mit Schritt 15: Kontakt ohne Admins, nur ein Globaladmin. Mitteilungen als Stapel, «Mehrere Teams» auf der Startseite,
# kurze Sperre der Schalter, die sofort speichern, klarere Folie 3 im Tutorial für Coaches.
from gemeinsam import *
import time
uid=lambda n:sql(f"select id from public.profiles where number={n}")
with sync_playwright() as p:
    b=browser(p); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); x=phone(b); reg(x,'x@x.ch','Xenia Zwei','30'); w=phone(b); reg(w,'w@x.ch','Wanda Admin','9'); m=phone(b); reg(m,'m@x.ch','Peter Test','7')
    sql("""update public.profiles set role='globaladmin',roles='{}',created_at=now()-interval '300 days' where number=29;
      update public.profiles set role='globaladmin',roles='{}',created_at=now()-interval '5 days' where number=30;
      update public.profiles set role='admin',roles='{admin}' where number=9;
      update public.profiles set role='coach',roles='{coach,material}',done='{tutcoach}' where number=7""")
    # ---- Kontakt: kein Admin, ein Globaladmin ----
    tick(m); tab(m,'kontakt'); t=main(m)
    ok('Kontakt: Globaladmin als Ansprechperson für die App','Dave Test' in t and 'Globaladmin (App)' in t,t[:600])
    ok('Admin steht nicht dort, der zweite Globaladmin auch nicht','Wanda Admin' not in t and 'Xenia Zwei' not in t)
    ok('Verantwortliche: Amt wie bisher, Globaladmin zuletzt',t.index('Peter Test')<t.index('Materialverantwortlich')<t.index('Dave Test')); snap(m,'fz_kontakt',True)
    sql("update public.profiles set blocked_at=now() where number=29"); tick(m); tab(m,'kontakt')
    ok('erster Globaladmin gesperrt: der zweite steht da','Xenia Zwei' in main(m) and 'Dave Test' not in main(m))
    sql("update public.profiles set blocked_at=null where number=29")
    # ---- Mitteilungen als Stapel ----
    me=uid(29)
    sql(f"""insert into private.notices (title, text, created_by, created_at) values ('Erste Mitteilung', 'Alt', '{me}', now() - interval '2 hours'),
      ('Zweite Mitteilung', 'Mittel', '{me}', now() - interval '1 hour'), ('Dritte Mitteilung', 'Neu', '{me}', now())""")
    tick(m); tab(m,'start'); m.wait_for_timeout(400)
    ok('drei Mitteilungen: eine ganz, zwei schauen hervor',m.locator('[data-note]').count()==1 and m.locator('#m-alle').count()==1 and '2 weitere Mitteilungen' in m.inner_text('#m-alle'))
    top=m.locator('article:has([data-note])').first.inner_text(); snap(m,'fz_stapel')
    h1=m.evaluate("document.querySelector('#m-alle').getBoundingClientRect().height")
    ok('braucht wenig Platz (statt zwei ganzen Karten)',h1<110,h1)
    m.click('#m-alle'); m.wait_for_timeout(300)
    ok('antippen: alle drei, mit «Weniger anzeigen»',m.locator('[data-note]').count()==3 and m.locator('#m-weniger').count()==1 and m.evaluate("document.activeElement.id")=='m-weniger'); snap(m,'fz_alle',True)
    m.click('#m-weniger'); m.wait_for_timeout(300); ok('und wieder gestapelt',m.locator('[data-note]').count()==1 and m.evaluate("document.activeElement.id")=='m-alle')
    m.locator('[data-note]').first.click(); m.wait_for_timeout(500)
    ok('oberste weggeklickt: die nächste rückt nach',m.locator('[data-note]').count()==1 and '1 weitere Mitteilung' in m.inner_text('#m-alle') and m.locator('article:has([data-note])').first.inner_text()!=top)
    m.locator('[data-note]').first.click(); m.wait_for_timeout(500)
    ok('nur noch eine: kein Stapel mehr',m.locator('[data-note]').count()==1 and m.locator('#m-alle').count()==0)
    tick(m); ok('bleibt so nach dem Neuladen',m.locator('[data-note]').count()==1 and m.locator('#m-alle').count()==0)
    # ---- Startseite: mehr als zwei Teams ----
    sql("insert into public.teams (key, name, look, created_at) values ('women', 'Team Women', 'gruen', now()) on conflict (key) do nothing")
    sql("update public.profiles set teams='{black,white}' where number=7"); tick(m); tab(m,'start'); m.wait_for_timeout(300)
    ok('zwei Teams: beide Namen','Team Black und White' in m.inner_text('#app header'))
    sql("update public.profiles set teams='{black,white,women}' where number=7"); tick(m); tab(m,'start'); m.wait_for_timeout(300)
    ok('drei Teams: «Mehrere Teams»','Mehrere Teams' in m.inner_text('#app header') and 'Women' not in m.inner_text('#app header')); snap(m,'fz_teams')
    # ---- Schalter, die sofort speichern: kurz gesperrt ----
    sql(f"insert into private.phones (user_id, phone, shown) values ('{uid(7)}', '+41791234567', true) on conflict (user_id) do nothing"); tick(m)
    tab(m,'kontakt'); m.click('#profil'); m.wait_for_selector('#k-wa'); was=m.is_checked('#k-wa')
    m.locator('label:has(#k-wa)').click(); m.wait_for_timeout(500)
    ok('WhatsApp umgeschaltet und kurz gesperrt',m.is_checked('#k-wa')!=was and m.is_disabled('#k-wa') and sql(f"select wa::text from private.phones where user_id='{uid(7)}'")==str(not was).lower())
    m.locator('label:has(#k-wa)').click(force=True); m.wait_for_timeout(200)
    ok('doppeltes Tippen schaltet nicht zurück',m.is_checked('#k-wa')!=was and sql(f"select wa::text from private.phones where user_id='{uid(7)}'")==str(not was).lower())
    m.wait_for_timeout(1600); ok('danach wieder frei',not m.is_disabled('#k-wa'))
    m.click('#close'); drin(m)
    # ---- Tutorial für Coaches, Folie 3: nur dieses eine Training ----
    tab(m,'kontakt'); m.click('#profil'); m.wait_for_selector('#tut-coach'); m.click('#tut-coach'); m.wait_for_selector('#tut-go')
    for i in range(3): m.click('#tut-go'); m.wait_for_timeout(250)
    t=m.inner_text('#app'); ok('Folie 3: klar, dass nur dieses Training abgesagt wird','tippe bei diesem Training auf «Training absagen»' in t and 'Die anderen Trainings bleiben, wie sie sind.' in t and 'jedes Training' not in t); snap(m,'fz_folie3')
    m.click('#tut-weg'); drin(m)
    ok('keine Fehler im Browser',not errs,errs)
