# Schritt 18: Ref-Einsätze. Der Coach plant im Reiter Training, wer an welchem Spiel welche Position pfeift.
# Das Team sieht die Einsätze auf der Startseite bei «Nächste Events», wer eingeteilt ist, sagt zu oder ab.
from gemeinsam import *
import re
def events(s):
    out=[];cur=None
    for l in re.sub(r'\r\n ','',s).split('\r\n'):
        if l=='BEGIN:VEVENT': cur={}
        elif l=='END:VEVENT': out.append(cur);cur=None
        elif cur is not None and ':' in l: k,v=l.split(':',1);cur[k]=v
    return out
def datei(g,klick):
    with g.expect_download() as d: klick()
    return open(d.value.path(),encoding='utf-8',newline='').read()
Z=lambda q:sql(f"select to_char(({q}) at time zone 'UTC','YYYYMMDD\"T\"HH24MI\"00Z\"')")
drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
msg=lambda g:(g.wait_for_timeout(300),g.inner_text('#msg'))[1]
labels=lambda g,i:g.evaluate(f"[...document.querySelectorAll('#sl-{i}-0 option')].map(o=>o.textContent)")
with sync_playwright() as p:
    b=browser(p)
    ctx=b.new_context(viewport={'width':390,'height':844},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='Europe/Zurich',accept_downloads=True)
    c=phone(b); reg(c,'coach@x.ch','Ben Coach','29'); sql("update public.profiles set role='coach', roles='{coach}' where name='Ben Coach'")
    m=ctx.new_page(); m.on('pageerror',lambda e:errs.append(str(e))); m.goto(B+'blackbucks-app/'); reg(m,'lea@x.ch','Lea Muster','12')
    n=phone(b); reg(n,'nico@x.ch','Nico Beispiel','7')
    w=phone(b); reg(w,'wanda@x.ch','Wanda Weiss','5','white')
    c.reload(); drin(c); c.wait_for_timeout(500)
    ok('Reiter Ref nach Kalender, für Coach und Mitglied',tabs0(c)==['Start','Training','Kalender','Ref','Ordner','Info','Kontakt'] and tabs0(m)==['Start','Training','Kalender','Ref','Info','Kontakt'],(tabs0(c),tabs0(m)))
    # ---- Coach: Training → Ref-Einsätze ----
    tab(c,'training'); ok('drei Teile im Training',c.inner_text('.seg3').split('\n')==['Trainings','Auswertung','Ref-Einsätze'])
    c.click('#seg-ref'); c.wait_for_timeout(300)
    ok('leer, mit Button',c.locator('#rf-neu').count()==1 and 'Für Team Black ist noch kein Ref-Einsatz geplant.' in main(c) and 'Wer von deinem Team pfeift wann?' in head(c))
    snap(c,'ref_leer')
    c.click('#rf-neu'); c.wait_for_selector('#rf-games'); c.wait_for_timeout(200)
    ok('Formular: Team fest, ein Spiel, vier Positionen',c.inner_text('h1')=='Ref-Einsatz erstellen' and 'Team Black' in c.inner_text('form') and c.locator('.rf-gb').count()==1
       and c.evaluate("[...document.querySelectorAll('.rf-sl label')].map(l=>l.textContent).join()")=='Head Ref,Down Judge,Line Judge,Field Judge')
    ok('einteilen: nur Team Black, ohne Gesperrte',labels(c,0)==['Offen','Ben Coach 29','Lea Muster 12','Nico Beispiel 7'],labels(c,0))
    ok('ein einzelnes Spiel lässt sich nicht entfernen',c.locator('[data-gdel]').count()==0)
    c.click('[type=submit]'); ok('ohne Datum',msg(c)=='Fülle das Datum aus.')
    c.fill('#day',D(5)); ok('Wochentag unter dem Datum',c.inner_text('#h-day')==WD[(T0+dt.timedelta(5)).weekday()],c.inner_text('#h-day'))
    c.click('[type=submit]'); ok('ohne Zeit',msg(c)=='Gib bei jedem Spiel die Zeit ein.')
    c.fill('#at-0','10:00'); c.select_option('#sl-0-0',label='Lea Muster 12'); c.select_option('#sl-0-1',label='Lea Muster 12')
    c.click('[type=submit]'); ok('dieselbe Person zweimal',msg(c)=='Eine Person ist zur gleichen Zeit zweimal eingeteilt.')
    c.select_option('#sl-0-0',label='Ben Coach 29'); c.fill('#rtitle','Turnier Zürich'); c.fill('#rplace','Sporthalle Fluntern'); c.fill('#nm-0','Seagulls – Lions')
    c.click('#rf-add'); ok('zweites Spiel, eine Stunde später, und Entfernen bei beiden',c.locator('.rf-gb').count()==2 and c.input_value('#at-1')=='11:00' and c.locator('[data-gdel]').count()==2 and c.input_value('#nm-0')=='Seagulls – Lions')
    c.fill('#at-1','15:00'); c.fill('#nm-1','Final'); c.select_option('#sl-1-0',label='Lea Muster 12'); c.select_option('#sl-1-1',label='Ben Coach 29'); c.select_option('#sl-1-2',label='Nico Beispiel 7')
    c.click('#rf-add'); c.click('[data-gdel="2"]'); ok('drittes Spiel wieder weg, Eingaben bleiben',c.locator('.rf-gb').count()==2 and c.input_value('#at-1')=='15:00' and c.input_value('#sl-1-2')!='')
    ok('alle Knöpfe gross genug',not small(c),small(c)); snap(c,'ref_formular',True)
    c.click('[type=submit]'); ok('veröffentlicht',toast(c)=='Ref-Einsatz veröffentlicht.')
    row=re.sub(r'\s+',' ',c.inner_text('[data-re]'))
    ok('in der Liste: Titel, Spiele, Ort, offene Positionen','Turnier Zürich 2 Spiele · ab 10:00 · Sporthalle Fluntern 3 Positionen offen' in row,row)
    rid=int(sql("select id from private.ref_einsaetze")); g1,g2=[int(x) for x in sql("select string_agg(id::text,' ' order by at) from private.ref_spiele").split()]
    ok('gespeichert, wie eingegeben',sql("select title||'|'||place||'|'||day from private.ref_einsaetze")==f'Turnier Zürich|Sporthalle Fluntern|{D(5)}'
       and sql("select string_agg(to_char(x.at,'HH24:MI')||' '||s.pos||' '||p.name,', ' order by x.at,s.pos) from private.ref_slots s join private.ref_spiele x on x.id=s.spiel_id join public.profiles p on p.id=s.user_id")
         =='10:00 1 Ben Coach, 10:00 2 Lea Muster, 15:00 1 Lea Muster, 15:00 2 Ben Coach, 15:00 3 Nico Beispiel')
    snap(c,'ref_liste')
    # ---- Lea: Startseite ----
    m.reload(); drin(m); m.wait_for_timeout(500)
    k=m.locator(f'#rf{rid}')
    ok('Karte bei «Nächste Events»',k.count()==1 and 'Nächste Events' in main(m) and 'Turnier Zürich' in k.inner_text() and 'Du pfeifst 2 Spiele: Sag zu oder ab' in k.inner_text(),k.inner_text() if k.count() else main(m))
    w.reload(); drin(w); w.wait_for_timeout(400); ok('Wanda aus Team White sieht ihn nicht',w.locator('[data-rf]').count()==0)
    n.reload(); drin(n); n.wait_for_timeout(400); ok('Nico: ein Spiel',('Du pfeifst 1 Spiel: Sag zu oder ab' in n.inner_text(f'#rf{rid}')))
    k.click(); m.wait_for_timeout(300)
    body=m.inner_text('.rf-b')
    ok('aufgeklappt: Spiele, Positionen, eigene markiert, offene rot',body.count('Du')>=2 and 'Seagulls – Lions' in body and 'Nico Beispiel' in body and m.locator('.rf-du').count()==2 and m.locator('.rf-off').count()==3 and m.locator('[data-ra]').count()==4,body)
    ok('Kalender, Ref-App, kein Ändern für Mitglieder',m.locator(f'[data-ical="r{rid}"]').count()==1 and m.locator('[data-rapp]').count()==1 and m.locator(f'[data-re="{rid}"]').count()==0)
    snap(m,'ref_karte',True)
    m.click(f'#ra{g1}-2-1'); ok('zusagen',toast(m)=='Zugesagt.'); m.wait_for_timeout(500)
    ok('Antwort sichtbar',m.get_attribute(f'#ra{g1}-2-1','aria-pressed')=='true' and m.get_attribute(f'#ra{g1}-2-0','aria-pressed')=='false')
    m.click(f'#ra{g2}-1-0'); ok('absagen',toast(m)=='Abgesagt. Der Coach bekommt eine Push-Nachricht.'); m.wait_for_timeout(500)
    ok('Stand auf der Karte',('Du pfeifst 1 Spiel, 1 abgesagt' in m.inner_text(f'#rf{rid}')))
    ok('in der Datenbank',sql("select string_agg(coalesce(answer::text,'-'),',' order by spiel_id,pos) from private.ref_slots")=='-,true,false,-,-')
    m.click(f'#ra{g1}-2-1'); m.wait_for_timeout(600); ok('nochmals dasselbe: nichts passiert',sql("select count(*) from private.ref_slots where answer")=='1')
    # Kalender: nur das zugesagte Spiel, eine Stunde
    s=datei(m,lambda:m.click(f'[data-ical="r{rid}"]')); e=events(s)
    ok('In meinen Kalender: ein Termin',len(e)==1 and e[0]['UID']==f'r{rid}@blackbucks-app' and e[0]['SUMMARY']=='Ref-Einsatz: Turnier Zürich' and e[0]['LOCATION']=='Sporthalle Fluntern'
       and e[0]['DTSTART']==Z("((current_date + 5) + time '10:00') at time zone 'Europe/Zurich'") and e[0]['DTEND']==Z("((current_date + 5) + time '11:00') at time zone 'Europe/Zurich'")
       and e[0]['DESCRIPTION']=='10:00 Down Judge (Seagulls – Lions)\\nZu- oder absagen in der Blackbucks App.',e)
    tab(m,'kalender'); m.click('#seg-download'); m.wait_for_timeout(1200)
    ok('Download: Gruppe Ref-Einsätze',m.locator('#dlh-r').count()==1 and 'Ref-Einsatz: Turnier Zürich' in main(m),main(m)[:400])
    # «Ref-App öffnen» geht zum Reiter Ref
    tab(m,'start'); m.click(f'#rf{rid}'); m.wait_for_timeout(300); m.click('[data-rapp]'); m.wait_for_timeout(300)
    ok('Ref-App öffnen: beim ersten Mal zuerst das Tutorial',m.inner_text('h1')=='Die Ref-App' and m.get_attribute('#n-ref','aria-current')=='page')
    m.click('#tut-weg'); m.wait_for_timeout(300); ok('dann die Ref-App',m.locator('#rt-uhr').count()==1)
    # ---- Coach: Stand in Liste und Formular ----
    tick(c); ok('Liste: 4 offen (eine Absage zählt als offen)','4 Positionen offen' in c.inner_text('[data-re]'),c.inner_text('[data-re]'))
    c.click(f'#re{rid}'); c.wait_for_selector('#rf-games'); c.wait_for_timeout(200)
    st=c.evaluate("[...document.querySelectorAll('.rf-sl')].map(x=>x.querySelector('p')?.textContent||'').join('|')")
    ok('Formular zeigt die Antworten',st=='Noch keine Antwort|Hat zugesagt|||Hat abgesagt. Teile jemand anderen ein.|Noch keine Antwort|Noch keine Antwort|',st)
    c.select_option('#sl-1-0',label='Offen'); ok('Platz leeren: Hinweis weg',c.evaluate("document.querySelectorAll('.rf-sl')[4].querySelector('p')")==None)
    c.select_option('#sl-0-2',label='Nico Beispiel 7'); ok('neu eingeteilt: Hinweis',c.evaluate("document.querySelectorAll('.rf-sl')[2].querySelector('p')?.textContent")=='Neu eingeteilt: bekommt eine Push-Nachricht')
    c.fill('#day',D(6)); ok('neues Datum: Hinweis',c.inner_text('#h-moved')=='Neues Datum: Alle Eingeteilten bekommen eine Push-Nachricht und sagen nochmals zu oder ab.')
    c.click('[type=submit]'); ok('gespeichert',toast(c)=='Gespeichert.')
    ok('neues Datum: Antworten wieder offen, Plätze wie gewählt',sql("select string_agg(s.pos||':'||coalesce(answer::text,'-'),',' order by x.at,s.pos) from private.ref_slots s join private.ref_spiele x on x.id=s.spiel_id")=='1:-,2:-,3:-,2:-,3:-' and sql("select day from private.ref_einsaetze")==D(6))
    # Coach sieht ihn auf seiner Startseite und ändert ihn von dort
    tab(c,'start'); c.wait_for_timeout(300); c.click(f'#rf{rid}'); c.wait_for_timeout(300)
    ok('Coach: Ändern auf der Karte',c.locator(f'#rx{rid}').count()==1)
    c.click(f'#rx{rid}'); c.wait_for_selector('#rf-games'); ok('Formular: ändern',c.inner_text('h1')=='Ref-Einsatz ändern' and c.input_value('#rtitle')=='Turnier Zürich')
    c.click('[data-gdel="1"]'); c.click('[type=submit]'); ok('Spiel entfernt',toast(c)=='Gespeichert.' and sql("select count(*) from private.ref_spiele")=='1')
    ok('zurück auf der Startseite',c.get_attribute('#n-start','aria-current')=='page')
    # löschen
    c.click(f'#rf{rid}') if c.locator(f'#rx{rid}').count()==0 else None; c.wait_for_timeout(300); c.click(f'#rx{rid}'); c.wait_for_selector('#rf-del-t')
    c.click('#rf-del-t'); ok('Rückfrage',c.locator('#rf-del-box:not([hidden])').count()==1); c.click('#rf-del-no'); ok('abbrechen',c.locator('#rf-del-box[hidden]').count()==1)
    c.click('#rf-del-t'); c.click('#rf-del-1'); ok('gelöscht',toast(c)=='Ref-Einsatz gelöscht.' and sql("select count(*) from private.ref_einsaetze")=='0')
    tick(m); ok('bei Lea weg',m.locator('[data-rf]').count()==0)
    # ---- anderes Team: oben wählen, nur dessen Leute ----
    tab(c,'training'); c.click('#seg-ref') if c.get_attribute('#seg-ref','aria-pressed')!='true' else None; c.wait_for_timeout(200)
    leute=['Offen','Wanda Weiss 5']
    if schritt20():
        # ab Schritt 20: Coaches planen nur für ihre eigenen Teams
        ok('nur das eigene Team: keine Auswahl, Liste von Black',c.locator('[data-tab]').count()==0 and c.locator('#rf-neu').count()==1)
        ok('White: kein Zugriff',call(c,'ref_leute',p_team='white') is None)
        sql("update public.profiles set teams='{black,white}' where name='Ben Coach'"); c.reload(); c.wait_for_selector('#nav:not([hidden])'); c.wait_for_timeout(500)
        tab(c,'training'); c.click('#seg-ref') if c.get_attribute('#seg-ref','aria-pressed')!='true' else None; c.wait_for_timeout(300)
        ok('Coach von Black und White: genau diese zwei',c.evaluate("[...document.querySelectorAll('[data-tab]')].map(b=>b.dataset.tab).join(',')")=='black,white')
        leute=['Offen','Ben Coach 29','Wanda Weiss 5']
    c.click('#tab-white'); c.wait_for_timeout(900); ok('Team White: leer','Für Team White ist noch kein Ref-Einsatz geplant.' in main(c))
    c.click('#rf-neu'); c.wait_for_selector('#rf-games'); ok('Team White: nur die Leute von White',labels(c,0)==leute and 'Team White' in c.inner_text('form'),labels(c,0))
    c.fill('#day',D(3)); c.fill('#at-0','09:30'); c.select_option('#sl-0-3',label='Wanda Weiss 5'); c.click('[type=submit]'); ok('für White',toast(c)=='Ref-Einsatz veröffentlicht.')
    ok('Liste White: ohne Titel «Ref-Einsatz»','Ref-Einsatz' in c.inner_text('[data-re]') and c.get_attribute('#tab-white','aria-pressed')=='true')
    tick(w); ok('Wanda sieht ihn',('Du pfeifst 1 Spiel: Sag zu oder ab' in w.inner_text('[data-rf]')))
    tick(m); ok('Lea nicht',m.locator('[data-rf]').count()==0)
    print('Fehler:',errs); ok('keine Fehler in der Seite',not errs,errs)
