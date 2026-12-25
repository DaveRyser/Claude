# Startseite für Coaches: Nach dem Training steht dort 24 Stunden lang «Anwesenheit kontrollieren» statt «Nächstes Training» (teile/kontrolle.js).
# Läuft mit jeder Datenbank ab Schritt 13.
from gemeinsam import *
KO='Anwesenheit kontrollieren'; NT='Nächstes Training'
def tr(team,von,bis,ort,**k): # ein Training, Stunden ab jetzt
    c=''.join(f', {a}' for a in k); v=''.join(f", '{b}'" for b in k.values())
    return int(sql(f"insert into public.trainings (team, starts_at, ends_at, place{c}) values ('{team}', now()+interval '{von} hours', now()+interval '{bis} hours', '{ort}'{v}) returning id").split('\n')[0])
def dabei(t,*nr): sql(f"insert into public.votes (training_id,user_id,coming) select {t},id,true from public.profiles where number in ({','.join(map(str,nr))})")
wer_da=lambda t:sql(f"select coalesce(string_agg(p.number::text,',' order by p.number),'') from public.votes v join public.profiles p on p.id=v.user_id where v.training_id={t} and v.coming")
best=lambda t:sql(f"select coalesce((select p.number::text from public.profiles p where p.id=t.checked_by),'nein') from public.trainings t where id={t}")
def neu(g): g.reload(); g.wait_for_selector('#nav:not([hidden])'); tab(g,'start'); g.wait_for_timeout(700)
def frei_(g,z): # das nächste Training weit weg, sonst ist vor dem Ende der 24 Stunden schon Anmeldeschluss
    sql("delete from public.trainings"); return tr('black',z,z+1.5,'Naechstes')
