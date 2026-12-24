# Neue Mitglieder warten auf die Freigabe durch einen Admin (ab Schritt 23): beitreten, warten, freigeben, ablehnen, zurückziehen.
# Dazu: Gesperrte löschen ihr Konto nicht, die Bremse zählt auch bei vielen Versuchen gleichzeitig, der Code der Authenticator-App gilt 12 Stunden.
from gemeinsam import *
import json
with sync_playwright() as p:
    b=browser(p); drin=lambda g:g.wait_for_selector('#nav:not([hidden])'); h1=lambda g:g.inner_text('h1').replace('\n',' '); app=lambda g:g.inner_text('#app')
    def bei(g,n,z='',t='black',c='nur-fuer-den-test'): # beitreten, ohne gleich freizugeben
        g.fill('#code',c); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value="{t}"])').click(); g.click('[type=submit]')
    nr=lambda g:g.locator('#n-antraege-count').inner_text().strip()
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); m=phone(b); reg(m,'m@x.ch','Peter Test','7')
    sql("update public.profiles set role='globaladmin' where name='Dave Test'"); a.reload(); drin(a)
    # ---- Vorher: im Admin steht, dass niemand wartet ----
    ok('keine Karte auf der Startseite',a.locator('#h-antrag').count()==0); tab(a,'admin'); a.wait_for_selector('#b-antraege'); ok('«Neue Anmeldungen» steht zuoberst',a.locator('[data-b]').first.get_attribute('id')=='b-antraege' and nr(a)=='0')
    a.click('#b-antraege'); a.wait_for_selector('#ant-list p'); ok('niemand wartet','Im Moment wartet niemand' in main(a)); snap(a,'fr_leer')
    # ---- Beitreten: warten ----
    n=phone(b); signup(n,'n@x.ch'); bei(n,'Nina Neu','3',c='falsch'); n.wait_for_selector('#msg:not([hidden])'); ok('falsches Vereinspasswort','stimmt nicht' in n.inner_text('#msg'))
    bei(n,'Nina  Neu','3'); n.wait_for_selector('#w-weg'); t=app(n); ok('wartet: nur dieser Bildschirm, mit den eigenen Angaben',h1(n)=='Warte auf die Freigabe' and 'Nina Neu' in t and 'Nummer 3, Team Black' in t and n.locator('#nav').is_hidden()); snap(n,'fr_wartet',True); ok('alle Buttons gross genug',small(n)==[],small(n))
    o=call(n,'overview'); ok('die Datenbank verrät nichts',o['me'] is None and o['trainings']==[] and o['events']==[] and o['coaches']==[] and not o['contacts'] and o['total']==0 and o['antrag']=={'name':'Nina Neu','number':3,'team':'black'},{k:v for k,v in o.items() if v})
    ok('und lässt sich nicht austricksen',call(n,'join_accept',p_id=sql("select user_id from private.antraege"))=='kein_admin' and call(n,'join_requests') is None and call(n,'save_me',p_first='N',p_last='N',p_number=1,p_phone='',p_show=False,p_photo=None)=='person_weg')
    n.reload(); n.wait_for_selector('#w-weg'); ok('nach dem Neuladen immer noch',h1(n)=='Warte auf die Freigabe'); n.click('[data-ds]'); ok('Datenschutz: wer die Anmeldung sieht','Neue Anmeldungen sehen nur die Admins' in n.inner_text('#sheet')); n.keyboard.press('Escape')
    # ---- Admin: Zahl kommt von selbst, Karte auf der Startseite ----
    a.wait_for_selector('#ant-list article',timeout=12000); ok('im offenen Admin erscheint die Person von selbst',nr(a)=='1' and 'Nina Neu' in main(a) and 'n@x.ch' in main(a) and 'Team Black, seit heute' in main(a)); snap(a,'fr_liste')
    tab(a,'start'); a.wait_for_selector('#h-antrag'); ok('Karte auf der Startseite','Neue Anmeldung' in main(a) and 'Jemand wartet' in main(a)); snap(a,'fr_start'); m.reload(); drin(m); ok('Mitglieder sehen die Karte nicht',m.locator('#h-antrag').count()==0 and 'antraege' in call(m,'overview')['me'] and call(m,'overview')['me']['antraege'] is None)
    # ein zweiter mit demselben Namen wie ein Mitglied, ein dritter wie eine gesperrte Person
    sql("insert into auth.users (id,email) values ('40000000-0000-4000-8000-000000000001','zu@x.ch'); insert into public.profiles (id,name,number,team,teams,blocked_at) values ('40000000-0000-4000-8000-000000000001','Zoe Zu',8,'black','{black}',now())")
    q=phone(b,320,640); signup(q,'q@x.ch'); bei(q,'Peter Test','','white'); q.wait_for_selector('#w-weg'); ok('ohne Nummer','Team White' in app(q) and 'Nummer' not in app(q)); snap(q,'fr_wartet_320',True)
    z=phone(b); signup(z,'z@x.ch'); bei(z,'zoe zu','8'); z.wait_for_selector('#w-weg')
    a.wait_for_function("document.querySelector('#h-antrag')?.innerText.includes('3 neue')",timeout=12000); ok('drei warten','Sie warten auf deine Freigabe' in main(a)); a.click('#h-antrag'); a.wait_for_selector('#ant-list article'); a.wait_for_timeout(300)
    ok('die Karte führt direkt zur Liste',a.locator('#ant-list article').count()==3 and nr(a)=='3'); k=lambda x:a.locator('#ant-list article',has_text=x)
    ok('Warnungen','Jemand mit diesem Namen ist schon dabei' in k('q@x.ch').inner_text() and 'gesperrte Person heisst gleich' in k('z@x.ch').inner_text() and 'Achtung' not in k('n@x.ch').inner_text()); snap(a,'fr_drei',True); ok('alle Buttons gross genug',small(a)==[],small(a))
    g=phone(b,320,640); login(g,'a@x.ch'); tab(g,'admin'); g.click('#b-antraege'); g.wait_for_selector('#ant-list article'); snap(g,'fr_drei_320',True); g.close()
    # ---- Freigeben: das Handy der Person geht von selbst weiter ----
    k('n@x.ch').locator('[data-jy]').click(); t=toast(a); ok('freigegeben, ohne Hinweis zum Team',t=='Nina Neu ist dabei.',t); a.wait_for_timeout(500); ok('nur noch zwei in der Liste',a.locator('#ant-list article').count()==2 and nr(a)=='2')
    n.wait_for_selector('#tut-weg',timeout=12000); ok('Nina sieht das Tutorial, ohne etwas zu tun','Nina' in app(n)); skip(n); ok('und ist in der App','Hey Nina' in head(n) and call(n,'overview')['me']['team']=='black'); snap(n,'fr_drin')
    a.click('#b-people'); a.wait_for_selector('#list article'); ok('steht bei den Mitgliedern',a.locator('#list article',has_text='Nina Neu').count()==1); a.click('#b-antraege'); a.wait_for_selector('#ant-list article')
    # ---- Ablehnen: mit Rückfrage, Konto weg ----
    k('z@x.ch').locator('[data-jn]').click(); t=main(a); ok('fragt nach','zoe zu ablehnen?' in t and 'werden gelöscht' in t); snap(a,'fr_ablehnen'); a.click('#j-no'); ok('abbrechen',a.locator('#j-yes').count()==0 and a.locator('#ant-list article').count()==2)
    k('z@x.ch').locator('[data-jn]').click(); a.click('#j-yes'); ok('abgelehnt','zoe zu ist abgelehnt.' in toast(a) and sql("select count(*) from auth.users where email='z@x.ch'")=='0'); ok('die gesperrte Zoe bleibt gesperrt',sql("select blocked_at is not null from public.profiles where name='Zoe Zu'")=='t')
    z.wait_for_selector('#to-signup',timeout=12000); ok('das Handy meldet sich ab und sagt, warum','Dein Konto gibt es nicht mehr' in z.inner_text('#msg')); snap(z,'fr_abgelehnt'); login_=lambda g,x:(g.fill('#email',x),g.fill('#pw','sicher-12345'),g.click('[type=submit]')); login_(z,'z@x.ch'); z.wait_for_selector('#msg:not([hidden])'); ok('anmelden geht nicht mehr','stimmt nicht' in z.inner_text('#msg'))
    # Ablehnen, während die Person noch beim Vereinspasswort steht: Der Ausweis gilt noch, das Konto nicht mehr
    y=phone(b); signup(y,'y@x.ch'); sql("delete from auth.users where email='y@x.ch'"); bei(y,'Yves','1'); y.wait_for_selector('#to-signup'); ok('Konto weg beim Beitreten','Dein Konto gibt es nicht mehr' in y.inner_text('#msg')); y.close()
    # ---- Zurückziehen ----
    q.click('#w-weg'); ok('fragt nach',q.locator('#w-sure').is_visible() and q.locator('#w-links').is_hidden()); snap(q,'fr_zurueck_320',True); q.click('#w-no'); ok('abbrechen',q.locator('#w-sure').is_hidden() and q.locator('#w-links').is_visible())
    q.click('#w-weg'); q.click('#w-yes'); q.wait_for_selector('#to-signup'); ok('zurückgezogen',sql("select count(*) from auth.users where email='q@x.ch'")=='0' and 'zurückgezogen' in q.inner_text('#toast')); a.wait_for_function("document.querySelector('#n-antraege-count').innerText.trim()==='0'",timeout=12000); ok('und weg aus der Liste','Im Moment wartet niemand' in main(a))
    # ---- Ein Name voller Sonderzeichen: Fremde schreiben ihn, der Admin sieht ihn. Er bleibt überall Text. ----
    BOESE='\"><img src=x onerror=boese=1>%%ID%%\''; u=phone(b); signup(u,'u@x.ch'); bei(u,BOESE,'6'); u.wait_for_selector('#w-weg'); ok('auf dem Handy der Person nur Text',BOESE in app(u) and u.locator('#app main img, #app img[src=x]').count()==0)
    a.wait_for_function("document.querySelectorAll('#ant-list article').length===1",timeout=12000); ok('beim Admin nur Text',BOESE in main(a) and a.locator('#ant-list img').count()==0 and a.locator('#ant-list article button').count()==2); a.locator('#ant-list [data-jn]').click(); ok('auch in der Rückfrage',BOESE+' ablehnen?' in main(a) and a.locator('#ant-list img').count()==0)
    a.click('#j-yes'); ok('und in der Meldung',BOESE+' ist abgelehnt.' in toast(a) and a.locator('#toast img').count()==0 and a.evaluate("typeof window.boese")=='undefined'); u.context.close()
    # ---- Push an Admins ----
    sql("insert into private.push_subs (user_id,endpoint,p256dh,auth) select id,'https://fcm.googleapis.com/fcm/send/'||id,'B'||repeat('A',86),repeat('a',22) from public.profiles where blocked_at is null"); signup(q,'q2@x.ch'); bei(q,'Quinn','5'); q.wait_for_selector('#w-weg')
    ok('Push nur an den Admin',sql("select string_agg(p.name||': '||q.title,',') from private.push_queue q join public.profiles p on p.id=q.user_id")=='Dave Test: Neue Anmeldung')
    q.click('#out'); q.wait_for_selector('#to-signup'); login_(q,'q2@x.ch'); q.wait_for_selector('#w-weg'); ok('abmelden und wieder anmelden: wartet weiter',h1(q)=='Warte auf die Freigabe'); q.context.close()
    # ---- Viele Versuche gleichzeitig: genau fünf werden geprüft ----
    r=phone(b); signup(r,'r@x.ch'); e=r.evaluate('''async()=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));return await Promise.all([...Array(40)].map((_,i)=>fetch('/rest/v1/rpc/join_club',{method:'POST',headers:{authorization:'Bearer '+s.access_token},body:JSON.stringify({code:'falsch'+i,my_name:'Rita',my_number:1,my_team:'black'})}).then(x=>x.json())))}''')
    ok('40 Versuche gleichzeitig: fünf geprüft, der Rest abgewiesen',e.count('falsch')==5 and e.count('zu_viele')==35,{x:e.count(x) for x in map(str,set(map(str,e)))}); bei(r,'Rita','1'); r.wait_for_selector('#msg:not([hidden])'); ok('jetzt ist Pause','in einer Stunde' in r.inner_text('#msg')); r.context.close()
    # ---- Gesperrt: das Konto löschen geht nicht, auch nicht an der App vorbei ----
    m.click('#me'); falte(m,'konto'); m.click('#del'); sql("update public.profiles set blocked_at=now() where name='Peter Test'"); m.click('#yes-del'); m.wait_for_selector('text=Dein Zugang ist gesperrt'); ok('gesperrt, während er löschen will: Konto bleibt, nur der Bildschirm «gesperrt»',sql("select count(*) from auth.users where email='m@x.ch'")=='1' and call(m,'delete_me')=='gesperrt' and call(m,'join_club',code='nur-fuer-den-test',my_name='Peter',my_number=7,my_team='black')=='ok' and call(m,'overview')['me']['blocked'] is True)
    # ---- Der Code der Authenticator-App gilt 12 Stunden, dann fragt die App neu ----
    aal2(a,False); c=phone(b); reg(c,'c@x.ch','Anna Test','12'); sql("update public.profiles set role='admin' where name='Anna Test'"); c.reload(); drin(c); c.click('#h-zf'); c.wait_for_selector('#zf-teile:not([hidden])'); c.fill('#zcode',totp(c,'c@x.ch')); c.click('[type=submit]'); drin(c); c.wait_for_timeout(500); ok('Admin mit Code',isinstance(call(c,'people'),list))
    c.evaluate("async()=>await fetch('/test/alt?h=13')")
    c.evaluate(REFRESH.replace("return r.status","const j=await r.json(),k=Object.keys(localStorage).find(k=>k.startsWith('sb-'));localStorage.setItem(k,JSON.stringify(j));return r.status")); c.reload(); c.wait_for_selector('#zcode'); ok('Code von vor 13 Stunden: die App fragt neu',call(c,'people') is None and call(c,'overview')['me']['aal']=='aal1'); snap(c,'fr_code_alt')
    c.fill('#zcode',totp(c,'c@x.ch')); c.click('[type=submit]'); drin(c); c.wait_for_timeout(500); ok('mit dem neuen Code wieder Admin',isinstance(call(c,'people'),list)); sql("insert into auth.users (id,email) values ('40000000-0000-4000-8000-000000000002','w@x.ch'); insert into private.antraege (user_id,name,team) values ('40000000-0000-4000-8000-000000000002','Wer Wartet','black')"); tab(c,'admin'); c.wait_for_selector('#b-antraege'); c.wait_for_function("document.querySelector('#n-antraege-count').innerText.trim()==='1'",timeout=12000); ok('und sieht, wer wartet',nr(c)=='1')
    for g in (a,m,c,n): ok('nichts zu breit',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    ok('keine Fehler im Browser, auch nicht vom Schutznetz',not errs,errs)
