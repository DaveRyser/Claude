# Was alle Tests brauchen: Handys öffnen, anmelden, Reiter wechseln, Datenbank direkt ansprechen
import os,re,json,subprocess,datetime as dt,zoneinfo
from playwright.sync_api import sync_playwright,Page
# Das Schutznetz der App (CSP) verbietet «eval». Genau das bräuchte Playwright für wait_for_function, darum fragt der Test hier selbst immer wieder nach.
def warte(g,q,arg=None,timeout=30000,polling=None):
    for _ in range(int(timeout/100)):
        try:
            if g.evaluate(q,arg): return
        except Exception as e:
            if 'navigation' not in str(e): raise # die Seite lädt gerade neu, dann nochmals fragen
        g.wait_for_timeout(100)
    raise AssertionError('nie eingetreten: '+q)
Page.wait_for_function=warte
# So steht die Version in der App: die ersten zwei Zahlen aus package.json, zum Beispiel «Version 3.6»
VERSION='Version '+'.'.join(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','package.json')))['version'].split('.')[:2])
B=f"http://127.0.0.1:{os.environ.get('PORT','8124')}/"; errs=[]; T0=dt.datetime.now(zoneinfo.ZoneInfo('Europe/Zurich')).date(); D=lambda n:(T0+dt.timedelta(n)).isoformat(); WD=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']; W=lambda n:WD[(T0+dt.timedelta(n)).weekday()]
def sql(q):
    r=subprocess.run(['su','postgres','-c',f'psql -X -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -At -f -'],input=q,capture_output=True,text=True); assert r.returncode==0,r.stderr; return r.stdout.strip()
MIT7=bool(os.environ.get('MIT7')) # dann folgt auf Schritt 6 immer gleich Schritt 7
MIT8=bool(os.environ.get('MIT8')) # und auf Schritt 7 gleich Schritt 8, Admins gelten dann als mit Code bestätigt
MIT9=bool(os.environ.get('MIT9')) # und auf Schritt 8 gleich Schritt 9
MIT10=bool(os.environ.get('MIT10')) # und auf Schritt 9 gleich Schritt 10
MIT11=bool(os.environ.get('MIT11')) # und auf Schritt 10 gleich Schritt 11
MIT12=bool(os.environ.get('MIT12')) # und auf Schritt 11 gleich Schritt 12
MIT13=bool(os.environ.get('MIT13')) # und auf Schritt 12 gleich Schritt 13
MIT14=bool(os.environ.get('MIT14')) # und auf Schritt 13 gleich Schritt 14
MIT15=bool(os.environ.get('MIT15')) # und auf Schritt 14 gleich Schritt 15
MIT16=bool(os.environ.get('MIT16')) # und auf Schritt 15 gleich Schritt 16
MIT17=bool(os.environ.get('MIT17')) # und auf Schritt 16 gleich Schritt 17
MIT18=bool(os.environ.get('MIT18')) # und auf Schritt 17 gleich Schritt 18
MIT19=bool(os.environ.get('MIT19')) # und auf Schritt 18 gleich Schritt 19
MIT20=bool(os.environ.get('MIT20')) # und auf Schritt 19 gleich Schritt 20
MIT21=bool(os.environ.get('MIT21')) # und auf Schritt 20 gleich Schritt 21
MIT22=bool(os.environ.get('MIT22')) # und auf Schritt 21 gleich Schritt 22
MIT23=bool(os.environ.get('MIT23')) # und auf Schritt 22 gleich Schritt 23
MIT24=bool(os.environ.get('MIT24')) # und auf Schritt 23 gleich Schritt 24
MIT25=bool(os.environ.get('MIT25')) # und auf Schritt 24 gleich Schritt 25
MIT26=bool(os.environ.get('MIT26')) # und auf Schritt 25 gleich Schritt 26
MIT27=bool(os.environ.get('MIT27')) # und auf Schritt 26 gleich Schritt 27
MIT28=bool(os.environ.get('MIT28')) # und auf Schritt 27 gleich Schritt 28
MIT29=bool(os.environ.get('MIT29')) # und auf Schritt 28 gleich Schritt 29
MIT30=bool(os.environ.get('MIT30')) # und auf Schritt 29 gleich Schritt 30
MIT31=bool(os.environ.get('MIT31')) # und auf Schritt 30 gleich Schritt 31
MIT32=bool(os.environ.get('MIT32')) # und auf Schritt 31 gleich Schritt 32
MIT33=bool(os.environ.get('MIT33')) # und auf Schritt 32 gleich Schritt 33
def step(*n,nur=False): # einen oder mehrere Schritte der Datenbank ausführen
    for x in n:
        sql(open(os.environ['W']+f'/{x}.sql').read())
        if nur: continue
        if MIT7 and x=='6-kalender': step('7-verein')
        elif MIT8 and x=='7-verein': step('8-sicherheit')
        elif MIT9 and x=='8-sicherheit': step('9-ordner')
        elif MIT10 and x=='9-ordner': step('10-mitteilungen')
        elif MIT11 and x=='10-mitteilungen': step('11-pruefung')
        elif MIT12 and x=='11-pruefung': step('12-gemeinsam')
        elif MIT13 and x=='12-gemeinsam': step('13-auswertung')
        elif MIT14 and x=='13-auswertung': step('14-push')
        elif MIT15 and x=='14-push': step('15-kontakt')
        elif MIT16 and x=='15-kontakt': step('16-kalender')
        elif MIT17 and x=='16-kalender': step('17-abo')
        elif MIT18 and x=='17-abo': step('18-ref')
        elif MIT19 and x=='18-ref': step('19-refauswertung')
        elif MIT20 and x=='19-refauswertung': step('20-gamedays')
        elif MIT21 and x=='20-gamedays': step('21-gameday-start')
        elif MIT22 and x=='21-gameday-start': step('22-abo-direkt')
        elif MIT23 and x=='22-abo-direkt': step('23-freigabe')
        elif MIT24 and x=='23-freigabe': step('24-anmeldung-push')
        elif MIT25 and x=='24-anmeldung-push': step('25-resultate')
        elif MIT26 and x=='25-resultate': step('26-uebergeben')
        elif MIT27 and x=='26-uebergeben': step('27-saison')
        elif MIT28 and x=='27-saison': step('28-saisonjahr')
        elif MIT29 and x=='28-saisonjahr': step('29-alte-saisons')
        elif MIT30 and x=='29-alte-saisons': step('30-hall-of-fame')
        elif MIT31 and x=='30-hall-of-fame': step('31-kursmedien')
        elif MIT32 and x=='31-kursmedien': step('32-aktionstage')
        elif MIT33 and x=='32-aktionstage': step('33-planen')
def ok(name,cond,info=''): print(('ok   ' if cond else 'FEHLT ')+name,info); assert cond,name
def browser(p): return p.chromium.launch(executable_path='/usr/bin/google-chrome')
def phone(b,w=390,h=844,zone='Europe/Zurich'):
    g=b.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id=zone).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.on('console',lambda m:errs.append(m.text) if 'Content Security Policy' in m.text else None); g.goto(B+'blackbucks-app/'); g.wait_for_timeout(500); return g
