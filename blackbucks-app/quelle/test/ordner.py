# Trainingsordner mit Schritt 9: Themen und Übungen mit Video, Bild, Ablauf und Material, der Code für Mitglieder,
# dazu die Teamfarbe, Monate bei den Trainings und das kleinere «100%». Alle Anmeldungen gelten als mit Code bestätigt.
from gemeinsam import *
import os
W=os.environ['W']; CLIP=W+'/clip.mp4'; BILD=W+'/skizze.png'
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','testsrc=duration=3:size=640x360:rate=25','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-movflags','+faststart',CLIP],check=True)
from PIL import Image,ImageDraw
im=Image.new('RGB',(800,500),'white'); d=ImageDraw.Draw(im); [d.ellipse((x-22,y-22,x+22,y+22),fill=(140,120,0)) for x,y in ((120,120),(400,80),(650,200),(400,400),(650,400))]; d.line((650,400,650,200),fill=(30,90,160),width=5); im.save(BILD)
with sync_playwright() as p:
    b=browser(p); msg=lambda g:(g.wait_for_timeout(400),g.inner_text('#msg'))[1]; send=lambda g:g.click('form [type=submit]'); h1=lambda g:g.inner_text('h1').replace('\n',' '); drin=lambda g:g.wait_for_selector('#nav:not([hidden])')
    files=lambda:sorted(os.listdir(W+'/speicher/ordner')) if os.path.isdir(W+'/speicher/ordner') else []
    k=phone(b); aal2(k,True); reg(k,'k@x.ch','Kim Coach','11'); a=phone(b); reg(a,'a@x.ch','Dave Test','29'); m=phone(b); reg(m,'m@x.ch','Peter Test','7'); w=phone(b,320,640); reg(w,'w@x.ch','Wanda Weiss','9','white')
    sql("update public.profiles set role='coach',roles='{"+('coach,ordner_verwaltung' if MIT11 else 'coach')+"}' where number=11; update public.profiles set role='globaladmin' where number=29")
    for g in (k,a): g.reload(); drin(g)
    # vorher: Mitglieder ohne Ordner, mit dem Feld bei Kontakt
    ok('Mitglied: kein Reiter Ordner','Ordner' not in tabs(m)); tab(m,'kontakt'); ok('Kontakt: Code eingeben, wie in der Vorschau','Trainingsordner freischalten' in main(m) and m.locator('#ocode').count()==1); snap(m,'o_kontakt',True)
    ok('Coach: Reiter Ordner','Ordner' in tabs(k)); tab(k,'ordner'); k.wait_for_selector('#o-code'); code=k.inner_text('#o-code').replace(' ',''); ok('Code für Mitglieder, sechs Ziffern',len(code)==6 and code.isdigit() and k.locator('#o-plus').count()==1); ok('leer','Noch leer' in main(k)); ok('Titel passt neben das Plus',k.evaluate("(h=>h.scrollWidth<=h.clientWidth)(document.querySelector('header h1'))")); snap(k,'o_leer')
    # Themen
    k.click('#o-plus'); k.click('#sheet [data-on=thema]'); ok('Formular Thema',h1(k)=='Neues Thema' and k.is_checked('[name=art][value=top]') and k.locator('#o-in').is_hidden())
    k.fill('#oname','Drills Defense'); k.fill('#oinfo','Alles für eine schnelle Defense.'); send(k); k.wait_for_selector('#back'); ok('erstellt, Seite des Themas','Drills Defense' in h1(k) and 'Alles für eine schnelle Defense.' in main(k))
    k.click('#o-plus'); k.click('#sheet [data-on=thema]'); ok('vom Thema aus: Kapitel darin',k.is_checked('[name=art][value=kap]') and k.locator('#o-in').is_visible() and k.input_value('#parent')!=''); k.fill('#oname','Speed & Agility'); k.fill('#oinfo','Schnell starten, sauber stoppen.'); send(k); k.wait_for_selector('#back'); ok('Kapitel','Speed & Agility' in h1(k) and 'Drills Defense' in k.inner_text('header'))
    k.click('#back'); k.click('#back'); k.click('#o-plus'); k.click('#sheet [data-on=thema]'); k.fill('#oname','Mobilität und Kraft'); send(k); k.wait_for_selector('#back'); k.click('#back')
    t=main(k); ok('Inhaltsverzeichnis',t.index('Drills Defense')<t.index('Mobilität und Kraft') and 'Speed & Agility' in t and t.count('0')>=2); snap(k,'o_inhalt',True)
    # Übung mit Video, Bild, Ablauf und Material
    k.click('[data-ot]:has-text("Drills Defense")'); k.click('[data-ot]:has-text("Speed")'); k.click('#o-plus'); k.click('#sheet [data-on=uebung]'); ok('Formular Übung mit dem Kapitel',h1(k)=='Neue Übung' and 'Speed' in k.locator('#thema option:checked').inner_text())
    k.fill('#otitel','Dave-Drill'); k.set_input_files('#o-vfile',CLIP); k.wait_for_function("document.querySelector('#o-vid-now')?.innerText.includes('0:03')"); ok('Video gewählt, Länge gelesen','clip.mp4' in k.inner_text('#o-vid-now'))
    k.set_input_files('#o-pfile',BILD); k.wait_for_selector('#o-pimg'); k.fill('#okurz','Mobilität auf dem Feld üben.'); k.fill('#otext','Ein Lauf langsam und sauber.'); k.fill('#oschritte','1. 1-3 Readsteps\n2. Backpedals\n\n3) 45° nach vorne sprinten\n- Bail Richtung QB\n90°, Ball kommt vom QB'); k.fill('#omaterial','5 Hütchen\n1 Ball\nQB')
    snap(k,'o_form',True); ok('alle Knöpfe gross genug',small(k)==[],small(k)); send(k); k.wait_for_selector('#o-play',state='attached',timeout=20000)
    ok('gespeichert: Seite der Übung, mit Bild und Video','Dave-Drill' in h1(k) and k.locator('.schau figure').count()==1 and k.locator('.schau button#o-play').count()==1 and k.locator('[data-sp]').count()==2 and k.locator('#o-pen').count()==1)
    t=main(k); ok('Kurzbeschrieb, Durchführung, Ablauf, Material',all(x in t for x in ('Kurzbeschrieb','Mobilität auf dem Feld üben.','Durchführung','Ablauf','Material','Hütchen')) and k.locator('main ol li').count()==5 and k.locator('main ol li').nth(0).inner_text().endswith('1-3 Readsteps'))
    ok('Nummern aus dem Text weg',[x.split('\n')[-1] for x in k.locator('main ol li').all_inner_texts()]==['1-3 Readsteps','Backpedals','45° nach vorne sprinten','Bail Richtung QB','90°, Ball kommt vom QB'])
    f=files(); ok('Video im Speicher',len(f)==1 and f[0].endswith('.mp4') and sql("select count(*) from storage.objects where bucket_id='ordner'")=='1' and sql("select video from private.eintraege")==f[0])
    k.wait_for_timeout(600); snap(k,'o_uebung',True); k.click('#o-play'); k.wait_for_function("(v=>v&&v.readyState>=1&&v.duration>2)(document.querySelector('#o-vid'))",timeout=15000); ok('Video spielt aus dem Speicher','/storage/v1/object/sign/ordner/' in k.get_attribute('#o-vid','src'))
    k.click('#back'); ok('in der Liste mit Bild und Länge',k.locator('[data-oe] .foto').count()==1 and '▶ 0:03' in main(k)); snap(k,'o_kapitel',True)
    # Mitglied schaltet frei
    m.fill('#ocode','12'); m.click('#oc [type=submit]'); ok('Code hat 6 Ziffern','6 Ziffern' in msg(m)); m.fill('#ocode','000000' if code!='000000' else '000001'); m.click('#oc [type=submit]'); ok('falscher Code','stimmt nicht' in msg(m))
    m.fill('#ocode',code[:3]+' '+code[3:]); m.click('#oc [type=submit]'); m.wait_for_selector('[data-ot]'); ok('offen: direkt im Ordner, ohne Bearbeiten','Ordner' in tabs(m) and m.locator('#o-plus,#o-code').count()==0 and 'Neue Übungen schlagen die Coaches vor' in head(m))
    m.click('[data-ot]:has-text("Drills Defense")'); m.click('[data-ot]:has-text("Speed")'); m.click('[data-oe]'); m.wait_for_selector('#o-play'); ok('Mitglied liest die Übung, ohne Stift',m.locator('#o-pen').count()==0 and 'Backpedals' in main(m))
    m.click('#o-play'); m.wait_for_function("(v=>v&&v.readyState>=1)(document.querySelector('#o-vid'))",timeout=15000); ok('und sieht das Video',True)
    tok="async()=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/storage/v1/object/ordner/x.mp4',{method:'POST',headers:{authorization:'Bearer '+s.access_token,'content-type':'video/mp4'},body:new Uint8Array(20)});return r.status}"
    ok('Mitglied lädt nichts hoch',m.evaluate(tok)==403 and k.evaluate(tok)==200); sql("delete from storage.objects where name='x.mp4'"); os.remove(W+'/speicher/ordner/x.mp4')
    tab(m,'kontakt'); ok('Feld bei Kontakt weg',m.locator('#oc').count()==0)
    # ändern: Link statt Video, altes Video weg
    k.click('[data-oe]'); k.click('#o-pen'); ok('Formular gefüllt',k.input_value('#otitel')=='Dave-Drill' and k.input_value('#oschritte').count('\n')==4 and 'hochgeladen' in k.inner_text('#o-vid-now') and k.locator('#o-pimg').count()==1)
    k.click('#o-vrm'); k.click('#o-vlinkbtn'); k.fill('#ovlink','http://hudl.com/x'); send(k); ok('nur https','https://' in msg(k)); k.fill('#ovlink','https://www.hudl.com/video/123'); k.fill('#otitel','Dave-Drill neu'); send(k); k.wait_for_selector('a#o-play')
    ok('Link zum Video',k.get_attribute('#o-play','href')=='https://www.hudl.com/video/123' and 'Video ansehen' in k.inner_text('#o-play') and h1(k)=='Dave-Drill neu'); [k.wait_for_timeout(250) for _ in range(20) if files()]; ok('altes Video gelöscht',files()==[] and sql("select count(*) from storage.objects")=='0')
    # neuer Code
    tab(k,'ordner'); k.click('#o-newcode'); k.wait_for_function("t=>document.querySelector('#o-code').innerText.replace(' ','')!==t",arg=code); neu=k.inner_text('#o-code').replace(' ',''); ok('neuer Code',neu!=code and 'alte gilt nicht mehr' in toast(k))
    tab(w,'kontakt'); w.fill('#ocode',code); w.click('#oc [type=submit]'); ok('alter Code gilt nicht mehr','stimmt nicht' in msg(w)); w.fill('#ocode',neu); w.click('#oc [type=submit]'); w.wait_for_selector('[data-ot]'); ok('neuer gilt',True); snap(w,'o_inhalt_320',True)
    tick(m); ok('Peter bleibt drin','Ordner' in tabs(m))
    k.click('#o-share'); ok('Teilen: Code kopiert oder angezeigt',neu in toast(k) or 'Kopiert' in toast(k))
    # löschen
    k.click('[data-ot]:has-text("Drills Defense")'); k.click('[data-ot]:has-text("Speed")'); k.click('[data-oe]'); k.click('#o-pen'); k.click('#del-t'); k.click('#del-1'); k.wait_for_selector('#back'); ok('Übung gelöscht','Noch keine Übungen' in main(k) and sql("select count(*) from private.eintraege")=='0' and sql("select count(*) from private.photos where ordner")=='0')
    k.click('#back'); k.click('#o-pen'); ok('Thema ändern: mit Kapiteln kein Kapitel',k.is_disabled('[name=art][value=kap]')); k.click('#del-t'); ok('fragt nach, mit Zahl','1 Kapitel' in main(k)); k.click('#del-1'); k.wait_for_selector('#o-code'); ok('Thema mit Kapitel gelöscht','Drills Defense' not in main(k) and sql("select count(*) from private.themen")=='1')
    for g in (k,m,w): ok('nichts zu breit',g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    # Teamfarbe wählen
    tab(a,'admin'); a.wait_for_selector('[data-p]'); a.click('#b-teams'); ok('Farbe beim neuen Team, Gold vorgewählt',a.is_checked('#new-team [name=look][value=verein]')); a.fill('#tname','Team Gold'); a.locator('#new-team label:has-text("Schwarz")').click(); a.click('#new-team [type=submit]'); a.wait_for_timeout(800)
    ok('schwarz gespeichert',sql("select look from public.teams where name='Team Gold'")=='black'); snap(a,'o_teams',True)
    a.click('[data-te]:has-text("Team Gold")'); ok('Team ändern',h1(a)=='Team ändern' and a.input_value('#tname')=='Team Gold' and a.is_checked('[name=look][value=black]')); a.fill('#tname','Team Weiss'); a.locator('label:has-text("Weiss")').click(); send(a); a.wait_for_selector('[data-te]')
    ok('umbenannt, weiss',sql("select look from public.teams where name='Team Weiss'")=='white' and 'Team Weiss' in main(a))
    # Monate bei den Trainings, nirgends ein Jahr, und das kleinere «100%»
    tab(m,'training'); hs=m.locator('main section h2').all_inner_texts(); ok('Monate über den Trainings',len(hs)>=1 and hs[0] in ('Dezember','Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November'),hs); ok('ohne Jahr',not any(y in main(m) for y in ('2026','2027','2028'))); snap(m,'o_monate',True)
    sql("insert into public.trainings (team, starts_at, ends_at, place) values ('black', now() - interval '3 days', now() - interval '3 days' + interval '90 minutes', 'Vorbei'); insert into public.votes (training_id, user_id, coming) select id, (select id from public.profiles where number=7), true from public.trainings where place='Vorbei'")
    tab(m,'start'); m.reload(); drin(m); ok('100% kleiner',m.locator('text=100%').count()==1 and m.evaluate("getComputedStyle([...document.querySelectorAll('header div')].find(e=>e.textContent==='100%')).fontSize")=='40px'); snap(m,'o_100')
    aal2(k,False); ok('keine Fehler im Browser',not errs,errs)
