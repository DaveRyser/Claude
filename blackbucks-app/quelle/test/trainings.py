# Coaches erstellen, ändern und löschen Trainings. Start mit der Datenbank nach Schritt 2, Schritt 3 kommt während des Tests dazu.
import os,subprocess,datetime as dt,zoneinfo
from playwright.sync_api import sync_playwright
B='http://127.0.0.1:8124/'; errs=[]; CH=zoneinfo.ZoneInfo('Europe/Zurich'); T0=dt.datetime.now(CH).date(); D=lambda n:(T0+dt.timedelta(n)).isoformat(); WD=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']; W=lambda n:WD[(T0+dt.timedelta(n)).weekday()]
def sql(q):
    r=subprocess.run(['su','postgres','-c',f'psql -X -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -At -f -'],input=q,capture_output=True,text=True); assert r.returncode==0,r.stderr; return r.stdout.strip()
def ok(name,cond,info=''): print(('ok   ' if cond else 'FEHLT ')+name,info); assert cond,name
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def phone(w=390,h=844):
        g=b.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id='America/New_York').new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); g.wait_for_timeout(500); return g
    def snap(g,n,full=False): g.wait_for_timeout(250); g.screenshot(path=f't_{n}.png',full_page=full); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
    def reg(g,m,n,z,t='black'):
        g.click('#to-signup'); g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#code'); g.fill('#code','nur-fuer-den-test'); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value={t}])').click(); g.click('[type=submit]'); g.wait_for_selector('#out')
    def fill(g,day=None,a=None,z=None,place=None):
        for i,v in (('#day',day),('#from',a),('#to',z),('#place',place)):
            if v is not None: g.fill(i,v)
    send=lambda g:(g.click('form [type=submit]'),g.wait_for_timeout(500))
    home=lambda g:g.wait_for_selector('#out')
    n=lambda w="true":int(sql(f"select count(*) from public.trainings where team='black' and {w}"))
    a=phone(); reg(a,'a@x.ch','Mara Test','21'); c=phone(); reg(c,'b@x.ch','Paul Test','7'); sql("update public.profiles set role='coach' where name='Mara Test'"); a.wait_for_selector('header:has-text("Coach, Team Black")',timeout=12000)
    ok('vor Schritt 3: alles wie bisher, kein Plus',a.locator('#plus').count()==0 and a.locator('[data-act=aendern]').count()==0 and a.locator('[data-act=fragen]').count()>0)
    sql(open(os.environ['STEP']).read()); a.wait_for_selector('#plus',timeout=12000); ok('nach Schritt 3 erscheint das Plus ohne Neuladen',True); c.wait_for_timeout(8500); ok('Mitglied hat kein Plus',c.locator('#plus').count()==0 and c.locator('[data-act]').count()==0)
    snap(a,'liste')
    # form
    a.click('#plus'); a.wait_for_selector('#day'); ok('Vorgaben',a.input_value('#day')==D(1) and a.input_value('#from')=='19:30' and a.input_value('#place')=='Sportplatz Neufeld',a.inner_text('#h-day')+' / '+a.inner_text('#h-close')); snap(a,'neu')
    before=n(); fill(a,place=' '); send(a); ok('ohne Ort',a.inner_text('#msg').startswith('Trag einen Ort ein')); fill(a,a='21:00',z='20:00',place='Allmend'); send(a); ok('Ende vor Beginn','nach dem Beginn' in a.inner_text('#msg'))
    fill(a,day=D(0),a='00:00',z='00:01'); ok('Warnung, wenn der Anmeldeschluss vorbei ist','schon vorbei' in a.inner_text('#h-close')); send(a); ok('Vergangenes geht nicht','schon vorbei' in a.inner_text('#msg')); a.evaluate("document.querySelector('#day').value='';document.querySelector('#day').dispatchEvent(new Event('input',{bubbles:true}))"); send(a); ok('ohne Datum','Füll Datum' in a.inner_text('#msg') and n()==before); snap(a,'fehler')
    fill(a,day=D(3),a='19:45',z='21:15',place='Allmend <b>Bern</b>'); a.wait_for_timeout(9000); ok('Formular bleibt offen, wenn die Liste neu lädt',a.input_value('#place')=='Allmend <b>Bern</b>')
    a.route('**/rpc/**',lambda r:r.abort()); send(a); ok('ohne Netz: Meldung, Eingaben bleiben','Verbindung' in a.inner_text('#msg') and a.input_value('#from')=='19:45'); a.unroute('**/rpc/**')
    send(a); home(a); ok('erstellt',n()==before+1 and 'Training veröffentlicht.' in a.inner_text('#toast')); ok('richtige Zeit in der Datenbank',sql("select (starts_at at time zone 'Europe/Zurich')::text from public.trainings where place like 'Allmend%'")==D(3)+' 19:45:00')
    c.wait_for_timeout(8500); t=c.locator('article:has-text("Allmend")').inner_text(); ok('Mitglied sieht es, Text ist harmlos','Allmend <b>Bern</b>' in t and '19:45 bis 21:15' in t)
    # series
    a.click('#plus'); fill(a,day=D(4),a='18:30',z='20:00',place='Serie'); a.click('.sw'); a.wait_for_timeout(100); ok('Vorschlag für die Serie',a.inner_text('form [type=submit]')=='10 Trainings veröffentlichen',a.inner_text('#h-last')); a.fill('#last',D(4+21)); ok('Anzahl rechnet mit',a.inner_text('form [type=submit]')=='4 Trainings veröffentlichen' and f'Jeden {W(4)}, 4 Trainings' in a.inner_text('#h-last'),a.inner_text('#h-close')); snap(a,'serie',True)
    a.fill('#last',D(3)); send(a); ok('Serie endet vor dem Anfang','nach dem ersten Datum' in a.inner_text('#msg')); a.fill('#last',D(4+21)); send(a); home(a); ok('Serie erstellt',n("place='Serie'")==4 and '4 Trainings veröffentlicht.' in a.inner_text('#toast')); ok('eine Serie, gleicher Wochentag',sql("select count(distinct series)||' '||count(distinct extract(isodow from starts_at at time zone 'Europe/Zurich')) from public.trainings where place='Serie'")=='1 1')
    a.click('#plus'); fill(a,day=D(4),a='18:30',z='20:00',place='Doppelt'); send(a); ok('gleiche Zeit zweimal','gibt es schon' in a.inner_text('#msg')); a.click('.sw'); a.fill('#last',D(4+28)); send(a); home(a); ok('Serie mit Überschneidung','1 von 5 Trainings' in a.inner_text('#toast'),a.inner_text('#toast')); sql("delete from public.trainings where place='Doppelt'")
    # show more
    a.wait_for_timeout(8500); ok('zuerst 5',a.locator('article').count()==5); a.click('#more'); a.wait_for_function("document.querySelectorAll('article').length===15"); ok('Mehr anzeigen bringt 10 dazu',True); a.wait_for_timeout(8500); ok('bleibt beim Aktualisieren offen',a.locator('article').count()==15)
    # morning training: closes the day before
    a.click('#plus'); fill(a,day=D(2),a='10:00',z='12:00',place='Morgen'); ok('Anmeldeschluss am Vortag',a.inner_text('#h-close').endswith(', 12:00 an- oder abmelden.') and W(1)[:2] in a.inner_text('#h-close'),a.inner_text('#h-close')); send(a); home(a); c.wait_for_timeout(8500); t=c.locator('article:has-text("Morgen")'); ok('Mitglied sieht den früheren Schluss',f'Antworte bis {W(1)[:2]}, 12:00' in t.inner_text())
    t.locator('[data-v="1"]').click(); c.wait_for_timeout(500); ok('und kann antworten',f'Ändern bis {W(1)[:2]}, 12:00' in t.inner_text())
    # change
    a.wait_for_timeout(8500); ed=lambda g,x:(g.locator(f'article:has-text("{x}") [data-act=aendern]').first.click(),g.wait_for_selector('#day'))
    ed(a,'Morgen'); ok('Ändern zeigt die alten Werte',[a.input_value(i) for i in ('#day','#from','#to','#place')]==[D(2),'10:00','12:00','Morgen'] and a.locator('#rep').count()==0); fill(a,a='10:30',place='Morgen neu'); ok('noch keine Warnung',a.locator('#h-moved').is_hidden()); send(a); home(a); ok('Ort und Zeit geändert, Antwort bleibt','Gespeichert.' in a.inner_text('#toast') and sql("select count(*) from public.votes v join public.trainings t on t.id=v.training_id where t.place='Morgen neu'")=='1')
    ed(a,'Morgen neu'); fill(a,day=D(5)); ok('Warnung beim neuen Datum','bisherige Antwort wird gelöscht' in a.inner_text('#h-moved')); snap(a,'aendern',True); send(a); home(a); ok('neues Datum, neu antworten',sql("select count(*) from public.votes v join public.trainings t on t.id=v.training_id where t.place='Morgen neu'")=='0')
    # cancelled training can be changed too
    a.locator('article:has-text("Allmend") [data-act=fragen]').click(); a.locator('article:has-text("Allmend") [data-act=abgesagt]').click(); a.wait_for_timeout(700); ok('abgesagt: zurücknehmen und ändern',a.locator('article:has-text("Allmend") [data-act]').all_inner_texts()==['Absage zurücknehmen','Ändern'])
    # delete
    ed(a,'Allmend'); ok('Text im Formular unverändert',a.input_value('#place')=='Allmend <b>Bern</b>'); a.click('#del-t'); ok('Einzeltraining: eine Wahl',a.locator('#del-n').count()==0 and a.inner_text('#del-1')=='Endgültig löschen' and a.evaluate('document.activeElement.id')=='del-no'); k=n(); a.click('#del-no'); ok('Abbrechen löscht nichts',n()==k and a.locator('#del-box').is_hidden()); a.click('#del-t'); a.click('#del-1'); home(a); ok('gelöscht',n()==k-1 and 'Training gelöscht.' in a.inner_text('#toast'))
    ed(a,'Serie'); ok('Meldung von vorhin verdeckt den Knopf nicht',a.locator('#toast').is_hidden() and 'nur dieses eine Training' in a.inner_text('header')); a.click('#del-t'); ok('Serie: zwei Möglichkeiten',a.inner_text('#del-n')=='Dieses und die 3 späteren der Serie'); snap(a,'loeschen',True); a.click('#del-1'); home(a); ok('nur dieses',n("place='Serie'")==3); ed(a,'Serie'); a.click('#del-t'); a.click('#del-n'); home(a); ok('mit allen späteren',n("place='Serie'")==0 and '3 Trainings gelöscht.' in a.inner_text('#toast'))
    ed(a,'Morgen neu'); sql("delete from public.trainings where place='Morgen neu'"); send(a); ok('inzwischen gelöscht: klare Meldung','gibt es nicht mehr' in a.inner_text('#msg')); a.click('#close'); home(a)
    a.wait_for_timeout(8500); w=int(sql("select count(*) from public.trainings where team='white'")); ed(a,'Sportplatz Neufeld'); a.click('#del-t'); a.click('#del-n' if a.locator('#del-n').count() else '#del-1'); home(a); ok('erfundene Trainings auf einmal weg',n('starts_at>now()')==0 and int(sql("select count(*) from public.trainings where team='white'"))==w,a.inner_text('#toast'))
    a.wait_for_timeout(300); c.wait_for_timeout(8500); ok('leere Liste','Tippe auf das Plus' in a.inner_text('main') and 'kein Training geplant.' in c.inner_text('main') and 'Plus' not in c.inner_text('main')); snap(a,'leer')
    a.click('#plus'); ok('Vorgaben ohne Vorlage',a.input_value('#from')=='19:30' and a.input_value('#place')==''); a.click('#close'); home(a)
    # straight at the interface as a member
    R='''async([f,x])=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/rest/v1/rpc/'+f,{method:'POST',headers:{authorization:'Bearer '+s.access_token},body:JSON.stringify(x)});return JSON.stringify(await r.json())}'''
    ok('Mitglied kann nichts erstellen','kein_coach' in c.evaluate(R,['add_trainings',{'p_day':D(5),'p_from':'19:30','p_to':'21:00','p_place':'Halle'}]) and n()==n("starts_at<=now()"))
    # small phone and a new version
    s=phone(320,568); s.fill('#email','a@x.ch'); s.fill('#pw','sicher-12345'); s.click('[type=submit]'); s.wait_for_selector('#plus'); s.click('#plus'); s.click('.sw'); snap(s,'klein'); snap(s,'klein_ganz',True); ok('Knopf immer sichtbar',s.evaluate("(()=>{const r=document.querySelector('form [type=submit]').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>0})()")); s.click('#close')
    small=s.evaluate("[...document.querySelectorAll('button,input')].filter(b=>b.offsetParent&&b.type!='checkbox'&&b.getBoundingClientRect().height<44).map(b=>b.innerText||b.id)"); ok('alle Knöpfe gross genug',not small,small)
    # a new version goes online: an open app fetches it, and so does one that the browser still shows from its memory
    d=os.environ['WWW']+'/blackbucks-app/'; x=open(d+'index.html').read(); alt=x.split('data-stand="')[1][:10]; stand=lambda g:g.evaluate('document.documentElement.dataset.stand'); ok('Version steht unten',a.inner_text('main').rstrip().split('\n')[-1].startswith('Version '),a.inner_text('main').rstrip().split('\n')[-1])
    e=b.new_context(viewport={'width':390,'height':844},locale='de-CH'); y=e.new_page(); y.goto(B+'blackbucks-app/'); y.fill('#email','a@x.ch'); y.fill('#pw','sicher-12345'); y.click('[type=submit]'); y.wait_for_selector('#plus'); y.goto('about:blank')
    wake=lambda g:g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); a.evaluate('window.alt=1'); wake(a); a.wait_for_timeout(700); ok('gleiche Version: kein Neuladen',a.evaluate('window.alt')==1 and stand(a)==alt)
    def online(n): open(d+'index.html','w').write(x.replace(alt,n)); [os.remove(d+q) for q in os.listdir(d) if q.startswith('stand-')]; open(d+f'stand-{n}.txt','w').write('x')
    online('neu0000001'); a.click('#plus'); a.fill('#place','halb ausgefüllt'); wake(a); a.wait_for_timeout(900); ok('offenes Formular wird nicht weggeladen',a.input_value('#place')=='halb ausgefüllt'); a.click('#close'); wake(a); a.wait_for_function("document.documentElement.dataset.stand==='neu0000001'"); a.wait_for_selector('#plus'); ok('offene App holt die neue Version, Anmeldung bleibt',True)
    y.add_init_script("addEventListener('DOMContentLoaded',()=>sessionStorage.setItem('st',(sessionStorage.getItem('st')||'')+document.documentElement.dataset.stand+' '))"); y.goto(B+'blackbucks-app/'); y.wait_for_function("document.documentElement.dataset.stand==='neu0000001'"); y.wait_for_selector('#plus'); st=y.evaluate("sessionStorage.getItem('st')").split(); ok('Seite aus dem Zwischenspeicher wird ersetzt',st==[alt,'neu0000001'],st)
    k=[]; y.on('framenavigated',lambda f:k.append(f.url)); os.remove(d+'stand-neu0000001.txt'); y.goto(B+'blackbucks-app/?x=1'); y.wait_for_timeout(2500); ok('keine Endlosschleife, wenn der Server hinterherhinkt',len(k)<=2 and y.locator('#plus').count()==1,len(k)); online(alt)
    ok('keine Fehler in der App',not errs,errs)
