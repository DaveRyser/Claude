# Was alle Tests brauchen: Handys öffnen, anmelden, Reiter wechseln, Datenbank direkt ansprechen
import os,subprocess,datetime as dt,zoneinfo
from playwright.sync_api import sync_playwright
B=f"http://127.0.0.1:{os.environ.get('PORT','8124')}/"; errs=[]; T0=dt.datetime.now(zoneinfo.ZoneInfo('Europe/Zurich')).date(); D=lambda n:(T0+dt.timedelta(n)).isoformat(); WD=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']; W=lambda n:WD[(T0+dt.timedelta(n)).weekday()]
def sql(q):
    r=subprocess.run(['su','postgres','-c',f'psql -X -h 127.0.0.1 -p {os.environ["PGPORT"]} -v ON_ERROR_STOP=1 -At -f -'],input=q,capture_output=True,text=True); assert r.returncode==0,r.stderr; return r.stdout.strip()
MIT7=bool(os.environ.get('MIT7')) # dann folgt auf Schritt 6 immer gleich Schritt 7
def step(*n,nur=False): # einen oder mehrere Schritte der Datenbank ausführen
    for x in n: sql(open(os.environ['W']+f'/{x}.sql').read()); MIT7 and not nur and x=='6-kalender' and step('7-verein')
def ok(name,cond,info=''): print(('ok   ' if cond else 'FEHLT ')+name,info); assert cond,name
def browser(p): return p.chromium.launch(executable_path='/usr/bin/google-chrome')
def phone(b,w=390,h=844,zone='Europe/Zurich'):
    g=b.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,locale='de-CH',timezone_id=zone).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(B+'blackbucks-app/'); g.wait_for_timeout(500); return g
def snap(g,n,full=False): g.wait_for_timeout(250); g.screenshot(path=f'{n}.png',full_page=full); assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
def signup(g,m): g.click('#to-signup'); g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#code')
def join(g,n,z,t='black',c='nur-fuer-den-test'): g.fill('#code',c); g.fill('#name',n); g.fill('#number',z); g.locator(f'label:has(input[value="{t}"])').click(); g.click('[type=submit]')
def skip(g): g.click('#tut-weg'); g.wait_for_selector('#nav:not([hidden]):not([inert])'); g.wait_for_timeout(200) # Tutorial überspringen
def reg(g,m,n,z,t='black'): signup(g,m); join(g,n,z,t); skip(g)
def login(g,m): g.fill('#email',m); g.fill('#pw','sicher-12345'); g.click('[type=submit]'); g.wait_for_selector('#nav:not([hidden])')
def tab(g,k): g.click('#n-'+k); g.wait_for_timeout(250)
def out(g): tab(g,'kontakt'); g.click('#out'); g.wait_for_selector('#to-signup')
def tick(g): g.wait_for_timeout(8700) # so lange, bis die Liste sicher neu geladen hat
def toast(g): g.wait_for_timeout(700); return g.inner_text('#toast')
def tabs(g): return [x.strip() for x in g.locator('#nav button').all_inner_texts()]
main=lambda g:g.inner_text('main'); head=lambda g:g.inner_text('#app header').replace('\n',' | ')
small=lambda g:g.evaluate("[...document.querySelectorAll('button,input')].filter(b=>b.offsetParent&&!['checkbox','radio'].includes(b.type)&&b.getBoundingClientRect().height<44).map(b=>b.id+' '+b.innerText)")
# am Formular vorbei direkt an die Schnittstelle, als die angemeldete Person
CALL='''async([f,x])=>{const s=JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('sb-'))));const r=await fetch('/rest/v1/rpc/'+f,{method:'POST',headers:{authorization:'Bearer '+(x.anon?'':s.access_token)},body:JSON.stringify(x.anon?{}:x)});return await r.json()}'''
call=lambda g,f,**x:g.evaluate(CALL,[f,x])
