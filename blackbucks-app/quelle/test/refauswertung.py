# Schritt 19: Ref-Einsätze für Junioren (drei Refs, ohne Line Judge) und Liga (den Head Ref stellt die Liga).
# Danach stehen sie im Archiv der Coaches, der Coach bestätigt, wer gepfiffen hat, und in der Präsenz steht, wie viele Ref-Einsätze jemand hat.
from gemeinsam import *
import re
drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
msg=lambda g:(g.wait_for_timeout(300),g.inner_text('#msg'))[1]
slots=lambda g,i:g.evaluate(f"[...document.querySelectorAll('.rf-gb')][{i}].innerText.split('\\n').filter(x=>/^(Head Ref|Down Judge|Line Judge|Field Judge)$/.test(x)).join(',')")
with sync_playwright() as p:
    saison_weit(); b=browser(p)
    c=phone(b); reg(c,'coach@x.ch','Ben Coach','29'); sql("update public.profiles set role='coach', roles='{coach}' where name='Ben Coach'")
    m=phone(b); reg(m,'lea@x.ch','Lea Muster','12')
    n=phone(b); reg(n,'nico@x.ch','Nico Beispiel','7')
    x=phone(b); reg(x,'mia@x.ch','Mia Probe','23')
    c.reload(); drin(c); c.wait_for_timeout(500)
    ok('Stand 19 oder später',call(c,'overview')['me']['db']>=19)
    # ---- Coach: Art pro Spiel ----
    tab(c,'training'); c.click('#seg-ref'); c.wait_for_timeout(300); c.click('#rf-neu'); c.wait_for_selector('#rf-games'); c.wait_for_timeout(200)
    ok('Art pro Spiel: vier Refs, Junioren, Liga',c.evaluate("[...document.querySelectorAll('#art-0 option')].map(o=>o.textContent).join('|')")=='4 Refs|Junioren: 3 Refs, ohne Line Judge|Liga: Head Ref stellt die Liga'
       and c.input_value('#art-0')=='normal' and slots(c,0)=='Head Ref,Down Judge,Line Judge,Field Judge')
    c.fill('#day',D(5)); c.fill('#rtitle','Junioren-Turnier'); c.fill('#at-0','10:00'); c.fill('#nm-0','U16')
    c.select_option('#sl-0-2',label='Nico Beispiel 7'); c.select_option('#art-0','junioren'); c.wait_for_timeout(150)
    ok('Junioren: ohne Line Judge, Eingaben bleiben',slots(c,0)=='Head Ref,Down Judge,Field Judge' and c.locator('#sl-0-2').count()==0 and c.input_value('#at-0')=='10:00' and c.input_value('#nm-0')=='U16',(slots(c,0),c.locator('#sl-0-2').count(),c.input_value('#at-0'),c.input_value('#nm-0')))
    c.select_option('#sl-0-0',label='Lea Muster 12'); c.select_option('#sl-0-1',label='Nico Beispiel 7'); c.select_option('#sl-0-3',label='Mia Probe 23')
    c.click('#rf-add'); c.wait_for_timeout(150)
    ok('zweites Spiel: gleiche Art wie das erste',c.input_value('#art-1')=='junioren' and slots(c,1)=='Head Ref,Down Judge,Field Judge')
    c.select_option('#art-1','liga'); c.wait_for_timeout(150)
    ok('Liga: Head Ref stellt die Liga, nicht wählbar',c.locator('#sl-1-0').count()==0 and 'Stellt die Liga' in c.inner_text('.rf-gb >> nth=1') and slots(c,1)=='Head Ref,Down Judge,Line Judge,Field Judge')
    c.fill('#at-1','14:00'); c.select_option('#sl-1-2',label='Lea Muster 12')
    ok('alle Knöpfe gross genug',not small(c),small(c)); snap(c,'rf19_formular',True)
    c.click('[type=submit]'); ok('veröffentlicht',toast(c)=='Ref-Einsatz veröffentlicht.')
    rid=int(sql("select id from private.ref_einsaetze"))
    ok('gespeichert: Art und Positionen',sql("select string_agg(x.art||':'||coalesce((select string_agg(s.pos::text,'' order by s.pos) from private.ref_slots s where s.spiel_id=x.id),''),',' order by x.at) from private.ref_spiele x")=='junioren:124,liga:3')
    row=re.sub(r'\s+',' ',c.inner_text('[data-re]')); ok('Liste: zwei offen (Liga ohne Head Ref, Junioren ohne Line Judge)','2 Positionen offen' in row,row)
    # ---- Mitglied: Karte zeigt Junioren und Liga ----
    m.reload(); drin(m); m.wait_for_timeout(500); m.click(f'#rf{rid}'); m.wait_for_timeout(300); body=m.inner_text('.rf-b')
    ok('Karte: Junioren und Liga, Head Ref von der Liga, kein Line Judge bei Junioren','U16 · Junioren' in body and 'Liga' in body and m.locator('.rf-liga').count()==1 and m.locator('.rf-off').count()==2
       and body.count('Line Judge')==1,body)
    snap(m,'rf19_karte',True)
    # ---- Ändern: aus Junioren wird ein normales Spiel, der Line Judge kommt dazu ----
    tab(c,'training'); c.click('#seg-ref'); c.wait_for_timeout(300); c.click(f'#re{rid}'); c.wait_for_selector('#rf-games'); c.wait_for_timeout(300)
    ok('Formular: Art wie gespeichert',c.input_value('#art-0')=='junioren' and c.input_value('#art-1')=='liga' and c.input_value('#sl-1-2')!='')
    c.select_option('#art-0','normal'); c.wait_for_timeout(150); ok('normal: vier Positionen, Line Judge leer',slots(c,0)=='Head Ref,Down Judge,Line Judge,Field Judge' and c.input_value('#sl-0-2')=='' and c.input_value('#sl-0-0')!='')
    c.select_option('#art-0','liga'); c.wait_for_timeout(150); c.click('[type=submit]'); ok('gespeichert',toast(c)=='Gespeichert.')
    ok('Liga: Head Ref fällt weg, die anderen bleiben',sql(f"select string_agg(x.art||':'||coalesce((select string_agg(s.pos::text,'' order by s.pos) from private.ref_slots s where s.spiel_id=x.id),''),',' order by x.at) from private.ref_spiele x")=='liga:24,liga:3')
    # ---- vorbei: im Archiv bestätigen ----
    sql(f"update private.ref_slots set answer = false where user_id = (select id from public.profiles where number = 23)")
    sql(f"update private.ref_slots set answer = true where user_id = (select id from public.profiles where number = 7)")
    sql(f"update private.ref_einsaetze set day = current_date - 2 where id = {rid}")
    tab(c,'training'); c.click('#seg-aus'); c.wait_for_timeout(1500); t=main(c)
    ok('Präsenz: Hinweis auf den offenen Ref-Einsatz',re.search(r'Noch nicht bestätigt: [^.]*1 Ref-Einsatz\.',t) is not None,t[:700])
    a=c.locator(f'#ar-r{rid}'); ok('im Archiv: Ref-Einsatz, noch nicht bestätigt',a.count()==1 and 'Ref-Einsatz: Junioren-Turnier' in a.inner_text() and '2 Refs' in a.inner_text() and 'Noch nicht bestätigt' in a.inner_text(),a.inner_text() if a.count() else t)
    a.click(); c.wait_for_selector('#ar-ok'); c.wait_for_timeout(300); t=c.inner_text(f'article:has(#ar-r{rid})')
    ok('Vorschlag: wer eingeteilt war und nicht abgesagt hat','Gepfiffen: 2' in t and 'Lea' in t and 'Nico' in t and 'Mia' not in t,t)
    snap(c,'rf19_archiv',True)
    c.click('#ar-ok'); c.wait_for_timeout(1500); ok('bestätigt',sql(f"select (checked_at is not null)::text||(select count(*) from private.ref_da where einsatz_id={rid}) from private.ref_einsaetze where id={rid}")=='true2')
    c.click('#st-alle'); c.wait_for_timeout(300); t=main(c); ok('Präsenz: 1 Ref-Einsatz bei Lea und Nico, kein Hinweis mehr',t.count('Ref-Einsatz: 1-mal')==2 and re.search(r'Noch nicht bestätigt: [^.]*Ref-Einsatz',t) is None,t[:900])
    rows=c.locator('main article:has-text("Training")').all_inner_texts()
    ok('bei Mia nichts',any('Mia' in r and 'Ref-Einsatz: keiner' in r for r in rows),rows)
    # nachtragen: Mia hat doch gepfiffen
    c.click(f'#ar-r{rid}') if c.locator('#ar-add').count()==0 else None; c.wait_for_selector('#ar-add'); c.click('#ar-add'); c.wait_for_timeout(200)
    ok('Nicht gepfiffen: zum Hinzufügen','Nicht gepfiffen' in c.inner_text(f'article:has(#ar-r{rid})'))
    mia=sql("select id from public.profiles where number=23"); c.click(f'#da-{mia}'); c.click('#ar-save'); c.wait_for_timeout(1500)
    ok('nachgetragen',sql(f"select count(*) from private.ref_da where einsatz_id={rid}")=='3' and main(c).count('Ref-Einsatz: 1-mal')==3)
    # Mitglieder sehen das Archiv nicht
    ok('Mitglied: kein Zugriff',call(m,'archive_people',p_type='r',p_id=rid) is None and call(m,'save_archive',p_type='r',p_id=rid,p_people=[])=='kein_admin')
    # löschen
    c.click(f'#ar-r{rid}') if c.locator('#ar-del').count()==0 else None; c.wait_for_selector('#ar-del'); c.click('#ar-del'); c.wait_for_timeout(200)
    ok('löschen: Rückfrage','Ref-Einsatz löschen?' in c.inner_text('#ar-q') and 'Er verschwindet mit allen Spielen' in main(c))
    c.click('#ar-yes'); ok('gelöscht',toast(c)=='Ref-Einsatz gelöscht.' and sql("select count(*) from private.ref_einsaetze")=='0')
    # Datenschutz
    tab(m,'kontakt'); m.click('#profil'); falte(m,'konto'); m.click('[data-ds]'); m.wait_for_selector('#sheet'); d=m.inner_text('#sheet')
    ok('Datenschutz: zwei Jahre, Coach bestätigt','Trainings, Events und Ref-Einsätze löschen wir samt Antworten, Resultaten und Stats nach zwei Jahren. Erhalten bleiben pro Person die Anzahl der Gamedays und Ref-Einsätze und die Summe der Stats pro Saison, dazu die Bilanz der Teams, der MVP und die besten Spieler.' in d and 'die Stats sehen alle Mitglieder' in d and 'speichern wir daraus nur das Resultat und die Stats unserer Mitglieder, nicht den Text' in d and 'ob du zu- oder abgesagt hast und ob du gepfiffen hast' in d and 'wie oft jemand bei Trainings, Gamedays und Ref-Einsätzen war (Präsenz)' in d)
    print('Fehler:',errs); ok('keine Fehler in der Seite',not errs,errs)