def snap(g,n,full=False): g.wait_for_timeout(250); g.screenshot(path=f'{n}.png',full_page=full); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
def signup(g,m): g.click('#to-signup'); g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('#ds-ok + i'); gelesen(g); g.click('[type=submit]'); g.wait_for_selector('#code')
def gelesen(g): # der Datenschutz ist offen: bis ganz unten scrollen, dann ist der Haken gesetzt
    g.wait_for_selector('#ds-weiter'); g.evaluate("document.querySelector('.sheet').scrollTo(0,1e6)"); g.wait_for_function("document.querySelector('#ds-ok').checked"); g.click('#ds-weiter'); g.wait_for_selector('#sheet',state='detached')
def join(g,n,z,t='black',c='nur-fuer-den-test'): g.fill('#code',c); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value="{t}"])').click(); g.click('[type=submit]'); frei(g)
# Ab Schritt 23 wartet, wer das Vereinspasswort eingegeben hat, auf die Freigabe. Die Tests geben gleich selbst frei, ausser sie prüfen genau das (test/freigabe.py).
def frei(g):
    g.wait_for_selector('#w-weg,#tut-weg,#msg:not([hidden]),#nav:not([hidden])')
    if g.locator('#w-weg').count(): sql('select private.aufnehmen(user_id) from private.antraege'); g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_selector('#tut-weg')
