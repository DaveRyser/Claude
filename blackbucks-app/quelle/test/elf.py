# Schritt 11: Übungen von Coaches warten auf die Prüfung durch die Rolle «Trainingsordner (Verwaltung)».
# Rotes «New» neben dem Plus, Liste mit rotem Streifen, Freigeben und Ändern, «Prüfung deiner Übung» für Coaches, nur Löschen.
from gemeinsam import *
import os
W=os.environ['W']; BILD=W+'/skizze11.png'
from PIL import Image,ImageDraw
im=Image.new('RGB',(800,500),'white'); d=ImageDraw.Draw(im); [d.ellipse((x-22,y-22,x+22,y+22),fill=(140,120,0)) for x,y in ((120,120),(400,80),(650,200))]; im.save(BILD)
with sync_playwright() as p:
    b=browser(p); send=lambda g:g.click('form [type=submit]'); h1=lambda g:g.inner_text('h1').replace('\n',' '); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    row=lambda g,n:g.locator(f'#list article:has-text("{n}")'); X=lambda g,k:g.locator(f'[id="x-{k}"]'); auf=lambda g,n:row(g,n).locator('[data-p][aria-expanded=false]').count() and row(g,n).locator('[data-p]').click()
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); k=phone(b); reg(k,'k@x.ch','Kim Coach','11'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); v=phone(b,320,640); reg(v,'v@x.ch','Vera Verwaltung','5')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29; update public.profiles set role='coach',roles='{coach}' where number=11")
    for g in (a,k): g.reload(); drin(g)
    # ---- die Rolle: Admins kreuzen sie an, sie steht nirgends ----
    tab(a,'admin'); a.wait_for_selector('[data-p]'); auf(a,'Vera'); ok('Rolle zum Ankreuzen',X(a,'ordner_verwaltung').count()==1 and 'Trainingsordner (Verwaltung)' in row(a,'Vera').inner_text())
    X(a,'ordner_verwaltung').click(); a.click('#save'); a.wait_for_timeout(900); ok('gespeichert',sql("select array_to_string(roles,',') from public.profiles where number=5")=='ordner_verwaltung')
    ok('in der Liste der Admins steht sie','Trainingsordner (Verwaltung)' in row(a,'Vera').inner_text())
    a.wait_for_selector('[data-ga]'); a.click('#g-rollen'); a.wait_for_selector('#new-role'); t=main(a); ok('Globaladmin: feste Rolle mit Erklärung','Trainingsordner (Verwaltung)' in t and 'Prüft die Übungen der Coaches' in t and 'schlägt Übungen für den Ordner vor' in t); a.click('#back') if a.locator('#back').count() else None
    v.reload(); drin(v); ok('Verwaltung: Reiter Ordner, auch als Mitglied','Ordner' in tabs(v))
    tab(m,'kontakt'); ok('nicht bei den Kontakten','Vera Verwaltung' not in main(m)); tab(m,'start'); ok('nicht auf der Startseite','Vera Verwaltung' not in main(m))
    tab(v,'kontakt'); ok('auch bei sich selbst nicht als Aufgabe','Trainingsordner (Verwaltung)' not in main(v)); v.click('#profil'); v.wait_for_selector('form')
    ok('Profil: die Rolle macht die Nummer nicht sichtbar','sieht im Moment niemand' in main(v) or 'sieht im Moment niemand' in v.inner_text('body')); v.click('#close'); drin(v)
    # ---- Themen ordnet nur die Verwaltung ----
    tab(v,'ordner'); v.wait_for_selector('#o-plus'); ok('Verwaltung: Code für Mitglieder, kein New',v.locator('#o-code').count()==1 and v.locator('#o-new').count()==0)
    v.click('#o-plus'); ok('Plus: Übung und Thema',v.locator('#sheet [data-on=thema]').count()==1 and v.locator('#sheet [data-on=uebung]').count()==1); v.click('#sheet [data-on=thema]'); v.fill('#oname','Basics'); v.fill('#oinfo','Die Grundlagen.'); send(v); v.wait_for_selector('#back')
    ok('Thema erstellt','Basics' in h1(v) and v.locator('#o-pen').count()==1); v.click('#back')
    tab(k,'ordner'); k.wait_for_selector('#o-plus'); ok('Coach: kein New',k.locator('#o-new').count()==0); k.click('[data-ot]:has-text("Basics")'); k.wait_for_timeout(300); ok('Coach ändert kein Thema',k.locator('#o-pen').count()==0 and k.locator('#o-plus').count()==1)
    k.click('#o-plus'); ok('Plus beim Coach: nur Neue Übung, ohne Prüfung',k.locator('#sheet [data-on=thema]').count()==0 and k.locator('#sheet [data-on=pruefung]').count()==0 and 'prüft sie' in k.inner_text('#sheet')); snap(k,'e_plus_coach')
    # ---- Coach erstellt eine Übung: sie wartet ----
    k.click('#sheet [data-on=uebung]'); ok('Hinweis im Formular','prüft die Verwaltung' in k.inner_text('body')); k.fill('#otitel','Kim-Drill'); k.set_input_files('#o-pfile',BILD); k.wait_for_selector('#o-pimg'); k.fill('#okurz','Schnell reagieren.'); k.fill('#oschritte','Start\nSprint\nStopp'); k.fill('#omaterial','4 Hütchen')
    send(k); k.wait_for_selector('[data-oq]'); ok('danach: Prüfung deiner Übung','Prüfung deiner Übung' in h1(k) and 'prüft die Übung' in toast(k) and k.locator('[data-oq]').count()==1)
    ok('roter Streifen links',k.evaluate("getComputedStyle(document.querySelector('[data-oq] span[aria-hidden]')).backgroundColor")=='rgb(194, 35, 27)'); ok('eingereicht am, Thema','Eingereicht am' in main(k) and 'Basics' in main(k)); snap(k,'e_pruefung_coach',True)
    ok('in der Datenbank wartet sie',sql("select (approved_at is null)::text from private.eintraege where titel='Kim-Drill'")=='true')
    k.click('[data-oq]'); k.wait_for_timeout(400); t=main(k); ok('Ansicht: wird geprüft, Ablauf, nur Löschen','Wird geprüft' in t and 'Ablauf' in t and 'Hütchen' in t and k.locator('#o-pen').count()==0 and k.locator('#oq-ok').count()==0 and k.locator('#oq-edit').count()==0 and k.locator('#del-t').count()==1)
    ok('Bild der Übung da',k.locator('main [data-foto]').count()>=1); snap(k,'e_ansicht_coach',True)
    k.click('#back'); k.click('#back'); k.wait_for_timeout(300); ok('zurück, wo er war','Basics' in h1(k) and 'Kim-Drill' not in main(k))
    k.click('#o-plus'); ok('Plus: Block «Prüfung deiner Übung»','Prüfung deiner Übung' in k.inner_text('#sheet') and '1 Übung wartet' in k.inner_text('#sheet')); snap(k,'e_plus_block'); k.click('#sheet [data-on=pruefung]'); k.wait_for_selector('[data-oq]'); ok('führt zur Liste',k.locator('[data-oq]').count()==1); k.click('#back')
    # ---- Mitglied mit Code sieht sie nicht ----
    c=sql("select ordner_code from private.club"); tab(m,'kontakt'); m.fill('#ocode',c); m.click('#oc [type=submit]'); m.wait_for_selector('#o-code, [data-ot]'); m.click('[data-ot]:has-text("Basics")'); m.wait_for_timeout(500)
    ok('Mitglied: noch nichts im Thema','Kim-Drill' not in main(m) and 'bald' in main(m))
    # ---- Verwaltung prüft: rotes New neben dem Plus ----
    tab(v,'ordner'); v.wait_for_selector('#o-new'); ok('rotes New mit Zahl',v.inner_text('#o-new').split()==['New','1'] and v.evaluate("getComputedStyle(document.querySelector('#o-new')).backgroundColor")=='rgb(194, 35, 27)')
    ok('neben dem Plus, alles passt auf 320 Pixel',v.evaluate("document.querySelector('#o-new').getBoundingClientRect().right<=document.querySelector('#o-plus').getBoundingClientRect().left"))
    ok('Titel bleibt ganz',v.evaluate("(h=>h.scrollWidth<=h.clientWidth+1)(document.querySelector('#app header h1'))"),v.evaluate("(h=>[h.scrollWidth,h.clientWidth,getComputedStyle(h).fontSize,h.getBoundingClientRect().width,innerWidth])(document.querySelector('#app header h1'))")); snap(v,'e_new')
    v.click('#o-new'); v.wait_for_selector('[data-oq]'); t=main(v); ok('Übungen prüfen: von wem, wann, wo',h1(v)=='Übungen prüfen' and 'Von Kim Coach' in t and 'Basics' in t); snap(v,'e_liste',True)
    v.click('[data-oq]'); v.wait_for_selector('#oq-ok'); ok('Ansicht: Freigeben, Ändern, Löschen','Wird geprüft' in main(v) and 'Kim Coach' in main(v) and v.locator('#oq-edit').count()==1 and v.locator('#del-t').count()==1); snap(v,'e_ansicht',True)
    ok('Knöpfe gross genug',small(v)==[],small(v))
    v.click('#oq-edit'); ok('Formular: Hinweis, Werte da',h1(v)=='Übung ändern' and 'noch geprüft' in v.inner_text('body') and v.input_value('#otitel')=='Kim-Drill'); v.fill('#otitel','Kim-Drill gut'); send(v); v.wait_for_selector('#oq-ok')
    ok('gespeichert, weiter in der Prüfung','Kim-Drill gut' in h1(v) and 'freigeben' in toast(v) and sql("select (approved_at is null)::text from private.eintraege where titel='Kim-Drill gut'")=='true')
    v.click('#oq-ok'); v.wait_for_timeout(1200); ok('freigegeben: zur Übung im Ordner','Kim-Drill gut' in h1(v) and v.locator('#o-pen').count()==1 and v.locator('#oq-ok').count()==0 and sql("select (approved_at is not null)::text from private.eintraege where titel='Kim-Drill gut'")=='true')
    v.click('#back'); v.click('#back'); v.wait_for_timeout(300); ok('New ist weg',v.locator('#o-new').count()==0 and '1' in main(v))
    # ---- jetzt sehen sie alle ----
    tab(m,'ordner'); m.click('[data-ot]:has-text("Basics")'); m.wait_for_selector('[data-oe]'); ok('Mitglied sieht sie','Kim-Drill gut' in main(m))
    tab(k,'ordner'); k.click('[data-ot]:has-text("Basics")'); k.wait_for_selector('[data-oe]'); k.click('[data-oe]'); k.wait_for_timeout(300); ok('Coach ändert die freigegebene nicht',k.locator('#o-pen').count()==0 and 'Kim-Drill gut' in h1(k))
    k.click('#back'); k.click('#o-plus'); ok('kein Block mehr',k.locator('#sheet [data-on=pruefung]').count()==0); k.click('#sheet [data-close]')
    # ---- Coach löscht seine wartende Übung ----
    k.click('#o-plus'); k.click('#sheet [data-on=uebung]'); k.fill('#otitel','Zweiter Drill'); send(k); k.wait_for_selector('[data-oq]'); k.click('[data-oq]'); k.wait_for_selector('#del-t')
    k.click('#del-t'); ok('fragt nach',k.locator('#del-box').is_visible()); k.click('#del-1'); k.wait_for_timeout(1200); ok('gelöscht, Liste zu','gelöscht' in toast(k) and k.locator('[data-oq]').count()==0 and sql("select count(*) from private.eintraege where titel='Zweiter Drill'")=='0')
    # ---- Verwaltung löscht eine Übung in der Prüfung ----
    k.click('#o-plus') if k.locator('#o-plus').count() else None; k.wait_for_selector('#sheet'); k.click('#sheet [data-on=uebung]'); k.fill('#otitel','Dritter Drill'); send(k); k.wait_for_selector('[data-oq]')
    tab(v,'ordner'); v.wait_for_selector('#o-new'); v.click('#o-new'); v.wait_for_selector('[data-oq]'); v.click('[data-oq]'); v.wait_for_selector('#del-t'); v.click('#del-t'); v.click('#del-1'); v.wait_for_timeout(1200)
    ok('Verwaltung löscht, zurück zum Ordner',sql("select count(*) from private.eintraege where titel='Dritter Drill'")=='0' and v.locator('#o-new').count()==0 and 'Trainingsordner' in h1(v))
    # ---- Übung der Verwaltung: gleich im Ordner ----
    v.click('[data-ot]:has-text("Basics")'); v.click('#o-plus'); v.click('#sheet [data-on=uebung]'); v.fill('#otitel','Vera-Drill'); send(v); v.wait_for_selector('#o-pen'); ok('gleich im Ordner','Vera-Drill' in h1(v) and toast(v).startswith('Gespeichert'))
    tab(m,'ordner'); m.click('[data-ot]:has-text("Basics")'); m.wait_for_selector('[data-oe]'); ok('Mitglied sieht beide',m.locator('[data-oe]').count()==2)
    # ---- Admin ohne die Rolle: wie ein Coach ----
    tab(a,'ordner'); a.wait_for_selector('#o-plus'); a.click('#o-plus'); ok('Admin ohne Rolle: nur Neue Übung',a.locator('#sheet [data-on=thema]').count()==0); a.click('#sheet [data-close]')
    ok('keine Fehler im Browser',not errs,errs)
