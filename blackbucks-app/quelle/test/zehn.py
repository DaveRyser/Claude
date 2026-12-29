# Schritt 10: Teamfarbe Grau und Teams symmetrisch, Events für mehrere Teams, WhatsApp-Schalter und Nummer löschen,
# Kontakte mit Vorstand und Verantwortlichen, Spielervertretung auf der Startseite, Mitteilungen, Videos verkleinern.
from gemeinsam import *
import os,json
W=os.environ['W']; GROSS=W+'/gross.mp4'
# 5 Sekunden in 1080p mit Ton, gut 5 MB: so gross wie ein kurzes Handyvideo
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','testsrc2=duration=5:size=1920x1080:rate=30','-f','lavfi','-i','sine=frequency=440:duration=5','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-b:v','8M','-maxrate','8M','-bufsize','16M','-c:a','aac','-shortest','-movflags','+faststart',GROSS],check=True)
assert os.path.getsize(GROSS)>3*1048576
probe=lambda f:json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-of','json',f],capture_output=True,text=True).stdout)['streams']
with sync_playwright() as p:
    b=browser(p); msg=lambda g:(g.wait_for_timeout(400),g.inner_text('#msg'))[1]; send=lambda g:g.click('form [type=submit]'); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    files=lambda:sorted(os.listdir(W+'/speicher/ordner')) if os.path.isdir(W+'/speicher/ordner') else []
    karte=lambda g,t:g.locator(f'main article:has([data-ev]:has-text("{t}"))'); auf=lambda g,t:(karte(g,t).locator('[data-ev][aria-expanded=false]').click() if karte(g,t).locator('[data-ev][aria-expanded=false]').count() else None); fertig=lambda g:(g.click('form [type=submit]'),g.wait_for_selector('form',state='detached'),g.wait_for_timeout(450))
    a=phone(b); aal2(a,True); reg(a,'a@x.ch','Dave Test','29'); k=phone(b); reg(k,'k@x.ch','Kim Coach','11'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); w=phone(b,320,640); reg(w,'w@x.ch','Wanda Weiss','9','white')
    sql("update public.profiles set role='globaladmin',roles='{}' where number=29; update public.profiles set role='coach',roles='{"+('coach,ordner_verwaltung' if MIT11 else 'coach')+"}' where number=11")
    for g in (a,k): g.reload(); drin(g)
    # ---- Grau, und die Teams stehen symmetrisch ----
    tab(a,'admin'); a.click('#b-teams'); ok('vier Farben zur Wahl, ab Schritt 12 fünf',a.locator('#new-team [name=look]').count()==(5 if MIT12 else 4) and 'Grau' in a.inner_text('#new-team'))
    rows=lambda g,sel:g.evaluate(f"[...document.querySelectorAll('{sel}')].map(e=>{{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width)]}})")
    r=rows(a,'#new-team .seg>label'); ok('vier Farben: zwei Reihen mit je zwei, gleich breit',len({x[1] for x in r})==2 and len({x[2] for x in r})==1 and r[0][0]==r[2][0],r) if not MIT12 else ok('fünf Farben: zwei, zwei und eine in der Mitte, gleich breit',len(r)==5 and len({x[1] for x in r})==3 and len({x[2] for x in r})==1 and abs(2*r[4][0]+r[4][2]-(r[0][0]+r[1][0]+r[1][2]))<=3,r)
    a.fill('#tname','Team Grau'); a.locator('#new-team label:has(input[value=grau])').click(); a.click('#new-team [type=submit]'); a.wait_for_timeout(900); ok('graues Team erstellt',sql("select look from public.teams where name='Team Grau'")=='grau')
    g_=sql("select key from public.teams where name='Team Grau'"); ok('Kachel grau',a.evaluate(f"getComputedStyle(document.querySelector('#te-{g_} span')).backgroundColor")=='rgb(107, 107, 101)'); snap(a,'z_grau',True)
    a.fill('#tname','Team Gold'); a.locator('#new-team label:has(input[value=verein])').click(); a.click('#new-team [type=submit]'); a.wait_for_timeout(900)
    tab(a,'training'); r=rows(a,'.seg[aria-label=Team]>button'); ok('vier Teams: zwei und zwei, gleich breit',len(r)==4 and len({x[1] for x in r})==2 and len({x[2] for x in r})==1,r); snap(a,'z_vier')
    tab(a,'admin'); a.click('#b-teams'); a.fill('#tname','Team W'); a.click('#new-team [type=submit]'); a.wait_for_timeout(900); tab(a,'training'); r=rows(a,'.seg[aria-label=Team]>button'); box=a.evaluate("(r=>[r.left,r.right])(document.querySelector('.seg[aria-label=Team]').getBoundingClientRect())")
    l2=[x for x in r if x[1]==max(y[1] for y in r)]; ok('fünf Teams: drei und zwei, die zweite Reihe in der Mitte',len(r)==5 and len(l2)==2 and abs((l2[0][0]-box[0])-(box[1]-(l2[1][0]+l2[1][2])))<=2,(r,box)); snap(a,'z_fuenf')
    sql("delete from public.teams where name in ('Team Gold','Team W')")
    # ---- Events für mehrere Teams ----
    tick(a); tab(a,'kalender'); a.click('#plus'); a.click('[data-neu=event]'); ok('Verein vorgewählt, Teams zum Ankreuzen',a.locator('[name=teams]').count()==4 and a.evaluate("document.querySelector('[name=teams]:checked').value")=='')
    a.locator('.fw label:has-text("Black")').click(); a.locator('.fw label:has-text("Grau")').click(); ok('Verein fällt weg, zwei Teams',sorted(a.evaluate("[...document.querySelectorAll('[name=teams]:checked')].map(x=>x.value)"))==sorted(['black',g_]))
    a.fill('#title','Gameday Mehrteam'); a.fill('#day',D(6)); a.fill('#time','10:00'); a.fill('#place','Allmend'); a.locator('label:has(#sign)').click() if not a.is_checked('#sign') else None; snap(a,'z_event_teams',True); fertig(a)
    e=sql("select id from public.events where title='Gameday Mehrteam'"); ok('gespeichert für Black und Grau',sql(f"select array_to_string(teams,',') from public.events where id={e}")==f'black,{g_}')
    ok('Admin sieht beide Teams auf der Karte','Team Black und Grau' in karte(a,'Gameday Mehrteam').inner_text())
    tick(m); tab(m,'kalender'); ok('Black sieht es','Gameday Mehrteam' in main(m)); tick(w); tab(w,'kalender'); ok('White nicht','Gameday Mehrteam' not in main(w))
    m.click(f'#g{e}-1'); m.wait_for_selector(f'#g{e}-1[aria-pressed=true]')
    tick(a); auf(a,'Gameday Mehrteam'); a.locator('[data-eact=aendern]').click(); a.wait_for_timeout(300); ok('Ändern: nicht gesperrt, Teams angekreuzt',a.locator('form [name=teams]').count()==4 and sorted(a.evaluate("[...document.querySelectorAll('[name=teams]:checked')].map(x=>x.value)"))==sorted(['black',g_]))
    a.locator('.fw label:has-text("Black")').click(); ok('Warnung: Antworten fallen weg','nicht mehr eingeladen' in a.inner_text('#h-teams') and a.locator('#h-teams').is_visible()); snap(a,'z_event_aendern',True); fertig(a)
    ok('nur noch Grau, die Antwort von Black ist weg',sql(f"select array_to_string(teams,',') from public.events where id={e}")==g_ and sql(f"select count(*) from public.event_votes where event_id={e}")=='0')
    tick(m); ok('Black sieht es nicht mehr','Gameday Mehrteam' not in main(m))
    auf(a,'Gameday Mehrteam'); a.locator('[data-eact=aendern]').click(); a.wait_for_timeout(300); a.locator('.fw label:has-text("Verein")').click(); ok('Verein: Teams fallen weg',a.evaluate("[...document.querySelectorAll('[name=teams]:checked')].map(x=>x.value)")==['']); fertig(a)
    tick(w); ok('jetzt sieht es auch White','Gameday Mehrteam' in main(w))
    auf(a,'Gameday Mehrteam'); a.locator('[data-eact=aendern]').click(); a.wait_for_timeout(300); a.locator('.fw label:has-text("Verein")').click(); a.click('form [type=submit]'); ok('ohne Auswahl geht nicht','mindestens ein Team' in msg(a)); a.click('#close')
    tick(k); tab(k,'kalender'); k.click('#plus'); k.click('[data-neu=event]'); ok('Coach mit einem Team: steht fest','Dein Team ist immer dabei' in main(k) if schritt33() else k.locator('[name=teams],[name=team]').count()==0 and 'Team Black' in main(k)); k.click('#close')
    # ---- Kontakt: Vorstand, Verantwortliche, Spielervertretung auf Start ----
    sql("update public.profiles set roles='{vorstand,finanzen,material}' where number=7; update public.profiles set roles='{praesidium}' where number=29; update public.profiles set roles='{spielervertretung}',teams='{white,black}' where number=9")
    tick(m); tab(m,'kontakt'); v=m.locator('section:has(h2:text-is("Vorstand"))').inner_text(); r_=m.locator('section:has(h2:text-is("Verantwortliche"))').inner_text()
    ok('Vorstand: Peter mit Finanzen, ohne «Vorstand» darunter','Peter Test' in v and 'Finanzen' in v and v.count('Vorstand')==1 and 'Dave' not in v,v)
    ok('Verantwortliche: Peter mit Material, Dave mit seinem Amt','Peter Test' in r_ and 'Materialverantwortlich' in r_ and 'Dave Test' in r_ and 'Präsident:in' in r_ and 'Finanzen' not in r_,r_)
    ok('Spielervertretung und Coaches nicht bei den Kontakten','Wanda' not in main(m) and 'Kim' not in main(m)); snap(m,'z_kontakt',True)
    tab(m,'start'); ok('auf Start: Coaches und Spielervertretung','Deine Coaches' in main(m) and 'Spielervertretung' in main(m) and m.locator('section:has(h2:text-is("Spielervertretung"))').inner_text().count('Wanda')==1); snap(m,'z_start_vertretung',True)
    # ---- WhatsApp ein und aus, Nummer löschen ----
    # «Dein Konto» steht im Profil: ohne Nummer gibt es dort nur das Feld, mit Nummer den Schalter und «Handynummer löschen»
    tab(m,'kontakt'); ok('Kontakt ohne «Dein Konto»','Dein Konto' not in main(m) and m.locator('#k-wa').count()==0); m.click('#profil'); m.wait_for_selector('#kl-konto'); ok('ohne Nummer: im Profil kein Schalter','Dein Konto' in main(m) and m.locator('#k-wa').count()==0); m.click('#close')
    (call(m,'save_me',p_first='Peter',p_last='Test',p_number=7,p_phone='079 555 01 07',p_show=False,p_photo=None)); tick(m); tab(m,'kontakt'); m.click('#profil'); falte(m,'tel')
    ok('Nummer und Schalter im Profil, gleich unter der Nummer',m.locator('#p-tel #k-wa').count()==1 and m.input_value('#pphone')=='079 555 01 07' and m.is_checked('#k-wa') and 'Deine Handynummer' not in m.inner_text('form'))
    tick(a); tab(a,'kontakt'); ok('andere sehen WhatsApp',a.locator('a[href^="https://wa.me/41795550107"]').count()>=1)
    m.locator('label:has(#k-wa)').click(); ok('ausgeschaltet','ausgeschaltet' in toast(m) and sql("select wa from private.phones p join public.profiles x on x.id=p.user_id where x.number=7")=='f'); snap(m,'z_wa_aus',True)
    tick(a); ok('dann nicht mehr',a.locator('a[href^="https://wa.me/41795550107"]').count()==0)
    m.locator('label:has(#k-wa)').click(); ok('wieder an','eingeschaltet' in toast(m) and sql("select wa from private.phones p join public.profiles x on x.id=p.user_id where x.number=7")=='t')
    m.click('#k-del'); ok('Löschen fragt nach',m.locator('#k-delbox').is_visible() and m.evaluate('document.activeElement.id')=='k-delno'); m.click('#k-delno'); ok('Abbrechen',m.locator('#k-delbox').is_hidden())
    m.click('#k-del'); m.click('#k-delyes'); ok('gelöscht','gelöscht' in toast(m) and sql("select count(*) from private.phones p join public.profiles x on x.id=p.user_id where x.number=7")=='0'); ok('danach: Feld leer, kein Schalter',m.input_value('#pphone')=='' and m.locator('#k-wa').count()==0); m.click('#close')
    tick(a); ok('auch bei den anderen weg',a.locator('a[href^="https://wa.me/41795550107"]').count()==0)
    # ---- Mitteilungen ----
    tab(a,'admin'); a.click('#b-notes'); a.wait_for_selector('#new-note'); a.wait_for_function("!document.querySelector('#n-list').innerText.includes('Wird geladen')"); ok('Formular und noch keine','Noch keine Mitteilung' in main(a)); a.click('#new-note [type=submit]'); ok('Titel fehlt','Titel' in msg(a))
    a.fill('#ntitel','Winterpause'); a.fill('#ntext','Ab nächster Woche ist Winterpause. Wir wünschen dir eine schöne Weihnachtszeit und ein gutes neues Jahr! Man sieht sich im Januar.'); a.fill('#nbis',D(20)); snap(a,'z_mitteilung_neu',True)
    a.click('#new-note [type=submit]'); ok('gesendet','Gesendet' in toast(a) and sql("select count(*) from private.notices")=='1'); a.wait_for_selector('[data-nd]'); ok('in der Liste, mit Zahl',a.locator('[data-nd]').count()==1 and 'von' in a.inner_text('#n-list') and a.inner_text('#n-notes-count')=='1' and a.input_value('#ntitel')=='')
    tick(m); tab(m,'start'); c_=m.locator('main article:has([data-note])'); ok('Mitglied: zuoberst auf Start',c_.count()==1 and 'Winterpause' in c_.inner_text() and 'Weihnachtszeit' in c_.inner_text() and main(m).index('Winterpause')<main(m).index('Deine Coaches')); snap(m,'z_mitteilung',True)
    tick(w); tab(w,'start'); ok('auch auf dem kleinen Handy, ohne zu breit zu werden',w.locator('[data-note]').count()==1 and w.evaluate('document.documentElement.scrollWidth<=innerWidth')); snap(w,'z_mitteilung_klein',True)
    m.locator('[data-note]').click(); m.wait_for_timeout(500); ok('weggeklickt',m.locator('[data-note]').count()==0 and sql("select count(*) from private.notice_seen")=='1'); m.reload(); drin(m); ok('bleibt weg, auch nach dem Neuladen',m.locator('[data-note]').count()==0 and 'Winterpause' not in main(m))
    tab(a,'start'); tab(a,'admin'); a.click('#b-notes'); a.wait_for_function("document.querySelector('#n-list')?.innerText.includes('1 von')"); ok('Admin sieht, wie viele sie weggeklickt haben','1 von' in a.inner_text('#n-list'))
    a.click('[data-nd]'); ok('Löschen fragt nach',a.locator('[data-ny]').is_visible()); a.click('[data-nn]'); ok('Abbrechen',a.locator('[data-ny]').is_hidden()); a.click('[data-nd]'); a.click('[data-ny]'); ok('gelöscht','gelöscht' in toast(a) and sql("select count(*) from private.notices")=='0')
    tick(w); ok('auch bei den anderen weg',w.locator('[data-note]').count()==0)
    # ---- Video verkleinern ----
    tick(k); tab(k,'ordner'); k.wait_for_selector('#o-plus'); k.click('#o-plus'); k.click('#sheet [data-on=thema]'); k.fill('#oname','Drills Defense'); send(k); k.wait_for_selector('#back')
    k.click('#o-plus'); k.click('#sheet [data-on=uebung]'); ok('Hinweis: wird verkleinert','verkleinert' in k.inner_text('#o-vhint'))
    k.fill('#otitel','Grosses Video'); k.set_input_files('#o-vfile',GROSS); k.wait_for_function("document.querySelector('#o-vid-now')?.innerText.includes('0:05')"); ok('zeigt, dass es verkleinert wird','wird beim Speichern verkleinert' in k.inner_text('#o-vid-now'),k.inner_text('#o-vid-now'))
    send(k); k.wait_for_selector('.busy'); ok('Fenster mit Vorschau und Fortschritt',k.locator('.busy video').count()==1 and 'verkleinert' in k.inner_text('.busy')); k.wait_for_timeout(1500); snap(k,'z_verkleinern'); k.click('#ob-stop'); k.wait_for_selector('.busy',state='detached'); ok('abgebrochen: nichts hochgeladen','Abgebrochen' in msg(k) and files()==[])
    send(k); k.wait_for_selector('.busy'); k.wait_for_selector('#o-play',timeout=40000); f=files(); ok('gespeichert, eine Datei',len(f)==1,f)
    size=os.path.getsize(W+'/speicher/ordner/'+f[0]); st=probe(W+'/speicher/ordner/'+f[0]); vs=[x for x in st if x['codec_type']=='video']
    ok('viel kleiner als das Original',size<os.path.getsize(GROSS)/3,(size,os.path.getsize(GROSS))); ok('höchstens 640 × 360',vs and max(vs[0]['width'],vs[0]['height'])<=640 and min(vs[0]['width'],vs[0]['height'])<=360,vs and (vs[0]['width'],vs[0]['height']))
    print('     Ton dabei:',any(x['codec_type']=='audio' for x in st),'Format:',f[0].split('.')[-1],'Grösse:',size)
    ok('in der Datenbank',sql("select video from private.eintraege where titel='Grosses Video'")==f[0])
    k.click('#o-play'); k.wait_for_function("(v=>v&&v.readyState>=2)(document.querySelector('#o-vid'))",timeout=15000); ok('spielt ab',k.evaluate("document.querySelector('#o-vid').videoWidth")>0)
    ok('alle Knöpfe gross genug',not small(m) and not small(a),small(m)+small(a)); ok('keine Fehler in der App',not errs,errs)