hat=lambda g,x:x in main(g)
with sync_playwright() as p:
    saison_weit(); b=browser(p); a=phone(b); aal2(a,True); reg(a,'a@x.ch','Gina Global','29'); k=phone(b); reg(k,'k@x.ch','Ben Coach','11'); m=phone(b); reg(m,'m@x.ch','Lea Muster','12'); w=phone(b); reg(w,'w@x.ch','Cora Zweit','8','white')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29; update public.profiles set role='coach',roles='{coach}' where number in (11,8); update public.profiles set created_at=now()-interval '90 days', done='{tutcoach,tutadmin,saison}'")
    for n,z,t in (('Nico Beispiel',21,'black'),('Mia Weiss',4,'black'),('Lou Frei',9,'black'),('Olga Ordner',33,'white')):
        sql(f"with u as (insert into auth.users (id,email) values (gen_random_uuid(),'p{z}@x.ch') returning id) insert into public.profiles (id,name,number,team,teams,created_at) select id,'{n}',{z},'{t}','{{{t}}}',now()-interval '90 days' from u")
    # Anmeldeschluss immer 7,5 Stunden vor dem Training, damit der Test zu jeder Tageszeit gleich läuft
    sql("create or replace function private.closes_at(starts timestamptz) returns timestamptz language sql stable set search_path = '' as $$ select starts - interval '7.5 hours' $$")
    # ---- Solange das Training läuft: alles wie immer ----
    n=frei_(k,100); t=tr('black',-1.4,0.1,'Neufeld'); dabei(t,11,12,21)
    for g in (a,k,m,w): neu(g)
    ok('während dem Training: noch nichts zu kontrollieren',not hat(k,KO) and 'Neufeld' in main(k))
    # ---- Es ist vorbei: kommt ohne Neuladen, nur beim Coach dieses Teams ----
    sql(f"update public.trainings set ends_at=now()-interval '1 minute' where id={t}"); tick(k)
    x=main(k); ok('nach dem Training: Anwesenheit kontrollieren statt Nächstes Training',KO in x and NT not in x and 'Naechstes' not in x and 'Neufeld' not in x,x[:300])
    ok('Karte: Team, Anzahl, Hinweis, Namen',all(s in x for s in ('Training','Team Black, 3 dabei','Noch nicht bestätigt','Dabei: 3','Ben Coach','Lea Muster','Nico Beispiel','Erst dann zählt das Training in der Präsenz.')) and 'Mia Weiss' not in x,x[:500])
    snap(k,'ko_start',True); klein=k.evaluate("[...document.querySelectorAll('#kontrolle button')].filter(b=>b.getBoundingClientRect().height<44).map(b=>b.id)"); ok('alles gross genug zum Tippen',not klein,klein)
    for g,wie in ((m,'Mitglied'),(a,'Globaladmin ohne Rolle Coach')):
        neu(g); ok(f'{wie}: wie bisher das nächste Training',not hat(g,KO) and NT in main(g))
    neu(w); ok('Coach vom anderen Team: nichts',not hat(w,KO))
    # ---- Anpassen: gespeichert ist erst mit «So war es, bestätigen» ----
    lea,nico,mia,lou=[sql(f"select id from public.profiles where number={z}") for z in (12,21,4,9)]
    ok('zuerst nur wer dabei war',k.locator(f'[id^="ko{t}-"]').count()==3 and 'Nicht dabei' not in main(k))
    k.click(f'#ko-add-{t}'); k.wait_for_timeout(150); x=main(k); ok('Mitglieder hinzufügen: alle anderen vom Team','Nicht dabei: 3' in x and 'Mia Weiss' in x and 'Lou Frei' in x and 'Gina Global' in x and 'Fertig mit Hinzufügen' in x and 'Olga' not in x)
    k.click(f'#ko{t}-{mia}'); k.wait_for_timeout(150); ok('Mia dazu','Dabei: 4' in main(k) and '4 dabei' in main(k) and 'Nicht dabei: 2' in main(k))
    ort=lambda:k.evaluate(f"document.getElementById('ko-add-{t}').getBoundingClientRect().top"); k.evaluate(f"document.getElementById('ko{t}-{lou}').scrollIntoView({{block:'center'}})"); y=ort(); k.click(f'#ko{t}-{lou}'); k.wait_for_timeout(150)
    ok('Lou auch: Die Liste oben ist eine Reihe länger, der Button bleibt am gleichen Ort','Dabei: 5' in main(k) and abs(ort()-y)<1.5,(y,ort())); k.click(f'#ko{t}-{lou}'); k.wait_for_timeout(150); ok('Lou wieder weg','Dabei: 4' in main(k) and 'Nicht dabei: 2' in main(k))
    k.click(f'#ko{t}-{nico}'); k.wait_for_timeout(150); ok('Nico war doch nicht da','Dabei: 3' in main(k) and 'Nicht dabei: 3' in main(k))
    ok('noch nichts gespeichert',wer_da(t)=='11,12,21' and best(t)=='nein')
    tick(k); ok('bleibt beim stillen Auffrischen stehen','Dabei: 3' in main(k) and 'Fertig mit Hinzufügen' in main(k))
    tab(k,'kalender'); tab(k,'start'); k.wait_for_timeout(400); ok('auch nach einem Blick in den Kalender',k.locator(f'#ko{t}-{mia}').count()==1 and k.locator(f'#ko{t}-{nico}').count()==0 and 'Mitglieder hinzufügen' in main(k))
    k.click(f'#ko-ok-{t}'); ok('Meldung',toast(k)=='Bestätigt.'); k.wait_for_timeout(600)
    x=main(k); ok('kontrolliert: weg, das nächste Training steht wieder da',KO not in x and NT in x and 'Naechstes' in x,x[:300])
    ok('gespeichert und bestätigt, von Ben',wer_da(t)=='4,11,12' and best(t)=='11',(wer_da(t),best(t)))
    bild=lambda g:g.evaluate("(()=>{const r=document.querySelector('#naechstes').getBoundingClientRect();return r.top>=0&&r.bottom<=document.querySelector('#nav').getBoundingClientRect().top})()"); ok('das nächste Training ist im Bild, die Seite steht wieder ganz oben',bild(k) and k.evaluate('scrollY')==0)
    neu(k); ok('kommt nicht wieder',not hat(k,KO)); snap(k,'ko_danach',True)
    # ---- Ohne Änderung bestätigen. Und nur 24 Stunden lang ----
    frei_(k,100); t=tr('black',-25.4,-23.9,'Gestern'); dabei(t,12); alt=tr('black',-26.1,-24.6,'Vorgestern'); dabei(alt,12); neu(k)
    ok('knapp 24 Stunden nach dem Ende: noch da, danach nicht mehr',k.locator(f'#ko-ok-{t}').count()==1 and k.locator(f'#ko-ok-{alt}').count()==0)
    k.set_viewport_size({'width':390,'height':520}); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1200); ok('so war es',best(t)=='11' and wer_da(t)=='12' and best(alt)=='nein' and not hat(k,KO))
    ok('auf einem niedrigen Handy rückt es ins Bild',bild(k) and k.evaluate('scrollY')>0); k.set_viewport_size({'width':390,'height':844})
    # ---- Abgesagt oder schon bestätigt: nichts zu tun ----
    frei_(k,100); tr('black',-3,-1.5,'Abgesagt',decision='abgesagt'); t=tr('black',-5,-3.5,'Fertig'); sql(f"update public.trainings set checked_at=now() where id={t}"); neu(k)
    ok('abgesagt oder schon bestätigt: kein Hinweis',not hat(k,KO) and NT in main(k))
    # ---- Fand nicht statt: löschen, mit Rückfrage ----
    frei_(k,100); t=tr('black',-3,-1.5,'Regen'); dabei(t,11,12); neu(k); k.click(f'#ko-del-{t}'); k.wait_for_timeout(200)
    ok('Rückfrage','Training löschen?' in main(k) and k.evaluate('document.activeElement.id')==f'ko-no-{t}'); k.click(f'#ko-no-{t}'); k.wait_for_timeout(150); ok('abgebrochen','Training löschen?' not in main(k) and hat(k,KO))
    k.click(f'#ko-del-{t}'); k.click(f'#ko-yes-{t}'); ok('gelöscht',toast(k)=='Training gelöscht.' and sql(f"select count(*) from public.trainings where id={t}")=='0'); k.wait_for_timeout(500); ok('danach wieder das nächste',not hat(k,KO) and NT in main(k))
    # ---- Das nächste Training kann nicht warten: Anmeldeschluss innerhalb der 24 Stunden. Dann stehen beide da, das nächste zuoberst ----
    n=frei_(k,20); t=tr('black',-2,-0.5,'Vorhin'); dabei(t,11); neu(k); x=main(k); T1=NT if NT in x else 'Heute'
    ok('Anmeldeschluss vorher: beide',KO in x and T1 in x and 'Naechstes' in x and x.index(T1)<x.index(KO),x[:300]); snap(k,'ko_beide',True)
    k.click(f'#v{n}-1'); k.wait_for_timeout(900); ok('anmelden geht dort wie immer',wer_da(n)=='11'); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1200); ok('danach nur noch das nächste',not hat(k,KO) and 'Naechstes' in main(k) and best(t)=='11')
    # ---- Gameday vor dem nächsten Training: morgen steht er gross da, in drei Tagen bei «Nächste Events» ----
    def gd(tage): sql("delete from public.events"); sql(f"insert into public.events (kind,title,place,starts_at,signup_until,team,teams) values ('gameday','Probecup','Allmend',now()+interval '{tage*24} hours',(now()+interval '{tage*24} hours')::date,'black','{{black}}')")
    frei_(k,200); t=tr('black',-2,-0.5,'Vorhin'); gd(3); neu(k); x=main(k)
    ok('Gameday in drei Tagen: bei den nächsten Events, nicht gross',KO in x and k.locator('#big').count()==0 and 'Nächste Events' in x and 'Probecup' in x and x.index(KO)<x.index('Probecup'),x[:400])
    gd(.8); neu(k); x=main(k); ok('Gameday in dieser Zeit: gross zuoberst',KO in x and k.locator('#big').count()==1 and x.index('Probecup')<x.index(KO),x[:300]); snap(k,'ko_gameday',True)
    k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1200); gd(3); neu(k); ok('bestätigt: der Gameday steht wieder gross da',not hat(k,KO) and k.locator('#big').count()==1)
    sql("delete from public.events")
    # ---- Coach von zwei Teams: ein gemeinsames Training einmal, zwei einzelne untereinander ----
    sql("update public.profiles set teams='{black,white}' where number=11"); frei_(k,100); t=tr('black',-2,-0.5,'Zusammen',teams='{black,white}'); dabei(t,12,33); neu(k)
    ok('gemeinsames Training: eine Karte mit beiden Teams',k.locator('[id^=ko-ok-]').count()==1 and 'Team Black und White, 2 dabei' in main(k) and 'Olga Ordner' in main(k),main(k)[:300]); neu(w)
    ok('Cora sieht es auch, ab Schritt 20 nur mit den Leuten von White',w.locator(f'#ko-ok-{t}').count()==1 and 'Olga Ordner' in main(w) and ('Lea Muster' in main(w))!=schritt20(),main(w)[:300])
    w.click(f'#ko-ok-{t}'); w.wait_for_timeout(1000); ok('Cora bestätigt: Lea bleibt dabei',best(t)=='8' and wer_da(t)=='12,33',(best(t),wer_da(t)))
    frei_(k,100); t1=tr('white',-3,-1.6,'Frueh'); t2=tr('black',-1.6,-0.1,'Spaet'); dabei(t1,11,33); dabei(t2,11,12); neu(k)
    ok('zwei Trainings: zwei Karten, das frühere zuerst',[g.get_attribute('id') for g in k.locator('[id^=ko-ok-]').all()]==[f'ko-ok-{t1}',f'ko-ok-{t2}'] and main(k).count(KO)==1)
    ben=sql("select id from public.profiles where number=11"); k.click(f'#ko{t2}-{ben}'); k.wait_for_timeout(150); ok('jede Karte für sich',k.locator(f'#ko{t1}-{ben}').count()==1 and k.locator(f'#ko{t2}-{ben}').count()==0); snap(k,'ko_zwei',True)
    k.click(f'#ko-ok-{t1}'); k.wait_for_timeout(1000); o_,u_,n_=k.evaluate("(()=>{const r=document.querySelector('#kontrolle').getBoundingClientRect();return [r.top,r.bottom,document.querySelector('#nav').getBoundingClientRect().top]})()"); ok('das zweite ist ganz im Bild oder beginnt oben',0<=o_ and (u_<=n_ or o_<60),(o_,u_,n_)); ok('das zweite bleibt, mit der Änderung',k.locator(f'#ko-ok-{t2}').count()==1 and k.locator(f'#ko{t2}-{ben}').count()==0 and best(t1)=='11' and best(t2)=='nein')
    k.click(f'#ko-ok-{t2}'); k.wait_for_timeout(1000); ok('beide fertig',wer_da(t2)=='12' and best(t2)=='11' and not hat(k,KO))
    sql("update public.profiles set teams='{black}' where number=11")
    # ---- Im Archiv bestätigt: auf der Startseite gleich weg. Und umgekehrt ----
    frei_(k,100); t=tr('black',-2,-0.5,'Vorhin'); dabei(t,12); neu(k); tab(k,'training'); k.click('#seg-aus'); k.click(f'#ar-t{t}'); k.wait_for_selector('#ar-ok'); k.click('#ar-ok'); k.wait_for_timeout(1300)
    ok('im Archiv bestätigt',best(t)=='11'); k.click('#n-start'); ok('auf der Startseite sofort weg',not hat(k,KO)); k.wait_for_timeout(700); ok('und bleibt weg',not hat(k,KO))
    t=tr('black',-1.9,-0.4,'Nochmals'); dabei(t,12); neu(k); tab(k,'training'); k.click('#seg-aus'); k.wait_for_timeout(1300); ok('Archiv: noch nicht bestätigt','Noch nicht bestätigt' in main(k)); tab(k,'start'); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1000)
    tab(k,'training'); k.wait_for_timeout(1300); x=main(k); ok('auf der Startseite bestätigt: Präsenz und Archiv sind neu geladen','Noch nicht bestätigt' not in x and 'Archiv' in x and '2 von 2' in x,x[:500]); k.click('#seg-list'); tab(k,'start')
    # ---- Zwei Coaches gleichzeitig ----
    sql("update public.profiles set team='black',teams='{black}' where number=8"); frei_(k,100); t=tr('black',-2,-0.5,'Vorhin'); dabei(t,11,12); neu(k); neu(w)
    k.click(f'#ko{t}-{lea}'); w.click(f'#ko-add-{t}'); w.click(f'#ko{t}-{lou}'); w.click(f'#ko-ok-{t}'); w.wait_for_timeout(1000); ok('Cora hat Lou hinzugefügt und bestätigt',wer_da(t)=='9,11,12' and best(t)=='8')
    tick(k); ok('Ben passt gerade an: seine Karte bleibt stehen',k.locator(f'#ko-ok-{t}').count()==1); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1000); ok('gespeichert sind beide Änderungen',wer_da(t)=='9,11' and not hat(k,KO),wer_da(t))
    t=tr('black',-1.8,-0.3,'Nochmals'); dabei(t,11); neu(k); neu(w); w.click(f'#ko-ok-{t}'); w.wait_for_timeout(900); k.click('#n-info'); k.wait_for_timeout(62000); k.click('#n-start'); k.wait_for_timeout(900); ok('sonst verschwindet sie nach spätestens einer Minute',not hat(k,KO))
    # ---- Eine alte Antwort, die spät ankommt, bringt die Karte nicht zurück ----
    t=tr('black',-1.7,-0.2,'Langsam'); dabei(t,11); halt=[]
    def lahm(r):
        z=r.fetch(); halt.append(1); k.wait_for_timeout(0); r.fulfill(response=z)
    neu(k); ok('Karte da',k.locator(f'#ko-ok-{t}').count()==1)
    k.evaluate("""()=>{const f=window.fetch;let n=0;window.fetch=async(u,o)=>{const r=await f(u,o);if(String(u?.url||u).includes('archive_team')&&!window.__weiter){window.__lahm=(window.__lahm||0)+1;await new Promise(z=>{window.__los=z;});}return r;};}""")
    sql(f"update public.trainings set place='Anders' where place='Naechstes'"); n2=tr('black',90,91.5,'Naeher') # die Liste ändert sich, darum fragt die App jetzt neu
    k.wait_for_function('window.__lahm>=1',timeout=20000); k.evaluate('window.__weiter=1'); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1200); ok('bestätigt',best(t)=='11' and not hat(k,KO)); k.evaluate('window.__los()'); k.wait_for_timeout(1500); ok('die alte Antwort zählt nicht mehr',not hat(k,KO) and NT in main(k))
    # ---- Ohne Verbindung: nichts geht verloren ----
    frei_(k,100); t=tr('black',-2,-0.5,'Vorhin'); dabei(t,11,12); neu(k); k.click(f'#ko{t}-{lea}'); k.context.set_offline(True); k.click(f'#ko-ok-{t}'); ok('ohne Internet: Hinweis, die Karte bleibt','Keine Verbindung' in toast(k) and k.locator(f'#ko-ok-{t}:not([disabled])').count()==1 and 'Dabei: 1' in main(k) and best(t)=='nein')
    k.context.set_offline(False); k.click(f'#ko-ok-{t}'); k.wait_for_timeout(1200); ok('danach klappt es',best(t)=='11' and wer_da(t)=='11')
    # ---- Admin mit der Rolle Coach: nur die eigenen Teams. Nimmt man ihm die Rolle, ist es weg ----
    sql("update public.profiles set roles='{coach}' where number=29"); frei_(k,100); t=tr('black',-2,-0.5,'Black'); tw=tr('white',-2,-0.5,'White'); neu(a)
    ok('Globaladmin mit Rolle Coach: nur sein Team',a.locator(f'#ko-ok-{t}').count()==1 and a.locator(f'#ko-ok-{tw}').count()==0); snap(a,'ko_admin',True)
    sql("update public.profiles set roles='{}' where number=29"); tick(a); ok('ohne die Rolle wieder wie vorher',not hat(a,KO) and NT in main(a))
    # ---- Schmale Handys und viele Leute ----
    for i in range(14): sql(f"with u as (insert into auth.users (id,email) values (gen_random_uuid(),'q{i}@x.ch') returning id) insert into public.profiles (id,name,number,team,teams) select id,'Alexandra-Sophie Langenbacher{i}',{60+i},'black','{{black}}' from u")
    dabei(t,*range(60,72)); neu(k); ok('zwölf Leute','Dabei: 12' in main(k)); k.click(f'#ko-add-{t}')
    for b_ in (320,360,430): k.set_viewport_size({'width':b_,'height':700}); snap(k,f'ko_{b_}',True)
    k.set_viewport_size({'width':390,'height':844})
    # ---- Abmelden mitten im Anpassen: beim nächsten Konto ist nichts davon da ----
    k.click(f'#ko{t}-'+sql('select id from public.profiles where number=60')); out(k); login(k,'m@x.ch'); k.wait_for_timeout(700); ok('danach meldet sich ein Mitglied an: nichts zu sehen',not hat(k,KO)); out(k); login(k,'k@x.ch'); k.wait_for_timeout(900); ok('und beim Coach steht es wieder wie gespeichert','Dabei: 12' in main(k))
    ok('keine Fehler im Browser',not errs,errs)