def skip(g): g.click('#tut-weg'); g.wait_for_selector('#nav:not([hidden]):not([inert])'); g.wait_for_timeout(200) # Tutorial überspringen
def reg(g,m,n,z,t='black'): signup(g,m); join(g,n,z,t); skip(g)
def login(g,m): g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#nav:not([hidden])')
def tab(g,k,zu=False): # im Admin ist beim Öffnen alles zu. Die meisten Tests wollen die Mitglieder, darum klappt tab sie auf, ausser mit zu=True
    g.click('#n-'+k); g.wait_for_timeout(250)
    if k=='admin' and not zu and g.locator('#b-people[aria-expanded=false]').count(): g.click('#b-people'); g.wait_for_timeout(150)
def karte(g,i): # ein Training aufklappen, falls es zu ist
    if g.locator(f'#tr{i}[aria-expanded=false]').count(): g.click(f'#tr{i}'); g.wait_for_timeout(120)
def klapp(g,text): # das Training mit diesem Text aufklappen, falls es zu ist
    karte(g,g.locator(f'article:has-text("{text}") [data-tr]').first.get_attribute('data-tr'))
def wer(g,n=0): # beim n-ten Training auf der Seite «Wer kommt?» öffnen
    i=g.locator('[data-tr]').nth(n).get_attribute('data-tr'); karte(g,i)
    if g.locator(f'#w{i}[aria-expanded=false]').count(): KLICK(g,f'#w{i}'); g.wait_for_timeout(150)
# «Wer kommt?», Ändern, Absagen und Zurücknehmen stehen in der aufgeklappten Karte: wie ein Mensch zuerst aufs Training tippen
KLICK=Page.click
def klick(g,q,**k):
    m=re.fullmatch(r'#[wenu](\d+)',q)
    if m and not g.locator(q).count(): karte(g,m[1])
    if (r:=re.fullmatch(r'#n-([a-z]+)',q)) and r[1] in NAME: # warten, bis es den Reiter gibt. Steht er unter «Mehr», zuerst das öffnen.
        g.wait_for_function("k=>(document.querySelector('#nav').dataset.on||'').split(/[|,]/).includes(k)",r[1])
        if r[1] in unterMehr(g): KLICK(g,'#n-mehr'); q='#mr-'+r[1]
    return KLICK(g,q,**k)
Page.click=klick
def falte(g,k): # im Profil einen Balken aufklappen, falls er zu ist: tel, reiter, push oder konto
    g.wait_for_selector('#kl-'+k)
    if g.get_attribute('#kl-'+k,'aria-expanded')=='false': g.click('#kl-'+k)
    g.wait_for_selector('#kb-'+k,state='visible'); g.wait_for_timeout(450) # bis das Scrollen fertig ist
