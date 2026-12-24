# Schritt 20: Gamedays in der Auswertung der Coaches. Im Archiv wie die Trainings bestätigen, in der Präsenz
# oben der Balken fürs Training (in Ampelfarben), unter einem Strich die Gamedays und die Ref-Einsätze.
# Coaches sehen dabei nur die Leute ihrer Teams, und Ref-Einsätze planen sie nur für ihre Teams.
from gemeinsam import *
import re
drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
reihen=lambda g:g.evaluate("""[...document.querySelectorAll('main article')].filter(a=>a.textContent.includes('Training:')).map(a=>{
  const b=a.querySelector('[role=img] > span'),m=a.lastElementChild;
  return {name:a.querySelector('p').textContent.trim(),farbe:getComputedStyle(b).backgroundColor,text:a.innerText.replace(/\\s+/g,' '),
    strich:m&&m.tagName==='DIV'&&getComputedStyle(m).borderTopStyle==='solid'&&getComputedStyle(m).borderTopWidth==='2px'?m.innerText.replace(/\\s+/g,' '):''};})""")
GRUEN,ORANGE,GELB,ROT='rgb(27, 122, 53)','rgb(226, 112, 15)','rgb(228, 176, 9)','rgb(194, 35, 27)'
with sync_playwright() as p:
    saison_weit(); b=browser(p)
    c=phone(b); reg(c,'coach@x.ch','Ben Coach','29'); m=phone(b); reg(m,'lea@x.ch','Lea Muster','12'); n=phone(b); reg(n,'nico@x.ch','Nico Beispiel','7')
    o=phone(b); reg(o,'ole@x.ch','Ole Probe','5'); w=phone(b); reg(w,'mia@x.ch','Mia Weiss','23','white')
    sql("update public.profiles set role='coach', roles='{coach}' where name='Ben Coach'; update public.profiles set created_at=now()-interval '90 days'")
    pid={k:sql(f"select id from public.profiles where number={nr}") for k,nr in (('ben',29),('lea',12),('nico',7),('ole',5),('mia',23))}
    # fünf bestätigte Trainings: Lea 4, Nico 2, Ole 1, Ben 0
    for i,d in enumerate((20,16,12,8,4)):
        sql(f"insert into public.trainings (team, starts_at, ends_at, place, checked_at) values ('black', now() - interval '{d} days', now() - interval '{d} days' + interval '90 minutes', 'Alt{i}', now())")
    for wer,welche in (('lea',(0,1,2,3)),('nico',(0,1)),('ole',(0,))):
        for i in welche: sql(f"insert into public.votes (training_id, user_id, coming) select id, '{pid[wer]}', true from public.trainings where place='Alt{i}'")
    # Gamedays: Black, ganzer Verein, White, ein abgesagter, dazu ein anderes Event
    ev=lambda titel,teams,tage,abgesagt='false',art='gameday':sql(f"with x as (insert into public.events (kind, teams, title, place, starts_at, cancelled) values ('{art}', {teams}, '{titel}', 'Bern', now() - interval '{tage} days', {abgesagt}) returning id) select id from x")
    g1=ev('Gameday Zürich',"'{black}'",3); g2=ev('Turnier Bern','null',6); g3=ev('Gameday Weiss',"'{white}'",2); g4=ev('Gameday Abgesagt',"'{black}'",10,'true'); gr=ev('Grillabend',"'{black}'",1,'false','event')
    for e,wer in ((g1,'lea'),(g2,'lea'),(g2,'mia')): sql(f"insert into public.event_votes (event_id, user_id, coming) values ({e}, '{pid[wer]}', true)")
    # ein bestätigter Ref-Einsatz: Lea hat gepfiffen
    rid=sql("with x as (insert into private.ref_einsaetze (team, day, title, checked_at) values ('black', current_date - 7, 'Turnier', now()) returning id) select id from x")
    sql(f"insert into private.ref_spiele (einsatz_id, at) values ({rid}, '10:00'); insert into private.ref_da (einsatz_id, user_id) values ({rid}, '{pid['lea']}')")
    c.reload(); drin(c); c.wait_for_timeout(500)
    ok('Stand 20 oder später',call(c,'overview')['me']['db']>=20)
    # ---- Präsenz ----
    tab(c,'training'); c.click('#seg-aus'); c.wait_for_timeout(1500); t=main(c)
    ok('Hinweis: zwei Gamedays offen',re.search(r'Noch nicht bestätigt: 2 Gamedays\. Bestätigen kannst du unten im Archiv',t) is not None,t[:600])
    ok('Präsenz: zuerst drei Personen, die anderen mit einem Tipp',[x['name'].split(' ')[0] for x in reihen(c)]==['Lea','Nico','Ole'] and c.inner_text('#st-alle')=='Alle 4 anzeigen',c.inner_text('#st-alle')); snap(c,'gd_drei'); c.click('#st-alle'); c.wait_for_timeout(300); ok('und wieder weniger',c.inner_text('#st-alle')=='Weniger anzeigen')
    r=reihen(c); ok('sortiert nach Trainings: Lea, Nico, Ole, Ben',[x['name'].split(' ')[0] for x in r]==['Lea','Nico','Ole','Ben'],[x['name'] for x in r])
    ok('Ampel: ab 60 grün, ab 40 orange, ab 20 gelb, darunter rot',[x['farbe'] for x in r]==[GRUEN,ORANGE,GELB,ROT],[x['farbe'] for x in r])
    ok('Lea: Training oben, unter dem Strich Gameday und Ref-Einsatz','Training: 4 von 5' in r[0]['text'] and r[0]['strich']=='Gameday: noch keiner bestätigt Ref-Einsatz: 1-mal'
       and r[0]['text'].index('Training:')<r[0]['text'].index('Gameday:')<r[0]['text'].index('Ref-Einsatz:'),r[0])
    ok('Ben: 0 %, kein Ref-Einsatz','0 %' in r[3]['text'] and 'Training: 0 von 5' in r[3]['text'] and r[3]['strich'].endswith('Ref-Einsatz: keiner'),r[3])
    ok('alle Knöpfe gross genug',not small(c),small(c)); snap(c,'gd_praesenz',True)
    # ---- Archiv: Gamedays des Teams und des Vereins, nicht White, keine anderen Events ----
    while c.locator('#more').count(): c.click('#more'); c.wait_for_timeout(1200)
    ids=c.evaluate("[...document.querySelectorAll('[data-ar]')].map(b=>b.dataset.ar)")
    ok('im Archiv: Gamedays von Black und dem Verein, auch der abgesagte',all(f'e{x}' in ids for x in (g1,g2,g4)) and f'e{g3}' not in ids and f'e{gr}' not in ids and f'r{rid}' in ids,ids)
    a=c.inner_text(f'#ar-e{g1}'); ok('Gameday: noch nicht bestätigt, 1 dabei','Gameday Zürich' in a and '1 dabei' in a and 'Noch nicht bestätigt' in a,a)
    ok('Verein: Ganzer Verein','Ganzer Verein' in c.inner_text(f'#ar-e{g2}'))
    # Black: Nico nachtragen und speichern
    c.click(f'#ar-e{g1}'); c.wait_for_selector('#ar-add'); c.wait_for_timeout(300); t=c.inner_text(f'article:has(#ar-e{g1})')
    ok('Vorschlag aus den Anmeldungen','Dabei: 1' in t and 'Lea' in t and c.locator('#ar-ok').count()==1 and c.locator('#ar-del').count()==1,t)
    c.click('#ar-add'); c.wait_for_timeout(200); c.click(f"#da-{pid['nico']}"); c.click('#ar-save'); c.wait_for_timeout(1500)
    ok('gespeichert und bestätigt',sql(f"select (checked_at is not null)::text from public.events where id={g1}")=='true'
       and sql(f"select string_agg(user_id::text||':'||coming, ',' order by user_id) from public.event_votes where event_id={g1}")==','.join(f"{u}:true" for u in sorted([pid['lea'],pid['nico']])))
    r=reihen(c); ok('Präsenz: Gameday 1 von 1 bei Lea und Nico, 0 von 1 bei Ole',r[0]['strich'].startswith('Gameday: 1 von 1') and r[1]['strich'].startswith('Gameday: 1 von 1') and r[2]['strich'].startswith('Gameday: 0 von 1'),[x['strich'] for x in r])
    ok('Hinweis: noch einer offen',re.search(r'Noch nicht bestätigt: 1 Gameday\.',main(c)) is not None)
    # Verein: nur die Leute von Black, nicht löschen
    c.click(f'#ar-e{g2}'); c.wait_for_selector('#ar-ok'); c.wait_for_timeout(300); c.click('#ar-add'); c.wait_for_timeout(200); t=c.inner_text(f'article:has(#ar-e{g2})')
    ok('Verein: nur Black zu sehen','Lea' in t and 'Nico' in t and 'Ole' in t and 'Mia' not in t,t)
    ok('Verein: löschen nur durch einen Admin',c.locator('#ar-del').count()==0 and 'Dieser Gameday gehört auch anderen Teams. Löschen kann ihn nur ein Admin.' in t)
    snap(c,'gd_verein',True)
    c.click('#ar-add'); c.wait_for_timeout(200); c.click('#ar-ok'); c.wait_for_timeout(1500)
    ok('bestätigt: Mia von White bleibt dabei',sql(f"select coming::text from public.event_votes where event_id={g2} and user_id='{pid['mia']}'")=='true' and sql(f"select (checked_at is not null)::text from public.events where id={g2}")=='true')
    r=reihen(c); ok('Präsenz: Lea 2 von 2, Nico 1 von 2',r[0]['strich'].startswith('Gameday: 2 von 2') and r[1]['strich'].startswith('Gameday: 1 von 2'),[x['strich'] for x in r])
    ok('kein Hinweis mehr','Noch nicht bestätigt:' not in main(c))
    # der abgesagte: zählt nicht, lässt sich löschen
    while c.locator('#more').count(): c.click('#more'); c.wait_for_timeout(1200)
    c.click(f'#ar-e{g4}'); c.wait_for_selector('#ar-del'); c.wait_for_timeout(200); t=c.inner_text(f'article:has(#ar-e{g4})')
    ok('abgesagt: kein Bestätigen','Dieser Gameday war abgesagt. Er zählt nicht in der Präsenz.' in t and c.locator('#ar-ok').count()==0,t)
    c.click('#ar-del'); c.wait_for_timeout(200); t=main(c)
    ok('löschen: Rückfrage','Gameday löschen?' in t and 'Er verschwindet mit allen Anmeldungen, Resultaten und Stats und zählt nicht mehr in der Präsenz.' in t)
    c.click('#ar-yes'); ok('gelöscht',toast(c)=='Gameday gelöscht.' and sql(f"select count(*) from public.events where id={g4}")=='0')
    # ---- ab Schritt 21: ein Gameday steht ab seiner Startzeit im Archiv, damit der Coach vor Ort eintragen kann ----
    if schritt21():
        g5=ev('Gameday heute',"'{black}'",'0.04'); g6=ev('Gameday später',"'{black}'",'-0.1')
        c.click('#seg-list'); c.wait_for_timeout(300); c.click('#seg-aus'); c.wait_for_timeout(1500)
        ids=c.evaluate("[...document.querySelectorAll('[data-ar]')].map(b=>b.dataset.ar)")
        ok('ab Spielbeginn im Archiv, der spätere noch nicht',f'e{g5}' in ids and f'e{g6}' not in ids,ids)
        c.click(f'#ar-e{g5}'); c.wait_for_selector('#ar-ok'); c.wait_for_timeout(300); c.click('#ar-ok'); c.wait_for_timeout(1500)
        ok('vor Ort bestätigt, zählt sofort',sql(f"select (checked_at is not null)::text from public.events where id={g5}")=='true' and reihen(c)[0]['strich'].startswith('Gameday: 2 von 3'),[x['strich'] for x in reihen(c)])
    # ---- Ref-Einsätze planen: nur die eigenen Teams ----
    c.click('#seg-ref'); c.wait_for_timeout(500); ok('Ref-Einsätze: nur Black, ohne Auswahl',c.locator('[data-tab]').count()==0 and c.locator('#rf-neu').count()==1)
    ok('White: nicht planbar',call(c,'ref_leute',p_team='white') is None and call(c,'ref_save',p_id=None,p_team='white',p_day=D(5),p_title='',p_place='',p_games=[{'at':'10:00','slots':[None,None,None,None]}])['r']=='kein_coach')
    # ---- Mitglieder sehen keine Auswertung ----
    m.reload(); drin(m); tab(m,'training'); ok('Mitglied: keine Auswertung',m.locator('#seg-aus').count()==0)
    ok('Mitglied: kein Zugriff aufs Archiv',call(m,'archive_team',p_team='black',how_many=5) is None and call(m,'archive_people',p_type='e',p_id=g1) is None)
    print('Fehler:',errs); ok('keine Fehler in der Seite',not errs,errs)