def out(g): tab(g,'kontakt'); (g.click('#profil'),falte(g,'konto')) if g.locator('#profil').count() else None; g.click('#out'); g.wait_for_selector('#to-signup') # Abmelden steht ab Schritt 6 im Profil
def tick(g): g.wait_for_timeout(8700) # so lange, bis die Liste sicher neu geladen hat
def toast(g): g.wait_for_timeout(700); return g.inner_text('#toast')
# Unten haben höchstens sechs Reiter Platz, die übrigen stehen unter «Mehr» (teile/mehr.js). unten: was man in der Leiste sieht. tabs: alle, die es gibt, in der Reihenfolge von früher. «Profil» haben alle, darum zählt er hier nicht mit.
NAME=dict(start='Start',training='Training',kalender='Kalender',ref='Ref',ordner='Ordner',lernen='Lernen',info='Info',kontakt='Kontakt',neu='Neu',vorstand='Vorstand',admin='Admin',profil='Profil')
def unten(g): return [x.strip() for x in g.locator('#nav button').all_inner_texts()]
def unterMehr(g): return [k for k in (g.evaluate("document.querySelector('#nav').dataset.on||''")+'|').split('|')[1].split(',') if k]
def tabs(g):
    r=list(NAME.values()); return sorted([x for x in unten(g)+[NAME[k] for k in unterMehr(g)] if x not in ('Mehr','Profil')],key=lambda x:r.index(x) if x in r else 99)
def gibt(g,k): return NAME[k] in tabs(g)
def wartet(g,k,da=True,timeout=20000): # bis es einen Reiter gibt, oder bis er weg ist
    g.wait_for_function(f"{'' if da else '!'}(document.querySelector('#nav').dataset.on||'').split(/[|,]/).includes('{k}')",timeout=timeout); g.wait_for_timeout(100)
def offenId(g): # welcher Reiter offen ist, auch wenn er unter «Mehr» steht: n-start, n-ref …
    i=g.evaluate("document.querySelector('#nav [aria-current]')?.id"); return 'n-'+g.evaluate("sessionStorage.getItem('bb-reiter')") if i=='n-mehr' else i
def aktiv(g,k): # der Reiter leuchtet. Steht er unter «Mehr», leuchtet «Mehr».
    i=g.evaluate("[...document.querySelectorAll('#nav [aria-current]')].map(x=>x.id).join()"); return i==('n-mehr' if k in unterMehr(g) else 'n-'+k)
def tabs0(g): return [x for x in tabs(g) if x!='Lernen'] # «Lernen» gibt es erst ab Schritt 33, die älteren Tests zählen den Reiter nicht mit
main=lambda g:g.inner_text('main').replace('\xad',''); head=lambda g:g.inner_text('#app header').replace('\n',' | ').replace('\xa0',' ')
small=lambda g:g.evaluate("[...document.querySelectorAll('button,input')].filter(b=>b.offsetParent&&!b.closest('[inert]')&&!['checkbox','radio'].includes(b.type)&&b.getBoundingClientRect().height<44).map(b=>b.id+' '+b.innerText)")
# Das Beispielbild auf einer Folie der Tutorials: Es ist aus den gleichen Vorlagen wie die Seiten, aber nur ein Bild, darf also nicht antippbar sein und keine Kennungen haben.
# Unten ist es absichtlich angeschnitten. Seitlich darf nichts hinausragen, kein Text darf in das nächste Feld laufen, und jedes Bild darin muss es geben.
BILD='''()=>{const b=document.querySelector('.buehne'),k=b.firstElementChild,R=k.getBoundingClientRect(),aus=[];
  if(!b.inert||b.getAttribute('aria-hidden')!=='true')aus.push('antippbar');
  for(const e of b.querySelectorAll('[id]'))if(!['seg-fan','ta-team','ta-zeit'].includes(e.id))aus.push('#'+e.id);
  for(const i of b.querySelectorAll('img'))if(!i.complete||!i.naturalWidth)aus.push(i.getAttribute('src'));
  for(const e of k.querySelectorAll('*')){if(e.closest('svg')||e.closest('header'))continue;const s=getComputedStyle(e),x=e.getBoundingClientRect();if(!x.width||x.top>=R.bottom)continue;
    if(s.position!=='absolute'&&(x.left<R.left-1||x.right>R.right+1))aus.push('seitlich: '+e.textContent.trim().slice(0,30));
    for(const n of e.childNodes)if(n.nodeType===3&&n.data.trim()){const r=document.createRange();r.selectNodeContents(n);const t=r.getBoundingClientRect();let p=e;while(getComputedStyle(p).display==='inline')p=p.parentElement;const q=p.getBoundingClientRect();if(t.right>q.right+1.5||t.left<q.left-1.5)aus.push('zu lang: '+n.data.trim().slice(0,30));}}
  return aus}'''
bildfehler=lambda g:g.evaluate(BILD)
# Wie eine Karte gebaut ist: alle Elemente der Reihe nach, ohne den roten Punkt. So lässt sich ein Beispiel mit der echten Karte vergleichen.
BAU='''([q,n])=>{const e=document.querySelectorAll(q)[n];return e?[...e.querySelectorAll('*')].filter(x=>!x.matches('.rp,.rpw')).map(x=>x.tagName.toLowerCase()+(x.getAttribute('class')?'.'+x.getAttribute('class'):'')).join(' '):null}'''
bau=lambda g,q,n=0:g.evaluate(BAU,[q,n])
# am Formular vorbei direkt an die Schnittstelle, als die angemeldete Person
CALL='''async([f,x])=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/rest/v1/rpc/'+f,{method:'POST',headers:{authorization:'Bearer '+(x.anon?'':s.access_token)},body:JSON.stringify(x.anon?{}:x)});return await r.json()}'''
call=lambda g,f,**x:g.evaluate(CALL,[f,x])
# was sonst per E-Mail oder in der Authenticator-App käme, holt der Test direkt beim Ersatz für Supabase
mailcode=lambda g,m:g.evaluate("async m=>await (await fetch('/test/code?m='+m)).json()",m)
totp=lambda g,m:g.evaluate("async m=>await (await fetch('/test/totp?m='+m)).json()",m)
aal2=lambda g,on:g.evaluate("async on=>await (await fetch('/test/aal2?on='+on)).json()",'1' if on else '0')
sessions=lambda m:int(sql(f"select count(*) from auth.sessions s join auth.users u on u.id=s.user_id where u.email='{m}'"))
# der Ausweis eines Geräts lässt sich nicht mehr erneuern: das Gerät ist abgemeldet, spätestens wenn der Ausweis abläuft
REFRESH='''async()=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:s.refresh_token})});return r.status}'''
stale=lambda g:g.evaluate(REFRESH)!=200

# Steht Schritt 20 schon in der Datenbank? Dann kommt die Push-Erinnerung um 10:00, sonst um 11:00.
def schritt20(): return sql("select count(*) from information_schema.columns where table_schema='public' and table_name='events' and column_name='checked_at'")=='1'
def push_uhr(): return '10:00' if schritt20() else '11:00'
def schritt23(): return sql("select (to_regclass('private.antraege') is not null)::text")=='true'
def schritt28(): return schritt23() and int(sql('select private.stand()'))>=28
def schritt29(): return schritt23() and int(sql('select private.stand()'))>=29
def schritt30(): return schritt23() and int(sql('select private.stand()'))>=30
def schritt31(): return schritt23() and int(sql('select private.stand()'))>=31
def schritt32(): return schritt23() and int(sql('select private.stand()'))>=32
def schritt33(): return schritt23() and int(sql('select private.stand()'))>=33
def schritt27(): return schritt23() and int(sql('select private.stand()'))>=27
# Ab Schritt 27 zählt alles erst ab dem Beginn der Saison, in den Tests ist das der 1. Januar. Damit sie auch im Januar stimmen, beginnt sie hier früher.
def saison_weit(): schritt27() and sql("update private.saisons set ab=now()-interval '200 days'")
def schritt26(): return schritt23() and int(sql('select private.stand()'))>=26
def schritt25(): return schritt23() and int(sql('select private.stand()'))>=25
def schritt24(): return schritt23() and int(sql('select private.stand()'))>=24
def schritt21(): return sql("select (to_regprocedure('private.im_archiv(public.events)') is not null)::text")=='true'
